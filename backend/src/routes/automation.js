const crypto = require("node:crypto");
const express = require("express");
const { query, withTransaction } = require("../config/db");
const { asyncHandler, HttpError } = require("../utils/http");
const { authorize, requirePermission } = require("../middleware/auth");
const { recordActivity, recordAudit } = require("../services/audit");
const { workflows, byId, getWorkflowStorage } = require("../config/automation");
const workflowNodeCatalog = require("../config/workflow-nodes.json");
const { n8nBaseUrl, probeN8n, simulateAction, finalizeExecution } = require("../services/automationRuntime");
const { blockIpRule, autoBlockAttacks } = require("../services/ipBlocking");

const router = express.Router();

const n8nUiUrl = () => (process.env.MG_N8N_UI_URL || process.env.N8N_PUBLIC_URL || n8nBaseUrl()).replace(/\/$/, "");

const readOverrides = async () => {
  const result = await query("SELECT key, value FROM settings WHERE key LIKE 'automation.workflow.%'");
  return Object.fromEntries(
    result.rows.map((row) => {
      const id = row.key.replace("automation.workflow.", "").replace(".enabled", "");
      return [id, Boolean(row.value)];
    }),
  );
};

let runtimeCache = { value: null, expires: 0 };

const runtimeStatus = async () => {
  if (runtimeCache.value && runtimeCache.expires > Date.now()) return runtimeCache.value;
  const value = await probeN8n();
  runtimeCache = { value, expires: Date.now() + 10000 };
  return value;
};

const identityExecutionId = (value) => {
  const executionId = String(value || "");
  if (!/^[a-zA-Z0-9._:-]{1,64}$/.test(executionId)) throw new HttpError(400, "executionId không hợp lệ");
  return executionId;
};

const identityEmail = (value) => {
  const email = String(value || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@'";]+@[^\s@'";]+\.[^\s@'";]+$/.test(email)) {
    throw new HttpError(400, "userEmail không hợp lệ");
  }
  return email;
};

const loadStats = async () => {
  const result = await query(
    `SELECT resource_id,
            count(*)::int AS runs,
            count(*) FILTER (WHERE metadata->>'status' IN ('success','dispatched'))::int AS successful_runs,
            count(*) FILTER (WHERE metadata->>'status' IN ('success','dispatched','failed'))::int AS attempted_runs,
            max(created_at) AS last_run,
            round(avg(NULLIF(metadata->>'durationMs','')::numeric))::int AS avg_duration_ms
     FROM activity_logs
     WHERE event_type = 'automation' AND action = 'run' AND resource = 'automation_workflow'
     GROUP BY resource_id`,
  );
  return Object.fromEntries(result.rows.map((row) => [row.resource_id, row]));
};

const sampleEntity = async (workflowId) => {
  if (workflowId === "ransomware-containment") {
    const result = await query("SELECT id FROM alerts WHERE severity = 'critical' AND status IN ('open','investigating') ORDER BY detected_at DESC LIMIT 1");
    return result.rows[0]?.id || null;
  }
  if (workflowId === "phishing-triage") {
    const result = await query("SELECT id FROM alerts WHERE (source ILIKE '%email%' OR title ILIKE '%phish%' OR tags && ARRAY['phishing']) ORDER BY (title ILIKE '%phish%') DESC, detected_at DESC LIMIT 1");
    if (result.rows[0]?.id) return result.rows[0].id;
    const fallback = await query("SELECT id FROM alerts ORDER BY detected_at DESC LIMIT 1");
    return fallback.rows[0]?.id || null;
  }
  if (workflowId === "vulnerability-sla") {
    const result = await query("SELECT id FROM vulnerabilities WHERE status = 'open' ORDER BY cvss_score DESC LIMIT 1");
    return result.rows[0]?.id || null;
  }
  if (workflowId === "compliance-evidence") {
    const result = await query("SELECT id FROM compliance_controls ORDER BY score ASC LIMIT 1");
    return result.rows[0]?.id || null;
  }
  if (workflowId === "live-attack-monitor") {
    const result = await query("SELECT id FROM alerts WHERE severity IN ('critical','high') ORDER BY detected_at DESC LIMIT 1");
    return result.rows[0]?.id || null;
  }
  if (workflowId === "ecommerce-fraud-response" || workflowId === "fraud-confirmed-response") {
    const result = await query(
      `SELECT id FROM store_orders
       WHERE risk_score >= 50 OR status = 'on_hold'
       ORDER BY CASE WHEN status = 'on_hold' THEN 0 ELSE 1 END, risk_score DESC, created_at DESC
       LIMIT 1`,
    );
    return result.rows[0]?.id || null;
  }
  if (workflowId === "ai-incident-summarizer") {
    const result = await query(
      `SELECT id FROM incidents
       ORDER BY CASE WHEN status NOT IN ('resolved','closed') THEN 0 ELSE 1 END,
                CASE WHEN severity = 'critical' THEN 0 WHEN severity = 'high' THEN 1 ELSE 2 END,
                detected_at DESC
       LIMIT 1`,
    );
    return result.rows[0]?.id || null;
  }
  if (workflowId === "mg-block-ip") {
    const result = await query("SELECT source_ip FROM firewall_rules WHERE source_ip IS NOT NULL AND action = 'deny' ORDER BY created_at DESC LIMIT 1");
    return result.rows[0]?.source_ip || "203.0.113.66";
  }
  if (workflowId === "identity-attack") {
    const result = await query(
      `SELECT u.email FROM users u LEFT JOIN roles r ON r.id = u.role_id
       WHERE u.status = 'active' AND COALESCE(r.name, '') <> 'admin'
       ORDER BY CASE WHEN u.email = 'viewer@medicareguard.io' THEN 0 ELSE 1 END, u.email
       LIMIT 1`,
    );
    return result.rows[0]?.email || null;
  }
  if (workflowId === "impossible-travel") {
    const result = await query(
      `SELECT u.email FROM users u
       JOIN sessions s ON s.user_id = u.id
       LEFT JOIN roles r ON r.id = u.role_id
       WHERE u.status = 'active' AND s.revoked = false AND COALESCE(r.name, '') <> 'admin'
       GROUP BY u.id, u.email
       HAVING count(*) >= 2
       ORDER BY CASE WHEN u.email = 'viewer@medicareguard.io' THEN 0 ELSE 1 END, u.email
       LIMIT 1`,
    );
    return result.rows[0]?.email || null;
  }
  if (workflowId === "incident-triage-agent") {
    const result = await query(
      `SELECT id FROM incidents
       ORDER BY CASE WHEN status NOT IN ('resolved','closed') THEN 0 ELSE 1 END,
                CASE WHEN severity = 'critical' THEN 0 WHEN severity = 'high' THEN 1 ELSE 2 END,
                detected_at DESC LIMIT 1`,
    );
    return result.rows[0]?.id || null;
  }
  if (workflowId === "threat-hunt-agent") {
    const result = await query("SELECT id FROM alerts ORDER BY detected_at DESC LIMIT 1");
    return result.rows[0]?.id || null;
  }
  if (workflowId === "compliance-ai-audit") {
    const result = await query("SELECT id FROM compliance_controls ORDER BY score ASC NULLS LAST LIMIT 1");
    return result.rows[0]?.id || null;
  }
  return null;
};

