# Kịch bản Demo Bảo vệ Hội đồng — MedicareGuard SOC (5–10 phút)

**Môi trường production:** `https://cham164.id.vn` | **n8n Editor:** `https://n8n.cham164.id.vn` | **Swagger API:** `https://cham164.id.vn/api/docs`  
**Tài liệu PDF 15 luồng n8n:** [MedicareGuard-SOC-15-Workflows.pdf](./MedicareGuard-SOC-15-Workflows.pdf)  
**Múi giờ hiển thị:** Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`)

---

## Chuẩn bị trước khi bước vào phòng bảo vệ (1 phút)
1. Mở sẵn 4 tab:
   - Tab 1: `https://cham164.id.vn/dashboard` (đã đăng nhập Admin)
   - Tab 2: `https://n8n.cham164.id.vn` (đã mở danh sách 15 workflow active)
   - Tab 3: `https://cham164.id.vn/api/docs` (Swagger UI)
   - Tab 4: Terminal SSH vào EC2 để sẵn lệnh kiểm chứng DB (hoặc copy từ nút **Xem DB trực tiếp**).
2. Kiểm tra nhanh:
   ```bash
   curl -s https://cham164.id.vn/api/health/db
   ```

---

## Lộ trình Demo 5 bước (hoặc bấm nút **Demo Tour** trên header)

### Bước 1 — Tổng quan & Hàng đợi cảnh báo (1 phút)
- Mở `/dashboard`.
- Giới thiệu tiêu đề **Hệ thống An ninh Y tế Quốc gia — MedicareGuard SOC**, đồng hồ **UTC+7**, bản đồ tấn công thời gian thực và SLA.
- Kéo xuống panel **Live Monitor** (`live-attack-monitor`), nhấn **Chi tiết** hoặc chuyển sang `/alerts` xem hàng đợi cảnh báo.

### Bước 2 — Tự động hóa SOAR: Ransomware Containment (2 phút)
- Mở `/automation` (hoặc `/automation/ransomware-containment`).
- Chỉ rõ 15 workflow / 394 executable node / 75 sticky notes / 15 active.
- Bấm **Chạy workflow** (`ransomware-containment`):
  - Hiện `executionId`, trạng thái `dispatched` / `success`, thời gian thực thi.
  - Chỉ panel **Database & Endpoint liên quan** (bảng READ/WRITE thật + số dòng).
  - Bấm **Mở trong n8n UI** để hội đồng thấy flow trực quan 5 màu sticky notes + AI Agent + nhánh lỗi.

### Bước 3 — Liên kết Cảnh báo & Sự cố (1.5 phút)
- Mở `/alerts/[id]` → panel gợi ý workflow liên quan + nút **Run playbook**.
- Mở `/incidents/[id]` → chỉ 2 panel chuyên biệt: **AI Incident Summarizer** (`ai-incident-summarizer`) và **Incident Triage Agent** (`incident-triage-agent`).
- Nhấn mạnh: các workflow dùng REST API + JWT service token (`MG_API_TOKEN`), không truy cập SQL trực tiếp từ n8n.

### Bước 4 — Chuyên viên AI Analyst có RAG & Citations (1.5 phút)
- Mở `/ai`, đặt câu hỏi:
  > *"Tóm tắt các cảnh báo ransomware nghiêm trọng và đơn hàng nghi gian lận mới nhất"*
- Chỉ các trích dẫn (`citations`) trỏ về bảng PostgreSQL thật và panel **Workflow đang phục vụ** (`ai-chat-analyst`).

### Bước 5 — Gian lận TMĐT, Chặn IP & Bằng chứng Database thật (2 phút)
- Mở `/store/admin`: xem đơn rủi ro cao (ban đầu `on_hold` khi checkout, sau đó n8n SOAR tự động chuyển `cancelled` kèm ghi chú), risk meter, panel **E-commerce Fraud Response** và **Fraud Confirmed**.
- Mở `/firewall`: chạy form **Block IP Workflow** (`mg-block-ip`) cho một IP public kiểm thử (giải thích IP private bị tự động bỏ qua để tránh tự khóa mạng nội bộ).
- Mở `/settings` → tab **DB & API Proof**:
  - Chỉ số dòng thật của 14 bảng chính (`alerts`, `incidents`, `firewall_rules`, `store_orders`, `ai_audit_logs`, ...).
  - Bấm **Xem DB trực tiếp** → copy lệnh `docker compose exec -T postgres psql ...` chạy trên terminal chứng minh dữ liệu thật 100%.
  - Bấm **Mở Swagger** (`https://cham164.id.vn/api/docs`).

---

## Câu hỏi thường gặp (Q&A mẫu)
- **LLM hết quota thì sao?** — Backend & n8n đều có `deterministic fallback`, vẫn truy vấn PostgreSQL thật và hoàn tất audit/callback.
- **Tất cả 15 workflow đã gắn lên UI chưa?** — Đã đủ 15/15: `/dashboard`, `/alerts/[id]`, `/incidents/[id]`, `/vulnerabilities/[id]`, `/reports`, `/users`, `/logs`, `/threat-intel`, `/firewall`, `/ai`, `/store/admin`, `/automation`.
- **Dữ liệu thời gian có khớp giờ VN không?** — Toàn bộ UI dùng helper `frontend/lib/time.ts` cố định múi giờ `Asia/Ho_Chi_Minh` (`UTC+7`).
