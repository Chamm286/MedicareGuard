import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const { workflows: registry, workflowStorageMap } = require(path.join(ROOT, "backend/src/config/automation.js"));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "n8n/workflows/manifest.json"), "utf8"));

const UI_MAP = {
  "ransomware-containment": { page: "/automation + /alerts/[id]", panel: "Badge Ransomware, nút Run playbook", expect: "Execution mới trong n8n, sự cố P1 & ticket tự động, audit log mức automation." },
  "phishing-triage": { page: "/automation + /alerts/[id]", panel: "Badge Phishing, nút Run", expect: "Detonate URL/tệp giả lập, cách ly email, tạo sự cố & ticket đặt lại mật khẩu." },
  "vulnerability-sla": { page: "/automation + /vulnerabilities/[id]", panel: "Panel SLA Lỗ hổng (WorkflowPanel)", expect: "Lấy CVE CVSS cao nhất, chấm điểm lâm sàng, leo thang SLA & tạo ticket vá lỗi." },
  "compliance-evidence": { page: "/automation + /reports", panel: "Panel Bằng chứng Tuân thủ Liên tục", expect: "Thu thập bằng chứng IAM/firewall, đóng gói hash & cập nhật báo cáo kiểm toán." },
  "ecommerce-fraud-response": { page: "/automation + /store/admin", panel: "Panel E-commerce Fraud + đơn tự động hủy", expect: "Xác minh IP/quốc gia, tự động hủy đơn rủi ro ≥50 kèm ghi chú hoặc xác nhận đơn <50, auto-block IP an toàn & cảnh báo SOC." },
  "live-attack-monitor": { page: "/automation + /dashboard", panel: "Badge Live Monitor (WorkflowPanel)", expect: "Quét cảnh báo chưa thông báo, auto-block IP công khai nghiêm trọng & gửi Telegram/Gmail." },
  "identity-attack": { page: "/automation + /users", panel: "Panel Phát hiện Tấn công Danh tính", expect: "Tải ngữ cảnh tài khoản, tạo yêu cầu phê duyệt UI (one-time decision) & ghi audit." },
  "impossible-travel": { page: "/automation + /logs", panel: "Panel Phát hiện Di chuyển Bất khả thi", expect: "Kiểm tra lịch sử phiên đăng nhập, tạo cảnh báo & thu hồi phiên sau khi admin duyệt." },
  "fraud-confirmed-response": { page: "/automation + /store/admin", panel: "Panel Fraud Confirmed & Chặn IP", expect: "Đánh dấu đơn fraud confirmed, thêm rule chặn IP trong firewall_rules & ghi audit." },
  "mg-block-ip": { page: "/automation + /firewall", panel: "Panel Block IP Workflow (form IP + Run)", expect: "Chặn IP theo chính sách deny, ghi activity_logs & gửi thông báo Telegram/Gmail." },
  "ai-chat-analyst": { page: "/automation + /ai", panel: "Panel Workflow đang phục vụ + Citations", expect: "Nhận câu hỏi + RAG PostgreSQL, trả phân tích AI kèm trích dẫn & executionId." },
  "ai-incident-summarizer": { page: "/automation + /incidents/[id]", panel: "Panel AI Incident Summarizer", expect: "Tóm tắt sự cố bằng Groq AI (hoặc fallback xác định) & gửi kênh trực ban." },
  "incident-triage-agent": { page: "/automation + /incidents/[id]", panel: "Panel Incident Triage Agent", expect: "AI Agent gọi tool asset-risk & MITRE, cập nhật ưu tiên sự cố & tạo ticket." },
  "threat-hunt-agent": { page: "/automation + /threat-intel", panel: "Panel Threat Hunt Agent", expect: "AI Agent quét cảnh báo/IOC, đối chiếu MITRE ATT&CK & mở sự cố săn tìm." },
  "compliance-ai-audit": { page: "/automation + /reports", panel: "Panel Compliance AI Audit", expect: "AI Agent tra cứu kiểm soát HIPAA/NIST/ISO 27001, tạo ticket khắc phục khoảng trống." },
};

