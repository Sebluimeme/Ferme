import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";

const configPath = "/homeassistant/ferme-bridge.env";
function readConfig() {
  const values = {};
  for (const raw of readFileSync(configPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const separator = line.indexOf("=");
    if (separator <= 0) throw new Error("Invalid bridge configuration line");
    const key = line.slice(0, separator).trim();
    if (!/^[A-Z][A-Z0-9_]*$/.test(key)) throw new Error("Invalid bridge configuration key");
    values[key] = line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "");
  }
  return values;
}
const config = readConfig();
if (!process.env.SUPERVISOR_TOKEN) throw new Error("Home Assistant API token unavailable");
for (const key of ["NEXT_PUBLIC_FIREBASE_DATABASE_URL", "NEXT_PUBLIC_FIREBASE_API_KEY", "FIREBASE_EMAIL", "FIREBASE_PASSWORD"]) if (!config[key]) throw new Error(`Missing bridge setting: ${key}`);
const env = { ...process.env, ...config, TZ: "Europe/Paris", HOME_ASSISTANT_URL: "http://supervisor/core", HOME_ASSISTANT_TOKEN: process.env.SUPERVISOR_TOKEN };
const services = [
  ["FERME_BRIDGE_IRRIGATION", "irrigation", "scripts/home-assistant-irrigation-bridge.mjs"],
  ["FERME_BRIDGE_HEATING_TELEMETRY", "heating-telemetry", "scripts/home-assistant-chauffage-bridge.mjs"],
  ["FERME_BRIDGE_HEATING_CONTROL", "heating-control", "scripts/home-assistant-heating-control-bridge.mjs"],
  ["FERME_BRIDGE_ROOM_D", "room-d", "scripts/home-assistant-room-d-bridge.mjs"],
];
let stopping = false;
const children = new Set();
const timers = new Set();
function start(label, script) {
  if (stopping) return;
  const child = spawn(process.execPath, ["--experimental-strip-types", script], { cwd: "/app", env, stdio: "inherit" });
  children.add(child);
  console.log(`[ferme] ${label} started`);
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (stopping) { if (children.size === 0) process.exit(0); return; }
    console.error(`[ferme] ${label} stopped (${code ?? signal}); restarting in 15 seconds`);
    const timer = setTimeout(() => { timers.delete(timer); start(label, script); }, 15_000);
    timers.add(timer);
  });
  child.on("error", error => console.error(`[ferme] ${label}: ${error.message}`));
}
function shutdown() {
  if (stopping) return;
  stopping = true;
  for (const timer of timers) clearTimeout(timer);
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => process.exit(0), 20_000).unref();
  if (children.size === 0) process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
for (const [flag, label, script] of services) if (config[flag] === "1") start(label, script);
console.log(`[ferme] configured services: ${services.filter(([flag]) => config[flag] === "1").map(([,label]) => label).join(", ") || "none"}`);
if (children.size === 0) setInterval(() => {}, 60_000);
