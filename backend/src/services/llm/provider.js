const config = require("../../config/env");
const logger = require("../../utils/logger");
const { redactSensitive, safeLogMeta } = require("./guardrails");

const SUPPORTED_PROVIDERS = ["groq", "openai", "gemini", "ollama"];

class ProviderError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    this.status = options.status || null;
    this.retryable = options.retryable !== false;
  }
}

const circuits = new Map();

const resetCircuitBreakers = () => circuits.clear();

const circuitFor = (provider) => {
  if (!circuits.has(provider)) circuits.set(provider, { failures: 0, openUntil: 0, openedAt: 0 });
  return circuits.get(provider);
};

const circuitState = (provider) => {
  const state = circuitFor(provider);
  const now = Date.now();
  if (state.openUntil && state.openUntil <= now) {
    state.openUntil = 0;
    state.failures = 0;
  }
  return {
    provider,
    state: state.openUntil > now ? "open" : "closed",
    failures: state.failures,
    openUntil: state.openUntil || null,
  };
};

const isCircuitOpen = (provider, cb = {}) => {
  const state = circuitFor(provider);
  const now = Date.now();
  if (state.openUntil && state.openUntil <= now) {
    state.openUntil = 0;
    state.failures = 0;
    return false;
  }
  if (!state.openUntil && cb.threshold && state.failures >= cb.threshold) {
    state.openedAt = now;
    state.openUntil = now + (cb.resetMs || 60000);
    return true;
  }
  return state.openUntil > now;
};

const recordFailure = (provider, cb = {}) => {
  const state = circuitFor(provider);
  state.failures += 1;
  if (state.failures >= (cb.threshold || 3)) {
    state.openedAt = Date.now();
    state.openUntil = state.openedAt + (cb.resetMs || 60000);
  }
};

const recordSuccess = (provider) => {
  const state = circuitFor(provider);
  state.failures = 0;
  state.openedAt = 0;
  state.openUntil = 0;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const safeErrorText = (value, max = 240) => redactSensitive(String(value || "")).replace(/\s+/g, " ").trim().slice(0, max);

const classifyFetchError = (error, timeoutMs, provider) => {
  if (error?.name === "AbortError" || error?.code === "ABORT_ERR") {
    return new ProviderError("timeout", `${provider}: timeout sau ${timeoutMs}ms`, { retryable: true });
  }
  return new ProviderError("network_error", `${provider}: lỗi kết nối (${safeErrorText(error?.message || "network")})`, { retryable: true });
};

const fetchWithTimeout = async (provider, url, options, timeoutMs) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    return { response, cleanup: () => clearTimeout(timer) };
  } catch (error) {
    clearTimeout(timer);
    throw classifyFetchError(error, timeoutMs, provider);
  }
};

const parseUsage = (usage, fallbackPrompt, reply) => {
  const promptTokens = Number(usage?.prompt_tokens ?? usage?.promptTokenCount ?? usage?.prompt_eval_count ?? 0);
  const completionTokens = Number(usage?.completion_tokens ?? usage?.candidatesTokenCount ?? usage?.eval_count ?? 0);
  return {
    prompt_tokens: Number.isFinite(promptTokens) && promptTokens > 0 ? Math.round(promptTokens) : fallbackPrompt,
    completion_tokens: Number.isFinite(completionTokens) && completionTokens > 0 ? Math.round(completionTokens) : Math.ceil(String(reply || "").length / 4),
  };
};

const responseError = async (provider, response) => {
  let detail = "";
  try {
    const text = await response.text();
    try {
      const json = JSON.parse(text);
      detail = json?.error?.message || json?.message || text;
    } catch {
      detail = text;
    }
  } catch {
    detail = "";
  }
  const status = response.status;
  const retryable = status === 429 || status >= 500;
  return new ProviderError(
    status === 401 || status === 403 ? "auth_error" : status === 429 ? "rate_limited" : "http_error",
    `${provider}: HTTP ${status}${detail ? ` — ${safeErrorText(detail)}` : ""}`,
    { status, retryable },
  );
};

const resolveOptions = (overrides = {}) => {
  const base = {
    provider: config.llm?.provider || "auto",
    maxTokens: config.llm?.maxTokens || 700,
    temperature: Number.isFinite(config.llm?.temperature) ? config.llm.temperature : 0.2,
    timeoutMs: config.llm?.timeoutMs || 12000,
    retries: config.llm?.retries ?? 1,
    circuitBreaker: {
      threshold: config.llm?.circuitBreaker?.threshold || 3,
      resetMs: config.llm?.circuitBreaker?.resetMs || 60000,
    },
    openai: { ...config.openai },
    gemini: { ...config.gemini },
    groq: { ...config.groq },
    ollama: { ...config.ollama },
  };
  return {
    ...base,
    ...overrides,
    circuitBreaker: { ...base.circuitBreaker, ...(overrides.circuitBreaker || {}) },
    openai: { ...base.openai, ...(overrides.openai || {}) },
    gemini: { ...base.gemini, ...(overrides.gemini || {}) },
    groq: { ...base.groq, ...(overrides.groq || {}) },
    ollama: { ...base.ollama, ...(overrides.ollama || {}) },
  };
};

