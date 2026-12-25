"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  TrendingUp,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { api, apiStream, ApiError, useApi, type AutomationWorkflowDetail } from "@/lib/api";
import { getUser } from "@/lib/auth";
import { cn, formatNumber, relativeTime, titleCase } from "@/lib/utils";
import { Markdown } from "@/components/Markdown";
import { useToast } from "@/components/toast";
import { Avatar, Badge, Button, Card, PageHeader, Skeleton } from "@/components/ui";

type Citation = { table: string; id: string; snippet?: string; timestamp?: string | null };
type Usage = { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
type SavedFeedback = { id?: string; rating: number; comment?: string | null };
type MessageMeta = {
  intent?: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
  usage?: Usage;
  citations?: Citation[];
  suggestions?: string[];
  fallback?: boolean;
  fallbackSource?: string | null;
  fallbackReason?: string | null;
  feedback?: SavedFeedback | null;
  streaming?: boolean;
  executionId?: string | null;
  workflowId?: string | null;
  n8nUrl?: string | null;
};
type ChatMessage = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
  meta?: MessageMeta;
};
type FeedbackDraft = { index: number; messageId: string; rating: number; comment: string };

const CITATIONS: Record<string, { label: string; href: (id: string) => string }> = {
  alerts: { label: "Cảnh báo", href: (id) => `/alerts/${id}` },
  incidents: { label: "Sự cố", href: (id) => `/incidents/${id}` },
  assets: { label: "Tài sản", href: (id) => `/assets/${id}` },
  threats: { label: "Mối đe dọa", href: (id) => `/threats/${id}` },
  vulnerabilities: { label: "Lỗ hổng", href: (id) => `/vulnerabilities/${id}` },
  firewall_rules: { label: "Tường lửa", href: () => "/firewall" },
  compliance_controls: { label: "Tuân thủ", href: () => "/reports" },
  activity_logs: { label: "Nhật ký", href: () => "/logs" },
  store_orders: { label: "Đơn hàng", href: () => "/store/admin" },
  store_security_events: { label: "Sự kiện Store", href: () => "/store/admin" },
};

const citationInfo = (table: string) => CITATIONS[table] || { label: table, href: () => "/dashboard" };

const SEVERITY_ICONS: Record<string, any> = { critical: AlertTriangle, high: TrendingUp, medium: Activity, low: ShieldCheck };

const N8N_UI = "https://n8n.cham164.id.vn";

