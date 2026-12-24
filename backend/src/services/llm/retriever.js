const { query } = require("../../config/db");
const { neutralizeString } = require("./guardrails");

const INTENT_ALIASES = {
  alerts: "alerts",
  alert: "alerts",
  incidents: "incidents",
  incident: "incidents",
  threats: "threats",
  threat: "threats",
  attackers: "threats",
  attacker: "threats",
  countries: "countries",
  country: "countries",
  assets: "assets",
  asset: "assets",
  vulnerabilities: "vulnerabilities",
  vulnerability: "vulnerabilities",
  firewall: "firewall_rules",
  firewall_rules: "firewall_rules",
  firewallrules: "firewall_rules",
  compliance: "compliance_controls",
  compliance_controls: "compliance_controls",
  compliancecontrols: "compliance_controls",
  activity_logs: "activity_logs",
  activitylogs: "activity_logs",
  logs: "activity_logs",
  audit: "activity_logs",
  store: "store_orders",
  store_orders: "store_orders",
  store_security: "store_security_events",
  reports: "reports",
  remediation: "remediation",
  storeorders: "store_orders",
  store_security_events: "store_security_events",
  storesecurityevents: "store_security_events",
  overview: "overview",
  greeting: "greeting",
  reports: "reports",
  remediation: "remediation",
};

const normalizeIntent = (intent) => INTENT_ALIASES[String(intent || "overview").toLowerCase()] || "overview";

