import crypto from "node:crypto";

const workflowId = "insider-threat-detection";
const workflowName = "Phát hiện Mối đe dọa Nội bộ";
const webhookPath = "mg-insider-threat";

const nodeId = (name) => {
  const hex = crypto.createHash("sha256").update(`medicareguard:${workflowId}:${name}`).digest("hex").slice(0, 32).split("");
  hex[12] = "5";
  hex[16] = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8).join("")}-${hex.slice(8, 12).join("")}-${hex.slice(12, 16).join("")}-${hex.slice(16, 20).join("")}-${hex.slice(20).join("")}`;
};

const node = (name, type, typeVersion, parameters, position, extra = {}) => ({
  name,
  type,
  typeVersion,
  parameters,
  position,
  id: nodeId(name),
  ...extra,
});

const code = (name, jsCode, position) =>
  node(name, "n8n-nodes-base.code", 2, { jsCode }, position, { onError: "stopWorkflow" });

const http = (name, method, url, jsonBody, position, extra = {}) =>
  node(name, "n8n-nodes-base.httpRequest", 4.2, {
    method,
    url,
    sendHeaders: true,
    headerParameters: { parameters: [
      { name: "Authorization", value: "={{ 'Bearer ' + ($env.MG_API_TOKEN || '') }}" },
      { name: "Content-Type", value: "application/json" },
    ] },
    ...(jsonBody ? { sendBody: true, contentType: "json", specifyBody: "json", jsonBody } : {}),
    options: { timeout: 15000 },
  }, position, { onError: "stopWorkflow", ...extra });

const ifNode = (name, leftValue, rightValue, position) =>
  node(name, "n8n-nodes-base.if", 2, {
    conditions: {
      options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 },
      conditions: [{
        id: nodeId(`${name}:condition`),
        leftValue,
        rightValue,
        operator: { type: typeof rightValue === "boolean" ? "boolean" : "number", operation: typeof rightValue === "boolean" ? "equals" : "gte" },
      }],
      combinator: "and",
    },
    options: {},
  }, position);

const postgres = (name, query, position) =>
  node(name, "n8n-nodes-base.postgres", 2.5, {
    operation: "executeQuery",
    query,
    options: {},
  }, position, {
    credentials: { postgres: { id: "mg-postgres-credential", name: "MedicareGuard PostgreSQL" } },
    onError: "stopWorkflow",
  });

const sticky = (name, content, position, width, height, color) =>
  node(name, "n8n-nodes-base.stickyNote", 1, { content, width, height, color }, position);

export const scoreInsiderThreat = (rows) => {
  if (!Array.isArray(rows)) throw new TypeError("telemetry rows must be an array");
  const telemetry = rows.map((row) => {
    const numbers = {
      eventCount: Number(row.event_count),
      offHoursEvents: Number(row.off_hours_events),
      bulkChanges: Number(row.bulk_changes),
      deniedAccesses: Number(row.denied_accesses),
      elevatedChanges: Number(row.elevated_changes),
      baselineDeviation: Number(row.baseline_deviation),
    };
    if (Object.values(numbers).some((value) => !Number.isFinite(value) || value < 0)) {
      throw new TypeError("telemetry contains invalid numeric values");
    }
    return {
      ...numbers,
      role: String(row.role_name || "unknown").toLowerCase(),
      resourceCategory: String(row.resource_category || "other").toLowerCase(),
      actionCategory: String(row.action_category || "other").toLowerCase(),
    };
  });

  const sum = (field) => telemetry.reduce((total, row) => total + row[field], 0);
  const eventCount = sum("eventCount");
  const offHoursEvents = sum("offHoursEvents");
  const bulkChanges = sum("bulkChanges");
  const deniedAccesses = sum("deniedAccesses");
  const elevatedChanges = sum("elevatedChanges");
  const baselineDeviation = Math.max(0, ...telemetry.map((row) => row.baselineDeviation));
  const sensitiveEvents = telemetry
    .filter((row) => ["clinical", "identity"].includes(row.resourceCategory))
    .reduce((total, row) => total + row.eventCount, 0);
  const roles = [...new Set(telemetry.map((row) => row.role))].slice(0, 8);
  const resourceCategories = [...new Set(telemetry.map((row) => row.resourceCategory))].slice(0, 8);
  const actionCategories = [...new Set(telemetry.map((row) => row.actionCategory))].slice(0, 8);

  let riskScore = 0;
  if (offHoursEvents >= 5) riskScore += 25;
  else if (offHoursEvents > 0) riskScore += 15;
  if (bulkChanges >= 10) riskScore += 25;
  else if (bulkChanges >= 5) riskScore += 15;
  if (deniedAccesses >= 5) riskScore += 20;
  else if (deniedAccesses >= 2) riskScore += 12;
  else if (deniedAccesses > 0) riskScore += 6;
  if (elevatedChanges > 0) riskScore += 25;
  if (baselineDeviation >= 4) riskScore += 20;
  else if (baselineDeviation >= 2) riskScore += 10;
  if (sensitiveEvents > 0 && (offHoursEvents > 0 || elevatedChanges > 0)) riskScore += 10;
  if (eventCount >= 25) riskScore += 10;
  riskScore = Math.min(100, riskScore);

  const severity = riskScore >= 80 ? "critical" : riskScore >= 60 ? "high" : riskScore >= 40 ? "medium" : "low";
  return {
    eventCount,
    offHoursEvents,
    bulkChanges,
    deniedAccesses,
    elevatedChanges,
    sensitiveEvents,
    baselineDeviation: Math.round(baselineDeviation * 100) / 100,
    roles,
    resourceCategories,
    actionCategories,
    riskScore,
    severity,
    alertRequired: eventCount > 0 && riskScore >= 40,
  };
};

const telemetryQuery = `WITH recent_activity AS (
  SELECT l.actor_email,
         CASE WHEN lower(COALESCE(r.name, '')) IN ('admin', 'analyst', 'viewer', 'security')
              THEN lower(r.name) ELSE 'other' END AS role_name,
         CASE
           WHEN lower(COALESCE(l.resource, '')) ~ '(patient|medical|clinical|prescription|health)' THEN 'clinical'
           WHEN lower(COALESCE(l.resource, '')) ~ '(user|account|role|permission|policy)' THEN 'identity'
           WHEN lower(COALESCE(l.resource, '')) ~ '(order|payment|customer)' THEN 'commerce'
           ELSE 'operational'
         END AS resource_category,
         CASE
           WHEN lower(l.action) = 'access_denied' THEN 'access_denied'
           WHEN lower(l.action) LIKE 'bulk_%' THEN 'bulk_change'
           WHEN lower(l.action) IN ('create', 'update', 'delete', 'update_permissions') THEN 'change'
           WHEN lower(l.action) = 'data_export' THEN 'data_access'
           WHEN lower(l.action) LIKE 'login%' THEN 'authentication'
           ELSE 'other'
         END AS action_category,
         CASE WHEN extract(hour FROM (l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')) NOT BETWEEN 7 AND 18
              THEN true ELSE false END AS outside_hours,
         count(*)::numeric AS event_count,
         COALESCE(sum(CASE
           WHEN lower(l.action) LIKE 'bulk_%' AND l.details->>'count' ~ '^[0-9]{1,9}$'
             THEN LEAST((l.details->>'count')::numeric, 1000000000)
           WHEN lower(l.action) LIKE 'bulk_%' AND jsonb_typeof(l.details->'ids') = 'array'
             THEN jsonb_array_length(l.details->'ids')::numeric
           ELSE 1
         END), 0)::numeric AS affected_count
  FROM audit_logs l
  LEFT JOIN users u ON lower(u.email) = lower(l.actor_email)
  LEFT JOIN roles r ON r.id = u.role_id
  WHERE l.actor_email IS NOT NULL
    AND l.created_at > now() - interval '15 minutes'
    AND lower(l.action) IN ('access_denied', 'create', 'update', 'delete', 'update_permissions', 'data_export',
                            'bulk_create', 'bulk_update', 'bulk_delete', 'login')
  GROUP BY l.actor_email, r.name, resource_category, action_category, outside_hours
), baseline_activity AS (
  SELECT l.actor_email,
         CASE
           WHEN lower(COALESCE(l.resource, '')) ~ '(patient|medical|clinical|prescription|health)' THEN 'clinical'
           WHEN lower(COALESCE(l.resource, '')) ~ '(user|account|role|permission|policy)' THEN 'identity'
           WHEN lower(COALESCE(l.resource, '')) ~ '(order|payment|customer)' THEN 'commerce'
           ELSE 'operational'
         END AS resource_category,
         CASE
           WHEN lower(l.action) = 'access_denied' THEN 'access_denied'
           WHEN lower(l.action) LIKE 'bulk_%' THEN 'bulk_change'
           WHEN lower(l.action) IN ('create', 'update', 'delete', 'update_permissions') THEN 'change'
           WHEN lower(l.action) = 'data_export' THEN 'data_access'
           WHEN lower(l.action) LIKE 'login%' THEN 'authentication'
           ELSE 'other'
         END AS action_category,
         count(*)::numeric / 30 AS events_per_day
  FROM audit_logs l
  WHERE l.actor_email IS NOT NULL
    AND l.created_at BETWEEN now() - interval '30 days' AND now() - interval '15 minutes'
    AND lower(l.action) IN ('access_denied', 'create', 'update', 'delete', 'update_permissions', 'data_export',
                            'bulk_create', 'bulk_update', 'bulk_delete', 'login')
  GROUP BY l.actor_email, resource_category, action_category
), actor_metrics AS (
  SELECT recent.actor_email,
         recent.role_name,
         recent.resource_category,
         recent.action_category,
         recent.outside_hours,
         recent.event_count,
         recent.affected_count,
         COALESCE(baseline.events_per_day, 0)::numeric AS events_per_day,
         recent.event_count / GREATEST(1, COALESCE(baseline.events_per_day, 0) / 96) AS baseline_deviation
  FROM recent_activity recent
  LEFT JOIN baseline_activity baseline
    ON lower(baseline.actor_email) = lower(recent.actor_email)
   AND baseline.resource_category = recent.resource_category
   AND baseline.action_category = recent.action_category
), grouped_activity AS (
  SELECT role_name,
         resource_category,
         action_category,
         sum(event_count)::numeric AS event_count,
         sum(event_count) FILTER (WHERE outside_hours)::numeric AS off_hours_events,
         sum(affected_count) FILTER (WHERE action_category = 'bulk_change'
           OR (action_category = 'change' AND event_count >= 10))::numeric AS bulk_changes,
         sum(event_count) FILTER (WHERE action_category = 'access_denied')::numeric AS denied_accesses,
         sum(affected_count) FILTER (WHERE action_category IN ('change', 'bulk_change')
           AND role_name NOT IN ('admin', 'security')
           AND resource_category IN ('clinical', 'identity'))::numeric AS elevated_changes,
         max(baseline_deviation)::numeric AS baseline_deviation
  FROM actor_metrics
  GROUP BY role_name, resource_category, action_category
)
SELECT COALESCE(json_agg(row_to_json(events)), '[]'::json) AS rows
FROM grouped_activity events;`;

const authCode = `const body = $json.body ?? $json;
const headers = $json.headers || {};
const authorization = String(headers.authorization || headers.Authorization || '');
const bearer = authorization.match(/^Bearer\\s+([^\\s]+)$/i);
const expected = String($env.MG_API_TOKEN || '');
if (expected.length < 32 || !bearer || bearer[1] !== expected) throw new Error('Webhook authentication failed');
const mode = String(body.mode || '');
if (!['demo', 'live'].includes(mode)) throw new Error('mode must be demo or live');
const executionId = String(body.executionId || '');
if (!/^[a-zA-Z0-9._:-]{1,64}$/.test(executionId)) throw new Error('executionId is invalid');
const startedAt = new Date(body.startedAt || Date.now());
if (!Number.isFinite(startedAt.getTime()) || Math.abs(Date.now() - startedAt.getTime()) > 300000) throw new Error('startedAt is invalid or outside the five-minute window');
return [{ json: { executionId, mode, startedAt: startedAt.toISOString(), workflowId: '${workflowId}', receivedAt: new Date().toISOString() } }];`;

const demoCode = `return [{ json: { rows: [
  { role_name: 'viewer', resource_category: 'clinical', action_category: 'bulk_change', event_count: 38, off_hours_events: 38, bulk_changes: 38, denied_accesses: 2, elevated_changes: 38, baseline_deviation: 8 },
  { role_name: 'analyst', resource_category: 'operational', action_category: 'authentication', event_count: 2, off_hours_events: 0, bulk_changes: 0, denied_accesses: 0, elevated_changes: 0, baseline_deviation: 1 }
] } }];`;

const scoreCode = `let base;
try {
  base = $('02 · Xác thực & kiểm tra đầu vào').first().json;
} catch {
  base = $('02A · Tạo ngữ cảnh lịch quét').first().json;
}
const payload = $json.rows ?? [];
const rows = Array.isArray(payload) ? payload : typeof payload === 'string' ? JSON.parse(payload) : [];
const result = (${scoreInsiderThreat.toString()})(rows);
return [{ json: { ...base, ...result } }];`;

const scheduleCode = `return [{ json: {
  executionId: String($execution.id || ('scheduled-' + Date.now())).slice(0, 64),
  mode: 'live',
  workflowId: '${workflowId}',
  startedAt: new Date().toISOString(),
  receivedAt: new Date().toISOString(),
  source: 'scheduled-scan'
} }];`;

const aiCode = `const base = $('06 · Chấm điểm hành vi theo quy tắc').first().json;
const response = $json || {};
const text = response.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
let analysis;
let aiAvailable = false;
try {
  const parsed = JSON.parse(text);
  if (typeof parsed.summary !== 'string' || parsed.summary.length > 700
      || !Number.isFinite(Number(parsed.confidence)) || Number(parsed.confidence) < 0 || Number(parsed.confidence) > 1
      || !['low', 'medium', 'high'].includes(parsed.falsePositiveRisk)
      || !Array.isArray(parsed.findings) || parsed.findings.length > 5
      || parsed.findings.some((item) => typeof item !== 'string' || item.length > 160)) {
    throw new Error('Gemini response failed schema validation');
  }
  analysis = { summary: parsed.summary, confidence: Number(parsed.confidence), falsePositiveRisk: parsed.falsePositiveRisk, findings: parsed.findings };
  aiAvailable = true;
} catch (error) {
  analysis = {
    summary: base.eventCount ? 'Phân tích AI không khả dụng; giữ nguyên điểm rủi ro và bằng chứng xác định.' : 'Không có hành vi đáng ngờ trong cửa sổ phân tích.',
    confidence: 0,
    falsePositiveRisk: base.eventCount ? 'medium' : 'low',
    findings: base.eventCount ? ['Cần chuyên viên SOC kiểm tra bằng chứng tổng hợp và ngữ cảnh nghiệp vụ.'] : [],
  };
}
return [{ json: { ...base, aiAnalysis: analysis, aiAvailable } }];`;

export const registry = {
  id: workflowId,
  name: workflowName,
  description: "Phát hiện truy cập ngoài giờ, thay đổi hàng loạt, truy cập bị từ chối và sai lệch baseline theo vai trò/tài nguyên.",
  category: "Phát hiện hành vi",
  trigger: "Webhook · audit log hệ thống",
  webhook: `/webhook/${webhookPath}`,
  schedule: "Webhook · quét mỗi 5 phút",
  status: "active",
  enabled: true,
  version: "1.0.0",
  owner: "Tự động hóa SOC",
  targetSla: "5 phút",
  nodeCount: 17,
  tags: ["insider-threat", "audit-log", "off-hours", "baseline"],
  integrations: ["PostgreSQL", "MedicareGuard API", "Gemini AI", "Telegram"],
  stages: [
    { name: "Tiếp nhận", detail: "Xác thực webhook, chế độ thực thi và độ mới của request." },
    { name: "Làm giàu", detail: "Đối chiếu audit log với vai trò, loại tài nguyên và baseline 30 ngày; không xuất danh tính." },
    { name: "Đánh giá", detail: "Tính điểm xác định cho truy cập ngoài giờ, thay đổi hàng loạt, quyền và sai lệch hành vi." },
    { name: "Phân tích AI", detail: "Gemini chỉ giải thích bằng chứng tổng hợp; xác thực schema và dùng fallback xác định." },
    { name: "Cảnh báo", detail: "Tạo alert idempotent và ghi bằng chứng; không tự động khóa tài khoản hoặc xóa dữ liệu." },
    { name: "SOC xử lý", detail: "Chuyển alert tới chuyên viên để xác minh và quyết định biện pháp tiếp theo." },
  ],
};

export const buildInsiderThreatWorkflow = () => {
  const names = {
    webhook: "01 · Webhook nhật ký kiểm toán",
    validate: "02 · Xác thực & kiểm tra đầu vào",
    schedule: "00 · Lịch quét mỗi 5 phút",
    scheduleContext: "02A · Tạo ngữ cảnh lịch quét",
    mode: "03 · Chọn chế độ demo/live",
    demo: "04 · Tạo hành vi demo tổng hợp",
    query: "05 · Đọc audit log & baseline",
    score: "06 · Chấm điểm hành vi theo quy tắc",
    gate: "07 · Có dấu hiệu cần cảnh báo?",
    gemini: "08 · Gemini phân tích bằng chứng tổng hợp",
    ai: "09 · Kiểm tra đầu ra AI & fallback",
    alert: "10 · Tạo cảnh báo MedicareGuard",
    alertCreated: "11 · Cảnh báo mới?",
    evidence: "12 · Lưu bằng chứng tổng hợp",
    notify: "13 · Telegram đã cấu hình?",
    telegram: "14 · Thông báo SOC",
    complete: "15 · Ghi nhận kết quả execution",
  };
  const position = (index, y = 0) => [index * 250, y];
  const main = (target) => [{ node: target, type: "main", index: 0 }];
  const apiUrl = (suffix) => `={{ ($env.MG_API_URL || 'http://localhost:4000/api') + '${suffix}' }}`;
  const scoreRef = `$('${names.score}').first().json`;
  const aiRef = `$('${names.ai}').first().json`;
  const alertPayload = `={{ JSON.stringify({
    title: 'Hành vi nội bộ bất thường — ' + ${scoreRef}.severity,
    description: 'Phát hiện ' + ${scoreRef}.eventCount + ' sự kiện; ngoài giờ: ' + ${scoreRef}.offHoursEvents + ', thay đổi hàng loạt: ' + ${scoreRef}.bulkChanges + ', truy cập bị từ chối: ' + ${scoreRef}.deniedAccesses + '. Điểm rủi ro ' + ${scoreRef}.riskScore + '/100. Không có định danh người dùng trong bằng chứng.',
    severity: ${scoreRef}.severity,
    status: 'open',
    source: '${workflowName}',
    risk_score: ${scoreRef}.riskScore,
    confidence: Math.max(50, Math.min(95, Math.round(50 + ${scoreRef}.riskScore / 2))),
    tags: ['insider-threat', 'audit-log', 'human-review'],
    metadata: {
      dedupeKey: '${workflowId}:' + Math.floor(Date.now() / 900000) + ':' + ${scoreRef}.severity + ':' + (${scoreRef}.resourceCategories.map((value) => String(value).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 16)).sort().slice(0, 4).join('-') || 'other')
    }
  }) }}`;
  const evidencePayload = `={{ JSON.stringify({
    level: 'warn',
    event_type: 'security',
    resource: 'insider_threat',
    resource_id: $('${names.alert}').first().json.data.id,
    action: 'detect',
    message: 'Phát hiện dấu hiệu hành vi nội bộ bất thường; chỉ lưu số liệu tổng hợp, không lưu định danh.',
    metadata: {
      workflowId: '${workflowId}',
      executionId: ${scoreRef}.executionId,
      riskScore: ${scoreRef}.riskScore,
      eventCount: ${scoreRef}.eventCount,
      offHoursEvents: ${scoreRef}.offHoursEvents,
      bulkChanges: ${scoreRef}.bulkChanges,
      deniedAccesses: ${scoreRef}.deniedAccesses,
      elevatedChanges: ${scoreRef}.elevatedChanges,
      sensitiveEvents: ${scoreRef}.sensitiveEvents,
      baselineDeviation: ${scoreRef}.baselineDeviation,
      roles: ${scoreRef}.roles,
      resourceCategories: ${scoreRef}.resourceCategories,
      actionCategories: ${scoreRef}.actionCategories,
      aiAnalysis: ${aiRef}.aiAnalysis
    }
  }) }}`;
  const alertGate = ifNode(names.gate, `={{ $('${names.score}').first().json.alertRequired }}`, true, position(6));
  const alertCreatedGate = ifNode(names.alertCreated, `={{ $('${names.alert}').first().json.created }}`, true, position(10, -120));
  const notificationGate = ifNode(names.notify, "={{ Boolean($env.TELEGRAM_BOT_TOKEN && $env.TELEGRAM_CHAT_ID) }}", true, position(12));
  const telegram = node(names.telegram, "n8n-nodes-base.telegram", 1.2, {
    resource: "message",
    operation: "sendMessage",
    chatId: "={{ $env.TELEGRAM_CHAT_ID || '' }}",
    text: `={{ 'MEDICAREGUARD · Cảnh báo hành vi nội bộ\\nMức độ: ' + ${scoreRef}.severity + ' · Rủi ro: ' + ${scoreRef}.riskScore + '/100\\nSố sự kiện: ' + ${scoreRef}.eventCount + ' · Ngoài giờ: ' + ${scoreRef}.offHoursEvents + '\\nThay đổi hàng loạt: ' + ${scoreRef}.bulkChanges + ' · Sai lệch baseline: ' + ${scoreRef}.baselineDeviation + 'x\\nAlert: ' + $('${names.alert}').first().json.data.id + '\\nKhông tự động containment; SOC cần xác minh.' }}`,
    additionalFields: { appendAttribution: false },
  }, position(13), {
    credentials: { telegramApi: { id: "mg-telegram-credential", name: "MedicareGuard Telegram" } },
    onError: "stopWorkflow",
    retryOnFail: true,
    maxTries: 2,
    waitBetweenTries: 1500,
  });

  const nodes = [
    node(names.schedule, "n8n-nodes-base.scheduleTrigger", 1.2, {
      rule: { interval: [{ field: "minutes", minutesInterval: 5 }] },
    }, [-250, 220]),
    node(names.webhook, "n8n-nodes-base.webhook", 2, { httpMethod: "POST", path: webhookPath, responseMode: "onReceived", options: {} }, position(0), { webhookId: nodeId("webhook") }),
    code(names.validate, authCode, position(1)),
    code(names.scheduleContext, scheduleCode, position(1, 220)),
    ifNode(names.mode, `={{ $('${names.validate}').first().json.mode === 'demo' }}`, true, position(2)),
    code(names.demo, demoCode, position(3, -120)),
    postgres(names.query, telemetryQuery, position(3, 120)),
    code(names.score, scoreCode, position(4)),
    alertGate,
    node(names.gemini, "n8n-nodes-base.httpRequest", 4.2, {
      method: "POST",
      url: "={{ 'https://generativelanguage.googleapis.com/v1beta/models/' + ($env.GEMINI_MODEL || 'gemini-2.0-flash') + ':generateContent' }}",
      sendHeaders: true,
      headerParameters: { parameters: [
        { name: "x-goog-api-key", value: "={{ $env.GEMINI_API_KEY || '' }}" },
        { name: "Content-Type", value: "application/json" },
      ] },
      sendBody: true,
      contentType: "json",
      specifyBody: "json",
      jsonBody: `={{ JSON.stringify({
        contents: [{ parts: [{ text: 'Phân tích bằng chứng SOC đã được tổng hợp và ẩn danh. Không suy diễn danh tính hoặc dữ liệu y tế; không quyết định hành động phản ứng. Trả JSON đúng schema gồm summary (string tối đa 700 ký tự), confidence (0..1), falsePositiveRisk (low|medium|high), findings (mảng tối đa 5 chuỗi ngắn). Bằng chứng: ' + JSON.stringify({
          riskScore: ${scoreRef}.riskScore,
          severity: ${scoreRef}.severity,
          eventCount: ${scoreRef}.eventCount,
          offHoursEvents: ${scoreRef}.offHoursEvents,
          bulkChanges: ${scoreRef}.bulkChanges,
          deniedAccesses: ${scoreRef}.deniedAccesses,
          elevatedChanges: ${scoreRef}.elevatedChanges,
          sensitiveEvents: ${scoreRef}.sensitiveEvents,
          baselineDeviation: ${scoreRef}.baselineDeviation,
          roles: ${scoreRef}.roles,
          resourceCategories: ${scoreRef}.resourceCategories,
          actionCategories: ${scoreRef}.actionCategories
        }) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      }) }}`,
      options: { timeout: 12000 },
    }, position(7), { onError: "continueRegularOutput", retryOnFail: true, maxTries: 2, waitBetweenTries: 1500 }),
    code(names.ai, aiCode, position(8)),
    http(names.alert, "POST", apiUrl("/alerts"), alertPayload, position(9)),
    alertCreatedGate,
    http(names.evidence, "POST", apiUrl("/logs"), evidencePayload, position(11)),
    notificationGate,
    telegram,
    http(names.complete, "POST", `={{ ($env.MG_API_URL || 'http://localhost:4000/api') + '/automation/executions/' + ${scoreRef}.executionId + '/complete' }}`,
      `={{ JSON.stringify({
        workflowId: '${workflowId}',
        status: 'success',
        durationMs: Math.max(1, Date.now() - new Date(${scoreRef}.startedAt).getTime()),
        nodeCount: ${registry.nodeCount},
        metrics: {
          risk_score: ${scoreRef}.riskScore,
          detections: ${scoreRef}.eventCount,
          alert_created: ${scoreRef}.alertRequired,
          mode: ${scoreRef}.mode
        },
        message: ${scoreRef}.alertRequired ? 'Đã tạo cảnh báo hành vi nội bộ bất thường' : 'Quét audit log hoàn tất, không có dấu hiệu vượt ngưỡng'
      }) }}`, position(13)),
    sticky("Ghi chú — Tiếp nhận & dữ liệu", "# Phát hiện Mối đe dọa Nội bộ\nWebhook chỉ chấp nhận service bearer token hợp lệ, execution mới và chế độ demo/live rõ ràng. Demo dùng dữ liệu tổng hợp; live đọc audit log và baseline 30 ngày.\n\nTruy vấn không xuất email, IP, resource ID hoặc nội dung audit sang n8n, AI hay thông báo.", [0, -420], 1500, 210, 4),
    sticky("Ghi chú — Chấm điểm & kiểm soát", "## Dấu hiệu, phân tích và human review\nĐiểm xác định kết hợp thời gian truy cập, thay đổi hàng loạt, truy cập bị từ chối, quyền, độ nhạy tài nguyên và sai lệch baseline. Gemini chỉ diễn giải số liệu tổng hợp, có kiểm tra schema và fallback.\n\nAlert được chuyển cho SOC để xác minh. Không tự khóa tài khoản, thu hồi phiên, xóa dữ liệu hoặc containment.", [1550, -420], 1600, 210, 3),
  ];

  const connections = {
    [names.schedule]: { main: [main(names.scheduleContext)] },
    [names.scheduleContext]: { main: [main(names.query)] },
    [names.webhook]: { main: [main(names.validate)] },
    [names.validate]: { main: [main(names.mode)] },
    [names.mode]: { main: [main(names.demo), main(names.query)] },
    [names.demo]: { main: [main(names.score)] },
    [names.query]: { main: [main(names.score)] },
    [names.score]: { main: [main(names.gate)] },
    [names.gate]: { main: [main(names.gemini), main(names.complete)] },
    [names.gemini]: { main: [main(names.ai)] },
    [names.ai]: { main: [main(names.alert)] },
    [names.alert]: { main: [main(names.alertCreated)] },
    [names.alertCreated]: { main: [main(names.evidence), main(names.complete)] },
    [names.evidence]: { main: [main(names.notify)] },
    [names.notify]: { main: [main(names.telegram), main(names.complete)] },
    [names.telegram]: { main: [main(names.complete)] },
  };

  return {
    id: workflowId,
    name: workflowName,
    active: false,
    nodes,
    connections,
    settings: { executionOrder: "v1", saveExecutionProgress: true, saveManualExecutions: true, timezone: "Asia/Ho_Chi_Minh" },
    staticData: null,
    pinData: {},
    meta: { templateCredsSetupCompleted: true, workflowDescription: registry.description },
    tags: [{ name: "MedicareGuard" }, { name: workflowId }],
  };
};
