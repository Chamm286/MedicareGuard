# MedicareGuard SOC

**A full-stack security operations platform for healthcare environments.**

MedicareGuard unifies alert triage, threat intelligence, asset exposure, incident response, firewall policy, compliance evidence and n8n-driven automation in one production-style SOC console. It ships with a 54-table PostgreSQL schema, a 609-endpoint REST API, a 33-route Next.js console and storefront with **Sáng/Tối** national SOC theme, **fifteen** focused Vietnamese n8n workflows (**20–31 executable nodes each, 394 executable nodes and 75 sticky notes in total**, native AI Agent nodes with guarded LLM analysis + deterministic PostgreSQL fallback, safe IP auto-blocking, retry/error branches and independent Telegram + Gmail alerting) and a realistic seeded dataset for demos.

<p>
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20%2B-339933?logo=nodedotjs&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white">
  <img alt="n8n" src="https://img.shields.io/badge/n8n-2.41-EA4B71?logo=n8n&logoColor=white">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-MIT-yellow">
</p>

---

## Why MedicareGuard

Healthcare SOC teams deal with PHI exposure, clinical downtime and regulatory evidence requirements that generic security tools do not model. MedicareGuard is built around those constraints:

- **Clinical context first** — assets, incidents and alerts carry business criticality and HIPAA/NIST/ISO control mappings.
- **Analyst-grade triage** — severity, MITRE ATT&CK mapping, risk scoring, SLA countdowns, assignment and full audit history.
- **Response automation** — every containment workflow is inspectable in the UI and importable into n8n.
- **Evidence by default** — immutable activity logs, audit trails, report schedules and compliance scoring.
- **Runs offline** — the AI analyst is grounded on live SOC data and works without an external model provider.

## Screenshots

| Command Center | Alert Queue |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Alerts](docs/screenshots/alerts.png) |
| **Threat Landscape** | **AI Analyst** |
| ![Threats](docs/screenshots/threats.png) | ![AI Analyst](docs/screenshots/ai.png) |
| **SOAR Automation** | **Firewall Policy** |
| ![Automation](docs/screenshots/automation.png) | ![Firewall](docs/screenshots/firewall.png) |
| **Medicare Store** | **Store Admin** |
| ![Store](docs/screenshots/store-home.png) | ![Store admin](docs/screenshots/store-admin.png) |

### Chế độ Sáng / Tối (demo hội đồng)

| Màn hình | Chế độ Tối | Chế độ Sáng |
| --- | --- | --- |
| Dashboard | ![Dashboard dark](docs/screenshots/dashboard-dark.png) | ![Dashboard light](docs/screenshots/dashboard-light.png) |
| Tự động hóa SOAR (15 workflow) | ![Automation dark](docs/screenshots/automation-dark.png) | ![Automation light](docs/screenshots/automation-light.png) |
| Chi tiết workflow (`/automation/[id]`) | ![Automation detail dark](docs/screenshots/automation-detail-dark.png) | ![Automation detail light](docs/screenshots/automation-detail-light.png) |
| Chuyên viên AI (`/ai`) | ![AI Analyst dark](docs/screenshots/ai-dark.png) | ![AI Analyst light](docs/screenshots/ai-light.png) |
| Chi tiết cảnh báo (`/alerts/[id]`) | ![Alert detail dark](docs/screenshots/alert-detail-dark.png) | ![Alert detail light](docs/screenshots/alert-detail-light.png) |
| Chi tiết sự cố (`/incidents/[id]`) | ![Incident detail dark](docs/screenshots/incident-detail-dark.png) | ![Incident detail light](docs/screenshots/incident-detail-light.png) |
| Chính sách tường lửa (`/firewall`) | ![Firewall dark](docs/screenshots/firewall-dark.png) | ![Firewall light](docs/screenshots/firewall-light.png) |
| Quản trị cửa hàng (`/store/admin`) | ![Store admin dark](docs/screenshots/store-admin-dark.png) | ![Store admin light](docs/screenshots/store-admin-light.png) |

Theme được lưu bằng `localStorage.mg_theme` (không reload trang), mặc định Tối.

<details>
<summary><strong>More screenshots</strong> — incidents, assets, vulnerabilities, reports, logs, users, settings</summary>

| Module | Preview |
| --- | --- |
| Incidents | ![Incidents](docs/screenshots/incidents.png) |
| Asset inventory | ![Assets](docs/screenshots/assets.png) |
| Vulnerabilities | ![Vulnerabilities](docs/screenshots/vulnerabilities.png) |
| Threat intelligence | ![Threat intel](docs/screenshots/threat-intel.png) |
| Response playbooks | ![Playbooks](docs/screenshots/playbooks.png) |
| Reports | ![Reports](docs/screenshots/reports.png) |
| Activity logs | ![Logs](docs/screenshots/logs.png) |
| Users & roles | ![Users](docs/screenshots/users.png) |
| Settings | ![Settings](docs/screenshots/settings.png) |

</details>

## Architecture

```mermaid
flowchart LR
  subgraph Client
    B["Next.js 15 console + store<br/>33 routes · Sáng/Tối national SOC UI"]
  end

  subgraph Edge
    N["nginx<br/>:8080"]
  end

  subgraph Services
    A["Express API<br/>609 endpoints"]
    W["n8n 2.41<br/>15 focused workflows · 394 nodes"]
  end

  subgraph Data
    P[("PostgreSQL 17<br/>54 tables · 5 views")]
    M["Mailpit<br/>SMTP 1025 · UI 8025"]
  end

  B -->|REST + JWT| N
  N --> A
  N --> B
  N -->|n8n.cham164.id.vn| W
  A --> P
  W -->|Postgres + SOC API| P
  W -->|SMTP 1025| M
  W -->|Slack · EDR| X["External systems"]
  A -->|webhook dispatch| W
```

**Request flow:** the browser calls the API with a JWT, the API enforces RBAC and writes an audit record, and automation runs are dispatched to n8n webhooks. When n8n is unavailable the API records the run as `queued` so it can be replayed.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Recharts, Lucide |
| Backend | Node.js 20+, Express 4, PostgreSQL (`pg`), JWT, bcrypt, Helmet, rate limiting |
| Database | PostgreSQL 17 — 54 tables, 5 analytics views, triggers and indexes |
| Automation | n8n 2.41 — 15 focused workflows (20–31 nodes, 394 executable + 75 sticky nodes, native AI Agent + Groq with deterministic fallback, safe IP auto-blocking, error branch, retry, Telegram + Gmail), Vietnamese labels |
| Infrastructure | Docker Compose, multi-stage Dockerfiles, nginx reverse proxy |
| AI | PostgreSQL RAG retriever, Groq/OpenAI/Gemini/Ollama providers with circuit breaker + timeout/retry, guardrails, citations, audit logs, feedback and streaming SSE |
| Testing | 94-check API smoke suite (609 endpoints), 21-check store security suite, 19 AI unit tests, 20-question AI eval, TypeScript checks, Playwright dual-theme screenshots |

## Feature map

| Module | Capabilities |
| --- | --- |
| Command Center | National posture radial gauge, live attack map with target reticle, severity mix bento tiles, SLA countdown, automation health, recent activity, 5-step Demo Tour |
| Alert Queue | Filtering, severity/status tabs, assignment, risk bars, MITRE mapping, CSV export, detail timeline |
| Incidents | P1–P4 priorities, SLA countdowns, containment state, linked alerts, response timeline |
| Threat Landscape | Geo attack origins, campaigns, indicators, severity distribution, MITRE coverage |
| Threat Intelligence | IOC registry, confidence/risk scoring, source tracking, enrichment actions |
| Vulnerabilities | CVE register, CVSS/EPSS context, affected assets, remediation status, SLA tracking |
| Asset Inventory | Business criticality, ownership, risk score, OS/IP/hostname, exposure hotspots |
| Firewall Policy | Allow/deny rules, hit counts, simulation, apply actions, direction/protocol filters |
| Response Playbooks | Repeatable procedures for DDoS, malware, identity, exfiltration, phishing and ransomware |
| SOAR Automation | Card/table catalogue of 15 workflows, group filters, node/sticky/AI Agent counts, Published status, detail route `/automation/[id]` with node list + execution polling, Run, n8n UI links |
| Medicare Store | Product catalogue, cart, coupons, guest/customer checkout, order tracking, customer accounts, IP/geo capture and fraud scoring |
| Store Admin | Revenue dashboard, order/risk triage, fraud badges/flags, Duyệt / Tạm giữ / Chặn IP actions, E-commerce Fraud + Fraud Confirmed workflow panels, product CRUD (create/edit/archive), stock and fraud-event operations for admins |
| AI Analyst | Streaming grounded investigations, clickable source citations, provider/model/latency/token/fallback indicators, workflow-serving panel (`ai-chat-analyst`) + n8n execution link, dynamic suggested prompts, AI insights, feedback (rating + comment), rename/delete conversation history |
| Reports | Executive/operational/compliance reports, PDF/CSV/JSON export, scheduled delivery |
| Users & Roles | RBAC, MFA posture, account status, directory filters, role permissions |
| Activity Logs | Immutable event stream, audit trail, severity levels, actor/resource/IP attribution |
| Settings | Profile, MFA, integrations, platform configuration, runtime health |
| Giao diện | Light/Dark toggle lưu `localStorage` (không reload), palette national SOC (cyan/emerald/rose), header/footer phân loại dữ liệu, badge An toàn/Cảnh báo/Khẩn cấp, responsive 1440px + tablet 1024px |

## Role-based access control

