import crypto from "node:crypto";

const workflowId = "data-exfil-detection";
const workflowName = "Phát hiện Rò rỉ Dữ liệu bằng AI";
const webhookPath = "mg-data-exfiltration";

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

export const scoreDataExfiltration = (rows) => {
  if (!Array.isArray(rows)) throw new TypeError("telemetry rows must be an array");
  const telemetry = rows.map((row) => {
    const eventCount = Number(row.event_count);
    const bytes = Number(row.exported_bytes);
    const baselineEventsPerDay = Number(row.baseline_events_per_day);
    const baselineBytesPerDay = Number(row.baseline_bytes_per_day);
    const successEventCount = Number(row.success_event_count ?? row.event_count);
    const failedEventCount = Number(row.failed_event_count ?? 0);
    const cancelledEventCount = Number(row.cancelled_event_count ?? 0);
    const eventDeviation = row.event_deviation === undefined ? null : Number(row.event_deviation);
    const volumeDeviation = row.volume_deviation === undefined ? null : Number(row.volume_deviation);
    if (![eventCount, bytes, baselineEventsPerDay, baselineBytesPerDay, successEventCount, failedEventCount, cancelledEventCount].every(Number.isFinite)
      || [eventCount, bytes, baselineEventsPerDay, baselineBytesPerDay, successEventCount, failedEventCount, cancelledEventCount, eventDeviation, volumeDeviation]
        .some((value) => value !== null && (!Number.isFinite(value) || value < 0))) {
      throw new TypeError("telemetry contains invalid numeric values");
    }
    return {
      role: String(row.role_name || "unknown").toLowerCase(),
      resourceCategory: String(row.resource_category || "other").toLowerCase(),
      eventCount,
      bytes,
      successEventCount,
      failedEventCount,
      cancelledEventCount,
      baselineEventsPerDay,
      baselineBytesPerDay,
      eventDeviation,
      volumeDeviation,
    };
  });
  const eventCount = telemetry.reduce((sum, item) => sum + item.eventCount, 0);
  const successEventCount = telemetry.reduce((sum, item) => sum + item.successEventCount, 0);
  const failedEventCount = telemetry.reduce((sum, item) => sum + item.failedEventCount, 0);
  const cancelledEventCount = telemetry.reduce((sum, item) => sum + item.cancelledEventCount, 0);
  const exportedBytes = telemetry.reduce((sum, item) => sum + item.bytes, 0);
  const highSensitivityEvents = telemetry
    .filter((item) => ["medical", "patient", "prescription", "clinical", "commerce_sensitive", "identity"].includes(item.resourceCategory))
    .reduce((sum, item) => sum + item.eventCount, 0);
  const elevatedRoleEvents = telemetry
    .filter((item) => !["admin", "analyst", "security", "customer"].includes(item.role)
      && ["medical", "patient", "prescription", "clinical", "commerce_sensitive", "identity"].includes(item.resourceCategory))
    .reduce((sum, item) => sum + item.eventCount, 0);
  const baselineEventsPerDay = telemetry.reduce((sum, item) => sum + item.baselineEventsPerDay, 0);
  const baselineBytesPerDay = telemetry.reduce((sum, item) => sum + item.baselineBytesPerDay, 0);
  const eventDeviation = Math.max(0, ...telemetry.map((item) => item.eventDeviation
    ?? item.eventCount / Math.max(1, item.baselineEventsPerDay / 96)));
  const volumeDeviation = Math.max(0, ...telemetry.map((item) => item.volumeDeviation
    ?? item.bytes / Math.max(1024, item.baselineBytesPerDay / 96)));

  let riskScore = 0;
  if (exportedBytes >= 100 * 1024 * 1024) riskScore += 35;
  else if (exportedBytes >= 10 * 1024 * 1024) riskScore += 25;
  else if (exportedBytes >= 1024 * 1024) riskScore += 12;
  if (eventCount >= 50) riskScore += 25;
  else if (eventCount >= 20) riskScore += 18;
  else if (eventCount >= 8) riskScore += 10;
  if (highSensitivityEvents > 0) riskScore += 20;
  if (elevatedRoleEvents > 0) riskScore += 15;
  if (eventDeviation >= 4) riskScore += 20;
  else if (eventDeviation >= 2) riskScore += 10;
  if (volumeDeviation >= 4) riskScore += 15;
  else if (volumeDeviation >= 2) riskScore += 8;
  if (failedEventCount + cancelledEventCount >= 20) riskScore += 15;
  else if (failedEventCount + cancelledEventCount >= 5) riskScore += 8;
  riskScore = Math.min(100, riskScore);

  const severity = riskScore >= 80 ? "critical" : riskScore >= 60 ? "high" : riskScore >= 40 ? "medium" : "low";
  return {
    eventCount,
    successEventCount,
    failedEventCount,
    cancelledEventCount,
    exportedBytes,
    highSensitivityEvents,
    elevatedRoleEvents,
    baselineEventsPerDay: Math.round(baselineEventsPerDay * 100) / 100,
    baselineBytesPerDay: Math.round(baselineBytesPerDay),
    eventDeviation: Math.round(eventDeviation * 100) / 100,
    volumeDeviation: Math.round(volumeDeviation * 100) / 100,
    resourceCategories: [...new Set(telemetry.map((item) => item.resourceCategory))].slice(0, 10),
    riskScore,
    severity,
    alertRequired: eventCount > 0 && riskScore >= 40,
  };
};

