"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Database,
  ExternalLink,
  ListTree,
  Play,
  StickyNote,
  Webhook,
  Workflow,
  XCircle,
} from "lucide-react";
import {
  runAutomationWorkflow,
  useApi,
  type AutomationRunResponse,
  type AutomationWorkflowDetailResponse,
  type AutomationWorkflowExecutionsResponse,
  type WorkflowDatabaseResponse,
} from "@/lib/api";
import { cn, titleCase } from "@/lib/utils";
import { formatDurationMs, formatVNDateTimeShort, formatVNAgo } from "@/lib/time";
import { useToast } from "./toast";
import { Badge, Button, Card, Skeleton } from "./ui";

const N8N_UI = "https://n8n.cham164.id.vn";

const STATUS_TONE: Record<string, string> = {
  success: "low",
  dispatched: "low",
  queued: "warning",
  failed: "critical",
  running: "info",
  awaiting_approval: "warning",
};

const STATUS_LABEL: Record<string, string> = {
  success: "Thành công",
  dispatched: "Đã điều phối",
  queued: "Đang xếp hàng",
  failed: "Thất bại",
  running: "Đang chạy",
  awaiting_approval: "Chờ duyệt",
};

type WorkflowPanelProps = {
  workflowId: string;
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  entityId?: string;
  extraBody?: Record<string, unknown>;
  compact?: boolean;
  showStorage?: boolean;
  className?: string;
};

