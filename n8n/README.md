# n8n response workflows

MedicareGuard ships **15 focused n8n playbooks** using **20–31 executable nodes** (**394 executable nodes and 75 sticky notes total**). Every workflow has a native **AI Agent** (`@n8n/n8n-nodes-langchain.agent`) + **Groq Chat Model** with a deterministic PostgreSQL/API-grounded fallback, retry on critical calls and an Error Trigger branch that logs `activity_logs` level `error`, notifies Telegram + Gmail and calls the completion callback with `failed`. Response workflows also support safe automatic attacker-IP blocking (private, loopback, CGNAT, reserved and allowlisted IPs are skipped, duplicate deny rules are reused) and independent Telegram + Gmail alert branches. Automation canvases use Vietnamese names with 5 colour-coded sticky notes per workflow (xanh dương = tổng quan, vàng = quyết định, xanh lá = happy path, đỏ = xử lý lỗi, xám = kiểm toán).

| Workflow | Nodes (exec) | Trigger | Primary response |
| --- | --- | --- | --- |
| Cô lập & Phục hồi Ransomware | 26 | `POST /webhook/mg-ransomware` | Cô lập EDR, chặn C2, mở sự cố P1, AI Agent tóm tắt rủi ro, cảnh báo Telegram + Gmail |
| Phân tích & Xử lý Phishing | 26 | `POST /webhook/mg-phishing` | Detonate sandbox, dọn hộp thư, thu hồi phiên, AI Agent đánh giá, cảnh báo điện thoại |
| Leo thang SLA Lỗ hổng | 28 | `POST /webhook/mg-vulnerability` + cron `0 */6 * * *` | Chấm EPSS/KEV, giao chủ sở hữu, tạo yêu cầu thay đổi, cảnh báo |
| Bằng chứng Tuân thủ Liên tục | 28 | `POST /webhook/mg-compliance` + cron `0 2 * * *` | Gói bằng chứng HIPAA/NIST/ISO, nhật ký kiểm toán bất biến |
| Giám sát Tấn công Trực tiếp & Cảnh báo Điện thoại | 28 | `POST /webhook/mg-attack-monitor` + mỗi 5 phút | Tự động chặn IP, AI Agent phân tích, bản tin Telegram + Gmail cho tấn công critical/high mới |
| Phản hồi Gian lận Thương mại điện tử | 23 | `POST /webhook/mg-ecommerce-fraud` | Tự động hủy đơn rủi ro ≥50 kèm ghi chú, xác nhận đơn <50, AI Agent đánh giá, tự động chặn IP, cảnh báo SOC |
| Chat AI phân tích SOC | 29 | `POST /webhook/mg-ai-chat` | Guardrail chống prompt injection, đọc ngữ cảnh SOC từ PostgreSQL, trả lời bằng Groq/OpenAI/Gemini với fallback database, trích dẫn `[bảng:id]`, ghi `ai_audit_logs` |
| AI Incident Summarizer | 28 | `POST /webhook/mg-ai-summarizer` | Tải sự cố + cảnh báo + tài sản + lỗ hổng + kiểm soát từ PostgreSQL, tóm tắt tiếng Việt có trích dẫn, ghi `ai_audit_logs`, báo Telegram/Gmail/in-app cho sự cố critical/high |
| Phát hiện tấn công danh tính | 29 | `POST /webhook/mg-identity-attack` | Dùng API MedicareGuard để lấy lịch sử đăng nhập, lưu bằng chứng/cảnh báo/audit; phân tích tấn công tài khoản và leo thang đặc quyền bằng AI Agent + MITRE ATT&CK |
| Phát hiện Di chuyển Bất khả thi | 31 | `POST /webhook/mg-impossible-travel` | So sánh vị trí hai phiên, tính vận tốc, phân tích fingerprint/IP reputation, lưu cảnh báo và chờ SOC duyệt trước khi thu hồi đúng phiên |
| Xác nhận Gian lận & Chặn IP | 20 | `POST /webhook/mg-fraud-confirmed` | Admin xác nhận gian lận, AI Agent đánh giá, chặn IP an toàn qua API, Telegram + Gmail và ghi nhận phản hồi |
| Thông báo Chặn IP Tự động | 20 | `POST /webhook/mg-block-ip` | Nhận webhook từ backend sau khi tạo quy tắc chặn IP, AI Agent tóm tắt rủi ro, Telegram + Gmail + thông báo trong ứng dụng |
| **AI Agent Phân loại Sự cố** (mới) | 27 | `POST /webhook/mg-incident-triage` | Tải sự cố/cảnh báo/tài sản/MITRE, AI Agent gọi tool MITRE + rủi ro tài sản, phân loại P1–P4, đề xuất playbook, tạo ticket/cập nhật sự cố, điều phối workflow chuyên biệt, kiểm toán, Telegram/Gmail, callback |
| **AI Agent Săn tìm Mối đe dọa** (mới) | 26 | `POST /webhook/mg-threat-hunt` + cron `0 * * * *` | Tải IOC/mối đe dọa mới, AI Agent sinh giả thuyết hunt + truy vấn, chạy hunt PostgreSQL/API, phân tích bất thường, tạo cảnh báo/sự cố, kiểm toán, digest Telegram/Gmail |
| **AI Agent Kiểm toán Tuân thủ** (mới) | 25 | `POST /webhook/mg-compliance-audit` + cron `0 1 * * *` | Tải kiểm soát HIPAA/NIST/ISO + bằng chứng + `activity_logs`, AI Agent đánh giá khoảng trống, cập nhật điểm, tạo ticket khắc phục, ghi báo cáo kiểm toán, Telegram/Gmail, callback |

