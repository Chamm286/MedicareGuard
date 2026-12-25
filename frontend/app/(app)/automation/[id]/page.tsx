"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Bell,
  Bot,
  CheckCircle2,
  Clock,
  Code2,
  Cpu,
  Database,
  ExternalLink,
  GitBranch,
  Globe2,
  Layers,
  ListTree,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  StickyNote,
  Timer,
  Webhook,
  Workflow,
  XCircle,
  Zap,
} from "lucide-react";
import {
  runAutomationWorkflow,
  useApi,
  type AutomationRunResponse,
  type AutomationWorkflowDetailResponse,
  type AutomationWorkflowExecutionsResponse,
  type WorkflowDatabaseResponse,
  type WorkflowExecution,
  type WorkflowNode,
} from "@/lib/api";
import { cn, formatDate, relativeTime, titleCase } from "@/lib/utils";
import { useToast } from "@/components/toast";
import { Badge, Button, Card, ErrorState, PageHeader, Skeleton } from "@/components/ui";

const N8N = "https://n8n.cham164.id.vn";

const STATUS_TONE: Record<string, string> = {
  success: "low",
  dispatched: "low",
  queued: "warning",
  failed: "critical",
  running: "info",
  awaiting_approval: "warning",
  approval_approved: "low",
  approval_rejected: "neutral",
  approval_expired: "neutral",
};

const STATUS_LABEL: Record<string, string> = {
  success: "Thành công",
  dispatched: "Đã điều phối",
  queued: "Đang xếp hàng",
  failed: "Thất bại",
  running: "Đang chạy",
  awaiting_approval: "Chờ duyệt",
  approval_approved: "Đã duyệt",
  approval_rejected: "Đã từ chối",
  approval_expired: "Hết hạn duyệt",
};

const statusLabel = (status: string) => STATUS_LABEL[status] || titleCase(status || "—");

const nodeIcon = (node: any) => {
  if (node.sticky) return StickyNote;
  const type = String(node.type || "").toLowerCase();
  const label = String(node.typeLabel || "").toLowerCase();
  if (type.includes("webhook")) return Webhook;
  if (type.includes("agent")) return Bot;
  if (type.includes("lmchat") || type.includes("openai") || label.includes("groq")) return Cpu;
  if (type.includes("postgres") || label.includes("postgres")) return Database;
  if (type.includes("code") || label.includes("code")) return Code2;
  if (type.includes("http")) return Globe2;
  if (type.includes("if") || type.includes("switch")) return GitBranch;
  if (type.includes("telegram") || type.includes("gmail") || type.includes("email")) return Bell;
  if (type.includes("wait") || type.includes("schedule")) return Timer;
  return Activity;
};

const executionUrl = (workflowId: string, executionId?: string | null) =>
  executionId ? `${N8N}/workflow/${workflowId}/executions/${encodeURIComponent(executionId)}` : null;