router.get(
  "/workflows",
  asyncHandler(async (_req, res) => {
    const [stats, overrides] = await Promise.all([loadStats(), readOverrides()]);
    const data = workflows.map((workflow) => {
      const stat = stats[workflow.id] || {};
      const enabled = overrides[workflow.id] ?? workflow.enabled;
      return {
        ...workflow,
        enabled,
        status: enabled ? "active" : "paused",
        runs: stat.runs || 0,
        successful_runs: stat.successful_runs || 0,
        success_rate: stat.attempted_runs ? Math.round((stat.successful_runs / stat.attempted_runs) * 100) : 100,
        last_run: stat.last_run || null,
        avg_duration_ms: stat.avg_duration_ms || null,
        n8n_url: `${n8nUiUrl()}/workflow/${workflow.id}`,
        n8nUrl: `${n8nUiUrl()}/workflow/${workflow.id}`,
        stickyNotes: workflow.stickyNotes ?? 0,
        aiAgentCount: workflow.aiAgentCount ?? 0,
        published: workflow.published !== false,
        group: workflow.group || "Monitoring",
        webhook: workflow.webhook || null,
      };
    });
    const runtime = await runtimeStatus();
    res.json({
      data,
      summary: {
        total: data.length,
        active: data.filter((workflow) => workflow.enabled).length,
        nodes: data.reduce((sum, workflow) => sum + workflow.nodeCount, 0),
        runs: data.reduce((sum, workflow) => sum + workflow.runs, 0),
        stickyNotes: data.reduce((sum, workflow) => sum + (workflow.stickyNotes || 0), 0),
        aiAgents: data.reduce((sum, workflow) => sum + (workflow.aiAgentCount || 0), 0),
        published: data.filter((workflow) => workflow.published !== false).length,
        n8n: n8nUiUrl(),
        n8nInternal: n8nBaseUrl(),
        runtime,
      },
    });
  }),
);

const mapExecutionRow = (row) => ({
  rowId: row.id,
  id: row.metadata?.executionId || row.id,
  executionId: row.metadata?.executionId || row.id,
  workflowId: row.resource_id,
  workflowName: row.metadata?.workflowName || byId(row.resource_id)?.name || row.resource_id,
  status: row.metadata?.status || "success",
  mode: row.metadata?.mode || "manual",
  durationMs: row.metadata?.durationMs ?? null,
  nodeCount: row.metadata?.nodeCount ?? null,
  metrics: row.metadata?.metrics || null,
  approvalDecision: row.metadata?.approvalDecision || null,
  approvalUserEmail: row.metadata?.approvalUserEmail || null,
  approvalRiskScore: row.metadata?.approvalRiskScore ?? null,
  triggeredBy: row.actor_email || row.metadata?.triggeredBy || "system",
  message: row.message,
  created_at: row.created_at,
  createdAt: row.created_at,
});

const loadWorkflowStats = async (workflowId) => {
  const result = await query(
    `SELECT count(*)::int AS runs,
            count(*) FILTER (WHERE metadata->>'status' IN ('success','dispatched'))::int AS successful_runs,
            count(*) FILTER (WHERE metadata->>'status' IN ('success','dispatched','failed'))::int AS attempted_runs,
            max(created_at) AS last_run,
            round(avg(NULLIF(metadata->>'durationMs','')::numeric))::int AS avg_duration_ms
     FROM activity_logs
     WHERE event_type = 'automation' AND action = 'run' AND resource_id = $1`,
    [workflowId],
  );
  return result.rows[0] || {};
};

const enrichWorkflow = (workflow, enabled, stat = {}) => ({
  ...workflow,
  enabled,
  status: enabled ? "active" : "paused",
  runs: stat.runs || 0,
  successful_runs: stat.successful_runs || 0,
  success_rate: stat.attempted_runs ? Math.round((stat.successful_runs / stat.attempted_runs) * 100) : 100,
  last_run: stat.last_run || null,
  avg_duration_ms: stat.avg_duration_ms || null,
  n8n_url: `${n8nUiUrl()}/workflow/${workflow.id}`,
  n8nUrl: `${n8nUiUrl()}/workflow/${workflow.id}`,
  stickyNotes: workflow.stickyNotes ?? 0,
  aiAgentCount: workflow.aiAgentCount ?? 0,
  published: workflow.published !== false,
  group: workflow.group || "Monitoring",
  webhook: workflow.webhook || null,
});

router.get(
  "/workflows/:id",
  asyncHandler(async (req, res) => {
    const workflow = byId(req.params.id);
    if (!workflow) throw new HttpError(404, "Không tìm thấy quy trình");
    const [overrides, stat] = await Promise.all([readOverrides(), loadWorkflowStats(workflow.id)]);
    const enabled = overrides[workflow.id] ?? workflow.enabled;
    const catalog = workflowNodeCatalog[workflow.id] || { nodes: [] };
    const recent = await query(
      `SELECT id, actor_email, resource_id, message, metadata, created_at
       FROM activity_logs
       WHERE event_type = 'automation' AND action = 'run' AND resource_id = $1
       ORDER BY created_at DESC LIMIT 5`,
      [workflow.id],
    );
    res.json({
      data: {
        ...enrichWorkflow(workflow, enabled, stat),
        nodes: catalog.nodes || [],
        executions: recent.rows.map(mapExecutionRow),
      },
    });
  }),
);

router.get(
  "/workflows/:id/database",
  asyncHandler(async (req, res) => {
    const workflow = byId(req.params.id);
    if (!workflow) throw new HttpError(404, "Không tìm thấy quy trình");
    const storage = getWorkflowStorage(workflow.id);
    const tableNames = [...new Set([...(storage.reads || []), ...(storage.writes || [])])];
    const counts = {};
    await Promise.all(
      tableNames.map(async (table) => {
        if (!/^[a-z_][a-z0-9_]*$/.test(table)) return;
        try {
          const result = await query(`SELECT count(*)::int AS total FROM public.${table}`);
          counts[table] = result.rows[0].total;
        } catch (_err) {
          counts[table] = null;
        }
      }),
    );
    res.json({
      data: {
        workflowId: workflow.id,
        workflowName: workflow.name,
        webhook: workflow.webhook || null,
        database: {
          engine: "PostgreSQL 17",
          container: "mg-postgres",
          dbName: process.env.POSTGRES_DB || "medicareguard",
          schema: "public",
        },
        reads: (storage.reads || []).map((name) => ({ name, count: counts[name] ?? null })),
        writes: (storage.writes || []).map((name) => ({ name, count: counts[name] ?? null })),
        endpoints: storage.endpoints || [],
        polledAt: new Date().toISOString(),
      },
    });
  }),
);

