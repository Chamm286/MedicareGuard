const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../../../.env") });
require("dotenv").config();

const bool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
};

const config = {
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 4000),
  apiPrefix: process.env.API_PREFIX || "/api",
  isProduction: process.env.NODE_ENV === "production",
  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:3000,http://localhost:8080")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  jwt: {
    secret: process.env.JWT_SECRET || "change-me-in-production-medicareguard-2026",
    expiresIn: process.env.JWT_EXPIRES_IN || "12h",
  },
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 10),
  database: {
    url:
      process.env.DATABASE_URL ||
      `postgresql://${process.env.POSTGRES_USER || "medicare"}:${process.env.POSTGRES_PASSWORD || "medicare"}@${process.env.POSTGRES_HOST || "localhost"}:${process.env.POSTGRES_PORT || 5433}/${process.env.POSTGRES_DB || "medicareguard"}`,
    ssl: bool(process.env.DATABASE_SSL, false),
  },
  seedOnStart: bool(process.env.SEED_ON_START, false),
  openai: {
    apiKey: process.env.OPENAI_API_KEY || "",
    model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    baseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, ""),
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || "",
    model: process.env.GEMINI_MODEL || "gemini-2.0-flash",
    baseUrl: (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta").replace(/\/+$/, ""),
  },
  groq: {
    apiKey: process.env.GROQ_API_KEY || "",
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    baseUrl: (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/+$/, ""),
  },
  ollama: {
    baseUrl: (process.env.OLLAMA_BASE_URL || process.env.LLM_OLLAMA_BASE_URL || "").replace(/\/+$/, ""),
    model: process.env.OLLAMA_MODEL || "llama3.1",
  },
  llm: {
    provider: (process.env.LLM_PROVIDER || "auto").trim().toLowerCase(),
    maxTokens: Number(process.env.AI_MAX_TOKENS || 700),
    temperature: Number.isFinite(Number(process.env.AI_TEMPERATURE)) ? Number(process.env.AI_TEMPERATURE) : 0.2,
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 12000),
    retries: Math.max(0, Math.min(4, Number(process.env.AI_RETRIES ?? 1))),
    historyLimit: 10,
    circuitBreaker: {
      threshold: Math.max(1, Number(process.env.AI_CIRCUIT_THRESHOLD || 3)),
      resetMs: Math.max(1000, Number(process.env.AI_CIRCUIT_RESET_MS || 60000)),
    },
    rateLimit: {
      windowMs: Math.max(1000, Number(process.env.AI_RATE_LIMIT_WINDOW_MS || 10 * 60 * 1000)),
      max: Math.max(1, Number(process.env.AI_RATE_LIMIT_MAX || 30)),
    },
  },
  n8n: {
    aiChatUrl: process.env.N8N_AI_CHAT_URL || "",
    timeoutMs: Number(process.env.N8N_AI_CHAT_TIMEOUT_MS || 15000),
    webhookToken: process.env.MG_N8N_WEBHOOK_TOKEN || "",
  },
  fraudRiskThreshold: (() => {
    const configured = Number(process.env.FRAUD_RISK_THRESHOLD ?? process.env.MG_FRAUD_RISK_THRESHOLD ?? 50);
    if (!Number.isFinite(configured)) return 50;
    return Math.min(100, Math.max(1, Math.round(configured)));
  })(),
};

module.exports = config;