Every workflow also includes **5 sticky notes** (75 total) and an Error Trigger branch, so the manifest totals are **394 executable nodes + 75 sticky notes across 15 workflows**.

## Integration flow

```text
SOC console
   │  POST /api/automation/workflows/:id/run
   ▼
Express API ── webhook ──▶ n8n
   ▲                        │
   │                        ├─ POST /api/automation/simulate/:action
   │                        ├─ PostgreSQL enrichment / containment
   │                        ├─ Telegram Bot API  (phone push)
   │                        ├─ Gmail SMTP        (inbox + audit copy)
   │                        ├─ POST /api/automation/audit / activity_logs (error branch)
   │                        └─ POST /api/automation/executions/:id/complete
   └──────── live status, duration, node count and metrics ◀──┘
```

Every workflow has a primary **happy path** and an **Error Trigger** branch: `🛑 Bắt lỗi thực thi → 🧾 Chuẩn hóa lỗi → 🗄️ Ghi log lỗi (activity_logs) → 📱 Telegram lỗi → 📧 Gmail lỗi → ✅ Hoàn tất lỗi (callback failed)`. Critical HTTP, PostgreSQL and Groq nodes have automatic **retry** enabled; callbacks and notification sends are not retried to avoid duplicate side effects.

- `GET /api/automation/runtime` probes n8n and reports latency.
- `POST /api/automation/simulate/:action` provides deterministic EDR, identity, sandbox, patch and evidence adapters for demos.
- `POST /api/automation/executions/:executionId/complete` finalizes the execution and updates the console activity log.
- Identity workflow nodes use authenticated MedicareGuard API endpoints for account context and persistence; they do not connect directly to PostgreSQL.

## AI workflows and guardrails

Every workflow ships a native AI Agent node (`@n8n/n8n-nodes-langchain.agent`) with a Vietnamese system prompt for the **MedicareGuard SOC Analyst** role, guardrails against prompt injection/secret leakage, and a deterministic Code fallback that always produces structured output even when `GROQ_API_KEY` is missing. The three new specialist agent workflows also wire **HTTP Request tools** with `$fromAI(...)` parameters to authenticated MedicareGuard API endpoints: `GET /api/automation/tools/mitre`, `GET /api/automation/tools/asset-risk` and `GET /api/automation/tools/compliance`. `ai-chat-analyst` and `ai-incident-summarizer` fetch real rows from PostgreSQL with table/id/timestamp metadata and log to `ai_audit_logs` with provider, model, latency, token usage and fallback metadata.