function WorkflowServingCard({ workflow, loading, lastExecutionId }: { workflow?: AutomationWorkflowDetail; loading: boolean; lastExecutionId?: string | null }) {
  const latest = workflow?.executions?.[0];
  const executionId = lastExecutionId || latest?.executionId || latest?.id || null;
  const executionHref = workflow?.id
    ? `${N8N_UI}/workflow/${workflow.id}${executionId ? `/executions/${encodeURIComponent(executionId)}` : ""}`
    : null;
  return (
    <Card className="overflow-hidden border-brand-400/20">
      <div className="relative p-3.5">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-brand-500/[0.08] via-transparent to-cyan-500/[0.04]" />
        <div className="relative">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-xl border border-brand-400/25 bg-brand-500/10 text-brand-200"><Workflow className="h-3.5 w-3.5" /></span>
              <div>
                <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-200">Workflow đang phục vụ</h2>
                <p className="mt-0.5 text-[8.5px] text-slate-600">n8n SOAR · AI Analyst pipeline</p>
              </div>
            </div>
            <Badge tone={workflow?.published !== false ? "low" : "neutral"} dot>{workflow?.published !== false ? "Published" : "Unpublished"}</Badge>
          </div>

          {loading && !workflow ? (
            <div className="mt-3 space-y-2"><Skeleton className="h-4 w-2/3 rounded" /><Skeleton className="h-12 rounded-lg" /></div>
          ) : (
            <>
              <Link href="/automation/ai-chat-analyst" className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 transition hover:border-brand-400/30 hover:bg-brand-500/[0.06]">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-slate-100">{workflow?.name || "Chat AI Phân tích SOC"}</p>
                  <p className="mt-0.5 truncate font-mono text-[8.5px] text-cyan-200/70">{workflow?.webhook || "/webhook/mg-ai-chat"}</p>
                </div>
                <ExternalLink className="h-3 w-3 shrink-0 text-brand-300" />
              </Link>

              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  { label: "Node", value: workflow?.nodeCount ?? 29 },
                  { label: "Sticky", value: workflow?.stickyNotes ?? 5 },
                  { label: "AI Agent", value: workflow?.aiAgentCount ?? 1 },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-white/[0.05] bg-black/20 px-2 py-1.5 text-center">
                    <p className="font-mono text-[12px] font-semibold text-slate-200">{item.value}</p>
                    <p className="text-[7.5px] uppercase tracking-wider text-slate-600">{item.label}</p>
                  </div>
                ))}
              </div>

              <div className="mt-2.5 rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-slate-500"><Activity className="h-2.5 w-2.5" /> Execution gần nhất</span>
                  <Badge tone={latest?.status === "failed" ? "critical" : latest ? "low" : "neutral"} dot className="text-[8px]">
                    {latest ? (latest.status === "success" ? "Thành công" : latest.status === "failed" ? "Thất bại" : latest.status) : "Chưa có"}
                  </Badge>
                </div>
                {executionId ? (
                  <>
                    <p className="mt-1.5 truncate font-mono text-[9px] text-slate-400">{executionId}</p>
                    <p className="mt-0.5 text-[8.5px] text-slate-600">{latest?.created_at || latest?.createdAt ? relativeTime(latest.created_at || latest.createdAt) : "phiên hiện tại"} · {latest?.durationMs ? `${latest.durationMs}ms` : "đang theo dõi"}</p>
                    <a href={executionHref!} target="_blank" rel="noreferrer" className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1.5 text-[9.5px] font-semibold text-cyan-200 transition hover:bg-cyan-500/20">
                      <span className="flex items-center gap-1.5"><ExternalLink className="h-3 w-3" /> Xem execution trong n8n</span>
                      <Clock className="h-2.5 w-2.5" />
                    </a>
                  </>
                ) : (
                  <p className="mt-1.5 rounded-lg border border-dashed border-white/[0.06] px-2.5 py-2 text-[9px] leading-relaxed text-slate-600">Chưa có execution nào. Hỏi AI Analyst để ghi nhận một phiên thực thi mới.</p>
                )}
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 text-[9px]">
                <Link href="/automation/ai-chat-analyst" className="font-medium text-brand-200 transition hover:text-brand-100">Chi tiết workflow & lịch sử →</Link>
                <a href={`${N8N_UI}/workflow/ai-chat-analyst`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-cyan-300/80 transition hover:text-cyan-200">n8n UI <ExternalLink className="h-2.5 w-2.5" /></a>
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function AIAnalystPage() {
  const { success, error: toastError } = useToast();
  const user = getUser();
  const suggestions = useApi<any>("/ai/suggestions");
  const models = useApi<any>("/ai/models");
  const insights = useApi<any>("/ai/insights");
  const overview = useApi<any>("/stats/overview");
  const conversations = useApi<any>("/ai/conversations");
  const aiWorkflow = useApi<{ data: AutomationWorkflowDetail }>("/automation/workflows/ai-chat-analyst", { refreshInterval: 30000 });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [feedbackDraft, setFeedbackDraft] = useState<FeedbackDraft | null>(null);
  const [feedbackSaving, setFeedbackSaving] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const autoSent = useRef(false);

  const lastAssistant = useMemo(
    () => [...messages].reverse().find((message) => message.role === "assistant" && message.meta && !message.meta.streaming),
    [messages],
  );
  const activeSuggestions: string[] = useMemo(() => {
    if (lastAssistant?.meta?.suggestions?.length) return lastAssistant.meta.suggestions.slice(0, 6);
    return suggestions.data?.data || [];
  }, [lastAssistant, suggestions.data]);

  const applyDone = useCallback((result: any, updateLast = true) => {
    const citations: Citation[] = Array.isArray(result.citations) ? result.citations : [];
    const meta: MessageMeta = {
      intent: result.intent,
      provider: result.provider,
      model: result.model,
      latencyMs: result.latencyMs,
      usage: result.usage || { prompt_tokens: 0, completion_tokens: 0 },
      citations,
      suggestions: Array.isArray(result.suggestions) ? result.suggestions : undefined,
      fallback: Boolean(result.fallback),
      fallbackSource: result.fallbackSource || null,
      fallbackReason: result.fallbackReason || null,
      feedback: null,
      streaming: false,
      executionId: result.executionId || result.workflowExecutionId || null,
      workflowId: result.workflowId || "ai-chat-analyst",
      n8nUrl: result.n8nUrl || null,
    };
    if (updateLast) {
      setMessages((current) => {
        const next = [...current];
        for (let index = next.length - 1; index >= 0; index -= 1) {
          if (next[index].role === "assistant") {
            next[index] = {
              ...next[index],
              id: result.message?.id || next[index].id,
              content: result.reply || next[index].content,
              created_at: result.message?.created_at || next[index].created_at,
              meta: { ...next[index].meta, ...meta },
            };
            break;
          }
        }
        return next;
      });
    }
    if (result.conversationId) setConversationId(result.conversationId);
    conversations.refetch();
    suggestions.refetch();
  }, [conversations, suggestions]);

  const send = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setMessages((current) => [
      ...current,
      { role: "user", content: trimmed, created_at: new Date().toISOString() },
      { role: "assistant", content: "", meta: { streaming: true } },
    ]);
    setInput("");
    setSending(true);
    setFeedbackDraft(null);
    const body = { message: trimmed, conversationId: conversationId || undefined };
    let streamedText = "";
    let gotMeta = false;
    let donePayload: any = null;
    let streamError = "";

    const patchLast = (updater: (message: ChatMessage) => ChatMessage) => {
      setMessages((current) => {
        const next = [...current];
        for (let index = next.length - 1; index >= 0; index -= 1) {
          if (next[index].role === "assistant") {
            next[index] = updater(next[index]);
            break;
          }
        }
        return next;
      });
    };

    try {
      await apiStream("/ai/chat/stream", {
        body,
        onEvent: (event, data) => {
          if (event === "meta") {
            gotMeta = true;
            if (data?.conversationId) setConversationId(data.conversationId);
            patchLast((message) => ({ ...message, meta: { ...message.meta, intent: data?.intent, streaming: true } }));
          } else if (event === "token") {
            streamedText += String(data?.token || "");
            patchLast((message) => ({ ...message, content: streamedText, meta: { ...message.meta, streaming: true } }));
          } else if (event === "done") {
            donePayload = data;
          } else if (event === "error") {
            streamError = data?.error || "Không thể hoàn tất phản hồi AI";
          }
        },
      });
      if (streamError) throw new Error(streamError);
      if (!donePayload) throw new Error("Không nhận được phản hồi hoàn chỉnh từ máy chủ");
      applyDone(donePayload);
    } catch (streamFailure) {
      if (gotMeta) {
        const message = streamFailure instanceof Error ? streamFailure.message : "Lỗi không xác định";
        patchLast((item) => ({
          ...item,
          content: item.content || "Tôi không thể hoàn thành yêu cầu đó. Vui lòng thử lại.",
          meta: { ...item.meta, streaming: false },
        }));
        toastError("Yêu cầu AI thất bại", message);
      } else {
        // Provider/streaming not available: fall back to the non-stream JSON endpoint.
        try {
          const response = await api<any>("/ai/chat", { method: "POST", body });
          applyDone(response.data || response);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Chuyên viên AI hiện không khả dụng";
          toastError("Yêu cầu AI thất bại", message);
          setMessages((current) => {
            const next = [...current];
            for (let index = next.length - 1; index >= 0; index -= 1) {
              if (next[index].role === "assistant") {
                if (error instanceof ApiError && error.status === 400) {
                  next.splice(index, 1);
                } else {
                  next[index] = {
                    ...next[index],
                    content: "Tôi không thể hoàn thành yêu cầu đó. Vui lòng kiểm tra kết nối tới API và thử lại.",
                    meta: { ...next[index].meta, streaming: false },
                  };
                }
                break;
              }
            }
            return next;
          });
        }
      }
    } finally {
      setSending(false);
    }
  }, [applyDone, conversationId, conversations, sending, suggestions, toastError]);

  useEffect(() => {
    const prompt = new URLSearchParams(window.location.search).get("prompt");
    if (prompt && !autoSent.current) {
      autoSent.current = true;
      send(prompt);
    }
  }, [send]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  const startNew = () => {
    setMessages([]);
    setConversationId(null);
    setInput("");
    setFeedbackDraft(null);
  };

  const openConversation = async (id: string) => {
    if (id === conversationId) return;
    setLoadingConversation(true);
    setFeedbackDraft(null);
    try {
      const response = await api<any>(`/ai/conversations/${id}`);
      const conversation = response.data;
      setConversationId(conversation.id);
      setMessages((conversation.messages || []).map((message: any) => {
        const metadata = message.metadata || {};
        return {
          id: message.id,
          role: message.role,
          content: message.content,
          created_at: message.created_at,
          meta: { ...metadata, feedback: message.feedback || null },
        };
      }));
    } catch (err) {
      toastError("Không thể tải cuộc điều tra", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setLoadingConversation(false);
    }
  };

  const removeConversation = async (id: string) => {
    try {
      await api(`/ai/conversations/${id}`, { method: "DELETE" });
      if (id === conversationId) startNew();
      conversations.refetch();
      success("Đã xóa cuộc điều tra");
    } catch (err) {
      toastError("Xóa thất bại", err instanceof Error ? err.message : "Lỗi không xác định");
    }
  };

  const startRename = (event: React.MouseEvent, conversation: any) => {
    event.stopPropagation();
    setEditingId(conversation.id);
    setEditingTitle(conversation.title || "");
  };

  const saveRename = async (event?: React.MouseEvent | React.KeyboardEvent, cancel = false) => {
    event?.stopPropagation();
    if (cancel) {
      setEditingId(null);
      return;
    }
    const title = editingTitle.replace(/\s+/g, " ").trim().slice(0, 200);
    if (!editingId) return;
    if (!title) {
      setEditingId(null);
      return;
    }
    try {
      await api(`/ai/conversations/${editingId}`, { method: "PATCH", body: { title } });
      setEditingId(null);
      conversations.refetch();
      success("Đã đổi tên cuộc điều tra");
    } catch (err) {
      toastError("Đổi tên thất bại", err instanceof Error ? err.message : "Lỗi không xác định");
    }
  };

  const openFeedback = (index: number, message: ChatMessage, rating: number) => {
    if (!message.id) return;
    setFeedbackDraft({
      index,
      messageId: message.id,
      rating,
      comment: message.meta?.feedback?.comment || "",
    });
  };

  const submitFeedback = async () => {
    if (!feedbackDraft) return;
    setFeedbackSaving(true);
    try {
      const response = await api<any>("/ai/feedback", {
        method: "POST",
        body: {
          messageId: feedbackDraft.messageId,
          rating: feedbackDraft.rating,
          comment: feedbackDraft.comment.trim() || undefined,
        },
      });
      const saved = response.data;
      setMessages((current) => current.map((message) => (
        message.id === feedbackDraft.messageId
          ? { ...message, meta: { ...message.meta, feedback: { id: saved.id, rating: saved.rating, comment: saved.comment } } }
          : message
      )));
      setFeedbackDraft(null);
      success("Đã lưu phản hồi");
    } catch (err) {
      toastError("Không thể lưu phản hồi", err instanceof Error ? err.message : "Lỗi không xác định");
    } finally {
      setFeedbackSaving(false);
    }
  };

  const copy = async (content: string, index: number) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(index);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      toastError("Không thể truy cập bộ nhớ tạm");
    }
  };

  const o = overview.data?.data;

  return (
    <div>
      <PageHeader
        title="Chuyên viên AI"
        subtitle="Trợ lý SOC dựa trên cảnh báo, mối đe dọa, tài sản và dữ liệu tuân thủ trực tiếp"
        icon={Bot}
        badge={<Badge tone="low" dot>trực tuyến</Badge>}
        actions={
          <>
            <Button icon={Plus} onClick={startNew}>Cuộc điều tra mới</Button>
            <Button variant="primary" icon={Sparkles} onClick={() => send("Tóm tắt tình hình an ninh hiện tại và đề xuất ba hành động ưu tiên.")} loading={sending}>Tóm tắt hàng ngày</Button>
          </>
        }
      />

      <div className="mb-4 xl:hidden">
        <WorkflowServingCard workflow={aiWorkflow.data?.data} loading={aiWorkflow.loading} lastExecutionId={lastAssistant?.meta?.executionId} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)] xl:grid-cols-[230px_minmax(0,1fr)_290px]">
        <Card className="hidden flex-col overflow-hidden lg:flex" style={{ height: "calc(100vh - 12.5rem)", minHeight: 520 }}>
          <div className="flex items-center justify-between border-b border-white/[0.05] px-3 py-2.5">
            <span className="text-[9px] font-medium uppercase tracking-[0.16em] text-slate-600">Điều tra</span>
            <button onClick={startNew} className="rounded p-1 text-slate-500 transition hover:bg-white/[0.06] hover:text-brand-300" aria-label="Cuộc điều tra mới"><Plus className="h-3.5 w-3.5" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {conversations.loading && !conversations.data && <Skeleton className="h-12 rounded-lg" />}
            {(conversations.data?.data || []).map((conversation: any) => (
              <div
                key={conversation.id}
                role="button"
                tabIndex={0}
                onClick={() => openConversation(conversation.id)}
                onKeyDown={(event) => { if (event.key === "Enter" && editingId !== conversation.id) openConversation(conversation.id); }}
                className={cn("group mb-1 cursor-pointer rounded-lg border px-2.5 py-2 transition", conversation.id === conversationId ? "border-brand-400/25 bg-brand-500/[0.08]" : "border-transparent hover:bg-white/[0.03]")}
              >
                <div className="flex items-start gap-2">
                  <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-slate-600" />
                  <div className="min-w-0 flex-1">
                    {editingId === conversation.id ? (
                      <div className="flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
                        <input
                          autoFocus
                          value={editingTitle}
                          onChange={(event) => setEditingTitle(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") { event.preventDefault(); saveRename(event); }
                            if (event.key === "Escape") { event.preventDefault(); saveRename(event, true); }
                          }}
                          className="w-full rounded border border-brand-400/30 bg-black/30 px-1.5 py-0.5 text-[10px] text-slate-100 outline-none"
                          aria-label="Tên cuộc điều tra"
                        />
                        <button onClick={(event) => saveRename(event)} className="rounded p-0.5 text-brand-300 hover:bg-white/[0.06]" aria-label="Lưu tên"><Check className="h-3 w-3" /></button>
                        <button onClick={(event) => { event.stopPropagation(); setEditingId(null); }} className="rounded p-0.5 text-slate-500 hover:bg-white/[0.06]" aria-label="Hủy đổi tên"><X className="h-3 w-3" /></button>
                      </div>
                    ) : (
                      <p className="truncate text-[10.5px] text-slate-300">{conversation.title || "Cuộc điều tra chưa đặt tên"}</p>
                    )}
                    <p className="mt-0.5 text-[8.5px] text-slate-700">{conversation.message_count} tin nhắn · {relativeTime(conversation.updated_at)}</p>
                  </div>
                  <div className="flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button onClick={(event) => startRename(event, conversation)} className="rounded p-0.5 text-slate-500 transition hover:text-brand-300" aria-label="Đổi tên cuộc điều tra"><Pencil className="h-3 w-3" /></button>
                    <button onClick={(event) => { event.stopPropagation(); removeConversation(conversation.id); }} className="rounded p-0.5 text-slate-500 transition hover:text-critical" aria-label="Xóa cuộc điều tra"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </div>
              </div>
            ))}
            {!conversations.loading && !(conversations.data?.data || []).length && (
              <p className="px-2 py-6 text-center text-[9px] text-slate-700">Chưa có cuộc điều tra nào</p>
            )}
          </div>
          <div className="border-t border-white/[0.05] p-2.5">
            <div className="flex items-center gap-1.5 text-[9px] text-slate-600"><span className="h-1.5 w-1.5 rounded-full bg-low" /> Công cụ phân tích được kết nối</div>
          </div>
        </Card>

        <Card className="flex flex-col overflow-hidden" style={{ height: "calc(100vh - 12.5rem)", minHeight: 520 }}>
          <div className="flex items-center justify-between gap-2 border-b border-white/[0.05] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg border border-brand-400/25 bg-brand-500/10"><Bot className="h-3 w-3 text-brand-300" /></div>
              <div>
                <p className="text-[11px] font-medium text-slate-200">Nhà phân tích MedicareGuard</p>
                <p className="text-[8.5px] text-slate-600">
                  Dựa trên dữ liệu SOC trực tiếp · {messages.length} tin nhắn
                  {lastAssistant?.meta?.provider ? ` · ${lastAssistant.meta.provider}/${lastAssistant.meta.model || "auto"}` : ""}
                </p>
              </div>
            </div>
            <Badge tone={lastAssistant?.meta?.fallback ? "medium" : "info"} dot>
              {lastAssistant?.meta?.fallback ? "database fallback" : lastAssistant?.meta?.provider || "LLM + RAG"}
            </Badge>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
            {loadingConversation ? (
              <div className="space-y-3">{Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-16 rounded-xl" />)}</div>
            ) : !messages.length ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="relative">
                  <div className="absolute inset-0 rounded-full bg-brand-500/20 blur-2xl" />
                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-400/25 bg-gradient-to-br from-brand-500/20 to-cyan-500/10">
                    <Bot className="h-6 w-6 text-brand-200" />
                  </div>
                </div>
                <h2 className="mt-4 font-display text-lg font-semibold text-white">Tôi có thể giúp điều tra bằng cách nào?</h2>
                <p className="mt-1 max-w-md text-[11px] leading-relaxed text-slate-500">Hỏi về cảnh báo trực tiếp, tác nhân đe dọa, mức phơi nhiễm tài sản, rủi ro SLA hoặc tình hình tuân thủ. Mọi câu trả lời đều dựa trên cơ sở dữ liệu SOC.</p>
                <div className="mt-4 flex max-w-lg flex-wrap justify-center gap-2">
                  {(suggestions.data?.data || []).slice(0, 6).map((suggestion: string) => (
                    <button key={suggestion} onClick={() => send(suggestion)} className="rounded-full border border-white/[0.07] bg-white/[0.02] px-3 py-1.5 text-[10px] text-slate-400 transition hover:border-brand-400/30 hover:bg-brand-500/[0.06] hover:text-brand-200">{suggestion}</button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((message, index) => {
                  const meta = message.meta || {};
                  const citations = meta.citations || [];
                  const feedback = meta.feedback;
                  const usage = meta.usage;
                  const totalTokens = (usage?.prompt_tokens || 0) + (usage?.completion_tokens || 0);
                  return (
                    <div key={message.id || index} className={cn("flex gap-2.5", message.role === "user" ? "flex-row-reverse" : "")}>
                      {message.role === "user" ? (
                        <Avatar name={user?.fullName} email={user?.email} size="sm" />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-brand-400/25 bg-brand-500/15"><Bot className="h-4 w-4 text-brand-300" /></div>
                      )}
                      <div className={cn("max-w-[88%] min-w-0", message.role === "user" ? "items-end text-right" : "")}>
                        <div className={cn("rounded-2xl border px-3.5 py-2.5 text-left text-[11.5px]", message.role === "user" ? "rounded-tr-sm border-brand-400/20 bg-brand-600/20 text-slate-100" : "rounded-tl-sm border-white/[0.06] bg-white/[0.025] text-slate-300")}>
                          {message.role === "assistant" ? (
                            message.content ? (
                              <Markdown content={message.content} className="text-[11.5px]" />
                            ) : (
                              <div className="flex items-center gap-1 py-1">
                                {[0, 1, 2].map((dot) => <span key={dot} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-300" style={{ animationDelay: `${dot * 120}ms` }} />)}
                                <span className="ml-2 text-[9px] text-slate-600">{meta.streaming ? "Đang truyền phản hồi…" : "Đang phân tích…"}</span>
                              </div>
                            )
                          ) : <p className="whitespace-pre-wrap leading-relaxed">{message.content}</p>}
                        </div>

                        {message.role === "assistant" && (
                          <>
                            {(meta.provider || meta.model || meta.latencyMs != null || usage || meta.intent) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1">
                                {meta.provider && <Badge tone={meta.fallback ? "medium" : "info"}>{meta.provider}</Badge>}
                                {meta.model && <span className="font-mono text-[8.5px] text-slate-500">{meta.model}</span>}
                                {meta.latencyMs != null && <span className="flex items-center gap-1 text-[8.5px] text-slate-600"><Clock className="h-2.5 w-2.5" /> {meta.latencyMs}ms</span>}
                                {usage && <span className="text-[8.5px] text-slate-600">{formatNumber(totalTokens)} tokens ({formatNumber(usage.prompt_tokens || 0)} vào / {formatNumber(usage.completion_tokens || 0)} ra)</span>}
                                {meta.intent && <Badge tone="info">{titleCase(String(meta.intent))}</Badge>}
                                {meta.fallback && <span className="text-[8.5px] text-medium">nguồn: database fallback</span>}
                                {meta.executionId && (
                                  <a href={meta.n8nUrl || `${N8N_UI}/workflow/${meta.workflowId || "ai-chat-analyst"}/executions/${encodeURIComponent(meta.executionId)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-md border border-cyan-400/25 bg-cyan-500/10 px-1.5 py-0.5 text-[8.5px] font-medium text-cyan-200 transition hover:bg-cyan-500/20">
                                    <ExternalLink className="h-2.5 w-2.5" /> Xem execution trong n8n
                                  </a>
                                )}
                                <button onClick={() => copy(message.content, index)} className="flex items-center gap-1 text-[8.5px] text-slate-700 transition hover:text-brand-300">
                                  {copied === index ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />} {copied === index ? "Đã sao chép" : "Sao chép"}
                                </button>
                              </div>
                            )}

                            {citations.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                                {citations.map((citation) => {
                                  const info = citationInfo(citation.table);
                                  return (
                                    <Link
                                      key={`${citation.table}:${citation.id}`}
                                      href={info.href(citation.id)}
                                      title={citation.snippet || `${citation.table}:${citation.id}`}
                                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.07] bg-white/[0.02] px-1.5 py-0.5 text-[8.5px] text-slate-400 transition hover:border-brand-400/30 hover:bg-brand-500/[0.08] hover:text-brand-200"
                                    >
                                      <span>{info.label}</span>
                                      <span className="font-mono text-slate-600">{citation.table}:{citation.id.slice(0, 8)}</span>
                                      <ExternalLink className="h-2.5 w-2.5" />
                                    </Link>
                                  );
                                })}
                              </div>
                            )}

                            {message.id && (
                              <div className="mt-2 px-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    onClick={() => openFeedback(index, message, 5)}
                                    className={cn("flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[8.5px] transition", feedback && feedback.rating >= 4 ? "border-low/40 bg-low/10 text-low" : "border-white/[0.06] text-slate-500 hover:text-low")}
                                    aria-label="Phản hồi hữu ích"
                                    title="Hữu ích"
                                  >
                                    <ThumbsUp className="h-2.5 w-2.5" /> Hữu ích
                                  </button>
                                  <button
                                    onClick={() => openFeedback(index, message, 1)}
                                    className={cn("flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[8.5px] transition", feedback && feedback.rating <= 2 ? "border-critical/40 bg-critical/10 text-critical" : "border-white/[0.06] text-slate-500 hover:text-critical")}
                                    aria-label="Phản hồi chưa tốt"
                                    title="Chưa tốt"
                                  >
                                    <ThumbsDown className="h-2.5 w-2.5" /> Chưa tốt
                                  </button>
                                  {feedback && feedbackDraft?.messageId !== message.id && (
                                    <span className="text-[8.5px] text-slate-600">
                                      Đã lưu {feedback.rating}/5{feedback.comment ? ` · “${feedback.comment}”` : ""}
                                    </span>
                                  )}
                                </div>
                                {feedbackDraft?.messageId === message.id && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-white/[0.06] bg-black/20 p-1.5">
                                    <span className="text-[8.5px] text-slate-500">{feedbackDraft.rating >= 4 ? "👍 Hữu ích" : "👎 Chưa tốt"}</span>
                                    <input
                                      value={feedbackDraft.comment}
                                      onChange={(event) => setFeedbackDraft({ ...feedbackDraft, comment: event.target.value })}
                                      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); submitFeedback(); } }}
                                      placeholder="Nhận xét (tùy chọn)"
                                      maxLength={1000}
                                      className="min-w-[160px] flex-1 rounded border border-white/[0.07] bg-transparent px-2 py-1 text-[9.5px] text-slate-200 outline-none focus:border-brand-400/40"
                                      aria-label="Nhận xét phản hồi"
                                    />
                                    <Button size="sm" variant="primary" onClick={submitFeedback} loading={feedbackSaving}>Lưu</Button>
                                    <button onClick={() => setFeedbackDraft(null)} className="rounded p-1 text-slate-500 hover:text-slate-300" aria-label="Hủy phản hồi"><X className="h-3 w-3" /></button>
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.05] p-3">
            <div className="rounded-xl border border-white/[0.07] bg-black/20 p-2 focus-within:border-brand-400/30">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(input); } }}
                rows={2}
                maxLength={4000}
                placeholder="Hỏi về cảnh báo, kẻ tấn công, rủi ro, SLA hoặc tuân thủ… (Enter để gửi, Shift+Enter để có dòng mới)"
                className="w-full resize-none bg-transparent px-1 py-1 text-[11.5px] text-slate-200 outline-none placeholder:text-slate-700"
              />
              <div className="flex items-center justify-between px-1 pt-1">
                <span className="flex items-center gap-1 text-[8.5px] text-slate-700"><Zap className="h-2.5 w-2.5" /> Trích dẫn nguồn PostgreSQL thật</span>
                <Button size="sm" variant="primary" icon={Send} onClick={() => send(input)} disabled={!input.trim() || sending} loading={sending}>Gửi</Button>
              </div>
            </div>
            {activeSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeSuggestions.slice(0, 4).map((suggestion: string) => (
                  <button key={suggestion} onClick={() => setInput(suggestion)} className="truncate rounded-full border border-white/[0.05] px-2 py-1 text-[8.5px] text-slate-600 transition hover:text-brand-300">{suggestion}</button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <div className="hidden space-y-3 xl:block">
          <WorkflowServingCard workflow={aiWorkflow.data?.data} loading={aiWorkflow.loading} lastExecutionId={lastAssistant?.meta?.executionId} />

          <Card className="p-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Bối cảnh trực tiếp</h2>
              <button onClick={overview.refetch} className="text-slate-600 transition hover:text-brand-300" aria-label="Làm mới bối cảnh"><RefreshCw className={cn("h-3 w-3", overview.refreshing && "animate-spin")} /></button>
            </div>
            <div className="mt-2.5 space-y-2">
              {[
                { label: "Cảnh báo đang mở", value: o?.open_alerts, icon: AlertTriangle },
                { label: "Cảnh báo nghiêm trọng", value: o?.critical_alerts, icon: Zap },
                { label: "Sự cố đang mở", value: o?.open_incidents, icon: Activity },
                { label: "Tài sản rủi ro cao", value: o?.high_risk_assets, icon: Cpu },
                { label: "Điểm tuân thủ", value: o ? `${o.compliance_score}%` : undefined, icon: ShieldCheck },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded-lg border border-white/[0.04] bg-white/[0.015] px-2.5 py-1.5">
                  <span className="flex items-center gap-1.5 text-[9.5px] text-slate-600"><item.icon className="h-3 w-3" /> {item.label}</span>
                  <span className="font-mono text-[10px] text-slate-300">{item.value === undefined ? "—" : typeof item.value === "number" ? formatNumber(item.value) : item.value}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-3.5">
            <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Thông tin chi tiết từ AI</h2>
            <div className="mt-2.5 space-y-2">
              {(insights.data?.data || []).map((insight: any) => {
                const Icon = SEVERITY_ICONS[insight.severity] || Activity;
                return (
                  <button key={insight.id} onClick={() => send(`${insight.title}. ${insight.detail} Chúng ta nên làm gì tiếp theo?`)} className="w-full rounded-xl border border-white/[0.05] bg-white/[0.015] p-2.5 text-left transition hover:border-brand-400/20 hover:bg-white/[0.035]">
                    <div className="flex items-start gap-2">
                      <Icon className={cn("mt-0.5 h-3 w-3 shrink-0", insight.severity === "critical" ? "text-critical" : insight.severity === "high" ? "text-high" : "text-brand-300")} />
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium leading-snug text-slate-300">{insight.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-[8.5px] leading-relaxed text-slate-600">{insight.detail}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
              {insights.loading && !insights.data && <Skeleton className="h-14 rounded-xl" />}
            </div>
          </Card>

          <Card className="p-3.5">
            <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Provider LLM</h2>
            <div className="mt-2.5 space-y-2">
              {(models.data?.data || []).slice(0, 5).map((item: any) => (
                <div key={`${item.provider}:${item.id}`} className="rounded-lg border border-white/[0.04] bg-white/[0.015] px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-[9px] text-slate-300">{item.provider}</span>
                    <Badge tone={item.available ? "low" : "neutral"} dot>{item.available ? "sẵn sàng" : "chưa cấu hình"}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[8.5px] text-slate-600">{item.name}</p>
                </div>
              ))}
              {models.loading && !models.data && <Skeleton className="h-12 rounded-lg" />}
            </div>
          </Card>

          <Card className="p-3.5">
            <div className="flex items-center gap-2">
              <Clock className="h-3 w-3 text-slate-600" />
              <p className="text-[9px] text-slate-600">Câu trả lời trích dẫn các bảng trực tiếp. Xác minh đầu ra AI trước khi thực hiện hành động phá hoại.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
