const net = require("node:net");
const { query } = require("../config/db");
const { HttpError } = require("../utils/http");
const { recordActivity, recordAudit } = require("./audit");

const n8nBaseUrl = () => (process.env.N8N_BASE_URL || process.env.N8N_URL || "http://localhost:5678").replace(/\/$/, "");
const webhookToken = () => process.env.MG_N8N_WEBHOOK_TOKEN || "";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isValidIpv4 = (value) => net.isIP(String(value || "").trim()) === 4;

const ipv4ToInt = (ip) =>
  ip.split(".").reduce((total, part) => ((total << 8) + Number(part)) >>> 0, 0);

const matchCidr = (ip, cidr) => {
  const [network, bitsRaw] = String(cidr || "").trim().split("/");
  if (!isValidIpv4(network) || !isValidIpv4(ip)) return false;
  const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(network) & mask);
};

// RFC 1918 / loopback / link-local / CGNAT / multicast / reserved ranges.
// Documentation TEST-NET ranges (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24)
// intentionally remain blockable so deterministic demo attacks can be blocked.
const NON_PUBLIC_RANGES = [
  "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16",
  "172.16.0.0/12", "192.0.0.0/24", "192.88.99.0/24", "192.168.0.0/16",
  "198.18.0.0/15", "224.0.0.0/4", "240.0.0.0/4", "255.255.255.255/32",
];

const autoBlockAllowlist = () => String(process.env.MG_AUTO_BLOCK_ALLOWLIST || "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

const isNonPublicIp = (ip) => NON_PUBLIC_RANGES.some((cidr) => matchCidr(ip, cidr));

const canAutoBlock = (ip) => {
  if (!isValidIpv4(ip)) return { allowed: false, reason: "invalid_ip" };
  if (isNonPublicIp(ip)) return { allowed: false, reason: "non_public_ip" };
  if (autoBlockAllowlist().some((entry) => (entry.includes("/") ? matchCidr(ip, entry) : entry === ip))) {
    return { allowed: false, reason: "allowlisted_ip" };
  }
  return { allowed: true, reason: null };
};

const dispatchBlockWebhook = async (payload) => {
  try {
    const headers = { "Content-Type": "application/json" };
    const token = webhookToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${n8nBaseUrl()}/webhook/mg-block-ip`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1500),
    });
    return response.ok;
  } catch (_error) {
    return false;
  }
};

const normalizeReason = (value, fallback) => String(value || fallback).replace(/\s+/g, " ").trim().slice(0, 500) || fallback;

const blockIpRule = async ({
  req,
  ip: rawIp,
  reason,
  alertId = null,
  orderId = null,
  executionId = null,
  source = "manual",
  auto = false,
  notify = true,
  riskScore = null,
}) => {
  const ip = String(rawIp || "").trim();
  if (!isValidIpv4(ip)) throw new HttpError(400, "IP không hợp lệ");
  if (auto) {
    const safety = canAutoBlock(ip);
    if (!safety.allowed) {
      return { ip, blocked: false, skipped: true, skipReason: safety.reason, ruleId: null, alreadyBlocked: false, dispatched: false };
    }
  }

  const finalReason = normalizeReason(reason, auto ? "Tự động chặn IP tấn công" : "Chặn IP từ SOC");
  const existing = await query(
    `SELECT id, name, enabled FROM firewall_rules WHERE source_ip = $1 AND action = 'deny' AND enabled = true ORDER BY created_at ASC LIMIT 1`,
    [ip],
  );
  let rule = existing.rows[0] || null;
  let alreadyBlocked = Boolean(rule);

  if (!rule) {
    const createdBy = UUID_RE.test(String(req?.user?.id || "")) ? req.user.id : null;
    const metadata = {
      automation: true,
      autoBlocked: auto,
      source,
      executionId,
      alertId: UUID_RE.test(String(alertId || "")) ? alertId : null,
      orderId: UUID_RE.test(String(orderId || "")) ? orderId : null,
      riskScore: riskScore === null || riskScore === undefined ? null : Number(riskScore),
      reason: finalReason,
      triggeredBy: req?.user?.email || "system@medicareguard.io",
    };
    const inserted = await query(
      `INSERT INTO firewall_rules
         (name, description, direction, action, protocol, source_ip, priority, enabled, hit_count, created_by, metadata)
       VALUES ($1, $2, 'inbound', 'deny', 'any', $3, $4, true, 0, $5, $6::jsonb)
       RETURNING id, name, source_ip, action, direction, protocol, priority, enabled, created_at`,
      [
        (auto ? `Tự động chặn IP ${ip}` : `Chặn IP ${ip}`).slice(0, 160),
        finalReason,
        ip,
        auto ? 5 : 10,
        createdBy,
        JSON.stringify(metadata),
      ],
    );
    rule = inserted.rows[0];
  }

  if (UUID_RE.test(String(alertId || ""))) {
    await query(
      `UPDATE alerts
       SET metadata = metadata || $2::jsonb, updated_at = now()
       WHERE id = $1::uuid`,
      [alertId, JSON.stringify({
        autoBlocked: auto || undefined,
        blockedAt: new Date().toISOString(),
        firewallRuleId: rule.id,
        blockReason: finalReason,
        blockSource: source,
      })],
    );
  }

  if (!alreadyBlocked) {
    await recordAudit({
      req,
      action: auto ? "auto_block_ip" : "block_ip",
      resource: "firewall",
      resourceId: rule.id,
      details: { ip, reason: finalReason, source, executionId, alertId, orderId, auto, ruleId: rule.id },
    });
    await recordActivity({
      level: "warn",
      eventType: "firewall_block",
      req,
      resource: "firewall_rules",
      resourceId: rule.id,
      action: auto ? "auto_block_ip" : "block_ip",
      message: `${auto ? "Tự động chặn" : "Đã chặn"} IP ${ip}${source ? ` (${source})` : ""}`,
      metadata: { ip, reason: finalReason, source, executionId, alertId, orderId, auto, ruleId: rule.id },
    });
  }

  let dispatched = false;
  if (notify && !alreadyBlocked) {
    dispatched = await dispatchBlockWebhook({
      ip,
      reason: finalReason,
      ruleId: rule.id,
      alertId: UUID_RE.test(String(alertId || "")) ? alertId : null,
      orderId: UUID_RE.test(String(orderId || "")) ? orderId : null,
      executionId: `mg-block-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      originExecutionId: executionId || null,
      autoBlocked: auto,
      source,
      triggeredBy: req?.user?.email || "system@medicareguard.io",
      blockedAt: new Date().toISOString(),
    });
  }

  return {
    ip,
    blocked: true,
    skipped: false,
    skipReason: null,
    alreadyBlocked,
    ruleId: rule.id,
    dispatched,
  };
};

