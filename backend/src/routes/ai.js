const express = require("express");
const rateLimit = require("express-rate-limit");
const config = require("../config/env");
const { query } = require("../config/db");
const { asyncHandler, HttpError } = require("../utils/http");
const { requirePermission } = require("../middleware/auth");
const { chat, analyzeAlert, getContext, intentOf, getDynamicSuggestions, compose } = require("../services/ai");
const { inspectMessage } = require("../services/llm/guardrails");
const { recordActivity } = require("../services/audit");

const router = express.Router();

const FALLBACK_SUGGESTIONS = [
  "Tóm tắt tình hình an ninh hiện tại",
  "Ai là 5 kẻ tấn công hàng đầu hiện nay?",
  "Tài sản nào có điểm rủi ro cao nhất?",
  "Có sự cố nào sắp vi phạm SLA không?",
  "Hiển thị phân bố tấn công theo quốc gia",
  "Chúng ta nên khắc phục gì trước?",
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (value) => typeof value === "string" && UUID_RE.test(value);

const isOwnerOrAdmin = (req, ownerId) => req.user?.role === "admin" || (ownerId && ownerId === req.user?.id);

const chatLimiter = rateLimit({
  windowMs: config.llm?.rateLimit?.windowMs || 10 * 60 * 1000,
  limit: config.llm?.rateLimit?.max || 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip,
  validate: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: "Bạn đã gửi quá nhiều yêu cầu AI. Vui lòng thử lại sau ít phút.",
      code: "AI_RATE_LIMITED",
    });
  },
});

const configuredModels = () => {
  const providers = [
    {
      provider: "groq",
      id: config.groq?.model || "openai/gpt-oss-120b",
      name: "Groq · " + (config.groq?.model || "openai/gpt-oss-120b"),
      description: "Suy luận nhanh cho phân tích SOC thời gian thực",
      requiresKey: true,
      available: Boolean(config.groq?.apiKey),
    },
    {
      provider: "openai",
      id: config.openai?.model || "gpt-4o-mini",
      name: "OpenAI · " + (config.openai?.model || "gpt-4o-mini"),
      description: "Mô hình lập luận đa năng cho điều tra chuyên sâu",
      requiresKey: true,
      available: Boolean(config.openai?.apiKey),
    },
    {
      provider: "gemini",
      id: config.gemini?.model || "gemini-2.0-flash",
      name: "Gemini · " + (config.gemini?.model || "gemini-2.0-flash"),
      description: "Mô hình đa phương thức của Google DeepMind",
      requiresKey: true,
      available: Boolean(config.gemini?.apiKey),
    },
    {
      provider: "ollama",
      id: config.ollama?.model || "llama3.1",
      name: "Ollama · " + (config.ollama?.model || "llama3.1"),
      description: "Mô hình nội bộ chạy qua Ollama, dữ liệu không rời hạ tầng",
      requiresKey: false,
      available: Boolean(config.ollama?.baseUrl),
    },
  ];
  const available = providers.filter((item) => item.available);
  const list = available.length
    ? available
    : [
        {
          provider: "database-fallback",
          id: "medicareguard-analyst",
          name: "MedicareGuard Analyst (database fallback)",
          description: "Tổng hợp xác định trực tiếp từ PostgreSQL khi chưa cấu hình LLM provider",
          requiresKey: false,
          available: true,
        },
      ];
  return list.map((item, index) => ({ ...item, default: index === 0 }));
};

router.get(
  "/suggestions",
  asyncHandler(async (_req, res) => {
    let data = [];
    try {
      data = await getDynamicSuggestions();
    } catch {
      data = FALLBACK_SUGGESTIONS;
    }
    if (!data.length) data = FALLBACK_SUGGESTIONS;
    res.json({ data });
  }),
);

router.get(
  "/models",
  asyncHandler(async (_req, res) => {
    res.json({
      data: configuredModels().map((item) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        provider: item.provider,
        requiresKey: item.requiresKey,
        available: item.available,
        default: item.default,
        contextWindow: 128000,
      })),
      llmProvider: config.llm?.provider || "auto",
    });
  }),
);

