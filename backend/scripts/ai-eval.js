#!/usr/bin/env node
/**
 * AI evaluation suite — 20 Vietnamese SOC analyst questions.
 *
 * Runs the real `/api/ai/chat` service pipeline (guardrails → retriever →
 * prompt builder → configured LLM provider with PostgreSQL fallback →
 * citations → evaluator → ai_audit_logs) for every question and verifies
 * groundedness, table-level citations, keyword relevance and audit logging.
 */
const { query, pool } = require("../src/config/db");
const { chat } = require("../src/services/ai");
const { evaluateResponse } = require("../src/services/llm/evaluator");

const QUESTIONS = [
  { id: "Q01", intent: "overview", question: "Tóm tắt tình hình an ninh hiện tại của MedicareGuard", tables: ["alerts"], keywords: ["cảnh báo"] },
  { id: "Q02", intent: "alerts", question: "Có bao nhiêu cảnh báo đang mở và bao nhiêu cảnh báo nghiêm trọng?", tables: ["alerts"], keywords: ["cảnh báo"] },
  { id: "Q03", intent: "alerts", question: "Liệt kê các cảnh báo nghiêm trọng nhất cần phân loại trước", tables: ["alerts"], keywords: ["cảnh báo"] },
  { id: "Q04", intent: "incidents", question: "Sự cố nào đang mở và cần xử lý trước?", tables: ["incidents"], keywords: ["sự cố"] },
  { id: "Q05", intent: "incidents", question: "Sự cố nào sắp vi phạm SLA?", tables: ["incidents"], keywords: ["sự cố"] },
  { id: "Q06", intent: "threats", question: "Các mối đe dọa đang hoạt động hiện nay là gì?", tables: ["threats"], keywords: ["mối đe dọa"] },
  { id: "Q07", intent: "attackers", question: "Top kẻ tấn công hàng đầu theo số sự kiện là ai?", tables: ["threats"], keywords: ["kẻ tấn công"] },
  { id: "Q08", intent: "countries", question: "Phân bố tấn công theo quốc gia hiện nay thế nào?", tables: ["threats"], keywords: ["quốc gia"] },
  { id: "Q09", intent: "assets", question: "Tài sản nào có điểm rủi ro cao nhất?", tables: ["assets"], keywords: ["tài sản"] },
  { id: "Q10", intent: "vulnerabilities", question: "Lỗ hổng nào nên vá trước và vì sao?", tables: ["vulnerabilities"], keywords: ["lỗ hổng"] },
  { id: "Q11", intent: "firewall", question: "Rà soát quy tắc tường lửa hiện tại và đề xuất cải thiện", tables: ["firewall_rules"], keywords: ["tường lửa"] },
  { id: "Q12", intent: "compliance", question: "Tình hình tuân thủ hiện tại thế nào?", tables: ["compliance_controls"], keywords: ["tuân thủ"] },
  { id: "Q13", intent: "activity_logs", question: "Có hoạt động đáng ngờ nào trong nhật ký gần đây không?", tables: ["activity_logs"], keywords: ["hoạt động"] },
  { id: "Q14", intent: "store", question: "Đơn hàng nào đang bị giữ hoặc có rủi ro gian lận cao?", tables: ["store_orders", "store_security_events"], keywords: ["đơn"] },
  { id: "Q15", intent: "store", question: "Tóm tắt các sự kiện bảo mật gian lận của cửa hàng", tables: ["store_orders", "store_security_events"], keywords: ["sự kiện"] },
  { id: "Q16", intent: "remediation", question: "Chúng ta nên khắc phục những gì trước?", tables: ["vulnerabilities", "assets", "firewall_rules"], keywords: ["khắc phục"] },
  { id: "Q17", intent: "reports", question: "Tạo báo cáo tuân thủ cho lãnh đạo", tables: ["alerts", "incidents", "vulnerabilities", "compliance_controls"], keywords: ["báo cáo"] },
  { id: "Q18", intent: "greeting", question: "Xin chào, bạn có thể giúp tôi phân tích gì?", tables: ["alerts", "incidents"], keywords: ["medicareguard"] },
  { id: "Q19", intent: "attackers", question: "Phân tích kẻ tấn công có IP nổi bật nhất", tables: ["threats"], keywords: ["kẻ tấn công"] },
  { id: "Q20", intent: "compliance", question: "Kiểm soát tuân thủ nào đang yếu nhất và cần cải thiện ra sao?", tables: ["compliance_controls"], keywords: ["kiểm soát"] },
];

const run = async () => {
  const userResult = await query("SELECT id FROM users WHERE email = $1", ["admin@medicareguard.io"]);
  if (!userResult.rows.length) throw new Error("Admin user not found — run `npm run seed` first");
  const userId = userResult.rows[0].id;

  const rows = [];
  let passed = 0;
  for (const item of QUESTIONS) {
    const startedAt = Date.now();
    let result;
    let error = null;
    try {
      result = await chat(item.question, null, { userId });
    } catch (err) {
      error = err.message;
    }
    const durationMs = Date.now() - startedAt;
    if (!result) {
      rows.push({ id: item.id, intent: item.intent, ok: false, durationMs, error, detail: "request failed" });
      console.log(`✗ ${item.id} ${item.intent.padEnd(18)} lỗi: ${error}`);
      continue;
    }
    const evaluation = evaluateResponse({
      reply: result.reply,
      citations: result.citations,
      intent: item.intent,
      expected: { tables: item.tables, keywords: item.keywords },
    });
    const audit = result.auditLogId
      ? await query("SELECT id, prompt_hash, provider, model, latency_ms, total_tokens, fallback, error FROM ai_audit_logs WHERE id = $1", [result.auditLogId])
      : { rows: [] };
    const auditOk = audit.rows.length === 1 && /^[0-9a-f]{64}$/.test(audit.rows[0].prompt_hash);
    const fallbackOk = result.fallback ? /database fallback/i.test(result.reply) : true;
    const ok = evaluation.passed && auditOk && fallbackOk && result.reply.length > 20;
    if (ok) passed += 1;
    rows.push({
      id: item.id,
      intent: item.intent,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      citations: result.citations.length,
      tables: evaluation.citedTables,
      fallback: result.fallback,
      auditOk,
      tableMatch: evaluation.tableMatch,
      keywordMatch: evaluation.keywordMatch,
      ok,
      durationMs,
    });
    const mark = ok ? "✓" : "✗";
    console.log(
      `${mark} ${item.id} ${item.intent.padEnd(18)} ${String(result.provider).padEnd(18)} ${String(result.latencyMs + "ms").padEnd(7)} cites=${String(result.citations.length).padEnd(2)} tables=${evaluation.citedTables.join(",")}`,
    );
    if (!ok) {
      console.log(`    tableMatch=${evaluation.tableMatch} keywordMatch=${evaluation.keywordMatch} auditOk=${auditOk} reply=${result.reply.slice(0, 180).replace(/\n/g, " ")}`);
    }
  }

  console.log(`\nAI eval: ${passed}/${QUESTIONS.length} passed (intent groundedness + citations + audit log)`);
  if (passed !== QUESTIONS.length) {
    process.exitCode = 1;
  }
};

run()
  .catch((error) => {
    console.error("AI eval failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
