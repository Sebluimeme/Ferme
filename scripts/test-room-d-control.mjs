import assert from "node:assert/strict";
import { protect, applyCommand } from "./home-assistant-room-d-bridge.mjs";
import { validProtection, validRoomDRequest } from "../src/lib/room-d-control.ts";

const now = new Date().toISOString();
function states(temp, hvac = "heat", preset = "custom", target = 9) { return [
  { entity_id: "sensor.sous_station_bat_a_temperature_cuve", state: temp === null ? "unavailable" : String(temp), last_updated: now, attributes: { unit_of_measurement: "°C" } },
  { entity_id: "climate.smart_thermostat_2308108824334860120148e1e9d6496e", state: hvac, attributes: { preset_mode: preset, temperature: target } },
]; }
function status(enabled = false, latched = false) { return { available: true, revision: 0, protection: { enabled, stop: 63, resume: 66, latched } }; }
function api() { const calls = [], writes = []; return { calls, writes, call: async (service, data) => calls.push({ service, data }), writeStatus: async value => writes.push(value), states: async () => states(67, "off") }; }
assert(validProtection(63, 66));
assert(!validProtection(63, 63));
assert(!validProtection(63, 75));
const id = `${Date.now()}-${"a".repeat(32)}`;
assert(validRoomDRequest({ id, version: 1, requestedBy: "user", createdAt: Date.now(), expiresAt: Date.now()+60000, expectedRevision: 0, command: "protection", status: "pending", enabled: true, stop: 63, resume: 66 }, id));
{
  const a = api(); const result = await protect(a, status(false), states(62)); assert.equal(result.protection.latched, false); assert.equal(a.calls.length, 0);
}
{
  const a = api(); const result = await protect(a, status(true), states(62)); assert.equal(result.protection.latched, true); assert.equal(result.restore.preset, "custom"); assert.equal(a.calls[0].service, "set_hvac_mode"); assert.equal(a.calls[0].data.hvac_mode, "off"); assert.equal(a.writes.length, 1);
  const held = await protect(a, result, states(64, "off")); assert.equal(held.protection.latched, true); assert.equal(a.calls.length, 1);
  const restored = await protect(a, held, states(66, "off")); assert.equal(restored.protection.latched, false); assert.deepEqual(a.calls.slice(1).map(call => call.service), ["set_hvac_mode", "set_preset_mode", "set_temperature"]);
}
{
  const a = api(); const result = await protect(a, status(true), states(null)); assert.equal(result.protection.latched, true); assert.equal(a.calls[0].data.hvac_mode, "off");
}
{
  const a = api(); const active = { ...status(true, true), restore: { preset: "auto", target: 9 } };
  await assert.rejects(() => applyCommand(a, { command: "heat" }, active), /Protection/);
  const result = await applyCommand(a, { command: "off" }, active); assert.equal(result.restore, null);
}
console.log("Room D control tests passed");