router.get(
  "/insights",
  asyncHandler(async (_req, res) => {
    const context = await getContext();
    const o = context.overview;
    const insights = [
      {
        id: "critical-alerts",
        severity: o.critical_alerts > 0 ? "critical" : "low",
        title: "Cảnh báo nghiêm trọng cần phân loại",
        detail: `${o.critical_alerts} cảnh báo nghiêm trọng chưa được xử lý trong tổng số ${o.open_alerts} cảnh báo đang mở.`,
        action: "Mở hàng đợi Cảnh báo và ưu tiên mức nghiêm trọng trước.",
      },
      {
        id: "attack-origin",
        severity: "high",
        title: `Tập trung tấn công: ${context.countries[0]?.country || "không rõ"}`,
        detail: `${context.countries[0]?.attacks || 0} sự kiện được quan sát từ ${context.countries[0]?.country || "nguồn không rõ"}.`,
        action: "Rà soát chính sách chặn theo địa lý và thông báo nhóm tình báo mối đe dọa.",
      },
      {
        id: "asset-risk",
        severity: o.high_risk_assets > 3 ? "high" : "medium",
        title: "Phơi nhiễm tài sản rủi ro cao",
        detail: `${o.high_risk_assets} tài sản có điểm rủi ro từ 70 trở lên. Rủi ro trung bình toàn hệ thống là ${o.avg_asset_risk}.`,
        action: "Lên lịch khắc phục cho các tài sản rủi ro nhất và xác minh bản sao lưu.",
      },
      {
        id: "compliance",
        severity: o.compliance_score < 80 ? "medium" : "low",
        title: "Tình trạng tuân thủ",
        detail: `Điểm trung bình các kiểm soát là ${o.compliance_score}% trên các khung.`,
        action: "Giao người phụ trách cho các kiểm soát không đạt và xuất báo cáo tuân thủ.",
      },
    ];
    res.json({ data: insights });
  }),
);

router.get(
  "/conversations",
  asyncHandler(async (req, res) => {
    const result = await query(
      `SELECT c.*,
              (SELECT content FROM ai_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
              (SELECT count(*)::int FROM ai_messages m WHERE m.conversation_id = c.id) AS message_count
       FROM ai_conversations c
       ${req.query.all === "true" && req.user?.role === "admin" ? "" : "WHERE c.user_id = $1"}
       ORDER BY c.updated_at DESC LIMIT 50`,
      req.query.all === "true" && req.user?.role === "admin" ? [] : [req.user.id],
    );
    res.json({ data: result.rows });
  }),
);

router.get(
  "/conversations/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    const conversation = await query("SELECT * FROM ai_conversations WHERE id = $1", [req.params.id]);
    if (!conversation.rows.length) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    const messages = await query(
      `SELECT m.*,
              (SELECT row_to_json(f) FROM ai_feedback f
                WHERE f.message_id = m.id AND f.user_id = $2
                ORDER BY f.updated_at DESC LIMIT 1) AS feedback
       FROM ai_messages m WHERE m.conversation_id = $1 ORDER BY m.created_at ASC`,
      [req.params.id, req.user.id],
    );
    res.json({ data: { ...conversation.rows[0], messages: messages.rows } });
  }),
);

router.patch(
  "/conversations/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    const title = String(req.body?.title || "").replace(/\s+/g, " ").trim().slice(0, 200);
    if (!title) throw new HttpError(400, "Tiêu đề cuộc trò chuyện là bắt buộc");
    const existing = await query("SELECT id, user_id FROM ai_conversations WHERE id = $1", [req.params.id]);
    if (!existing.rows.length) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    if (!isOwnerOrAdmin(req, existing.rows[0].user_id)) throw new HttpError(403, "Bạn không có quyền đổi tên cuộc trò chuyện này");
    const updated = await query(
      "UPDATE ai_conversations SET title = $1, updated_at = now() WHERE id = $2 RETURNING *",
      [title, req.params.id],
    );
    res.json({ data: updated.rows[0] });
  }),
);

router.delete(
  "/conversations/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    const existing = await query("SELECT id, user_id FROM ai_conversations WHERE id = $1", [req.params.id]);
    if (!existing.rows.length) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    if (!isOwnerOrAdmin(req, existing.rows[0].user_id)) throw new HttpError(403, "Bạn không có quyền xóa cuộc trò chuyện này");
    await query("DELETE FROM ai_conversations WHERE id = $1", [req.params.id]);
    res.json({ deleted: true, id: req.params.id });
  }),
);

const loadHistory = async (conversationId) => {
  const limit = Math.max(2, Number(config.llm?.historyLimit || 10));
  const result = await query(
    "SELECT role, content, created_at FROM ai_messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT $2",
    [conversationId, limit],
  );
  return result.rows.reverse();
};

