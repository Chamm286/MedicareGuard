/**
 * Vietnam timezone (UTC+7 / Asia/Ho_Chi_Minh) formatting helpers.
 *
 * All timestamps returned by the backend API are ISO-8601 UTC strings.
 * Routing UI formatting through this module guarantees consistent Vietnamese
 * local time (UTC+7) regardless of the viewer browser timezone.
 */

export const VN_TIMEZONE = "Asia/Ho_Chi_Minh";
export const VN_LOCALE = "vi-VN";
export const VN_TZ_LABEL = "UTC+7";

const toValidDate = (value: string | number | Date | null | undefined): Date | null => {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Base formatter locked to Asia/Ho_Chi_Minh (UTC+7).
 */
export const formatVN = (
  value: string | number | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string => {
  const date = toValidDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(VN_LOCALE, {
    timeZone: VN_TIMEZONE,
    ...options,
  }).format(date);
};

/**
 * Full Vietnam date & time, e.g. "26 thg 12, 2026, 00:45".
 */
export const formatVNDateTime = (
  value: string | number | Date | null | undefined,
  withSeconds = false,
): string =>
  formatVN(value, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
    hour12: false,
  });

/**
 * Short Vietnam date & time, e.g. "26/12 00:45".
 */
export const formatVNDateTimeShort = (
  value: string | number | Date | null | undefined,
): string =>
  formatVN(value, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/**
 * Vietnam date only, e.g. "26/12/2026".
 */
export const formatVNDate = (
  value: string | number | Date | null | undefined,
): string =>
  formatVN(value, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/**
 * Vietnam time only, e.g. "00:45:12".
 */
export const formatVNTime = (
  value: string | number | Date | null | undefined,
  withSeconds = true,
): string =>
  formatVN(value, {
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
    hour12: false,
  });

/**
 * Relative Vietnamese timestamp, e.g. "2 phút trước", "3 giờ trước", or "vừa xong".
 */
export const formatVNAgo = (value: string | number | Date | null | undefined): string => {
  const date = toValidDate(value);
  if (!date) return "—";
  const diff = Date.now() - date.getTime();
  const absSeconds = Math.abs(diff) / 1000;
  if (absSeconds < 45) return "vừa xong";
  const minutes = Math.round(diff / 60000);
  if (Math.abs(minutes) < 60) {
    return minutes > 0 ? `${minutes} phút trước` : `sau ${Math.abs(minutes)} phút`;
  }
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) {
    return hours > 0 ? `${hours} giờ trước` : `sau ${Math.abs(hours)} giờ`;
  }
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) {
    return days > 0 ? `${days} ngày trước` : `sau ${Math.abs(days)} ngày`;
  }
  return formatVNDate(date);
};

/**
 * SLA countdown label in Vietnamese hours/minutes.
 */
export const formatVNCountdown = (value: string | number | Date | null | undefined): string | null => {
  const date = toValidDate(value);
  if (!date) return null;
  const diff = date.getTime() - Date.now();
  const absMs = Math.abs(diff);
  const hours = Math.floor(absMs / 3600000);
  const minutes = Math.max(0, Math.floor((absMs % 3600000) / 60000));
  if (diff < 0) return `Quá hạn ${hours}g ${minutes}p`;
  return `Còn ${hours}g ${minutes}p`;
};

/**
 * Format duration in milliseconds cleanly.
 */
export const formatDurationMs = (ms: number | null | undefined): string => {
  if (ms === null || ms === undefined || !Number.isFinite(Number(ms))) return "—";
  const value = Math.max(0, Number(ms));
  if (value < 1000) return `${Math.round(value)}ms`;
  if (value < 60000) return `${(value / 1000).toFixed(1)}s`;
  const m = Math.floor(value / 60000);
  const s = Math.round((value % 60000) / 1000);
  return `${m}p ${s}s`;
};