const timestampOf = (row, field = "created_at") => {
  const value = row?.[field] || row?.detected_at || row?.last_seen || row?.updated_at || row?.created_at || null;
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const attachMeta = (table, rows, timestampField) =>
  rows.map((row) => ({
    ...row,
    _meta: {
      table,
      id: row.id ?? null,
      timestamp: timestampOf(row, timestampField),
    },
  }));

const overviewQuery = () =>
  query(`SELECT
      (SELECT count(*)::int FROM alerts) AS total_alerts,
      (SELECT count(*)::int FROM alerts WHERE status IN ('open','investigating')) AS open_alerts,
      (SELECT count(*)::int FROM alerts WHERE severity = 'critical' AND status NOT IN ('resolved','false_positive')) AS critical_alerts,
      (SELECT count(*)::int FROM threats WHERE status = 'active') AS active_threats,
      (SELECT count(*)::int FROM incidents WHERE status NOT IN ('resolved','closed')) AS open_incidents,
      (SELECT count(*)::int FROM assets) AS total_assets,
      (SELECT count(*)::int FROM assets WHERE risk_score >= 70) AS high_risk_assets,
      (SELECT count(*)::int FROM vulnerabilities WHERE status = 'open') AS open_vulnerabilities,
      (SELECT count(*)::int FROM firewall_rules WHERE enabled) AS enabled_rules,
      (SELECT COALESCE(round(avg(risk_score))::int, 0) FROM assets) AS avg_asset_risk,
      (SELECT COALESCE(round(avg(score))::int, 0) FROM compliance_controls) AS compliance_score,
      (SELECT count(*)::int FROM alerts WHERE detected_at > now() - interval '24 hours') AS alerts_24h,
      (SELECT count(*)::int FROM activity_logs WHERE created_at > now() - interval '24 hours') AS activity_24h,
      (SELECT count(*)::int FROM store_orders WHERE status = 'on_hold' OR risk_score >= 60) AS risky_orders`);

const SECTION_QUERIES = {
  alerts: {
    table: "alerts",
    timestampField: "detected_at",
    sql: `SELECT id, title, severity, status, source_ip, country, country_code, risk_score, source, mitre_tactic, detected_at
          FROM alerts ORDER BY detected_at DESC LIMIT $1`,
    limit: 8,
    snippet: (row) => `[${String(row.severity || "").toUpperCase()}] ${row.title} — ${row.source_ip || "không rõ IP"} (${row.status})`,
  },
  incidents: {
    table: "incidents",
    timestampField: "detected_at",
    sql: `SELECT id, incident_key, title, severity, status, priority, category, sla_due_at, detected_at
          FROM incidents WHERE status NOT IN ('resolved','closed') ORDER BY detected_at DESC LIMIT $1`,
    limit: 8,
    snippet: (row) => `${row.incident_key || "INC"} — ${row.title} (${row.severity}/${row.priority}, ${row.status})`,
  },
  threats: {
    table: "threats",
    timestampField: "last_seen",
    sql: `SELECT id, name, category, severity, status, source_ip, country, country_code, ioc_type, risk_score, confidence, mitre_tactic, mitre_technique, last_seen
          FROM threats ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, risk_score DESC, last_seen DESC LIMIT $1`,
    limit: 8,
    snippet: (row) => `${row.name || row.category || "Mối đe dọa"} — ${row.source_ip || "n/a"} (${row.severity}, rủi ro ${row.risk_score})`,
  },
  assets: {
    table: "assets",
    timestampField: "updated_at",
    sql: `SELECT id, name, type, criticality, status, risk_score, ip_address, hostname, os, department, updated_at
          FROM assets ORDER BY risk_score DESC, criticality LIMIT $1`,
    limit: 8,
    snippet: (row) => `${row.name} (${row.type}) — rủi ro ${row.risk_score}, ${row.criticality}, IP ${row.ip_address || "n/a"}`,
  },
  vulnerabilities: {
    table: "vulnerabilities",
    timestampField: "created_at",
    sql: `SELECT v.id, v.title, v.severity, v.status, v.cvss_score, v.cve_id, v.asset_id, v.description, v.created_at, a.name AS asset_name
          FROM vulnerabilities v LEFT JOIN assets a ON a.id = v.asset_id
          ORDER BY CASE WHEN v.status = 'open' THEN 0 ELSE 1 END, v.cvss_score DESC NULLS LAST, v.created_at DESC LIMIT $1`,
    limit: 8,
    snippet: (row) => `${row.cve_id || "CVE"} — ${row.title} (CVSS ${row.cvss_score}, ${row.severity}/${row.status})`,
  },
  firewall_rules: {
    table: "firewall_rules",
    timestampField: "created_at",
    sql: `SELECT id, name, action, direction, protocol, source_ip, destination_ip, source_port, destination_port, priority, enabled, hit_count, description, created_at
          FROM firewall_rules ORDER BY enabled DESC, priority ASC, hit_count DESC LIMIT $1`,
    limit: 10,
    snippet: (row) => `${row.name} — ${row.action} ${row.protocol}/${row.destination_port || "any"} (priority ${row.priority}, hits ${row.hit_count})`,
  },
  compliance_controls: {
    table: "compliance_controls",
    timestampField: "updated_at",
    sql: `SELECT id, framework, control_id, title, status, score, description, updated_at
          FROM compliance_controls ORDER BY score ASC, framework, control_id LIMIT $1`,
    limit: 10,
    snippet: (row) => `${row.framework} ${row.control_id} — ${row.title}: ${row.score}% (${row.status})`,
  },
  activity_logs: {
    table: "activity_logs",
    timestampField: "created_at",
    sql: `SELECT id, level, event_type, actor_email, source_ip, resource, resource_id, action, message, created_at
          FROM activity_logs ORDER BY created_at DESC LIMIT $1`,
    limit: 12,
    snippet: (row) => `${row.event_type}/${row.action || "event"} — ${row.actor_email || "system"}: ${String(row.message || "").slice(0, 110)}`,
  },
  store_orders: {
    table: "store_orders",
    timestampField: "created_at",
    sql: `SELECT id, order_number, shipping_name, total, status, payment_status, risk_score, fraud_flags, ip_address, ip_country, created_at
          FROM store_orders ORDER BY risk_score DESC, created_at DESC LIMIT $1`,
    limit: 8,
    snippet: (row) => `${row.order_number} — ${row.shipping_name} (${row.status}, rủi ro ${row.risk_score}/100)`,
  },
  store_security_events: {
    table: "store_security_events",
    timestampField: "created_at",
    sql: `SELECT id, event_type, severity, ip_address, country, risk_score, order_id, created_at
          FROM store_security_events ORDER BY created_at DESC LIMIT $1`,
    limit: 10,
    snippet: (row) => `${row.event_type} — ${row.ip_address || "n/a"} (${row.country || "unknown"}, rủi ro ${row.risk_score}/100)`,
  },
};

const INTENT_SECTIONS = {
  alerts: ["alerts"],
  incidents: ["incidents"],
  threats: ["threats"],
  countries: ["threats"],
  assets: ["assets"],
  vulnerabilities: ["vulnerabilities"],
  firewall_rules: ["firewall_rules"],
  compliance_controls: ["compliance_controls"],
  activity_logs: ["activity_logs"],
  store_orders: ["store_orders", "store_security_events"],
  store_security_events: ["store_security_events", "store_orders"],
  overview: ["alerts", "incidents", "threats", "assets", "vulnerabilities", "firewall_rules", "compliance_controls", "activity_logs", "store_orders", "store_security_events"],
  greeting: ["alerts", "incidents"],
  reports: ["alerts", "incidents", "vulnerabilities", "compliance_controls"],
  remediation: ["vulnerabilities", "assets", "firewall_rules"],
};

const VIEW_QUERIES = {
  attackers: `SELECT source_ip, country, country_code, events, top_severity, avg_risk, last_seen FROM v_top_attackers LIMIT 6`,
  countries: `SELECT country, country_code, attacks, high_severity, avg_risk FROM v_attacks_by_country LIMIT 8`,
  compliance: `SELECT framework, round(avg(score))::int AS score FROM compliance_controls GROUP BY framework ORDER BY score DESC`,
  firewall: `SELECT action, count(*)::int AS total, COALESCE(sum(hit_count), 0)::bigint AS hits FROM firewall_rules GROUP BY action ORDER BY total DESC`,
};

const runSection = async (name) => {
  const def = SECTION_QUERIES[name];
  if (!def) return [];
  const result = await query(def.sql, [def.limit]);
  return attachMeta(def.table, result.rows, def.timestampField);
};

const retrieveContext = async (intent = "overview", _message = "") => {
  const canonical = normalizeIntent(intent);
  const sectionNames = INTENT_SECTIONS[canonical] || INTENT_SECTIONS.overview;
  const needsView = (name) => canonical === "overview" || canonical === "greeting" || canonical === "reports" || canonical === "remediation"
    || (canonical === "threats" && name === "attackers")
    || (canonical === "countries" && name === "countries")
    || (canonical === "firewall_rules" && name === "firewall")
    || (canonical === "compliance_controls" && name === "compliance");
  const viewNames = Object.keys(VIEW_QUERIES).filter(needsView);
  const uniqueSections = [...new Set(sectionNames)];

  const [overviewResult, sectionResults, viewResults] = await Promise.all([
    overviewQuery(),
    Promise.all(uniqueSections.map(async (name) => [name, await runSection(name)])),
    Promise.all(viewNames.map(async (name) => [name, (await query(VIEW_QUERIES[name])).rows])),
  ]);

  const sections = {};
  const context = {
    intent: canonical,
    generatedAt: new Date().toISOString(),
    overview: overviewResult.rows[0] || {},
    alerts: [],
    incidents: [],
    threats: [],
    attackers: [],
    countries: [],
    assets: [],
    vulnerabilities: [],
    compliance: [],
    firewall: [],
    activityLogs: [],
    storeOrders: [],
    storeFraudEvents: [],
    sections: {},
    citations: [],
    sources: [],
  };

  for (const [name, rows] of sectionResults) {
    const def = SECTION_QUERIES[name];
    const items = rows.map((row) => ({
      ...row,
      _meta: row._meta,
      table: def.table,
      timestamp: row._meta.timestamp,
    }));
    sections[name] = { table: def.table, timestampField: def.timestampField, items };
    if (name === "alerts") context.alerts = items;
    else if (name === "incidents") context.incidents = items;
    else if (name === "threats") context.threats = items;
    else if (name === "assets") context.assets = items;
    else if (name === "vulnerabilities") context.vulnerabilities = items;
    else if (name === "firewall_rules") context.firewallRules = items;
    else if (name === "compliance_controls") context.complianceControls = items;
    else if (name === "activity_logs") context.activityLogs = items;
    else if (name === "store_orders") context.storeOrders = items;
    else if (name === "store_security_events") context.storeFraudEvents = items;
  }

  for (const [name, rows] of viewResults) {
    if (name === "attackers") context.attackers = rows;
    else if (name === "countries") context.countries = rows;
    else if (name === "compliance") context.compliance = rows;
    else if (name === "firewall") context.firewall = rows;
  }

  if (canonical === "overview" || canonical === "greeting" || canonical === "reports" || canonical === "remediation") {
    context.attackers = context.attackers.length ? context.attackers : (await query(VIEW_QUERIES.attackers)).rows;
    context.countries = context.countries.length ? context.countries : (await query(VIEW_QUERIES.countries)).rows;
    context.compliance = context.compliance.length ? context.compliance : (await query(VIEW_QUERIES.compliance)).rows;
    context.firewall = context.firewall.length ? context.firewall : (await query(VIEW_QUERIES.firewall)).rows;
  }

  const citations = [];
  const seen = new Set();
  const orderedSections = uniqueSections
    .filter((name) => SECTION_QUERIES[name])
    .sort((a, b) => {
      const primary = nameForIntent(canonical);
      if (a === primary && b !== primary) return -1;
      if (b === primary && a !== primary) return 1;
      return 0;
    });

  for (const name of orderedSections) {
    const def = SECTION_QUERIES[name];
    const items = sections[name]?.items || [];
    for (const row of items) {
      if (!row.id) continue;
      const key = `${def.table}:${row.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      citations.push({
        table: def.table,
        id: row.id,
        snippet: neutralizeString(def.snippet(row), 180),
        timestamp: row._meta.timestamp,
      });
      if (citations.length >= 12) break;
    }
    if (citations.length >= 12) break;
  }

  context.sections = sections;
  context.citations = citations;
  context.sources = citations.map((item) => ({ table: item.table, id: item.id, timestamp: item.timestamp }));
  return context;
};

const nameForIntent = (intent) => {
  if (intent === "threats") return "threats";
  if (intent === "countries") return "threats";
  if (intent === "store_orders") return "store_orders";
  if (intent === "store_security_events") return "store_security_events";
  return intent;
};

const getContext = () => retrieveContext("overview");

module.exports = { retrieveContext, getContext, normalizeIntent, SECTION_QUERIES, INTENT_SECTIONS };
