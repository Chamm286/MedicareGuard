"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Play,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Workflow,
  X,
} from "lucide-react";
import { runAutomationWorkflow } from "@/lib/api";
import { formatDurationMs, formatVNTime } from "@/lib/time";
import { N8N_UI_URL } from "@/lib/n8n";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

const N8N = N8N_UI_URL;

type TourStep = {
  title: string;
  badge: string;
  description: string;
  links: { label: string; href: string }[];
  workflows: { id: string; label: string }[];
  runnable?: string;
  runLabel?: string;
};

const STEPS: TourStep[] = [
  {
    title: "Tổng quan & Hàng đợi cảnh báo",
    badge: "Bước 1 · Dashboard → Alerts",
    description:
      "Mở Trung tâm chỉ huy để theo dõi tư thế an ninh, bản đồ tấn công trực tiếp và đồng hồ SLA (giờ VN UTC+7). Sau đó chuyển sang Hàng đợi cảnh báo để chọn cảnh báo ưu tiên cao nhất.",
    links: [
      { label: "Mở Dashboard", href: "/dashboard" },
      { label: "Mở Hàng đợi cảnh báo", href: "/alerts" },
    ],
    workflows: [
      { id: "live-attack-monitor", label: "Giám sát tấn công trực tiếp" },
      { id: "ai-incident-summarizer", label: "AI Incident Summarizer" },
    ],
    runnable: "live-attack-monitor",
    runLabel: "Chạy Live Attack Monitor",
  },
  {
    title: "Chạy playbook Ransomware Containment",
    badge: "Bước 2 · Automation → Execution",
    description:
      "Tại trang Tự động hóa, chạy quy trình Cô lập & Phục hồi Ransomware. API gửi webhook tới n8n, ghi execution vào PostgreSQL và ghi nhận callback hoàn tất. Mở chi tiết workflow để theo dõi lịch sử execution.",
    links: [
      { label: "Mở Tự động hóa", href: "/automation" },
      { label: "Chi tiết Ransomware Containment", href: "/automation/ransomware-containment" },
    ],
    workflows: [{ id: "ransomware-containment", label: "Cô lập & Phục hồi Ransomware" }],
    runnable: "ransomware-containment",
    runLabel: "Chạy Ransomware Containment",
  },
  {
    title: "Kiểm chứng cảnh báo & sự cố",
    badge: "Bước 3 · Alert / Incident cập nhật",
    description:
      "Mở cảnh báo vừa được xử lý để xem panel Workflow liên quan, chạy playbook đề xuất và kiểm tra sự cố đã cập nhật trạng thái, dòng thời gian cùng liên kết execution n8n.",
    links: [
      { label: "Xem cảnh báo", href: "/alerts" },
      { label: "Xem sự cố", href: "/incidents" },
    ],
    workflows: [
      { id: "incident-triage-agent", label: "AI Agent Phân loại Sự cố" },
      { id: "ransomware-containment", label: "Cô lập & Phục hồi Ransomware" },
    ],
    runnable: "incident-triage-agent",
    runLabel: "Chạy Incident Triage Agent",
  },
  {
    title: "Hỏi Chuyên viên AI",
    badge: "Bước 4 · AI Analyst + Citations",
    description:
      "Đặt câu hỏi cho Chuyên viên AI, kiểm tra trích dẫn PostgreSQL có thể nhấp và panel Workflow đang phục vụ (ai-chat-analyst). Khi có executionId, mở trực tiếp execution trong n8n UI.",
    links: [
      { label: "Mở Chuyên viên AI", href: "/ai" },
      { label: "Workflow ai-chat-analyst", href: "/automation/ai-chat-analyst" },
    ],
    workflows: [{ id: "ai-chat-analyst", label: "Chat AI phân tích SOC" }],
    runnable: "ai-chat-analyst",
    runLabel: "Chạy AI Chat Analyst",
  },
  {
    title: "Đơn gian lận & chặn IP",
    badge: "Bước 5 · Store Admin → Fraud Confirmed",
    description:
      "Trong Quản trị cửa hàng, tìm đơn hàng gian lận (ban đầu Tạm giữ `on_hold`, sau đó n8n SOAR tự động hủy `cancelled` kèm ghi chú nếu rủi ro ≥50), xem cờ gian lận, chặn IP và kiểm tra quy tắc deny mới tại Chính sách tường lửa. Kích hoạt Fraud Confirmed nếu cần thông báo tự động.",
    links: [
      { label: "Quản trị cửa hàng", href: "/store/admin" },
      { label: "Chính sách tường lửa", href: "/firewall" },
    ],
    workflows: [
      { id: "ecommerce-fraud-response", label: "Phản hồi Gian lận TMĐT" },
      { id: "fraud-confirmed-response", label: "Xác nhận Gian lận & Chặn IP" },
      { id: "mg-block-ip", label: "Thông báo Chặn IP" },
    ],
    runnable: "ecommerce-fraud-response",
    runLabel: "Chạy E-commerce Fraud Response",
  },
];