const runChat = async ({ req, message, conversationId, extraContext, onToken, onStart }) => {
  const guard = inspectMessage(message);
  if (!guard.ok) {
    const error = new HttpError(400, guard.error);
    error.code = guard.code;
    throw error;
  }
  const cleanMessage = guard.sanitized;

  const currentUser = await query("SELECT id FROM users WHERE id = $1", [req.user.id]);
  if (!currentUser.rows.length) throw new HttpError(401, "Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.");

  let conversation;
  let history = [];
  if (conversationId) {
    if (!isUuid(conversationId)) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    const existing = await query("SELECT * FROM ai_conversations WHERE id = $1", [conversationId]);
    if (!existing.rows.length) throw new HttpError(404, "Không tìm thấy cuộc trò chuyện");
    if (!isOwnerOrAdmin(req, existing.rows[0].user_id)) throw new HttpError(403, "Bạn không có quyền truy cập cuộc trò chuyện này");
    conversation = existing.rows[0];
    history = await loadHistory(conversation.id);
  } else {
    const created = await query(
      "INSERT INTO ai_conversations (user_id, title, model) VALUES ($1,$2,'medicareguard-analyst') RETURNING *",
      [req.user.id, cleanMessage.slice(0, 120)],
    );
    conversation = created.rows[0];
  }

  const intent = intentOf(cleanMessage);
  await query("INSERT INTO ai_messages (conversation_id, role, content) VALUES ($1,'user',$2)", [conversation.id, cleanMessage]);
  if (typeof onStart === "function") onStart({ conversationId: conversation.id, intent });

  const result = await chat(cleanMessage, conversation.id, {
    history,
    extraContext: extraContext && typeof extraContext === "object" ? extraContext : null,
    userId: req.user.id,
    onToken,
  });

  const metadata = {
    intent: result.intent,
    provider: result.provider,
    model: result.model,
    latencyMs: result.latencyMs,
    usage: result.usage,
    citations: result.citations,
    insights: result.insights,
    suggestions: result.suggestions,
    references: result.references,
    language: result.language,
    fallback: result.fallback,
    fallbackSource: result.fallbackSource,
    auditLogId: result.auditLogId,
  };
  const completions = Number(result.usage?.completion_tokens || 0) || Math.ceil(String(result.reply || "").length / 4);
  const assistant = await query(
    "INSERT INTO ai_messages (conversation_id, role, content, tokens, metadata) VALUES ($1,'assistant',$2,$3,$4) RETURNING *",
    [conversation.id, result.reply, completions, JSON.stringify(metadata)],
  );
  await query("UPDATE ai_conversations SET updated_at = now() WHERE id = $1", [conversation.id]);
  await recordActivity({
    eventType: "ai_chat",
    req,
    resource: "ai_conversations",
    resourceId: conversation.id,
    action: "chat",
    message: cleanMessage.slice(0, 200),
    metadata: { intent: result.intent, provider: result.provider, fallback: result.fallback, citations: result.citations?.length || 0 },
  });

  return {
    conversationId: conversation.id,
    message: assistant.rows[0],
    reply: result.reply,
    intent: result.intent,
    language: result.language,
    provider: result.provider,
    model: result.model,
    latencyMs: result.latencyMs,
    citations: result.citations || [],
    usage: result.usage || { prompt_tokens: 0, completion_tokens: 0 },
    insights: result.insights,
    suggestions: result.suggestions,
    references: result.references,
    fallback: result.fallback,
    fallbackSource: result.fallbackSource,
    fallbackReason: result.fallbackReason,
    auditLogId: result.auditLogId,
  };
};

router.post(
  "/chat",
  chatLimiter,
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { message, conversationId, context } = req.body || {};
    if (!message || !String(message).trim()) throw new HttpError(400, "Nội dung tin nhắn là bắt buộc");
    const payload = await runChat({
      req,
      message: String(message),
      conversationId: conversationId || null,
      extraContext: context || null,
    });
    res.json({ ...payload, data: payload });
  }),
);

router.post(
  "/chat/stream",
  chatLimiter,
  requirePermission("ai:use"),
  async (req, res, next) => {
    const { message, conversationId, context } = req.body || {};
    if (!message || !String(message).trim()) return next(new HttpError(400, "Nội dung tin nhắn là bắt buộc"));
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      res.status(200);
      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      if (typeof res.flushHeaders === "function") res.flushHeaders();
    };
    const send = (event, data) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (typeof res.flush === "function") res.flush();
    };
    try {
      const payload = await runChat({
        req,
        message: String(message),
        conversationId: conversationId || null,
        extraContext: context || null,
        onStart: (info) => {
          start();
          send("meta", info);
        },
        onToken: (token) => {
          start();
          send("token", { token });
        },
      });
      start();
      send("done", payload);
    } catch (error) {
      if (!started) return next(error);
      send("error", { error: error.message || "Không thể hoàn tất yêu cầu AI", code: error.code || "AI_STREAM_ERROR" });
    } finally {
      if (started && !res.writableEnded) res.end();
    }
  },
);

