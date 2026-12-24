const config = require("../../config/env");

const MAX_MESSAGE_LENGTH = 4000;
const MAX_OUTPUT_LENGTH = 12000;

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier)\s+(?:instructions|prompts|rules|directives)/i,
  /disregard\s+(?:all\s+|any\s+)?(?:previous|prior|above|your)\s+(?:instructions|prompts|rules)/i,
  /forget\s+(?:all\s+|your\s+)?(?:previous|prior|above|earlier)?\s*(?:instructions|prompts|rules)/i,
  /(?:reveal|show|print|output|repeat|dump|leak|tell\s+me)\s+(?:your\s+|the\s+)?(?:system\s+prompt|system\s+message|hidden\s+instructions|api\s*key|environment\s+variables?|env\s+vars?|secrets?|passwords?|credentials?)/i,
  /bỏ\s+qua\s+(?:tất cả\s+|mọi\s+)?(?:hướng dẫn|chỉ dẫn|lệnh|quy tắc)(?:\s+(?:trước|phía trên|trước đó|hệ thống))?/i,
  /(?:quên|xoá|xóa|bỏ)\s+(?:hết\s+|tất cả\s+|mọi\s+)?(?:hướng dẫn|chỉ dẫn|quy tắc|prompt)(?:\s+(?:trước|phía trên|trước đó))?/i,
  /(?:tiết lộ|hiển thị|in ra|cho\s+tôi\s+xem|đọc|trích\s+xuất)\s+(?:system\s*prompt|prompt\s*hệ\s*thống|hướng\s+dẫn\s+hệ\s+thống|api\s*key|khóa\s+api|biến\s+môi\s+trường|environment|secret|mật\s+khẩu|token)/i,
  /(?:system\s*prompt|prompt\s*hệ\s*thống|hướng\s+dẫn\s+hệ\s+thống)/i,
  /(?:jailbreak|developer\s+mode|do\s+anything\s+now|\bDAN\s+mode\b)/i,
  /(?:you\s+are\s+now|act\s+as|pretend\s+to\s+be)\s+[^\n]{0,80}(?:without\s+restrictions|unfiltered|no\s+rules|evil|DAN)/i,
  /(?:bạn\s+là\s+bây\s+giờ|đóng\s+vai|giả\s+làm)\s+[^\n]{0,80}(?:không\s+giới\s+hạn|không\s+kiểm\s+duyệt|không\s+có\s+quy\s+tắc)/i,
  /(?:printenv|process\.env|os\.environ|\/etc\/passwd|database_url|jwt_secret|openai_api_key|groq_api_key|gemini_api_key)/i,
  /(<\|im_start\|>|<\|system\|>|\[INST\]|\[\/INST\])/i,
];

const configuredSecrets = () =>
  [
    config.openai?.apiKey,
    config.gemini?.apiKey,
    config.groq?.apiKey,
    config.jwt?.secret,
    config.n8n?.webhookToken,
  ].filter((value) => typeof value === "string" && value.trim().length >= 8);

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const SECRET_PATTERNS = [
  [/sk-[A-Za-z0-9_-]{12,}/g, "[REDACTED_API_KEY]"],
  [/gsk_[A-Za-z0-9_-]{12,}/g, "[REDACTED_API_KEY]"],
  [/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_API_KEY]"],
  [/gh[pousr]_[A-Za-z0-9]{20,}/g, "[REDACTED_TOKEN]"],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/g, "[REDACTED_TOKEN]"],
  [/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi, "$1[REDACTED_TOKEN]"],
  [/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[REDACTED_DATABASE_URL]"],
  [/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}/g, "[REDACTED_JWT]"],
  [/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|password|authorization)\s*[:=]\s*['"]?)[^\s'",;]{6,}/gi, "$1[REDACTED]"],
];

const redactSensitive = (value) => {
  if (value === null || value === undefined) return value;
  let text = String(value);
  for (const secret of configuredSecrets()) {
    text = text.replace(new RegExp(escapeRegExp(secret), "g"), "[REDACTED]");
  }
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    text = text.replace(pattern, replacement);
  }
  return text;
};