const isConfigured = (provider, options) => {
  if (provider === "openai") return Boolean(options.openai?.apiKey && options.openai?.baseUrl);
  if (provider === "groq") return Boolean(options.groq?.apiKey && options.groq?.baseUrl);
  if (provider === "gemini") return Boolean(options.gemini?.apiKey && options.gemini?.baseUrl);
  if (provider === "ollama") return Boolean(options.ollama?.baseUrl);
  return false;
};

const resolveProviderChain = (options) => {
  const selected = String(options.provider || "auto").trim().toLowerCase();
  if (["database", "database-fallback", "none", "off"].includes(selected)) return [];
  if (selected === "auto") return SUPPORTED_PROVIDERS.filter((provider) => isConfigured(provider, options));
  const requested = selected.split(",").map((item) => item.trim()).filter(Boolean);
  return requested.filter((provider) => SUPPORTED_PROVIDERS.includes(provider) && isConfigured(provider, options));
};

const providerModel = (provider, options) => {
  if (provider === "openai") return options.openai.model || "gpt-4o-mini";
  if (provider === "groq") return options.groq.model || "openai/gpt-oss-120b";
  if (provider === "gemini") return options.gemini.model || "gemini-2.0-flash";
  if (provider === "ollama") return options.ollama.model || "llama3.1";
  return "unknown";
};

const normalizeMessages = (system, user) => [
  { role: "system", content: String(system || "") },
  { role: "user", content: String(user || "") },
];

const readSSE = async (response, onEvent) => {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    let index;
    while ((index = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, index).replace(/\r$/, "");
      buffer = buffer.slice(index + 1);
      if (!line.trim() || line.startsWith(":")) continue;
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      if (data) onEvent(data);
    }
  }
  if (buffer.trim().startsWith("data:")) {
    const data = buffer.trim().slice(5).trim();
    if (data && data !== "[DONE]") onEvent(data);
  }
};

const callOpenAICompatible = async ({ provider, baseUrl, apiKey, model, system, user, maxTokens, temperature, timeoutMs, onToken }) => {
  const streaming = typeof onToken === "function";
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body = {
    model,
    messages: normalizeMessages(system, user),
    temperature,
    max_tokens: maxTokens,
    stream: streaming,
  };
  const { response, cleanup } = await fetchWithTimeout(
    provider,
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    },
    timeoutMs,
  );
  try {
    if (!response.ok) throw await responseError(provider, response);
    if (!streaming) {
      const payload = await response.json();
      const raw = payload?.choices?.[0]?.message?.content;
      const reply = Array.isArray(raw)
        ? raw.map((part) => part?.text || "").join("")
        : String(raw || "");
      if (!reply.trim()) throw new ProviderError("empty_reply", `${provider}: phản hồi rỗng`, { retryable: true });
      return {
        reply: reply.trim(),
        model: payload.model || model,
        usage: parseUsage(payload.usage, Math.ceil((String(system).length + String(user).length) / 4), reply),
      };
    }

    let reply = "";
    let usage = null;
    await readSSE(response, (data) => {
      let parsed;
      try {
        parsed = JSON.parse(data);
      } catch {
        return;
      }
      if (parsed.usage) usage = parsed.usage;
      const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.text ?? "";
      const text = Array.isArray(delta) ? delta.map((part) => part?.text || "").join("") : String(delta || "");
      if (text) {
        reply += text;
        onToken(text);
      }
    });
    if (!reply.trim()) throw new ProviderError("empty_reply", `${provider}: phản hồi stream rỗng`, { retryable: true });
    return {
      reply: reply.trim(),
      model,
      usage: parseUsage(usage, Math.ceil((String(system).length + String(user).length) / 4), reply),
    };
  } finally {
    cleanup();
  }
};