export function DemoTour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<any>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open) setRunResult(null);
  }, [open, step]);

  if (!open) return null;
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  const runWorkflow = async () => {
    if (!current.runnable) return;
    setRunning(true);
    try {
      const response = await runAutomationWorkflow(current.runnable);
      setRunResult(response.data);
    } catch (error) {
      setRunResult({ error: error instanceof Error ? error.message : "Không thể khởi chạy quy trình" });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex justify-end bg-slate-950/65 backdrop-blur-sm" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-white/10 bg-surface-900/95 text-slate-200 shadow-2xl backdrop-blur-2xl"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Demo Tour MedicareGuard SOC"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-cyan-300">Hệ thống An ninh Y tế Quốc gia</p>
            <h2 className="mt-1 font-display text-lg font-semibold text-white">Demo Tour · 5 bước trình diễn SOC</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">Luồng demo end-to-end từ phát hiện, tự động hóa n8n, AI Analyst đến chặn gian lận cửa hàng.</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white" aria-label="Đóng Demo Tour">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 border-b border-white/[0.06] px-5 py-3">
          {STEPS.map((item, index) => (
            <button
              key={item.title}
              onClick={() => setStep(index)}
              className={cn(
                "h-1.5 flex-1 rounded-full transition",
                index === step ? "bg-gradient-to-r from-brand-500 to-cyan-400" : index < step ? "bg-emerald-500/60" : "bg-white/[0.08]",
              )}
              aria-label={`Chuyển tới bước ${index + 1}`}
              title={item.badge}
            />
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-400/25 bg-brand-500/10 px-2.5 py-1 text-[10px] font-semibold text-brand-200">
              <Sparkles className="h-3 w-3" /> {current.badge}
            </span>
            <h3 className="mt-3 font-display text-xl font-semibold text-white">{current.title}</h3>
            <p className="mt-2 text-[12px] leading-relaxed text-slate-400">{current.description}</p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {current.links.map((link) => (
              <Link key={link.href} href={link.href} onClick={onClose} className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 py-2.5 text-[11px] font-medium text-slate-200 transition hover:border-brand-400/35 hover:bg-brand-500/[0.08] hover:text-white">
                {link.label}
                <ArrowRight className="h-3.5 w-3.5 text-brand-300" />
              </Link>
            ))}
          </div>

          {current.workflows.length > 0 && (
            <div>
              <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Workflow & n8n UI</p>
              <div className="space-y-2">
                {current.workflows.map((workflow) => (
                  <div key={workflow.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-300"><Workflow className="h-3.5 w-3.5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-medium text-slate-200">{workflow.label}</p>
                      <p className="truncate font-mono text-[8.5px] text-slate-500">{workflow.id}</p>
                    </div>
                    <Link href={`/automation/${workflow.id}`} onClick={onClose} className="rounded-lg border border-white/[0.08] px-2 py-1 text-[9px] text-slate-300 transition hover:border-brand-400/30 hover:text-brand-200">
                      Chi tiết
                    </Link>
                    <a href={`${N8N}/workflow/${workflow.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-2 py-1 text-[9px] font-medium text-cyan-200 transition hover:bg-cyan-500/20">
                      n8n UI <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {current.runnable && (
            <div className="rounded-2xl border border-brand-400/20 bg-gradient-to-br from-brand-500/[0.1] to-cyan-500/[0.04] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold text-white">Chạy thử ngay trong tour</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">Gửi webhook thật tới n8n và ghi execution vào cơ sở dữ liệu SOC.</p>
                </div>
                <Button variant="primary" size="sm" icon={Play} loading={running} onClick={runWorkflow}>{current.runLabel || `Chạy ${current.runnable}`}</Button>
              </div>
              {runResult && (
                <div className={cn("mt-3 rounded-xl border p-3 text-[10px]", runResult.error ? "border-red-400/25 bg-red-500/10 text-red-200" : "border-emerald-400/25 bg-emerald-500/10 text-emerald-200")}>
                  {runResult.error ? (
                    <p>{runResult.error}</p>
                  ) : (
                    <div className="space-y-1">
                      <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 className="h-3 w-3" /> Đã gửi tới n8n · trạng thái {runResult.status} · {formatDurationMs(runResult.durationMs)}</p>
                      <p className="font-mono text-[9px] text-slate-300">executionId: {runResult.executionId} · {formatVNTime(runResult.startedAt || new Date())} UTC+7</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Link href={`/automation/${runResult.workflowId}`} onClick={onClose} className="underline decoration-dotted">Xem lịch sử execution</Link>
                        <a href={runResult.n8nUrl || `${N8N}/workflow/${runResult.workflowId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline decoration-dotted">Mở n8n UI <ExternalLink className="h-2.5 w-2.5" /></a>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-amber-400/15 bg-amber-500/[0.04] p-3.5 text-[10px] leading-relaxed text-amber-100/75">
            <p className="flex items-center gap-1.5 font-semibold text-amber-200"><ShieldAlert className="h-3.5 w-3.5" /> Ghi chú trình diễn</p>
            <p className="mt-1">Mọi workflow đều có nhánh xử lý lỗi, ghi activity_logs, callback complete và fallback deterministic khi Groq chưa khả dụng. Cửa hàng demo dùng thanh toán mô phỏng.</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/[0.07] bg-black/20 px-5 py-3.5">
          <Button variant="ghost" size="sm" icon={ArrowLeft} disabled={step === 0} onClick={() => setStep((value) => Math.max(0, value - 1))}>Quay lại</Button>
          <span className="font-mono text-[9px] text-slate-500">{step + 1} / {STEPS.length}</span>
          {last ? (
            <Button variant="primary" size="sm" onClick={onClose}>Hoàn tất tour</Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => setStep((value) => Math.min(STEPS.length - 1, value + 1))}>
              Bước tiếp theo <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DemoTourButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex h-9 items-center gap-2 rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-2.5 text-[10px] font-semibold text-cyan-200 transition hover:border-cyan-300/50 hover:bg-cyan-500/20"
      title="Mở Demo Tour 5 bước"
    >
      {false ? <Loader2 className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">Demo Tour</span>
    </button>
  );
}

export { ShoppingBag, Bot };
