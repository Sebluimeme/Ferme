#!/usr/bin/env node
/** Sends app commands to Home Assistant; ballon A protection runs inside Home Assistant. */
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { ROOM_D_PATH, ROOM_D_ENTITY, ROOM_D_TANK_A, validRoomDRequest } from "../src/lib/room-d-control.ts";

const REQUEST_KEY = /^\d{13}-[a-f0-9]{32}$/;
const HELPERS = { enabled: "input_boolean.ferme_room_d_protection_enabled", stop: "input_number.ferme_room_d_stop", resume: "input_number.ferme_room_d_resume", latched: "input_boolean.ferme_room_d_cut_active", restore: "input_text.ferme_room_d_restore" };
function required(env, key) { if (!env[key]?.trim()) throw new Error(`missing-${key}`); return env[key].trim(); }
async function json(url, init = {}, timeoutMs = 12_000) {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), timeoutMs);
  try { const r = await fetch(url, { ...init, signal: controller.signal, cache: "no-store" }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return { data: await r.json(), etag: r.headers.get("etag") }; }
  finally { clearTimeout(timer); }
}
function client(env) {
  const haBase = required(env, "HOME_ASSISTANT_URL").replace(/\/$/, "");
  const haHeaders = { Authorization: `Bearer ${required(env, "HOME_ASSISTANT_TOKEN")}`, "Content-Type": "application/json" };
  const dbBase = required(env, "NEXT_PUBLIC_FIREBASE_DATABASE_URL").replace(/\/$/, "");
  let token = "", tokenUntil = 0;
  async function firebaseToken() {
    if (token && tokenUntil > Date.now() + 60_000) return token;
    const { data } = await json(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(required(env, "NEXT_PUBLIC_FIREBASE_API_KEY"))}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: required(env, "FIREBASE_EMAIL"), password: required(env, "FIREBASE_PASSWORD"), returnSecureToken: true }) });
    token = data.idToken; tokenUntil = Date.now() + Number(data.expiresIn) * 1000; return token;
  }
  async function db(path, method = "GET", body, etag, wantEtag = false) {
    const [cleanPath, query] = path.split("?"); const url = new URL(`${dbBase}/${ROOM_D_PATH}/${cleanPath}.json`); if (query) for (const [key, value] of new URLSearchParams(query)) url.searchParams.set(key, value); url.searchParams.set("auth", await firebaseToken());
    try { return await json(url, { method, headers: { "Content-Type": "application/json", ...(wantEtag ? { "X-Firebase-ETag": "true" } : {}), ...(etag ? { "If-Match": etag } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }); }
    catch (error) { token = ""; throw error; }
  }
  return {
    states: async () => (await json(`${haBase}/api/states`, { headers: haHeaders })).data,
    call: async (service, data) => json(`${haBase}/api/services/climate/${service}`, { method: "POST", headers: haHeaders, body: JSON.stringify({ entity_id: ROOM_D_ENTITY, ...data }) }),
    helper: async (domain, service, entityId, data = {}) => json(`${haBase}/api/services/${domain}/${service}`, { method: "POST", headers: haHeaders, body: JSON.stringify({ entity_id: entityId, ...data }) }),
    readStatus: async () => (await db("status")).data,
    writeStatus: async status => db("status", "PUT", status),
    requests: async () => (await db("requests?orderBy=%22%24key%22&limitToLast=30")).data ?? {},
    readRequest: async id => db(`requests/${id}`, "GET", undefined, undefined, true),
    claim: async (id, value, etag) => { if (!etag) return false; try { await db(`requests/${id}`, "PUT", { ...value, status: "processing", claimedAt: Date.now() }, etag); return true; } catch { return false; } },
    finish: async (id, status, message) => { const current = await db(`requests/${id}`, "GET", undefined, undefined, true); if (!current.etag || !["pending", "processing"].includes(current.data?.status)) return; await db(`requests/${id}`, "PUT", { ...current.data, status, message, processedAt: Date.now() }, current.etag); },
  };
}
function entity(states, id) { return Array.isArray(states) ? states.find(s => s.entity_id === id) : null; }
function measure(states) {
  const e = entity(states, ROOM_D_TANK_A);
  const n = Number(e?.state);
  const last = Date.parse(e?.last_updated || "");
  const age = Date.now() - last;
  return e?.attributes?.unit_of_measurement === "°C" && Number.isFinite(n) && n >= 0 && n <= 100 && Number.isFinite(last) && age >= -30_000 && age < 15 * 60_000 ? n : null;
}
function thermostat(states) {
  const e = entity(states, ROOM_D_ENTITY);
  if (!e || ["unavailable", "unknown"].includes(e.state)) return null;
  return { hvac: e.state, preset: e.attributes?.preset_mode ?? null, target: typeof e.attributes?.temperature === "number" ? e.attributes.temperature : null };
}
export function freshStatus(raw, states) {
  const t = thermostat(states);
  const enabled = entity(states, HELPERS.enabled), stop = entity(states, HELPERS.stop), resume = entity(states, HELPERS.resume), latched = entity(states, HELPERS.latched);
  const thresholds = { stop: Number(stop?.state), resume: Number(resume?.state) };
  const helpersReady = ["on", "off"].includes(enabled?.state) && ["on", "off"].includes(latched?.state) && Number.isInteger(thresholds.stop) && Number.isInteger(thresholds.resume) && thresholds.stop >= 35 && thresholds.resume >= thresholds.stop + 1 && thresholds.resume <= 80;
  return { ...raw, available: Boolean(t && helpersReady), updatedAt: Date.now(), revision: Number.isInteger(raw?.revision) ? raw.revision : 0, hvac: t?.hvac ?? null, preset: t?.preset ?? null, target: t?.target ?? null, tankA: measure(states), protection: { enabled: enabled?.state === "on", stop: helpersReady ? thresholds.stop : 63, resume: helpersReady ? thresholds.resume : 66, latched: latched?.state === "on" } };
}
export async function applyCommand(api, request, status) {
  if (!["off", "protection"].includes(request.command)) {
    const latest = freshStatus(status, await api.states());
    if (!latest.available) throw new Error("État Home Assistant indisponible.");
    if (latest.protection.enabled && (latest.protection.latched || latest.tankA === null || latest.tankA <= latest.protection.stop)) throw new Error("Protection du ballon A active : chauffage D coupé.");
  }
  if (request.command === "protection") {
    await api.helper("input_number", "set_value", HELPERS.stop, { value: request.stop });
    await api.helper("input_number", "set_value", HELPERS.resume, { value: request.resume });
    await api.helper("input_boolean", request.enabled ? "turn_on" : "turn_off", HELPERS.enabled);
    const states = await api.states();
    if (Number(entity(states, HELPERS.stop)?.state) !== request.stop || Number(entity(states, HELPERS.resume)?.state) !== request.resume || (entity(states, HELPERS.enabled)?.state === "on") !== request.enabled) throw new Error("Réglages Home Assistant non confirmés.");
    return { ...status, revision: status.revision + 1 };
  }
  if (request.command === "off") {
    if (status.protection.latched) await api.helper("input_text", "set_value", HELPERS.restore, { value: "{}" });
    await api.call("set_hvac_mode", { hvac_mode: "off" });
  }
  if (request.command === "heat") await api.call("set_hvac_mode", { hvac_mode: "heat" });
  if (request.command === "auto") { await api.call("set_hvac_mode", { hvac_mode: "heat" }); await api.call("set_preset_mode", { preset_mode: "auto" }); }
  if (request.command === "manual") { await api.call("set_hvac_mode", { hvac_mode: "heat" }); await api.call("set_preset_mode", { preset_mode: "custom" }); await api.call("set_temperature", { temperature: request.temperature }); }
  if (request.command === "temperature") await api.call("set_temperature", { temperature: request.temperature });
  await delay(700);
  let actual = thermostat(await api.states());
  if (!actual || (request.command === "auto" && actual.preset !== "auto") || (request.command === "manual" && (actual.preset !== "custom" || actual.target !== request.temperature))) { await delay(1000); actual = thermostat(await api.states()); }
  const matches = actual && (request.command === "off" ? actual.hvac === "off" : request.command === "heat" ? actual.hvac === "heat" : request.command === "auto" ? actual.hvac === "heat" && actual.preset === "auto" : request.command === "manual" ? actual.hvac === "heat" && actual.preset === "custom" && actual.target === request.temperature : actual.target === request.temperature);
  if (!matches) throw new Error("État non confirmé par Home Assistant.");
  return { ...status, revision: status.revision + 1 };
}
export async function cycle(api) {
  let states = await api.states();
  let status = freshStatus(await api.readStatus(), states);
  await api.writeStatus(status);
  const requests = await api.requests();
  for (const [id, summary] of Object.entries(requests).sort(([a], [b]) => a.localeCompare(b))) {
    if (!REQUEST_KEY.test(id) || !["pending", "processing"].includes(summary?.status)) continue;
    const item = await api.readRequest(id); const request = item.data;
    if (request?.status === "processing") { if (Date.now() > (request.claimedAt || 0) + 45_000) await api.finish(id, "uncertain", "Demande interrompue ; vérifie l’état actuel."); continue; }
    if (!validRoomDRequest(request, id) || request.expectedRevision !== status.revision || !status.available) { await api.finish(id, "rejected", "État modifié ou demande expirée. Rouvre les réglages."); continue; }
    if (!await api.claim(id, request, item.etag)) continue;
    try { status = await applyCommand(api, request, status); await api.writeStatus(status); await api.finish(id, "accepted", "Réglage confirmé par Home Assistant."); }
    catch (error) { await api.finish(id, "uncertain", error instanceof Error ? error.message : "État non confirmé."); }
  }
  await api.writeStatus(freshStatus(status, await api.states()));
}
export async function main(args = process.argv.slice(2), env = process.env) {
  if (args.some(arg => arg !== "--once")) throw new Error("invalid-argument");
  const api = client(env); const abort = new AbortController(); const stop = () => abort.abort();
  process.once("SIGINT", stop); process.once("SIGTERM", stop);
  try { do { try { await cycle(api); } catch { console.error("[room-d] synchronization unconfirmed"); if (args.includes("--once")) process.exitCode = 1; } if (args.includes("--once")) return; await delay(10_000, undefined, { signal: abort.signal }).catch(() => {}); } while (!abort.signal.aborted); }
  finally { process.removeListener("SIGINT", stop); process.removeListener("SIGTERM", stop); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(() => { console.error("[room-d] startup failed"); process.exitCode = 1; });