const callGemini = async ({ baseUrl, apiKey, model, system, user, maxTokens, temperature, timeoutMs, onToken }) => {
  const streaming = typeof onToken === "function";
  const base = baseUrl.replace(/\/+$/, "");
  const endpoint = streaming ? "streamGenerateContent" : "generateContent";
  const url = `${base}/models/${encodeURIComponent(model)}:${endpoint}?key=${encodeURIComponent(apiKey)}${streaming ? "&alt=sse" : ""}`;
  const body = {
    systemInstruction: { parts: [{ text: String(system || "") }] },
    contents: [{ role: "user", parts: [{ text: String(user || "") }] }],
    generationConfig: { temperature, maxOutputTokens: maxTokens },
  };
  const { response, cleanup } = await fetchWithTimeout(
    "gemini",
    url,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    timeoutMs,
  );
  try {
    if (!response.ok) throw await responseError("gemini", response);
    const extract = (payload) =>
      (payload?.candidates?.[0]?.content?.parts || []).map((part) => part?.text || "").join("");

    if (!streaming) {
      const payload = await response.json();
      const reply = extract(payload);
      if (!reply.trim()) throw new ProviderError("empty_reply", "gemini: phản hồi rỗng", { retryable: true });
      return {
        reply: reply.trim(),
        model,
        usage: parseUsage(payload?.usageMetadata, Math.ceil((String(system).length + String(user).length) / 4), reply),
      };
    }

    let reply = "";
    let usage = null;
    await readSSE(response, (data) => {
      let parsed;
      try {
        parsed = JSON.parse(data);
      } catch {
        return;
      }
      if (parsed.usageMetadata) usage = parsed.usageMetadata;
      const text = extract(parsed);
      if (text) {
        reply += text;
        onToken(text);
      }
    });
    if (!reply.trim()) throw new ProviderError("empty_reply", "gemini: phản hồi stream rỗng", { retryable: true });
    return {
      reply: reply.trim(),
      model,
      usage: parseUsage(usage, Math.ceil((String(system).length + String(user).length) / 4), reply),
    };
  } finally {
    cleanup();
  }
};

const callOllama = async ({ baseUrl, model, system, user, maxTokens, temperature, timeoutMs, onToken }) => {
  const streaming = typeof onToken === "function";
  const root = baseUrl.replace(/\/+$/, "");
  const url = root.endsWith("/api") ? `${root}/chat` : `${root}/api/chat`;
  const body = {
    model,
    messages: normalizeMessages(system, user),
    stream: streaming,
    options: { temperature, num_predict: maxTokens },
  };
  const { response, cleanup } = await fetchWithTimeout(
    "ollama",
    url,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
    timeoutMs,
  );
  try {
    if (!response.ok) throw await responseError("ollama", response);
    if (!streaming) {
      const payload = await response.json();
      const reply = String(payload?.message?.content || "");
      if (!reply.trim()) throw new ProviderError("empty_reply", "ollama: phản hồi rỗng", { retryable: true });
      return {
        reply: reply.trim(),
        model: payload.model || model,
        usage: parseUsage(
          { prompt_eval_count: payload.prompt_eval_count, eval_count: payload.eval_count },
          Math.ceil((String(system).length + String(user).length) / 4),
          reply,
        ),
      };
    }

    const decoder = new TextDecoder();
    let buffer = "";
    let reply = "";
    let usage = null;
    const handleLine = (line) => {
      if (!line.trim()) return;
      let parsed;
      try {
        parsed = JSON.parse(line);
      } catch {
        return;
      }
      const text = String(parsed?.message?.content || "");
      if (text) {
        reply += text;
        onToken(text);
      }
      if (parsed.done) {
        usage = { prompt_eval_count: parsed.prompt_eval_count, eval_count: parsed.eval_count };
      }
    };
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let index;
      while ((index = buffer.indexOf("\n")) >= 0) {
        handleLine(buffer.slice(0, index).replace(/\r$/, ""));
        buffer = buffer.slice(index + 1);
      }
    }
    handleLine(buffer);
    if (!reply.trim()) throw new ProviderError("empty_reply", "ollama: phản hồi stream rỗng", { retryable: true });
    return {
      reply: reply.trim(),
      model,
      usage: parseUsage(usage, Math.ceil((String(system).length + String(user).length) / 4), reply),
    };
  } finally {
    cleanup();
  }
};

const callProvider = async (provider, options, payload, onToken) => {
  const common = {
    system: payload.system,
    user: payload.user,
    maxTokens: options.maxTokens,
    temperature: options.temperature,
    timeoutMs: options.timeoutMs,
    onToken,
  };
  if (provider === "openai") {
    return callOpenAICompatible({ provider, ...common, baseUrl: options.openai.baseUrl, apiKey: options.openai.apiKey, model: options.openai.model });
  }
  if (provider === "groq") {
    return callOpenAICompatible({ provider, ...common, baseUrl: options.groq.baseUrl, apiKey: options.groq.apiKey, model: options.groq.model });
  }
  if (provider === "gemini") {
    return callGemini({ ...common, baseUrl: options.gemini.baseUrl, apiKey: options.gemini.apiKey, model: options.gemini.model });
  }
  if (provider === "ollama") {
    return callOllama({ ...common, baseUrl: options.ollama.baseUrl, model: options.ollama.model });
  }
  throw new ProviderError("unsupported_provider", `Provider không hỗ trợ: ${provider}`, { retryable: false });
};

