import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { buildInsiderThreatWorkflow, registry, scoreInsiderThreat } from "./insider-threat-detection.mjs";

test("off-hours elevated bulk changes trigger a deterministic SOC alert", () => {
  const result = scoreInsiderThreat([{
    role_name: "viewer",
    resource_category: "clinical",
    action_category: "bulk_change",
    event_count: 38,
    off_hours_events: 38,
    bulk_changes: 38,
    denied_accesses: 2,
    elevated_changes: 38,
    baseline_deviation: 8,
  }]);

  assert.equal(result.alertRequired, true);
  assert.equal(result.severity, "critical");
  assert.ok(result.riskScore >= 80);
  assert.equal(result.elevatedChanges, 38);
});

test("routine daytime activity within baseline does not alert", () => {
  const result = scoreInsiderThreat([{
    role_name: "analyst",
    resource_category: "operational",
    action_category: "change",
    event_count: 2,
    off_hours_events: 0,
    bulk_changes: 0,
    denied_accesses: 0,
    elevated_changes: 0,
    baseline_deviation: 1,
  }]);

  assert.equal(result.alertRequired, false);
  assert.ok(result.riskScore < 40);
});

test("sensitive but familiar daytime activity stays below the alert threshold", () => {
  const result = scoreInsiderThreat([{
    role_name: "admin",
    resource_category: "identity",
    action_category: "change",
    event_count: 3,
    off_hours_events: 0,
    bulk_changes: 0,
    denied_accesses: 0,
    elevated_changes: 0,
    baseline_deviation: 1,
  }]);

  assert.equal(result.alertRequired, false);
});

test("one bulk operation is scored by affected records, not just audit rows", () => {
  const result = scoreInsiderThreat([{
    role_name: "viewer",
    resource_category: "identity",
    action_category: "bulk_change",
    event_count: 1,
    off_hours_events: 0,
    bulk_changes: 25,
    denied_accesses: 0,
    elevated_changes: 25,
    baseline_deviation: 1,
  }]);

  assert.equal(result.bulkChanges, 25);
  assert.equal(result.alertRequired, true);
});

test("cold-start baseline does not elevate a single ordinary event", () => {
  const result = scoreInsiderThreat([{
    role_name: "analyst",
    resource_category: "operational",
    action_category: "change",
    event_count: 1,
    off_hours_events: 0,
    bulk_changes: 0,
    denied_accesses: 0,
    elevated_changes: 0,
    baseline_deviation: 12,
    baseline_history_days: 1,
    baseline_sample_count: 1,
  }]);

  assert.equal(result.baselineConfidence, 0.14);
  assert.equal(result.baselineDeviation, 1.71);
  assert.equal(result.alertRequired, false);
});

test("regular night-shift activity is not scored as off-hours anomaly", () => {
  const result = scoreInsiderThreat([{
    role_name: "analyst",
    resource_category: "clinical",
    action_category: "data_access",
    event_count: 8,
    off_hours_events: 0,
    bulk_changes: 0,
    denied_accesses: 0,
    elevated_changes: 0,
    baseline_deviation: 1,
    baseline_history_days: 30,
    baseline_sample_count: 80,
  }]);

  assert.equal(result.offHoursEvents, 0);
  assert.equal(result.alertRequired, false);
});

test("recurring authorized bulk activity within baseline does not trigger a bulk alert", () => {
  const result = scoreInsiderThreat([{
    role_name: "admin",
    resource_category: "operational",
    action_category: "bulk_change",
    event_count: 1,
    off_hours_events: 0,
    bulk_changes: 120,
    denied_accesses: 0,
    elevated_changes: 0,
    baseline_deviation: 1,
    baseline_history_days: 30,
    baseline_sample_count: 12,
  }]);

  assert.equal(result.bulkChanges, 0);
  assert.equal(result.alertRequired, false);
});

test("malformed telemetry is rejected rather than scored as safe", () => {
  assert.throws(() => scoreInsiderThreat({ event_count: 1 }), /must be an array/);
  assert.throws(() => scoreInsiderThreat([{
    event_count: "NaN",
    off_hours_events: 0,
    bulk_changes: 0,
    denied_accesses: 0,
    elevated_changes: 0,
    baseline_deviation: 0,
  }]), /invalid numeric values/);
});

