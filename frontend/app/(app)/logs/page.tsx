"use client";

import { useMemo, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import { buildQuery, useApi, useDebounced } from "@/lib/api";
import { formatDate, formatNumber } from "@/lib/utils";
import { DataTable, type Column } from "@/components/DataTable";
import { Badge, Button, Card, Input, PageHeader, Select } from "@/components/ui";

type ActivityLog = {
  id: string;
  level: string;
  event_type: string;
  actor_name?: string | null;
  actor_email?: string | null;
  resource?: string | null;
  action?: string | null;
  message: string;
  created_at: string;
  metadata?: Record<string, unknown> | null;
};

const LEVEL_TONE: Record<string, string> = {
  error: "critical",
  warning: "warning",
  warn: "warning",
  success: "low",
  info: "neutral",
};

const aggregateEvidence = (log: ActivityLog) => {
  const metadata = log.metadata;
  if (log.resource !== "insider_threat" || metadata?.workflowId !== "insider-threat-detection") return "—";
  return [
    `${formatNumber(Number(metadata.riskScore))}/100`,
    `${formatNumber(Number(metadata.eventCount))} sự kiện`,
    `${formatNumber(Number(metadata.offHoursEvents))} ngoài giờ`,
    `${formatNumber(Number(metadata.bulkChanges))} thay đổi hàng loạt`,
  ].join(" · ");
};

export default function ActivityLogsPage() {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [resource, setResource] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(search.trim());
  const path = `/logs${buildQuery({ q: query, level, resource, page, limit: 50 })}`;
  const { data, loading, error, refetch, refreshing } = useApi<any>(path, { refreshInterval: 30000 });
  const logs: ActivityLog[] = data?.data || [];
  const pagination = data?.pagination;

  const columns = useMemo<Column<ActivityLog>[]>(() => [
    {
      key: "created_at",
      header: "Thời gian",
      width: "145px",
      render: (row) => <span className="text-[10px] text-slate-500">{formatDate(row.created_at)}</span>,
    },
    {
      key: "level",
      header: "Mức độ",
      width: "90px",
      render: (row) => <Badge tone={LEVEL_TONE[row.level] || "neutral"} dot>{row.level}</Badge>,
    },
    {
      key: "event_type",
      header: "Sự kiện",
      width: "160px",
      render: (row) => (
        <div>
          <p className="text-[10px] text-slate-300">{row.event_type}</p>
          <p className="mt-0.5 text-[9px] text-slate-600">{[row.resource, row.action].filter(Boolean).join(" · ") || "—"}</p>
        </div>
      ),
    },
    {
      key: "message",
      header: "Chi tiết",
      render: (row) => (
        <div>
          <p className="max-w-[360px] truncate text-[10px] text-slate-300">{row.message}</p>
          {row.resource === "insider_threat" && (
            <p className="mt-1 text-[9px] text-cyan-300">{aggregateEvidence(row)}</p>
          )}
        </div>
      ),
    },
    {
      key: "actor",
      header: "Người thực hiện",
      width: "170px",
      render: (row) => <span className="text-[9.5px] text-slate-500">{row.actor_name || row.actor_email || "Hệ thống"}</span>,
    },
  ], []);

  return (
    <div>
      <PageHeader
        title="Nhật ký hoạt động"
        subtitle="Sự kiện kiểm toán và bằng chứng bảo mật từ API MedicareGuard"
        icon={Activity}
        badge={<Badge tone="info" dot>{formatNumber(Number(pagination?.total || 0))} bản ghi</Badge>}
        actions={<Button icon={RefreshCw} onClick={refetch} loading={refreshing}>Làm mới</Button>}
      />

      <Card className="mb-4 p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_210px]">
          <Input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm trong thông điệp, người thực hiện hoặc sự kiện…"
            aria-label="Tìm nhật ký hoạt động"
          />
          <Select value={level} onChange={(event) => { setLevel(event.target.value); setPage(1); }}>
            <option value="">Mọi mức độ</option>
            <option value="info">Thông tin</option>
            <option value="success">Thành công</option>
            <option value="warning">Cảnh báo</option>
            <option value="error">Lỗi</option>
          </Select>
          <Select value={resource} onChange={(event) => { setResource(event.target.value); setPage(1); }}>
            <option value="">Mọi tài nguyên</option>
            <option value="insider_threat">Bằng chứng Workflow 12</option>
          </Select>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <DataTable
          rows={logs}
          columns={columns}
          loading={loading}
          error={error}
          emptyTitle="Chưa có nhật ký phù hợp"
          emptyMessage="Thử thay đổi bộ lọc hoặc cụm từ tìm kiếm."
        />
        {!loading && !error && pagination && pagination.pages > 1 && (
          <div className="flex items-center justify-between border-t border-white/[0.05] px-4 py-3">
            <span className="text-[10px] text-slate-600">
              Trang {pagination.page} / {pagination.pages} · {formatNumber(pagination.total)} bản ghi
            </span>
            <div className="flex gap-2">
              <Button size="sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Trước</Button>
              <Button size="sm" disabled={page >= pagination.pages} onClick={() => setPage((current) => current + 1)}>Tiếp</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
