import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { build, registry, scoreDataExfiltration } from "./data-exfiltration-detection.mjs";

test("high-volume sensitive exports produce a deterministic SOC alert", () => {
  const result = scoreDataExfiltration([{
    actor_ref: "a1b2c3d4e5f6",
    role_name: "viewer",
    resource_category: "medical",
    event_count: 38,
    exported_bytes: 52_428_800,
    baseline_events_per_day: 1,
    baseline_bytes_per_day: 1_048_576,
  }]);

  assert.equal(result.alertRequired, true);
  assert.ok(result.riskScore >= 80);
  assert.equal(result.severity, "critical");
  assert.equal(result.highSensitivityEvents, 38);
  assert.equal(result.successEventCount, 38);
  assert.equal(result.failedEventCount, 0);
  assert.ok(result.eventDeviation >= 4);
  assert.equal("subjects" in result, false);
});

test("routine small exports within a familiar baseline do not alert", () => {
  const result = scoreDataExfiltration([{
    actor_ref: "familiar-user",
    role_name: "analyst",
    resource_category: "commerce",
    event_count: 2,
    exported_bytes: 4096,
    baseline_events_per_day: 3,
    baseline_bytes_per_day: 65536,
  }]);

  assert.equal(result.alertRequired, false);
  assert.ok(result.riskScore < 40);
});

test("behavioral scoring uses the maximum per-actor baseline deviation", () => {
  const result = scoreDataExfiltration([
    { role_name: "viewer", resource_category: "medical", event_count: 2, exported_bytes: 4096, baseline_events_per_day: 96, baseline_bytes_per_day: 98304, event_deviation: 2, volume_deviation: 4 },
    { role_name: "viewer", resource_category: "medical", event_count: 8, exported_bytes: 16384, baseline_events_per_day: 96, baseline_bytes_per_day: 98304, event_deviation: 8, volume_deviation: 16 },
  ]);

  assert.equal(result.eventDeviation, 8);
  assert.equal(result.volumeDeviation, 16);
});

test("invalid telemetry is rejected rather than scored as a safe default", () => {
  assert.throws(() => scoreDataExfiltration([{ event_count: "NaN" }]), /invalid numeric values/);
  assert.throws(() => scoreDataExfiltration([{ event_count: 1, failed_event_count: -1 }]), /invalid numeric values/);
  assert.throws(() => scoreDataExfiltration({ event_count: 5 }), /must be an array/);
});

test("failed and cancelled access attempts contribute to detection risk", () => {
  const result = scoreDataExfiltration([{
    role_name: "viewer",
    resource_category: "medical",
    event_count: 20,
    success_event_count: 10,
    failed_event_count: 6,
    cancelled_event_count: 4,
    exported_bytes: 4096,
    baseline_events_per_day: 20,
    baseline_bytes_per_day: 65536,
  }]);

  assert.equal(result.successEventCount, 10);
  assert.equal(result.failedEventCount, 6);
  assert.equal(result.cancelledEventCount, 4);
  assert.ok(result.riskScore >= 60);
});

test("customer role does not count as an elevated insider role for commerce reads", () => {
  const result = scoreDataExfiltration([{
    role_name: "customer",
    resource_category: "commerce_sensitive",
    event_count: 1,
    exported_bytes: 4096,
    baseline_events_per_day: 4,
    baseline_bytes_per_day: 65536,
  }]);

  assert.equal(result.highSensitivityEvents, 1);
  assert.equal(result.elevatedRoleEvents, 0);
  assert.equal(result.alertRequired, false);
});

test("webhook requires scoped bearer authentication and explicit mode", () => {
  const workflow = build();
  const source = workflow.nodes.find((item) => item.name === "02 · Xác thực & kiểm tra đầu vào").parameters.jsCode;
  const validate = new Function("$json", "$env", source);
  const timestamp = new Date().toISOString();
  const secret = "data-exfiltration-test-secret-0123456789";
  const request = { body: { executionId: "test-execution-1", mode: "demo", startedAt: timestamp }, headers: { authorization: "Bearer scoped-test" } };

  request.headers.authorization = `Bearer ${secret}`;
  assert.equal(validate(request, { MG_DATA_EXFILTRATION_TOKEN: secret })[0].json.mode, "demo");
  assert.throws(() => validate({ ...request, headers: {} }, { MG_DATA_EXFILTRATION_TOKEN: secret }), /authentication failed/);
  assert.throws(() => validate({ ...request, headers: { authorization: secret } }, { MG_DATA_EXFILTRATION_TOKEN: secret }), /authentication failed/);
  assert.throws(() => validate(request, { MG_DATA_EXFILTRATION_TOKEN: "short" }), /authentication failed/);
  assert.throws(() => validate(request, {}), /authentication failed/);
  assert.throws(() => validate({ ...request, body: { ...request.body, mode: "automatic" } }, { MG_DATA_EXFILTRATION_TOKEN: secret }), /mode must be demo or live/);
  assert.throws(() => validate({ ...request, body: { ...request.body, startedAt: "2000-01-01T00:00:00.000Z" } }, { MG_DATA_EXFILTRATION_TOKEN: secret }), /outside the five-minute window/);
});