const telemetryQuery = `WITH candidate_events AS (
  SELECT l.actor_email,
         CASE WHEN c.id IS NOT NULL THEN 'customer' ELSE COALESCE(r.name, 'unknown') END AS actor_role,
         CASE
           WHEN lower(COALESCE(l.resource, '')) ~ '(patient|medical|clinical|prescription|health)' THEN 'medical'
           WHEN lower(COALESCE(l.resource, '')) ~ '(order|payment|customer|store_admin)' THEN 'commerce_sensitive'
           WHEN lower(COALESCE(l.resource, '')) ~ '(user|account)' THEN 'identity'
           ELSE 'other'
         END AS resource_category,
         count(*)::numeric AS event_count,
         count(*) FILTER (WHERE COALESCE(l.details->>'outcome', 'success') = 'success')::numeric AS success_event_count,
         count(*) FILTER (WHERE l.details->>'outcome' = 'failure')::numeric AS failed_event_count,
         count(*) FILTER (WHERE l.details->>'outcome' = 'cancelled')::numeric AS cancelled_event_count,
         COALESCE(sum(CASE
           WHEN COALESCE(l.details->>'bytesSent', l.details->>'exportedBytes', l.details->>'bytes', '') ~ '^[0-9]{1,15}$'
             THEN COALESCE(l.details->>'bytesSent', l.details->>'exportedBytes', l.details->>'bytes')::numeric
           ELSE 0
         END), 0)::numeric AS exported_bytes
  FROM audit_logs l
  LEFT JOIN users u ON lower(u.email) = lower(l.actor_email)
  LEFT JOIN store_customers c ON lower(c.email) = lower(l.actor_email)
  LEFT JOIN roles r ON r.id = u.role_id
  WHERE l.actor_email IS NOT NULL
    AND l.created_at > now() - interval '15 minutes'
    AND l.action IN ('data_read', 'data_export')
  GROUP BY l.actor_email, actor_role, resource_category
), baseline_events AS (
  SELECT l.actor_email,
         CASE
           WHEN lower(COALESCE(l.resource, '')) ~ '(patient|medical|clinical|prescription|health)' THEN 'medical'
           WHEN lower(COALESCE(l.resource, '')) ~ '(order|payment|customer|store_admin)' THEN 'commerce_sensitive'
           WHEN lower(COALESCE(l.resource, '')) ~ '(user|account)' THEN 'identity'
           ELSE 'other'
         END AS resource_category,
         count(*)::numeric / 30 AS events_per_day,
         COALESCE(sum(CASE
           WHEN COALESCE(l.details->>'bytesSent', l.details->>'exportedBytes', l.details->>'bytes', '') ~ '^[0-9]{1,15}$'
             THEN COALESCE(l.details->>'bytesSent', l.details->>'exportedBytes', l.details->>'bytes')::numeric
           ELSE 0
         END), 0) / 30 AS bytes_per_day
  FROM audit_logs l
  WHERE l.actor_email IS NOT NULL
    AND l.created_at BETWEEN now() - interval '30 days' AND now() - interval '15 minutes'
    AND l.action IN ('data_read', 'data_export')
    AND COALESCE(l.details->>'outcome', 'success') = 'success'
  GROUP BY l.actor_email, resource_category
), actor_metrics AS (
  SELECT c.actor_role AS role_name,
         c.resource_category,
         c.event_count,
         c.success_event_count,
         c.failed_event_count,
         c.cancelled_event_count,
         c.exported_bytes,
         COALESCE(b.events_per_day, 0)::numeric AS baseline_events_per_day,
         COALESCE(b.bytes_per_day, 0)::numeric AS baseline_bytes_per_day,
         c.event_count / GREATEST(1, COALESCE(b.events_per_day, 0) / 96) AS event_deviation,
         c.exported_bytes / GREATEST(1024, COALESCE(b.bytes_per_day, 0) / 96) AS volume_deviation
  FROM candidate_events c
  LEFT JOIN baseline_events b
    ON lower(b.actor_email) = lower(c.actor_email)
   AND b.resource_category = c.resource_category
), aggregate_metrics AS (
  SELECT role_name,
         resource_category,
         sum(event_count)::numeric AS event_count,
         sum(success_event_count)::numeric AS success_event_count,
         sum(failed_event_count)::numeric AS failed_event_count,
         sum(cancelled_event_count)::numeric AS cancelled_event_count,
         sum(exported_bytes)::numeric AS exported_bytes,
         sum(baseline_events_per_day)::numeric AS baseline_events_per_day,
         sum(baseline_bytes_per_day)::numeric AS baseline_bytes_per_day,
         max(event_deviation)::numeric AS event_deviation,
         max(volume_deviation)::numeric AS volume_deviation
  FROM actor_metrics
  GROUP BY role_name, resource_category
)
SELECT COALESCE(json_agg(row_to_json(events)), '[]'::json) AS rows
FROM aggregate_metrics events;`;