const CORE_ENDPOINTS = [
  ["POST", "/api/auth/login", "Public", "Đăng nhập SOC Console & cấp JWT"],
  ["GET", "/api/health/db", "Public", "Kiểm tra kết nối & độ trễ PostgreSQL 17"],
  ["GET", "/api/system/storage", "JWT", "Thông tin DB, bảng thật, số dòng & thống kê n8n"],
  ["GET", "/api/system/endpoints", "JWT", "Danh sách endpoint API chính & tổng route"],
  ["GET", "/api/dashboard/summary", "Optional", "KPI, bản đồ tấn công, SLA & tuân thủ"],
  ["GET", "/api/alerts", "JWT", "Danh sách & bộ lọc cảnh báo"],
  ["GET", "/api/alerts/:id/workflows", "JWT", "Gợi ý workflow n8n liên quan cảnh báo"],
  ["GET", "/api/incidents", "JWT", "Danh sách sự cố, SLA & timeline"],
  ["GET", "/api/vulnerabilities", "JWT", "Quản lý lỗ hổng CVE & SLA"],
  ["GET", "/api/firewall-rules", "JWT", "Chính sách tường lửa allow/deny"],
  ["GET", "/api/automation/workflows", "JWT", "Registry 15 workflow n8n & thống kê"],
  ["GET", "/api/automation/workflows/:id", "JWT", "Chi tiết workflow, node list & lịch sử"],
  ["GET", "/api/automation/workflows/:id/database", "JWT", "Bảng DB đọc/ghi & endpoint workflow gọi"],
  ["GET", "/api/automation/workflows/:id/executions", "JWT", "Lịch sử thực thi workflow"],
  ["POST", "/api/automation/workflows/:id/run", "JWT", "Kích hoạt chạy thật workflow trên n8n"],
  ["POST", "/api/ai/chat", "JWT", "Chuyên viên AI (RAG PostgreSQL + Groq)"],
  ["GET", "/api/store/admin/orders", "JWT", "Đơn hàng Medicare Store & gian lận"],
  ["GET", "/api/reports/export/csv", "JWT", "Xuất báo cáo SOC CSV"],
];

const esc = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const loadScreenshotDataUri = (id) => {
  const file = path.join(ROOT, "docs/screenshots", `n8n-${id}.png`);
  if (!fs.existsSync(file)) return null;
  const buf = fs.readFileSync(file);
  return `data:image/png;base64,${buf.toString("base64")}`;
};

const nowVN = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
}).format(new Date());

const loadWorkflowDetails = () =>
  manifest.workflows.map((m, idx) => {
    const wfJson = JSON.parse(fs.readFileSync(path.join(ROOT, m.file), "utf8"));
    const meta = registry.find((w) => w.id === m.id) || {};
    const storage = workflowStorageMap[m.id] || { reads: [], writes: [], endpoints: [] };
    const ui = UI_MAP[m.id] || { page: "/automation", panel: "WorkflowPanel", expect: "Ghi execution & audit log." };
    const executableNodes = (wfJson.nodes || []).filter((n) => n.type !== "n8n-nodes-base.stickyNote");
    const stickyCount = (wfJson.nodes || []).filter((n) => n.type === "n8n-nodes-base.stickyNote").length;
    const aiAgents = executableNodes.filter((n) => /agent|lmChat|openai|groq|gemini/i.test(`${n.type} ${n.name}`)).length;
    return {
      index: idx + 1,
      id: m.id,
      name: meta.name || m.name,
      description: meta.description || "",
      category: meta.category || meta.group || "SOC",
      trigger: meta.trigger || "Webhook",
      webhook: meta.webhook || `/webhook/mg-${m.id}`,
      schedule: meta.schedule || "Hướng sự kiện",
      targetSla: meta.targetSla || "—",
      version: meta.version || "1.0.0",
      executable: m.executable,
      stickyNotes: m.stickyNotes ?? stickyCount,
      connections: m.connections ?? 0,
      aiAgentCount: meta.aiAgentCount ?? aiAgents,
      nodes: executableNodes.map((n) => ({
        name: n.name,
        type: String(n.type || "").split(".").pop(),
      })),
      storage,
      ui,
      screenshot: loadScreenshotDataUri(m.id),
    };
  });

const items = loadWorkflowDetails();
const totalExecutable = items.reduce((s, w) => s + w.executable, 0);
const totalSticky = items.reduce((s, w) => s + w.stickyNotes, 0);
const totalAi = items.reduce((s, w) => s + w.aiAgentCount, 0);

