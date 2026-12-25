"use client";

import { useMemo, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import landTopology from "world-atlas/land-110m.json";
import { cn, countries, countryCode, countryFlag, countryName, formatNumber } from "@/lib/utils";

type Origin = {
  country: string;
  country_code: string;
  attacks: number;
  risk?: number;
  avg_risk?: number;
  high_risk?: number;
  lat?: number;
  lon?: number;
};

const coordsFor = (origin: Origin): [number, number] | null => {
  if (typeof origin.lat === "number" && typeof origin.lon === "number" && Number.isFinite(origin.lat) && Number.isFinite(origin.lon)) {
    return [origin.lon, origin.lat];
  }
  const rawCode = String(origin.country_code || "").toUpperCase();
  const code = rawCode && rawCode !== "UN" && countries[rawCode] ? rawCode : countryCode(origin.country);
  const info = code ? countries[code] : undefined;
  if (!info) return null;
  // GeoJSON/projection expects [lon, lat].
  return [info.lon, info.lat];
};

const WIDTH = 860;
const HEIGHT = 400;
const HQ: [number, number] = [106.66, 10.76];

const land = feature(landTopology as any, (landTopology as any).objects.land) as any;
const projection = geoNaturalEarth1().fitExtent(
  [
    [20, 18],
    [WIDTH - 20, HEIGHT - 16],
  ],
  land,
);
const pathGenerator = geoPath(projection);
const landPath = pathGenerator(land) || "";
const hq = projection(HQ) || [0, 0];

export function ThreatMap({ data, className }: { data: Origin[]; className?: string }) {
  const [active, setActive] = useState<(Origin & { x: number; y: number }) | null>(null);
  const markers = useMemo(() => {
    return (data || [])
      .map((origin) => {
        const coords = coordsFor(origin);
        if (!coords) return null;
        const point = projection(coords);
        if (!point) return null;
        return { ...origin, x: point[0], y: point[1] };
      })
      .filter(Boolean) as (Origin & { x: number; y: number })[];
  }, [data]);

  const maxAttacks = Math.max(1, ...markers.map((marker) => marker.attacks));
  const total = markers.reduce((sum, marker) => sum + marker.attacks, 0);

  return (
    <div className={cn("relative overflow-hidden rounded-xl border border-white/[0.05] bg-[#060b17]", className)}>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_300px_at_50%_0%,rgba(37,99,235,0.12),transparent_70%)]" />
      <div className="pointer-events-none absolute inset-0 bg-grid-faint [background-size:24px_24px] opacity-40" />

      <div className="relative flex items-center justify-between px-4 pt-4">
        <div className="flex items-center gap-2">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-critical opacity-75" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-critical" />
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.18em] text-slate-400">Bề mặt tấn công trực tiếp</span>
        </div>
        <div className="flex items-center gap-4 text-[10px] text-slate-500">
          <span><span className="font-medium text-white">{formatNumber(total)}</span> sự kiện</span>
          <span><span className="font-medium text-white">{markers.length}</span> nguồn</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="relative w-full" role="img" aria-label="Bản đồ nguồn gốc tấn công toàn cầu">
        <defs>
          <linearGradient id="landFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#15213c" />
            <stop offset="100%" stopColor="#0b1428" />
          </linearGradient>
          <linearGradient id="arcStroke" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.05" />
            <stop offset="60%" stopColor="#ff4d6d" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff8a3d" stopOpacity="0.9" />
          </linearGradient>
          <radialGradient id="hqGlow">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
        </defs>

        <path d={landPath} fill="url(#landFill)" stroke="rgba(96,165,250,0.2)" strokeWidth="0.7" strokeLinejoin="round" />

        {markers.map((marker) => {
          const midX = (marker.x + hq[0]) / 2;
          const midY = (marker.y + hq[1]) / 2 - Math.abs(marker.x - hq[0]) * 0.22 - 12;
          return (
            <path
              key={`arc-${marker.country_code}-${marker.country}`}
              d={`M ${marker.x} ${marker.y} Q ${midX} ${midY} ${hq[0]} ${hq[1]}`}
              fill="none"
              stroke="url(#arcStroke)"
              strokeWidth={1.1}
              strokeDasharray="5 8"
              opacity={0.7}
            >
              <animate attributeName="stroke-dashoffset" from="0" to="-52" dur={`${2.8 + (1 - marker.attacks / maxAttacks) * 2}s`} repeatCount="indefinite" />
            </path>
          );
        })}

        {markers.map((marker) => {
          const radius = 2.6 + (marker.attacks / maxAttacks) * 4.2;
          const isActive = active?.country_code === marker.country_code && active?.country === marker.country;
          return (
            <g
              key={`${marker.country_code}-${marker.country}`}
              onMouseEnter={() => setActive(marker)}
              onMouseLeave={() => setActive(null)}
              className="cursor-pointer"
            >
              <circle cx={marker.x} cy={marker.y} r={radius + 7} fill="transparent" />
              <circle cx={marker.x} cy={marker.y} r={radius} fill={isActive ? "#67e8f9" : "#ff4d6d"} opacity={0.95} />
              <circle cx={marker.x} cy={marker.y} r={radius} fill="none" stroke={isActive ? "#67e8f9" : "#ff8a3d"} strokeWidth="1" opacity="0.7">
                <animate attributeName="r" from={radius} to={radius + 16} dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" from="0.65" to="0" dur="2.4s" repeatCount="indefinite" />
              </circle>
            </g>
          );
        })}

        <g transform={`translate(${hq[0]} ${hq[1]})`} className="mg-reticle-ring" aria-hidden="true">
          <circle r="15" fill="none" stroke="#22d3ee" strokeWidth="0.7" strokeDasharray="2 3" opacity="0.75" />
          <path d="M-23 0H-17M17 0H23M0-23V-17M0 17V23" stroke="#67e8f9" strokeWidth="1" strokeLinecap="round" opacity="0.85" />
          <path d="M-20-20l4 4M20-20l-4 4M-20 20l4-4M20 20l-4-4" stroke="#22d3ee" strokeWidth="0.9" strokeLinecap="round" opacity="0.65" />
        </g>
        <circle cx={hq[0]} cy={hq[1]} r="22" fill="url(#hqGlow)" opacity="0.7" />
        <circle cx={hq[0]} cy={hq[1]} r="3.2" fill="#22d3ee" />
        <circle cx={hq[0]} cy={hq[1]} r="3.2" fill="none" stroke="#22d3ee" strokeWidth="1">
          <animate attributeName="r" from="3" to="22" dur="3s" repeatCount="indefinite" />
          <animate attributeName="opacity" from="0.8" to="0" dur="3s" repeatCount="indefinite" />
        </circle>
        <text x={hq[0] + 10} y={hq[1] + 3} fill="#67e8f9" fontSize="8" fontFamily="monospace" letterSpacing="1">trụ sở SOC</text>
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border border-white/10 bg-surface-900/95 px-3 py-2 shadow-2xl backdrop-blur-xl"
          style={{ left: `${(active.x / WIDTH) * 100}%`, top: `${(active.y / HEIGHT) * 100 - 3}%` }}
        >
          <p className="flex items-center gap-1.5 text-xs font-medium text-white">
            <span>{countryFlag(active.country_code)}</span> {countryName(active.country)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">
            {formatNumber(active.attacks)} sự kiện · rủi ro {active.risk ?? active.avg_risk ?? "—"}
          </p>
        </div>
      )}

      <div className="relative flex flex-wrap items-center justify-between gap-3 px-4 pb-4 pt-1 text-[10px] text-slate-600">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-critical" /> Nguồn gốc tấn công</span>
          <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> trụ sở SOC</span>
        </div>
        <span className="font-mono">Phép chiếu địa lý · Natural Earth</span>
      </div>
    </div>
  );
}