const autoBlockAttacks = async ({ req, attacks, executionId = null, source = "live-attack-monitor" }) => {
  const list = Array.isArray(attacks) ? attacks.slice(0, 50) : [];
  const results = [];
  const seen = new Set();
  for (const attack of list) {
    const ip = String(attack?.source_ip || attack?.ip || "").trim();
    if (!ip || seen.has(ip)) continue;
    seen.add(ip);
    const title = String(attack?.title || "Sự kiện tấn công").slice(0, 180);
    const result = await blockIpRule({
      req,
      ip,
      reason: `Tự động chặn IP tấn công: ${title}`,
      alertId: attack?.id || attack?.alertId || null,
      orderId: attack?.orderId || attack?.order_id || null,
      executionId,
      source,
      auto: true,
      notify: true,
      riskScore: attack?.risk_score ?? null,
    }).catch((error) => ({ ip, blocked: false, skipped: true, skipReason: error.message || "invalid_ip", ruleId: null, alreadyBlocked: false, dispatched: false }));
    results.push(result);
  }
  const blockedResults = results.filter((item) => item.blocked);
  return {
    total: list.length,
    processed: results.length,
    blocked: blockedResults.filter((item) => !item.alreadyBlocked).length,
    alreadyBlocked: blockedResults.filter((item) => item.alreadyBlocked).length,
    skipped: results.filter((item) => item.skipped).length,
    dispatched: results.filter((item) => item.dispatched).length,
    blockedIps: blockedResults.map((item) => item.ip),
    results,
  };
};

module.exports = {
  isValidIpv4,
  canAutoBlock,
  blockIpRule,
  autoBlockAttacks,
};
