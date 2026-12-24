const test = require("node:test");
const assert = require("node:assert/strict");
const { retrieveContext, getContext, normalizeIntent } = require("../src/services/llm/retriever");
const { pool } = require("../src/config/db");

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test.after(async () => {
  await pool.end();
});

test("normalizeIntent maps aliases to canonical intents", () => {
  assert.equal(normalizeIntent("alert"), "alerts");
  assert.equal(normalizeIntent("store"), "store_orders");
  assert.equal(normalizeIntent("compliance"), "compliance_controls");
  assert.equal(normalizeIntent("unknown-intent"), "overview");
});

test("retriever returns structured alert context with citation metadata", async () => {
  const context = await retrieveContext("alerts", "Liệt kê cảnh báo đang mở");
  assert.equal(context.intent, "alerts");
  assert.ok(context.overview.total_alerts > 0);
  assert.ok(Array.isArray(context.alerts) && context.alerts.length > 0);
  assert.ok(Array.isArray(context.citations) && context.citations.length > 0);
  for (const item of context.alerts) {
    assert.equal(item._meta.table, "alerts");
    assert.equal(item._meta.id, item.id);
    assert.ok(item._meta.timestamp === null || !Number.isNaN(Date.parse(item._meta.timestamp)));
  }
  for (const citation of context.citations) {
    assert.equal(citation.table, "alerts");
    assert.match(citation.id, UUID_RE);
    assert.ok(citation.snippet.length > 0);
    assert.ok(citation.timestamp === null || /^\d{4}-\d{2}-\d{2}T/.test(citation.timestamp));
  }
});

test("retriever covers all SOC tables by intent", async () => {
  const cases = [
    ["incidents", ["incidents"]],
    ["threats", ["threats"]],
    ["assets", ["assets"]],
    ["vulnerabilities", ["vulnerabilities"]],
    ["firewall", ["firewall_rules"]],
    ["compliance_controls", ["compliance_controls"]],
    ["activity_logs", ["activity_logs"]],
    ["store", ["store_orders", "store_security_events"]],
    ["countries", ["threats"]],
  ];
  for (const [intent, expectedTables] of cases) {
    const context = await retrieveContext(intent, intent);
    const expectedIntent = intent === "firewall" ? "firewall_rules" : intent === "store" ? "store_orders" : intent;
    assert.equal(context.intent, expectedIntent, `intent ${intent}`);
    assert.ok(context.citations.length > 0, `citations for ${intent}`);
    const tables = new Set(context.citations.map((item) => item.table));
    for (const table of expectedTables) {
      assert.ok(tables.has(table), `${intent} should cite ${table}, got ${[...tables].join(",")}`);
    }
  }
});

test("retriever returns store orders and fraud events with timestamps", async () => {
  const context = await retrieveContext("store_orders", "Đơn hàng rủi ro cao");
  assert.ok(context.storeOrders.length > 0);
  assert.ok(context.storeFraudEvents.length > 0);
  for (const order of context.storeOrders) {
    assert.equal(order._meta.table, "store_orders");
    assert.ok(order._meta.timestamp);
  }
  for (const event of context.storeFraudEvents) {
    assert.equal(event._meta.table, "store_security_events");
    assert.ok(event._meta.timestamp);
  }
});

test("overview context includes computed aggregates and multiple sources", async () => {
  const context = await getContext();
  assert.equal(context.intent, "overview");
  assert.ok(context.overview.total_alerts >= context.overview.open_alerts);
  assert.ok(context.overview.total_assets > 0);
  assert.ok(context.overview.activity_24h >= 0);
  assert.ok(typeof context.overview.compliance_score === "number");
  assert.ok(context.sections.alerts);
  assert.ok(context.sections.incidents);
  assert.ok(context.citations.length > 0 && context.citations.length <= 12);
  assert.ok(context.sources.every((item) => item.table && item.id && "timestamp" in item));
});