router.get(
  "/workflows/:id/executions",
  asyncHandler(async (req, res) => {
    const workflow = byId(req.params.id);
    if (!workflow) throw new HttpError(404, "Không tìm thấy quy trình");
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const result = await query(
      `SELECT id, actor_email, resource_id, message, metadata, created_at
       FROM activity_logs
       WHERE event_type = 'automation' AND action = 'run' AND resource_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [workflow.id, limit],
    );
    res.json({
      data: result.rows.map(mapExecutionRow),
      workflowId: workflow.id,
      n8nUrl: `${n8nUiUrl()}/workflow/${workflow.id}`,
      polledAt: new Date().toISOString(),
    });
  }),
);

router.get(
  "/executions",
  asyncHandler(async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const result = await query(
      `SELECT id, level, actor_email, resource_id, action, message, metadata, created_at
       FROM activity_logs
       WHERE event_type = 'automation' AND action = 'run'
       ORDER BY CASE
         WHEN metadata->>'status' = 'awaiting_approval'
           AND metadata->>'approvalDecision' = 'pending' THEN 0
         ELSE 1
       END, created_at DESC
       LIMIT $1`,
      [limit],
    );
    res.json({
      data: result.rows.map((row) => ({
        id: row.metadata?.executionId || row.id,
        workflowId: row.resource_id,
        workflowName: row.metadata?.workflowName || byId(row.resource_id)?.name || row.resource_id,
        status: row.metadata?.status || "success",
        mode: row.metadata?.mode || "manual",
        durationMs: row.metadata?.durationMs || null,
        nodeCount: row.metadata?.nodeCount || null,
        approvalDecision: row.metadata?.approvalDecision || null,
        approvalUserEmail: row.metadata?.approvalUserEmail || null,
        approvalRiskScore: row.metadata?.approvalRiskScore ?? null,
        triggeredBy: row.actor_email || "system",
        message: row.message,
        created_at: row.created_at,
      })),
    });
  }),
);

router.get(
  "/identity/context",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const userEmail = identityEmail(req.query.userEmail);
    const result = await query(
      `SELECT u.id AS user_id, u.email, u.full_name, u.department, r.name AS role_name,
              COALESCE(r.level, 0)::int AS role_level,
              (SELECT count(*)::int FROM activity_logs al
               WHERE lower(al.actor_email) = lower(u.email) AND al.event_type = 'auth'
                 AND al.action = 'login' AND al.created_at > now() - interval '30 days') AS successful_logins_30d,
              (SELECT count(*)::int FROM activity_logs al
               WHERE lower(al.actor_email) = lower(u.email) AND al.event_type = 'auth'
                 AND al.action = 'login_failed' AND al.created_at > now() - interval '15 minutes') AS failed_logins_15m,
              (SELECT COALESCE(json_agg(DISTINCT al.source_ip) FILTER (WHERE al.source_ip IS NOT NULL), '[]'::json)
               FROM activity_logs al
               WHERE lower(al.actor_email) = lower(u.email) AND al.event_type = 'auth'
                 AND al.action = 'login' AND al.created_at > now() - interval '30 days') AS known_ips
       FROM users u LEFT JOIN roles r ON r.id = u.role_id
       WHERE lower(u.email) = lower($1) AND u.status = 'active' LIMIT 1`,
      [userEmail],
    );
    if (!result.rows.length) throw new HttpError(404, "Không tìm thấy tài khoản đang hoạt động");
    res.json({ data: result.rows[0] });
  }),
);

router.get(
  "/identity/sessions",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const userEmail = identityEmail(req.query.userEmail);
    const result = await query(
      `SELECT s.id, s.ip_address, s.user_agent, s.expires_at, s.revoked, s.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE lower(u.email) = lower($1) AND u.status = 'active' AND s.revoked = false
       ORDER BY s.created_at DESC
       LIMIT 50`,
      [userEmail],
    );
    res.json({ data: result.rows });
  }),
);

router.post(
  "/impossible-travel/alerts",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const executionId = identityExecutionId(req.body?.executionId);
    const userEmail = identityEmail(req.body?.userEmail);
    const title = String(req.body?.title || "").trim();
    const description = String(req.body?.description || "");
    const severity = String(req.body?.severity || "").toLowerCase();
    const sourceIp = String(req.body?.sourceIp || "").slice(0, 64);
    const riskScore = Number(req.body?.riskScore);
    const evidence = req.body?.evidence;
    if (!title || title.length > 200) throw new HttpError(400, "title là bắt buộc và không vượt quá 200 ký tự");
    if (!["critical", "high", "medium", "low"].includes(severity)) throw new HttpError(400, "severity không hợp lệ");
    if (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 100) throw new HttpError(400, "riskScore phải từ 0 đến 100");
    if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) throw new HttpError(400, "evidence phải là một object");
    if (Buffer.byteLength(JSON.stringify(evidence), "utf8") > 32768) throw new HttpError(400, "evidence vượt quá 32 KB");
    const approvalSessionId = String(evidence.previousSessionId || req.body?.sessionId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(approvalSessionId)) {
      throw new HttpError(400, "evidence phải chứa sessionId hợp lệ để chờ duyệt");
    }

    const existing = await query(
      `SELECT id, title, severity, risk_score, source_ip FROM alerts
       WHERE source = 'Phát hiện di chuyển bất khả thi'
         AND metadata->>'executionId' = $1
       ORDER BY created_at DESC LIMIT 1`,
      [executionId],
    );

    const alert = existing.rows[0] || (await query(
       `INSERT INTO alerts
          (title, description, severity, status, source, source_ip, risk_score, confidence, tags, metadata)
        VALUES ($1, $2, $3, 'open', 'Phát hiện di chuyển bất khả thi', $4, $5, 85,
                ARRAY['identity','impossible_travel'], $6::jsonb)
        RETURNING id, title, severity, risk_score, source_ip`,
       [
         title,
         description.slice(0, 12000),
         severity,
         sourceIp || null,
         riskScore,
         JSON.stringify({ ...evidence, workflowId: "impossible-travel", executionId, userEmail }),
       ],
    )).rows[0];
    const approvalMetadata = {
       workflowId: "impossible-travel",
       workflowName: byId("impossible-travel").name,
       status: "awaiting_approval",
       approvalDecision: "pending",
       approvalRequestedAt: new Date().toISOString(),
       approvalUserEmail: userEmail,
       approvalRiskScore: riskScore,
       approvalAlertId: alert.id,
       approvalSessionId,
    };
    const pending = await query(
       `UPDATE activity_logs
        SET level = 'warn', message = 'Đang chờ quản trị viên duyệt phát hiện di chuyển bất khả thi',
            metadata = metadata || $1::jsonb, updated_at = now()
        WHERE event_type = 'automation' AND action = 'run'
          AND resource_id = 'impossible-travel' AND metadata->>'executionId' = $2
          AND metadata->>'approvalDecision' IS NULL
        RETURNING id`,
       [JSON.stringify(approvalMetadata), executionId],
    );
    if (!pending.rows.length) {
       const current = await query(
         `SELECT id FROM activity_logs
          WHERE event_type = 'automation' AND action = 'run'
            AND resource_id = 'impossible-travel' AND metadata->>'executionId' = $1
          ORDER BY created_at DESC LIMIT 1`,
         [executionId],
       );
       if (!current.rows.length) {
         await query(
           `INSERT INTO activity_logs
             (level, event_type, actor_email, source_ip, resource, resource_id, action, message, metadata)
            VALUES ('warn', 'automation', $1, $2, 'automation_workflow', 'impossible-travel', 'run', $3, $4::jsonb)`,
           [
             userEmail,
             sourceIp || null,
             "Đang chờ quản trị viên duyệt phát hiện di chuyển bất khả thi",
             JSON.stringify({ executionId, ...approvalMetadata, mode: "webhook", nodeCount: byId("impossible-travel").nodeCount }),
           ],
         );
       }
    }
    res.status(existing.rows.length ? 200 : 201).json({ data: alert, created: !existing.rows.length, approval: "pending" });
  }),
);

router.post(
  "/impossible-travel/sessions/:sessionId/revoke",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const executionId = identityExecutionId(req.body?.executionId);
    const userEmail = identityEmail(req.body?.userEmail);
    const sessionId = String(req.params.sessionId || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
      throw new HttpError(400, "sessionId không hợp lệ");
    }
    const outcome = await withTransaction(async (client) => {
      const approvalResult = await client.query(
        `SELECT id, metadata FROM activity_logs
         WHERE event_type = 'automation' AND action = 'run'
           AND resource_id = 'impossible-travel' AND metadata->>'executionId' = $1
         ORDER BY created_at DESC LIMIT 1
         FOR UPDATE`,
        [executionId],
      );
      const approval = approvalResult.rows[0];
      if (!approval) throw new HttpError(404, "Không tìm thấy yêu cầu duyệt cho execution này");
      if (approval.metadata.approvalUserEmail?.toLowerCase() !== userEmail || approval.metadata.approvalSessionId !== sessionId) {
        throw new HttpError(403, "Phiên đăng nhập không khớp với yêu cầu đã được duyệt");
      }
      if (approval.metadata.approvalDecision === "rejected") {
        return { sessionId, revoked: false, decision: "rejected" };
      }
      if (approval.metadata.approvalDecision !== "approved") {
        await client.query(
          `UPDATE activity_logs
           SET level = 'warn', message = 'Yêu cầu di chuyển bất khả thi đã hết hạn chờ duyệt',
               metadata = metadata || '{"status":"approval_expired","approvalDecision":"expired"}'::jsonb,
               updated_at = now()
           WHERE id = $1`,
          [approval.id],
        );
        return { sessionId, revoked: false, decision: "expired" };
      }

      const revoked = await client.query(
        `UPDATE sessions s
         SET revoked = true
         FROM users u
         WHERE s.id = $1 AND s.user_id = u.id AND lower(u.email) = lower($2) AND s.revoked = false
         RETURNING s.id`,
        [sessionId, userEmail],
      );
      if (!revoked.rows.length) {
        const priorAudit = await client.query(
          `SELECT id FROM audit_logs
           WHERE action = 'impossible_travel_revoke_session'
             AND resource_id = $1 AND details->>'executionId' = $2
           LIMIT 1`,
          [sessionId, executionId],
        );
        if (!priorAudit.rows.length) throw new HttpError(404, "Không tìm thấy phiên đang hoạt động của tài khoản");
      } else {
        await client.query(
          `INSERT INTO audit_logs (actor_email, action, resource, resource_id, ip_address, details)
           VALUES ($1, 'impossible_travel_revoke_session', 'sessions', $2, $3, $4::jsonb)`,
          [
            approval.metadata.approvalReviewer || "n8n@medicareguard.io",
            sessionId,
            String(req.body?.sourceIp || "").slice(0, 64) || null,
            JSON.stringify({ executionId, userEmail, workflowId: "impossible-travel", approval: "approved", reviewer: approval.metadata.approvalReviewer }),
          ],
        );
      }
      await client.query(
        `UPDATE activity_logs
         SET level = 'info', message = 'Quản trị viên đã duyệt và thu hồi phiên đăng nhập đáng ngờ',
             metadata = metadata || '{"status":"success","sessionRevoked":true}'::jsonb,
             updated_at = now()
         WHERE id = $1`,
        [approval.id],
      );
      return { sessionId, revoked: true, alreadyRevoked: !revoked.rows.length, decision: "approved" };
    });
    res.json({ data: outcome });
  }),
);

router.post(
  "/identity/evidence",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const executionId = identityExecutionId(req.body?.executionId);
    const userEmail = identityEmail(req.body?.userEmail);
    const sourceIp = String(req.body?.sourceIp || "").slice(0, 64);
    const evidence = req.body?.evidence;
    if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) throw new HttpError(400, "evidence phải là một object");
    if (Buffer.byteLength(JSON.stringify(evidence), "utf8") > 32768) throw new HttpError(400, "evidence vượt quá 32 KB");

    const existing = await query(
      `SELECT id FROM activity_logs
       WHERE event_type = 'security' AND resource = 'identity_detection'
         AND action = 'detect' AND resource_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [executionId],
    );
    if (existing.rows.length) return res.json({ data: { id: existing.rows[0].id, executionId, created: false } });

    const inserted = await query(
      `INSERT INTO activity_logs
         (level, event_type, actor_email, source_ip, resource, resource_id, action, message, metadata)
       VALUES ('warn', 'security', $1, $2, 'identity_detection', $3, 'detect',
               'Đã ghi nhận bằng chứng phát hiện tấn công danh tính', $4::jsonb)
       RETURNING id`,
      [userEmail, sourceIp || null, executionId, JSON.stringify(evidence)],
    );
    res.status(201).json({ data: { id: inserted.rows[0].id, executionId, created: true } });
  }),
);