| Role | Level | SOC modules | Medicare Store admin | Users & Roles | Activity / audit logs |
| --- | --- | --- | --- | --- | --- |
| `admin` | 100 | Toàn bộ module vận hành, cài đặt nền tảng, tự động hóa và báo cáo | Toàn quyền: xem doanh thu, xử lý đơn, chặn IP, tạo/sửa/lưu trữ sản phẩm, tồn kho | Tạo, sửa, xóa thành viên; gán vai trò; cập nhật bộ quyền của vai trò | Đọc, lọc và xuất |
| `analyst` | 80 | Phân loại và ứng phó: cảnh báo, mối đe dọa, tài sản, sự cố, tường lửa, báo cáo, AI, tự động hóa | Xem dashboard, xử lý trạng thái đơn, chặn IP gian lận; **không** sửa sản phẩm | Xem danh bạ và quyền của vai trò (chỉ đọc) | Đọc |
| `hunter` | 60 | Săn tìm và tình báo: cảnh báo, mối đe dọa, quét tài sản, nhật ký, xuất báo cáo, AI | Không truy cập | Không truy cập | Đọc |
| `viewer` | 10 | Chỉ đọc dữ liệu vận hành và Chuyên viên AI | Không truy cập | Không truy cập | Không truy cập |

Backend enforcement:

- `requirePermission("read" | "write")` bảo vệ các API nghiệp vụ; JWT mang theo danh sách quyền của vai trò.
- `authorize("admin")` bảo vệ các thao tác quản trị người dùng, vai trò và **CRUD sản phẩm** (`POST/PATCH/DELETE /api/store/admin/products`).
- Analyst vẫn có thể `PATCH /api/store/admin/orders/:id` và các endpoint phản hồi gian lận để vận hành SOC, nhưng không thể thay đổi danh mục sản phẩm.
- UI ẩn nút thao tác với vai trò không đủ quyền, đồng thời backend trả `403` nếu gọi trực tiếp API — không phụ thuộc vào việc ẩn nút.

Khi thay đổi quyền của một vai trò, người dùng thuộc vai trò đó cần đăng nhập lại (hoặc làm mới token) để JWT nhận bộ quyền mới.

## Quick start (Docker)

```bash
git clone https://github.com/Chamm286/MedicareGuard.git
cd MedicareGuard
cp .env.example .env

# Change JWT_SECRET, N8N_ENCRYPTION_KEY and the n8n password before exposing this stack.
docker compose up -d --build
```

| Service | URL |
| --- | --- |
| SOC console | http://localhost:3000 |
| REST API | http://localhost:4000/api |
| API health | http://localhost:4000/api/health |
| Swagger / OpenAPI | http://localhost:4000/api/docs · http://localhost:4000/api/openapi.json |
| n8n | http://localhost:5678 |
| nginx entrypoint (optional) | http://localhost:8080 (`docker compose --profile proxy up -d`) |

The backend applies the schema and seeds demo data on first start (`SEED_ON_START=true`).

### Demo accounts

| Email | Password | Role |
| --- | --- | --- |
| `admin@medicareguard.io` | `Admin@123` | Admin |
| `analyst@medicareguard.io` | `Analyst@123` | Analyst |
| `hunter@medicareguard.io` | `Hunter@123` | Threat hunter |
| `viewer@medicareguard.io` | `Viewer@123` | Viewer |

> These credentials are for local demos only. Rotate them before any shared deployment.

## Production deployment (AWS EC2 · `https://cham164.id.vn`)

The public stack runs on a single EC2 instance behind a host-level Nginx with Let's Encrypt TLS. Docker Compose provides PostgreSQL, the API, the Next.js console, Mailpit and n8n.

| Public endpoint | Upstream |
| --- | --- |
| `https://cham164.id.vn/` | `mg-frontend:3000` |
| `https://cham164.id.vn/api/` | `mg-backend:4000` |
| `https://n8n.cham164.id.vn/` | `mg-n8n:5678` (Nginx Basic Auth) |
| `https://mail.cham164.id.vn/` (optional) | `mg-mailpit:8025` (Nginx Basic Auth) |

Production `.env` essentials:

```dotenv
NODE_ENV=production
CORS_ORIGINS=https://cham164.id.vn,https://www.cham164.id.vn
NEXT_PUBLIC_API_URL=https://cham164.id.vn/api

N8N_HOST=n8n.cham164.id.vn
N8N_PROTOCOL=https
N8N_EDITOR_BASE_URL=https://n8n.cham164.id.vn/
WEBHOOK_URL=https://n8n.cham164.id.vn/
MG_CONSOLE_URL=https://cham164.id.vn
MG_N8N_UI_URL=https://n8n.cham164.id.vn

MG_SMTP_HOST=mg-mailpit
MG_SMTP_PORT=1025
MG_SMTP_SECURE=false
MG_SMTP_DISABLE_STARTTLS=true
MG_SMTP_USER=mailpit
MG_SMTP_PASSWORD=mailpit
MG_SMTP_FROM=alerts@medicareguard.io
MG_ALERT_EMAIL=soc@medicareguard.io

# LLM providers (optional; auto -> Groq -> OpenAI -> Gemini -> Ollama -> PostgreSQL fallback)
LLM_PROVIDER=auto
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o-mini
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.0-flash
OLLAMA_BASE_URL=
OLLAMA_MODEL=llama3.1
AI_MAX_TOKENS=700
AI_TEMPERATURE=0.2
AI_TIMEOUT_MS=12000
AI_RETRIES=1
```

`NEXT_PUBLIC_API_URL` is embedded at **build time**. After changing it, rebuild the frontend image (`docker compose build --no-cache frontend`) instead of only restarting the container.

Mailpit is part of `docker-compose.yml` (`mg-mailpit`, SMTP `1025`, UI `8025`). Ports are bound to `127.0.0.1`, so the UI is reachable through Nginx or an SSH tunnel:

```bash
ssh -L 8025:127.0.0.1:8025 ubuntu@3.27.93.119
# then open http://localhost:8025
```

The n8n container is also bound to `127.0.0.1:5678`; never expose `5678` in the EC2 Security Group. Publish it through `n8n.cham164.id.vn` with TLS and Basic Auth instead.

### DBeaver through an SSH tunnel (PostgreSQL is never public)

PostgreSQL is published as `127.0.0.1:5433:5432` only, so DBeaver must reach it via an SSH tunnel. Keep the EC2 Security Group closed on `5432`/`5433`.

Option A — tunnel created inside DBeaver (recommended):

- Connection → PostgreSQL
- Host: `127.0.0.1`, Port: `5433`, Database: `medicareguard`, user `medicare`, password `medicare`
- SSH tab: enabled, host `3.27.93.119`, port `22`, user `ubuntu`, key `~/.ssh/medicareguard.pem`
- Test connection → `SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';` returns `54` (plus 5 views).

Option B — manual tunnel:

```bash
ssh -N -L 5434:127.0.0.1:5433 ubuntu@3.27.93.119
# DBeaver: host 127.0.0.1, port 5434, DB medicareguard, user medicare
```

The `public` schema holds 54 base tables + 5 views; n8n keeps its own tables in the `n8n` schema.

Re-deploy after a code or environment change:

```bash
git pull --ff-only
docker compose build --no-cache frontend backend
docker compose up -d --remove-orphans
docker compose logs -f --tail=100 backend n8n
```

## Local development

Prerequisites: Node.js 20+, npm, Docker.

```bash
cp .env.example .env

# Start PostgreSQL only (host port 5433)
docker compose up -d postgres

# Point host processes at the exposed port
export DATABASE_URL=postgresql://medicare:medicare@localhost:5433/medicareguard
export POSTGRES_HOST=localhost
export POSTGRES_PORT=5433

make install
make db-migrate
make db-seed
make dev
```

- Console: http://localhost:3000
- API: http://localhost:4000/api
- Swagger UI: http://localhost:4000/api/docs
- n8n (optional): `docker compose up -d n8n`

Useful commands:

```bash
make test          # 94-check API smoke suite (609 endpoints)
cd backend && npm run test:security  # 21-check store security suite
cd backend && npm run test:ai        # 19 AI unit tests
cd backend && npm run ai:eval        # 20-question AI groundedness eval
make typecheck     # frontend TypeScript check
make screenshots   # recapture docs/screenshots with Playwright
make n8n-build     # regenerate the focused n8n workflows
make n8n-token     # mint a 30-day JWT for n8n callbacks
make n8n-setup     # import, publish and activate the workflows
make docker-reset  # stop stack and delete volumes
```

### Live n8n integration

The console dispatches runs to n8n webhooks; the workflows enrich the case through the SOC API and PostgreSQL, then call `POST /api/automation/executions/:id/complete` so the UI shows the final status, duration and node count.

```bash
# 1. Mint a token and expose it to n8n
cd backend && npm run --silent token:n8n > /tmp/mg-n8n-token
export MG_API_URL=http://localhost:4000/api
export MG_API_TOKEN="$(cat /tmp/mg-n8n-token)"
export N8N_BLOCK_ENV_ACCESS_IN_NODE=false
export TELEGRAM_BOT_TOKEN="<bot token>"
export TELEGRAM_CHAT_ID="<chat id>"
export MG_SMTP_HOST=smtp.gmail.com
export MG_SMTP_USER="<gmail address>"
export MG_SMTP_PASSWORD="<gmail app password>"
export MG_ALERT_EMAIL="<where to receive alerts>"
export MG_SMTP_FROM="<sender address>"

# 2. From the repository root, import the credential and workflows
bash scripts/setup-n8n.sh

# 3. Restart n8n and dispatch a run
curl -X POST http://localhost:4000/api/automation/workflows/phishing-triage/run \
  -H "Authorization: Bearer $MG_API_TOKEN"
```