const workflowSectionsHtml = items
  .map((w) => {
    const stepChips = w.nodes
      .slice(0, 14)
      .map((n, i) => `<div class="node-pill"><span class="node-num">${i + 1}</span><span>${esc(n.name)}</span></div>`)
      .join("");
    const extraNodes = w.nodes.length > 14 ? `<div class="node-more">+${w.nodes.length - 14} node xử lý phụ trợ, nhánh lỗi &amp; audit</div>` : "";
    const reads = (w.storage.reads || []).map((t) => `<span class="chip chip-read">${esc(t)}</span>`).join("");
    const writes = (w.storage.writes || []).map((t) => `<span class="chip chip-write">${esc(t)}</span>`).join("");
    const epRows = (w.storage.endpoints || [])
      .map(
        (ep) =>
          `<tr><td><span class="method m-${esc(ep.method.toLowerCase())}">${esc(ep.method)}</span></td><td class="mono">${esc(ep.path)}</td><td>${esc(ep.purpose)}</td></tr>`,
      )
      .join("");
    const imgBlock = w.screenshot
      ? `<div class="wf-img-wrap"><img src="${w.screenshot}" alt="n8n ${esc(w.id)}" /><p class="img-cap">Ảnh chụp thực tế canvas n8n — workflow <code>${esc(w.id)}</code></p></div>`
      : "";
    const curlSample = `curl -X POST https://cham164.id.vn/api/automation/workflows/${w.id}/run \\\n  -H "Authorization: Bearer $MG_API_TOKEN" -H "Content-Type: application/json" -d '{}'`;

    return `
    <section class="wf-page page-break">
      <div class="wf-header">
        <div>
          <div class="wf-kicker">Workflow #${String(w.index).padStart(2, "0")} / ${items.length} · ${esc(w.category)}</div>
          <h2 class="wf-title">${esc(w.name)}</h2>
          <div class="wf-id mono">${esc(w.id)} · Webhook: ${esc(w.webhook)}</div>
        </div>
        <div class="wf-badges">
          <div class="kpi-mini"><b>${w.executable}</b><span>node</span></div>
          <div class="kpi-mini"><b>${w.stickyNotes}</b><span>sticky</span></div>
          <div class="kpi-mini"><b>${w.aiAgentCount}</b><span>AI Agent</span></div>
          <div class="kpi-mini"><b>v${esc(w.version)}</b><span>SLA ${esc(w.targetSla)}</span></div>
        </div>
      </div>

      <div class="box">
        <h3>Chức năng nghiệp vụ &amp; kích hoạt</h3>
        <p>${esc(w.description)}</p>
        <div class="meta-line">
          <span><strong>Trigger:</strong> ${esc(w.trigger)}</span>
          <span><strong>Lịch:</strong> ${esc(w.schedule)}</span>
          <span><strong>Trạng thái:</strong> Active / Published</span>
        </div>
      </div>

      <div class="box">
        <h3>Các bước xử lý chính (${w.executable} node thực thi · ${w.connections} kết nối)</h3>
        <div class="node-grid">${stepChips}</div>
        ${extraNodes}
      </div>

      <div class="two-col">
        <div class="box">
          <h3>Database PostgreSQL 17</h3>
          <p class="small-label">Bảng đọc (READ)</p>
          <div class="chip-row">${reads || '<span class="muted">Không đọc trực tiếp</span>'}</div>
          <p class="small-label" style="margin-top:8px">Bảng ghi (WRITE)</p>
          <div class="chip-row">${writes || '<span class="muted">Chỉ ghi audit</span>'}</div>
        </div>
        <div class="box">
          <h3>Tương tác demo trên giao diện</h3>
          <p><strong>Trang UI:</strong> <code class="mono">${esc(w.ui.page)}</code></p>
          <p style="margin-top:4px"><strong>Panel / Nút:</strong> ${esc(w.ui.panel)}</p>
          <p style="margin-top:4px"><strong>Kỳ vọng thấy:</strong> ${esc(w.ui.expect)}</p>
        </div>
      </div>

      <div class="box">
        <h3>Backend API endpoint mà workflow gọi</h3>
        <table>
          <thead><tr><th style="width:60px">Method</th><th style="width:42%">Endpoint</th><th>Mục đích</th></tr></thead>
          <tbody>${epRows || '<tr><td colspan="3" class="muted">Gọi qua webhook nội bộ &amp; callback complete.</td></tr>'}</tbody>
        </table>
      </div>

      ${imgBlock}

      <div class="curl-box">
        <div class="curl-title">Kịch bản chạy thử nhanh (CLI / API)</div>
        <pre>${esc(curlSample)}</pre>
      </div>
    </section>`;
  })
  .join("\n");

const mappingRows = items
  .map(
    (w) =>
      `<tr><td class="mono">${esc(w.id)}</td><td>${esc(w.name)}</td><td class="mono">${esc(w.ui.page)}</td><td class="mono">${esc(w.webhook)}</td><td style="text-align:center">${w.executable}</td></tr>`,
  )
  .join("");

const endpointRows = CORE_ENDPOINTS.map(
  ([m, p, a, d]) =>
    `<tr><td><span class="method m-${m.toLowerCase()}">${m}</span></td><td class="mono">${esc(p)}</td><td>${esc(a)}</td><td>${esc(d)}</td></tr>`,
).join("");

const tocRows = items
  .map(
    (w) =>
      `<div class="toc-item"><span>${String(w.index).padStart(2, "0")}. ${esc(w.name)} <code class="mono muted">${esc(w.id)}</code></span><span class="toc-dots"></span><span class="mono">Trang ${w.index + 3}</span></div>`,
  )
  .join("");