export default function AutomationWorkflowDetailPage() {
  const { id } = useParams<{ id: string }>();
  const workflowId = String(id || "");
  const { success, error: toastError } = useToast();
  const detail = useApi<AutomationWorkflowDetailResponse>(`/automation/workflows/${workflowId}`, { refreshInterval: 15000 });
  const history = useApi<AutomationWorkflowExecutionsResponse>(`/automation/workflows/${workflowId}/executions?limit=25`, { refreshInterval: 10000 });
  const storage = useApi<WorkflowDatabaseResponse>(`/automation/workflows/${workflowId}/database`, { refreshInterval: 30000 });
  const dbInfo = storage.data?.data;
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<AutomationRunResponse["data"] | null>(null);
  const [nodeFilter, setNodeFilter] = useState<"all" | "executable" | "sticky" | "error">("all");

  const workflow = detail.data?.data;
  const executions = useMemo<WorkflowExecution[]>(
    () => history.data?.data || workflow?.executions || [],
    [history.data, workflow],
  );
  const nodes = useMemo<WorkflowNode[]>(() => workflow?.nodes || [], [workflow]);
  const executableNodes = nodes.filter((node) => !node.sticky);
  const stickyNodes = nodes.filter((node) => node.sticky);
  const errorNodes = executableNodes.filter((node) => /error|telegram|gmail|activity|audit|callback/i.test(`${node.name} ${node.type}`));
  const visibleNodes = nodeFilter === "sticky" ? stickyNodes : nodeFilter === "error" ? errorNodes : executableNodes;

  const runWorkflow = async () => {
    setRunning(true);
    try {
      const response = await runAutomationWorkflow(workflowId);
      setLastRun(response.data);
      if (response.data?.dispatched) success("Đã gửi quy trình tới n8n", `${workflow?.name || workflowId} đang thực thi.`);
      else toastError("Không thể kết nối n8n", "Lần chạy đã được ghi nhận và xếp hàng chờ xử lý.");
      detail.refetch();
      history.refetch();
    } catch (err) {
      toastError("Không thể khởi chạy quy trình", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setRunning(false);
    }
  };

  if (detail.loading && !workflow) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-48 rounded-2xl" />
        <div className="grid gap-4 xl:grid-cols-3">
          <Skeleton className="h-96 rounded-2xl xl:col-span-2" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!workflow) {
    return (
      <div className="space-y-4">
        <Link href="/automation" className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 hover:text-brand-300">
          <ArrowLeft className="h-3.5 w-3.5" /> Về Tự động hóa SOAR
        </Link>
        <Card><ErrorState message={detail.error || "Không tìm thấy workflow"} onRetry={detail.refetch} /></Card>
      </div>
    );
  }

  const n8nUrl = workflow.n8nUrl || workflow.n8n_url || `${N8N}/workflow/${workflowId}`;
  const lastExecution = executions[0];
  const successCount = executions.filter((run) => ["success", "dispatched"].includes(run.status)).length;
  const failedCount = executions.filter((run) => run.status === "failed").length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
          <Link href="/automation" className="flex items-center gap-1 transition hover:text-brand-300">
            <ArrowLeft className="h-3 w-3" /> Tự động hóa SOAR
          </Link>
          <span className="text-slate-700">/</span>
          <span className="font-mono text-slate-400">{workflow.id}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button icon={RefreshCw} onClick={() => { detail.refetch(); history.refetch(); }} loading={detail.refreshing || history.refreshing}>Làm mới</Button>
          <a href={n8nUrl} target="_blank" rel="noreferrer">
            <Button icon={ExternalLink}>Mở trong n8n UI</Button>
          </a>
          <Button variant="primary" icon={Play} loading={running} disabled={running || !workflow.enabled} onClick={runWorkflow}>Chạy workflow</Button>
        </div>
      </div>

      <PageHeader
        title={workflow.name}
        subtitle={workflow.description}
        icon={Workflow}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={workflow.published !== false ? "low" : "neutral"} dot>{workflow.published !== false ? "Published" : "Unpublished"}</Badge>
            <Badge tone={workflow.enabled ? "info" : "neutral"} dot>{workflow.enabled ? "Đang hoạt động" : "Tạm dừng"}</Badge>
            <Badge>{workflow.group || workflow.category}</Badge>
          </div>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { label: "Tổng node", value: workflow.nodeCount, hint: `${executableNodes.length || workflow.nodeCount} thực thi · ${stickyNodes.length || workflow.stickyNotes} sticky`, icon: ListTree, tone: "text-cyan-300" },
          { label: "Sticky notes", value: workflow.stickyNotes ?? stickyNodes.length, hint: "5 màu: header, quyết định, happy path, lỗi, audit", icon: StickyNote, tone: "text-amber-300" },
          { label: "AI Agent", value: workflow.aiAgentCount ?? 1, hint: "Groq + fallback xác định", icon: Bot, tone: "text-violet-300" },
          { label: "Lần thực thi", value: workflow.runs ?? executions.length, hint: `${workflow.success_rate ?? 0}% thành công`, icon: Activity, tone: "text-emerald-300" },
          { label: "Thời lượng TB", value: workflow.avg_duration_ms ? `${workflow.avg_duration_ms}ms` : "—", hint: `SLA mục tiêu ${workflow.targetSla || "—"}`, icon: Timer, tone: "text-brand-300" },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3.5 transition hover:border-brand-400/20 hover:bg-white/[0.035]">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">{item.label}</span>
              <item.icon className={cn("h-3.5 w-3.5", item.tone)} />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-white">{item.value ?? "—"}</p>
            <p className="mt-0.5 line-clamp-1 text-[9px] text-slate-600">{item.hint}</p>
          </div>
        ))}
      </div>

      {lastRun && (
        <Card className="mb-4 border-brand-400/25 bg-gradient-to-r from-brand-500/[0.08] to-cyan-500/[0.04] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-300"><CheckCircle2 className="h-4 w-4" /></span>
              <div>
                <p className="text-[11px] font-semibold text-slate-100">{lastRun.message || "Đã gửi lệnh thực thi tới n8n"}</p>
                <p className="mt-0.5 font-mono text-[9px] text-slate-500">executionId: {lastRun.executionId} · {lastRun.nodeCount} nút · {lastRun.webhook}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[lastRun.status] || "neutral"} dot>{statusLabel(lastRun.status)}</Badge>
              <a href={lastRun.n8nUrl || n8nUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1.5 text-[10px] font-medium text-cyan-200 transition hover:bg-cyan-500/20">
                Xem flow trong n8n <ExternalLink className="h-3 w-3" />
              </a>
              {lastRun.executionId && (
                <a href={executionUrl(workflowId, lastRun.executionId)!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-brand-400/25 bg-brand-500/10 px-2.5 py-1.5 text-[10px] font-medium text-brand-200 transition hover:bg-brand-500/20">
                  Xem execution <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">Thông tin vận hành</h2>
                <p className="mt-0.5 text-[10.5px] text-slate-500">Metadata đồng bộ với manifest n8n và bộ định tuyến backend</p>
              </div>
              <Badge tone="info">{workflow.owner || "SOC Automation"}</Badge>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                { label: "Webhook", value: workflow.webhook, mono: true },
                { label: "Lịch kích hoạt", value: workflow.schedule || workflow.trigger || "Hướng sự kiện" },
                { label: "Nhóm / danh mục", value: workflow.group || workflow.category, mono: false },
                { label: "Phiên bản", value: `v${workflow.version || "1.0.0"}`, mono: true },
                { label: "SLA mục tiêu", value: workflow.targetSla || "—" },
                { label: "Lần chạy gần nhất", value: workflow.last_run ? formatDate(workflow.last_run) : "Chưa chạy" },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/[0.05] bg-white/[0.015] p-3">
                  <p className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-slate-600">{item.label}</p>
                  <p className={cn("mt-1 break-all text-[11px] text-slate-300", item.mono && "font-mono text-[10px] text-cyan-200/80")}>{item.value}</p>
                </div>
              ))}
            </div>
            {workflow.stages?.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-500">Các giai đoạn điều phối</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {workflow.stages.map((stage: any, index: number) => (
                    <div key={`${stage.name}-${index}`} className="flex gap-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-brand-400/20 bg-brand-500/10 font-mono text-[9px] font-semibold text-brand-200">{index + 1}</span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-medium text-slate-200">{stage.name}</p>
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">{stage.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {workflow.tags?.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {workflow.tags.map((tag: string) => (
                  <span key={tag} className="rounded-full border border-white/[0.06] bg-white/[0.02] px-2 py-0.5 text-[9px] text-slate-500">#{tag}</span>
                ))}
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">Danh sách node ({executableNodes.length || workflow.nodeCount})</h2>
                <p className="mt-0.5 text-[10.5px] text-slate-500">Đọc từ catalog `workflow-nodes.json` đã sinh tự động bởi builder</p>
              </div>
              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
                {[
                  { key: "executable" as const, label: "Thực thi", count: executableNodes.length },
                  { key: "sticky" as const, label: "Sticky", count: stickyNodes.length },
                  { key: "error" as const, label: "Lỗi & thông báo", count: errorNodes.length },
                  { key: "all" as const, label: "Tất cả", count: nodes.length },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setNodeFilter(tab.key)}
                    className={cn("rounded-lg px-2 py-1 text-[9.5px] font-medium transition", nodeFilter === tab.key ? "bg-brand-500/15 text-brand-200" : "text-slate-500 hover:text-slate-200")}
                  >
                    {tab.label} <span className="font-mono text-[8px] opacity-70">{tab.count}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-[560px] divide-y divide-white/[0.04] overflow-y-auto">
              {visibleNodes.map((node: any, index: number) => {
                const Icon = nodeIcon(node);
                return (
                  <div key={`${node.name}-${index}`} className={cn("flex items-start gap-3 px-4 py-2.5 transition hover:bg-white/[0.025]", node.sticky && "bg-amber-500/[0.03]")}>
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-white/[0.03] font-mono text-[8px] text-slate-500">{index + 1}</span>
                    <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border", node.sticky ? "border-amber-400/25 bg-amber-500/10 text-amber-300" : node.trigger ? "border-cyan-400/25 bg-cyan-500/10 text-cyan-300" : "border-white/[0.06] bg-white/[0.03] text-slate-400")}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[11px] font-medium text-slate-200">{node.name}</p>
                        {node.trigger && <Badge tone="info" className="text-[8px]">Trigger</Badge>}
                        {node.retry && <Badge tone="warning" className="text-[8px]">Retry</Badge>}
                        {node.sticky && <Badge tone="warning" className="text-[8px]">Sticky note</Badge>}
                      </div>
                      <p className="mt-0.5 font-mono text-[8.5px] text-slate-600">{node.typeLabel || node.type}</p>
                    </div>
                    <span className="hidden shrink-0 font-mono text-[8px] text-slate-700 sm:block">{node.type}</span>
                  </div>
                );
              })}
              {!visibleNodes.length && (
                <div className="px-4 py-10 text-center">
                  <StickyNote className="mx-auto h-5 w-5 text-slate-700" />
                  <p className="mt-2 text-[11px] text-slate-500">Không có node nào trong bộ lọc này.</p>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-cyan-300" />
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-100">Database &amp; Endpoint liên quan</h2>
                  <p className="text-[10px] text-slate-500">
                    {dbInfo ? `${dbInfo.database.engine} · container ${dbInfo.database.container} · schema ${dbInfo.database.schema}` : "Minh bạch bảng dữ liệu đọc/ghi và API endpoint workflow gọi"}
                  </p>
                </div>
              </div>
              <Badge tone="info">{dbInfo?.endpoints?.length ?? 0} endpoint</Badge>
            </div>
            {dbInfo ? (
              <div className="mt-3 space-y-3">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-xl border border-cyan-400/15 bg-cyan-500/[0.04] p-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-cyan-300">Bảng đọc (READ)</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {dbInfo.reads.map((t) => (
                        <span key={`r-${t.name}`} className="rounded-md border border-cyan-400/20 bg-black/20 px-2 py-0.5 font-mono text-[9.5px] text-cyan-200">
                          {t.name}{t.count !== null ? ` · ${t.count} dòng` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-400/15 bg-emerald-500/[0.04] p-3">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-300">Bảng ghi (WRITE)</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {dbInfo.writes.map((t) => (
                        <span key={`w-${t.name}`} className="rounded-md border border-emerald-400/20 bg-black/20 px-2 py-0.5 font-mono text-[9.5px] text-emerald-200">
                          {t.name}{t.count !== null ? ` · ${t.count} dòng` : ""}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                {dbInfo.endpoints.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
                    <table className="w-full text-left text-[10.5px]">
                      <thead className="bg-white/[0.02] text-[9px] uppercase tracking-[0.14em] text-slate-500">
                        <tr className="border-b border-white/[0.06]">
                          <th className="px-3 py-2">Method</th>
                          <th className="px-3 py-2">Endpoint</th>
                          <th className="px-3 py-2">Mục đích</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.04]">
                        {dbInfo.endpoints.map((ep) => (
                          <tr key={`${ep.method}-${ep.path}`}>
                            <td className="px-3 py-2 font-mono text-[9px] font-semibold text-cyan-300">{ep.method}</td>
                            <td className="px-3 py-2 font-mono text-[9.5px] text-slate-200">{ep.path}</td>
                            <td className="px-3 py-2 text-slate-400">{ep.purpose}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3"><Skeleton className="h-24 rounded-xl" /></div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">Lịch sử thực thi</h2>
                <p className="mt-0.5 text-[10.5px] text-slate-500">Tự động làm mới mỗi 10 giây · {executions.length} bản ghi</p>
              </div>
              <Badge tone={failedCount ? "critical" : "low"} dot>{statusLabel(lastExecution?.status || "—")}</Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 border-b border-white/[0.05] p-3">
              <div className="rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
                <p className="text-[8px] uppercase tracking-wider text-slate-600">Tổng</p>
                <p className="mt-0.5 font-mono text-base font-semibold text-slate-200">{executions.length}</p>
              </div>
              <div className="rounded-xl border border-emerald-400/10 bg-emerald-500/[0.04] p-2.5">
                <p className="text-[8px] uppercase tracking-wider text-slate-600">Thành công</p>
                <p className="mt-0.5 font-mono text-base font-semibold text-emerald-300">{successCount}</p>
              </div>
              <div className="rounded-xl border border-rose-400/10 bg-rose-500/[0.04] p-2.5">
                <p className="text-[8px] uppercase tracking-wider text-slate-600">Thất bại</p>
                <p className="mt-0.5 font-mono text-base font-semibold text-rose-300">{failedCount}</p>
              </div>
            </div>
            <div className="max-h-[520px] divide-y divide-white/[0.04] overflow-y-auto">
              {history.loading && !history.data && Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="p-3"><Skeleton className="h-14 rounded-xl" /></div>
              ))}
              {executions.map((run: any) => {
                const runUrl = executionUrl(workflowId, run.executionId || run.id);
                return (
                  <div key={run.executionId || run.id || run.rowId} className="p-3.5 transition hover:bg-white/[0.02]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[9.5px] text-slate-300">{String(run.executionId || run.id || "").slice(0, 12)}</span>
                          <Badge tone={STATUS_TONE[run.status] || "neutral"} dot className="text-[8px]">{statusLabel(run.status)}</Badge>
                          {run.mode && <Badge className="text-[8px]">{run.mode === "manual" ? "Thủ công" : titleCase(run.mode)}</Badge>}
                          {run.metrics?.fallback && <Badge tone="warning" className="text-[8px]">Fallback</Badge>}
                        </div>
                        <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-slate-500">{run.message || "Không có thông điệp"}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-[8.5px] text-slate-600">
                          <span className="inline-flex items-center gap-1"><Clock className="h-2.5 w-2.5" /> {relativeTime(run.created_at || run.createdAt)}</span>
                          {run.durationMs ? <span>· {run.durationMs}ms</span> : null}
                          {run.triggeredBy ? <span>· {run.triggeredBy}</span> : null}
                        </p>
                      </div>
                      {runUrl && (
                        <a href={runUrl} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-400/20 bg-cyan-500/[0.07] px-2 py-1 text-[9px] font-medium text-cyan-200 transition hover:bg-cyan-500/15">
                          n8n <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    {run.metrics && Object.keys(run.metrics).length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {Object.entries(run.metrics).slice(0, 5).map(([key, value]) => (
                          <span key={key} className="rounded-md border border-white/[0.05] bg-white/[0.02] px-1.5 py-0.5 font-mono text-[8px] text-slate-500">
                            {key}: {typeof value === "boolean" ? (value ? "true" : "false") : String(value)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {!history.loading && !executions.length && (
                <div className="px-4 py-12 text-center">
                  <Zap className="mx-auto h-5 w-5 text-slate-700" />
                  <p className="mt-2 text-[11px] font-medium text-slate-400">Chưa có lần thực thi nào</p>
                  <p className="mt-0.5 text-[9.5px] text-slate-600">Nhấn “Chạy workflow” để gửi webhook thật tới n8n và ghi execution vào PostgreSQL.</p>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-sm font-semibold text-slate-100">Tích hợp & thông báo</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(workflow.integrations || []).map((integration: string) => (
                <Badge key={integration}>{integration}</Badge>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <a href={n8nUrl} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl border border-cyan-400/20 bg-cyan-500/[0.06] px-3 py-2.5 text-[10.5px] font-medium text-cyan-200 transition hover:bg-cyan-500/15">
                <span className="flex items-center gap-2"><Workflow className="h-3.5 w-3.5" /> Mở workflow trong n8n UI</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              {lastExecution && (lastExecution.executionId || lastExecution.id) && (
                <a href={executionUrl(workflowId, lastExecution.executionId || lastExecution.id)!} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 text-[10.5px] text-slate-300 transition hover:border-brand-400/25 hover:text-brand-200">
                  <span className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5" /> Xem execution gần nhất trong n8n</span>
                  <ArrowRight className="h-3 w-3" />
                </a>
              )}
            </div>
            <div className="mt-4 rounded-xl border border-amber-400/15 bg-amber-500/[0.04] p-3 text-[9.5px] leading-relaxed text-amber-100/70">
              <p className="flex items-center gap-1.5 font-semibold text-amber-200"><ShieldCheck className="h-3 w-3" /> Guardrails vận hành</p>
              <p className="mt-1">Mọi workflow đều có nhánh lỗi ghi `activity_logs` mức error, gửi Telegram/Gmail và callback `/automation/executions/:id/complete` với trạng thái failed. AI Agent dùng Groq khi có khóa, nếu không sẽ fallback deterministic.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
