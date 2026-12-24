const crypto = require("node:crypto");
const { query } = require("../../config/db");
const logger = require("../../utils/logger");
const { redactSensitive, safeLogMeta } = require("./guardrails");

const promptHash = (prompt) => crypto.createHash("sha256").update(String(prompt || "")).digest("hex");

const clampInt = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.round(number) : fallback;
};

const evaluateResponse = ({ reply = "", citations = [], intent = "overview", expected = {} } = {}) => {
  const text = String(reply || "");
  const lower = text.toLowerCase();
  const citationList = Array.isArray(citations) ? citations : [];
  const expectedKeywords = Array.isArray(expected.keywords) ? expected.keywords : [];
  const matchedKeywords = expectedKeywords.filter((keyword) => lower.includes(String(keyword).toLowerCase()));
  const expectedTables = Array.isArray(expected.tables) ? expected.tables : (expected.table ? [expected.table] : []);
  const citedTables = [...new Set(citationList.map((item) => item.table).filter(Boolean))];
  const tableMatches = expectedTables.length ? expectedTables.some((table) => citedTables.includes(table)) : true;
  const keywordMatches = expectedKeywords.length ? matchedKeywords.length >= Math.ceil(expectedKeywords.length / 2) : true;
  const hasCitationMarkers = /\[[a-z_]+:[0-9a-f-]{8,}\]/i.test(text) || citationList.length > 0;
  return {
    intent,
    length: text.length,
    hasCitations: citationList.length > 0,
    citationCount: citationList.length,
    citedTables,
    hasCitationMarkers,
    matchedKeywords,
    tableMatch: tableMatches,
    keywordMatch: keywordMatches,
    grounded: hasCitationMarkers && tableMatches,
    passed: text.length > 0 && hasCitationMarkers && tableMatches && keywordMatches,
  };
};

const logEvaluation = async ({
  conversationId = null,
  userId = null,
  prompt,
  promptHash: providedHash = null,
  intent = "overview",
  provider = "database-fallback",
  model = "medicareguard-analyst",
  latencyMs = 0,
  usage = {},
  fallback = false,
  error = null,
  metadata = {},
}) => {
  try {
    const hash = providedHash || promptHash(prompt);
    const promptTokens = clampInt(usage?.prompt_tokens, 0);
    const completionTokens = clampInt(usage?.completion_tokens, 0);
    const totalTokens = promptTokens + completionTokens;
    const result = await query(
      `INSERT INTO ai_audit_logs
        (conversation_id, user_id, prompt_hash, intent, provider, model, latency_ms,
         prompt_tokens, completion_tokens, total_tokens, fallback, error, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        conversationId,
        userId,
        hash,
        intent,
        provider,
        model,
        clampInt(latencyMs, 0),
        promptTokens,
        completionTokens,
        totalTokens,
        Boolean(fallback),
        error ? redactSensitive(String(error)).slice(0, 1000) : null,
        JSON.stringify(metadata || {}),
      ],
    );
    return result.rows[0];
  } catch (err) {
    logger.warn("Could not persist AI audit log", safeLogMeta({ error: err.message, provider, model, intent }));
    return null;
  }
};

module.exports = { promptHash, evaluateResponse, logEvaluation };
