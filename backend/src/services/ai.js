const { retrieveContext, getContext, normalizeIntent } = require("./llm/retriever");
const { buildPrompt, FALLBACK_NOTICE, estimateTokens } = require("./llm/prompt");
const provider = require("./llm/provider");
const { inspectMessage, guardReply, redactSensitive } = require("./llm/guardrails");
const { logEvaluation } = require("./llm/evaluator");

const VI_REGEX = /[àáâãèéêìíòóôõùúýăđĩũơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;

const isVietnamese = (text = "") => VI_REGEX.test(text);

const pct = (value, total) => (total ? Math.round((value / total) * 100) : 0);

const intentOf = (message = "") => {
  const m = String(message || "").toLowerCase();
  const domain = /(cảnh báo|alert|sự cố|incident|threat|mối đe dọa|tấn công|attacker|asset|tài sản|lỗ hổng|vulnerab|firewall|tường lửa|compliance|tuân thủ|log|nhật ký|store|đơn hàng|báo cáo|report|khắc phục)/;
  if (/^\s*(xin\s+chào|chào|hello|hi|hey)\b/i.test(m) && !domain.test(m)) return "greeting";
  if (/(khắc phục|remediat|mitigat|playbook)/.test(m)) return "remediation";
  if (/(báo cáo|\breport\b|\bexport\b|\bpdf\b|xuất báo cáo)/.test(m)) return "reports";
  if (/(cảnh báo|alert|detection|phát hiện)/.test(m)) return "alerts";
  if (/(sự cố|incident|sla|mttr)/.test(m)) return "incidents";
  if (/(lỗ hổng|vulnerab|cve|bản vá|patch)/.test(m)) return "vulnerabilities";
  if (/(compliance|tuân thủ|nist|iso|hipaa|pci|kiểm soát)/.test(m)) return "compliance";
  if (/(firewall|tường lửa|chặn|block|rule)/.test(m)) return "firewall";
  if (/(attacker|kẻ tấn công|source ip|top ip|ip nào|tấn công từ)/.test(m)) return "attackers";
  if (/(mối đe dọa|threat|c2|ransomware|malware|phishing)/.test(m)) return "threats";
  if (/(country|quốc gia|vùng|lãnh thổ|địa lý|geo)/.test(m)) return "countries";
  if (/(activity[_ ]?log|nhật ký|hoạt động|audit|kiểm toán|\blogs?\b)/.test(m)) return "activity_logs";
  if (/(store|cửa hàng|đơn hàng|order|gian lận|fraud|checkout)/.test(m)) return "store";
  if (/(asset|tài sản|thiết bị|hạ tầng|server|máy chủ)/.test(m)) return "assets";
  return "overview";
};

const bulletList = (items, formatter, empty) => (items && items.length ? items.map(formatter).join("\n") : empty);

const buildSuggestions = (intent, context, vi) => {
  const o = context.overview || {};
  if (intent === "alerts") {
    const top = context.alerts?.[0];
    return [
      top ? `Phân tích chi tiết cảnh báo ${top.title.slice(0, 70)}` : (vi ? "Ưu tiên xử lý cảnh báo critical" : "Prioritise the critical alerts"),
      vi ? `Vì sao có ${o.critical_alerts || 0} cảnh báo nghiêm trọng?` : `Why are ${o.critical_alerts || 0} alerts critical?`,
      vi ? "Tạo sự cố từ cảnh báo nghiêm trọng nhất" : "Escalate the most severe alert",
    ];
  }
  if (intent === "incidents") {
    const top = context.incidents?.[0];
    return [
      top ? `Tóm tắt sự cố ${top.incident_key || top.title.slice(0, 40)}` : (vi ? "Sự cố nào sắp quá SLA?" : "Which incidents are approaching SLA breach?"),
      vi ? `Tính MTTR cho ${o.open_incidents || 0} sự cố đang mở` : `Break down MttR for ${o.open_incidents || 0} open incidents`,
      vi ? "Đề xuất kế hoạch containment" : "Recommend a containment plan",
    ];
  }
  if (intent === "attackers" || intent === "threats") {
    const top = context.attackers?.[0] || context.threats?.[0];
    return [
      top ? (top.source_ip ? `Phân tích kẻ tấn công ${top.source_ip}` : `Phân tích mối đe dọa ${String(top.name || "").slice(0, 50)}`) : (vi ? "Top kẻ tấn công là ai?" : "Who are the top attackers?"),
      vi ? "Đề xuất chặn IP rủi ro cao" : "Recommend blocking high-risk IPs",
      vi ? "So sánh mối đe dọa theo quốc gia" : "Compare threats by country",
    ];
  }
  if (intent === "assets") {
    const top = context.assets?.[0];
    return [
      top ? `Đề xuất khắc phục cho ${top.name}` : (vi ? "Đề xuất khắc phục cho tài sản rủi ro nhất" : "Recommend remediation for the riskiest asset"),
      vi ? `Có bao nhiêu tài sản rủi ro ≥ 70?` : "How many assets are at risk ≥ 70?",
      vi ? "Chạy quét cho tài sản nghiêm trọng" : "Run a scan on critical assets",
    ];
  }
  if (intent === "vulnerabilities") {
    const top = context.vulnerabilities?.[0];
    return [
      top ? `Phân tích lỗ hổng ${top.cve_id || top.title.slice(0, 50)}` : (vi ? "Lỗ hổng nào ưu tiên vá trước?" : "Which vulnerability should be patched first?"),
      vi ? `Có ${o.open_vulnerabilities || 0} lỗ hổng đang mở — ưu tiên CVSS cao` : `Prioritise the ${o.open_vulnerabilities || 0} open vulnerabilities`,
      vi ? "Đề xuất SLA vá lỗ hổng" : "Recommend a patch SLA",
    ];
  }
  if (intent === "firewall" || intent === "firewall_rules") {
    return [
      vi ? "Quy tắc tường lửa nào bị bỏ quên?" : "Which firewall rules are stale?",
      vi ? "Đề xuất quy tắc chặn IP tấn công" : "Create a firewall deny rule for the top attacker",
      vi ? "Kiểm tra quy tắc từ chối có hit_count = 0" : "Review deny rules with zero hits",
    ];
  }
  if (intent === "compliance" || intent === "compliance_controls") {
    const weak = context.compliance?.[0];
    return [
      weak ? (vi ? `Phân tích tuân thủ ${weak.framework} (${weak.score}%)` : `Analyse ${weak.framework} compliance (${weak.score}%)`) : (vi ? "Tình hình tuân thủ hiện tại" : "Current compliance posture"),
      vi ? "Kiểm soát nào đang yếu nhất?" : "Which controls are weakest?",
      vi ? "Đề xuất kế hoạch khắc phục tuân thủ" : "Draft a compliance remediation plan",
    ];
  }
  if (intent === "activity_logs") {
    return [
      vi ? "Có hoạt động đáng ngờ nào gần đây?" : "Any suspicious recent activity?",
      vi ? "Tóm tắt nhật ký hoạt động 24 giờ" : "Summarise activity logs from the last 24h",
      vi ? "Ai đã thực hiện thay đổi gần nhất?" : "Who performed the latest changes?",
    ];
  }
  if (intent === "store" || intent === "store_orders" || intent === "store_security_events") {
    const order = context.storeOrders?.[0];
    return [
      order ? `Phân tích đơn hàng ${order.order_number}` : (vi ? "Đơn nào đang bị giữ?" : "Which orders are on hold?"),
      vi ? "IP nào gây gian lận nhiều nhất?" : "Which IP has the most fraud?",
      vi ? "Tóm tắt các sự kiện bảo mật cửa hàng" : "Summarise store security events",
    ];
  }
  if (intent === "reports") {
    return [
      vi ? "Tạo báo cáo tuần này" : "Generate this week's report",
      vi ? "Xuất danh sách top attacker" : "Export top attackers",
      vi ? "Tóm tắt báo cáo tuân thủ" : "Summarise the compliance report",
    ];
  }
  if (intent === "remediation") {
    return [
      vi ? "Ưu tiên khắc phục lỗ hổng nào trước?" : "Which remediation comes first?",
      vi ? "Tạo kế hoạch containment" : "Draft a containment plan",
      vi ? "Đề xuất hành động cho tài sản rủi ro cao" : "Recommend actions for high-risk assets",
    ];
  }
  const topAttack = context.attackers?.[0];
  return [
    vi ? "Tóm tắt tình hình an ninh hôm nay" : "Summarise today's security posture",
    topAttack?.source_ip ? (vi ? `Phân tích kẻ tấn công ${topAttack.source_ip}` : `Analyse attacker ${topAttack.source_ip}`) : (vi ? "Top 5 kẻ tấn công là ai?" : "Who are the top 5 attackers?"),
    vi ? "Có sự cố nào quá SLA không?" : "Are any incidents past SLA?",
  ];
};

const compose = (intent, context = {}, message = "") => {
  const vi = isVietnamese(message);
  const o = context.overview || {};
  const normalized = normalizeIntent(intent);
  const suggestions = buildSuggestions(intent, context, vi);
  let reply = "";

  switch (intent) {
    case "greeting":
      reply = vi
        ? `Xin chào, tôi là **MedicareGuard SOC Analyst**. Tôi kết nối trực tiếp PostgreSQL của SOC và có thể phân tích cảnh báo, mối đe dọa, tài sản, sự cố, lỗ hổng, tường lửa, tuân thủ, nhật ký hoạt động và cửa hàng.\n\nHiện có **${o.open_alerts ?? 0} cảnh báo đang mở** (${o.critical_alerts ?? 0} nghiêm trọng), **${o.open_incidents ?? 0} sự cố** chưa đóng và **${o.open_vulnerabilities ?? 0} lỗ hổng** đang mở.`
        : `Hello, I am the **MedicareGuard SOC Analyst**. I am connected to the live SOC PostgreSQL database and can investigate alerts, threats, assets, incidents, vulnerabilities, firewall rules, compliance, activity logs and store data.\n\nThere are currently **${o.open_alerts ?? 0} open alerts** (${o.critical_alerts ?? 0} critical), **${o.open_incidents ?? 0} open incidents** and **${o.open_vulnerabilities ?? 0} open vulnerabilities**.`;
      break;

    case "alerts": {
      const items = context.alerts || [];
      const lines = bulletList(
        items,
        (a, i) => `${i + 1}. **[${String(a.severity || "").toUpperCase()}]** ${a.title} — ${a.source_ip || "không rõ IP"} (${a.status}, rủi ro ${a.risk_score ?? "n/a"}) [alerts:${a.id}]`,
        vi ? "Không có cảnh báo nào." : "No alerts found.",
      ).replace(/^(\d+\. .*)\n/gm, "$1\n");
      const numbered = items.map((a, i) => `${i + 1}. **[${String(a.severity || "").toUpperCase()}]** ${a.title} — ${a.source_ip || (vi ? "không rõ IP" : "unknown IP")} (${a.status}, ${vi ? "rủi ro" : "risk"} ${a.risk_score ?? "n/a"}) [alerts:${a.id}]`).join("\n");
      reply = vi
        ? `**Phân tích cảnh báo** — Tổng ${o.total_alerts ?? 0} cảnh báo, ${o.open_alerts ?? 0} đang mở, **${o.critical_alerts ?? 0} nghiêm trọng** và ${o.alerts_24h ?? 0} cảnh báo trong 24 giờ qua.\n\n${numbered || lines}`
        : `**Alert analysis** — ${o.total_alerts ?? 0} alerts total, ${o.open_alerts ?? 0} open, **${o.critical_alerts ?? 0} critical**, ${o.alerts_24h ?? 0} in the last 24 hours.\n\n${numbered || lines}`;
      break;
    }

    case "incidents": {
      const lines = bulletList(
        context.incidents || [],
        (i, index) => `${index + 1}. **${i.incident_key || "INC"}** — ${i.title} · ${i.severity}/${i.priority} · ${i.status}${i.sla_due_at ? ` · SLA ${new Date(i.sla_due_at).toLocaleString("vi-VN")}` : ""} [incidents:${i.id}]`,
        vi ? "Không có sự cố nào đang mở." : "No open incidents.",
      );
      reply = vi
        ? `**Sự cố đang mở: ${o.open_incidents ?? 0}**\n\n${lines}\n\nKhuyến nghị: áp dụng containment trong 4 giờ đầu với P1 và xác minh nguyên nhân gốc trước khi đóng sự cố.`
        : `**Open incidents: ${o.open_incidents ?? 0}**\n\n${lines}\n\nRecommendation: contain P1 incidents within the first 4 hours and verify root cause before closure.`;
      break;
    }

    case "attackers":
    case "threats": {
      const attackers = context.attackers || [];
      const threats = context.threats || [];
      const attackerLines = attackers.map((a, i) => `${i + 1}. \`${a.source_ip}\` — ${a.country || "Unknown"} · ${a.events} ${vi ? "sự kiện" : "events"} · ${vi ? "rủi ro" : "risk"} ${a.avg_risk}`).join("\n");
      const threatLines = threats.map((t, i) => `${i + 1}. **${t.name || t.category || "Threat"}** — ${t.source_ip || "n/a"} · ${t.severity} · ${vi ? "rủi ro" : "risk"} ${t.risk_score}/100 · ${t.mitre_technique || ""} [threats:${t.id}]`).join("\n");
      reply = vi
        ? `**Phân tích mối đe dọa & kẻ tấn công** — ${o.active_threats ?? 0} mối đe dọa đang hoạt động.\n\n${attackerLines ? `**Top kẻ tấn công:**\n${attackerLines}\n\n` : ""}**Mối đe dọa nổi bật:**\n${threatLines || "Chưa có dữ liệu mối đe dọa."}\n\nNên chặn các IP rủi ro ≥ 80 tại tường lửa và theo dõi chặt các IP còn lại.`
        : `**Threat & attacker analysis** — ${o.active_threats ?? 0} active threats.\n\n${attackerLines ? `**Top attackers:**\n${attackerLines}\n\n` : ""}**Notable threats:**\n${threatLines || "No threat data yet."}\n\nBlock IPs with risk ≥ 80 at the firewall and closely monitor the rest.`;
      break;
    }

    case "countries": {
      const items = context.countries || [];
      const lines = items.map((c) => `• ${c.country} (${c.country_code}) — ${c.attacks} ${vi ? "sự kiện" : "events"}, ${vi ? "rủi ro TB" : "avg risk"} ${c.avg_risk}${c.high_severity ? `, ${c.high_severity} ${vi ? "nghiêm trọng" : "high severity"}` : ""}`).join("\n");
      reply = vi
        ? `**Phân bố tấn công theo quốc gia**\n\n${lines || "Chưa có dữ liệu địa lý."}\n\nƯu tiên chặn theo geo ở các quốc gia có mật độ nghiêm trọng cao nếu không thuộc phạm vi kinh doanh.`
        : `**Attack distribution by country**\n\n${lines || "No geographic data yet."}\n\nPrioritise geo-blocking for countries with high critical density that are outside your business footprint.`;
      break;
    }

    case "assets": {
      const items = context.assets || [];
      const lines = items.map((a) => `• **${a.name}** (${a.type}) — ${a.criticality}, ${vi ? "rủi ro" : "risk"} ${a.risk_score}, IP ${a.ip_address || "n/a"} [assets:${a.id}]`).join("\n");
      reply = vi
        ? `**Tài sản rủi ro cao** — ${o.total_assets ?? 0} tài sản, ${o.high_risk_assets ?? 0} có rủi ro ≥ 70, rủi ro trung bình ${o.avg_asset_risk ?? 0}/100.\n\n${lines || "Chưa có dữ liệu tài sản."}`
        : `**High-risk assets** — ${o.total_assets ?? 0} assets, ${o.high_risk_assets ?? 0} at risk ≥ 70, average risk ${o.avg_asset_risk ?? 0}/100.\n\n${lines || "No asset data yet."}`;
      break;
    }

    case "vulnerabilities": {
      const items = context.vulnerabilities || [];
      const lines = items.map((v) => `• **${v.cve_id || "CVE"}** — ${v.title} · CVSS ${v.cvss_score} · ${v.severity}/${v.status}${v.asset_name ? ` · ${v.asset_name}` : ""} [vulnerabilities:${v.id}]`).join("\n");
      reply = vi
        ? `**Lỗ hổng đang mở: ${o.open_vulnerabilities ?? 0}**\n\n${lines || "Chưa có dữ liệu lỗ hổng."}\n\nKhuyến nghị: vá các CVE CVSS ≥ 9.0 trong 72 giờ và kiểm tra bản vá trên tài sản liên quan.`
        : `**Open vulnerabilities: ${o.open_vulnerabilities ?? 0}**\n\n${lines || "No vulnerability data yet."}\n\nRecommendation: patch CVEs with CVSS ≥ 9.0 within 72 hours and verify patches on affected assets.`;
      break;
    }

    case "compliance":
    case "compliance_controls": {
      const aggregate = (context.compliance || []).map((c) => `• ${c.framework}: ${c.score}%`).join("\n");
      const controls = (context.complianceControls || []).slice(0, 6).map((c) => `• ${c.framework} ${c.control_id} — ${c.title}: ${c.score}% (${c.status}) [compliance_controls:${c.id}]`).join("\n");
      reply = vi
        ? `**Tư thế tuân thủ** — điểm trung bình **${o.compliance_score ?? 0}%**.\n\n${aggregate || "Chưa có dữ liệu tuân thủ."}${controls ? `\n\n**Kiểm soát yếu nhất:**\n${controls}` : ""}\n\nCác kiểm soát còn thiếu nên được gán người phụ trách và hạn hoàn thành 30 ngày.`
        : `**Compliance posture** — average score **${o.compliance_score ?? 0}%**.\n\n${aggregate || "No compliance data yet."}${controls ? `\n\n**Weakest controls:**\n${controls}` : ""}\n\nAssign owners to failing controls with a 30-day remediation deadline.`;
      break;
    }

    case "firewall":
    case "firewall_rules": {
      const aggregate = (context.firewall || []).map((f) => `• ${vi ? "hành động" : "action"}=${f.action}: ${f.total} ${vi ? "quy tắc" : "rules"}, ${f.hits} ${vi ? "lượt khớp" : "hits"}`).join("\n");
      const rules = (context.firewallRules || context.sections?.firewall_rules?.items || []).slice(0, 6).map((f) => `• **${f.name}** — ${f.action} ${f.protocol}/${f.destination_port || "any"} · ${vi ? "ưu tiên" : "priority"} ${f.priority} · ${vi ? "khớp" : "hits"} ${f.hit_count} [firewall_rules:${f.id}]`).join("\n");
      reply = vi
        ? `**Tường lửa** — ${o.enabled_rules ?? 0} quy tắc đang bật.\n\n${aggregate || "Chưa có dữ liệu tường lửa."}${rules ? `\n\n**Quy tắc nổi bật:**\n${rules}` : ""}\n\nNên rà soát quy tắc từ chối có hit_count = 0 để tránh quy tắc cũ không còn giá trị.`
        : `**Firewall** — ${o.enabled_rules ?? 0} rules enabled.\n\n${aggregate || "No firewall data yet."}${rules ? `\n\n**Notable rules:**\n${rules}` : ""}\n\nReview deny rules with zero hits to retire stale policy.`;
      break;
    }

    case "activity_logs": {
      const items = context.activityLogs || [];
      const lines = items.map((l) => `• ${new Date(l.created_at).toLocaleString("vi-VN")} · **${l.event_type}/${l.action || "event"}** — ${l.actor_email || "system"} · ${String(l.message || "").slice(0, 120)} [activity_logs:${l.id}]`).join("\n");
      reply = vi
        ? `**Nhật ký hoạt động gần đây** — ${o.activity_24h ?? items.length} sự kiện trong 24 giờ qua.\n\n${lines || "Chưa có nhật ký hoạt động."}`
        : `**Recent activity logs** — ${o.activity_24h ?? items.length} events in the last 24 hours.\n\n${lines || "No activity logs yet."}`;
      break;
    }

    case "store":
    case "store_orders":
    case "store_security_events": {
      const orders = context.storeOrders || [];
      const events = context.storeFraudEvents || [];
      const orderLines = orders.slice(0, 8).map((od, i) => `${i + 1}. ${od.order_number} — ${od.shipping_name} · ${Number(od.total || 0).toLocaleString("vi-VN")} ₫ · ${vi ? "rủi ro" : "risk"} ${od.risk_score}/100 · ${od.status}${od.fraud_flags?.length ? ` · ${od.fraud_flags.join(", ")}` : ""} [store_orders:${od.id}]`).join("\n");
      const eventLines = events.slice(0, 8).map((e) => `• ${e.event_type} — ${e.ip_address} (${e.country || "unknown"}) · ${vi ? "rủi ro" : "risk"} ${e.risk_score}/100 [store_security_events:${e.id}]`).join("\n");
      reply = vi
        ? `**Đơn hàng & gian lận Store** — ${orders.length} đơn rủi ro cao nhất, ${events.length} sự kiện gian lận gần đây.\n\n${orderLines || "Chưa có đơn hàng rủi ro."}\n\n**Sự kiện gần đây:**\n${eventLines || "Chưa có security event."}`
        : `**Store orders & fraud** — top ${orders.length} risky orders and ${events.length} recent fraud events.\n\n${orderLines || "No risky orders."}\n\n**Recent events:**\n${eventLines || "No security events yet."}`;
      break;
    }

    case "reports":
      reply = vi
        ? `Tôi có thể tạo **báo cáo điều hành, bối cảnh mối đe dọa, đánh giá sự cố, tuân thủ và lỗ hổng** ở định dạng PDF/CSV/JSON.\n\nSố liệu hiện tại: ${o.total_alerts ?? 0} cảnh báo, ${o.active_threats ?? 0} mối đe dọa hoạt động, ${o.open_incidents ?? 0} sự cố mở, tuân thủ ${o.compliance_score ?? 0}%.\n\nBạn có thể bấm **Xuất PDF** ở trang Báo cáo hoặc gọi \`GET /api/reports/export/pdf\`.`
        : `I can generate **executive, threat landscape, incident review, compliance and vulnerability** reports as PDF/CSV/JSON.\n\nCurrent snapshot: ${o.total_alerts ?? 0} alerts, ${o.active_threats ?? 0} active threats, ${o.open_incidents ?? 0} open incidents, ${o.compliance_score ?? 0}% compliance.\n\nUse **Export PDF** on the Reports page or call \`GET /api/reports/export/pdf\`.`;
      break;

    case "remediation":
      reply = vi
        ? `**Khuyến nghị khắc phục ưu tiên**\n\n1. Cô lập tài sản có rủi ro ≥ 80 (${o.high_risk_assets ?? 0} tài sản) và thu thập ảnh pháp chứng.\n2. Chặn IP tấn công có rủi ro cao tại tường lửa, bật quy tắc từ chối ưu tiên 10.\n3. Vá ${o.open_vulnerabilities ?? 0} lỗ hổng đang mở, ưu tiên CVSS ≥ 9.0 trong 72 giờ.\n4. Xoay vòng thông tin xác thực và bật MFA cho tài khoản bị ảnh hưởng.\n5. Ghi nhận dòng thời gian, nguyên nhân gốc và cập nhật cẩm nang SOAR tương ứng.`
        : `**Prioritised remediation plan**\n\n1. Isolate assets with risk ≥ 80 (${o.high_risk_assets ?? 0} assets) and capture forensic images.\n2. Block high-risk attacker IPs at the firewall with priority 10 deny rules.\n3. Patch ${o.open_vulnerabilities ?? 0} open vulnerabilities, prioritising CVSS ≥ 9.0 within 72 hours.\n4. Rotate credentials and enforce MFA for affected accounts.\n5. Record timeline and root cause, then update the matching SOAR playbook.`;
      break;

    default: {
      const topCountry = context.countries?.[0];
      const topAttacker = context.attackers?.[0];
      reply = vi
        ? `**Tổng quan SOC** — ${o.total_alerts ?? 0} cảnh báo (${o.open_alerts ?? 0} mở, ${o.critical_alerts ?? 0} nghiêm trọng), ${o.active_threats ?? 0} mối đe dọa hoạt động, ${o.open_incidents ?? 0} sự cố mở, ${o.total_assets ?? 0} tài sản, rủi ro TB ${o.avg_asset_risk ?? 0}/100, tuân thủ ${o.compliance_score ?? 0}%, ${o.open_vulnerabilities ?? 0} lỗ hổng mở.\n\nĐiểm nóng: ${topCountry ? `${topCountry.country} (${topCountry.attacks} sự kiện)` : "chưa xác định"}. Kẻ tấn công nổi bật: ${topAttacker?.source_ip || "n/a"}.\n\nBạn muốn tôi đào sâu vào cảnh báo, kẻ tấn công, sự cố, lỗ hổng hay tài sản?`
        : `**SOC overview** — ${o.total_alerts ?? 0} alerts (${o.open_alerts ?? 0} open, ${o.critical_alerts ?? 0} critical), ${o.active_threats ?? 0} active threats, ${o.open_incidents ?? 0} open incidents, ${o.total_assets ?? 0} assets, average risk ${o.avg_asset_risk ?? 0}/100, compliance ${o.compliance_score ?? 0}%, ${o.open_vulnerabilities ?? 0} open vulnerabilities.\n\nHotspot: ${topCountry ? `${topCountry.country} (${topCountry.attacks} events)` : "n/a"}. Top attacker: ${topAttacker?.source_ip || "n/a"}.\n\nWould you like to drill into alerts, attackers, incidents, vulnerabilities or assets?`;
    }
  }

  const insights = [
    { label: "Cảnh báo mở", value: o.open_alerts ?? 0, tone: "warning" },
    { label: "Nghiêm trọng", value: o.critical_alerts ?? 0, tone: "critical" },
    { label: "Sự cố mở", value: o.open_incidents ?? 0, tone: "warning" },
    { label: "Tuân thủ", value: `${o.compliance_score ?? 0}%`, tone: "success" },
  ];

  const references = [];
  for (const item of (context.citations || []).slice(0, 4)) {
    references.push({ type: item.table, id: item.id, label: item.snippet, table: item.table, snippet: item.snippet });
  }
  if (!references.length) {
    (context.alerts || []).slice(0, 3).forEach((alert) => references.push({ type: "alert", id: alert.id, label: alert.title, table: "alerts", snippet: alert.title }));
    (context.incidents || []).slice(0, 2).forEach((incident) => references.push({ type: "incident", id: incident.id, label: incident.incident_key, table: "incidents", snippet: incident.incident_key }));
  }

  return { reply, suggestions, insights, references, intent: normalized === "overview" ? "overview" : intent, language: vi ? "vi" : "en" };
};

const ensureCitations = (reply, citations) => {
  if (!citations.length) return reply;
  const hasAny = citations.some((item) => reply.includes(`[${item.table}:${item.id}]`));
  if (hasAny) return reply;
  const refs = citations.slice(0, 5).map((item) => `[${item.table}:${item.id}]`).join(" ");
  return `${reply}\n\n**Nguồn dữ liệu:** ${refs}`;
};

const getDynamicSuggestions = async () => {
  const context = await getContext();
  const o = context.overview || {};
  const out = [];
  if (o.open_alerts) out.push(`Vì sao có ${o.open_alerts} cảnh báo đang mở và nên ưu tiên cảnh báo nào?`);
  if (o.critical_alerts) out.push(`Phân tích ${o.critical_alerts} cảnh báo nghiêm trọng hiện tại`);
  if (context.incidents?.[0]) out.push(`Tóm tắt sự cố ${context.incidents[0].incident_key || context.incidents[0].title.slice(0, 40)}`);
  if (context.attackers?.[0]?.source_ip) out.push(`Phân tích kẻ tấn công ${context.attackers[0].source_ip}`);
  if (context.assets?.[0]) out.push(`Đề xuất khắc phục cho tài sản ${context.assets[0].name}`);
  if (context.vulnerabilities?.[0]) out.push(`Lỗ hổng ${context.vulnerabilities[0].cve_id || context.vulnerabilities[0].title.slice(0, 40)} nên vá thế nào?`);
  if (context.compliance?.[0]) out.push(`Tình hình tuân thủ ${context.compliance[0].framework} (${context.compliance[0].score}%)`);
  if (o.open_vulnerabilities) out.push(`Có ${o.open_vulnerabilities} lỗ hổng đang mở — ưu tiên xử lý ra sao?`);
  if (context.storeOrders?.[0]) out.push(`Phân tích đơn hàng rủi ro ${context.storeOrders[0].order_number}`);
  if (context.firewallRules?.[0]) out.push(`Rà soát quy tắc tường lửa ${context.firewallRules[0].name}`);
  return out.slice(0, 8);
};

const chat = async (message, conversationId = null, options = {}) => {
  const startedAt = Date.now();
  const guard = inspectMessage(message);
  if (!guard.ok) {
    const error = new Error(guard.error);
    error.status = 400;
    error.code = guard.code;
    throw error;
  }
  const safeMessage = guard.sanitized;
  const intent = intentOf(safeMessage);
  const context = await retrieveContext(intent, safeMessage);
  const composed = compose(intent, context, safeMessage);
  const { system, user } = buildPrompt({
    message: safeMessage,
    intent: composed.intent,
    context,
    history: options.history || [],
    extraContext: options.extraContext || null,
  });

  let providerResult = null;
  try {
    providerResult = await provider.generate(
      { system, user, intent: composed.intent, onToken: options.onToken },
      options.providerOptions || {},
    );
  } catch (error) {
    providerResult = {
      ok: false,
      provider: "database-fallback",
      model: "medicareguard-analyst",
      errors: [{ provider: "unknown", code: "provider_error", message: error.message }],
      reason: error.message,
    };
  }

  let reply = "";
  let providerName = "database-fallback";
  let model = "medicareguard-analyst";
  let usage = { prompt_tokens: estimateTokens(system + user), completion_tokens: 0 };
  let fallback = true;
  let fallbackSource = "database fallback";
  let fallbackReason = providerResult?.reason || "LLM provider không khả dụng";

  if (providerResult?.ok && providerResult.reply) {
    const guarded = guardReply(providerResult.reply);
    if (guarded.ok) {
      reply = guarded.reply;
      providerName = providerResult.provider;
      model = providerResult.model;
      usage = providerResult.usage || usage;
      fallback = false;
      fallbackSource = null;
      fallbackReason = null;
    }
  }

  const citations = context.citations || [];
  if (fallback) {
    const baseReply = guardReply(composed.reply);
    reply = ensureCitations(baseReply.ok ? baseReply.reply : composed.reply, citations);
    reply = `${reply}\n\n_${FALLBACK_NOTICE}_`;
    usage = {
      prompt_tokens: providerResult?.usage?.prompt_tokens || estimateTokens(system + user),
      completion_tokens: estimateTokens(reply),
    };
  } else {
    reply = ensureCitations(reply, citations);
  }

  const latencyMs = Date.now() - startedAt;
  const audit = await logEvaluation({
    conversationId,
    userId: options.userId || null,
    prompt: safeMessage,
    intent: composed.intent,
    provider: providerName,
    model,
    latencyMs,
    usage,
    fallback,
    error: fallback ? fallbackReason : null,
    metadata: {
      citations: citations.length,
      providerErrors: (providerResult?.errors || []).slice(0, 3),
      streamed: Boolean(providerResult?.streamed),
      language: composed.language,
    },
  });

  return {
    reply,
    intent: composed.intent,
    language: composed.language,
    provider: providerName,
    model,
    latencyMs,
    citations,
    usage,
    insights: composed.insights,
    suggestions: composed.suggestions,
    references: composed.references,
    fallback,
    fallbackSource,
    fallbackReason: fallback && fallbackReason ? redactSensitive(fallbackReason).slice(0, 240) : null,
    auditLogId: audit?.id || null,
  };
};

const analyzeAlert = async (alert) => {
  const severityScore = { critical: 95, high: 80, medium: 55, low: 25 }[alert.severity] || 50;
  const confidence = Math.min(99, Math.round((alert.confidence || 70) * 0.6 + severityScore * 0.4));
  const actions = [];
  if (["critical", "high"].includes(alert.severity)) {
    actions.push("Cô lập tài sản bị ảnh hưởng khỏi mạng sản xuất");
    actions.push("Thu thập bằng chứng pháp chứng dễ mất (bộ nhớ, kết nối mạng, cây tiến trình)");
    actions.push("Chặn IP nguồn tại tường lửa biên bằng quy tắc từ chối ưu tiên 10");
  } else {
    actions.push("Làm giàu chỉ báo với các nguồn tình báo mối đe dọa");
    actions.push("Rà soát 24 giờ dữ liệu xác thực và mạng liên quan");
  }
  if (alert.ioc_type === "ip" || alert.source_ip) actions.push("Kiểm tra các tài sản khác đã liên hệ với cùng IP nguồn");
  actions.push("Đính kèm phát hiện vào dòng thời gian sự cố và thông báo chủ sở hữu tài sản");

  return {
    summary: `${alert.title} là sự kiện ${alert.category || "an ninh"} mức ${alert.severity}${alert.source_ip ? ` xuất phát từ ${alert.source_ip}` : ""}.`,
    severity: alert.severity,
    risk_score: Math.max(alert.risk_score || 50, severityScore),
    confidence,
    mitre: { tactic: alert.mitre_tactic || "TA0001 Initial Access", technique: alert.mitre_technique || "T1190 Exploit Public-Facing Application" },
    likely_impact: alert.severity === "critical" ? "Nguy cơ lộ dữ liệu bệnh nhân và gián đoạn dịch vụ" : "Tác động vận hành hạn chế nếu được cô lập sớm",
    recommended_actions: actions,
    containment_eta_minutes: alert.severity === "critical" ? 15 : alert.severity === "high" ? 60 : 240,
  };
};

module.exports = {
  chat,
  compose,
  intentOf,
  getContext,
  getDynamicSuggestions,
  analyzeAlert,
  retrieveContext,
  pct,
};
