const SENSITIVE_RESOURCES = new Set([
  "alerts",
  "assets",
  "firewall-rules",
  "incidents",
  "logs",
  "reports",
  "roles",
  "stats",
  "threats",
  "users",
  "store",
]);

const knownContentLength = (value) => {
  const header = String(value ?? "");
  if (!/^\d+$/.test(header)) return null;
  const bytes = Number(header);
  return Number.isSafeInteger(bytes) ? bytes : null;
};

const countBytes = (chunk, encoding) => {
  if (chunk === undefined || chunk === null) return 0;
  if (Buffer.isBuffer(chunk) || ArrayBuffer.isView(chunk)) return chunk.byteLength;
  if (typeof chunk === "string") return Buffer.byteLength(chunk, typeof encoding === "string" ? encoding : "utf8");
  return 0;
};

const createSensitiveDataAuditMiddleware = ({ apiPrefix, recordAudit }) => {
  const apiSegment = String(apiPrefix).replace(/^\/+|\/+$/g, "");

  return (req, res, next) => {
    if (req.method !== "GET") return next();

    const segments = new URL(req.originalUrl, "http://localhost").pathname.split("/").filter(Boolean);
    if (segments[0] !== apiSegment || !SENSITIVE_RESOURCES.has(segments[1])) return next();

    const resource = segments[1] === "store" && segments[2]
      ? `${segments[1]}_${segments[2]}`
      : segments[1];
    let bytesSent = 0;
    let recorded = false;
    const originalWrite = res.write;
    const originalEnd = res.end;

    res.write = function write(chunk, encoding, callback) {
      bytesSent += countBytes(chunk, encoding);
      return originalWrite.call(this, chunk, encoding, callback);
    };
    res.end = function end(chunk, encoding, callback) {
      bytesSent += countBytes(chunk, encoding);
      return originalEnd.call(this, chunk, encoding, callback);
    };

    const record = (outcome) => {
      if (recorded) return;
      recorded = true;
      const disposition = String(res.getHeader("content-disposition") || "");
      const isExport = /attachment/i.test(disposition) || segments.includes("export");
      const expectedBytes = knownContentLength(res.getHeader("content-length"));
      const contentType = String(res.getHeader("content-type") || "").split(";")[0].slice(0, 100);
      void recordAudit({
        req,
        action: isExport ? "data_export" : "data_read",
        resource: resource.slice(0, 64),
        details: {
          outcome,
          statusCode: res.statusCode,
          bytesSent,
          expectedBytes,
          contentLengthKnown: expectedBytes !== null,
          contentType,
        },
      });
    };

    res.once("finish", () => record(res.statusCode >= 400 ? "failure" : "success"));
    res.once("close", () => {
      if (!res.writableFinished) record("cancelled");
    });
    return next();
  };
};

module.exports = { createSensitiveDataAuditMiddleware, knownContentLength };
