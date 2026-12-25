"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Bell, Bot, CheckCircle2, Clock, Cpu, ExternalLink, GitBranch, Layers, LayoutGrid, Loader2, Play, Power, RefreshCw, RotateCcw, Server, Settings2, ShieldCheck, StickyNote, Timer, Workflow, XCircle, Zap } from "lucide-react";
import {
  api,
  runAutomationWorkflow,
  setAutomationWorkflowEnabled,
  useApi,
  type AutomationExecutionsResponse,
  type AutomationWorkflowsResponse,
} from "@/lib/api";
import { getUser } from "@/lib/auth";
import { cn, formatDate, formatNumber, relativeTime, titleCase } from "@/lib/utils";
import { DataTable, type Column } from "@/components/DataTable";
import { ProofPanel } from "@/components/ProofPanel";
import { useToast } from "@/components/toast";
import { Badge, Button, Card, Modal, PageHeader, Skeleton, StatCard, Toggle } from "@/components/ui";

const STATUS_TONE: Record<string, string> = { success: "low", dispatched: "low", queued: "warning", failed: "critical", running: "info", awaiting_approval: "warning", approval_approved: "low", approval_rejected: "neutral", approval_expired: "neutral" };
const statusLabel = (status: string) => ({
  awaiting_approval: "Chờ duyệt",
  approval_approved: "Đã duyệt · chờ thu hồi",
  approval_rejected: "Đã từ chối",
  approval_expired: "Hết hạn duyệt",
}[status] || titleCase(status));