test("malformed Gemini output falls back to validated deterministic analysis", () => {
  const workflow = build();
  const source = workflow.nodes.find((item) => item.name === "09 · Kiểm tra đầu ra AI & fallback").parameters.jsCode;
  const base = { eventCount: 0 };
  const resolveNode = () => ({ first: () => ({ json: base }) });
  const result = new Function("$json", "$", source)({ candidates: [{ content: { parts: [{ text: "not-json" }] } }] }, resolveNode);

  assert.equal(result[0].json.aiAvailable, false);
  assert.equal(result[0].json.aiAnalysis.confidence, 0);
  assert.equal(result[0].json.aiAnalysis.falsePositiveRisk, "low");
  const resolveNodeWithEvents = () => ({ first: () => ({ json: { eventCount: 1 } }) });
  const unavailable = new Function("$json", "$", source)(undefined, resolveNodeWithEvents);
  assert.equal(unavailable[0].json.aiAvailable, false);
  assert.match(unavailable[0].json.aiAnalysis.summary, /AI không khả dụng/);
});

test("live query returns only aggregates and scores per-account baseline deviations", () => {
  const workflow = build();
  const query = workflow.nodes.find((item) => item.name === "05 · Đọc audit log & baseline").parameters.query;
  const output = query.slice(query.lastIndexOf("SELECT COALESCE"));

  assert.match(query, /max\(event_deviation\)/i);
  assert.match(query, /max\(volume_deviation\)/i);
  assert.match(query, /l\.action IN \('data_read', 'data_export'\)/i);
  assert.match(query, /failed_event_count/i);
  assert.match(query, /cancelled_event_count/i);
  assert.match(query, /bytesSent/i);
  assert.match(query, /LEFT JOIN store_customers/i);
  assert.match(query, /commerce_sensitive/i);
  assert.match(query, /COALESCE\(l\.details->>'outcome', 'success'\) = 'success'/i);
  assert.doesNotMatch(output, /actor_email|actor_ref|md5/i);
});

test("workflow sends only aggregate evidence to Gemini and performs no containment", () => {
  const workflow = build();
  const generated = JSON.parse(fs.readFileSync(new URL("../../n8n/workflows/data-exfil-detection.json", import.meta.url), "utf8"));
  const ai = workflow.nodes.find((item) => item.name === "08 · Gemini phân tích bằng chứng đã ẩn danh");
  const aiInput = ai.parameters.jsonBody;
  assert.match(ai.parameters.url, /gemini-3\.5-flash-lite/);
  const nodeNames = new Set(workflow.nodes.map((item) => item.name));

  assert.equal(workflow.id, registry.id);
  assert.ok(workflow.id.length <= 24, "n8n workflow IDs must fit its varchar(24) database column");
  assert.equal(generated.id, workflow.id);
  assert.equal(workflow.nodes.filter((item) => !item.type.endsWith(".stickyNote")).length, registry.nodeCount);
  assert.doesNotMatch(aiInput, /actor_email|userEmail|source_ip|patientName|medicalRecord/i);
  assert.ok(workflow.nodes.some((item) => item.type === "n8n-nodes-base.postgres"));
  assert.ok(workflow.nodes.some((item) => item.name === "10 · Tạo cảnh báo MedicareGuard"));
  assert.ok(workflow.nodes.some((item) => item.name === "15 · Ghi nhận kết quả execution"));
  assert.equal(workflow.nodes.some((item) => /isolate|revoke|contain|delete/i.test(item.name)), false);
  const alertRequest = workflow.nodes.find((item) => item.name === "10 · Tạo cảnh báo MedicareGuard");
  assert.match(alertRequest.parameters.jsonBody, /dedupeKey/);
  assert.doesNotMatch(JSON.stringify(workflow.nodes.find((item) => item.name === "14 · Thông báo SOC")), /actor_ref|actor_email|subjects\\.join/i);
  for (const connections of Object.values(workflow.connections)) {
    for (const output of connections.main || []) {
      for (const connection of output) assert.ok(nodeNames.has(connection.node), `connection target exists: ${connection.node}`);
    }
  }
});
