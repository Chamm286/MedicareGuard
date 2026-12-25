"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  Fingerprint,
  Globe2,
  Loader2,
  MessageSquare,
  Play,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserRound,
  Workflow,
} from "lucide-react";
import { api, runAutomationWorkflow, useApi, type AlertWorkflowsResponse } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { cn, countryFlag, countryName, formatDate, formatNumber, relativeTime, severityDot, titleCase } from "@/lib/utils";
import { n8nWorkflowUrl } from "@/lib/n8n";
import { ComplianceGauge } from "@/components/charts";
import { Markdown } from "@/components/Markdown";
import { useToast } from "@/components/toast";
import {
  Avatar,
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  KeyValue,
  Modal,
  Select,
  SeverityBadge,
  Skeleton,
  StatusBadge,
  Textarea,
} from "@/components/ui";

const STATUSES = ["open", "investigating", "contained", "resolved", "false_positive"];

export default function AlertDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { success, error: toastError } = useToast();
  const { data, loading, error, refetch } = useApi<any>(`/alerts/${id}`);
  const timeline = useApi<any>(`/alerts/${id}/timeline`);
  const users = useApi<any>("/users?limit=100");
  const workflows = useApi<AlertWorkflowsResponse>(`/alerts/${id}/workflows`, { refreshInterval: 60000 });
  const [updating, setUpdating] = useState(false);
  const [runningWorkflow, setRunningWorkflow] = useState<string | null>(null);
  const [workflowRun, setWorkflowRun] = useState<any>(null);
  const [comment, setComment] = useState("");
  const [posting, setPosting] = useState(false);
  const [resolveOpen, setResolveOpen] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolution, setResolution] = useState("resolved");
  const [rootCause, setRootCause] = useState("");

  const alert = data?.data;
  const currentUser = getUser();
  const canWrite = useMemo(() => !["viewer"].includes(String(currentUser?.role || "").toLowerCase()), [currentUser?.role]);

  useEffect(() => {
    if (alert) {
      setResolution(alert.status === "false_positive" ? "false_positive" : "resolved");
    }
  }, [alert?.status]);

  const updateStatus = async (status: string) => {
    setUpdating(true);
    try {
      await api(`/alerts/${id}/status`, { method: "PATCH", body: { status } });
      success("Đã cập nhật trạng thái", `Cảnh báo đã chuyển sang ${titleCase(status)}.`);
      refetch();
      timeline.refetch();
    } catch (err) {
      toastError("Cập nhật thất bại", err instanceof Error ? err.message : "Không thể đổi trạng thái");
    } finally {
      setUpdating(false);
    }
  };

  const updateAssignee = async (assigneeId: string) => {
    setUpdating(true);
    try {
      await api(`/alerts/${id}/assign`, { method: "POST", body: { assigneeId: assigneeId || null } });
      success("Đã cập nhật người phụ trách");
      refetch();
    } catch (err) {
      toastError("Phân công thất bại", err instanceof Error ? err.message : "Không thể phân công cảnh báo");
    } finally {
      setUpdating(false);
    }
  };

  const resolve = async () => {
    setResolving(true);
    try {
      await api(`/alerts/${id}/resolve`, { method: "POST", body: { resolution, rootCause } });
      success("Đã xử lý cảnh báo", resolution === "false_positive" ? "Đã đánh dấu là dương tính giả." : "Kết quả đã được ghi vào dấu vết kiểm toán.");
      setResolveOpen(false);
      refetch();
      timeline.refetch();
    } catch (err) {
      toastError("Không thể xử lý cảnh báo", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setResolving(false);
    }
  };

  const addComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!comment.trim()) return;
    setPosting(true);
    try {
      await api(`/alerts/${id}/comments`, { method: "POST", body: { body: comment } });
      setComment("");
      timeline.refetch();
      success("Đã thêm ghi chú");
    } catch (err) {
      toastError("Gửi ghi chú thất bại", err instanceof Error ? err.message : "Không thể gửi ghi chú");
    } finally {
      setPosting(false);
    }
  };

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const response = await api<any>("/ai/analyze", { method: "POST", body: { alertId: id } });
      setAnalysis(response.data.analysis);
      success("Đã hoàn tất phân loại AI", "Phân tích dựa trên cảnh báo và bối cảnh mối đe dọa trực tiếp.");
    } catch (err) {
      toastError("Phân tích AI thất bại", err instanceof Error ? err.message : "Không thể phân tích cảnh báo");
    } finally {
      setAnalyzing(false);
    }
  };

  const runPlaybook = async (workflow: any) => {
    setRunningWorkflow(workflow.id);
    try {
      const response = await runAutomationWorkflow(workflow.id);
      setWorkflowRun({ ...response.data, workflowName: workflow.name, name: workflow.name });
      success("Đã khởi chạy playbook", `${workflow.name} đã được gửi tới n8n.`);
    } catch (err) {
      toastError("Không thể chạy playbook", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setRunningWorkflow(null);
    }
  };

  if (loading && !alert) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 rounded-xl" />
        <div className="grid gap-4 xl:grid-cols-3">
          <Skeleton className="h-80 rounded-xl xl:col-span-2" />
          <Skeleton className="h-80 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error && !alert) {
    return <Card><ErrorState message={error} onRetry={refetch} /></Card>;
  }

  const metadata = alert.metadata || {};
  const entries = timeline.data?.data || [];
  const aiPrompt = encodeURIComponent(`Phân loại cảnh báo "${alert.title}" (${alert.severity}, ${alert.status}). Nguồn ${alert.source_ip || "không rõ"}. Tôi nên làm gì tiếp theo?`);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[10px] text-slate-600">
          <Link href="/alerts" className="flex items-center gap-1 transition hover:text-brand-300">
            <ArrowLeft className="h-3 w-3" /> Hàng đợi cảnh báo
          </Link>
          <span className="text-slate-800">/</span>
          <span className="font-mono text-slate-500">{String(id).slice(0, 8)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Link href={`/ai?prompt=${aiPrompt}`}>
            <Button icon={Bot}>Mở chuyên viên AI</Button>
          </Link>
          <Button variant="primary" icon={CheckCircle2} onClick={() => setResolveOpen(true)} disabled={!canWrite}>Xử lý</Button>
        </div>
      </div>

      <Card className="mb-4 overflow-hidden">
        <div className={cn("h-1 w-full", alert.severity === "critical" ? "bg-gradient-to-r from-critical via-rose-500 to-transparent" : alert.severity === "high" ? "bg-gradient-to-r from-high to-transparent" : "bg-gradient-to-r from-brand-500 to-transparent")} />
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <SeverityBadge severity={alert.severity} />
            <StatusBadge status={alert.status} />
            <Badge>{alert.source || "cảm biến"}</Badge>
            {alert.country && <Badge>{countryFlag(alert.country_code)} {countryName(alert.country)}</Badge>}
            <span className="ml-auto flex items-center gap-1.5 text-[10px] text-slate-600">
              <Clock className="h-3 w-3" /> Phát hiện {formatDate(alert.detected_at)}
            </span>
          </div>
          <h1 className="mt-3 font-display text-xl font-semibold tracking-tight text-white md:text-2xl">{alert.title}</h1>
          <p className="mt-2 max-w-4xl text-[13px] leading-relaxed text-slate-400">{alert.description || "Không có mô tả cho phát hiện này."}</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {(alert.tags || []).map((tag: string) => <span key={tag} className="rounded-md border border-white/[0.06] bg-white/[0.03] px-2 py-0.5 font-mono text-[9px] text-slate-500">#{tag}</span>)}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-200">Lập bản đồ MITRE ATT&amp;CK</h2>
                <p className="mt-0.5 text-[11px] text-slate-600">Hành vi của đối thủ liên quan đến phát hiện này</p>
              </div>
              <Crosshair className="h-4 w-4 text-brand-400" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/[0.05] bg-gradient-to-br from-brand-500/[0.06] to-transparent p-3.5">
                <p className="text-[9px] uppercase tracking-[0.16em] text-slate-600">Chiến thuật</p>
                <p className="mt-1 text-[13px] font-medium text-slate-200">{alert.mitre_tactic?.replace(/^(TA\d+)\s*/, "") || "Chưa ánh xạ"}</p>
                <p className="mt-1 font-mono text-[9px] text-brand-300/80">{alert.mitre_tactic?.split(" ")[0] || "—"}</p>
              </div>
              <div className="rounded-xl border border-white/[0.05] bg-gradient-to-br from-cyan-500/[0.05] to-transparent p-3.5">
                <p className="text-[9px] uppercase tracking-[0.16em] text-slate-600">Kỹ thuật</p>
                <p className="mt-1 text-[13px] font-medium text-slate-200">{alert.mitre_technique?.replace(/^(T\d+\.?\d*)\s*/, "") || "Chưa ánh xạ"}</p>
                <p className="mt-1 font-mono text-[9px] text-cyan-300/80">{alert.mitre_technique?.split(" ")[0] || "—"}</p>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-white/[0.05] px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-200">Dòng thời gian điều tra</h2>
                <p className="mt-0.5 text-[11px] text-slate-600">Nhận xét và kiểm tra sự kiện cho cảnh báo này</p>
              </div>
              <Badge>{entries.length} sự kiện</Badge>
            </div>

            <div className="space-y-4 p-4">
              {entries.length === 0 && (
                <div className="rounded-xl border border-dashed border-white/[0.06] px-4 py-8 text-center">
                  <MessageSquare className="mx-auto h-5 w-5 text-slate-700" />
                  <p className="mt-2 text-xs text-slate-500">Chưa có biên bản điều tra</p>
                  <p className="mt-0.5 text-[10px] text-slate-700">Thêm ghi chú đầu tiên để bắt đầu dòng thời gian của vụ việc.</p>
                </div>
              )}
              {entries.map((entry: any, index: number) => (
                <div key={`${entry.created_at}-${index}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <Avatar name={entry.actor || "Hệ thống"} size="xs" />
                    {index < entries.length - 1 && <div className="mt-1 w-px flex-1 bg-white/[0.06]" />}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-medium text-slate-300">{entry.actor || "Hệ thống"}</p>
                      <Badge tone={entry.type === "comment" ? "info" : "low"} className="text-[8px]">{titleCase(entry.type)}</Badge>
                      <span className="text-[9px] text-slate-700">{relativeTime(entry.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-slate-500">{entry.message}</p>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={addComment} className="border-t border-white/[0.05] p-3">
              <Textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Thêm ghi chú điều tra, bằng chứng hoặc các bước tiếp theo…" className="min-h-[74px] text-xs" disabled={!canWrite} />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[9px] text-slate-700">Ghi chú được đính kèm vào dấu vết kiểm tra bất biến.</span>
                <Button size="sm" variant="primary" icon={Send} loading={posting} disabled={!comment.trim() || !canWrite}>Thêm ghi chú</Button>
              </div>
            </form>
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-sm font-semibold text-slate-200">Bối cảnh tương quan</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-300"><Globe2 className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-slate-600">IP nguồn</p>
                  <p className="truncate font-mono text-[11px] text-slate-300">{alert.source_ip || "nội bộ"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-300"><Server className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-slate-600">Tài sản bị ảnh hưởng</p>
                  <p className="truncate text-[11px] text-slate-300">{alert.asset_name || metadata.assetName || "Tài sản không xác định"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-300"><Fingerprint className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-slate-600">Tác nhân đe dọa</p>
                  <p className="truncate text-[11px] text-slate-300">{metadata.threatActor || alert.threat_name || "Không xác định nguồn"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-300"><ShieldAlert className="h-4 w-4" /></span>
                <div className="min-w-0">
                  <p className="text-[9px] uppercase tracking-wider text-slate-600">Quy tắc phát hiện</p>
                  <p className="truncate font-mono text-[11px] text-slate-300">{metadata.detectionRule || "—"}</p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-200">Đánh giá rủi ro</h2>
                <p className="mt-0.5 text-[11px] text-slate-600">Rủi ro phát hiện tổng hợp</p>
              </div>
              <Badge tone={alert.severity}>{titleCase(alert.severity)}</Badge>
            </div>
            <ComplianceGauge score={alert.risk_score || 0} size={168} label="Điểm rủi ro" />
            <div className="mt-1 space-y-2.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px]">
                  <span className="text-slate-600">Độ tin cậy phát hiện</span>
                  <span className="text-slate-400">{alert.confidence}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-400" style={{ width: `${alert.confidence}%` }} />
                </div>
              </div>
              <KeyValue label="Đã giải quyết tại" value={alert.resolved_at ? formatDate(alert.resolved_at) : "Chưa xử lý"} />
              <KeyValue label="Tạo" value={formatDate(alert.created_at)} />
            </div>
            <Button variant="primary" className="mt-3 w-full" icon={analyzing ? undefined : Sparkles} loading={analyzing} onClick={runAnalysis}>
              Chạy phân loại AI
            </Button>
          </Card>

          {analysis && (
            <Card className="border-brand-400/20 bg-gradient-to-b from-brand-500/[0.05] to-transparent p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300"><Sparkles className="h-3.5 w-3.5" /></span>
                <h2 className="font-display text-sm font-semibold text-slate-200">Phân loại AI</h2>
                <Badge tone="info" className="ml-auto">{analysis.risk_score} rủi ro</Badge>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400">{analysis.summary}</p>
              <div className="mt-2 flex items-center gap-3 text-[9px] text-slate-600">
                <span>Độ tin cậy {analysis.confidence}%</span>
                <span>·</span>
                <span>Ngăn chặn ≈ {analysis.containment_eta_minutes}m</span>
              </div>
              <p className="mt-3 text-[9px] uppercase tracking-[0.14em] text-slate-600">Có khả năng tác động</p>
              <p className="mt-0.5 text-[11px] text-amber-200/80">{analysis.likely_impact}</p>
              <p className="mt-3 text-[9px] uppercase tracking-[0.14em] text-slate-600">Hành động được đề xuất</p>
              <ul className="mt-1.5 space-y-1.5">
                {(analysis.recommended_actions || []).map((action: string, index: number) => (
                  <li key={index} className="flex gap-2 text-[11px] leading-relaxed text-slate-400">
                    <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-brand-400" />
                    {action}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card className="p-4">
            <h2 className="font-display text-sm font-semibold text-slate-200">Hành động phản hồi</h2>
            <div className="mt-3 space-y-3">
              <Field label="Trạng thái">
                <Select value={alert.status} onChange={(event) => updateStatus(event.target.value)} disabled={!canWrite || updating}>
                  {STATUSES.map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
                </Select>
              </Field>
              <Field label="Người phụ trách">
                <Select value={alert.assignee_id || ""} onChange={(event) => updateAssignee(event.target.value)} disabled={!canWrite || updating}>
                  <option value="">Chưa phân công</option>
                  {(users.data?.data || []).map((user: any) => <option key={user.id} value={user.id}>{user.fullName}</option>)}
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button size="sm" onClick={() => updateStatus("investigating")} disabled={!canWrite || updating}>Điều tra</Button>
                <Button size="sm" onClick={() => updateStatus("contained")} disabled={!canWrite || updating}>Cô lập</Button>
              </div>
              <Button size="sm" variant="danger" className="w-full" icon={ShieldCheck} onClick={() => setResolveOpen(true)} disabled={!canWrite}>Giải quyết cảnh báo</Button>
              {!canWrite && <p className="text-center text-[9px] text-slate-700">Vai trò chỉ đọc. Yêu cầu một nhà phân tích hành động.</p>}
            </div>
          </Card>

          <Card className="overflow-hidden p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-slate-200"><Workflow className="h-4 w-4 text-brand-300" /> Workflow liên quan</h2>
                <p className="mt-0.5 text-[10.5px] text-slate-600">Playbook SOAR được đề xuất theo nội dung cảnh báo</p>
              </div>
              <Badge tone="info">{workflows.data?.data?.length || 0} gợi ý</Badge>
            </div>
            {workflowRun && (
              <div className="mt-3 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.06] p-2.5 text-[9.5px]">
                <p className="flex items-center gap-1.5 font-semibold text-emerald-200"><CheckCircle2 className="h-3 w-3" /> {workflowRun.workflowName || workflowRun.name}: {workflowRun.dispatched ? "đã gửi tới n8n" : "đã xếp hàng"}</p>
                <p className="mt-1 truncate font-mono text-[8.5px] text-emerald-100/70">execution {workflowRun.executionId}</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Link href={`/automation/${workflowRun.workflowId}`} className="underline decoration-dotted hover:text-white">Theo dõi execution</Link>
                  <a href={workflowRun.n8nUrl || n8nWorkflowUrl(workflowRun.workflowId)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline decoration-dotted hover:text-white">n8n UI <ExternalLink className="h-2.5 w-2.5" /></a>
                </div>
              </div>
            )}
            <div className="mt-3 space-y-2">
              {workflows.loading && !workflows.data && Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}
              {(workflows.data?.data || []).slice(0, 5).map((workflow: any) => (
                <div key={workflow.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5 transition hover:border-brand-400/25 hover:bg-brand-500/[0.04]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/automation/${workflow.id}`} className="truncate text-[11px] font-semibold text-slate-200 hover:text-brand-200">{workflow.name}</Link>
                      <p className="mt-0.5 text-[9px] leading-relaxed text-slate-500">{workflow.reason}</p>
                    </div>
                    {typeof workflow.priority === "number" && <span className="shrink-0 rounded-md border border-white/[0.06] px-1.5 py-0.5 font-mono text-[8px] text-slate-500">P{workflow.priority}</span>}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[8px] text-slate-500">{workflow.nodeCount} nút</span>
                    <span className="rounded-md bg-violet-500/10 px-1.5 py-0.5 text-[8px] text-violet-300">{workflow.aiAgentCount} AI Agent</span>
                    <code className="truncate font-mono text-[8px] text-cyan-200/60">{workflow.webhook}</code>
                    <div className="ml-auto flex items-center gap-1.5">
                      <a href={workflow.n8nUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-white/[0.06] p-1.5 text-slate-500 transition hover:border-cyan-400/30 hover:text-cyan-200" title="Mở trong n8n UI"><ExternalLink className="h-3 w-3" /></a>
                      <Button size="sm" variant="primary" icon={Play} loading={runningWorkflow === workflow.id} disabled={Boolean(runningWorkflow)} onClick={() => runPlaybook(workflow)}>Run playbook</Button>
                    </div>
                  </div>
                </div>
              ))}
              {!workflows.loading && !(workflows.data?.data || []).length && (
                <div className="rounded-xl border border-dashed border-white/[0.07] p-4 text-center">
                  <Workflow className="mx-auto h-5 w-5 text-slate-700" />
                  <p className="mt-2 text-[10px] text-slate-500">Chưa có workflow gợi ý cho cảnh báo này.</p>
                  <Link href="/automation" className="mt-1 inline-block text-[9.5px] text-brand-300 hover:underline">Xem tất cả workflow →</Link>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <h2 className="font-display text-sm font-semibold text-slate-200">Liên kết</h2>
            <div className="mt-2">
              <KeyValue label="ID cảnh báo" value={<span className="font-mono text-[10px]">{String(alert.id).slice(0, 18)}…</span>} />
              <KeyValue label="Mối đe dọa" value={alert.threat_name ? <Link href={`/threats/${alert.threat_id}`} className="text-brand-300 hover:underline">{alert.threat_name}</Link> : "—"} />
              <KeyValue label="Tài sản" value={alert.asset_name ? <Link href={`/assets/${alert.asset_id}`} className="text-brand-300 hover:underline">{alert.asset_name}</Link> : "—"} />
              <KeyValue label="IP tài sản" value={alert.asset_ip || "—"} mono />
              <KeyValue label="Người phụ trách" value={alert.assignee_name || "Chưa phân công"} />
            </div>
            <div className="mt-3 flex gap-2">
              {alert.asset_id && <Link href={`/assets/${alert.asset_id}`} className="flex-1"><Button size="sm" className="w-full">Xem tài sản <ArrowUpRight className="h-3 w-3" /></Button></Link>}
              {alert.threat_id && <Link href={`/threats/${alert.threat_id}`} className="flex-1"><Button size="sm" className="w-full">Thông tin về mối đe dọa <ArrowUpRight className="h-3 w-3" /></Button></Link>}
            </div>
          </Card>
        </div>
      </div>

      <Modal
        open={resolveOpen}
        onClose={() => setResolveOpen(false)}
        title="Giải quyết cảnh báo"
        description="Ghi lại kết quả và nguyên nhân gốc rễ để làm bằng chứng tuân thủ."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setResolveOpen(false)}>Hủy</Button>
            <Button variant="primary" loading={resolving} onClick={resolve}>Xác nhận xử lý</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: "resolved", label: "Đã xử lý", hint: "Tích cực thực sự, đã được khắc phục" },
              { value: "false_positive", label: "Dương tính giả", hint: "Không có hoạt động độc hại" },
            ].map((option) => (
              <button
                key={option.value}
                onClick={() => setResolution(option.value)}
                className={cn("rounded-xl border p-3 text-left transition", resolution === option.value ? "border-brand-400/40 bg-brand-500/10" : "border-white/[0.06] bg-white/[0.02] hover:bg-white/[0.04]")}
              >
                <p className="text-xs font-medium text-slate-200">{option.label}</p>
                <p className="mt-0.5 text-[10px] text-slate-600">{option.hint}</p>
              </button>
            ))}
          </div>
          <Field label="Nguyên nhân gốc rễ/ghi chú giải pháp">
            <Textarea value={rootCause} onChange={(event) => setRootCause(event.target.value)} placeholder="Mô tả những gì đã xảy ra, các bước ngăn chặn và bằng chứng thu thập được…" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