const authCode = `const body = $json.body ?? $json;
const headers = $json.headers || {};
const authorization = String(headers.authorization || headers.Authorization || '');
const bearer = authorization.match(/^Bearer\\s+([^\\s]+)$/i);
const supplied = bearer?.[1] || '';
const expected = String($env.MG_DATA_EXFILTRATION_TOKEN || '');
if (expected.length < 32 || supplied !== expected) throw new Error('Webhook authentication failed');
const mode = String(body.mode || '');
if (!['demo', 'live'].includes(mode)) throw new Error('mode must be demo or live');
const executionId = String(body.executionId || '');
if (!/^[a-zA-Z0-9._:-]{1,64}$/.test(executionId)) throw new Error('executionId is invalid');
const startedAt = new Date(body.startedAt || Date.now());
if (!Number.isFinite(startedAt.getTime()) || Math.abs(Date.now() - startedAt.getTime()) > 300000) throw new Error('startedAt is invalid or outside the five-minute window');
return [{ json: { executionId, mode, startedAt: startedAt.toISOString(), workflowId: '${workflowId}', receivedAt: new Date().toISOString() } }];`;

const demoCode = `return [{ json: { rows: [
  { actor_ref: 'demo-user-a1b2', role_name: 'viewer', resource_category: 'medical', event_count: 38, success_event_count: 34, failed_event_count: 3, cancelled_event_count: 1, exported_bytes: 52428800, baseline_events_per_day: 1, baseline_bytes_per_day: 1048576 },
  { actor_ref: 'demo-user-c3d4', role_name: 'analyst', resource_category: 'commerce', event_count: 2, success_event_count: 2, failed_event_count: 0, cancelled_event_count: 0, exported_bytes: 4096, baseline_events_per_day: 3, baseline_bytes_per_day: 65536 }
] } }];`;

