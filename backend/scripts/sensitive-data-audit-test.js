const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const test = require("node:test");
const { createSensitiveDataAuditMiddleware, knownContentLength } = require("../src/middleware/sensitiveDataAudit");

const createResponse = () => {
  const response = new EventEmitter();
  response.statusCode = 200;
  response.headers = {};
  response.writableFinished = false;
  response.getHeader = (name) => response.headers[name.toLowerCase()];
  response.write = function write() { return true; };
  response.end = function end() { return response; };
  return response;
};

const runMiddleware = (request, response, recordAudit) => {
  const middleware = createSensitiveDataAuditMiddleware({ apiPrefix: "/api", recordAudit });
  let nextCalled = false;
  middleware(request, response, () => { nextCalled = true; });
  return nextCalled;
};

test("counts actual streaming response bytes without Content-Length", async () => {
  const records = [];
  const req = { method: "GET", originalUrl: "/api/reports/export/csv", user: { id: "actor" } };
  const res = createResponse();
  res.headers["content-type"] = "text/csv; charset=utf-8";
  assert.equal(runMiddleware(req, res, async (event) => records.push(event)), true);

  res.write("á");
  res.end(Buffer.from([0x61, 0x62]));
  res.writableFinished = true;
  res.emit("finish");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(records.length, 1);
  assert.equal(records[0].action, "data_export");
  assert.equal(records[0].details.bytesSent, Buffer.byteLength("á") + 2);
  assert.equal(records[0].details.expectedBytes, null);
  assert.equal(records[0].details.contentLengthKnown, false);
  assert.equal(records[0].details.outcome, "success");
});

test("records failed and cancelled reads with partial byte counts", async () => {
  const records = [];
  const response = createResponse();
  runMiddleware(
    { method: "GET", originalUrl: "/api/users", user: { id: "actor" } },
    response,
    async (event) => records.push(event),
  );
  response.statusCode = 403;
  response.end("denied");
  response.writableFinished = true;
  response.emit("finish");

  const cancelledResponse = createResponse();
  runMiddleware(
    { method: "GET", originalUrl: "/api/store/admin/orders", user: { id: "actor" } },
    cancelledResponse,
    async (event) => records.push(event),
  );
  cancelledResponse.write("partial");
  cancelledResponse.emit("close");
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(records.map((record) => record.details.outcome), ["failure", "cancelled"]);
  assert.deepEqual(records.map((record) => record.details.bytesSent), [6, 7]);
  assert.equal(records[0].action, "data_read");
  assert.equal(records[1].resource, "store_admin");
});

test("ignores non-sensitive routes and non-GET requests", () => {
  const recordAudit = () => assert.fail("unexpected audit");
  assert.equal(runMiddleware({ method: "GET", originalUrl: "/api/health" }, createResponse(), recordAudit), true);
  assert.equal(runMiddleware({ method: "POST", originalUrl: "/api/reports" }, createResponse(), recordAudit), true);
});

test("accepts only safe integer Content-Length values", () => {
  assert.equal(knownContentLength("0"), 0);
  assert.equal(knownContentLength("1024"), 1024);
  assert.equal(knownContentLength("unknown"), null);
  assert.equal(knownContentLength("9007199254740992"), null);
});
