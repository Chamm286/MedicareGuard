/**
 * Automation registry for the production n8n workflows shipped with
 * MedicareGuard. The JSON definitions live in /n8n/workflows and are imported
 * into n8n on first boot. This registry exposes their operational metadata to
 * the SOC console without requiring the n8n API on the request path.
 */
const workflows = [
  {
    "id": "ransomware-containment",
    "name": "Cô lập & Phục hồi Ransomware",
    "description": "Phát hiện hành vi ransomware nghiêm trọng, làm giàu telemetry, dùng Groq AI tóm tắt rủi ro, cô lập máy trạm qua EDR, chặn hạ tầng C2, lưu bằng chứng pháp y và mở sự cố P1 kèm cảnh báo Telegram/Gmail.",
    "category": "Ứng phó sự cố",
    "trigger": "Webhook · cảnh báo ransomware nghiêm trọng",
    "webhook": "/webhook/mg-ransomware",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "2.5.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "4 phút",
    "nodeCount": 26,
    "tags": [
      "ransomware",
      "EDR",
      "cô lập",
      "P1",
      "Groq AI"
    ],
    "integrations": [
      "CrowdStrike Falcon",
      "Palo Alto Cortex",
      "Groq AI",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Phát hiện",
        "detail": "Kiểm tra cảnh báo, làm giàu thông tin máy trạm và uy tín hash"
      },
      {
        "name": "Cô lập",
        "detail": "Cô lập máy trạm và chặn chỉ dấu C2"
      },
      {
        "name": "Bảo toàn",
        "detail": "Chụp ảnh pháp y và bộ nhớ"
      },
      {
        "name": "Leo thang",
        "detail": "Mở sự cố P1 và gọi trưởng nhóm IR"
      },
      {
        "name": "Phục hồi",
        "detail": "Kích hoạt khôi phục và xác minh tình trạng"
      },
      {
        "name": "Báo cáo",
        "detail": "Công bố dòng thời gian và bằng chứng tuân thủ"
      }
    ],
    "group": "Ransomware",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/ransomware-containment"
  },
  {
    "id": "phishing-triage",
    "name": "Phân tích & Xử lý Phishing",
    "description": "Tiếp nhận email phishing do người dùng báo cáo, detonate URL/tệp trong sandbox, trích xuất IOC, cách ly thư khớp và buộc đặt lại mật khẩu cho tài khoản bị ảnh hưởng.",
    "category": "An ninh Email",
    "trigger": "Webhook · người dùng báo cáo phishing",
    "webhook": "/webhook/mg-phishing",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "3.2.0",
    "owner": "Kỹ thuật phát hiện",
    "targetSla": "2 phút",
    "nodeCount": 26,
    "tags": [
      "phishing",
      "sandbox",
      "identity",
      "cách ly",
      "Groq AI"
    ],
    "integrations": [
      "Microsoft 365",
      "VirusTotal",
      "Okta",
      "Groq AI",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Phân tích email và tệp đính kèm được báo cáo"
      },
      {
        "name": "Phân tích",
        "detail": "Detonate URL và tệp trong sandbox"
      },
      {
        "name": "Trích xuất",
        "detail": "Chuẩn hóa IOC và cập nhật threat intel"
      },
      {
        "name": "Cách ly",
        "detail": "Dọn thư khớp trên các tenant"
      },
      {
        "name": "Đặt lại",
        "detail": "Buộc đổi mật khẩu và thu hồi phiên"
      },
      {
        "name": "Thông báo",
        "detail": "Phản hồi người báo cáo"
      }
    ],
    "group": "Phishing",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/phishing-triage"
  },
  {
    "id": "vulnerability-sla",
    "name": "Leo thang SLA Lỗ hổng",
    "description": "Chấm điểm CVE mới theo tài sản, quy đổi rủi ro lâm sàng, tạo nhiệm vụ vá lỗi và leo thang SLA tới chủ sở hữu và kênh lãnh đạo an ninh.",
    "category": "Quản lý lỗ hổng",
    "trigger": "Lịch · mỗi 6 giờ",
    "webhook": "/webhook/mg-vulnerability",
    "schedule": "0 */6 * * *",
    "status": "active",
    "enabled": true,
    "version": "1.9.0",
    "owner": "Quản lý phơi nhiễm",
    "targetSla": "24 giờ",
    "nodeCount": 28,
    "tags": [
      "CVE",
      "SLA",
      "khắc phục",
      "rủi ro lâm sàng",
      "Groq AI"
    ],
    "integrations": [
      "Elastic SIEM",
      "Jira Service Management",
      "Groq AI",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Thu thập",
        "detail": "Lấy CVE mới và kết quả quét"
      },
      {
        "name": "Đối chiếu",
        "detail": "Gắn lỗ hổng với tài sản lâm sàng có chủ"
      },
      {
        "name": "Chấm điểm",
        "detail": "Kết hợp CVSS và mức quan trọng nghiệp vụ"
      },
      {
        "name": "Giao việc",
        "detail": "Tạo nhiệm vụ vá lỗi kèm chủ sở hữu"
      },
      {
        "name": "Leo thang",
        "detail": "Báo chủ sở hữu khi SLA có nguy cơ"
      },
      {
        "name": "Theo dõi",
        "detail": "Cập nhật dashboard và báo cáo lãnh đạo"
      }
    ],
    "group": "Vulnerability",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/vulnerability-sla"
  },
  {
    "id": "compliance-evidence",
    "name": "Bằng chứng Tuân thủ Liên tục",
    "description": "Thu thập bằng chứng kiểm soát từ danh tính, thiết bị, firewall và audit, dùng Groq AI đánh giá HIPAA/NIST/ISO 27001 và lưu gói bằng chứng bất biến cho kiểm toán.",
    "category": "Quản trị & Tuân thủ",
    "trigger": "Lịch · hằng đêm 02:00",
    "webhook": "/webhook/mg-compliance",
    "schedule": "0 2 * * *",
    "status": "active",
    "enabled": true,
    "version": "2.1.0",
    "owner": "GRC",
    "targetSla": "Hằng đêm",
    "nodeCount": 28,
    "tags": [
      "HIPAA",
      "NIST",
      "ISO 27001",
      "bằng chứng",
      "Groq AI"
    ],
    "integrations": [
      "Okta",
      "Elastic SIEM",
      "AWS GuardDuty",
      "PostgreSQL",
      "Groq AI",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Thu thập",
        "detail": "Lấy bằng chứng kiểm soát từ hệ thống nguồn"
      },
      {
        "name": "Kiểm tra",
        "detail": "Chuẩn hóa và xác minh độ mới của bằng chứng"
      },
      {
        "name": "Đánh giá",
        "detail": "Chấm điểm kiểm soát theo tiêu chí khung"
      },
      {
        "name": "Lưu trữ",
        "detail": "Ghi gói bằng chứng bất biến và hash"
      },
      {
        "name": "Báo cáo",
        "detail": "Tạo báo cáo hiện trạng tuân thủ"
      }
    ],
    "group": "Compliance",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/compliance-evidence"
  },
  {
    "id": "ecommerce-fraud-response",
    "name": "Phản hồi Gian lận Thương mại điện tử",
    "description": "Nhận cảnh báo gian lận từ Medicare Store, xác minh IP/quốc gia, chấm điểm rủi ro, để Groq AI đánh giá; đơn rủi ro ≥50 bị tự động hủy bởi n8n SOAR kèm ghi chú và chặn IP nguồn qua API an toàn, đơn dưới ngưỡng được xác nhận; gửi kết quả qua Telegram/Gmail.",
    "category": "An ninh Thương mại",
    "trigger": "Webhook · cảnh báo gian lận đơn hàng",
    "webhook": "/webhook/mg-ecommerce-fraud",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.1.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "1 phút",
    "nodeCount": 23,
    "tags": [
      "ecommerce",
      "gian lận",
      "IP",
      "thanh toán",
      "Groq AI",
      "tự động chặn"
    ],
    "integrations": [
      "Medicare Store",
      "PostgreSQL",
      "Groq AI",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Nhận cảnh báo từ backend Medicare Store"
      },
      {
        "name": "Xác minh",
        "detail": "Đối chiếu IP, quốc gia, tốc độ đặt đơn và giá trị"
      },
      {
        "name": "Chấm điểm",
        "detail": "Tổng hợp điểm rủi ro và dấu hiệu gian lận"
      },
      {
        "name": "Tạm giữ & Hủy",
        "detail": "Rủi ro ≥50: tự động hủy đơn kèm ghi chú SOAR; dưới ngưỡng: xác nhận đơn"
      },
      {
        "name": "Cảnh báo",
        "detail": "Gửi kết quả Telegram và cảnh báo Gmail cho trực ban"
      },
      {
        "name": "Ghi nhận",
        "detail": "Cập nhật cảnh báo và sự kiện bảo mật"
      }
    ],
    "group": "Store Fraud",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/ecommerce-fraud-response"
  },
  {
    "id": "live-attack-monitor",
    "name": "Giám sát Tấn công Trực tiếp & Cảnh báo Điện thoại",
    "description": "Quét cảnh báo critical/high mỗi 5 phút, tự động chặn IP tấn công qua API an toàn, dùng Groq AI phân tích và đẩy bản tin Telegram + Gmail cho trực ban, để tấn công luôn hiển thị trên điện thoại.",
    "category": "Giám sát SOC",
    "trigger": "Lịch · mỗi 5 phút",
    "webhook": "/webhook/mg-attack-monitor",
    "schedule": "*/5 * * * *",
    "status": "active",
    "enabled": true,
    "version": "1.1.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "5 phút",
    "nodeCount": 28,
    "tags": [
      "giám sát",
      "telegram",
      "gmail",
      "trực ban",
      "Groq AI",
      "tự động chặn"
    ],
    "integrations": [
      "Telegram Bot API",
      "Gmail SMTP",
      "PostgreSQL",
      "Groq AI"
    ],
    "stages": [
      {
        "name": "Quét",
        "detail": "Tải cảnh báo critical/high chưa gửi"
      },
      {
        "name": "Tổng hợp",
        "detail": "Gộp tấn công thành một tin dễ đọc"
      },
      {
        "name": "Cảnh báo",
        "detail": "Đẩy Telegram và Gmail cho trực ban"
      },
      {
        "name": "Ghi nhận",
        "detail": "Đánh dấu đã gửi và lưu bằng chứng"
      }
    ],
    "group": "Monitoring",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/live-attack-monitor"
  },
  {
    "id": "ai-chat-analyst",
    "name": "Chat AI phân tích SOC",
    "description": "Webhook chat AI kiểm tra guardrail chống prompt injection, đọc ngữ cảnh SOC trực tiếp từ PostgreSQL, dùng Groq/OpenAI/Gemini (fallback database) trả lời câu hỏi điều tra có trích dẫn nguồn, ghi ai_audit_logs và cảnh báo Telegram khi ý định khẩn cấp.",
    "category": "Trợ lý AI",
    "trigger": "Webhook · câu hỏi Chat AI",
    "webhook": "/webhook/mg-ai-chat",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "2.0.0",
    "owner": "Trợ lý AI SOC",
    "targetSla": "5 giây",
    "nodeCount": 29,
    "tags": [
      "AI",
      "Groq AI",
      "điều tra",
      "ngữ cảnh SOC",
      "guardrail",
      "trích dẫn"
    ],
    "integrations": [
      "MedicareGuard API",
      "PostgreSQL",
      "Groq AI",
      "OpenAI",
      "Gemini",
      "Telegram"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Kiểm tra câu hỏi và chặn prompt injection bằng guardrail"
      },
      {
        "name": "Ngữ cảnh",
        "detail": "Tải snapshot SOC trực tiếp từ PostgreSQL kèm metadata trích dẫn"
      },
      {
        "name": "Phân tích",
        "detail": "Groq/OpenAI/Gemini trả lời dựa trên ngữ cảnh, fallback tổng hợp xác định từ database"
      },
      {
        "name": "Kiểm toán",
        "detail": "Ghi ai_audit_logs và gửi Telegram khi ý định nguy hiểm"
      },
      {
        "name": "Phản hồi",
        "detail": "Trả JSON reply/intent/provider/model/citations/usage cho backend"
      }
    ],
    "group": "AI-Analyst",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/ai-chat-analyst"
  },
  {
    "id": "ai-incident-summarizer",
    "name": "AI Incident Summarizer",
    "description": "Tải sự cố cùng cảnh báo, tài sản, lỗ hổng và kiểm soát tuân thủ từ PostgreSQL, dùng Groq/OpenAI/Gemini (fallback database) tạo bản tóm tắt sự cố tiếng Việt có trích dẫn, ghi ai_audit_logs và thông báo Telegram/Gmail/in-app khi sự cố critical hoặc high.",
    "category": "Trợ lý AI",
    "trigger": "Webhook · sự cố cần tóm tắt",
    "webhook": "/webhook/mg-ai-summarizer",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "Trợ lý AI SOC",
    "targetSla": "10 giây",
    "nodeCount": 28,
    "tags": [
      "AI",
      "Groq AI",
      "tóm tắt sự cố",
      "điều tra",
      "trích dẫn"
    ],
    "integrations": [
      "MedicareGuard API",
      "PostgreSQL",
      "Groq AI",
      "OpenAI",
      "Gemini",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Kiểm tra incidentId và chuẩn bị truy vấn bằng chứng"
      },
      {
        "name": "Ngữ cảnh",
        "detail": "Tải sự cố, cảnh báo, tài sản, lỗ hổng và kiểm soát từ PostgreSQL"
      },
      {
        "name": "Tóm tắt",
        "detail": "Groq/OpenAI/Gemini tạo bản tóm tắt có cấu trúc, fallback database khi thiếu khóa"
      },
      {
        "name": "Kiểm toán",
        "detail": "Ghi ai_audit_logs và hoàn tất execution"
      },
      {
        "name": "Thông báo",
        "detail": "Gửi Telegram, Gmail và thông báo trong ứng dụng cho sự cố critical/high"
      }
    ],
    "group": "AI-Analyst",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/ai-incident-summarizer"
  },
  {
    "id": "identity-attack",
    "name": "Phát hiện tấn công danh tính",
    "description": "Tương quan đăng nhập sai, đăng nhập thành công từ IP lạ và truy cập vượt quyền; Groq AI đánh giá bằng chứng, ánh xạ MITRE ATT&CK, tạo cảnh báo và chờ quản trị viên duyệt/từ chối trên frontend trước khi ghi nhận kiểm toán.",
    "category": "Bảo mật danh tính",
    "trigger": "Webhook · chuỗi sự kiện đăng nhập",
    "webhook": "/webhook/mg-identity-attack",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "5 phút",
    "nodeCount": 29,
    "tags": [
      "danh tính",
      "dò mật khẩu",
      "leo thang đặc quyền",
      "MITRE ATT&CK",
      "Groq AI"
    ],
    "integrations": [
      "PostgreSQL",
      "Groq AI",
      "MITRE ATT&CK",
      "Telegram",
      "Frontend Approval"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Kiểm tra dữ liệu đầu vào và chuẩn hóa sự kiện đăng nhập, xác thực"
      },
      {
        "name": "Tương quan",
        "detail": "Đối chiếu lịch sử đăng nhập, dò mật khẩu, IP/thiết bị lạ và truy cập vượt quyền"
      },
      {
        "name": "Đánh giá",
        "detail": "Tính điểm rủi ro, dùng Groq AI phân tích chuỗi sự kiện và ánh xạ MITRE ATT&CK"
      },
      {
        "name": "Cảnh báo",
        "detail": "Lưu bằng chứng, tạo cảnh báo SOC và gửi Telegram nếu đã cấu hình"
      },
      {
        "name": "Duyệt",
        "detail": "Tạm dừng rủi ro cao để quản trị viên duyệt hoặc từ chối trực tiếp trên frontend"
      },
      {
        "name": "Kiểm toán",
        "detail": "Ghi quyết định và hoàn tất lần chạy sau khi được duyệt"
      }
    ],
    "group": "Identity",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/identity-attack"
  },
  {
    "id": "impossible-travel",
    "name": "Phát hiện Di chuyển Bất khả thi",
    "description": "Đối chiếu vị trí và dấu vân tay của các phiên đăng nhập, chấm điểm nguy cơ chiếm đoạt tài khoản bằng Groq AI, gửi cảnh báo SOC và chờ quản trị viên duyệt trước khi thu hồi đúng phiên đáng ngờ.",
    "category": "Bảo mật danh tính",
    "trigger": "Webhook · đăng nhập thành công",
    "webhook": "/webhook/mg-impossible-travel",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "2 phút",
    "nodeCount": 31,
    "tags": [
      "danh tính",
      "impossible travel",
      "GeoIP",
      "Groq AI"
    ],
    "integrations": [
      "MedicareGuard API",
      "GeoIP",
      "IP reputation",
      "Groq AI",
      "Telegram"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Xác thực request từ backend và chuẩn hóa đăng nhập thành công"
      },
      {
        "name": "Đối chiếu",
        "detail": "Lấy phiên trước, tra vị trí IP và tính khoảng cách, vận tốc di chuyển"
      },
      {
        "name": "Đánh giá",
        "detail": "Tương quan vị trí, dấu vân tay thiết bị, VPN/proxy/hosting và chấm điểm nguy cơ"
      },
      {
        "name": "Cảnh báo",
        "detail": "Groq AI phân tích bằng chứng, lưu cảnh báo MedicareGuard và gửi Telegram"
      },
      {
        "name": "Duyệt",
        "detail": "Chờ quản trị viên resume execution trong n8n trước khi yêu cầu thu hồi đúng phiên nghi vấn"
      }
    ],
    "group": "Identity",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/impossible-travel"
  },
  {
    "id": "fraud-confirmed-response",
    "name": "Xác nhận Gian lận & Chặn IP",
    "description": "Admin xác nhận gian lận, Groq AI đánh giá bằng chứng, gọi API chặn IP an toàn (bỏ qua IP riêng tư/allowlist, chống trùng quy tắc), gửi Telegram + Gmail kèm nhận định AI và ghi nhận xác nhận trên Medicare Store.",
    "category": "An ninh Thương mại",
    "trigger": "Webhook · admin xác nhận gian lận",
    "webhook": "/webhook/mg-fraud-confirmed",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.1.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "1 phút",
    "nodeCount": 20,
    "tags": [
      "ecommerce",
      "gian lận",
      "chặn IP",
      "Groq AI"
    ],
    "integrations": [
      "Medicare Store",
      "Groq AI",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Nhận yêu cầu xác nhận gian lận kèm orderId/alertId"
      },
      {
        "name": "Đánh giá",
        "detail": "Tải đơn, soạn thông báo, Groq AI nhận định rủi ro"
      },
      {
        "name": "Chặn IP",
        "detail": "Gọi API chặn IP an toàn, chống trùng và bỏ qua dải IP nội bộ"
      },
      {
        "name": "Thông báo",
        "detail": "Gửi Telegram/Gmail độc lập kèm phân tích AI"
      },
      {
        "name": "Ghi nhận",
        "detail": "Đánh dấu fraud-confirmed và hoàn tất execution"
      }
    ],
    "group": "Store Fraud",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/fraud-confirmed-response"
  },
  {
    "id": "mg-block-ip",
    "name": "Thông báo Chặn IP Tự động",
    "description": "Nhận webhook sau khi backend tạo quy tắc chặn IP, dùng Groq AI tóm tắt rủi ro, gửi Telegram + Gmail, tạo thông báo trong ứng dụng và ghi nhận execution.",
    "category": "Tự động hóa SOC",
    "trigger": "Webhook · IP bị chặn",
    "webhook": "/webhook/mg-block-ip",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "Tự động hóa SOC",
    "targetSla": "30 giây",
    "nodeCount": 20,
    "tags": [
      "firewall",
      "chặn IP",
      "Groq AI",
      "thông báo"
    ],
    "integrations": [
      "MedicareGuard API",
      "Groq AI",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Tiếp nhận",
        "detail": "Chuẩn hóa IP, lý do, nguồn và người kích hoạt"
      },
      {
        "name": "Phân tích",
        "detail": "Groq AI tóm tắt rủi ro và khuyến nghị theo dõi"
      },
      {
        "name": "Thông báo",
        "detail": "Gửi Telegram/Gmail và tạo thông báo trong ứng dụng"
      },
      {
        "name": "Ghi nhận",
        "detail": "Hoàn tất execution và ghi activity log"
      }
    ],
    "group": "Monitoring",
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/mg-block-ip"
  },
  {
    "id": "incident-triage-agent",
    "name": "AI Agent Phân loại Sự cố",
    "description": "Nạp sự cố, cảnh báo, tài sản và threat intel từ PostgreSQL; AI Agent Groq có công cụ tra cứu MITRE ATT&CK và rủi ro tài sản để phân loại P1–P4, đề xuất playbook, cập nhật sự cố, tạo ticket, điều phối workflow chuyên biệt, ghi kiểm toán và gửi Telegram/Gmail; fallback xác định khi thiếu khóa AI.",
    "category": "Trợ lý AI",
    "group": "AI-Analyst",
    "trigger": "Webhook · sự cố cần phân loại",
    "webhook": "/webhook/mg-incident-triage",
    "schedule": "Hướng sự kiện",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "Trợ lý AI SOC",
    "targetSla": "15 giây",
    "nodeCount": 27,
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/incident-triage-agent",
    "tags": [
      "AI Agent",
      "phân loại sự cố",
      "P1-P4",
      "MITRE ATT&CK",
      "playbook",
      "triage"
    ],
    "integrations": [
      "PostgreSQL",
      "MITRE ATT&CK",
      "Groq AI",
      "MedicareGuard API",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Nạp ngữ cảnh",
        "detail": "Tải sự cố, cảnh báo liên quan, tài sản và threat intel/MITRE từ PostgreSQL"
      },
      {
        "name": "Đánh giá rủi ro",
        "detail": "Tính điểm rủi ro, phân loại P1–P4 và chọn playbook chuyên biệt (fallback xác định)"
      },
      {
        "name": "AI Agent",
        "detail": "Groq AI Agent có công cụ MITRE & rủi ro tài sản đề xuất ưu tiên, playbook, hành động"
      },
      {
        "name": "Cập nhật & ticket",
        "detail": "Cập nhật sự cố ưu tiên và tạo ticket khẩn cấp/theo dõi"
      },
      {
        "name": "Điều phối",
        "detail": "Gọi workflow chuyên biệt theo kịch bản (ransomware, phishing, vulnerability...)"
      },
      {
        "name": "Kiểm toán & thông báo",
        "detail": "Ghi kiểm toán, gửi Telegram/Gmail và hoàn tất execution"
      }
    ]
  },
  {
    "id": "threat-hunt-agent",
    "name": "AI Agent Săn tìm Mối đe dọa",
    "description": "Chạy theo lịch mỗi giờ hoặc thủ công: nạp IOC/mối đe dọa mới và cảnh báo 24 giờ từ PostgreSQL, AI Agent Groq có công cụ MITRE ATT&CK sinh giả thuyết hunt và truy vấn an toàn, phân tích kết quả, tạo cảnh báo/sự cố khi phát hiện, ghi kiểm toán và gửi digest Telegram/Gmail.",
    "category": "Giám sát SOC",
    "group": "Monitoring",
    "trigger": "Lịch · mỗi giờ + webhook",
    "webhook": "/webhook/mg-threat-hunt",
    "schedule": "0 * * * *",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "Trợ lý AI SOC",
    "targetSla": "Hằng giờ",
    "nodeCount": 26,
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/threat-hunt-agent",
    "tags": [
      "AI Agent",
      "threat hunting",
      "giả thuyết hunt",
      "MITRE ATT&CK",
      "IOC",
      "digest"
    ],
    "integrations": [
      "PostgreSQL",
      "MITRE ATT&CK",
      "Groq AI",
      "MedicareGuard API",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Thu thập",
        "detail": "Tải IOC/mối đe dọa 7 ngày và cảnh báo 24 giờ từ PostgreSQL"
      },
      {
        "name": "Giả thuyết",
        "detail": "Tổng hợp kỹ thuật MITRE, AI Agent có guardrail đề xuất giả thuyết & truy vấn hunt"
      },
      {
        "name": "Thực thi hunt",
        "detail": "Chạy truy vấn PostgreSQL an toàn, chỉ đọc, phân tích kết quả khớp"
      },
      {
        "name": "Phát hiện",
        "detail": "Tạo cảnh báo và sự cố khi có dấu hiệu bất thường nghiêm trọng"
      },
      {
        "name": "Kiểm toán & digest",
        "detail": "Ghi kiểm toán, gửi digest Telegram/Gmail và hoàn tất execution"
      }
    ]
  },
  {
    "id": "compliance-ai-audit",
    "name": "AI Agent Kiểm toán Tuân thủ",
    "description": "Chạy hằng đêm lúc 01:00 hoặc thủ công: tải kiểm soát HIPAA/NIST/ISO, bằng chứng 7 ngày và activity_logs từ PostgreSQL, AI Agent Groq có công cụ tra cứu kiểm soát đánh giá khoảng trống, cập nhật điểm, mở ticket khắc phục, ghi báo cáo kiểm toán và gửi Telegram/Gmail.",
    "category": "Quản trị & Tuân thủ",
    "group": "Compliance",
    "trigger": "Lịch · hằng đêm 01:00 + webhook",
    "webhook": "/webhook/mg-compliance-audit",
    "schedule": "0 1 * * *",
    "status": "active",
    "enabled": true,
    "version": "1.0.0",
    "owner": "GRC",
    "targetSla": "Hằng đêm",
    "nodeCount": 25,
    "stickyNotes": 5,
    "aiAgentCount": 1,
    "published": true,
    "n8nUrl": "/workflow/compliance-ai-audit",
    "tags": [
      "AI Agent",
      "tuân thủ",
      "HIPAA",
      "NIST",
      "ISO 27001",
      "khoảng trống"
    ],
    "integrations": [
      "PostgreSQL",
      "HIPAA",
      "NIST",
      "ISO 27001",
      "Groq AI",
      "MedicareGuard API",
      "Telegram",
      "Gmail"
    ],
    "stages": [
      {
        "name": "Tải dữ liệu",
        "detail": "Tải kiểm soát theo khung, bằng chứng 7 ngày và nhật ký hoạt động gần nhất"
      },
      {
        "name": "Phân tích khoảng trống",
        "detail": "Tính điểm theo khung, xác định kiểm soát yếu (fallback xác định)"
      },
      {
        "name": "AI Agent",
        "detail": "Groq AI Agent có công cụ tra cứu kiểm soát đề xuất khoảng trống ưu tiên và hành động"
      },
      {
        "name": "Cập nhật & khắc phục",
        "detail": "Cập nhật điểm kiểm soát trong PostgreSQL và tạo ticket khắc phục"
      },
      {
        "name": "Báo cáo & thông báo",
        "detail": "Ghi kiểm toán, gửi Telegram/Gmail và hoàn tất execution"
      }
    ]
  }
];