- **Chat AI** (`POST /webhook/mg-ai-chat`) expects `{ message, conversationId?, context? }` and returns `{ reply, intent, provider, model, latencyMs, citations, usage, suggestions, auditLogId, fallback }`. `citations` entries carry `{ table, id, snippet, timestamp }`; dangerous intents can ping the on-call Telegram channel.
- **AI Incident Summarizer** (`POST /webhook/mg-ai-summarizer`) expects `{ incidentId?, executionId?, notify? }`; when `incidentId` is omitted it selects the highest-priority open incident. It returns a structured incident summary with citations and notifies Telegram, Gmail and the in-app notification API for critical/high incidents.
- **AI Agent Phân loại Sự cố** (`POST /webhook/mg-incident-triage`) expects `{ incidentId?, executionId? }`; loads incident, related alerts, assets/owners and threat intel/MITRE, lets the AI Agent call the MITRE + asset-risk tools, falls back deterministically, assigns **P1–P4**, proposes a playbook, creates/updates the incident and tickets, dispatches the matching specialist workflow, writes `activity_logs`, sends Telegram + Gmail and completes the execution.
- **AI Agent Săn tìm Mối đe dọa** (`POST /webhook/mg-threat-hunt`) runs hourly or on demand: loads IOCs/threats/alerts, has the AI Agent generate hunt hypotheses and suggested queries, runs PostgreSQL/API hunt queries, analyses anomalies, creates alerts/incidents when signals are found, records audit logs and sends a Telegram + Gmail digest.
- **AI Agent Kiểm toán Tuân thủ** (`POST /webhook/mg-compliance-audit`) runs nightly at 01:00 or on demand: loads HIPAA/NIST/ISO `compliance_controls`, evidence and `activity_logs`, uses the AI Agent compliance tool to identify gaps and recommended actions, updates control scores, opens remediation tickets, writes an audit report, sends Telegram + Gmail and completes the callback.
- The Node backend exposes the same guardrails, retriever and evaluator through `POST /api/ai/chat` (JSON), `POST /api/ai/chat/stream` (SSE), conversation history/rename/delete, feedback (`ai_feedback`) and audit log read endpoints. Runtime evaluation can be run with `cd backend && npm run ai:eval`.

## Setup

Prerequisites: a running n8n instance and `python3`. The setup script automatically uses a local n8n CLI and SQLite database when available; otherwise it uses the running Docker container `mg-n8n` and PostgreSQL container `mg-postgres`. For Docker, start the stack first with `docker compose up -d n8n`.

1. Open n8n once and create the owner account.
2. Mint a service token and add the n8n environment:

```bash
cd backend
npm run --silent token:n8n > /tmp/mg-n8n-token

export MG_API_URL=http://localhost:4000/api
export MG_API_TOKEN="$(cat /tmp/mg-n8n-token)"
export MG_CONSOLE_URL=http://localhost:3000
export N8N_BLOCK_ENV_ACCESS_IN_NODE=false
export GROQ_API_KEY="<Groq API key from https://console.groq.com/keys>"

# Optional LLM providers (fallback PostgreSQL always available)
export GROQ_MODEL=openai/gpt-oss-120b
export OPENAI_API_KEY=""
export OPENAI_MODEL=gpt-4o-mini
export OPENAI_BASE_URL=https://api.openai.com/v1
export GEMINI_API_KEY=""
export GEMINI_MODEL=gemini-2.0-flash
export GEMINI_BASE_URL=https://generativelanguage.googleapis.com/v1beta

# Telegram phone alerts
export TELEGRAM_BOT_TOKEN="<bot token from @BotFather>"
export TELEGRAM_CHAT_ID="<your chat or group id>"

# Gmail / Google Workspace SMTP
export MG_SMTP_HOST=smtp.gmail.com
export MG_SMTP_PORT=465
export MG_SMTP_SECURE=true
export MG_SMTP_USER="<your gmail address>"
export MG_SMTP_PASSWORD="<16-character app password>"
export MG_SMTP_FROM="<sender address>"
export MG_ALERT_EMAIL="<inbox that should receive the alert>"

cd ..
```

3. Import the PostgreSQL, Groq and optional SMTP/Telegram credentials, then publish the workflows:

```bash
bash scripts/setup-n8n.sh
```

The setup script imports `mg-postgres-credential` and, when `GROQ_API_KEY` is configured, `mg-groq-credential`; it imports optional SMTP/Telegram credentials when configured and publishes all fifteen shipped workflows. If `GROQ_API_KEY` is missing it prints a warning; AI Agent nodes then use their deterministic fallback and record `fallback: true` in metrics (OpenAI or Gemini keys can still be used when present for backend AI chat). Each workflow JSON is named after its workflow ID, including `identity-attack.json`, `ai-chat-analyst.json`, `ai-incident-summarizer.json`, `incident-triage-agent.json`, `threat-hunt-agent.json` and `compliance-ai-audit.json`.