const executeWithResilience = async (provider, options, payload, onToken) => {
  const cb = options.circuitBreaker || {};
  if (isCircuitOpen(provider, cb)) {
    throw new ProviderError("circuit_open", `${provider}: circuit breaker đang mở`, { retryable: false });
  }
  const retries = Math.max(0, Number(options.retries) || 0);
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const result = await callProvider(provider, options, payload, onToken);
      recordSuccess(provider);
      return result;
    } catch (error) {
      lastError = error instanceof ProviderError
        ? error
        : new ProviderError("provider_error", `${provider}: ${safeErrorText(error?.message || "lỗi không xác định")}`, { retryable: false });
      if (attempt < retries && lastError.retryable !== false) {
        await sleep(200 * 2 ** attempt);
        continue;
      }
      recordFailure(provider, cb);
      throw lastError;
    }
  }
  throw lastError;
};

const generate = async (payload = {}, overrides = {}) => {
  const startedAt = Date.now();
  const options = resolveOptions(overrides);
  const system = String(payload.system || "");
  const user = String(payload.user || "");
  const onToken = typeof payload.onToken === "function" ? payload.onToken : null;
  const promptTokens = Math.ceil((system.length + user.length) / 4);
  const chain = resolveProviderChain(options);
  const errors = [];

  if (!chain.length) {
    const selected = String(options.provider || "auto").toLowerCase();
    const reason = selected === "auto"
      ? "Chưa cấu hình LLM provider (thiếu API key hoặc OLLAMA_BASE_URL)"
      : `Provider '${selected}' chưa được cấu hình hoặc không hợp lệ`;
    return {
      ok: false,
      provider: "database-fallback",
      model: "medicareguard-analyst",
      reply: "",
      usage: { prompt_tokens: promptTokens, completion_tokens: 0 },
      latencyMs: Date.now() - startedAt,
      errors: [{ provider: selected, code: "not_configured", message: reason }],
      reason,
    };
  }

  for (const provider of chain) {
    if (!isConfigured(provider, options)) {
      errors.push({ provider, code: "not_configured", message: `${provider}: chưa cấu hình` });
      continue;
    }
    const model = providerModel(provider, options);
    try {
      if (onToken) {
        let emitted = 0;
        try {
          const result = await executeWithResilience(provider, options, { system, user }, (token) => {
            emitted += 1;
            onToken(token);
          });
          return {
            ok: true,
            provider,
            model: result.model || model,
            reply: result.reply,
            usage: result.usage,
            latencyMs: Date.now() - startedAt,
            fallback: false,
            streamed: true,
            errors,
          };
        } catch (streamError) {
          if (emitted > 0) throw streamError;
          errors.push({ provider, code: streamError.code || "stream_error", message: safeErrorText(streamError.message) });
          logger.warn("LLM streaming failed, retrying non-stream", safeLogMeta({ provider, code: streamError.code }));
          const result = await executeWithResilience(provider, options, { system, user }, null);
          return {
            ok: true,
            provider,
            model: result.model || model,
            reply: result.reply,
            usage: result.usage,
            latencyMs: Date.now() - startedAt,
            fallback: false,
            streamed: false,
            errors,
          };
        }
      }
      const result = await executeWithResilience(provider, options, { system, user }, null);
      return {
        ok: true,
        provider,
        model: result.model || model,
        reply: result.reply,
        usage: result.usage,
        latencyMs: Date.now() - startedAt,
        fallback: false,
        streamed: false,
        errors,
      };
    } catch (error) {
      const entry = {
        provider,
        code: error.code || "provider_error",
        message: safeErrorText(error.message),
      };
      errors.push(entry);
      logger.warn("LLM provider failed", safeLogMeta(entry));
    }
  }

  const reason = errors.length
    ? errors.map((item) => `${item.provider}: ${item.code}`).join("; ")
    : "Không có provider khả dụng";
  return {
    ok: false,
    provider: "database-fallback",
    model: "medicareguard-analyst",
    reply: "",
    usage: { prompt_tokens: promptTokens, completion_tokens: 0 },
    latencyMs: Date.now() - startedAt,
    errors,
    reason,
  };
};

module.exports = {
  SUPPORTED_PROVIDERS,
  ProviderError,
  generate,
  resolveOptions,
  resolveProviderChain,
  isConfigured,
  resetCircuitBreakers,
  circuitState,
  estimateTokens: (text) => Math.ceil(String(text || "").length / 4),
};