/**
 * Static transparency map describing which PostgreSQL tables and backend API
 * endpoints each n8n workflow reads from or writes to. Used by
 * GET /api/automation/workflows/:id/database and the UI ProofPanel/WorkflowPanel.
 */
const workflowStorageMap = {
  "ransomware-containment": {
    reads: ["alerts", "assets", "threats", "users"],
    writes: ["incidents", "tickets", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/alerts/:id", purpose: "Tải thông tin cảnh báo ransomware" },
      { method: "POST", path: "/api/automation/simulate/edr-telemetry", purpose: "Thu thập telemetry máy trạm qua EDR" },
      { method: "POST", path: "/api/automation/simulate/edr-isolate", purpose: "Cô lập máy trạm nghi nhiễm" },
      { method: "POST", path: "/api/automation/simulate/network-contain", purpose: "Chặn hạ tầng C2 trên mạng" },
      { method: "POST", path: "/api/automation/simulate/edr-verify", purpose: "Xác minh trạng thái cô lập" },
      { method: "POST", path: "/api/incidents", purpose: "Mở sự cố P1 tự động" },
      { method: "POST", path: "/api/tickets", purpose: "Giao nhiệm vụ phục hồi" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "phishing-triage": {
    reads: ["alerts", "threats", "users"],
    writes: ["incidents", "tickets", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/alerts/:id", purpose: "Tải cảnh báo email phishing" },
      { method: "POST", path: "/api/automation/simulate/sandbox-detonate", purpose: "Phân tích URL/tệp trong sandbox" },
      { method: "POST", path: "/api/automation/simulate/email-quarantine", purpose: "Cách ly thư độc hại" },
      { method: "POST", path: "/api/automation/simulate/identity-revoke", purpose: "Thu hồi phiên đăng nhập" },
      { method: "POST", path: "/api/automation/simulate/identity-verify", purpose: "Xác minh bảo toàn tài khoản" },
      { method: "POST", path: "/api/incidents", purpose: "Tạo sự cố điều tra" },
      { method: "POST", path: "/api/tickets", purpose: "Giao ticket đặt lại mật khẩu" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "vulnerability-sla": {
    reads: ["vulnerabilities", "assets"],
    writes: ["incidents", "tickets", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/vulnerabilities?status=open&sort=cvss_score&order=desc&limit=1", purpose: "Lấy CVE nghiêm trọng nhất" },
      { method: "GET", path: "/api/vulnerabilities/:id", purpose: "Tải chi tiết lỗ hổng" },
      { method: "POST", path: "/api/automation/simulate/vuln-intel", purpose: "Làm giàu threat intel CVE" },
      { method: "POST", path: "/api/automation/simulate/change-request", purpose: "Tạo yêu cầu thay đổi vá lỗi" },
      { method: "POST", path: "/api/automation/simulate/patch-orchestrate", purpose: "Điều phối triển khai bản vá" },
      { method: "POST", path: "/api/automation/simulate/patch-verify", purpose: "Xác minh bản vá" },
      { method: "POST", path: "/api/incidents", purpose: "Leo thang sự cố SLA quá hạn" },
      { method: "POST", path: "/api/tickets", purpose: "Giao ticket vá lỗi cho chủ tài sản" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "compliance-evidence": {
    reads: ["compliance_controls", "activity_logs", "firewall_rules", "users"],
    writes: ["incidents", "tickets", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/compliance-controls?sort=score&order=asc&limit=1", purpose: "Lấy kiểm soát điểm thấp nhất" },
      { method: "GET", path: "/api/compliance-controls/:id", purpose: "Tải chi tiết kiểm soát" },
      { method: "POST", path: "/api/automation/simulate/evidence-identity", purpose: "Thu thập bằng chứng IAM" },
      { method: "POST", path: "/api/automation/simulate/evidence-pack", purpose: "Đóng gói bằng chứng kiểm toán" },
      { method: "POST", path: "/api/automation/simulate/evidence-verify", purpose: "Kiểm tra tính toàn vẹn hash" },
      { method: "POST", path: "/api/automation/simulate/evidence-persist", purpose: "Lưu trữ bằng chứng bất biến" },
      { method: "POST", path: "/api/incidents", purpose: "Tạo cảnh báo vi phạm tuân thủ" },
      { method: "POST", path: "/api/tickets", purpose: "Giao ticket khắc phục" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "ecommerce-fraud-response": {
    reads: ["store_orders", "store_security_events", "firewall_rules"],
    writes: ["store_orders", "store_security_events", "firewall_rules", "alerts", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/store/admin/orders/:id", purpose: "Tải chi tiết đơn hàng & cờ gian lận" },
      { method: "PATCH", path: "/api/store/admin/orders/:id", purpose: "Hủy đơn rủi ro ≥50 kèm ghi chú SOAR hoặc xác nhận đơn <50" },
      { method: "POST", path: "/api/store/admin/orders/:id/record-fraud-response", purpose: "Cập nhật trạng thái xử lý gian lận / rủi ro" },
      { method: "POST", path: "/api/automation/auto-block-attacks", purpose: "Tự động chặn IP tấn công an toàn" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "live-attack-monitor": {
    reads: ["alerts", "users", "firewall_rules"],
    writes: ["alerts", "firewall_rules", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/alerts/monitor/unnotified", purpose: "Quét cảnh báo mới chưa thông báo" },
      { method: "GET", path: "/api/users/recipients", purpose: "Lấy danh sách trực ban SOC" },
      { method: "POST", path: "/api/automation/auto-block-attacks", purpose: "Tự động chặn IP công khai rủi ro cao" },
      { method: "POST", path: "/api/alerts/monitor/mark-notified", purpose: "Đánh dấu cảnh báo đã gửi thông báo" },
      { method: "POST", path: "/api/automation/simulate/notify", purpose: "Ghi nhận thông báo Telegram/Gmail" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "ai-chat-analyst": {
    reads: ["alerts", "incidents", "threats", "assets", "vulnerabilities", "firewall_rules", "compliance_controls", "store_orders"],
    writes: ["ai_conversations", "ai_messages", "ai_audit_logs", "activity_logs"],
    endpoints: [
      { method: "POST", path: "/webhook/mg-ai-chat", purpose: "Nhận câu hỏi + context RAG từ Backend" },
      { method: "POST", path: "/api/ai/chat", purpose: "Endpoint hội thoại chính cho giao diện /ai" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback kết quả & ghi audit" },
    ],
  },
  "ai-incident-summarizer": {
    reads: ["incidents", "alerts", "assets"],
    writes: ["activity_logs"],
    endpoints: [
      { method: "POST", path: "/webhook/mg-ai-incident", purpose: "Nhận sự cố cần tóm tắt bằng AI" },
      { method: "POST", path: "/api/automation/simulate/notify", purpose: "Gửi tóm tắt sự cố qua kênh trực ban" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "identity-attack": {
    reads: ["users", "alerts", "activity_logs"],
    writes: ["alerts", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/automation/identity/context?userEmail=", purpose: "Lấy ngữ cảnh tài khoản mục tiêu" },
      { method: "POST", path: "/api/automation/identity/evidence", purpose: "Lưu bằng chứng tấn công danh tính" },
      { method: "POST", path: "/api/automation/identity/alerts", purpose: "Tạo cảnh báo tấn công danh tính" },
      { method: "POST", path: "/api/automation/identity/audit", purpose: "Ghi audit bảo mật danh tính" },
      { method: "POST", path: "/api/automation/identity/execution/:id/approval-request", purpose: "Tạo yêu cầu phê duyệt trên UI" },
      { method: "GET", path: "/api/automation/identity/execution/:id/approval", purpose: "Poll quyết định duyệt của Admin" },
      { method: "POST", path: "/api/automation/audit", purpose: "Ghi audit tổng hợp" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất" },
    ],
  },
  "impossible-travel": {
    reads: ["users", "activity_logs", "alerts"],
    writes: ["alerts", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/automation/identity/sessions?userEmail=", purpose: "Tải lịch sử phiên đăng nhập gần nhất" },
      { method: "POST", path: "/api/automation/impossible-travel/alerts", purpose: "Tạo cảnh báo di chuyển bất khả thi" },
      { method: "POST", path: "/api/automation/impossible-travel/sessions/:id/revoke", purpose: "Thu hồi phiên khi được duyệt" },
      { method: "POST", path: "/api/automation/audit", purpose: "Ghi audit điều tra" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất" },
    ],
  },
  "fraud-confirmed-response": {
    reads: ["store_orders", "store_security_events", "firewall_rules"],
    writes: ["store_orders", "store_security_events", "firewall_rules", "alerts", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/store/admin/orders/:id", purpose: "Tải thông tin đơn gian lận đã xác nhận" },
      { method: "POST", path: "/api/store/admin/orders/:id/fraud-confirmed", purpose: "Đánh dấu đơn fraud confirmed" },
      { method: "POST", path: "/api/automation/block-ip", purpose: "Thêm rule chặn IP vào firewall" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất & ghi audit" },
    ],
  },
  "mg-block-ip": {
    reads: ["alerts", "firewall_rules"],
    writes: ["firewall_rules", "activity_logs"],
    endpoints: [
      { method: "POST", path: "/webhook/mg-block-ip", purpose: "Nhận yêu cầu chặn IP từ SOC/Store" },
      { method: "POST", path: "/api/automation/simulate/notify", purpose: "Thông báo Telegram/Gmail khi chặn IP" },
      { method: "POST", path: "/api/automation/audit", purpose: "Ghi audit quy tắc tường lửa" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất" },
    ],
  },
  "incident-triage-agent": {
    reads: ["incidents", "assets", "threats", "alerts"],
    writes: ["incidents", "tickets", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/incidents/:id", purpose: "Tải thông tin sự cố cần phân loại" },
      { method: "GET", path: "/api/automation/tools/asset-risk?assetId=", purpose: "Tool AI Agent: tra rủi ro tài sản" },
      { method: "GET", path: "/api/automation/tools/mitre?q=", purpose: "Tool AI Agent: tra kỹ thuật MITRE ATT&CK" },
      { method: "PATCH", path: "/api/incidents/:id", purpose: "Cập nhật mức độ ưu tiên & tóm tắt AI" },
      { method: "POST", path: "/api/tickets", purpose: "Tạo ticket ứng phó" },
      { method: "POST", path: "/api/automation/audit", purpose: "Ghi audit phân loại" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất" },
    ],
  },
  "threat-hunt-agent": {
    reads: ["alerts", "threats", "threat_intel", "assets"],
    writes: ["incidents", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/alerts", purpose: "Quét cảnh báo & mẫu IOC bất thường" },
      { method: "GET", path: "/api/automation/tools/mitre?q=", purpose: "Tool AI Agent: đối chiếu MITRE ATT&CK" },
      { method: "POST", path: "/api/incidents", purpose: "Mở sự cố săn tìm nếu phát hiện chuỗi tấn công" },
      { method: "POST", path: "/api/automation/audit", purpose: "Ghi audit kết quả săn tìm" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất" },
    ],
  },
  "compliance-ai-audit": {
    reads: ["compliance_controls", "activity_logs", "firewall_rules"],
    writes: ["tickets", "activity_logs"],
    endpoints: [
      { method: "GET", path: "/api/automation/tools/compliance?framework=", purpose: "Tool AI Agent: tra kiểm soát theo khung" },
      { method: "POST", path: "/api/tickets", purpose: "Tạo ticket khắc phục khoảng trống tuân thủ" },
      { method: "POST", path: "/api/automation/audit", purpose: "Ghi audit kiểm toán AI" },
      { method: "POST", path: "/api/automation/executions/:id/complete", purpose: "Callback hoàn tất" },
    ],
  },
};

const getWorkflowStorage = (id) => workflowStorageMap[id] || { reads: ["activity_logs"], writes: ["activity_logs"], endpoints: [] };

const byId = (id) => workflows.find((workflow) => workflow.id === id);

module.exports = { workflows, byId, workflowStorageMap, getWorkflowStorage };