The impossible-travel workflow verifies the internal webhook request using `MG_API_TOKEN` and accepts successful-login events only. Demo mode uses simulated coordinates. Live mode requires `MG_GEOIP_URL` to point to an HTTPS batch GeoIP service that accepts a JSON array of `{ "query": "IP" }` objects and returns an array with country, city and latitude/longitude fields. IP reputation uses `MG_IP_REPUTATION_URL` (defaults to `https://api.ipapi.is/?q=`). These services receive the IP addresses being checked. The Telegram node requires the MedicareGuard Telegram credential; a Telegram delivery failure is recorded while the approval path continues. After alerting, the workflow waits 70 seconds for an administrator decision in the SOC frontend; it only requests revocation of the specific suspicious session if approved. Rejected or expired requests do not revoke any session.

### Demo phát hiện di chuyển bất khả thi

The SOC console can start the workflow using an active non-admin account with at least two active sessions. Direct webhook requests must include `Authorization: Bearer <MG_API_TOKEN>` and a successful login payload:

```json
{
  "userEmail": "viewer@medicareguard.io",
  "ipAddress": "198.51.100.55",
  "sessionId": "550e8400-e29b-41d4-a716-446655440000",
  "deviceFingerprint": "demo-device",
  "timestamp": "2026-11-06T03:00:00.000Z",
  "geoMode": "demo"
}
```

The workflow compares this event with the account's latest earlier, unrevoked session. Demo mode uses simulated San Francisco/Tokyo coordinates; live mode queries both IPs through the configured batch GeoIP provider. A session is only revoked after an administrator approves the alert in **Tự động hóa SOAR** within the 70-second approval window. The backend validates the session belongs to the supplied account and records the revocation in the audit log.

To explicitly select Docker (for example, when a local n8n CLI is also installed), run:

```bash
docker compose up -d --force-recreate n8n
N8N_TARGET=docker bash scripts/setup-n8n.sh
docker compose restart n8n
```

The recreate loads `GROQ_API_KEY` from `.env` into n8n so the setup script can import it as a credential. The Docker setup reads PostgreSQL settings from the running Compose container and uses the `postgres:5432` network address for the imported PostgreSQL credential. Override the target container names with `N8N_CONTAINER` or `N8N_DB_CONTAINER` if needed. For a local instance, set `N8N_TARGET=local` and `N8N_DB` if its SQLite database is not at `~/.n8n/database.sqlite`.

### Rebuild the workflow definitions

```bash
make n8n-build   # regenerate n8n/workflows/*.json + manifest.json
make n8n-setup   # rebuild, import, publish and activate using local n8n or Docker
```

## Ba AI Agent workflow mới (chạy thật end-to-end)

| Workflow ID | Webhook | Lịch | Đầu vào | Tác động thật |
| --- | --- | --- | --- | --- |
| `incident-triage-agent` | `/webhook/mg-incident-triage` | Thủ công | `{ incidentId?, entityId?, executionId? }` | Phân loại P1–P4, cập nhật `incidents`/`tickets`, điều phối workflow chuyên biệt, ghi `activity_logs` action `incident_triage` |
| `threat-hunt-agent` | `/webhook/mg-threat-hunt` | Cron `0 * * * *` | `{ executionId? }` | Sinh giả thuyết hunt + truy vấn, chạy hunt PostgreSQL/API, tạo `alerts`/`incidents` khi có bất thường, ghi audit `threat_hunt` |
| `compliance-ai-audit` | `/webhook/mg-compliance-audit` | Cron `0 1 * * *` | `{ executionId? }` | Đánh giá gap HIPAA/NIST/ISO, cập nhật `compliance_controls`, tạo ticket khắc phục, ghi báo cáo `compliance_audit` |

Each new workflow has 25–27 executable nodes, one native AI Agent + Groq model, authenticated HTTP tool(s) calling the MedicareGuard API, a deterministic fallback path, retry on critical calls, 5 sticky notes with the standard colour mapping, an Error Trigger branch (logs `activity_logs` level `error`, Telegram/Gmail, callback `failed`) and a final `POST /api/automation/executions/:id/complete` callback. Start each one from the console (`/automation/<id>` → **Chạy workflow**) or by API:

```bash
TOKEN="$(cat /tmp/mg-n8n-token)"
for id in incident-triage-agent threat-hunt-agent compliance-ai-audit; do
  curl -s -X POST "http://localhost:4000/api/automation/workflows/$id/run" \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'
done

# Inspect real executions and audits
curl -s "http://localhost:4000/api/automation/workflows/incident-triage-agent/executions?limit=5" -H "Authorization: Bearer $TOKEN"
curl -s "http://localhost:4000/api/automation/workflows/threat-hunt-agent/executions?limit=5" -H "Authorization: Bearer $TOKEN"
curl -s "http://localhost:4000/api/automation/workflows/compliance-ai-audit/executions?limit=5" -H "Authorization: Bearer $TOKEN"
```

Open `https://n8n.cham164.id.vn/workflow/<workflowId>/executions/<executionId>` to see the execution in n8n UI. When `GROQ_API_KEY` is not configured in n8n, the AI Agent node still succeeds through its deterministic fallback and the execution metrics show `fallback: true`.

## Demo phát hiện tấn công danh tính

Giao diện SOC có thể chạy demo bằng tài khoản không phải quản trị viên và các sự kiện giả lập. IP mẫu `203.0.113.42` được dành riêng cho tài liệu và không được kết nối. Webhook cũng nhận chuỗi sự kiện tường minh:

```json
{
  "userEmail": "viewer@medicareguard.io",
  "mode": "demo",
  "events": [
    { "type": "login_failed", "sourceIp": "203.0.113.42" },
    { "type": "login_failed", "sourceIp": "203.0.113.42" },
    { "type": "login_failed", "sourceIp": "203.0.113.42" },
    { "type": "login_failed", "sourceIp": "203.0.113.42" },
    { "type": "login_failed", "sourceIp": "203.0.113.42" },
    { "type": "login_success", "sourceIp": "203.0.113.42", "device": "demo-unrecognized-device" },
    { "type": "admin_access_denied", "sourceIp": "203.0.113.42", "targetResource": "admin/users" }
  ]
}
```

Workflow chỉ phân tích dữ liệu sự kiện được gửi vào; không thử đăng nhập và không thay đổi quyền tài khoản. Khi điểm rủi ro từ 70 trở lên, workflow tạo cảnh báo rồi tạm dừng tại **Chờ quản trị viên duyệt**. Quản trị viên duyệt/từ chối trong bảng **Tự động hóa SOAR** trên frontend; n8n kiểm tra quyết định định kỳ, ghi audit log rồi hoàn tất execution.

## Phone alerts

Every scenario flow checks **Telegram Ready?** and **Gmail Ready?** independently, so one channel can work without the other:

- **Telegram** — enabled by `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`; instant push to the on-call phone with workflow, severity, risk score and a direct console link.
- **Gmail** — enabled by `MG_SMTP_HOST` + `MG_SMTP_USER` + `MG_SMTP_PASSWORD`; inbox and audit-friendly copy through the imported SMTP credential.
- **Live Attack Monitor** — runs every five minutes, aggregates up to five unnotified critical/high alerts and pushes one digest; this is the "away from the laptop" view.

If Gmail is not configured, Telegram still fires and the flow continues. If Telegram is not configured, Gmail still fires. The live monitor only marks alerts as notified after Telegram delivery succeeds, so a missing bot token retries on the next five-minute run.

### Telegram bot in 30 seconds

1. Open Telegram, start **@BotFather**, send `/newbot`, choose a name and username.
2. Copy the bot token into `TELEGRAM_BOT_TOKEN`.
3. Send any message to your new bot, then put your numeric chat ID in `TELEGRAM_CHAT_ID`.
4. Run `bash scripts/check-alerts.sh --send` and confirm the message arrives.

A chat ID alone cannot send messages; Telegram always requires the bot token.

### Gmail App Password

Gmail requires an **App Password**, not the normal Google account password. Enable 2-Step Verification, create an App Password for Mail, and use that value for `MG_SMTP_PASSWORD`.

### Verify channels

```bash
# Reads ~/n8n-safe/n8n.env by default; override with N8N_ENV_FILE=/path/to/env
bash scripts/check-alerts.sh          # login/connectivity only
bash scripts/check-alerts.sh --send   # send a Telegram and Gmail test alert
```