router.post(
  "/identity/alerts",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const executionId = identityExecutionId(req.body?.executionId);
    const title = String(req.body?.title || "").trim();
    const description = String(req.body?.description || "");
    const severity = String(req.body?.severity || "").toLowerCase();
    const sourceIp = String(req.body?.sourceIp || "").slice(0, 64);
    const riskScore = Number(req.body?.riskScore);
    const evidence = req.body?.evidence;
    if (!title || title.length > 200) throw new HttpError(400, "title là bắt buộc và không vượt quá 200 ký tự");
    if (!["critical", "high", "medium", "low"].includes(severity)) throw new HttpError(400, "severity không hợp lệ");
    if (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 100) throw new HttpError(400, "riskScore phải từ 0 đến 100");
    if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)) throw new HttpError(400, "evidence phải là một object");
    if (Buffer.byteLength(JSON.stringify(evidence), "utf8") > 32768) throw new HttpError(400, "evidence vượt quá 32 KB");

    const existing = await query(
      `SELECT id, title, severity, risk_score, source_ip FROM alerts
       WHERE source = 'Phát hiện tấn công danh tính bằng Groq AI'
         AND metadata->>'executionId' = $1
       ORDER BY created_at DESC LIMIT 1`,
      [executionId],
    );
    if (existing.rows.length) return res.json({ data: existing.rows[0], created: false });

    const inserted = await query(
      `INSERT INTO alerts
         (title, description, severity, status, source, source_ip, mitre_tactic, mitre_technique,
          risk_score, confidence, tags, metadata)
       VALUES ($1, $2, $3, 'open', 'Phát hiện tấn công danh tính bằng Groq AI', $4, $5, $6,
               $7, 85, ARRAY['identity','brute_force','privilege_escalation'], $8::jsonb)
       RETURNING id, title, severity, risk_score, source_ip`,
      [
        title,
        description.slice(0, 12000),
        severity,
        sourceIp || null,
        String(req.body?.mitreTactic || "").slice(0, 200),
        String(req.body?.mitreTechnique || "").slice(0, 200),
        riskScore,
        JSON.stringify({ ...evidence, workflowId: "identity-attack", executionId }),
      ],
    );
    res.status(201).json({ data: inserted.rows[0], created: true });
  }),
);