const html = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>MedicareGuard SOC — Giải thích 15 luồng n8n</title>
<style>
  @page { size: A4; margin: 11mm 10mm 12mm 10mm; }
  * { box-sizing: border-box; }
  body {
    font-family: "Lato", "Liberation Sans", "DejaVu Sans", sans-serif;
    color: #142033;
    font-size: 8.6pt;
    line-height: 1.32;
    margin: 0;
  }
  code, pre, .mono { font-family: "Liberation Mono", "DejaVu Sans Mono", monospace; }
  .page-break { page-break-before: always; break-before: page; }
  .cover {
    min-height: 262mm;
    border-radius: 10px;
    background: linear-gradient(155deg, #071326 0%, #0d2647 52%, #0c4a6e 100%);
    color: #eef5ff;
    padding: 30mm 18mm 20mm;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .cover-tag {
    display: inline-block;
    border: 1px solid rgba(56, 189, 248, 0.45);
    background: rgba(14, 165, 233, 0.14);
    color: #bae6fd;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 8.5pt;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    font-weight: 700;
  }
  .cover h1 {
    font-size: 26pt;
    line-height: 1.18;
    margin: 18px 0 12px;
    color: #fff;
  }
  .cover-sub { font-size: 12pt; color: #cbd5e1; max-width: 92%; }
  .cover-stats {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-top: 26px;
  }
  .cover-stat {
    border: 1px solid rgba(148, 163, 184, 0.25);
    background: rgba(15, 23, 42, 0.55);
    border-radius: 10px;
    padding: 12px;
  }
  .cover-stat b { display: block; font-size: 20pt; color: #38bdf8; }
  .cover-stat span { font-size: 8.5pt; color: #cbd5e1; text-transform: uppercase; letter-spacing: 0.08em; }
  .cover-meta {
    border-top: 1px solid rgba(148, 163, 184, 0.25);
    padding-top: 14px;
    font-size: 9pt;
    color: #cbd5e1;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 16px;
  }
  h1.sec-title {
    font-size: 16pt;
    color: #0f294a;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 5px;
    margin: 0 0 12px;
  }
  h2 { font-size: 12.5pt; color: #0f294a; margin: 12px 0 6px; }
  h3 { font-size: 9.2pt; color: #0369a1; text-transform: uppercase; letter-spacing: 0.08em; margin: 0 0 6px; }
  p { margin: 0; }
  .box {
    border: 1px solid #d5e0ec;
    background: #f8fbff;
    border-radius: 7px;
    padding: 6px 9px;
    margin-bottom: 6px;
  }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .toc-item {
    display: flex;
    align-items: baseline;
    gap: 6px;
    padding: 4px 0;
    font-size: 9.2pt;
    border-bottom: 1px dotted #cbd5e1;
  }
  .toc-dots { flex: 1; }
  .wf-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;
    border-bottom: 2px solid #0284c7;
    padding-bottom: 5px;
    margin-bottom: 7px;
  }
  .wf-kicker { font-size: 7.4pt; font-weight: 700; color: #0284c7; text-transform: uppercase; letter-spacing: 0.1em; }
  .wf-title { font-size: 13pt; margin: 1px 0; color: #0c1f38; }
  .wf-id { font-size: 7.6pt; color: #475569; }
  .wf-badges { display: flex; gap: 5px; flex-shrink: 0; }
  .kpi-mini {
    border: 1px solid #bae6fd;
    background: #f0f9ff;
    border-radius: 6px;
    padding: 4px 7px;
    text-align: center;
    min-width: 48px;
  }
  .kpi-mini b { display: block; font-size: 11pt; color: #0369a1; }
  .kpi-mini span { font-size: 7pt; color: #475569; text-transform: uppercase; }
  .meta-line { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 6px; font-size: 8.3pt; color: #334155; }
  .node-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2.5px 6px; }
  .node-pill {
    display: flex;
    align-items: center;
    gap: 5px;
    background: #fff;
    border: 1px solid #dce6f2;
    border-radius: 4px;
    padding: 2px 5px;
    font-size: 7.3pt;
    overflow: hidden;
  }
  .node-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 15px;
    height: 15px;
    border-radius: 50%;
    background: #0284c7;
    color: #fff;
    font-size: 6.8pt;
    font-weight: 700;
    flex-shrink: 0;
  }
  .node-more { font-size: 7.6pt; color: #64748b; margin-top: 5px; font-style: italic; }
  .chip-row { display: flex; flex-wrap: wrap; gap: 4px; }
  .chip { padding: 2px 6px; border-radius: 4px; font-size: 7.6pt; font-family: "Liberation Mono", monospace; }
  .chip-read { background: #e0f2fe; border: 1px solid #7dd3fc; color: #075985; }
  .chip-write { background: #dcfce7; border: 1px solid #86efac; color: #166534; }
  .small-label { font-size: 7.4pt; font-weight: 700; color: #475569; text-transform: uppercase; margin-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 7.0pt; }
  th, td { border: 1px solid #dce6f2; padding: 2.5px 4.5px; text-align: left; vertical-align: top; }
  th { background: #e8f1fb; color: #0f294a; font-weight: 700; font-size: 6.7pt; text-transform: uppercase; }
  .method { display: inline-block; padding: 1px 4px; border-radius: 3px; font-size: 6.8pt; font-weight: 700; font-family: "Liberation Mono", monospace; }
  .m-get { background: #e0f2fe; color: #0369a1; }
  .m-post { background: #dcfce7; color: #15803d; }
  .m-patch { background: #fef3c7; color: #b45309; }
  .m-delete { background: #ffe4e6; color: #be123c; }
  .curl-box {
    background: #0f172a;
    color: #a7f3d0;
    border-radius: 7px;
    padding: 8px 10px;
    margin-top: 6px;
  }
  .curl-title { font-size: 7.2pt; color: #93c5fd; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 3px; }
  .curl-box pre { margin: 0; font-size: 7.1pt; white-space: pre-wrap; word-break: break-all; }
  .wf-img-wrap { margin-top: 4px; text-align: center; }
  .wf-img-wrap img { max-width: 100%; max-height: 46mm; border: 1px solid #cbd5e1; border-radius: 5px; }
  .img-cap { font-size: 6.8pt; color: #64748b; margin-top: 1px; }
  .appendix table { font-size: 6.4pt; }
  .appendix th, .appendix td { padding: 1.8px 3.8px; }
  .appendix h2 { font-size: 10.5pt; margin: 7px 0 4px; }
  .appendix .curl-box { padding: 5px 8px; margin-top: 5px; }
  .appendix .curl-box pre { font-size: 6.4pt; }
  .muted { color: #64748b; }
  .qa { border-left: 3px solid #0284c7; padding: 6px 10px; background: #f8fbff; margin-bottom: 8px; border-radius: 0 6px 6px 0; }
  .qa b { color: #0f294a; }
  .arch-svg { width: 100%; height: auto; margin: 8px 0; }
</style>
</head>
<body>
  <section class="cover">
    <div>
      <span class="cover-tag">Hệ thống An ninh Y tế Quốc gia · Bảo vệ đồ án</span>
      <h1>MedicareGuard SOC<br/>Giải thích 15 luồng n8n &amp; Kịch bản Demo</h1>
      <p class="cover-sub">Tài liệu kỹ thuật chi tiết mô tả kiến trúc SOAR tự động hóa, phân rã từng workflow n8n có AI Agent, ánh xạ bảng PostgreSQL 17, API endpoint, giao diện SOC Console và hướng dẫn trình diễn hội đồng.</p>
      <div class="cover-stats">
        <div class="cover-stat"><b>${items.length}</b><span>Workflow active</span></div>
        <div class="cover-stat"><b>${totalExecutable}</b><span>Executable nodes</span></div>
        <div class="cover-stat"><b>${totalSticky}</b><span>Sticky notes</span></div>
        <div class="cover-stat"><b>${totalAi}</b><span>AI Agent nodes</span></div>
      </div>
    </div>
    <div class="cover-meta">
      <div><strong>Ngày xuất bản (giờ VN):</strong> ${esc(nowVN)} UTC+7</div>
      <div><strong>Phiên bản hệ thống:</strong> v1.0.0 (MG-SOC-2026.10)</div>
      <div><strong>Production URL:</strong> https://cham164.id.vn</div>
      <div><strong>n8n Editor URL:</strong> https://n8n.cham164.id.vn</div>
      <div><strong>Cơ sở dữ liệu:</strong> PostgreSQL 17 (mg-postgres / pgdata)</div>
      <div><strong>Hạ tầng:</strong> EC2 m7i-flex.large · Elastic IP 54.206.253.83</div>
    </div>
  </section>

  <section class="page-break">
    <h1 class="sec-title">Mục lục</h1>
    <div class="box">
      <div class="toc-item"><span><strong>Phần 1</strong> — Tổng quan hệ thống, kiến trúc &amp; nơi lưu trữ dữ liệu</span><span class="toc-dots"></span><span class="mono">Trang 3</span></div>
      <div class="toc-item"><span><strong>Phần 2</strong> — Chi tiết 15 luồng n8n tự động hóa có AI</span><span class="toc-dots"></span><span class="mono">Trang 4–18</span></div>
      ${tocRows}
      <div class="toc-item"><span><strong>Phần 3</strong> — Kịch bản demo 5–10 phút &amp; câu trả lời mẫu</span><span class="toc-dots"></span><span class="mono">Trang 19</span></div>
      <div class="toc-item"><span><strong>Phần 4</strong> — Phụ lục (Mapping UI, API Endpoints, Lệnh chứng minh DB, Rollback)</span><span class="toc-dots"></span><span class="mono">Trang 20</span></div>
    </div>
  </section>

  <section class="page-break">
    <h1 class="sec-title">Phần 1 — Tổng quan hệ thống &amp; Kiến trúc</h1>
    <div class="box">
      <h3>Kiến trúc triển khai (Docker Compose trên EC2 m7i-flex.large)</h3>
      <svg class="arch-svg" viewBox="0 0 740 165" xmlns="http://www.w3.org/2000/svg">
        <rect x="8" y="25" width="145" height="90" rx="8" fill="#0f294a"/>
        <text x="80" y="57" fill="#38bdf8" text-anchor="middle" font-size="11" font-weight="bold">Next.js 15 UI</text>
        <text x="80" y="74" fill="#e2e8f0" text-anchor="middle" font-size="9">SOC Console + Store</text>
        <text x="80" y="90" fill="#94a3b8" text-anchor="middle" font-size="8">cham164.id.vn (UTC+7)</text>

        <line x1="153" y1="70" x2="195" y2="70" stroke="#0284c7" stroke-width="2" marker-end="url(#a)"/>

        <rect x="195" y="25" width="150" height="90" rx="8" fill="#0c4a6e"/>
        <text x="270" y="57" fill="#7dd3fc" text-anchor="middle" font-size="11" font-weight="bold">Express API</text>
        <text x="270" y="74" fill="#e2e8f0" text-anchor="middle" font-size="9">609+ endpoints · JWT</text>
        <text x="270" y="90" fill="#94a3b8" text-anchor="middle" font-size="8">RAG AI · Swagger /api/docs</text>

        <line x1="345" y1="55" x2="395" y2="42" stroke="#0284c7" stroke-width="2"/>
        <line x1="345" y1="88" x2="395" y2="108" stroke="#0284c7" stroke-width="2"/>

        <rect x="395" y="10" width="155" height="62" rx="8" fill="#064e3b"/>
        <text x="472" y="36" fill="#6ee7b7" text-anchor="middle" font-size="11" font-weight="bold">PostgreSQL 17</text>
        <text x="472" y="52" fill="#d1fae5" text-anchor="middle" font-size="8.5">public + n8n + migrations</text>

        <rect x="395" y="84" width="155" height="66" rx="8" fill="#312e81"/>
        <text x="472" y="110" fill="#c4b5fd" text-anchor="middle" font-size="11" font-weight="bold">n8n 2.41.5 SOAR</text>
        <text x="472" y="126" fill="#e0e7ff" text-anchor="middle" font-size="8.5">15 workflow · ${totalExecutable} node</text>
        <text x="472" y="140" fill="#a5b4fc" text-anchor="middle" font-size="7.5">n8n.cham164.id.vn</text>

        <line x1="550" y1="115" x2="588" y2="115" stroke="#0284c7" stroke-width="2"/>
        <rect x="588" y="20" width="142" height="128" rx="8" fill="#1e293b"/>
        <text x="659" y="48" fill="#f8fafc" text-anchor="middle" font-size="10" font-weight="bold">Tích hợp ngoài</text>
        <text x="659" y="72" fill="#7dd3fc" text-anchor="middle" font-size="8.5">Groq / OpenAI / Gemini</text>
        <text x="659" y="92" fill="#fca5a5" text-anchor="middle" font-size="8.5">Telegram Bot Alerts</text>
        <text x="659" y="112" fill="#fde68a" text-anchor="middle" font-size="8.5">Mailpit SMTP (1025/8025)</text>
        <text x="659" y="132" fill="#86efac" text-anchor="middle" font-size="8.5">Safe Firewall Auto-Block</text>
      </svg>
    </div>

    <div class="two-col">
      <div class="box">
        <h3>6 nhóm tấn công được giám sát</h3>
        <ol style="margin:0;padding-left:16px;font-size:8.8pt">
          <li><strong>Ransomware &amp; Mã độc</strong> — cô lập EDR, chặn C2, mở P1.</li>
          <li><strong>Phishing &amp; Email độc hại</strong> — sandbox URL, cách ly thư, reset mật khẩu.</li>
          <li><strong>Lỗ hổng &amp; CVE / SLA</strong> — chấm điểm CVSS + rủi ro lâm sàng.</li>
          <li><strong>Danh tính &amp; Di chuyển bất khả thi</strong> — duyệt Admin one-time, thu hồi phiên.</li>
          <li><strong>Gian lận TMĐT (Medicare Store)</strong> — tự động hủy đơn rủi ro ≥50, chặn IP an toàn.</li>
          <li><strong>Tuân thủ &amp; Săn tìm mối đe dọa</strong> — HIPAA / NIST / ISO 27001 + MITRE ATT&amp;CK.</li>
        </ol>
      </div>
      <div class="box">
        <h3>Database lưu ở đâu?</h3>
        <p><strong>Engine:</strong> PostgreSQL 17 (<code>postgres:17-alpine</code>)</p>
        <p style="margin-top:3px"><strong>Container:</strong> <code>mg-postgres</code> · <strong>Volume:</strong> <code>pgdata</code></p>
        <p style="margin-top:3px"><strong>Host port:</strong> <code>127.0.0.1:5433</code> (chỉ bind localhost)</p>
        <p style="margin-top:3px"><strong>DB Name:</strong> <code>medicareguard</code></p>
        <p style="margin-top:3px"><strong>Schemas:</strong> <code>public</code> (bảng nghiệp vụ SOC &amp; Store), <code>n8n</code> (15 workflow &amp; execution), <code>schema_migrations</code>.</p>
      </div>
    </div>

    <div class="box">
      <h3>Kiến trúc chuẩn của mỗi luồng n8n</h3>
      <p style="font-size:8.7pt">Mỗi workflow đều tuân theo mẫu 10 bước chuẩn doanh nghiệp kèm 5 sticky notes phân màu và nhánh lỗi bắt buộc:</p>
      <p style="margin-top:5px;font-family:'Liberation Mono',monospace;font-size:7.9pt;color:#0369a1">
        Trigger (Webhook/Schedule) → Validate → Load DB Context → Enrich/Score → AI Agent (Groq + Fallback) → Decision Gate → Containment/Response → Notify (Telegram/Gmail) → Audit Log → Callback Complete
      </p>
    </div>

    <div class="box">
      <h3>Minh bạch ngay trên giao diện (ProofPanel &amp; WorkflowPanel)</h3>
      <p style="font-size:8.7pt">
        Trong MedicareGuard SOC, người đánh giá có thể mở <strong>Cài đặt → DB &amp; API Proof</strong> hoặc kéo xuống cuối trang <strong>Tự động hóa SOAR</strong> để xem số dòng thật của 14 bảng PostgreSQL, danh sách endpoint chính, copy lệnh <code>psql</code> trực tiếp và mở <strong>Swagger UI</strong> (<code>https://cham164.id.vn/api/docs</code>). Tất cả mốc thời gian đều thống nhất múi giờ Việt Nam (<strong>UTC+7 / Asia/Ho_Chi_Minh</strong>).
      </p>
    </div>
  </section>

  ${workflowSectionsHtml}

  <section class="page-break">
    <h1 class="sec-title">Phần 3 — Kịch bản Demo 5–10 phút &amp; Hỏi đáp Hội đồng</h1>
    <div class="box">
      <h3>Lộ trình trình diễn 5 bước (có sẵn nút Demo Tour trên thanh header)</h3>
      <table>
        <thead><tr><th style="width:12%">Bước</th><th style="width:22%">Trang / Công cụ</th><th style="width:36%">Thao tác trực tiếp</th><th>Kết quả kỳ vọng</th></tr></thead>
        <tbody>
          <tr><td><strong>1 (1 phút)</strong></td><td><code>/dashboard</code> → <code>/alerts</code></td><td>Chỉ đồng hồ giờ VN (UTC+7), bản đồ tấn công, KPI SLA và panel <em>Live Monitor</em>.</td><td>Cho thấy hệ thống đang hoạt động thực, dữ liệu thật từ PostgreSQL 17.</td></tr>
          <tr><td><strong>2 (2 phút)</strong></td><td><code>/automation</code> → <code>ransomware-containment</code></td><td>Bấm <strong>Run</strong> playbook Ransomware Containment, mở chi tiết workflow &amp; DB Read/Write.</td><td>Hiện <code>executionId</code>, trạng thái <em>dispatched/success</em>, link mở thẳng canvas n8n.</td></tr>
          <tr><td><strong>3 (1.5 phút)</strong></td><td><code>/alerts/[id]</code> &amp; <code>/incidents/[id]</code></td><td>Mở cảnh báo/sự cố vừa xử lý, xem panel <em>AI Summarizer</em> &amp; <em>Incident Triage Agent</em>.</td><td>Thấy liên kết chặt chẽ giữa cảnh báo, sự cố, ticket &amp; workflow n8n.</td></tr>
          <tr><td><strong>4 (1.5 phút)</strong></td><td><code>/ai</code></td><td>Hỏi: <em>"Tóm tắt cảnh báo ransomware và đơn gian lận mới nhất"</em>.</td><td>AI trả lời kèm trích dẫn PostgreSQL (citations) và panel <code>ai-chat-analyst</code>.</td></tr>
          <tr><td><strong>5 (2 phút)</strong></td><td><code>/store/admin</code> → <code>/firewall</code> → <code>/settings</code></td><td>Xem đơn gian lận tự động hủy <code>cancelled</code> (hoặc <code>on_hold</code> chờ xử lý), chạy <em>mg-block-ip</em>, mở <strong>DB &amp; API Proof</strong>.</td><td>Chứng minh rule chặn IP thật, số dòng DB thật &amp; mở Swagger <code>/api/docs</code>.</td></tr>
        </tbody>
      </table>
    </div>

    <h2>Câu trả lời mẫu khi hội đồng hỏi</h2>
    <div class="qa">
      <p><strong>Q1: Nếu API Groq / OpenAI bị hết quota hoặc mất mạng thì hệ thống có chết không?</strong></p>
      <p>Không. Cả Backend RAG lẫn 15 workflow n8n đều có cơ chế <em>graceful degradation + deterministic fallback</em>. Khi LLM không phản hồi, hệ thống tự chuyển sang tổng hợp trực tiếp từ dữ liệu PostgreSQL thật và vẫn hoàn tất audit + callback.</p>
    </div>
    <div class="qa">
      <p><strong>Q2: Dữ liệu nằm ở đâu, có phải mock trên frontend không?</strong></p>
      <p>100% lưu tại PostgreSQL 17 (container <code>mg-postgres</code>, volume <code>pgdata</code>, database <code>medicareguard</code>). Giao diện có panel <strong>DB &amp; API Proof</strong> hiển thị số dòng thật từng bảng, dung lượng, và nút copy lệnh <code>psql</code> kiểm chứng trực tiếp.</p>
    </div>
    <div class="qa">
      <p><strong>Q3: Vì sao không để n8n chạy SQL trực tiếp vào bảng nghiệp vụ?</strong></p>
      <p>Để đảm bảo an ninh (Zero-Trust &amp; Least Privilege). Các workflow chỉ gọi REST API backend qua JWT service token (<code>MG_API_TOKEN</code>), giúp mọi thao tác đều đi qua validation, rate-limit, RBAC và ghi <code>activity_logs</code> bất biến.</p>
    </div>
    <div class="qa">
      <p><strong>Q4: Việc tự động chặn IP có nguy cơ tự khóa IP nội bộ không?</strong></p>
      <p>Không. Service <code>ipBlocking</code> kiểm tra danh sách dải IP private/loopback/RFC1918 trước khi ghi rule <code>deny</code> vào <code>firewall_rules</code>, tự động bỏ qua IP nội bộ (có test tự động trong <code>smoke-test.js</code>).</p>
    </div>
  </section>

  <section class="page-break appendix">
    <h1 class="sec-title">Phần 4 — Phụ lục</h1>
    <h2>4.1 Bảng ánh xạ 15 Workflow ↔ UI Module ↔ Webhook</h2>
    <table>
      <thead><tr><th>Workflow ID</th><th>Tên tiếng Việt</th><th>UI hiển thị</th><th>Webhook</th><th style="width:45px">Nodes</th></tr></thead>
      <tbody>${mappingRows}</tbody>
    </table>

    <h2>4.2 Danh sách API Endpoint chính</h2>
    <table>
      <thead><tr><th style="width:55px">Method</th><th>Path</th><th style="width:58px">Auth</th><th>Mô tả</th></tr></thead>
      <tbody>${endpointRows}</tbody>
    </table>

    <h2>4.3 Lệnh chứng minh DB thật &amp; Rollback</h2>
    <div class="curl-box">
      <div class="curl-title">Kiểm chứng PostgreSQL 17 &amp; n8n trực tiếp</div>
      <pre>docker compose exec -T postgres psql -U medicare -d medicareguard -c "\\dt public.*" -c "SELECT name, active FROM n8n.workflow_entity ORDER BY name;"
curl -s https://cham164.id.vn/api/health/db | jq .
curl -s -H "Authorization: Bearer $MG_API_TOKEN" https://cham164.id.vn/api/system/storage | jq '.data.database, .data.n8n'</pre>
    </div>
    <div class="curl-box" style="margin-top:8px">
      <div class="curl-title">Rollback nhanh khi cần</div>
      <pre>git checkout develop
docker compose up -d --no-build</pre>
    </div>
  </section>
</body>
</html>`;

const outPdf = path.join(ROOT, "docs/MedicareGuard-SOC-15-Workflows.pdf");
const outHtml = path.join(ROOT, "docs/.workflow-pdf-preview.html");
fs.writeFileSync(outHtml, html, "utf8");

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.pdf({
    path: outPdf,
    format: "A4",
    printBackground: true,
    displayHeaderFooter: true,
    margin: { top: "11mm", bottom: "12mm", left: "10mm", right: "10mm" },
    headerTemplate: `<div style="font-size:7pt;color:#64748b;width:100%;padding:0 12mm;display:flex;justify-content:space-between;"><span>MedicareGuard SOC — Tài liệu 15 luồng n8n</span><span>UTC+7 · ${esc(nowVN)}</span></div>`,
    footerTemplate: `<div style="font-size:7pt;color:#64748b;width:100%;padding:0 12mm;display:flex;justify-content:space-between;"><span>Hệ thống An ninh Y tế Quốc gia · Tài liệu nội bộ</span><span>Trang <span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
} finally {
  await browser.close();
  fs.rmSync(outHtml, { force: true });
}

const stat = fs.statSync(outPdf);
console.log(`Generated ${outPdf} (${(stat.size / 1024).toFixed(1)} KB) with ${items.length} workflows / ${totalExecutable} executable nodes.`);