The check never prints the token or app password. A successful run reports the Telegram bot username and the Gmail sender. Use `--send` once to confirm delivery to the phone and inbox.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MG_API_URL` | Base URL used by workflow HTTP Request nodes, default `http://localhost:4000/api` |
| `MG_API_TOKEN` | MedicareGuard JWT used by workflow callbacks; mint with `npm run token:n8n` |
| `MG_CONSOLE_URL` | Console URL embedded in alert messages, default `http://localhost:3000` |
| `MG_N8N_UI_URL` | URL giao diện n8n được liên kết trong cảnh báo chờ duyệt, mặc định `http://localhost:5678` |
| `MG_N8N_WEBHOOK_TOKEN` | Token tùy chọn gửi kèm khi backend gọi webhook `/webhook/mg-block-ip` |
| `MG_AUTO_BLOCK_ALLOWLIST` | Danh sách IP/CIDR (phân tách bằng dấu phẩy) không bao giờ bị tự động chặn |
| `GROQ_API_KEY` | Tạo credential Groq cần cho bước AI phân tích; nếu trống, workflow dùng OpenAI/Gemini nếu có rồi fallback database |
| `GROQ_MODEL` | Model Groq cho n8n, mặc định `openai/gpt-oss-120b` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` / `OPENAI_BASE_URL` | Provider OpenAI tùy chọn cho AI workflows, mặc định `gpt-4o-mini` và `https://api.openai.com/v1` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` / `GEMINI_BASE_URL` | Provider Gemini tùy chọn cho AI workflows, mặc định `gemini-2.0-flash` và `https://generativelanguage.googleapis.com/v1beta` |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token from `@BotFather` |
| `TELEGRAM_CHAT_ID` | Personal chat or SOC group that receives the phone push |
| `MG_SMTP_HOST` / `MG_SMTP_PORT` / `MG_SMTP_SECURE` | SMTP server, default Gmail `smtp.gmail.com:465` with SSL |
| `MG_SMTP_USER` / `MG_SMTP_PASSWORD` | Gmail address and App Password |
| `MG_SMTP_DISABLE_STARTTLS` | Skip STARTTLS on plain SMTP relays such as a local Mailpit sink |
| `MG_SMTP_FROM` | Sender address on the alert email |
| `MG_ALERT_EMAIL` | Recipient inbox for the alert email |
| `N8N_BLOCK_ENV_ACCESS_IN_NODE` | Must be `false` so workflows can read `$env` values |
| `N8N_BASE_URL` / `N8N_URL` | n8n base URL used by the API, default `http://localhost:5678` |
| `N8N_DB` | Path to the n8n SQLite database used by the setup script |

## Verify

```bash
TOKEN="$(cat /tmp/mg-n8n-token)"

curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/api/automation/runtime
curl -H "Authorization: Bearer $TOKEN" http://localhost:4000/api/automation/workflows

# Dispatch a scenario flow
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/automation/workflows/ransomware-containment/run

# Dispatch the phone-alert monitor
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/automation/workflows/live-attack-monitor/run

# Dispatch an AI workflow (runs through n8n and records ai_audit_logs)
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/automation/workflows/ai-chat-analyst/run
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:4000/api/automation/workflows/ai-incident-summarizer/run

# Inspect finalized executions
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4000/api/automation/executions?limit=10"
```

A healthy run returns `202 dispatched` with `executionId` and `n8nUrl`, then transitions to `success` with the workflow `nodeCount` from `manifest.json` (**20–31 executable nodes per workflow, 394 executable nodes + 75 sticky notes across 15 workflows**). When both notification channels are configured, the same run also sends a Telegram message and a Gmail email. Failures in any workflow are captured by its Error Trigger branch, written to `activity_logs` at level `error`, notified via Telegram/Gmail and finalized as `failed` via callback.

## Credentials

- `MedicareGuard PostgreSQL` — auto-imported as `mg-postgres-credential`; host `localhost`, port `5433`, database `medicareguard`, user/password `medicare` for the local development stack.
- `MedicareGuard SMTP` — auto-imported as `mg-smtp-credential` when the `MG_SMTP_*` variables are set.
- Telegram uses the native Telegram node with the `mg-telegram-credential` credential imported from `TELEGRAM_BOT_TOKEN`.

External EDR, identity, ticketing and email actions use the simulated adapter exposed by the SOC API. Replace those HTTP Request nodes with real connectors for a production deployment. Secrets are never committed; tokens and passwords live only in the n8n environment.
