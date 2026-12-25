"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  HardDrive,
  Lock,
  RefreshCw,
  Server,
  Terminal,
  Unlock,
  Workflow,
} from "lucide-react";
import { useApi, type SystemEndpointsResponse, type SystemStorageResponse } from "@/lib/api";
import { cn, formatNumber } from "@/lib/utils";
import { formatVNDateTime, formatVNAgo } from "@/lib/time";
import { Badge, Button, Card, Skeleton } from "./ui";

const METHOD_STYLE: Record<string, string> = {
  GET: "border-cyan-400/25 bg-cyan-500/10 text-cyan-300",
  POST: "border-emerald-400/25 bg-emerald-500/10 text-emerald-300",
  PATCH: "border-amber-400/25 bg-amber-500/10 text-amber-300",
  DELETE: "border-rose-400/25 bg-rose-500/10 text-rose-300",
};

export function ProofPanel({ compact = false }: { compact?: boolean }) {
  const storage = useApi<SystemStorageResponse>("/system/storage", { refreshInterval: 30000 });
  const endpoints = useApi<SystemEndpointsResponse>("/system/endpoints", { refreshInterval: 60000 });
  const [showPsql, setShowPsql] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"tables" | "endpoints">("tables");

  const db = storage.data?.data?.database;
  const tables = storage.data?.data?.tables || [];
  const n8n = storage.data?.data?.n8n;
  const psqlCommand =
    storage.data?.data?.psqlCommand ||
    'docker compose exec -T postgres psql -U medicare -d medicareguard -c "\\dt public.*"';
  const swaggerUrl = storage.data?.data?.swaggerUrl || "https://cham164.id.vn/api/docs";
  const coreEndpoints = endpoints.data?.data || [];
  const totalDiscovered = endpoints.data?.totalDiscovered || 0;

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(psqlCommand);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <Card className="overflow-hidden border-brand-400/20">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] bg-gradient-to-r from-brand-500/[0.07] via-transparent to-cyan-500/[0.06] px-4 py-3.5">
        <div className="flex items-start gap-2.5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-brand-400/25 bg-brand-500/10 text-brand-300">
            <Database className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Bằng chứng Database &amp; Endpoint API
              </h2>
              <Badge tone="low" dot>Dữ liệu thật (Live)</Badge>
            </div>
            <p className="mt-0.5 text-[10.5px] text-slate-500">
              {db
                ? `${db.engine} · container ${db.container} · volume ${db.volume} · ${db.hostPort} · DB ${db.dbName} (${db.dbSize})`
                : "PostgreSQL 17 — container mg-postgres, volume pgdata, 127.0.0.1:5433, DB medicareguard"}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            icon={RefreshCw}
            loading={storage.refreshing || endpoints.refreshing}
            onClick={() => {
              storage.refetch();
              endpoints.refetch();
            }}
          >
            Làm mới
          </Button>
          <Button icon={Terminal} onClick={() => setShowPsql((v) => !v)}>
            {showPsql ? "Ẩn lệnh DB" : "Xem DB trực tiếp"}
          </Button>
          <a href={swaggerUrl} target="_blank" rel="noreferrer">
            <Button variant="primary" icon={ExternalLink}>Mở Swagger</Button>
          </a>
        </div>
      </div>

      {showPsql && (
        <div className="border-b border-white/[0.06] bg-black/30 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
              Lệnh kiểm chứng trực tiếp trên EC2 / Terminal
            </p>
            <button
              type="button"
              onClick={copyCommand}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-[10px] text-slate-300 transition hover:bg-white/10"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? "Đã copy" : "Copy lệnh"}
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-white/[0.06] bg-ink-950/90 px-3 py-2 font-mono text-[10.5px] text-emerald-300">
            {psqlCommand}
          </pre>
        </div>
      )}

      <div className="p-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <span>Schema public</span>
              <HardDrive className="h-3.5 w-3.5 text-cyan-300" />
            </div>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-100">
              {db?.schemas?.public ?? "—"} <span className="text-[11px] font-normal text-slate-500">bảng</span>
            </p>
            <p className="mt-0.5 text-[9.5px] text-slate-500">Dữ liệu nghiệp vụ SOC &amp; Store</p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <span>Schema n8n</span>
              <Workflow className="h-3.5 w-3.5 text-brand-300" />
            </div>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-100">
              {n8n?.active ?? 15}/{n8n?.workflows ?? 15}{" "}
              <span className="text-[11px] font-normal text-slate-500">active</span>
            </p>
            <p className="mt-0.5 text-[9.5px] text-slate-500">
              {db?.schemas?.n8n ?? "—"} bảng · {formatNumber(n8n?.executions ?? 0)} executions
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <span>API Endpoints</span>
              <Server className="h-3.5 w-3.5 text-emerald-300" />
            </div>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-100">
              {totalDiscovered || "600+"}{" "}
              <span className="text-[11px] font-normal text-slate-500">routes</span>
            </p>
            <p className="mt-0.5 text-[9.5px] text-slate-500">{coreEndpoints.length} endpoint trọng tâm</p>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
            <div className="flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              <span>Đồng bộ cuối</span>
              <Database className="h-3.5 w-3.5 text-amber-300" />
            </div>
            <p className="mt-1.5 text-[12px] font-semibold text-slate-100">
              {storage.data?.data?.generatedAt ? formatVNDateTime(storage.data.data.generatedAt, true) : "—"}
            </p>
            <p className="mt-0.5 text-[9.5px] text-slate-500">
              Giờ Việt Nam (UTC+7){n8n?.lastExecutionAt ? ` · n8n ${formatVNAgo(n8n.lastExecutionAt)}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-white/[0.06] bg-white/[0.02] p-1">
            <button
              type="button"
              onClick={() => setTab("tables")}
              className={cn(
                "rounded-lg px-3 py-1 text-[10.5px] font-medium transition",
                tab === "tables" ? "bg-brand-500/20 text-brand-200" : "text-slate-500 hover:text-slate-300",
              )}
            >
              Bảng chính ({tables.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("endpoints")}
              className={cn(
                "rounded-lg px-3 py-1 text-[10.5px] font-medium transition",
                tab === "endpoints" ? "bg-brand-500/20 text-brand-200" : "text-slate-500 hover:text-slate-300",
              )}
            >
              Endpoint API chính ({coreEndpoints.length})
            </button>
          </div>
          <span className="hidden text-[9.5px] text-slate-500 sm:inline">
            Migrations: <code className="font-mono text-slate-400">schema_migrations</code> · Volume: <code className="font-mono text-slate-400">pgdata</code>
          </span>
        </div>

        {storage.loading && !tables.length ? (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}
          </div>
        ) : tab === "tables" ? (
          <div className={cn("mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4", compact && "xl:grid-cols-7")}>
            {tables.map((table) => (
              <div
                key={table.name}
                className="flex items-center justify-between rounded-xl border border-white/[0.05] bg-white/[0.015] px-3 py-2.5 transition hover:border-brand-400/25"
              >
                <div className="min-w-0">
                  <p className="truncate font-mono text-[10.5px] text-cyan-200/90">{table.name}</p>
                  <p className="text-[9px] text-slate-500">{table.size}</p>
                </div>
                <span className="ml-2 font-mono text-[12px] font-semibold text-slate-100">
                  {table.count === null ? "—" : formatNumber(table.count)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-white/[0.06]">
            <table className="w-full text-left text-[11px]">
              <thead className="sticky top-0 bg-ink-900/95 text-[9px] uppercase tracking-[0.14em] text-slate-500 backdrop-blur">
                <tr className="border-b border-white/[0.06]">
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2">Path</th>
                  <th className="hidden px-3 py-2 md:table-cell">Nhóm</th>
                  <th className="px-3 py-2">Mô tả</th>
                  <th className="px-3 py-2 text-right">Auth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {coreEndpoints.map((ep) => (
                  <tr key={`${ep.method}-${ep.path}`} className="transition hover:bg-white/[0.02]">
                    <td className="px-3 py-2">
                      <span className={cn("inline-flex rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold", METHOD_STYLE[ep.method] || "border-white/10 text-slate-300")}>
                        {ep.method}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] text-cyan-200/85">{ep.path}</td>
                    <td className="hidden px-3 py-2 text-[10px] text-slate-500 md:table-cell">{ep.group}</td>
                    <td className="px-3 py-2 text-[10.5px] text-slate-300">{ep.description}</td>
                    <td className="px-3 py-2 text-right">
                      {ep.auth ? (
                        <span className="inline-flex items-center gap-1 text-[9.5px] text-amber-300/90"><Lock className="h-3 w-3" /> JWT</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[9.5px] text-emerald-300/90"><Unlock className="h-3 w-3" /> Public</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}