const scoreCode = `const base = $('02 · Xác thực & kiểm tra đầu vào').first().json;
const payload = $json.rows ?? [];
const rows = Array.isArray(payload) ? payload : typeof payload === 'string' ? JSON.parse(payload) : [];
const result = (${scoreDataExfiltration.toString()})(rows);
return [{ json: { ...base, ...result } }];`;

const aiCode = `const base = $('06 · Chấm điểm rủi ro theo quy tắc').first().json;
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
    summary: base.eventCount ? 'Phân tích AI không khả dụng; giữ nguyên kết luận theo quy tắc xác định.' : 'Không có sự kiện xuất dữ liệu phù hợp trong cửa sổ phân tích.',
    confidence: 0,
    falsePositiveRisk: base.eventCount ? 'medium' : 'low',
    findings: base.eventCount ? ['Dùng điểm rủi ro và baseline xác định; cần SOC xác minh.'] : [],
  };
}
return [{ json: { ...base, aiAnalysis: analysis, aiAvailable } }];`;

export const registry = {
  id: workflowId,
  name: workflowName,
  description: "Đối chiếu sự kiện tải/xuất dữ liệu với thể tích, độ nhạy tài nguyên, vai trò và baseline 30 ngày; AI chỉ giải thích dữ liệu tổng hợp.",
  category: "Phát hiện dữ liệu",
  trigger: "Webhook · audit log tải/xuất dữ liệu",
  webhook: `/webhook/${webhookPath}`,
  schedule: "Hướng sự kiện",
  status: "active",
  enabled: true,
  version: "1.0.0",
  owner: "Tự động hóa SOC",
  targetSla: "5 phút",
  nodeCount: 15,
  tags: ["data-exfiltration", "audit-log", "baseline", "Gemini AI"],
  integrations: ["PostgreSQL", "MedicareGuard API", "Gemini AI", "Telegram"],
  stages: [
    { name: "Tiếp nhận", detail: "Xác thực webhook theo bí mật riêng của workflow và giới hạn độ mới của execution." },
    { name: "Làm giàu", detail: "Đọc audit log gần đây và baseline 30 ngày; chỉ xuất số liệu tổng hợp theo vai trò và loại tài nguyên." },
    { name: "Đánh giá", detail: "Tính điểm xác định từ dung lượng, số sự kiện, vai trò, độ nhạy và sai lệch baseline." },
    { name: "Phân tích AI", detail: "Gemini chỉ diễn giải số liệu đã khử nhận diện; kiểm tra schema và dùng fallback xác định." },
    { name: "Cảnh báo", detail: "Ghi alert, bằng chứng tổng hợp và lịch sử execution; không tự động containment." },
    { name: "SOC xử lý", detail: "Thông báo SOC tùy chọn; mọi hành động tiếp theo cần analyst/admin xem xét." },
  ],
};