Verify the phone and inbox channels after adding credentials:

```bash
bash scripts/check-alerts.sh          # authenticate only
bash scripts/check-alerts.sh --send   # send Telegram + Gmail test alerts
```

Full details, credential overrides and verification commands are in [`n8n/README.md`](n8n/README.md).

## CI/CD Pipeline for MedicareGuard SOC

GitHub Actions tự động build Docker image và push lên Docker Hub mỗi khi có
`push`/`pull_request` vào nhánh `develop` hoặc `main`. Cấu hình nằm tại
[`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml).

- **Trigger:** `push` và `pull_request` vào `develop`, `main`.
- **Build song song:** dùng `strategy.matrix` để build 2 image cùng lúc.
- **Cache:** `docker/build-push-action` với `cache-from/cache-to: type=gha,mode=max`
  (scope riêng cho từng image) giúp các lần build sau nhanh hơn.
- **Tag tự động** (`docker/metadata-action`):
  - tên nhánh: `develop`, `main`
  - commit SHA ngắn: `sha-abc1234`
  - `latest`: chỉ khi push lên `main`
- **Pull request:** chỉ build để kiểm tra, **không push** (PR từ fork không có secrets).

### Docker images được build

| Image | Context | Dockerfile |
| --- | --- | --- |
| `medicareguard-soc-frontend` | `./frontend` | `frontend/Dockerfile` |
| `medicareguard-soc-backend` | `.` (repo root) | `backend/Dockerfile` |

Docker Hub: **https://hub.docker.com/u/chamniee**

```bash
docker pull chamniee/medicareguard-soc-frontend:develop
docker pull chamniee/medicareguard-soc-backend:develop
```

> Tag `latest` chỉ xuất hiện sau khi push lên nhánh `main`.

### Secrets & Variables cần thiết

Vào **GitHub → Repo → Settings → Secrets and variables → Actions**:

| Loại | Tên | Mô tả |
| --- | --- | --- |
| Secret | `DOCKERHUB_TOKEN` | Personal Access Token Docker Hub (quyền **Read & Write**) |
| Variable | `DOCKERHUB_USERNAME` | Username Docker Hub, dùng làm namespace image |

> **Bảo mật:** tuyệt đối không commit file `.env` / token lên GitHub. Repo đã
> `.gitignore` các file `.env*` (trừ `.env.example`). Chỉ dùng GitHub Secrets.

## API

All routes are prefixed with `/api`. Authentication uses a bearer JWT.

```bash
# Sign in
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@medicareguard.io","password":"Admin@123"}' | jq -r .token)

# Read the live dashboard summary
curl -s http://localhost:4000/api/dashboard/summary -H "Authorization: Bearer $TOKEN"

# List automation workflows
curl -s http://localhost:4000/api/automation/workflows -H "Authorization: Bearer $TOKEN"

# Trigger a response workflow (returns n8nUrl + executionId)
curl -s -X POST http://localhost:4000/api/automation/workflows/ransomware-containment/run \
  -H "Authorization: Bearer $TOKEN"

# Workflow detail (node list), execution history and alert playbook suggestions
curl -s http://localhost:4000/api/automation/workflows/incident-triage-agent -H "Authorization: Bearer $TOKEN"
curl -s "http://localhost:4000/api/automation/workflows/incident-triage-agent/executions?limit=25" -H "Authorization: Bearer $TOKEN"
curl -s http://localhost:4000/api/alerts/<alert-id>/workflows -H "Authorization: Bearer $TOKEN"
```

The API exposes 609 routes covering:

- `auth`, `users`, `roles`, `system`, `search`
- `alerts`, `incidents`, `threats`, `assets`, `vulnerabilities`, `firewall-rules`
- `logs`, `dashboard`, `stats`, `reports`, `ai`, `automation`
- `store` — products, cart, coupons, checkout, orders, reviews, customer auth and store admin
- generic CRUD for 34 supporting resources (playbooks, indicators, controls, integrations, comments, exports)

See `GET /api/_meta/resources` for the full resource registry.

## SePay payment gateway (Medicare Store)

Medicare Store supports four payment methods: `cod`, `bank_transfer`, `card` and `sepay`. The SePay flow generates a VietQR image from the order total and confirms the order automatically when SePay calls the webhook.

### 1. Prepare the SePay account

1. Create a merchant account at <https://sepay.vn> and link the receiving bank account.
2. Open **Cấu hình → Cửa hàng** (or **Tài khoản ngân hàng**) and note the **số tài khoản**, **mã ngân hàng** (e.g. `MBBank`, `Vietcombank`, `TPBank`) and **tên chủ tài khoản**.
3. Open **Cấu hình → Webhook** (or **API/Webhook**) and create a webhook secret. SePay sends it as `Authorization: Bearer <secret>`.
4. Optional: use the SePay sandbox/test bank account first; no real money is transferred in test mode.

### 2. Configure the backend

Add the following to `.env`, then recreate the backend container:

```dotenv
SEPAY_ACCOUNT_NUMBER=0123456789
SEPAY_BANK_CODE=MBBank
SEPAY_ACCOUNT_NAME=NGUYEN VAN A
SEPAY_WEBHOOK_SECRET=<webhook-secret>
```

```bash
docker compose up -d --force-recreate backend
```

When these values are missing, checkout still works but the order page shows the message `Cấu hình SEPAY_ACCOUNT_NUMBER và SEPAY_BANK_CODE để tạo mã QR thanh toán.`

### 3. Configure the SePay webhook

| Field | Value |
| --- | --- |
| URL | `https://cham164.id.vn/api/store/payments/sepay/webhook` |
| Method | `POST` |
| Auth | `Bearer <SEPAY_WEBHOOK_SECRET>` |
| Events | Money in / transfer received |

The handler matches the order number inside the transfer content. Order numbers use the format `MG-YYYYMMDD-XXXX` (generated at checkout) and must be preserved verbatim in the bank transfer description. The amount must match the order total within ±1 VND; a mismatch is stored as a `payment_mismatch` security event and rejected.

### 4. Test the flow

```bash
# Create an order with payment_method=sepay in the store UI, then simulate SePay:
curl -X POST https://cham164.id.vn/api/store/payments/sepay/webhook \
  -H 'Authorization: Bearer <SEPAY_WEBHOOK_SECRET>' \
  -H 'Content-Type: application/json' \
  -d '{"content":"MG-20261114-1234","transferAmount":250000,"referenceCode":"SEPAY-TEST-1"}'

# Expected: {"ok":true,"matched":true,"orderNumber":"MG-20261114-1234"}
```

A successful webhook sets `store_orders.payment_status = 'paid'`, moves the order to `processing` (unless it is `on_hold` for fraud review), and marks the payment row as `captured`. Confirm in the console at **Store → Orders** and in the SePay dashboard webhook log.

### Store admin operations

| Method | Endpoint | Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/store/admin/stats` | admin, analyst | Doanh thu, đơn mở, khách hàng, top sản phẩm, sự kiện gian lận |
| `GET` | `/api/store/admin/orders` | admin, analyst | Danh sách đơn có tìm kiếm, lọc trạng thái và phân trang |
| `GET` | `/api/store/admin/orders/:id` | admin, analyst | Chi tiết đơn, item, payment và security event |
| `PATCH` | `/api/store/admin/orders/:id` | admin, analyst | Phê duyệt, tạm giữ hoặc hủy đơn (nhận ghi chú `note` lưu vào metadata) |
| `GET` | `/api/store/admin/products` | admin, analyst | Toàn bộ sản phẩm (kể cả nháp/lưu trữ), lọc `q`, `status`, phân trang |
| `POST` | `/api/store/admin/products` | admin | Tạo sản phẩm mới |
| `PATCH` | `/api/store/admin/products/:id` | admin | Sửa giá, tồn kho, ảnh, trạng thái, mô tả |
| `DELETE` | `/api/store/admin/products/:id` | admin | Lưu trữ mềm sản phẩm (`status = 'archived'`) |
| `POST` | `/api/store/admin/orders/:id/record-fraud-response` | admin, analyst | Ghi nhận kết quả phản hồi gian lận từ n8n |
| `POST` | `/api/store/admin/orders/:id/fraud-confirmed` | admin, analyst | Xác nhận gian lận, hủy đơn và gửi IP sang n8n để chặn |

Checkout fraud scoring uses the threshold `FRAUD_RISK_THRESHOLD` (default `50`): orders with `risk_score >= 50` start as `on_hold`, create a SOC alert and trigger n8n `mg-ecommerce-fraud`. The workflow `ecommerce-fraud-response` then auto-cancels those orders (`cancelled`) with the note `Tự động hủy bởi n8n SOAR (risk_score >= 50)`, auto-blocks the source IP, and sends the Telegram result; orders below 50 are confirmed. Keep the backend threshold in sync with the n8n IF condition.

The Store Admin UI (`/store/admin`) has three tabs: **Tổng quan** (doanh thu 7 ngày, top sản phẩm, sự kiện gian lận), **Đơn hàng** (lọc rủi ro, chi tiết, phê duyệt/hủy/chặn IP) and **Sản phẩm** (tạo/sửa/lưu trữ, tồn kho). Product mutation buttons are only rendered for `admin`; the API also enforces `authorize("admin")`.

## n8n workflows

| Workflow | Webhook | Outcome |
| --- | --- | --- |
| Cô lập & Phục hồi Ransomware | `/webhook/mg-ransomware` | Cô lập máy trạm, chặn C2, mở sự cố P1, lưu bằng chứng |
| Phân tích & Xử lý Phishing | `/webhook/mg-phishing` | Detonate URL, thu hồi phiên, đặt lại MFA, báo SOC |
| Leo thang SLA Lỗ hổng | `/webhook/mg-vulnerability` | Làm giàu CVE, giao chủ sở hữu, tạo yêu cầu thay đổi, leo thang SLA |
| Bằng chứng Tuân thủ Liên tục | `/webhook/mg-compliance` | Thu thập bằng chứng HIPAA/NIST/ISO và ghi nhật ký kiểm toán |
| Phản hồi Gian lận Thương mại điện tử | `/webhook/mg-ecommerce-fraud` | Xác minh IP/quốc gia, Groq AI đánh giá; rủi ro ≥50 tự động hủy đơn kèm ghi chú và chặn IP, dưới ngưỡng xác nhận đơn, cảnh báo SOC |
| Giám sát Tấn công Trực tiếp & Cảnh báo Điện thoại | `/webhook/mg-attack-monitor` | Quét cảnh báo critical/high mỗi 5 phút, tự động chặn IP, Groq AI phân tích và đẩy Telegram + Gmail |
| Phát hiện Tấn công Danh tính | `/webhook/mg-identity-attack` | Phân tích hành vi đăng nhập bất thường, MFA fatigue và leo thang đặc quyền bằng Groq AI |
| Phát hiện Di chuyển Bất khả thi | `/webhook/mg-impossible-travel` | So khớp vị trí/thiết bị, Groq AI chấm điểm impossible travel và yêu cầu phê duyệt |
| Xác nhận Gian lận & Chặn IP | `/webhook/mg-fraud-confirmed` | Admin xác nhận đơn gian lận, Groq AI đánh giá, chặn IP an toàn, gửi thông báo và ghi nhận phản hồi |
| Thông báo Chặn IP Tự động | `/webhook/mg-block-ip` | Nhận IP bị chặn từ backend, Groq AI tóm tắt rủi ro, gửi Telegram + Gmail và tạo thông báo trong ứng dụng |
| Chat AI Phân tích SOC | `/webhook/mg-ai-chat` | Guardrail chống prompt injection, đọc ngữ cảnh SOC từ PostgreSQL, trả lời bằng Groq/OpenAI/Gemini với fallback database, trích dẫn `[bảng:id]`, ghi `ai_audit_logs` |
| AI Incident Summarizer | `/webhook/mg-ai-summarizer` | Tải sự cố + cảnh báo + tài sản + lỗ hổng + kiểm soát từ PostgreSQL, tạo bản tóm tắt tiếng Việt có trích dẫn, ghi `ai_audit_logs`, thông báo Telegram/Gmail/in-app khi critical/high |
| **AI Agent Phân loại Sự cố** (mới) | `/webhook/mg-incident-triage` | Tải sự cố/cảnh báo/tài sản/threat intel, AI Agent gọi tool MITRE + rủi ro tài sản, phân loại P1–P4, đề xuất playbook, tạo ticket/cập nhật sự cố, điều phối workflow chuyên biệt, kiểm toán + Telegram/Gmail |
| **AI Agent Săn tìm Mối đe dọa** (mới) | `/webhook/mg-threat-hunt` + cron `0 * * * *` | Tải IOC/mối đe dọa mới, AI Agent sinh giả thuyết hunt + truy vấn gợi ý, chạy query PostgreSQL/API, phân tích bất thường, tạo cảnh báo/sự cố và gửi digest Telegram/Gmail |
| **AI Agent Kiểm toán Tuân thủ** (mới) | `/webhook/mg-compliance-audit` + cron `0 1 * * *` | Tải `compliance_controls` HIPAA/NIST/ISO + bằng chứng + `activity_logs`, AI Agent đánh giá khoảng trống, đề xuất hành động, cập nhật điểm kiểm soát, ghi báo cáo kiểm toán + Telegram/Gmail |

Each playbook contains **20–31 executable nodes** — **26** ransomware/phishing, **28** vulnerability/compliance/live monitor, **23** e-commerce fraud, **29** AI chat, **28** AI incident summarizer, **29** identity attack, **31** impossible travel, **20** fraud confirmation / blocked-IP notification, **27** incident triage, **26** threat hunt, **25** compliance AI audit; **394 executable nodes and 75 sticky notes total across 15 workflows** (each canvas has 5 sticky notes: xanh dương header, vàng quyết định, xanh lá happy path, đỏ xử lý lỗi, xám kiểm toán). Every workflow uses Vietnamese node labels, a native AI Agent + Groq model with **deterministic fallback**, retry on critical HTTP/PostgreSQL/Groq nodes, and an error-trigger branch that writes `activity_logs` level `error`, sends Telegram + Gmail and calls `POST /api/automation/executions/:id/complete` with `failed`. The authoritative node count for import lives in [`n8n/workflows/manifest.json`](n8n/workflows/manifest.json). Every response flow includes **independent Telegram and Gmail branches** — Telegram works with a bot token and chat ID alone, Gmail is optional — and the scheduled **Live Attack Monitor** pushes a phone digest every five minutes. The run is dispatched by the API, enriched through PostgreSQL / the simulated EDR/identity/sandbox/patch adapters, written to PostgreSQL and finalized back into the console.

Setup, credential overrides, environment variables and verification commands are documented in [`n8n/README.md`](n8n/README.md).

## Chi tiết từng node n8n (demo cho thầy)

Mỗi workflow bắt đầu bằng webhook (và lịch cron nếu có), kiểm tra dữ liệu, tải ngữ cảnh từ PostgreSQL/API, làm giàu và chấm điểm rủi ro, chạy **AI Agent** (Groq + fallback xác định khi thiếu khóa), ra quyết định, cập nhật bản ghi/tạo ticket hoặc cảnh báo, ghi kiểm toán, gửi Telegram/Gmail độc lập và gọi `POST /api/automation/executions/:executionId/complete` để hoàn tất execution. Mọi workflow đều có nhánh **Error Trigger** riêng: chuẩn hóa lỗi → ghi `activity_logs` mức `error` → Telegram/Gmail lỗi → callback `failed`.

Bảng dưới đây được sinh trực tiếp từ [`backend/src/config/workflow-nodes.json`](backend/src/config/workflow-nodes.json) (nguồn do `make n8n-build` tạo), nên luôn khớp với 15 file JSON trong [`n8n/workflows/`](n8n/workflows/) và [`n8n/workflows/manifest.json`](n8n/workflows/manifest.json).

### 1. Cô lập & Phục hồi Ransomware — `ransomware-containment` (26 node thực thi · 5 sticky note · tổng 31)

**Kích hoạt:** `POST /webhook/mg-ransomware`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Cảnh báo Ransomware | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải cảnh báo | HTTP Request | Retry |
| 4 | 🧪 Làm giàu – Telemetry EDR | HTTP Request | Retry |
| 5 | 🧮 Chấm điểm rủi ro | Xử lý logic (Code) | — |
| 6 | 🤖 Phân tích AI Groq | AI Agent | Retry |
| 7 | Mô hình Groq — Phân tích rủi ro | Mô hình Groq | — |
| 8 | 🧩 Hợp nhất đánh giá AI | Xử lý logic (Code) | — |
| 9 | ⚠️ Rủi ro cao? | Rẽ nhánh điều kiện | — |
| 10 | 🚨 Mở sự cố P1 | HTTP Request | Retry |
| 11 | 🎫 Mở ticket chuẩn | HTTP Request | Retry |
| 12 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 📱 Gửi Telegram | Telegram | — |
| 14 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 15 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 16 | 🔒 Cô lập máy trạm (EDR) | HTTP Request | Retry |
| 17 | 🚫 Chặn máy chủ C2 | HTTP Request | Retry |
| 18 | ✅ Xác minh cô lập | HTTP Request | Retry |
| 19 | 📝 Cập nhật bản ghi | HTTP Request | Retry |
| 20 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 21 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 22 | Ghi chú — Tiếp nhận & Đánh giá | Ghi chú sticky | Sticky note màu vàng |
| 23 | Ghi chú — Phản hồi & Thông báo | Ghi chú sticky | Sticky note màu xanh lá |
| 24 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 25 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 26 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 27 | 📱 Gửi Telegram lỗi | Telegram | — |
| 28 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 29 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 30 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 31 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 2. Phân tích & Xử lý Phishing — `phishing-triage` (26 node thực thi · 5 sticky note · tổng 31)

**Kích hoạt:** `POST /webhook/mg-phishing`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Báo cáo Phishing | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải cảnh báo | HTTP Request | Retry |
| 4 | 🧪 Làm giàu – Sandbox | HTTP Request | Retry |
| 5 | 🧮 Chấm điểm rủi ro | Xử lý logic (Code) | — |
| 6 | 🤖 Phân tích AI Groq | AI Agent | Retry |
| 7 | Mô hình Groq — Phân tích rủi ro | Mô hình Groq | — |
| 8 | 🧩 Hợp nhất đánh giá AI | Xử lý logic (Code) | — |
| 9 | ⚠️ Rủi ro cao? | Rẽ nhánh điều kiện | — |
| 10 | 🚨 Mở sự cố P1 | HTTP Request | Retry |
| 11 | 🎫 Mở ticket chuẩn | HTTP Request | Retry |
| 12 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 📱 Gửi Telegram | Telegram | — |
| 14 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 15 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 16 | 🧹 Cách ly thư khớp | HTTP Request | Retry |
| 17 | 🔑 Thu hồi phiên & đặt lại mật khẩu | HTTP Request | Retry |
| 18 | ✅ Xác minh thu hồi danh tính | HTTP Request | Retry |
| 19 | 📝 Cập nhật bản ghi | HTTP Request | Retry |
| 20 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 21 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 22 | Ghi chú — Tiếp nhận & Đánh giá | Ghi chú sticky | Sticky note màu vàng |
| 23 | Ghi chú — Phản hồi & Thông báo | Ghi chú sticky | Sticky note màu xanh lá |
| 24 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 25 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 26 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 27 | 📱 Gửi Telegram lỗi | Telegram | — |
| 28 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 29 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 30 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 31 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 3. Leo thang SLA Lỗ hổng — `vulnerability-sla` (28 node thực thi · 5 sticky note · tổng 33)

**Kích hoạt:** `POST /webhook/mg-vulnerability` + cron `0 */6 * * *`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Lỗ hổng mới | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải lỗ hổng | HTTP Request | Retry |
| 4 | 📊 Làm giàu – EPSS/KEV | HTTP Request | Retry |
| 5 | 🧮 Chấm điểm rủi ro | Xử lý logic (Code) | — |
| 6 | 🤖 Phân tích AI Groq | AI Agent | Retry |
| 7 | Mô hình Groq — Phân tích rủi ro | Mô hình Groq | — |
| 8 | 🧩 Hợp nhất đánh giá AI | Xử lý logic (Code) | — |
| 9 | ⚠️ Rủi ro cao? | Rẽ nhánh điều kiện | — |
| 10 | 🚨 Mở sự cố vá lỗi | HTTP Request | Retry |
| 11 | 🎫 Mở ticket vá lỗi | HTTP Request | Retry |
| 12 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 📱 Gửi Telegram | Telegram | — |
| 14 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 15 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 16 | 📋 Tạo yêu cầu thay đổi | HTTP Request | Retry |
| 17 | 🛠️ Điều phối vá lỗi | HTTP Request | Retry |
| 18 | ✅ Xác minh bản vá | HTTP Request | Retry |
| 19 | 📝 Cập nhật bản ghi | HTTP Request | Retry |
| 20 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 21 | ⏰ Lịch mỗi 6 giờ | Lịch chạy tự động | Trigger |
| 22 | 🔎 Chọn lỗ hổng ưu tiên | HTTP Request | Retry |
| 23 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 24 | Ghi chú — Tiếp nhận & Đánh giá | Ghi chú sticky | Sticky note màu vàng |
| 25 | Ghi chú — Phản hồi & Thông báo | Ghi chú sticky | Sticky note màu xanh lá |
| 26 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 27 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 28 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 29 | 📱 Gửi Telegram lỗi | Telegram | — |
| 30 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 31 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 32 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 33 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 4. Bằng chứng Tuân thủ Liên tục — `compliance-evidence` (28 node thực thi · 5 sticky note · tổng 33)

**Kích hoạt:** `POST /webhook/mg-compliance` + cron `0 2 * * *`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Yêu cầu bằng chứng | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải kiểm soát | HTTP Request | Retry |
| 4 | 🗂️ Làm giàu – Bằng chứng danh tính | HTTP Request | Retry |
| 5 | 🧮 Chấm điểm rủi ro | Xử lý logic (Code) | — |
| 6 | 🤖 Phân tích AI Groq | AI Agent | Retry |
| 7 | Mô hình Groq — Phân tích rủi ro | Mô hình Groq | — |
| 8 | 🧩 Hợp nhất đánh giá AI | Xử lý logic (Code) | — |
| 9 | ⚠️ Rủi ro cao? | Rẽ nhánh điều kiện | — |
| 10 | 🚨 Mở sự cố thiếu kiểm soát | HTTP Request | Retry |
| 11 | 🎫 Mở nhiệm vụ bằng chứng | HTTP Request | Retry |
| 12 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 📱 Gửi Telegram | Telegram | — |
| 14 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 15 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 16 | 📦 Đóng gói bằng chứng | HTTP Request | Retry |
| 17 | 🔐 Lưu trữ bất biến | HTTP Request | Retry |
| 18 | ✅ Xác minh toàn vẹn | HTTP Request | Retry |
| 19 | 📝 Cập nhật bản ghi | HTTP Request | Retry |
| 20 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 21 | ⏰ Lịch hằng đêm 02:00 | Lịch chạy tự động | Trigger |
| 22 | 🔎 Chọn kiểm soát ưu tiên | HTTP Request | Retry |
| 23 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 24 | Ghi chú — Tiếp nhận & Đánh giá | Ghi chú sticky | Sticky note màu vàng |
| 25 | Ghi chú — Phản hồi & Thông báo | Ghi chú sticky | Sticky note màu xanh lá |
| 26 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 27 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 28 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 29 | 📱 Gửi Telegram lỗi | Telegram | — |
| 30 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 31 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 32 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 33 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 5. Phản hồi Gian lận Thương mại điện tử — `ecommerce-fraud-response` (23 node thực thi · 5 sticky note · tổng 28)

**Kích hoạt:** `POST /webhook/mg-ecommerce-fraud`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Cảnh báo gian lận đơn hàng | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải đơn hàng | HTTP Request | Retry |
| 4 | 🧮 Chấm điểm & Soạn cảnh báo | Xử lý logic (Code) | — |
| 5 | 🤖 Đánh giá AI Groq | AI Agent | Retry |
| 6 | Mô hình Groq — Gian lận | Mô hình Groq | — |
| 7 | 🧩 Hợp nhất AI & Chuẩn bị cảnh báo | Xử lý logic (Code) | — |
| 8 | ⚠️ Rủi ro cao? | Rẽ nhánh điều kiện | — |
| 9 | 🚫 Tự động hủy đơn hàng | HTTP Request | Retry |
| 10 | ✅ Xác nhận đơn hàng | HTTP Request | Retry |
| 11 | 🛡️ Tự động chặn IP | HTTP Request | Retry |
| 12 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 📱 Gửi Telegram | Telegram | — |
| 14 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 15 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 16 | 📝 Ghi nhận phản hồi | HTTP Request | Retry |
| 17 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 18 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 19 | Ghi chú — Đánh giá | Ghi chú sticky | Sticky note màu vàng |
| 20 | Ghi chú — Phản hồi | Ghi chú sticky | Sticky note màu xanh lá |
| 21 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 22 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 23 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 24 | 📱 Gửi Telegram lỗi | Telegram | — |
| 25 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 26 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 27 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 28 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 6. Giám sát Tấn công Trực tiếp & Cảnh báo Điện thoại — `live-attack-monitor` (28 node thực thi · 5 sticky note · tổng 33)

**Kích hoạt:** `POST /webhook/mg-attack-monitor` + cron `mỗi 5 phút`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | Webhook — Nhịp giám sát | Webhook kích hoạt | Trigger |
| 2 | ⏰ Lịch mỗi 5 phút | Lịch chạy tự động | Trigger |
| 3 | 🧭 Chuẩn hóa dữ liệu | Xử lý logic (Code) | — |
| 4 | 🗄️ Tải tấn công gần đây | HTTP Request | Retry |
| 5 | ✉️ Soạn tin cảnh báo | Xử lý logic (Code) | — |
| 6 | ❓ Có tấn công mới? | Rẽ nhánh điều kiện | — |
| 7 | 🛡️ Tự động chặn IP | HTTP Request | Retry |
| 8 | 🤖 Phân tích AI Groq | AI Agent | Retry |
| 9 | Mô hình Groq — Giám sát | Mô hình Groq | — |
| 10 | 🧩 Hợp nhất AI & Bản tin | Xử lý logic (Code) | — |
| 11 | 👥 Tải người nhận | HTTP Request | Retry |
| 12 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 14 | 📱 Gửi Telegram | Telegram | — |
| 15 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 16 | 🔔 Thông báo trong ứng dụng | HTTP Request | Retry |
| 17 | 🧾 Kiểm tra Telegram đã gửi | Xử lý logic (Code) | — |
| 18 | ✅ Telegram đã gửi? | Rẽ nhánh điều kiện | — |
| 19 | 📝 Đánh dấu đã gửi | HTTP Request | Retry |
| 20 | 📈 Tổng hợp số liệu | Xử lý logic (Code) | — |
| 21 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 22 | 😴 Không có tấn công mới | Điểm nối | — |
| 23 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 24 | Ghi chú — Quét & Tổng hợp | Ghi chú sticky | Sticky note màu vàng |
| 25 | Ghi chú — Cảnh báo & Ghi nhận | Ghi chú sticky | Sticky note màu xanh lá |
| 26 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 27 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 28 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 29 | 📱 Gửi Telegram lỗi | Telegram | — |
| 30 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 31 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 32 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 33 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 7. Chat AI phân tích SOC — `ai-chat-analyst` (29 node thực thi · 5 sticky note · tổng 34)

**Kích hoạt:** `POST /webhook/mg-ai-chat`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 💬 Webhook Chat AI | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra câu hỏi | Xử lý logic (Code) | — |
| 3 | 🛡️ Kiểm tra an toàn (Guardrails) | Xử lý logic (Code) | — |
| 4 | ⛔ Prompt bị chặn? | Rẽ nhánh điều kiện | — |
| 5 | 🚫 Trả lời từ chối | n8n-nodes-base.respondToWebhook | — |
| 6 | 🗄️ Tải ngữ cảnh SOC (PostgreSQL) | PostgreSQL | Retry |
| 7 | 🧩 Chuẩn hóa ngữ cảnh & Ý định | Xử lý logic (Code) | — |
| 8 | 📝 Dựng Prompt hệ thống | Xử lý logic (Code) | — |
| 9 | 🔑 Groq sẵn sàng? | Rẽ nhánh điều kiện | — |
| 10 | 🤖 Chuyên gia AI Groq | AI Agent | Retry |
| 11 | 🧠 Mô hình Groq (gpt-oss-120b) | Mô hình Groq | — |
| 12 | 🔑 OpenAI sẵn sàng? | Rẽ nhánh điều kiện | — |
| 13 | 🌐 Gọi OpenAI API | HTTP Request | Retry |
| 14 | 🔑 Gemini sẵn sàng? | Rẽ nhánh điều kiện | — |
| 15 | 🌐 Gọi Gemini API | HTTP Request | Retry |
| 16 | 🧮 Tổng hợp dự phòng từ Database | Xử lý logic (Code) | — |
| 17 | 🧩 Hợp nhất & Kiểm duyệt phản hồi | Xử lý logic (Code) | — |
| 18 | 📨 Ghi ai_audit_logs (PostgreSQL) | PostgreSQL | Retry |
| 19 | 📎 Chốt phản hồi & mã kiểm toán | Xử lý logic (Code) | — |
| 20 | 🚨 Ý định nguy hiểm? | Rẽ nhánh điều kiện | — |
| 21 | 📱 Thông báo Telegram trực ban | Telegram | — |
| 22 | 🏁 Ghi nhận hoàn tất (API) | HTTP Request | — |
| 23 | 📤 Trả lời Chat (JSON) | n8n-nodes-base.respondToWebhook | — |
| 24 | Ghi chú — Tổng quan Chat AI | Ghi chú sticky | Sticky note màu xanh dương |
| 25 | Ghi chú — Kiểm soát & Ngữ cảnh | Ghi chú sticky | Sticky note màu vàng |
| 26 | Ghi chú — LLM & Kiểm toán | Ghi chú sticky | Sticky note màu xanh lá |
| 27 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 28 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 29 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 30 | 📱 Gửi Telegram lỗi | Telegram | — |
| 31 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 32 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 33 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 34 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 8. AI Incident Summarizer — `ai-incident-summarizer` (28 node thực thi · 5 sticky note · tổng 33)

**Kích hoạt:** `POST /webhook/mg-ai-summarizer`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Webhook Tóm tắt Sự cố | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải sự cố & bằng chứng (PostgreSQL) | PostgreSQL | Retry |
| 4 | 🧠 Phân tích ngữ cảnh sự cố | Xử lý logic (Code) | — |
| 5 | 📝 Dựng Prompt tóm tắt sự cố | Xử lý logic (Code) | — |
| 6 | 🔑 Groq sẵn sàng? | Rẽ nhánh điều kiện | — |
| 7 | 🤖 Groq AI — Tóm tắt sự cố | AI Agent | Retry |
| 8 | 🧠 Mô hình Groq — Sự cố | Mô hình Groq | — |
| 9 | 🔑 OpenAI sẵn sàng? | Rẽ nhánh điều kiện | — |
| 10 | 🌐 Gọi OpenAI — Tóm tắt | HTTP Request | Retry |
| 11 | 🔑 Gemini sẵn sàng? | Rẽ nhánh điều kiện | — |
| 12 | 🌐 Gọi Gemini — Tóm tắt | HTTP Request | Retry |
| 13 | 🧮 Tóm tắt dự phòng từ Database | Xử lý logic (Code) | — |
| 14 | 🧩 Hợp nhất & Kiểm duyệt bản tóm tắt | Xử lý logic (Code) | — |
| 15 | 📨 Ghi ai_audit_logs (PostgreSQL) | PostgreSQL | Retry |
| 16 | 📎 Chốt bản tóm tắt & mã kiểm toán | Xử lý logic (Code) | — |
| 17 | 🚨 Cần thông báo SOC? | Rẽ nhánh điều kiện | — |
| 18 | 📱 Gửi Telegram trực ban | Telegram | — |
| 19 | 📧 Gửi Gmail báo cáo | Gmail (SMTP) | — |
| 20 | 🔔 Tạo thông báo trong ứng dụng | HTTP Request | Retry |
| 21 | 🏁 Ghi nhận hoàn tất (API) | HTTP Request | — |
| 22 | 📤 Trả lời bản tóm tắt (JSON) | n8n-nodes-base.respondToWebhook | — |
| 23 | Ghi chú — Tổng quan Incident Summarizer | Ghi chú sticky | Sticky note màu xanh dương |
| 24 | Ghi chú — Ngữ cảnh & Tóm tắt | Ghi chú sticky | Sticky note màu vàng |
| 25 | Ghi chú — LLM & Thông báo | Ghi chú sticky | Sticky note màu xanh lá |
| 26 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 27 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 28 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 29 | 📱 Gửi Telegram lỗi | Telegram | — |
| 30 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 31 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 32 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 33 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 9. Phát hiện tấn công danh tính — `identity-attack` (29 node thực thi · 5 sticky note · tổng 34)

**Kích hoạt:** `POST /webhook/mg-identity-attack`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 01 · Tiếp nhận sự kiện | Webhook kích hoạt | Trigger |
| 2 | 02 · Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 03 · Chuẩn hóa sự kiện | Xử lý logic (Code) | — |
| 4 | 04 · API MedicareGuard — Lịch sử đăng nhập | HTTP Request | Retry |
| 5 | 05 · Lọc đăng nhập thất bại | Xử lý logic (Code) | — |
| 6 | 06 · Phát hiện dò mật khẩu | Xử lý logic (Code) | — |
| 7 | 07 · Phát hiện đăng nhập bất thường | Xử lý logic (Code) | — |
| 8 | 08 · Phát hiện truy cập vượt quyền | Xử lý logic (Code) | — |
| 9 | 09 · Tính điểm rủi ro | Xử lý logic (Code) | — |
| 10 | 10 · Kiểm tra ngưỡng rủi ro | Rẽ nhánh điều kiện | — |
| 11 | 11 · Groq AI — Phân tích danh tính | AI Agent | Retry |
| 12 | Mô hình Groq | Mô hình Groq | — |
| 13 | 12 · Ánh xạ MITRE ATT&CK | Xử lý logic (Code) | — |
| 14 | 13 · API MedicareGuard — Lưu bằng chứng | HTTP Request | Retry |
| 15 | 14 · API MedicareGuard — Tạo cảnh báo SOC | HTTP Request | Retry |
| 16 | Telegram đã cấu hình? | Rẽ nhánh điều kiện | — |
| 17 | 15 · Gửi thông báo Telegram | Telegram | — |
| 18 | Ghi nhận yêu cầu duyệt | HTTP Request | Retry |
| 19 | 16 · Chờ quản trị viên duyệt | n8n-nodes-base.wait | — |
| 20 | Kiểm tra quyết định duyệt | HTTP Request | Retry |
| 21 | Chưa có quyết định? | Rẽ nhánh điều kiện | — |
| 22 | 17 · API MedicareGuard — Ghi nhật ký kiểm toán | HTTP Request | — |
| 23 | 18 · Hoàn tất thực thi | HTTP Request | — |
| 24 | Ghi chú — Phát hiện tấn công danh tính | Ghi chú sticky | Sticky note màu xanh dương |
| 25 | Ghi chú — Phát hiện & Chấm điểm | Ghi chú sticky | Sticky note màu vàng |
| 26 | Ghi chú — AI, Cảnh báo & Duyệt | Ghi chú sticky | Sticky note màu xanh lá |
| 27 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 28 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 29 | 🗄️ Ghi log lỗi (activity_logs) | HTTP Request | Retry |
| 30 | 📱 Gửi Telegram lỗi | Telegram | — |
| 31 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 32 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 33 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 34 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 10. Phát hiện Di chuyển Bất khả thi — `impossible-travel` (31 node thực thi · 5 sticky note · tổng 36)

**Kích hoạt:** `POST /webhook/mg-impossible-travel`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 01 · Webhook đăng nhập thành công | Webhook kích hoạt | Trigger |
| 2 | 02 · Kiểm tra dữ liệu đăng nhập | Xử lý logic (Code) | — |
| 3 | 03 · Chuẩn hóa sự kiện đăng nhập | Xử lý logic (Code) | — |
| 4 | 04 · Xác minh yêu cầu nội bộ | Rẽ nhánh điều kiện | — |
| 5 | 05 · Tải phiên đăng nhập gần đây | HTTP Request | Retry |
| 6 | 06 · Có lịch sử phiên? | Rẽ nhánh điều kiện | — |
| 7 | 07 · Chọn chế độ GeoIP | Rẽ nhánh điều kiện | — |
| 8 | 08 · Tạo vị trí giả lập | Xử lý logic (Code) | — |
| 9 | 09 · Tra cứu vị trí IP trực tiếp | HTTP Request | Retry |
| 10 | 10 · Chuẩn hóa kết quả GeoIP | Xử lý logic (Code) | — |
| 11 | 11 · So sánh vị trí đăng nhập | Xử lý logic (Code) | — |
| 12 | 12 · Tính khoảng cách di chuyển | Xử lý logic (Code) | — |
| 13 | 13 · Tính vận tốc di chuyển | Xử lý logic (Code) | — |
| 14 | 14 · Phát hiện di chuyển bất khả thi? | Rẽ nhánh điều kiện | — |
| 15 | 15 · Phân tích dấu vân tay thiết bị | Xử lý logic (Code) | — |
| 16 | 16 · Kiểm tra uy tín IP | HTTP Request | Retry |
| 17 | 17 · Tổng hợp tín hiệu rủi ro | Xử lý logic (Code) | — |
| 18 | 18 · Chấm điểm nguy cơ tài khoản | Xử lý logic (Code) | — |
| 19 | 19 · Chuyên gia AI phân tích danh tính | AI Agent | Retry |
| 20 | 20 · Mô hình chat Groq | Mô hình Groq | — |
| 21 | 21 · Lưu cảnh báo lên MedicareGuard | HTTP Request | Retry |
| 22 | 21 · Gửi cảnh báo Telegram | Telegram | — |
| 23 | 22 · Chờ quản trị viên duyệt | n8n-nodes-base.wait | — |
| 24 | 22 · Yêu cầu thu hồi phiên đáng ngờ | HTTP Request | Retry |
| 25 | 23 · Hoàn tất thực thi (API) | HTTP Request | — |
| 26 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 27 | Ghi chú — Phân tích đăng nhập | Ghi chú sticky | Sticky note màu vàng |
| 28 | Ghi chú — Cảnh báo & phê duyệt | Ghi chú sticky | Sticky note màu xanh lá |
| 29 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 30 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 31 | 🗄️ Ghi log lỗi (activity_logs) | HTTP Request | Retry |
| 32 | 📱 Gửi Telegram lỗi | Telegram | — |
| 33 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 34 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 35 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 36 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 11. Xác nhận Gian lận & Chặn IP — `fraud-confirmed-response` (20 node thực thi · 5 sticky note · tổng 25)

**Kích hoạt:** `POST /webhook/mg-fraud-confirmed`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Admin xác nhận gian lận | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải đơn hàng | HTTP Request | Retry |
| 4 | ✉️ Soạn tin xác nhận | Xử lý logic (Code) | — |
| 5 | 🤖 Đánh giá AI Groq | AI Agent | Retry |
| 6 | Mô hình Groq — Xác nhận gian lận | Mô hình Groq | — |
| 7 | 🧩 Hợp nhất AI & Tin xác nhận | Xử lý logic (Code) | — |
| 8 | 🚫 Chặn IP an toàn | HTTP Request | Retry |
| 9 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 10 | 📱 Gửi Telegram | Telegram | — |
| 11 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 12 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 13 | 📝 Ghi nhận phản hồi | HTTP Request | Retry |
| 14 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 15 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 16 | Ghi chú — Đánh giá & Chặn IP | Ghi chú sticky | Sticky note màu vàng |
| 17 | Ghi chú — Thông báo & Ghi nhận | Ghi chú sticky | Sticky note màu xanh lá |
| 18 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 19 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 20 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 21 | 📱 Gửi Telegram lỗi | Telegram | — |
| 22 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 23 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 24 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 25 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 12. Thông báo Chặn IP Tự động — `mg-block-ip` (20 node thực thi · 5 sticky note · tổng 25)

**Kích hoạt:** `POST /webhook/mg-block-ip`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 IP bị chặn | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tra cứu lịch sử IP (PostgreSQL) | PostgreSQL | Retry |
| 4 | 🧮 Phân tích bối cảnh IP | Xử lý logic (Code) | — |
| 5 | 🤖 Phân tích AI Groq | AI Agent | Retry |
| 6 | Mô hình Groq — Chặn IP | Mô hình Groq | — |
| 7 | 🧩 Hợp nhất AI & Soạn thông báo | Xử lý logic (Code) | — |
| 8 | 📱 Telegram sẵn sàng? | Rẽ nhánh điều kiện | — |
| 9 | 📱 Gửi Telegram | Telegram | — |
| 10 | 📧 Gmail sẵn sàng? | Rẽ nhánh điều kiện | — |
| 11 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 12 | 🔔 Thông báo trong ứng dụng | HTTP Request | Retry |
| 13 | 🧾 Ghi kiểm toán chặn IP | HTTP Request | — |
| 14 | 🏁 Kết thúc phiên chạy | HTTP Request | — |
| 15 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 16 | Ghi chú — Phân tích & Thông báo | Ghi chú sticky | Sticky note màu vàng |
| 17 | Ghi chú — Thông báo & Hoàn tất | Ghi chú sticky | Sticky note màu xanh lá |
| 18 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 19 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 20 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 21 | 📱 Gửi Telegram lỗi | Telegram | — |
| 22 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 23 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 24 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 25 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 13. AI Agent Phân loại Sự cố — `incident-triage-agent` (27 node thực thi · 5 sticky note · tổng 32)

**Kích hoạt:** `POST /webhook/mg-incident-triage`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Sự cố cần phân loại | Webhook kích hoạt | Trigger |
| 2 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 3 | 🗄️ Tải sự cố (PostgreSQL) | PostgreSQL | Retry |
| 4 | 🚨 Tải cảnh báo liên quan | PostgreSQL | Retry |
| 5 | 🏥 Tải tài sản & chủ sở hữu | PostgreSQL | Retry |
| 6 | 🧠 Tải threat intel & MITRE | PostgreSQL | Retry |
| 7 | 🧮 Tổng hợp ngữ cảnh & chỉ số rủi ro | Xử lý logic (Code) | — |
| 8 | 🤖 AI Agent Phân loại Sự cố | AI Agent | Retry |
| 9 | Mô hình Groq — Triage | Mô hình Groq | — |
| 10 | 🛠️ Công cụ MITRE ATT&CK | Công cụ HTTP cho AI Agent | Retry |
| 11 | 🛠️ Công cụ Rủi ro Tài sản | Công cụ HTTP cho AI Agent | Retry |
| 12 | 🧩 Hợp nhất Phân loại AI & Fallback | Xử lý logic (Code) | — |
| 13 | 🚨 P1/P2 ưu tiên xử lý? | Rẽ nhánh điều kiện | — |
| 14 | 📝 Cập nhật sự cố (ưu tiên) | HTTP Request | Retry |
| 15 | 🎫 Tạo ticket khẩn cấp | HTTP Request | Retry |
| 16 | 🎫 Tạo ticket theo dõi | HTTP Request | Retry |
| 17 | 🚀 Điều phối workflow chuyên biệt | HTTP Request | Retry |
| 18 | 🧾 Ghi kiểm toán & activity log | HTTP Request | — |
| 19 | 📱 Gửi Telegram trực ban | Telegram | — |
| 20 | 📧 Gửi Gmail (SMTP) | Gmail (SMTP) | — |
| 21 | 🏁 Hoàn tất thực thi (API) | HTTP Request | — |
| 22 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 23 | Ghi chú — Phân loại | Ghi chú sticky | Sticky note màu vàng |
| 24 | Ghi chú — Điều phối | Ghi chú sticky | Sticky note màu xanh lá |
| 25 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 26 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 27 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 28 | 📱 Gửi Telegram lỗi | Telegram | — |
| 29 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 30 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 31 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 32 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 14. AI Agent Săn tìm Mối đe dọa — `threat-hunt-agent` (26 node thực thi · 5 sticky note · tổng 31)

**Kích hoạt:** `POST /webhook/mg-threat-hunt` + cron `0 * * * *`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Yêu cầu săn tìm | Webhook kích hoạt | Trigger |
| 2 | ⏰ Lịch săn tìm mỗi giờ | Lịch chạy tự động | Trigger |
| 3 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 4 | 🧭 Tải IOC & mối đe dọa mới | PostgreSQL | Retry |
| 5 | 🚨 Tải cảnh báo liên quan | PostgreSQL | Retry |
| 6 | 🧮 Tổng hợp giả thuyết Hunt | Xử lý logic (Code) | — |
| 7 | 🤖 AI Agent Săn tìm Mối đe dọa | AI Agent | Retry |
| 8 | Mô hình Groq — Threat Hunt | Mô hình Groq | — |
| 9 | 🛠️ Công cụ MITRE ATT&CK | Công cụ HTTP cho AI Agent | Retry |
| 10 | 🧩 Hợp nhất Giả thuyết AI & Fallback | Xử lý logic (Code) | — |
| 11 | 🔎 Chạy truy vấn Hunt (PostgreSQL) | PostgreSQL | Retry |
| 12 | 📊 Phân tích Kết quả Hunt | Xử lý logic (Code) | — |
| 13 | 🚨 Có dấu hiệu bất thường? | Rẽ nhánh điều kiện | — |
| 14 | 📣 Tạo cảnh báo SOC | HTTP Request | Retry |
| 15 | 🗂️ Tạo sự cố săn tìm | HTTP Request | Retry |
| 16 | ✅ Không phát hiện bất thường | Điểm nối | — |
| 17 | 🧾 Ghi kiểm toán hunt | HTTP Request | — |
| 18 | 📱 Gửi digest Telegram | Telegram | — |
| 19 | 📧 Gửi digest Gmail (SMTP) | Gmail (SMTP) | — |
| 20 | 🏁 Hoàn tất thực thi (API) | HTTP Request | — |
| 21 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 22 | Ghi chú — Giả thuyết & Truy vấn | Ghi chú sticky | Sticky note màu vàng |
| 23 | Ghi chú — Phát hiện & Digest | Ghi chú sticky | Sticky note màu xanh lá |
| 24 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 25 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 26 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 27 | 📱 Gửi Telegram lỗi | Telegram | — |
| 28 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 29 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 30 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 31 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |

### 15. AI Agent Kiểm toán Tuân thủ — `compliance-ai-audit` (25 node thực thi · 5 sticky note · tổng 30)

**Kích hoạt:** `POST /webhook/mg-compliance-audit` + cron `0 1 * * *`

| # | Node | Loại | Ghi chú |
| --- | --- | --- | --- |
| 1 | 📥 Kiểm toán tuân thủ | Webhook kích hoạt | Trigger |
| 2 | ⏰ Lịch kiểm toán hằng đêm | Lịch chạy tự động | Trigger |
| 3 | 🔍 Kiểm tra dữ liệu | Xử lý logic (Code) | — |
| 4 | 🗄️ Tải kiểm soát HIPAA/NIST/ISO | PostgreSQL | Retry |
| 5 | 📎 Tải bằng chứng & sự kiện | PostgreSQL | Retry |
| 6 | 📜 Tải nhật ký hoạt động | PostgreSQL | Retry |
| 7 | 🧮 Phân tích khoảng trống & điểm | Xử lý logic (Code) | — |
| 8 | 🤖 AI Agent Kiểm toán Tuân thủ | AI Agent | Retry |
| 9 | Mô hình Groq — Compliance Audit | Mô hình Groq | — |
| 10 | 🛠️ Công cụ Tra cứu Kiểm soát | Công cụ HTTP cho AI Agent | Retry |
| 11 | 🧩 Hợp nhất Đánh giá AI & Fallback | Xử lý logic (Code) | — |
| 12 | ⚠️ Có khoảng trống ưu tiên? | Rẽ nhánh điều kiện | — |
| 13 | 📊 Cập nhật điểm kiểm soát (PostgreSQL) | PostgreSQL | Retry |
| 14 | 🎫 Tạo ticket khắc phục | HTTP Request | Retry |
| 15 | ✅ Không có khoảng trống mới | Điểm nối | — |
| 16 | 📄 Ghi báo cáo kiểm toán | HTTP Request | — |
| 17 | 📱 Gửi Telegram GRC | Telegram | — |
| 18 | 📧 Gửi Gmail báo cáo (SMTP) | Gmail (SMTP) | — |
| 19 | 🏁 Hoàn tất thực thi (API) | HTTP Request | — |
| 20 | Ghi chú — Tổng quan | Ghi chú sticky | Sticky note màu xanh dương |
| 21 | Ghi chú — Đánh giá khoảng trống | Ghi chú sticky | Sticky note màu vàng |
| 22 | Ghi chú — Cập nhật & Báo cáo | Ghi chú sticky | Sticky note màu xanh lá |
| 23 | 🛑 Bắt lỗi thực thi | Bắt lỗi thực thi | Trigger |
| 24 | 🧾 Chuẩn hóa lỗi | Xử lý logic (Code) | — |
| 25 | 🗄️ Ghi log lỗi (activity_logs) | PostgreSQL | Retry |
| 26 | 📱 Gửi Telegram lỗi | Telegram | — |
| 27 | 📧 Gửi Gmail lỗi | Gmail (SMTP) | — |
| 28 | ✅ Hoàn tất lỗi (callback) | HTTP Request | — |
| 29 | Ghi chú — Xử lý lỗi | Ghi chú sticky | Sticky note màu đỏ |
| 30 | Ghi chú — Kiểm toán & giám sát | Ghi chú sticky | Sticky note màu xám |


## Database

`database/schema.sql` defines 54 tables and 5 analytics views, including:

- Identity and access: `users`, `roles`, `sessions`, `password_resets`
- Detection: `alerts`, `alert_comments`, `threats`, `indicators`, `vulnerabilities`
- Response: `incidents`, `incident_timeline`, `playbooks`, `playbook_steps`, `firewall_rules`
- Exposure: `assets`, `asset_vulnerabilities`, `network_flows`, `compliance_controls`
- Operations: `activity_logs`, `audit_logs`, `reports`, `report_schedules`, `integrations`, `settings`
- Commerce: `store_customers`, `store_products`, `store_coupons`, `store_carts`, `store_cart_items`, `store_orders`, `store_order_items`, `store_payments`, `store_reviews`, `store_security_events`
- AI Analyst: `ai_conversations`, `ai_messages`, `ai_feedback`, `ai_audit_logs` — lịch sử hội thoại, đánh giá 1–5 kèm nhận xét và nhật ký kiểm toán prompt hash/provider/model/latency/token usage

Views power the dashboard, severity mix, attack geography, top attackers and firewalls. Every operational table carries indexes for tenantless SOC-scale querying, and triggers maintain `updated_at` timestamps.

## Repository structure

```
.
├── backend/               Express API, services, middleware and scripts
│   ├── scripts/           migrate, seed, service-token, 94-check smoke, 21-check security, AI eval suites
│   └── src/
│       ├── config/        env, database, resource and automation registries
│       ├── middleware/    JWT authentication, RBAC and error handling
│       ├── routes/        auth, alerts, threats, assets, incidents, reports, AI, automation
│       └── services/      AI analyst, automation runtime and audit logging
├── database/schema.sql    54 tables, 5 views, indexes and triggers
├── frontend/              Next.js 15 App Router console (Sáng/Tối theme, 33 routes)
│   ├── app/(app)/         dashboard and all operational modules
│   ├── components/        shell, tables, charts, threat map, command palette
│   └── lib/               API client, auth, navigation and formatting
├── n8n/                   15 importable Vietnamese workflows + manifest + setup guide
├── nginx/                 reverse proxy for console, API and n8n
├── docs/screenshots/      Playwright captures of every module
├── docker-compose.yml     PostgreSQL, Mailpit, backend, frontend, n8n and nginx
└── Makefile               developer workflow
```

## Security notes

- JWTs expire after 12 hours by default; sessions are stored hashed and can be revoked.
- Passwords use bcrypt with configurable rounds; login and API routes are rate limited.
- Helmet, CORS allow-listing and parameterised SQL are enabled throughout.
- Activity and audit logs capture actor, resource, IP and user agent for every mutation.
- `.env` is ignored by Git; only `.env.example` is committed.
- n8n webhooks are optionally protected by a shared header token: set `MG_N8N_WEBHOOK_TOKEN` in both the backend and n8n environments; the backend then sends `Authorization: Bearer <token>` on every dispatch (`dispatchFraudWorkflow`, `dispatchFraudConfirmedWorkflow`, `maybeN8n`). Configure the corresponding Header Auth credential in n8n to enforce it. When unset, dispatch remains backward compatible.
- Before production: rotate `JWT_SECRET`, `N8N_ENCRYPTION_KEY`, database and n8n passwords, terminate TLS, and replace demo seeded credentials.
- The AI analyst auto-selects configured Groq/OpenAI/Gemini/Ollama providers, redacts secrets, blocks prompt injection, retries failed providers with a circuit breaker and always falls back to deterministic PostgreSQL-grounded responses. External API keys are optional; database fallback is clearly labelled and audit-logged.

## Testing

```bash
cd backend && npm test
```

```
Endpoints discovered: 609
Checks: 94/94 passed
```

Store security suite and AI tests:

```bash
cd backend && npm run test:security
cd backend && npm run test:ai
cd backend && npm run ai:eval
```

```
21/21 security checks passed.
19/19 AI unit tests passed.
AI eval: 20/20 passed (intent groundedness + citations + audit log)
```

Frontend:

```bash
cd frontend
npx tsc --noEmit
npm run build
```

Screenshots (requires Playwright + Chromium):

```bash
npm install
npx playwright install chromium
make screenshots
```

## Defense Demo, Database Transparency & 15-Workflow PDF

- **Vietnamese 15-Workflow PDF (20 pages A4):** [docs/MedicareGuard-SOC-15-Workflows.pdf](docs/MedicareGuard-SOC-15-Workflows.pdf) — regenerate with `node scripts/generate-workflow-pdf.mjs`.
- **5–10 Minute Demo Script:** [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) — pairs with the in-app **Demo Tour** button on the header bar.
- **Vietnam Timezone (UTC+7):** All UI timestamps and the console clock route through [`frontend/lib/time.ts`](frontend/lib/time.ts) locked to `Asia/Ho_Chi_Minh`.

### Database Storage Location (Live Proof)

| Component | Value |
|---|---|
| Engine | PostgreSQL 17 (`postgres:17-alpine`) |
| Container | `mg-postgres` (volume `pgdata`) |
| Host Binding | `127.0.0.1:5433` → container `5432` |
| Database | `medicareguard` |
| Schemas | `public` (SOC & Store tables), `n8n` (15 workflows / executions), `schema_migrations` |
| UI Proof Panel | `/settings` (**DB & API Proof** tab) and `/automation` |

Verify directly from terminal:

```bash
docker compose exec -T postgres psql -U medicare -d medicareguard -c "\dt public.*" -c "SELECT name, active FROM n8n.workflow_entity ORDER BY name;"
```

### Transparency & Core Endpoints

- `GET /api/health/db` — PostgreSQL connection & latency
- `GET /api/system/storage` — live database metadata, row counts, table sizes & n8n execution stats
- `GET /api/system/endpoints` — core endpoints list & total discovered Express routes
- `GET /api/automation/workflows/:id/database` — per-workflow DB read/write tables & backend API calls
- Swagger UI: `https://cham164.id.vn/api/docs`

## Roadmap

- [ ] Multi-tenant workspaces and per-tenant data isolation
- [ ] SAML/OIDC single sign-on and SCIM provisioning
- [ ] Sigma/YARA rule ingestion and detection-as-code
- [ ] Native EDR and SIEM connectors
- [ ] Live n8n execution streaming over WebSockets
- [ ] Immutable evidence store with object-lock retention

## License

Released under the [MIT License](LICENSE).