export default function AutomationPage() {
  const { success, error: toastError, toast } = useToast();
  const { data, loading, error, refetch, refreshing } = useApi<AutomationWorkflowsResponse>("/automation/workflows", { refreshInterval: 45000 });
  const executions = useApi<AutomationExecutionsResponse>("/automation/executions?limit=50", { refreshInterval: 30000 });
  const [running, setRunning] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<any>(null);
  const [groupFilter, setGroupFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [canApprove, setCanApprove] = useState(false);
  const [approvalTarget, setApprovalTarget] = useState<{ run: any; decision: "approved" | "rejected" } | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);

  useEffect(() => {
    setCanApprove(getUser()?.role === "admin");
  }, []);

  const workflows = data?.data || [];
  const list = workflows;
  const summary = data?.summary;
  const runtime = summary?.runtime;
  const runs = executions.data?.data || [];
  const pendingApprovals = runs.filter((run: any) => ["identity-attack", "impossible-travel"].includes(run.workflowId) && run.status === "awaiting_approval" && run.approvalDecision === "pending");
  const selected = list.find((item: any) => item.id === selectedId);
  const selectedRuns = useMemo(() => runs.filter((run: any) => run.workflowId === selectedId), [runs, selectedId]);

  const groups = useMemo<string[]>(() => Array.from(new Set<string>(list.map((workflow: any) => String(workflow.group || workflow.category || "Khác")))), [list]);
  const filteredList = useMemo(
    () => (groupFilter === "all" ? list : list.filter((workflow: any) => String(workflow.group || workflow.category || "Khác") === groupFilter)),
    [list, groupFilter],
  );
  const active = list.filter((workflow: any) => workflow.enabled).length;
  const totalRuns = runs.length;
  const completed = runs.filter((run: any) => ["success", "dispatched"].includes(run.status)).length;
  const attempted = runs.filter((run: any) => ["success", "dispatched", "failed"].includes(run.status)).length;
  const successRate = attempted ? Math.round((completed / attempted) * 100) : 100;
  const avgDuration = runs.length ? Math.round(runs.reduce((sum: number, run: any) => sum + Number(run.durationMs || 0), 0) / runs.length) : 0;

  const runWorkflow = async (workflow: any) => {
    setRunning(workflow.id);
    try {
      const response = await runAutomationWorkflow(workflow.id);
      const result = response.data;
      setLastRun({ ...result, workflowName: workflow.name });
      if (result.dispatched) {
        success(
          ["identity-attack", "impossible-travel"].includes(workflow.id) ? `Đã khởi chạy mô phỏng ${workflow.name}` : "Đã gửi quy trình",
          `${workflow.name} đang thực thi trong n8n.`,
        );
      }
      else toast("Quy trình đã vào hàng đợi", { message: "Không thể truy cập n8n. Lần chạy đã được ghi lại và sẽ được gửi khi động cơ trực tuyến.", tone: "warning" });
      refetch();
      executions.refetch();
    } catch (err) {
      toastError("Không thể khởi chạy quy trình", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setRunning(null);
    }
  };

  const toggleWorkflow = async (workflow: any) => {
    setToggling(workflow.id);
    try {
      await setAutomationWorkflowEnabled(workflow.id, !workflow.enabled);
      success(workflow.enabled ? "Đã tạm dừng quy trình" : "Đã bật quy trình", workflow.name);
      refetch();
    } catch (err) {
      toastError("Không thể cập nhật quy trình", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setToggling(null);
    }
  };

  const submitApproval = async () => {
    if (!approvalTarget) return;
    setApprovalBusy(true);
    try {
      await api(`/automation/executions/${encodeURIComponent(approvalTarget.run.id)}/approval`, {
        method: "POST",
        body: { decision: approvalTarget.decision },
      });
      success(
        approvalTarget.decision === "approved" ? "Đã duyệt yêu cầu" : "Đã từ chối yêu cầu",
        `Thực thi ${String(approvalTarget.run.id).slice(0, 8)} · ${approvalTarget.run.approvalUserEmail || "tài khoản không rõ"}`,
      );
      setApprovalTarget(null);
      await executions.refetch();
    } catch (err) {
      toastError("Không thể ghi nhận quyết định", err instanceof Error ? err.message : "Lỗi không xác định");
      executions.refetch();
    } finally {
      setApprovalBusy(false);
    }
  };

  const columns: Column[] = [
    {
      key: "id",
      header: "Mã thực thi",
      render: (row) => (
        <div>
          <p className="font-mono text-[10px] text-slate-300">{String(row.id).slice(0, 8)}</p>
          <p className="mt-0.5 max-w-[260px] truncate text-[9px] text-slate-600">{row.message}</p>
        </div>
      ),
    },
    { key: "workflowName", header: "Quy trình", width: "210px", render: (row) => <span className="text-[10.5px] text-slate-400">{row.workflowName}</span> },
    { key: "status", header: "Trạng thái", width: "100px", render: (row) => <Badge tone={STATUS_TONE[row.status] || "neutral"} dot>{statusLabel(row.status)}</Badge> },
    { key: "mode", header: "Kích hoạt", width: "150px", render: (row) => <div><p className="text-[9.5px] text-slate-500">{titleCase(row.mode)}</p><p className="text-[8.5px] text-slate-700">{row.triggeredBy}</p></div> },
    { key: "nodeCount", header: "Nút", width: "70px", render: (row) => <span className="font-mono text-[9.5px] text-slate-500">{row.nodeCount || "—"}</span> },
    { key: "durationMs", header: "Thời lượng", width: "90px", render: (row) => <span className="font-mono text-[9.5px] text-slate-500">{row.durationMs ? `${row.durationMs}ms` : "—"}</span> },
    { key: "created_at", header: "Đã bắt đầu", width: "95px", render: (row) => <span className="text-[9px] text-slate-600">{relativeTime(row.created_at)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Tự động hóa SOAR"
        subtitle="15 quy trình SOAR trên n8n: điều phối ứng phó sự cố, AI Agent, tuân thủ và gian lận thương mại điện tử"
        icon={Workflow}
        badge={<Badge tone="info" dot>{active}/{list.length || summary?.total || 15} workflow đang hoạt động · {summary?.nodes || 394} nút</Badge>}
        actions={
          <>
            <Button icon={RefreshCw} onClick={() => { refetch(); executions.refetch(); }} loading={refreshing}>Làm mới</Button>
            <a href={summary?.n8n || "https://n8n.cham164.id.vn"} target="_blank" rel="noreferrer">
              <Button icon={ExternalLink}>Mở n8n</Button>
            </a>
          </>
        }
      />

      <Card className="mb-4 overflow-hidden">
        <div className="relative p-4">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-brand-500/[0.08] via-transparent to-cyan-500/[0.05]" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-brand-400/25 bg-brand-500/15 text-brand-300"><GitBranch className="h-5 w-5" /></div>
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">Nền tảng điều phối n8n</h2>
                <p className="mt-0.5 text-[10.5px] text-slate-600">Cẩm nang dựa trên webhook, kết nối với API SOC và kho dữ liệu PostgreSQL.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg border border-white/[0.06] bg-black/20 px-2 py-1 font-mono text-[9px] text-slate-500">{summary?.n8n || "https://n8n.cham164.id.vn"}</span>
              <Badge tone={runtime ? (runtime.online ? "low" : "critical") : "warning"} dot>{runtime ? (runtime.online ? `n8n trực tuyến · ${runtime.latencyMs}ms` : "n8n ngoại tuyến") : "đang kiểm tra n8n"}</Badge>
            </div>
          </div>
          <div className="relative mt-4 grid gap-2 sm:grid-cols-5">
            {[
              { label: "API SOC", icon: Server, detail: "REST + webhooks" },
              { label: "Động cơ n8n", icon: Workflow, detail: `${summary?.nodes || 394} nút · ${summary?.published ?? 15} published` },
              { label: "AI Agent", icon: Bot, detail: `${summary?.aiAgents ?? 15} agent + fallback` },
              { label: "Sticky notes", icon: StickyNote, detail: `${summary?.stickyNotes ?? 75} ghi chú vận hành` },
              { label: "Cảnh báo tức thời", icon: Bell, detail: "Telegram · Gmail" },
            ].map((node, index) => (
              <div key={node.label} className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] p-2.5">
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg", index === 1 ? "bg-brand-500/15 text-brand-300" : "bg-white/[0.04] text-slate-500")}><node.icon className="h-3 w-3" /></span>
                <div className="min-w-0">
                  <p className="truncate text-[9.5px] text-slate-300">{node.label}</p>
                  <p className="truncate text-[8px] text-slate-700">{node.detail}</p>
                </div>
                {index < 4 && <ArrowRight className="ml-auto hidden h-3 w-3 shrink-0 text-slate-800 sm:block" />}
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading && !data ? (
          Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-[112px] rounded-xl" />)
        ) : (
          <>
            <StatCard label="Quy trình đang hoạt động" value={active} hint={`${list.length} quy trình · ${summary?.published ?? 15} published`} icon={Workflow} tone="brand" />
            <StatCard label="Số nút điều phối" value={summary?.nodes || 394} hint={`${summary?.stickyNotes ?? 75} sticky note · ${summary?.aiAgents ?? 15} AI Agent`} icon={Cpu} tone="cyan" />
            <StatCard label="Lần thực thi" value={formatNumber(totalRuns)} hint={`${successRate}% thành công`} icon={Activity} tone={successRate >= 95 ? "success" : "warning"} />
            <StatCard label="Thời lượng trung bình" value={avgDuration ? `${avgDuration}ms` : "—"} hint="Chạy thủ công và kích hoạt" icon={Timer} tone="warning" />
          </>
        )}
      </div>

      {error && !data ? (
        <Card><div className="p-8 text-center text-xs text-critical">{error}</div></Card>
      ) : (
        <>
          <Card className="mb-4 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"><Layers className="h-3.5 w-3.5" /> Nhóm workflow</span>
                {["all", ...groups].map((group) => {
                  const count = group === "all" ? list.length : list.filter((workflow: any) => String(workflow.group || workflow.category || "Khác") === group).length;
                  return (
                    <button
                      key={group}
                      onClick={() => setGroupFilter(group)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium transition",
                        groupFilter === group
                          ? "border-brand-400/40 bg-brand-500/15 text-brand-200 shadow-[0_0_20px_-8px_rgba(34,211,238,0.7)]"
                          : "border-white/[0.07] bg-white/[0.02] text-slate-500 hover:border-brand-400/25 hover:text-slate-200",
                      )}
                      aria-pressed={groupFilter === group}
                    >
                      {group === "all" ? "Tất cả" : group}
                      <span className={cn("rounded-full px-1.5 py-0.5 font-mono text-[8px]", groupFilter === group ? "bg-brand-500/20 text-brand-100" : "bg-white/[0.05] text-slate-600")}>{count}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-white/[0.07] bg-white/[0.02] p-1">
                <button onClick={() => setViewMode("cards")} className={cn("flex items-center gap-1 rounded-lg px-2 py-1.5 text-[9.5px] font-medium transition", viewMode === "cards" ? "bg-brand-500/15 text-brand-200" : "text-slate-600 hover:text-slate-300")}><LayoutGrid className="h-3 w-3" /> Thẻ</button>
                <button onClick={() => setViewMode("table")} className={cn("flex items-center gap-1 rounded-lg px-2 py-1.5 text-[9.5px] font-medium transition", viewMode === "table" ? "bg-brand-500/15 text-brand-200" : "text-slate-600 hover:text-slate-300")}><Layers className="h-3 w-3" /> Bảng</button>
              </div>
            </div>
          </Card>

          {viewMode === "cards" ? (
            <div className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
              {filteredList.map((workflow: any) => (
                <Card key={workflow.id} className="panel-hover group relative flex flex-col overflow-hidden rounded-2xl p-4 transition duration-300">
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-400/50 to-transparent opacity-0 transition group-hover:opacity-100" />
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border", workflow.enabled ? "border-brand-400/25 bg-gradient-to-br from-brand-500/20 to-cyan-500/10 text-brand-300" : "border-white/[0.06] bg-white/[0.03] text-slate-600")}>
                        <Workflow className="h-4.5 w-4.5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-[13.5px] font-semibold text-slate-100" title={workflow.name}>{workflow.name}</h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge tone={workflow.published !== false ? "low" : "neutral"} dot>{workflow.published !== false ? "Published" : "Unpublished"}</Badge>
                          <Badge tone="info">{workflow.group || workflow.category}</Badge>
                          <span className="font-mono text-[8.5px] text-slate-600">v{workflow.version}</span>
                        </div>
                      </div>
                    </div>
                    <Toggle checked={workflow.enabled} onChange={() => toggleWorkflow(workflow)} label={`Bật/tắt ${workflow.name}`} />
                  </div>

                  <p className="mt-3 line-clamp-2 min-h-[34px] text-[10.5px] leading-relaxed text-slate-500">{workflow.description}</p>

                  <div className="mt-3 grid grid-cols-4 gap-1.5">
                    <div className="rounded-xl border border-white/[0.05] bg-black/20 p-2 text-center">
                      <p className="font-mono text-[15px] font-semibold text-white">{workflow.nodeCount}</p>
                      <p className="mt-0.5 text-[8px] uppercase tracking-wider text-slate-600">Nút</p>
                    </div>
                    <div className="rounded-xl border border-amber-400/10 bg-amber-500/[0.04] p-2 text-center">
                      <p className="font-mono text-[15px] font-semibold text-amber-200">{workflow.stickyNotes ?? 5}</p>
                      <p className="mt-0.5 text-[8px] uppercase tracking-wider text-slate-600">Sticky</p>
                    </div>
                    <div className="rounded-xl border border-violet-400/10 bg-violet-500/[0.05] p-2 text-center">
                      <p className="font-mono text-[15px] font-semibold text-violet-200">{workflow.aiAgentCount ?? 1}</p>
                      <p className="mt-0.5 text-[8px] uppercase tracking-wider text-slate-600">AI Agent</p>
                    </div>
                    <div className="rounded-xl border border-white/[0.05] bg-black/20 p-2 text-center">
                      <p className={cn("font-mono text-[15px] font-semibold", workflow.success_rate >= 95 ? "text-emerald-300" : "text-amber-200")}>{workflow.success_rate}%</p>
                      <p className="mt-0.5 text-[8px] uppercase tracking-wider text-slate-600">Thành công</p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-white/[0.04] bg-white/[0.015] px-2.5 py-1.5">
                    <span className="text-[8px] font-semibold uppercase tracking-wider text-slate-600">Webhook</span>
                    <code className="min-w-0 flex-1 truncate font-mono text-[9px] text-cyan-200/80">{workflow.webhook}</code>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {(workflow.tags || []).slice(0, 4).map((tag: string) => (
                      <span key={tag} className="rounded-md border border-white/[0.05] bg-white/[0.02] px-1.5 py-0.5 text-[8px] text-slate-600">{tag}</span>
                    ))}
                    <span className="ml-auto flex items-center gap-1 text-[8.5px] text-slate-700"><Clock className="h-2.5 w-2.5" /> {workflow.last_run ? relativeTime(workflow.last_run) : "chưa chạy"}</span>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-3">
                    <div className="flex items-center gap-2.5">
                      <Link href={`/automation/${workflow.id}`} className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 transition hover:text-brand-200">
                        Chi tiết <ArrowRight className="h-3 w-3" />
                      </Link>
                      <a href={workflow.n8nUrl || workflow.n8n_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[10px] font-medium text-cyan-300/80 transition hover:text-cyan-200">
                        Xem flow n8n <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                    <Button size="sm" variant="primary" icon={Play} loading={running === workflow.id} disabled={!workflow.enabled || running === workflow.id} onClick={() => runWorkflow(workflow)}>
                      {["identity-attack", "impossible-travel"].includes(workflow.id) ? "Chạy mô phỏng" : "Chạy"}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1120px]">
                  <thead>
                    <tr className="border-b border-white/[0.06] bg-white/[0.02] text-left">
                      {["Workflow", "Nhóm", "Mô tả", "Nút", "Sticky", "AI Agent", "Webhook", "Published", "Hành động"].map((header) => (
                        <th key={header} className="px-3 py-3 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {filteredList.map((workflow: any) => (
                      <tr key={workflow.id} className="align-middle transition hover:bg-white/[0.025]">
                        <td className="px-3 py-3">
                          <Link href={`/automation/${workflow.id}`} className="text-[11px] font-semibold text-slate-200 hover:text-brand-200">{workflow.name}</Link>
                          <p className="mt-0.5 font-mono text-[8.5px] text-slate-600">{workflow.id}</p>
                        </td>
                        <td className="px-3 py-3"><Badge tone="info">{workflow.group || workflow.category}</Badge></td>
                        <td className="max-w-[280px] px-3 py-3"><p className="line-clamp-2 text-[10px] leading-relaxed text-slate-500">{workflow.description}</p></td>
                        <td className="px-3 py-3 font-mono text-[11px] text-slate-300">{workflow.nodeCount}</td>
                        <td className="px-3 py-3 font-mono text-[11px] text-amber-200">{workflow.stickyNotes ?? 5}</td>
                        <td className="px-3 py-3 font-mono text-[11px] text-violet-200">{workflow.aiAgentCount ?? 1}</td>
                        <td className="px-3 py-3"><code className="font-mono text-[9px] text-cyan-200/80">{workflow.webhook}</code></td>
                        <td className="px-3 py-3"><Badge tone={workflow.published !== false ? "low" : "neutral"} dot>{workflow.published !== false ? "Published" : "Unpublished"}</Badge></td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <Link href={`/automation/${workflow.id}`}><Button size="sm" variant="ghost" icon={ArrowRight}>Chi tiết</Button></Link>
                            <Button size="sm" variant="primary" icon={Play} loading={running === workflow.id} disabled={!workflow.enabled || running === workflow.id} onClick={() => runWorkflow(workflow)}>Chạy</Button>
                            <a href={workflow.n8nUrl || workflow.n8n_url} target="_blank" rel="noreferrer" className="rounded-lg border border-cyan-400/20 p-1.5 text-cyan-300 hover:bg-cyan-500/10" title="Xem flow trong n8n UI"><ExternalLink className="h-3 w-3" /></a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      <Card className="mt-4">
        <div className="border-b border-high/15 bg-high/[0.03] p-3.5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">Hàng đợi phê duyệt</h2>
                <p className="mt-0.5 text-[10px] text-slate-500">Chỉ quản trị viên có thể duyệt. Phiên nghi vấn chỉ bị thu hồi khi đã duyệt; thời hạn quyết định là 70 giây.</p>
              </div>
              <Badge tone="warning" dot>{pendingApprovals.length} chờ duyệt</Badge>
            </div>
            {pendingApprovals.length > 0 ? (
              <div className="space-y-2">
                {pendingApprovals.map((run: any) => (
                  <div key={run.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/20 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-slate-200">{run.approvalUserEmail || "Tài khoản không rõ"}</p>
                      <p className="mt-1 text-[9px] text-slate-500">
                        {run.workflowName} · rủi ro {run.approvalRiskScore ?? "—"}/100 · execution {String(run.id).slice(0, 8)} · {relativeTime(run.created_at)}
                      </p>
                    </div>
                    {canApprove ? (
                      <div className="flex items-center gap-2">
                        <Button size="sm" variant="danger" icon={XCircle} onClick={() => setApprovalTarget({ run, decision: "rejected" })}>Từ chối</Button>
                        <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => setApprovalTarget({ run, decision: "approved" })}>Duyệt</Button>
                      </div>
                    ) : (
                      <span className="text-[9px] text-slate-600">Chỉ quản trị viên mới có thể quyết định</span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-white/[0.06] bg-black/20 p-3 text-[10px] text-slate-500">
                Chưa có yêu cầu chờ duyệt. Chạy mô phỏng phát hiện danh tính hoặc di chuyển bất khả thi để tạo yêu cầu tại đây.
              </p>
            )}
          </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] p-3.5">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-200">Lịch sử thực hiện</h2>
            <Badge>{runs.length}</Badge>
          </div>
          <span className="flex items-center gap-1 text-[9px] text-slate-700"><Clock className="h-2.5 w-2.5" /> Làm mới sau mỗi 30 giây</span>
        </div>
        <DataTable rows={runs} columns={columns} loading={executions.loading && !executions.data} emptyTitle="Chưa có lần thực thi nào" emptyMessage="Kích hoạt quy trình để xem lịch sử thực thi tại đây." />
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.name || "Quy trình"}
        description={selected ? `${titleCase(selected.category)} · v${selected.version} · ${selected.nodeCount} nút` : undefined}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelectedId(null)}>Đóng</Button>
            {selected && <a href={selected.n8n_url} target="_blank" rel="noreferrer"><Button variant="ghost" icon={ExternalLink}>Mở ở n8n</Button></a>}
            {selected && <Button variant="primary" icon={Play} loading={running === selected.id} disabled={!selected.enabled} onClick={() => runWorkflow(selected)}>Chạy quy trình công việc</Button>}
          </>
        }
      >
        {selected && (
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={selected.enabled ? "low" : "neutral"} dot>{titleCase(selected.status)}</Badge>
              <Badge>{selected.trigger}</Badge>
              <Badge>Mục tiêu {selected.targetSla}</Badge>
            </div>
            <p className="mt-2.5 text-[12px] leading-relaxed text-slate-400">{selected.description}</p>

            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-white/[0.05] p-2.5"><p className="text-[8.5px] uppercase tracking-wider text-slate-700">Chủ sở hữu</p><p className="mt-0.5 text-[10.5px] text-slate-300">{selected.owner}</p></div>
              <div className="rounded-lg border border-white/[0.05] p-2.5"><p className="text-[8.5px] uppercase tracking-wider text-slate-700">Webhook</p><p className="mt-0.5 truncate font-mono text-[9.5px] text-slate-400">{selected.webhook}</p></div>
              <div className="rounded-lg border border-white/[0.05] p-2.5"><p className="text-[8.5px] uppercase tracking-wider text-slate-700">Lịch chạy</p><p className="mt-0.5 text-[10.5px] text-slate-300">{selected.schedule}</p></div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[9px] font-medium uppercase tracking-[0.16em] text-slate-600">Giai đoạn đường ống</p>
              <div className="space-y-2">
                {selected.stages.map((stage: any, index: number) => (
                  <div key={stage.name} className="flex gap-3 rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 font-mono text-[9px] text-brand-300">{index + 1}</span>
                    <div>
                      <p className="text-[11px] font-medium text-slate-300">{stage.name}</p>
                      <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-600">{stage.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[9px] font-medium uppercase tracking-[0.16em] text-slate-600">Hệ thống được kết nối</p>
              <div className="flex flex-wrap gap-1.5">{selected.integrations.map((integration: string) => <Badge key={integration}>{integration}</Badge>)}</div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[9px] font-medium uppercase tracking-[0.16em] text-slate-600">Lần thực thi gần đây</p>
              {selectedRuns.length ? (
                <div className="space-y-1.5">
                  {selectedRuns.slice(0, 5).map((run: any) => (
                    <div key={run.id} className="flex items-center justify-between rounded-lg border border-white/[0.04] px-2.5 py-1.5">
                      <div className="flex items-center gap-2">
                        {run.status === "failed" ? <RotateCcw className="h-3 w-3 text-critical" /> : run.status === "awaiting_approval" ? <Clock className="h-3 w-3 text-high" /> : <CheckCircle2 className="h-3 w-3 text-low" />}
                        <span className="font-mono text-[9px] text-slate-500">{String(run.id).slice(0, 8)}</span>
                        <span className="text-[9px] text-slate-600">{run.triggeredBy}</span>
                      </div>
                      <span className="text-[8.5px] text-slate-700">{relativeTime(run.created_at)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-white/[0.05] px-3 py-4 text-center text-[9px] text-slate-700">Không có lần thực thi nào được ghi lại cho quy trình công việc này.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(approvalTarget)}
        onClose={() => { if (!approvalBusy) setApprovalTarget(null); }}
        title={approvalTarget?.decision === "approved" ? "Xác nhận duyệt" : "Xác nhận từ chối"}
        description="Quyết định sẽ được ghi vào audit log và workflow sẽ tiếp tục xử lý."
        size="sm"
        footer={
          <>
            <Button variant="ghost" disabled={approvalBusy} onClick={() => setApprovalTarget(null)}>Hủy</Button>
            <Button
              variant={approvalTarget?.decision === "approved" ? "primary" : "danger"}
              icon={approvalTarget?.decision === "approved" ? CheckCircle2 : XCircle}
              loading={approvalBusy}
              onClick={submitApproval}
            >
              {approvalTarget?.decision === "approved" ? "Duyệt yêu cầu" : "Từ chối yêu cầu"}
            </Button>
          </>
        }
      >
        {approvalTarget && (
          <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3 text-[11px]">
            <p className="text-slate-400">Tài khoản: <span className="text-slate-200">{approvalTarget.run.approvalUserEmail || "Không rõ"}</span></p>
            <p className="mt-1 text-slate-400">Điểm rủi ro: <span className="font-mono text-high">{approvalTarget.run.approvalRiskScore ?? "—"}/100</span></p>
            <p className="mt-1 text-slate-400">Execution: <span className="font-mono text-slate-300">{approvalTarget.run.id}</span></p>
          </div>
        )}
      </Modal>

      <div className="mt-6">
        <ProofPanel compact />
      </div>

      {lastRun && (
        <div className="fixed bottom-5 left-5 z-[90] max-w-sm rounded-2xl border border-brand-400/25 bg-surface-850/95 p-3.5 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center gap-2">
            <Loader2 className={cn("h-3 w-3", lastRun.status === "queued" ? "text-high" : "text-low")} />
            <p className="text-[10px] font-medium text-slate-200">{lastRun.workflowName} · thực thi {String(lastRun.executionId).slice(0, 8)}</p>
            <Badge tone={STATUS_TONE[lastRun.status] || "neutral"}>{lastRun.status}</Badge>
          </div>
          <p className="mt-1 text-[9px] text-slate-600">{formatDate(lastRun.startedAt)} · {lastRun.nodeCount} nút · {lastRun.webhook}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-[9px]">
            <Link href={`/automation/${lastRun.workflowId}`} className="text-brand-200 hover:underline">Chi tiết workflow →</Link>
            <a href={lastRun.n8nUrl || summary?.n8n || "https://n8n.cham164.id.vn"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-cyan-200 hover:underline">Xem flow n8n <ExternalLink className="h-2.5 w-2.5" /></a>
            <button onClick={() => setLastRun(null)} className="ml-auto text-slate-500 hover:text-slate-200" aria-label="Đóng thông báo">✕</button>
          </div>
        </div>
      )}
    </div>
  );
}
