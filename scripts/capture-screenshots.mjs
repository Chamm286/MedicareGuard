import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const API = process.env.API_URL || "http://localhost:4000/api";
const OUT = path.resolve(process.env.SCREENSHOT_DIR || "docs/screenshots");
const EMAIL = process.env.MG_ADMIN_EMAIL || "admin@medicareguard.io";
const PASSWORD = process.env.MG_ADMIN_PASSWORD || "Admin@123";
const VIEWPORT = { width: 1440, height: 900 };
const THEMES = ["dark", "light"];

fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const browser = await chromium.launch({ args: ["--no-sandbox"] });
const allErrors = [];

for (const theme of THEMES) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  const pushError = (message) => errors.push(`[${theme}] ${message}`);

  page.on("console", (message) => {
    if (message.type() === "error" && !/favicon|Download the React DevTools/.test(message.text())) {
      pushError(message.text());
    }
  });
  page.on("pageerror", (error) => pushError(`pageerror: ${error.message}`));

  try {
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    await page.evaluate((value) => {
      localStorage.setItem("mg_theme", value);
      const root = document.documentElement;
      root.classList.toggle("dark", value !== "light");
      root.classList.toggle("theme-light", value === "light");
      root.style.colorScheme = value === "light" ? "light" : "dark";
    }, theme);
    await page.reload({ waitUntil: "domcontentloaded" });
    await sleep(900);
    await page.screenshot({ path: path.join(OUT, `login-${theme}.png`) });
    if (theme === "dark") await page.screenshot({ path: path.join(OUT, "login.png") });

    await page.fill("#email", EMAIL);
    await page.fill("#password", PASSWORD);
    await page.click("button[type=submit]");
    await page.waitForURL("**/dashboard", { timeout: 15000 });
    await sleep(2200);

    const token = await page.evaluate(() => localStorage.getItem("mg_token"));
    const get = async (endpoint) => {
      const response = await fetch(`${API}${endpoint}`, { headers: { Authorization: `Bearer ${token}` } });
      return response.json();
    };

    const alerts = (await get("/alerts?limit=50")).data || [];
    const alertId =
      (alerts.find((alert) => /ransomware|mã hóa|phishing/i.test(`${alert.title} ${alert.source}`)) || alerts[0])?.id;
    const threats = (await get("/threats?limit=1")).data || [];
    const assets = (await get("/assets?limit=1")).data || [];
    const incidents = (await get("/incidents?limit=50")).data || [];
    const incidentId =
      (incidents.find((incident) => String(incident.priority || "").includes("P1")) ||
        incidents.find((incident) => ["critical", "high"].includes(String(incident.severity))) ||
        incidents[0])?.id;
    const vulns = (await get("/vulnerabilities?limit=1")).data || [];
    const threatId = threats[0]?.id;
    const assetId = assets[0]?.id;
    const vulnId = vulns[0]?.id;

    const pages = [
      { route: "/dashboard", name: "dashboard" },
      { route: "/alerts", name: "alerts" },
      { route: `/alerts/${alertId}`, name: "alert-detail", height: 1500 },
      { route: "/incidents", name: "incidents" },
      { route: `/incidents/${incidentId}`, name: "incident-detail", height: 1250 },
      { route: "/threats", name: "threats" },
      { route: `/threats/${threatId}`, name: "threat-detail" },
      { route: "/threat-intel", name: "threat-intel" },
      { route: "/vulnerabilities", name: "vulnerabilities" },
      { route: `/vulnerabilities/${vulnId}`, name: "vulnerability-detail" },
      { route: "/assets", name: "assets" },
      { route: `/assets/${assetId}`, name: "asset-detail" },
      { route: "/firewall", name: "firewall", height: 1150 },
      { route: "/playbooks", name: "playbooks" },
      { route: "/automation", name: "automation", height: 1500 },
      { route: "/automation/incident-triage-agent", name: "automation-detail", height: 1300 },
      { route: "/reports", name: "reports" },
      { route: "/logs", name: "logs" },
      { route: "/users", name: "users" },
      { route: "/settings", name: "settings" },
      { route: "/store/admin", name: "store-admin", height: 1300 },
    ];

    for (const entry of pages) {
      if (entry.height) await page.setViewportSize({ width: 1440, height: entry.height });
      await page.goto(`${BASE}${entry.route}`, { waitUntil: "domcontentloaded" });
      await page.evaluate((value) => {
        localStorage.setItem("mg_theme", value);
      }, theme);
      await sleep(entry.name === "store-admin" ? 2600 : 1900);
      const text = await page.locator("body").innerText();
      if (/Unable to load data|Application error|This page could not be found/.test(text)) {
        pushError(`${entry.route}: error state visible`);
      }
      const themed = path.join(OUT, `${entry.name}-${theme}.png`);
      await page.screenshot({ path: themed });
      if (theme === "dark") {
        await page.screenshot({ path: path.join(OUT, `${entry.name}.png`) });
      }
      if (entry.height) await page.setViewportSize(VIEWPORT);
      console.log(`captured ${entry.name}-${theme}`);
    }

    await page.goto(`${BASE}/ai`, { waitUntil: "domcontentloaded" });
    await sleep(2300);
    const conversation = page.locator('div[role="button"]').first();
    if (await conversation.count()) {
      await conversation.click();
      await sleep(1800);
    }
    const aiText = await page.locator("body").innerText();
    if (!/Workflow đang phục vụ/i.test(aiText)) pushError("/ai: workflow serving panel missing");
    await page.screenshot({ path: path.join(OUT, `ai-${theme}.png`) });
    if (theme === "dark") await page.screenshot({ path: path.join(OUT, "ai.png") });
    console.log(`captured ai-${theme}`);

    await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
    await sleep(2200);
    await page.screenshot({ path: path.join(OUT, `dashboard-full-${theme}.png`), fullPage: true });
    if (theme === "dark") await page.screenshot({ path: path.join(OUT, "dashboard-full.png"), fullPage: true });
    console.log(`captured dashboard-full-${theme}`);

    if (theme === "light") {
      await page.setViewportSize({ width: 1024, height: 900 });
      await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
      await sleep(1800);
      await page.screenshot({ path: path.join(OUT, "dashboard-tablet-1024.png") });
      await page.goto(`${BASE}/automation`, { waitUntil: "domcontentloaded" });
      await sleep(1800);
      await page.screenshot({ path: path.join(OUT, "automation-tablet-1024.png") });
      console.log("captured tablet-1024");
      await page.setViewportSize(VIEWPORT);
    }

    allErrors.push(...errors);
  } finally {
    await context.close();
  }
}

await browser.close();

if (allErrors.length) {
  console.log("\nIssues:");
  [...new Set(allErrors)].forEach((error) => console.log(`- ${error}`));
  process.exitCode = 1;
} else {
  console.log(`\nNo console or page errors. Screenshots written to ${OUT}`);
}
