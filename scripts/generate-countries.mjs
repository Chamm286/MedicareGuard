import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const candidates = [
  path.resolve(__dirname, "../frontend/node_modules/world-countries"),
  path.resolve(__dirname, "../node_modules/world-countries"),
  "/tmp/wc/node_modules/world-countries",
];
const resolved = candidates.find((candidate) => fs.existsSync(candidate));
if (!resolved) {
  console.error("world-countries is not installed. Run 'npm install --no-save world-countries@5.1.0' first.");
  process.exit(1);
}
const countries = require(resolved);
const display = new Intl.DisplayNames(["vi"], { type: "region" });

const data = {};
for (const country of countries) {
  const code = String(country.cca2 || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === "UN") continue;
  const latlng = Array.isArray(country.latlng) && country.latlng.length === 2 ? country.latlng : null;
  if (!latlng || !Number.isFinite(latlng[0]) || !Number.isFinite(latlng[1])) continue;
  let name = "";
  try {
    name = display.of(code) || country.name.common;
  } catch {
    name = country.name.common;
  }
  data[code] = {
    name,
    nameEn: country.name.common,
    lat: Math.round(latlng[0] * 100) / 100,
    lon: Math.round(latlng[1] * 100) / 100,
  };
}

const sorted = Object.fromEntries(Object.entries(data).sort(([a], [b]) => a.localeCompare(b)));
const json = JSON.stringify(sorted, null, 2) + "\n";
const targets = [
  path.resolve(__dirname, "../backend/src/config/countries.json"),
  path.resolve(__dirname, "../frontend/lib/countries.json"),
];
for (const target of targets) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, json);
}
console.log(`Generated ${Object.keys(sorted).length} countries → ${targets.map((target) => path.relative(path.resolve(__dirname, ".."), target)).join(", ")}`);