router.post(
  "/identity/audit",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const executionId = identityExecutionId(req.body?.executionId);
    const userEmail = identityEmail(req.body?.userEmail);
    const adminDecision = String(req.body?.adminDecision || "");
    if (!["approved", "rejected", "not_required"].includes(adminDecision)) throw new HttpError(400, "adminDecision không hợp lệ");
    const riskScore = Number(req.body?.riskScore);
    if (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 100) throw new HttpError(400, "riskScore phải từ 0 đến 100");
    const alertId = String(req.body?.alertId || "").slice(0, 64);
    const reviewer = req.body?.reviewer ? String(req.body.reviewer).slice(0, 254) : null;
    const sourceIp = String(req.body?.sourceIp || "").slice(0, 64);

    const existing = await query(
      `SELECT id FROM audit_logs
       WHERE action = 'identity_detection_review' AND details->>'executionId' = $1
       ORDER BY created_at DESC LIMIT 1`,
      [executionId],
    );
    if (existing.rows.length) return res.json({ data: { id: existing.rows[0].id, executionId, created: false } });

    const details = { workflowId: "identity-attack", executionId, riskScore, adminDecision, reviewer };
    const inserted = await query(
      `INSERT INTO audit_logs (actor_email, action, resource, resource_id, ip_address, details)
       VALUES ($1, 'identity_detection_review', 'alerts', $2, $3, $4::jsonb)
       RETURNING id`,
      [userEmail, alertId || null, sourceIp || null, JSON.stringify(details)],
    );
    res.status(201).json({ data: { id: inserted.rows[0].id, executionId, created: true } });
  }),
);

router.post(
  "/executions/:executionId/approval-request",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const executionId = String(req.params.executionId);
    const { workflowId, userEmail, riskScore, alertId } = req.body || {};
    if (workflowId !== "identity-attack") throw new HttpError(400, "Yêu cầu duyệt không hợp lệ");
    if (typeof userEmail !== "string" || userEmail.length > 254) throw new HttpError(400, "Tài khoản cần duyệt không hợp lệ");
    if (!Number.isFinite(Number(riskScore)) || Number(riskScore) < 70 || Number(riskScore) > 100) {
      throw new HttpError(400, "Điểm rủi ro phải từ 70 đến 100");
    }

    const approvalMetadata = {
      workflowId,
      workflowName: byId(workflowId).name,
      status: "awaiting_approval",
      approvalDecision: "pending",
      approvalRequestedAt: new Date().toISOString(),
      approvalUserEmail: userEmail,
      approvalRiskScore: Number(riskScore),
      approvalAlertId: alertId ? String(alertId).slice(0, 64) : null,
    };
    const updated = await query(
      `UPDATE activity_logs
       SET level = 'warn', message = 'Đang chờ quản trị viên duyệt phát hiện tấn công danh tính',
           metadata = metadata || $1::jsonb, updated_at = now()
       WHERE event_type = 'automation' AND action = 'run' AND metadata->>'executionId' = $2
       RETURNING id`,
      [JSON.stringify(approvalMetadata), executionId],
    );
    if (!updated.rows.length) {
      await query(
        `INSERT INTO activity_logs
          (level, event_type, actor_email, resource, resource_id, action, message, metadata)
         VALUES ('warn', 'automation', 'n8n@medicareguard.io', 'automation_workflow', $1, 'run', $2, $3)`,
        [
          workflowId,
          "Đang chờ quản trị viên duyệt phát hiện tấn công danh tính",
          JSON.stringify({ executionId, ...approvalMetadata, mode: "webhook", nodeCount: byId(workflowId).nodeCount }),
        ],
      );
    }

    res.status(202).json({ data: { executionId, status: "awaiting_approval", decision: "pending" } });
  }),
);