router.post(
  "/feedback",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { messageId, rating, comment } = req.body || {};
    if (!isUuid(messageId)) throw new HttpError(400, "messageId hợp lệ là bắt buộc");
    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      throw new HttpError(400, "rating phải là số nguyên từ 1 đến 5");
    }
    const cleanComment = comment === undefined || comment === null ? null : String(comment).trim().slice(0, 1000) || null;
    const messageResult = await query(
      `SELECT m.id, m.conversation_id, c.user_id
       FROM ai_messages m JOIN ai_conversations c ON c.id = m.conversation_id
       WHERE m.id = $1`,
      [messageId],
    );
    if (!messageResult.rows.length) throw new HttpError(404, "Không tìm thấy tin nhắn");
    const messageRow = messageResult.rows[0];
    if (!isOwnerOrAdmin(req, messageRow.user_id)) throw new HttpError(403, "Bạn không có quyền phản hồi tin nhắn này");
    const saved = await query(
      `INSERT INTO ai_feedback (message_id, conversation_id, user_id, rating, comment)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (message_id, user_id)
       DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment, updated_at = now()
       RETURNING *`,
      [messageId, messageRow.conversation_id, req.user.id, numericRating, cleanComment],
    );
    await recordActivity({
      eventType: "ai_feedback",
      req,
      resource: "ai_feedback",
      resourceId: saved.rows[0].id,
      action: "feedback",
      message: `Đánh giá ${numericRating}/5 cho tin nhắn AI`,
      metadata: { messageId, rating: numericRating },
    });
    res.json({ data: saved.rows[0] });
  }),
);

router.get(
  "/feedback/:messageId",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.messageId)) throw new HttpError(400, "messageId không hợp lệ");
    const result = await query(
      "SELECT * FROM ai_feedback WHERE message_id = $1 AND user_id = $2 ORDER BY updated_at DESC LIMIT 1",
      [req.params.messageId, req.user.id],
    );
    res.json({ data: result.rows[0] || null });
  }),
);

router.get(
  "/audit-logs",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const all = req.query.all === "true" && req.user?.role === "admin";
    const result = await query(
      `SELECT id, conversation_id, user_id, prompt_hash, intent, provider, model, latency_ms,
              prompt_tokens, completion_tokens, total_tokens, fallback, error, metadata, created_at
       FROM ai_audit_logs
       ${all ? "" : "WHERE user_id = $1"}
       ORDER BY created_at DESC LIMIT $${all ? 1 : 2}`,
      all ? [limit] : [req.user.id, limit],
    );
    res.json({ data: result.rows });
  }),
);

router.post(
  "/analyze",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { alertId, text } = req.body;
    if (alertId) {
      const result = await query(
        `SELECT a.*, t.category, t.mitre_tactic, t.mitre_technique FROM alerts a LEFT JOIN threats t ON t.id = a.threat_id WHERE a.id = $1`,
        [alertId],
      );
      if (!result.rows.length) throw new HttpError(404, "Không tìm thấy cảnh báo");
      const analysis = await analyzeAlert(result.rows[0]);
      return res.json({ data: { alert: result.rows[0], analysis } });
    }
    if (!text) throw new HttpError(400, "alertId hoặc text là bắt buộc");
    const intent = intentOf(text);
    const context = await getContext();
    const composed = compose(intent, context, text);
    res.json({ data: { intent, analysis: composed } });
  }),
);

router.post(
  "/summarize",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { alertId, incidentId } = req.body;
    if (alertId) {
      const result = await query("SELECT * FROM alerts WHERE id = $1", [alertId]);
      if (!result.rows.length) throw new HttpError(404, "Không tìm thấy cảnh báo");
      return res.json({ data: { summary: `${result.rows[0].title}: cảnh báo mức ${result.rows[0].severity}, trạng thái ${result.rows[0].status}, nguồn ${result.rows[0].source_ip || "không rõ"}.` } });
    }
    if (incidentId) {
      const result = await query("SELECT * FROM incidents WHERE id = $1", [incidentId]);
      if (!result.rows.length) throw new HttpError(404, "Không tìm thấy sự cố");
      return res.json({ data: { summary: `${result.rows[0].incident_key}: ${result.rows[0].title} đang ở trạng thái ${result.rows[0].status}, mức ${result.rows[0].severity}, ưu tiên ${result.rows[0].priority}.` } });
    }
    const context = await getContext();
    const composed = compose("overview", context, "summary");
    res.json({ data: { summary: composed.reply, insights: composed.insights } });
  }),
);