export const build = () => {
  const names = {
    webhook: "01 · Webhook audit dữ liệu",
    validate: "02 · Xác thực & kiểm tra đầu vào",
    mode: "03 · Chọn chế độ demo/live",
    demo: "04 · Tạo dữ liệu demo tổng hợp",
    query: "05 · Đọc audit log & baseline",
    score: "06 · Chấm điểm rủi ro theo quy tắc",
    gate: "07 · Có dấu hiệu cần cảnh báo?",
    gemini: "08 · Gemini phân tích bằng chứng đã ẩn danh",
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
    title: 'Tải/xuất dữ liệu bất thường — ' + ${scoreRef}.severity,
    description: 'Phát hiện ' + ${scoreRef}.eventCount + ' sự kiện tải/xuất, ' + ${scoreRef}.highSensitivityEvents + ' sự kiện tài nguyên nhạy cảm; risk score ' + ${scoreRef}.riskScore + '/100. Định danh chủ thể đã được băm.',
    severity: ${scoreRef}.severity,
    status: 'open',
    source: '${workflowName}',
    risk_score: ${scoreRef}.riskScore,
    confidence: 80,
    tags: ['data-exfiltration', 'audit-log', 'human-review'],
    metadata: {
      dedupeKey: '${workflowId}:' + Math.floor(Date.now() / 900000) + ':' + ${scoreRef}.severity + ':' + (${scoreRef}.resourceCategories.map((value) => String(value).replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 16)).sort().slice(0, 4).join('-') || 'other')
    }
  }) }}`;
  const evidencePayload = `={{ JSON.stringify({
    level: 'warn',
    event_type: 'security',
    resource: 'data_exfiltration',
    resource_id: $('${names.alert}').first().json.data.id,
    action: 'detect',
    message: 'Phát hiện bất thường tải/xuất dữ liệu; không ghi thông tin khách hàng hoặc dữ liệu y tế.',
    metadata: {
      workflowId: '${workflowId}',
      executionId: ${scoreRef}.executionId,
      riskScore: ${scoreRef}.riskScore,
      eventCount: ${scoreRef}.eventCount,
      successEventCount: ${scoreRef}.successEventCount,
      failedEventCount: ${scoreRef}.failedEventCount,
      cancelledEventCount: ${scoreRef}.cancelledEventCount,
      exportedBytes: ${scoreRef}.exportedBytes,
      highSensitivityEvents: ${scoreRef}.highSensitivityEvents,
      elevatedRoleEvents: ${scoreRef}.elevatedRoleEvents,
      baselineEventsPerDay: ${scoreRef}.baselineEventsPerDay,
      baselineBytesPerDay: ${scoreRef}.baselineBytesPerDay,
      resourceCategories: ${scoreRef}.resourceCategories,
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
    text: `={{ 'MEDICAREGUARD · Cảnh báo tải/xuất dữ liệu\\nMức độ: ' + ${scoreRef}.severity + ' · Rủi ro: ' + ${scoreRef}.riskScore + '/100\\nSố sự kiện: ' + ${scoreRef}.eventCount + ' · Tài nguyên nhạy cảm: ' + ${scoreRef}.highSensitivityEvents + '\\nNhóm vai trò/tài nguyên: ' + ${scoreRef}.resourceCategories.length + '\\nAlert: ' + $('${names.alert}').first().json.data.id + '\\nKhông tự động containment; SOC cần xác minh.' }}`,
    additionalFields: { appendAttribution: false },
  }, position(13), {
    credentials: { telegramApi: { id: "mg-telegram-credential", name: "MedicareGuard Telegram" } },
    onError: "stopWorkflow",
    retryOnFail: true,
    maxTries: 2,
    waitBetweenTries: 1500,
  });
  const nodes = [
    node(names.webhook, "n8n-nodes-base.webhook", 2, { httpMethod: "POST", path: webhookPath, responseMode: "onReceived", options: {} }, position(0), { webhookId: nodeId("webhook") }),
    code(names.validate, authCode, position(1)),
    ifNode(names.mode, `={{ $('${names.validate}').first().json.mode === 'demo' }}`, true, position(2)),
    code(names.demo, demoCode, position(3, -120)),
    postgres(names.query, telemetryQuery, position(3, 120)),
    code(names.score, scoreCode, position(4)),
    alertGate,
    node(names.gemini, "n8n-nodes-base.httpRequest", 4.2, {
      method: "POST",
      url: "={{ 'https://generativelanguage.googleapis.com/v1beta/models/' + ($env.GEMINI_MODEL || 'gemini-3.5-flash-lite') + ':generateContent' }}",
      sendHeaders: true,
      headerParameters: { parameters: [
        { name: "x-goog-api-key", value: "={{ $env.GEMINI_API_KEY || '' }}" },
        { name: "Content-Type", value: "application/json" },
      ] },
      sendBody: true,
      contentType: "json",
      specifyBody: "json",
      jsonBody: `={{ JSON.stringify({
        contents: [{ parts: [{ text: 'Phân tích bằng chứng SOC đã được tổng hợp và ẩn danh. Không suy diễn dữ liệu y tế, không đưa ra quyết định containment. Trả JSON đúng schema gồm summary (string tối đa 700 ký tự), confidence (0..1), falsePositiveRisk (low|medium|high), findings (mảng tối đa 5 chuỗi ngắn). Bằng chứng: ' + JSON.stringify({
          riskScore: ${scoreRef}.riskScore,
          severity: ${scoreRef}.severity,
          eventCount: ${scoreRef}.eventCount,
          successEventCount: ${scoreRef}.successEventCount,
          failedEventCount: ${scoreRef}.failedEventCount,
          cancelledEventCount: ${scoreRef}.cancelledEventCount,
          exportedBytes: ${scoreRef}.exportedBytes,
          highSensitivityEvents: ${scoreRef}.highSensitivityEvents,
          elevatedRoleEvents: ${scoreRef}.elevatedRoleEvents,
          eventDeviation: ${scoreRef}.eventDeviation,
          volumeDeviation: ${scoreRef}.volumeDeviation,
          resourceCategories: ${scoreRef}.resourceCategories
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
    http(names.complete, "POST", `={{ ($env.MG_API_URL || 'http://localhost:4000/api') + '/automation/executions/' + $('${names.validate}').first().json.executionId + '/complete' }}`,
      `={{ JSON.stringify({
        workflowId: '${workflowId}',
        status: 'success',
        durationMs: Math.max(1, Date.now() - new Date($('${names.validate}').first().json.startedAt).getTime()),
        nodeCount: ${registry.nodeCount},
        metrics: {
          risk_score: ${scoreRef}.riskScore,
          detections: ${scoreRef}.eventCount,
          alert_created: ${scoreRef}.alertRequired,
          mode: ${scoreRef}.mode
        },
        message: ${scoreRef}.alertRequired ? 'Đã tạo cảnh báo tải/xuất dữ liệu bất thường' : 'Quét audit log hoàn tất, không có dấu hiệu vượt ngưỡng'
      }) }}`, position(13)),
    sticky("Ghi chú — Tiếp nhận & dữ liệu", "# Phát hiện Rò rỉ Dữ liệu bằng AI\nWebhook được xác thực bằng bí mật riêng `MG_DATA_EXFILTRATION_TOKEN`; chế độ demo chỉ tạo số liệu tổng hợp. Live chỉ đọc audit log và baseline 30 ngày, không tải nội dung bản ghi.\n\nAI chỉ nhận số liệu đã khử nhận diện; không gửi email, IP, mã khách hàng hay dữ liệu y tế.", [0, -420], 1500, 210, 4),
    sticky("Ghi chú — Quyết định & phản hồi", "## Chấm điểm, cảnh báo và kiểm soát con người\nĐiểm rủi ro xác định dựa trên dung lượng, tần suất, vai trò, độ nhạy tài nguyên và baseline. Gemini chỉ cung cấp phân tích có cấu trúc; fallback xác định khi thiếu khóa hoặc phản hồi không hợp lệ.\n\nAlert và bằng chứng tổng hợp được ghi vào MedicareGuard. Không tự động khóa tài khoản, tải dữ liệu hay containment; mọi hành động cần SOC/admin xác minh.", [1550, -420], 1600, 210, 3),
  ];

  const connections = {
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