export function WorkflowPanel({
  workflowId,
  title,
  subtitle,
  badgeLabel,
  entityId,
  extraBody,
  compact = false,
  showStorage = true,
  className,
}: WorkflowPanelProps) {
  const { success, error: toastError } = useToast();
  const detail = useApi<AutomationWorkflowDetailResponse>(`/automation/workflows/${workflowId}`, {
    refreshInterval: 30000,
  });
  const executions = useApi<AutomationWorkflowExecutionsResponse>(
    `/automation/workflows/${workflowId}/executions?limit=3`,
    { refreshInterval: 5000 },
  );
  const storage = useApi<WorkflowDatabaseResponse>(
    showStorage ? `/automation/workflows/${workflowId}/database` : null,
    { refreshInterval: 60000, enabled: showStorage },
  );

  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<AutomationRunResponse["data"] | null>(null);

  const wf = detail.data?.data;
  const latestExec = executions.data?.data?.[0] || wf?.executions?.[0] || null;
  const n8nUrl = wf?.n8nUrl || `${N8N_UI}/workflow/${workflowId}`;
  const dbInfo = storage.data?.data;

  const runNow = async () => {
    setRunning(true);
    try {
      const payload = { ...(entityId ? { entityId } : {}), ...(extraBody || {}) };
      const response = await runAutomationWorkflow(workflowId, payload);
      setLastRun(response.data);
      if (response.data?.dispatched) {
        success("Đã khởi chạy workflow n8n", `${wf?.name || workflowId} · execution ${response.data.executionId}`);
      } else {
        toastError("n8n đang tạm thời bận", "Lần chạy đã được ghi nhận vào hàng đợi kiểm toán.");
      }
      executions.refetch();
      detail.refetch();
    } catch (err) {
      toastError("Không thể chạy workflow", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setRunning(false);
    }
  };

  if (detail.loading && !wf) {
    return <Skeleton className={cn("h-40 rounded-2xl", className)} />;
  }

  return (
    <Card className={cn("overflow-hidden border-brand-400/20", className)}>
      <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-white/[0.06] bg-gradient-to-r from-brand-500/[0.06] via-transparent to-cyan-500/[0.05] px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-brand-400/25 bg-brand-500/10 text-brand-300">
              <Workflow className="h-3.5 w-3.5" />
            </span>
            <h3 className="truncate font-display text-[13px] font-semibold text-slate-100">
              {title || wf?.name || workflowId}
            </h3>
            {badgeLabel && <Badge tone="info">{badgeLabel}</Badge>}
            <Badge tone={wf?.published !== false ? "low" : "neutral"} dot>
              {wf?.published !== false ? "Published" : "Draft"}
            </Badge>
          </div>
          <p className="mt-1 line-clamp-2 text-[10.5px] leading-relaxed text-slate-500">
            {subtitle || wf?.description || "Luồng tự động hóa n8n tích hợp AI Agent và ghi kiểm toán PostgreSQL."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <a href={n8nUrl} target="_blank" rel="noreferrer">
            <Button icon={ExternalLink} className="px-2.5 py-1.5 text-[10.5px]">Xem flow</Button>
          </a>
          <Link href={`/automation/${workflowId}`}>
            <Button icon={ArrowRight} className="px-2.5 py-1.5 text-[10.5px]">Chi tiết</Button>
          </Link>
          <Button
            variant="primary"
            icon={Play}
            loading={running}
            disabled={running || wf?.enabled === false}
            onClick={runNow}
            className="px-2.5 py-1.5 text-[10.5px]"
          >
            Run
          </Button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-slate-300">
            <ListTree className="h-3 w-3 text-cyan-300" />
            <strong className="font-mono">{wf?.nodeCount ?? "—"}</strong> node
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-slate-300">
            <StickyNote className="h-3 w-3 text-amber-300" />
            <strong className="font-mono">{wf?.stickyNotes ?? 5}</strong> sticky
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-slate-300">
            <Bot className="h-3 w-3 text-violet-300" />
            <strong className="font-mono">{wf?.aiAgentCount ?? 1}</strong> AI Agent
          </span>
          {wf?.webhook && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/20 bg-cyan-500/[0.06] px-2 py-1 font-mono text-[9.5px] text-cyan-200/90">
              <Webhook className="h-3 w-3" /> {wf.webhook}
            </span>
          )}
        </div>

        {showStorage && dbInfo && !compact && (
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
              <p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <Database className="h-3 w-3 text-cyan-300" /> DB đọc ({dbInfo.reads.length})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {dbInfo.reads.map((t) => (
                  <span key={`r-${t.name}`} className="rounded border border-cyan-400/20 bg-cyan-500/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
                    {t.name}{t.count !== null ? ` (${t.count})` : ""}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
              <p className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                <Database className="h-3 w-3 text-emerald-300" /> DB ghi ({dbInfo.writes.length}) · {dbInfo.endpoints.length} endpoint
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {dbInfo.writes.map((t) => (
                  <span key={`w-${t.name}`} className="rounded border border-emerald-400/20 bg-emerald-500/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-emerald-200">
                    {t.name}{t.count !== null ? ` (${t.count})` : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {lastRun && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-2 text-[10.5px]">
            <div className="flex items-center gap-2 text-emerald-200">
              {lastRun.dispatched ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
              <span className="font-mono">{lastRun.executionId}</span>
              <span className="text-slate-400">·</span>
              <span>{STATUS_LABEL[lastRun.status] || titleCase(lastRun.status)}</span>
              <span className="text-slate-400">·</span>
              <span>{lastRun.nodeCount} node</span>
              <span className="text-slate-400">·</span>
              <span>{formatDurationMs(lastRun.durationMs)}</span>
            </div>
            <a
              href={`${N8N_UI}/workflow/${workflowId}/executions/${encodeURIComponent(lastRun.executionId)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-medium text-cyan-300 hover:underline"
            >
              Mở execution <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {latestExec && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-white/[0.015] px-3 py-2 text-[10px]">
            <div className="flex flex-wrap items-center gap-2 text-slate-400">
              <span>Execution gần nhất:</span>
              <span className="font-mono text-slate-200">{latestExec.executionId}</span>
              <Badge tone={STATUS_TONE[latestExec.status] || "neutral"} dot>
                {STATUS_LABEL[latestExec.status] || titleCase(latestExec.status)}
              </Badge>
              {latestExec.durationMs ? <span>{formatDurationMs(latestExec.durationMs)}</span> : null}
            </div>
            <span className="text-[9.5px] text-slate-500">
              {formatVNDateTimeShort(latestExec.created_at)} ({formatVNAgo(latestExec.created_at)})
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}