router.get(
  "/executions/:executionId/approval",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT metadata
       FROM activity_logs
       WHERE event_type = 'automation' AND action = 'run'
         AND resource_id IN ('identity-attack', 'impossible-travel')
         AND metadata->>'executionId' = $1
       ORDER BY created_at DESC LIMIT 1`,
      [req.params.executionId],
    );
    const metadata = result.rows[0]?.metadata;
    if (!metadata?.approvalDecision) throw new HttpError(404, "Không tìm thấy yêu cầu duyệt");
    res.json({
      data: {
        executionId: req.params.executionId,
        decision: metadata.approvalDecision,
        reviewer: metadata.approvalReviewer || null,
        decidedAt: metadata.approvalDecidedAt || null,
      },
    });
  }),
);

router.post(
  "/executions/:executionId/approval",
  authorize("admin"),
  asyncHandler(async (req, res) => {
    const decision = String(req.body?.decision || "").toLowerCase();
    if (!["approved", "rejected"].includes(decision)) throw new HttpError(400, "decision phải là approved hoặc rejected");
    const metadata = {
      status: decision === "approved" ? "approval_approved" : "approval_rejected",
      approvalDecision: decision,
      approvalReviewer: req.user?.email,
      approvalDecidedAt: new Date().toISOString(),
    };
    const updated = await query(
      `UPDATE activity_logs
       SET level = $1, message = $2, metadata = metadata || $3::jsonb, updated_at = now()
       WHERE event_type = 'automation' AND action = 'run'
         AND resource_id IN ('identity-attack', 'impossible-travel')
         AND metadata->>'executionId' = $4
         AND metadata->>'status' = 'awaiting_approval'
         AND metadata->>'approvalDecision' = 'pending'
       RETURNING metadata`,
      [
        decision === "approved" ? "info" : "warn",
        decision === "approved" ? "Quản trị viên đã duyệt yêu cầu tự động hóa" : "Quản trị viên đã từ chối yêu cầu tự động hóa",
        JSON.stringify(metadata),
        req.params.executionId,
      ],
    );
    if (!updated.rows.length) throw new HttpError(409, "Yêu cầu duyệt không còn chờ xử lý");
    const workflowId = updated.rows[0].metadata.workflowId;
    await recordAudit({
      req,
      action: decision === "approved"
        ? workflowId === "impossible-travel" ? "approve_impossible_travel" : "approve_identity_detection"
        : workflowId === "impossible-travel" ? "reject_impossible_travel" : "reject_identity_detection",
      resource: "automation",
      resourceId: req.params.executionId,
      details: { workflowId, decision, riskScore: updated.rows[0].metadata.approvalRiskScore },
    });
    res.json({ data: { executionId: req.params.executionId, decision, reviewer: req.user?.email, decidedAt: metadata.approvalDecidedAt } });
  }),
);


router.post(
  "/audit",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const { workflowId, executionId, status = "success", action = "audit", message, metadata } = req.body || {};
    const workflow = byId(workflowId);
    if (!workflow) throw new HttpError(404, "Không tìm thấy quy trình");
    const execId = String(executionId || "").trim();
    if (!/^[a-zA-Z0-9._:-]{1,120}$/.test(execId)) throw new HttpError(400, "executionId không hợp lệ");
    const safeAction = String(action || "audit").replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 60) || "audit";
    const level = ["error", "critical", "warn"].includes(req.body?.level) ? req.body.level : "info";
    const existing = await query(
      `SELECT id, created_at FROM activity_logs
       WHERE event_type = 'automation' AND action = $1 AND resource_id = $2
         AND metadata->>'executionId' = $3 LIMIT 1`,
      [safeAction, workflow.id, execId],
    );
    if (existing.rows.length) {
      return res.json({ data: { ...existing.rows[0], executionId: execId, workflowId: workflow.id, created: false } });
    }
    const merged = {
      ...(metadata && typeof metadata === "object" && !Array.isArray(metadata) ? metadata : {}),
      workflowId: workflow.id,
      workflowName: workflow.name,
      executionId: execId,
      status: String(status || "success").slice(0, 40),
    };
    const inserted = await query(
      `INSERT INTO activity_logs (level, event_type, actor_email, resource, resource_id, action, message, metadata)
       VALUES ($1, 'automation', $2, 'automation_workflow', $3, $4, $5, $6::jsonb)
       RETURNING id, created_at`,
      [
        level,
        req.user?.email || "n8n@medicareguard.io",
        workflow.id,
        safeAction,
        String(message || `Kiểm toán tự động ${workflow.name}`).slice(0, 2000),
        JSON.stringify(merged),
      ],
    );
    await recordAudit({
      req,
      action: `automation_${safeAction}`,
      resource: "automation",
      resourceId: workflow.id,
      details: { executionId: execId, status: merged.status, level },
    });
    res.status(201).json({ data: { ...inserted.rows[0], executionId: execId, workflowId: workflow.id, created: true } });
  }),
);

const MITRE_CATALOG = [
  { id: "T1486", tactic: "Impact", name: "Data Encrypted for Impact", description: "Mã hóa dữ liệu mục tiêu để tống tiền (ransomware)." },
  { id: "T1490", tactic: "Impact", name: "Inhibit System Recovery", description: "Xóa shadow copy, backup nhằm cản trở phục hồi." },
  { id: "T1566", tactic: "Initial Access", name: "Phishing", description: "Gửi email/tin nhắn lừa đảo để chiếm thông tin hoặc thực thi mã." },
  { id: "T1078", tactic: "Initial Access / Persistence", name: "Valid Accounts", description: "Sử dụng tài khoản hợp lệ bị lộ hoặc chiếm đoạt." },
  { id: "T1110", tactic: "Credential Access", name: "Brute Force", description: "Thử mật khẩu hàng loạt hoặc credential stuffing." },
  { id: "T1071", tactic: "Command and Control", name: "Application Layer Protocol", description: "Lạm dụng HTTP/DNS/WebSocket để liên lạc C2." },
  { id: "T1059", tactic: "Execution", name: "Command and Scripting Interpreter", description: "Thực thi lệnh PowerShell, bash hoặc cmd độc hại." },
  { id: "T1021", tactic: "Lateral Movement", name: "Remote Services", description: "Di chuyển ngang qua RDP, SMB, WinRM, SSH." },
  { id: "T1055", tactic: "Privilege Escalation", name: "Process Injection", description: "Tiêm mã vào tiến trình để né tránh phát hiện." },
  { id: "T1190", tactic: "Initial Access", name: "Exploit Public-Facing Application", description: "Khai thác lỗ hổng dịch vụ công khai." },
  { id: "T1562", tactic: "Defense Evasion", name: "Impair Defenses", description: "Vô hiệu hóa EDR, antivirus hoặc logging." },
  { id: "T1041", tactic: "Exfiltration", name: "Exfiltration Over C2 Channel", description: "Đánh cắp dữ liệu qua kênh điều khiển." },
  { id: "T1567", tactic: "Exfiltration", name: "Exfiltration Over Web Service", description: "Đẩy dữ liệu ra dịch vụ web/cloud lưu trữ." },
  { id: "T1098", tactic: "Persistence", name: "Account Manipulation", description: "Thay đổi quyền, thêm khóa hoặc tài khoản phụ." },
  { id: "T1136", tactic: "Persistence", name: "Create Account", description: "Tạo tài khoản mới để duy trì truy cập." },
];

router.get(
  "/tools/mitre",
  requirePermission("read"),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || "").trim().slice(0, 120);
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const matched = MITRE_CATALOG.filter((item) => {
      if (!terms.length) return true;
      const haystack = `${item.id} ${item.name} ${item.tactic} ${item.description}`.toLowerCase();
      return terms.some((term) => haystack.includes(term) || item.id.toLowerCase().includes(term));
    });
    const techniques = (matched.length ? matched : MITRE_CATALOG).slice(0, 12);
    let relatedThreats = [];
    try {
      const result = await query(
        `SELECT id, name, severity, status, mitre_tactic, mitre_technique, risk_score
         FROM threats
         WHERE ($1 = '' OR name ILIKE '%' || $1 || '%' OR mitre_tactic ILIKE '%' || $1 || '%'
                OR mitre_technique ILIKE '%' || $1 || '%' OR ioc_value ILIKE '%' || $1 || '%')
         ORDER BY risk_score DESC NULLS LAST LIMIT 10`,
        [q],
      );
      relatedThreats = result.rows;
    } catch (_error) {
      relatedThreats = [];
    }
    res.json({
      data: {
        query: q,
        tactics: [...new Set(techniques.map((item) => item.tactic))],
        techniques,
        relatedThreats,
        source: "MITRE ATT&CK + MedicareGuard threats",
        generatedAt: new Date().toISOString(),
      },
    });
  }),
);

router.get(
  "/tools/asset-risk",
  requirePermission("read"),
  asyncHandler(async (req, res) => {
    const assetQuery = String(req.query.assetId || req.query.q || "").trim().slice(0, 120);
    const result = await query(
      `SELECT id, name, type, criticality, risk_score, ip_address, owner_id, status
       FROM assets
       WHERE ($1 = '' OR id::text = $1 OR name ILIKE '%' || $1 || '%')
       ORDER BY risk_score DESC NULLS LAST, name ASC LIMIT 5`,
      [assetQuery],
    );
    const assets = result.rows;
    if (!assets.length) {
      return res.json({ data: { query: assetQuery, found: false, asset: null, assets: [], riskScore: 0, criticality: "unknown", recommendation: "Không tìm thấy tài sản — hãy kiểm tra lại assetId hoặc tên tài sản.", generatedAt: new Date().toISOString() } });
    }
    const top = assets[0];
    const [alertCount, vulnCount, activeAlerts] = await Promise.all([
      query("SELECT count(*)::int AS total FROM alerts WHERE asset_id = $1 AND status NOT IN ('resolved','false_positive')", [top.id]),
      query("SELECT count(*)::int AS total, max(cvss_score) AS max_cvss FROM vulnerabilities WHERE asset_id = $1 AND status = 'open'", [top.id]),
      query("SELECT id, title, severity, source_ip, risk_score, detected_at FROM alerts WHERE asset_id = $1 ORDER BY detected_at DESC LIMIT 5", [top.id]),
    ]);
    const base = Number(top.risk_score || 0);
    const critBonus = { critical: 12, high: 7, medium: 3, low: 0 }[String(top.criticality || "").toLowerCase()] || 2;
    const openAlerts = alertCount.rows[0]?.total || 0;
    const openVulns = vulnCount.rows[0]?.total || 0;
    const riskScore = Math.min(100, Math.round(Math.max(base, 35 + critBonus + openAlerts * 4 + openVulns * 5 + Number(vulnCount.rows[0]?.max_cvss || 0) * 2)));
    const recommendation = riskScore >= 80 ? "Tài sản trọng yếu rủi ro rất cao: ưu tiên cô lập/giám sát chặt và xử lý lỗ hổng ngay." : riskScore >= 60 ? "Rủi ro cao: rà soát cảnh báo mở, vá lỗ hổng và tăng cường giám sát." : "Rủi ro trung bình/thấp: tiếp tục theo dõi định kỳ.";
    res.json({
      data: {
        query: assetQuery,
        found: true,
        asset: top,
        assets,
        riskScore,
        criticality: top.criticality || "medium",
        openAlerts,
        openVulnerabilities: openVulns,
        maxCvss: Number(vulnCount.rows[0]?.max_cvss || 0),
        recentAlerts: activeAlerts.rows,
        recommendation,
        generatedAt: new Date().toISOString(),
      },
    });
  }),
);

router.get(
  "/tools/compliance",
  requirePermission("read"),
  asyncHandler(async (req, res) => {
    const framework = String(req.query.framework || "").trim().slice(0, 80);
    const result = await query(
      `SELECT id, framework, control_id, title, status, score, description
       FROM compliance_controls
       WHERE ($1 = '' OR framework ILIKE '%' || $1 || '%')
       ORDER BY score ASC NULLS LAST LIMIT 60`,
      [framework],
    );
    const controls = result.rows;
    const frameworkMap = new Map();
    for (const control of controls) {
      const key = control.framework || "Khác";
      if (!frameworkMap.has(key)) frameworkMap.set(key, { framework: key, total: 0, scoreSum: 0, compliant: 0, gaps: 0 });
      const item = frameworkMap.get(key);
      item.total += 1;
      item.scoreSum += Number(control.score || 0);
      if (control.status === "compliant") item.compliant += 1;
      else item.gaps += 1;
    }
    const frameworks = [...frameworkMap.values()].map((item) => ({ framework: item.framework, total: item.total, compliant: item.compliant, gaps: item.gaps, score: Math.round(item.scoreSum / Math.max(1, item.total)) }));
    const overallScore = controls.length ? Math.round(controls.reduce((sum, control) => sum + Number(control.score || 0), 0) / controls.length) : 0;
    res.json({
      data: {
        framework,
        overallScore,
        frameworks,
        controls: controls.slice(0, 30),
        gaps: controls.filter((control) => control.status !== "compliant" || Number(control.score || 0) < 80).slice(0, 15),
        generatedAt: new Date().toISOString(),
      },
    });
  }),
);

router.get(
  "/runtime",
  asyncHandler(async (_req, res) => {
    res.json({ data: await runtimeStatus() });
  }),
);

router.post(
  "/simulate/:action",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const allowed = new Set([
      "edr-telemetry", "edr-isolate", "edr-verify", "network-contain", "intel-reputation",
      "identity-context", "identity-revoke", "identity-verify", "sandbox-detonate",
      "email-quarantine", "email-verify", "vuln-intel", "patch-catalog", "change-request",
      "patch-orchestrate", "patch-verify", "evidence-identity", "evidence-endpoint",
      "evidence-audit", "evidence-pack", "evidence-verify", "evidence-persist",
      "evidence-write", "intel-sync", "notify", "ticket-sync",
    ]);
    if (!allowed.has(req.params.action)) throw new HttpError(404, "Hành động tự động hóa không xác định");
    const result = await simulateAction(req.params.action, req.body || {});
    res.json({ data: { action: result.action, simulated: result.simulated, ...result.data } });
  }),
);

router.post(
  "/executions/:executionId/complete",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const { status, durationMs, nodeCount, metrics, message, workflowId } = req.body || {};
    const result = await finalizeExecution({
      executionId: req.params.executionId,
      workflowId,
      status,
      durationMs,
      nodeCount,
      metrics,
      message,
      actorEmail: req.user?.email,
    });
    await recordAudit({
      req,
      action: "complete_workflow",
      resource: "automation",
      resourceId: result.workflowId || workflowId,
      details: { executionId: req.params.executionId, status: result.status, durationMs: result.durationMs },
    });
    res.json({ data: result });
  }),
);

router.post(
  "/workflows/:id/run",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const workflow = byId(req.params.id);
    if (!workflow) throw new HttpError(404, "Không tìm thấy quy trình");
    const enabled = (await readOverrides())[workflow.id] ?? workflow.enabled;
    if (!enabled) throw new HttpError(409, "Quy trình đang tạm dừng. Hãy bật trước khi chạy.");
    if (workflow.id === "impossible-travel" && !process.env.MG_API_TOKEN) {
      throw new HttpError(503, "Thiếu MG_API_TOKEN để xác thực webhook di chuyển bất khả thi");
    }

    const executionId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    const allowedEntityWorkflows = new Set([
      "ransomware-containment", "phishing-triage", "vulnerability-sla", "compliance-evidence",
      "live-attack-monitor", "ecommerce-fraud-response", "fraud-confirmed-response",
      "ai-incident-summarizer", "incident-triage-agent", "mg-block-ip", "threat-hunt-agent",
      "compliance-ai-audit",
    ]);
    const requestedEntityId = typeof req.body?.entityId === "string" && req.body.entityId.trim()
      ? req.body.entityId.trim().slice(0, 128)
      : null;
    const entityId = requestedEntityId && allowedEntityWorkflows.has(workflow.id)
      ? requestedEntityId
      : await sampleEntity(workflow.id);
    if (workflow.id === "impossible-travel" && !entityId) {
      throw new HttpError(409, "Cần tài khoản không phải quản trị có ít nhất hai phiên hoạt động để chạy mô phỏng");
    }
    const payload = { executionId, workflowId: workflow.id, entityId, mode: "manual", triggeredBy: req.user?.email, startedAt, source: "medicareguard-console" };
    if (workflow.id === "ai-chat-analyst") {
      payload.message = "Tóm tắt tình hình SOC hiện tại và các kẻ tấn công nổi bật";
      payload.conversationId = null;
    }
    if (workflow.id === "ai-incident-summarizer") {
      payload.incidentId = entityId;
    }
    if (workflow.id === "mg-block-ip") {
      payload.ip = entityId;
      payload.reason = "Chạy thử thông báo chặn IP từ SOC console";
      payload.autoBlocked = true;
      payload.triggeredBy = req.user?.email;
    }
    if (workflow.id === "impossible-travel") {
      const currentSession = await query(
        `SELECT s.id FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE lower(u.email) = lower($1) AND s.revoked = false
         ORDER BY s.created_at DESC LIMIT 1`,
        [entityId],
      );
      if (!currentSession.rows.length) {
        throw new HttpError(409, "Không tìm thấy phiên hiện tại để chạy mô phỏng di chuyển bất khả thi");
      }
      payload.ipAddress = "198.51.100.55";
      payload.deviceFingerprint = "medicareguard-demo-device";
      payload.sessionId = currentSession.rows[0].id;
      payload.geoMode = "demo";
      payload.timestamp = startedAt;
    }
    if (workflow.id === "incident-triage-agent") {
      payload.incidentId = entityId;
    }
    if (workflow.id === "threat-hunt-agent") {
      payload.triggeredBy = req.user?.email;
      payload.manual = true;
    }
    if (workflow.id === "compliance-ai-audit") {
      payload.framework = "";
      payload.triggeredBy = req.user?.email;
    }
    let status = "queued";
    let dispatched = false;

    try {
      const headers = { "Content-Type": "application/json" };
      if (workflow.id === "impossible-travel") {
        headers.Authorization = `Bearer ${process.env.MG_API_TOKEN}`;
      }
      const configuredAiTimeout = Number(process.env.N8N_AI_CHAT_TIMEOUT_MS);
      const aiWorkflow = workflow.id === "ai-chat-analyst" || workflow.id === "ai-incident-summarizer";
      const dispatchTimeoutMs = aiWorkflow
        ? Math.max(5000, Number.isFinite(configuredAiTimeout) && configuredAiTimeout > 0 ? configuredAiTimeout : 15000)
        : 2500;
      const response = await fetch(`${n8nBaseUrl()}${workflow.webhook}`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(dispatchTimeoutMs),
      });
      if (response.ok) {
        status = "dispatched";
        dispatched = true;
      }
    } catch (_error) {
      status = "queued";
    }

    const durationMs = Math.max(1, Date.now() - new Date(startedAt).getTime());
    await recordActivity({
      level: dispatched ? "info" : "warn",
      eventType: "automation",
      req,
      resource: "automation_workflow",
      resourceId: workflow.id,
      action: "run",
      message: dispatched ? `Đã gửi quy trình tới n8n: ${workflow.name}` : `Đã xếp hàng quy trình (n8n ngoại tuyến): ${workflow.name}`,
      metadata: { executionId, workflowId: workflow.id, workflowName: workflow.name, status, mode: "manual", durationMs, nodeCount: workflow.nodeCount, triggeredBy: req.user?.email },
    });
    await recordAudit({ req, action: "run_workflow", resource: "automation", resourceId: workflow.id, details: { executionId, status } });

    res.status(202).json({
      data: {
        executionId,
        workflowId: workflow.id,
        workflowName: workflow.name,
        status,
        dispatched,
        n8n: n8nUiUrl(),
        n8nUrl: `${n8nUiUrl()}/workflow/${workflow.id}`,
        webhook: workflow.webhook,
        nodeCount: workflow.nodeCount,
        startedAt,
        durationMs,
        message: dispatched ? "Đã gửi quy trình tới n8n" : "Đã xếp hàng quy trình — API không thể kết nối tới n8n",
      },
    });
  }),
);

router.patch(
  "/workflows/:id",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const workflow = byId(req.params.id);
    if (!workflow) throw new HttpError(404, "Không tìm thấy quy trình");
    if (typeof req.body.enabled !== "boolean") throw new HttpError(400, "enabled phải là kiểu boolean");
    const key = `automation.workflow.${workflow.id}.enabled`;
    await query(
      `INSERT INTO settings (key, value, scope, description, updated_by) VALUES ($1,$2,'automation',$3,$4)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [key, JSON.stringify(req.body.enabled), `Bật hoặc tạm dừng ${workflow.name}`, req.user?.id || null],
    );
    await recordAudit({ req, action: req.body.enabled ? "enable_workflow" : "pause_workflow", resource: "automation", resourceId: workflow.id });
    res.json({ data: { id: workflow.id, enabled: req.body.enabled, status: req.body.enabled ? "active" : "paused" } });
  }),
);

