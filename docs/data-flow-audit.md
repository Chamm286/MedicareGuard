# MedicareGuard Data Flow Audit

## Shared contract
- Frontend calls REST API at `/api/*` with JWT.
- Backend persists to PostgreSQL (`medicareguard`).
- n8n receives webhooks at `/webhook/mg-*` and calls back `/api/automation/executions/:id/complete`.
- Automation runs are recorded in `activity_logs`.

## Major flows
| UI action | Frontend API | Backend | n8n webhook | Database |
|---|---|---|---|---|
| Login | POST /auth/login | users/roles | - | users, sessions |
| Dashboard summary | GET /dashboard/summary | stats | - | alerts, incidents, assets |
| Run automation workflow | POST /automation/workflows/:id/run | automationRuntime | /webhook/mg-* | activity_logs, alerts/assets/etc. |
| Demo attack | POST /demo/attack | demo.js | /webhook/mg-ransomware or /webhook/mg-phishing | alerts, activity_logs |
| Store checkout | POST /store/checkout | store.js | /webhook/mg-ecommerce-fraud (high risk) | store_orders, store_payments, alerts |
| SePay payment | GET /store/orders/:id | store.js | SePay webhook -> /store/payments/sepay/webhook | store_orders, store_payments |
| AI chat | POST /ai/chat | ai.js -> AI provider | /webhook/mg-ai-chat (DB-backed analyst) | ai_conversations, ai_messages, alerts, incidents, assets, compliance |
| Firewall block | POST /firewall-rules or automation network-contain | firewall.js / automationRuntime | - | firewall_rules |
| Hunting hypothesis | POST /cases | generic CRUD | - | cases |

## n8n workflows
- ransomware-containment: /webhook/mg-ransomware
- phishing-triage: /webhook/mg-phishing
- vulnerability-sla: /webhook/mg-vulnerability + schedule `0 */6 * * *`
- compliance-evidence: /webhook/mg-compliance + schedule `0 2 * * *`
- ecommerce-fraud-response: /webhook/mg-ecommerce-fraud
- live-attack-monitor: /webhook/mg-attack-monitor + schedule `*/5 * * * *`
- ai-chat-analyst: /webhook/mg-ai-chat (queries PostgreSQL directly and returns grounded reply with Groq AI)
- identity-attack: /webhook/mg-identity-attack (Groq AI + MITRE ATT&CK + frontend approval)
- impossible-travel: /webhook/mg-impossible-travel (Groq AI + frontend approval)
- fraud-confirmed-response: /webhook/mg-fraud-confirmed (Groq AI + safe block-ip API + notifications)
- mg-block-ip: /webhook/mg-block-ip (triggered by backend after a firewall deny rule is created)

## Notes
- The console automation registry exposes all 11 response workflows (**202 executable nodes** total). AI chat is a separate n8n workflow for `/webhook/mg-ai-chat`.
- Auto-blocking rejects invalid/private/loopback/CGNAT/reserved IPs and optional allowlist entries, reuses enabled duplicate deny rules, updates linked alerts/audit/activity logs and dispatches `/webhook/mg-block-ip` once per new rule.
- All workflows include a Groq AI analysis node with graceful fallback when `GROQ_API_KEY` is not configured.
- High-risk automation actions are simulated in backend for demo safety.
- Real email delivery uses Mailpit by default; real SMTP/Telegram require credentials.
- Live monitor only marks `phoneNotifiedAt` after Telegram actually succeeds, so alerts retry every 5 minutes until a bot token is configured.
- AI chat tries n8n `mg-ai-chat` first, then OpenAI/Gemini when `OPENAI_API_KEY`/`GEMINI_API_KEY` is set, and finally the built-in database analyst. No frontend sample answers are used.