test("webhook requires the backend service bearer token and explicit mode", () => {
  const workflow = buildInsiderThreatWorkflow();
  const source = workflow.nodes.find((item) => item.name === "02 · Xác thực & kiểm tra đầu vào").parameters.jsCode;
  const validate = new Function("$json", "$env", source);
  const secret = "insider-threat-test-service-token-0123456789";
  const request = {
    body: { executionId: "test-execution-1", mode: "demo", startedAt: new Date().toISOString() },
    headers: { authorization: `Bearer ${secret}` },
  };

  assert.equal(validate(request, { MG_API_TOKEN: secret })[0].json.mode, "demo");
  assert.throws(() => validate(request, {}), /authentication failed/);
  assert.throws(() => validate({ ...request, headers: { authorization: secret } }, { MG_API_TOKEN: secret }), /authentication failed/);
  assert.throws(() => validate({ ...request, body: { ...request.body, mode: "automatic" } }, { MG_API_TOKEN: secret }), /mode must be demo or live/);
  assert.throws(() => validate({ ...request, body: { ...request.body, startedAt: "2000-01-01T00:00:00.000Z" } }, { MG_API_TOKEN: secret }), /outside the five-minute window/);
});

test("webhook acknowledges only validated requests with HTTP 202", () => {
  const workflow = buildInsiderThreatWorkflow();
  const webhook = workflow.nodes.find((item) => item.name === "01 · Webhook nhật ký kiểm toán");
  const validate = workflow.nodes.find((item) => item.name === "02 · Xác thực & kiểm tra đầu vào");
  const response = workflow.nodes.find((item) => item.name === "📨 Trả HTTP 202 sau xác thực");

  assert.equal(webhook.parameters.responseMode, "responseNode");
  assert.equal(response.parameters.options.responseCode, 202);
  assert.match(response.parameters.responseBody, /accepted: true/);
  assert.ok(workflow.connections[validate.name].main[0].some((connection) => connection.node === response.name));
  assert.ok(workflow.connections[response.name].main[0].some((connection) => connection.node === "02B · Chống execution chồng lặp"));
});

test("Gemini fallback retains deterministic results when output is invalid or absent", () => {
  const workflow = buildInsiderThreatWorkflow();
  const source = workflow.nodes.find((item) => item.name === "09 · Kiểm tra đầu ra AI & fallback").parameters.jsCode;
  const resolveNode = () => ({ first: () => ({ json: { eventCount: 2 } }) });
  const run = new Function("$json", "$", source);

  const malformed = run({ candidates: [{ content: { parts: [{ text: "not-json" }] } }] }, resolveNode);
  const unavailable = run(undefined, resolveNode);
  assert.equal(malformed[0].json.aiAvailable, false);
  assert.equal(unavailable[0].json.aiAvailable, false);
  assert.equal(unavailable[0].json.aiAnalysis.confidence, 0);
});