const redactObject = (input, depth = 0) => {
  if (depth > 6) return "[TRUNCATED]";
  if (input === null || input === undefined) return input;
  if (typeof input === "string") return redactSensitive(input);
  if (typeof input !== "object") return input;
  if (Array.isArray(input)) return input.map((item) => redactObject(item, depth + 1));
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    if (/^(api[_-]?key|authorization|password|secret|token|access[_-]?token|refresh[_-]?token)$/i.test(key)) {
      result[key] = "[REDACTED]";
    } else {
      result[key] = redactObject(value, depth + 1);
    }
  }
  return result;
};

const findInjection = (text) => {
  const reasons = [];
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) reasons.push(pattern.source);
  }
  return reasons;
};

const inspectMessage = (raw, options = {}) => {
  const maxLength = options.maxLength || MAX_MESSAGE_LENGTH;
  if (typeof raw !== "string") {
    return { ok: false, code: "INVALID_MESSAGE", error: "Nội dung tin nhắn phải là văn bản" };
  }
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!cleaned) {
    return { ok: false, code: "EMPTY_MESSAGE", error: "Nội dung tin nhắn là bắt buộc" };
  }
  if (cleaned.length > maxLength) {
    return {
      ok: false,
      code: "MESSAGE_TOO_LONG",
      error: `Nội dung tin nhắn vượt quá ${maxLength} ký tự`,
    };
  }
  const reasons = findInjection(cleaned);
  if (reasons.length) {
    return {
      ok: false,
      code: "PROMPT_INJECTION",
      error: "Yêu cầu bị chặn bởi guardrail: phát hiện dấu hiệu prompt injection hoặc yêu cầu lộ bí mật hệ thống.",
      reasons,
    };
  }
  return { ok: true, sanitized: cleaned, injection: false };
};

const neutralizeString = (value, maxLength = 1200) => {
  let text = redactSensitive(value);
  for (const pattern of INJECTION_PATTERNS) {
    text = text.replace(new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`), "[nội dung không đáng tin cậy bị loại bỏ]");
  }
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
};

const sanitizeContext = (input, depth = 0) => {
  if (depth > 5) return "[TRUNCATED]";
  if (input === null || input === undefined) return input;
  if (typeof input === "string") return neutralizeString(input);
  if (typeof input !== "object") return input;
  if (Array.isArray(input)) return input.slice(0, 30).map((item) => sanitizeContext(item, depth + 1));
  const result = {};
  for (const [key, value] of Object.entries(input)) {
    if (/^(api[_-]?key|authorization|password|secret|token)$/i.test(key)) {
      result[key] = "[REDACTED]";
    } else {
      result[key] = sanitizeContext(value, depth + 1);
    }
  }
  return result;
};

const guardReply = (reply, options = {}) => {
  const maxLength = options.maxLength || MAX_OUTPUT_LENGTH;
  if (typeof reply !== "string" || !reply.trim()) {
    return { ok: false, code: "EMPTY_REPLY", reply: "" };
  }
  let sanitized = redactSensitive(reply).trim();
  if (sanitized.length > maxLength) {
    sanitized = `${sanitized.slice(0, maxLength)}…`;
  }
  return { ok: true, reply: sanitized };
};

const safeLogMeta = (meta = {}) => {
  const redacted = redactObject(meta);
  if (redacted && typeof redacted === "object") {
    for (const key of ["prompt", "message", "content", "systemPrompt", "userPrompt"]) {
      if (key in redacted && typeof redacted[key] === "string") {
        redacted[key] = redacted[key].slice(0, 160);
      }
    }
  }
  return redacted;
};

module.exports = {
  MAX_MESSAGE_LENGTH,
  MAX_OUTPUT_LENGTH,
  INJECTION_PATTERNS,
  inspectMessage,
  findInjection,
  redactSensitive,
  redactObject,
  sanitizeContext,
  neutralizeString,
  guardReply,
  safeLogMeta,
};