router.post(
  "/block-ip",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const ip = String(req.body?.ip || "").trim();
    if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) throw new HttpError(400, "IP không hợp lệ");
    const reason = String(req.body?.reason || "Manual block from SOC dashboard").replace(/\s+/g, " ").trim().slice(0, 240) || "Manual block from SOC dashboard";
    const auto = req.body?.auto === true;
    const result = await blockIpRule({
      req,
      ip,
      reason,
      alertId: req.body?.alertId || null,
      orderId: req.body?.orderId || null,
      executionId: req.body?.executionId ? String(req.body.executionId).slice(0, 80) : null,
      source: String(req.body?.source || (auto ? "automation" : "manual")).slice(0, 80),
      auto,
      notify: req.body?.notify !== false,
    });
    res.json({
      data: {
        ip: result.ip,
        reason,
        blocked: result.blocked,
        skipped: result.skipped,
        skipReason: result.skipReason,
        alreadyBlocked: result.alreadyBlocked,
        ruleId: result.ruleId,
        dispatched: result.dispatched,
      },
    });
  }),
);

router.post(
  "/auto-block-attacks",
  requirePermission("write"),
  asyncHandler(async (req, res) => {
    const source = String(req.body?.source || "automation").slice(0, 80);
    const executionId = req.body?.executionId ? String(req.body.executionId).slice(0, 80) : null;
    let attacks = Array.isArray(req.body?.attacks) ? req.body.attacks.slice(0, 50) : null;
    if (!attacks) {
      const recent = await query(
        `SELECT id, title, severity, source_ip, risk_score
         FROM alerts
         WHERE detected_at > now() - interval '24 hours'
           AND severity IN ('critical', 'high')
           AND source_ip IS NOT NULL AND source_ip <> ''
           AND COALESCE(metadata->>'autoBlocked', 'false') <> 'true'
         ORDER BY risk_score DESC NULLS LAST, detected_at DESC
         LIMIT 50`,
      );
      attacks = recent.rows;
    }
    const summary = await autoBlockAttacks({ req, attacks, executionId, source });
    res.json({ data: { source, executionId, ...summary } });
  }),
);

module.exports = router;