test("live query returns aggregate evidence without account identifiers", () => {
  const workflow = buildInsiderThreatWorkflow();
  const query = workflow.nodes.find((item) => item.name === "05 · Đọc audit log & baseline").parameters.query;
  const finalOutput = query.slice(query.lastIndexOf("SELECT COALESCE"));

  assert.match(query, /baseline_deviation/i);
  assert.match(query, /outside_hours/i);
  assert.match(query, /access_denied/i);
  assert.match(query, /data_export/i);
  assert.match(query, /data_read/i);
  assert.match(query, /activity_logs/i);
  assert.match(query, /login_failed/i);
  assert.match(query, /baseline_history_days/i);
  assert.match(query, /off_hours_sample_count/i);
  assert.match(query, /off_hours_sample_count\s*\/\s*NULLIF\(baseline\.sample_count/i);
  assert.doesNotMatch(finalOutput, /actor_email|actor_id|resource_id|ip_address/i);
});

test("scheduled scans run live internally and create a valid execution context", () => {
  const workflow = buildInsiderThreatWorkflow();
  const schedule = workflow.nodes.find((item) => item.type === "n8n-nodes-base.scheduleTrigger");
  const context = workflow.nodes.find((item) => item.name === "02A · Tạo ngữ cảnh lịch quét");
  const lock = workflow.nodes.find((item) => item.name === "02B · Chống execution chồng lặp");
  const lockGate = workflow.nodes.find((item) => item.name === "02C · Lịch quét đang được xử lý?");
  const alertGate = workflow.nodes.find((item) => item.name === "11 · Cảnh báo mới?");
  const completion = workflow.nodes.find((item) => item.name === "15 · Ghi nhận kết quả execution");
  const skipped = workflow.nodes.find((item) => item.name === "15A · Ghi nhận lần quét bị bỏ qua");
  const result = new Function("$execution", context.parameters.jsCode)({ id: "scheduled-test-1" });

  assert.equal(schedule.parameters.rule.interval[0].minutesInterval, 5);
  assert.equal(result[0].json.executionId, "scheduled-test-1");
  assert.equal(result[0].json.mode, "live");
  assert.match(lock.parameters.query, /automation_workflow_locks/);
  assert.match(lock.parameters.query, /lease_until <= now\(\)/);
  assert.ok(workflow.connections[context.name].main[0].some((connection) => connection.node === lock.name));
  assert.ok(workflow.connections[lock.name].main[0].some((connection) => connection.node === lockGate.name));
  assert.ok(workflow.connections[lockGate.name].main[1].some((connection) => connection.node === skipped.name));
  assert.match(skipped.parameters.jsonBody, /status: 'skipped'/);
  assert.match(alertGate.parameters.conditions.conditions[0].leftValue, /json\.data\.id/);
  assert.match(alertGate.parameters.conditions.conditions[0].leftValue, /created !== false/);
  assert.match(completion.parameters.url, /automation\/executions/);
});

test("workflow sends only aggregate evidence to Gemini and has no automatic containment", () => {
  const workflow = buildInsiderThreatWorkflow();
  const generated = JSON.parse(fs.readFileSync(new URL("../n8n/workflows/insider-threat-detection.json", import.meta.url), "utf8"));
  const ai = workflow.nodes.find((item) => item.name === "08 · Gemini phân tích bằng chứng tổng hợp");
  const alert = workflow.nodes.find((item) => item.name === "10 · Tạo cảnh báo MedicareGuard");
  const generatedAlert = generated.nodes.find((item) => item.name === alert.name);
  const notification = workflow.nodes.find((item) => item.name === "14 · Thông báo SOC");
  const names = new Set(workflow.nodes.map((item) => item.name));

  assert.equal(workflow.id, registry.id);
  assert.equal(generated.id, workflow.id);
  assert.equal(workflow.nodes.filter((item) => !item.type.endsWith(".stickyNote")).length, registry.nodeCount);
  assert.doesNotMatch(ai.parameters.jsonBody, /actor_email|actor_id|resource_id|ip_address|patientName|email/i);
  assert.match(alert.parameters.jsonBody, /evidence:\s*\{/);
  assert.match(alert.parameters.jsonBody, /dedupeKey:/);
  assert.match(alert.parameters.jsonBody, /900000/);
  assert.match(alert.parameters.jsonBody, /baselineConfidence/);
  assert.doesNotMatch(alert.parameters.jsonBody, /actor_email|actor_id|resource_id|ip_address|patientName/i);
  assert.match(generatedAlert.parameters.jsonBody, /evidence:\s*\{/);
  assert.doesNotMatch(JSON.stringify(notification), /actor_email|actor_id|resource_id|ip_address|subjects/i);
  assert.equal(workflow.nodes.some((item) => /isolate|revoke|contain|delete|lock account/i.test(item.name)), false);
  for (const connections of Object.values(workflow.connections)) {
    for (const output of connections.main || []) {
      for (const connection of output) assert.ok(names.has(connection.node), `connection target exists: ${connection.node}`);
    }
  }
});
