"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Download, FileSearch, Info, RefreshCw, ScrollText, ShieldCheck, XCircle } from "lucide-react";
import { apiDownload, buildQuery, useApi, useDebounced } from "@/lib/api";
import { cn, formatDate, formatNumber, relativeTime, titleCase } from "@/lib/utils";
import { ActivityTimelineChart } from "@/components/charts";
import { DataTable, type Column } from "@/components/DataTable";
import { WorkflowPanel } from "@/components/WorkflowPanel";
import { useToast } from "@/components/toast";
import {
  Badge,
  Button,
  Card,
  ErrorState,
  KeyValue,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  Tabs,
} from "@/components/ui";

const LEVELS = ["info", "warn", "error", "debug"];

const levelStyles: Record<string, string> = {
  info: "border-brand-400/25 bg-brand-500/10 text-brand-300",
  warn: "border-medium/25 bg-medium/10 text-amber-200",
  error: "border-critical/25 bg-critical/10 text-critical",
  debug: "border-white/10 bg-white/5 text-slate-500",
};

const levelIcons: Record<string, any> = { info: Info, warn: AlertTriangle, error: XCircle, debug: Activity };

export default function LogsPage() {
  const { success, error: toastError } = useToast();
  const [tab, setTab] = useState("activity");
  const [page, setPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [eventType, setEventType] = useState("");
  const [selected, setSelected] = useState<{ kind: string; row: any } | null>(null);
  const [exporting, setExporting] = useState(false);
  const query = useDebounced(search, 300);

  const stats = useApi<any>("/logs/stats", { refreshInterval: 30000 });
  const activityPath = useMemo(
    () => `/logs${buildQuery({ page, limit: 15, q: query || undefined, level: level || undefined, event_type: eventType || undefined })}`,
    [page, query, level, eventType],
  );
  const auditPath = useMemo(() => `/logs/audit${buildQuery({ page: auditPage, limit: 15, q: query || undefined })}`, [auditPage, query]);
  const activity = useApi<any>(activityPath, { refreshInterval: 15000 });
  const audit = useApi<any>(tab === "audit" ? auditPath : null, { refreshInterval: 15000 });

  useEffect(() => { setPage(1); setAuditPage(1); }, [query, level, eventType]);

  const statsData = stats.data?.data;
  const byLevel = statsData?.byLevel || [];
  const byType = statsData?.byType || [];
  const perHour = statsData?.perHour || [];
  const levelCount = (name: string) => byLevel.find((item: any) => item.level === name)?.total || 0;
  const total = byLevel.reduce((sum: number, item: any) => sum + item.total, 0);
  const last24h = perHour.reduce((sum: number, item: any) => sum + item.total, 0);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await apiDownload(`/logs/export${buildQuery({ q: query || undefined, level: level || undefined, event_type: eventType || undefined })}`, `medicareguard-logs-${Date.now()}.csv`);
      success("Xuất thành công", "Nhật ký hoạt động đã được xuất dưới dạng CSV.");
    } catch (err) {
      toastError("Xuất thất bại", err instanceof Error ? err.message : "Không thể xuất nhật ký");
    } finally {
      setExporting(false);
    }
  };

  const activityColumns: Column[] = [
    {
      key: "created_at",
      header: "Thời gian",
      width: "120px",
      render: (row) => (
        <div>
          <p className="text-[10px] text-slate-400">{formatDate(row.created_at, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</p>
          <p className="text-[8.5px] text-slate-700">{relativeTime(row.created_at)}</p>
        </div>
      ),
    },
    {
      key: "level",
      header: "Mức",
      width: "84px",
      render: (row) => {
        const Icon = levelIcons[row.level] || Info;
        return <span className={cn("chip capitalize", levelStyles[row.level])}><Icon className="h-2.5 w-2.5" />{row.level}</span>;
      },
    },
    {
      key: "event_type",
      header: "Sự kiện",
      width: "120px",
      render: (row) => <span className="rounded border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[9px] text-slate-500">{row.event_type}</span>,
    },
    {
      key: "message",
      header: "Tin nhắn",
      render: (row) => <p className="max-w-[340px] truncate text-[11.5px] text-slate-300">{row.message || "—"}</p>,
    },
    {
      key: "actor",
      header: "Tác nhân",
      width: "130px",
      render: (row) => <span className="block max-w-[140px] truncate text-[10px] text-slate-500">{row.actor_name || row.actor_email || "hệ thống"}</span>,
    },
    { key: "resource", header: "Tài nguyên", width: "100px", render: (row) => <span className="text-[10px] text-slate-600">{row.resource || "—"}</span> },
    { key: "source_ip", header: "IP nguồn", width: "105px", render: (row) => <span className="font-mono text-[9.5px] text-slate-600">{row.source_ip || "—"}</span> },
  ];

  const auditColumns: Column[] = [
    {
      key: "created_at",
      header: "Thời gian",
      width: "120px",
      render: (row) => <span className="text-[10px] text-slate-400">{formatDate(row.created_at, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>,
    },
    { key: "actor_email", header: "Tác nhân", width: "155px", render: (row) => <span className="max-w-[170px] truncate font-mono text-[9.5px] text-slate-500">{row.actor_email || "hệ thống"}</span> },
    {
      key: "action",
      header: "Hành động",
      width: "120px",
      render: (row) => <span className="rounded border border-brand-400/20 bg-brand-500/10 px-1.5 py-0.5 text-[9px] text-brand-300">{titleCase(row.action)}</span>,
    },
    { key: "resource", header: "Tài nguyên", width: "120px", render: (row) => <span className="text-[10px] text-slate-400">{row.resource}</span> },
    { key: "resource_id", header: "ID đối tượng", width: "140px", render: (row) => <span className="font-mono text-[9px] text-slate-700">{row.resource_id ? `${String(row.resource_id).slice(0, 14)}…` : "—"}</span> },
    { key: "ip_address", header: "Địa chỉ IP", width: "100px", render: (row) => <span className="font-mono text-[9.5px] text-slate-600">{row.ip_address || "—"}</span> },
    {
      key: "details",
      header: "Chi tiết",
      render: (row) => <span className="block max-w-[220px] truncate font-mono text-[9px] text-slate-600">{JSON.stringify(row.details || {})}</span>,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Nhật ký hoạt động"
        subtitle="Bằng chứng kiểm toán và dữ liệu đo từ xa trên toàn nền tảng SOC"
        icon={ScrollText}
        badge={<Badge tone="low" dot>trực tiếp</Badge>}
        actions={
          <>
            <Button icon={RefreshCw} onClick={() => { activity.refetch(); stats.refetch(); if (tab === "audit") audit.refetch(); }} loading={activity.refreshing}>Làm mới</Button>
            <Button icon={Download} onClick={exportCsv} loading={exporting}>Xuất nhật ký</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.loading && !stats.data ? (
          Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-[112px] rounded-xl" />)
        ) : (
          <>
            <StatCard label="Tổng số sự kiện" value={formatNumber(total)} hint="Hồ sơ hoạt động được lưu giữ" icon={Activity} tone="brand" />
            <StatCard label="24 giờ qua" value={formatNumber(last24h)} hint="Lưu lượng trong ngày" icon={ShieldCheck} tone="cyan" />
            <StatCard label="Cảnh báo" value={formatNumber(levelCount("warn"))} hint="Yêu cầu xem xét" icon={AlertTriangle} tone="warning" />
            <StatCard label="Lỗi" value={formatNumber(levelCount("error"))} hint="Lỗi cần xử lý" icon={XCircle} tone="critical" />
          </>
        )}
      </div>

      <div className="mb-4 grid gap-4 xl:grid-cols-3">
        <Card className="p-4 xl:col-span-2">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-200">Khối lượng sự kiện</h2>
              <p className="mt-0.5 text-[11px] text-slate-600">Số sự kiện theo giờ trong 24 giờ qua</p>
            </div>
            <Badge>{formatNumber(last24h)} sự kiện</Badge>
          </div>
          <ActivityTimelineChart data={perHour} height={178} />
          <div className="mt-2 flex flex-wrap items-center gap-4">
            {LEVELS.map((item) => (
              <span key={item} className="flex items-center gap-1.5 text-[10px] text-slate-600">
                <span className={cn("h-1.5 w-1.5 rounded-full", item === "error" ? "bg-critical" : item === "warn" ? "bg-medium" : item === "info" ? "bg-brand-400" : "bg-slate-600")} />
                {titleCase(item)} <span className="text-slate-400">{levelCount(item)}</span>
              </span>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="font-display text-sm font-semibold text-slate-200">Các loại sự kiện</h2>
          <p className="mt-0.5 text-[11px] text-slate-600">Nguồn xuất hiện nhiều nhất</p>
          <div className="mt-3 space-y-2">
            {byType.slice(0, 7).map((item: any) => (
              <button key={item.event_type} onClick={() => { setEventType(item.event_type); setTab("activity"); }} className="w-full text-left">
                <div className="mb-1 flex items-center justify-between text-[10px]">
                  <span className="text-slate-500">{titleCase(item.event_type)}</span>
                  <span className="text-slate-400">{item.total}</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-400" style={{ width: `${(item.total / Math.max(byType[0]?.total || 1, 1)) * 100}%` }} />
                </div>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] p-3.5">
          <Tabs
            value={tab}
            onChange={(value) => { setTab(value); setSelected(null); }}
            tabs={[
              { key: "activity", label: "Luồng hoạt động", count: activity.data?.pagination?.total },
              { key: "audit", label: "Dấu vết kiểm toán", count: audit.data?.pagination?.total },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Tìm kiếm tin nhắn, tác nhân, IP…" className="w-full sm:w-60" />
            {tab === "activity" && (
              <>
                <Select value={level} onChange={(event) => setLevel(event.target.value)} className="w-28">
                  <option value="">Mức</option>
                  {LEVELS.map((item) => <option key={item} value={item}>{titleCase(item)}</option>)}
                </Select>
                <Select value={eventType} onChange={(event) => setEventType(event.target.value)} className="w-32">
                  <option value="">Loại sự kiện</option>
                  {byType.map((item: any) => <option key={item.event_type} value={item.event_type}>{titleCase(item.event_type)}</option>)}
                </Select>
              </>
            )}
          </div>
        </div>

        {tab === "activity" ? (
          activity.error && !activity.data ? (
            <ErrorState message={activity.error} onRetry={activity.refetch} />
          ) : (
            <DataTable
              rows={activity.data?.data}
              columns={activityColumns}
              loading={activity.loading && !activity.data}
              rowKey="id"
              onRowClick={(row) => setSelected({ kind: "activity", row })}
              emptyTitle="Không có sự kiện nào"
              emptyMessage="Điều chỉnh bộ lọc hoặc thử lại sau."
              footer={activity.data?.pagination ? <Pagination page={activity.data.pagination.page} pages={activity.data.pagination.pages} total={activity.data.pagination.total} limit={activity.data.pagination.limit} onPage={setPage} /> : null}
            />
          )
        ) : audit.error && !audit.data ? (
          <ErrorState message={audit.error} onRetry={audit.refetch} />
        ) : (
          <DataTable
            rows={audit.data?.data}
            columns={auditColumns}
            loading={audit.loading && !audit.data}
            rowKey="id"
            onRowClick={(row) => setSelected({ kind: "audit", row })}
            emptyTitle="Không có bản ghi kiểm toán"
            emptyMessage="Bản ghi kiểm toán sẽ xuất hiện khi người dùng thay đổi trạng thái."
            footer={audit.data?.pagination ? <Pagination page={audit.data.pagination.page} pages={audit.data.pagination.pages} total={audit.data.pagination.total} limit={audit.data.pagination.limit} onPage={setAuditPage} /> : null}
          />
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.kind === "audit" ? "Chi tiết sự kiện kiểm toán" : "Chi tiết sự kiện hoạt động"}
        description={selected ? formatDate(selected.row.created_at) : undefined}
        size="lg"
        footer={<Button variant="ghost" onClick={() => setSelected(null)}>Đóng</Button>}
      >
        {selected && (
          <div>
            <div className="flex items-center gap-2">
              <Badge tone={selected.kind === "audit" ? "info" : selected.row.level}>{selected.kind === "audit" ? titleCase(selected.row.action) : titleCase(selected.row.level)}</Badge>
              <Badge>{selected.kind === "audit" ? selected.row.resource : selected.row.event_type}</Badge>
              <span className="ml-auto font-mono text-[9px] text-slate-700">{selected.row.id}</span>
            </div>
            <div className="mt-3">
              {selected.kind === "activity" ? (
                <>
                  <KeyValue label="Tin nhắn" value={selected.row.message || "—"} />
                  <KeyValue label="Tác nhân" value={selected.row.actor_name || selected.row.actor_email || "hệ thống"} />
                  <KeyValue label="Tài nguyên" value={selected.row.resource || "—"} />
                  <KeyValue label="ID tài nguyên" value={selected.row.resource_id || "—"} mono />
                  <KeyValue label="IP nguồn" value={selected.row.source_ip || "—"} mono />
                  <KeyValue label="Tác nhân người dùng" value={selected.row.user_agent || "—"} />
                  <KeyValue label="Hành động" value={selected.row.action || "—"} />
                </>
              ) : (
                <>
                  <KeyValue label="Tác nhân" value={selected.row.actor_email || "hệ thống"} />
                  <KeyValue label="Hành động" value={titleCase(selected.row.action)} />
                  <KeyValue label="Tài nguyên" value={selected.row.resource} />
                  <KeyValue label="ID tài nguyên" value={selected.row.resource_id || "—"} mono />
                  <KeyValue label="Địa chỉ IP" value={selected.row.ip_address || "—"} mono />
                  <KeyValue label="Tác nhân người dùng" value={selected.row.user_agent || "—"} />
                </>
              )}
            </div>
            <p className="mt-3 text-[9px] uppercase tracking-[0.16em] text-slate-600">Siêu dữ liệu</p>
            <pre className="mt-1.5 max-h-56 overflow-auto rounded-xl border border-white/[0.06] bg-black/30 p-3 font-mono text-[10px] leading-relaxed text-slate-400">
              {JSON.stringify(selected.kind === "activity" ? selected.row.metadata || {} : selected.row.details || {}, null, 2)}
            </pre>
          </div>
        )}
      </Modal>

      <div className="mt-6">
        <WorkflowPanel
          workflowId="impossible-travel"
          title="Phát hiện Di chuyển Bất khả thi"
          badgeLabel="Impossible Travel"
        />
      </div>
    </div>
  );
}
