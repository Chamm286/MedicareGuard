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
  assert.doesNotMatch(finalOutput, /actor_email|actor_id|resource_id|ip_address/i);
});

test("scheduled scans run live internally and create a valid execution context", () => {
  const workflow = buildInsiderThreatWorkflow();
  const schedule = workflow.nodes.find((item) => item.type === "n8n-nodes-base.scheduleTrigger");
  const context = workflow.nodes.find((item) => item.name === "02A · Tạo ngữ cảnh lịch quét");
  const completion = workflow.nodes.find((item) => item.name === "15 · Ghi nhận kết quả execution");
  const result = new Function("$execution", context.parameters.jsCode)({ id: "scheduled-test-1" });

  assert.equal(schedule.parameters.rule.interval[0].minutesInterval, 5);
  assert.equal(result[0].json.executionId, "scheduled-test-1");
  assert.equal(result[0].json.mode, "live");
  assert.match(completion.parameters.url, /automation\/executions/);
});

test("workflow sends only aggregate evidence to Gemini and has no automatic containment", () => {
  const workflow = buildInsiderThreatWorkflow();
  const generated = JSON.parse(fs.readFileSync(new URL("../n8n/workflows/insider-threat-detection.json", import.meta.url), "utf8"));
  const ai = workflow.nodes.find((item) => item.name === "08 · Gemini phân tích bằng chứng tổng hợp");
  const notification = workflow.nodes.find((item) => item.name === "14 · Thông báo SOC");
  const names = new Set(workflow.nodes.map((item) => item.name));

  assert.equal(workflow.id, registry.id);
  assert.equal(generated.id, workflow.id);
  assert.equal(workflow.nodes.filter((item) => !item.type.endsWith(".stickyNote")).length, registry.nodeCount);
  assert.doesNotMatch(ai.parameters.jsonBody, /actor_email|actor_id|resource_id|ip_address|patientName|email/i);
  assert.doesNotMatch(JSON.stringify(notification), /actor_email|actor_id|resource_id|ip_address|subjects/i);
  assert.equal(workflow.nodes.some((item) => /isolate|revoke|contain|delete|lock account/i.test(item.name)), false);
  for (const connections of Object.values(workflow.connections)) {
    for (const output of connections.main || []) {
      for (const connection of output) assert.ok(names.has(connection.node), `connection target exists: ${connection.node}`);
    }
  }
});