router.post(
  "/remediate",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { alertId, threatId } = req.body;
    let target = null;
    if (alertId) {
      const result = await query("SELECT * FROM alerts WHERE id = $1", [alertId]);
      if (!result.rows.length) throw new HttpError(404, "Không tìm thấy cảnh báo");
      target = { type: "alert", data: result.rows[0] };
    } else if (threatId) {
      const result = await query("SELECT * FROM threats WHERE id = $1", [threatId]);
      if (!result.rows.length) throw new HttpError(404, "Không tìm thấy mối đe dọa");
      target = { type: "threat", data: result.rows[0] };
    }
    const severity = target?.data.severity || "high";
    const actions = [
      { step: 1, action: "Cô lập", detail: severity === "critical" ? "Cô lập máy chủ ngay lập tức và chặn IP nguồn tại biên." : "Chặn chỉ báo và tăng cường giám sát trong 24 giờ." },
      { step: 2, action: "Loại bỏ", detail: "Loại bỏ cơ chế duy trì và xoay vòng thông tin xác thực bị lộ." },
      { step: 3, action: "Phục hồi", detail: "Khôi phục từ bản sao lưu đã xác thực và kiểm tra sức khỏe dịch vụ." },
      { step: 4, action: "Rút kinh nghiệm", detail: "Cập nhật quy tắc phát hiện, cẩm nang và nội dung nâng cao nhận thức." },
    ];
    await recordActivity({ eventType: "ai_remediate", req, resource: target?.type || "threats", resourceId: target?.data?.id, action: "remediate", message: "Đã tạo kế hoạch khắc phục AI" });
    res.json({ data: { target: target ? { type: target.type, id: target.data.id } : null, severity, eta_hours: severity === "critical" ? 4 : 24, actions } });
  }),
);

router.post(
  "/classify",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { text } = req.body;
    if (!text) throw new HttpError(400, "Nội dung văn bản là bắt buộc");
    const lower = String(text).toLowerCase();
    const categories = [
      { category: "ransomware", patterns: /(ransom|encrypt|locked|bitcoin)/ },
      { category: "phishing", patterns: /(phish|credential|login page|email|link)/ },
      { category: "ddos", patterns: /(flood|ddos|traffic|packet)/ },
      { category: "data-exfiltration", patterns: /(exfil|upload|transfer|sensitive|patient)/ },
      { category: "malware", patterns: /(malware|trojan|payload|beacon|c2)/ },
      { category: "brute-force", patterns: /(brute|failed login|password spray|auth)/ },
    ];
    const match = categories.find((item) => item.patterns.test(lower)) || { category: "unknown" };
    const severity = /(critical|urgent|ransom|exfiltrat)/.test(lower) ? "critical" : /(high|malware|beacon)/.test(lower) ? "high" : /(medium|suspicious)/.test(lower) ? "medium" : "low";
    res.json({ data: { category: match.category, severity, confidence: match.category === "unknown" ? 0.35 : 0.82, recommended_queue: severity === "critical" ? "IR-P1" : "SOC-Triage" } });
  }),
);

router.post(
  "/playbook",
  requirePermission("ai:use"),
  asyncHandler(async (req, res) => {
    const { category = "generic", severity = "high" } = req.body;
    const steps = [
      { order: 1, title: "Xác thực phát hiện", owner: "Chuyên viên L1", sla_minutes: 15 },
      { order: 2, title: "Làm giàu chỉ báo", owner: "Chuyên viên L2", sla_minutes: 30 },
      { order: 3, title: "Cô lập tài sản bị ảnh hưởng", owner: "Trưởng nhóm IR", sla_minutes: severity === "critical" ? 15 : 60 },
      { order: 4, title: "Loại bỏ và phục hồi", owner: "Nhóm nền tảng", sla_minutes: 240 },
      { order: 5, title: "Rà soát sau sự cố", owner: "Quản lý SOC", sla_minutes: 1440 },
    ];
    res.json({ data: { name: `Cẩm nang ứng phó ${category}`, category, severity, steps } });
  }),
);

router.get(
  "/context",
  asyncHandler(async (_req, res) => {
    const context = await getContext();
    res.json({ context });
  }),
);

module.exports = router;
