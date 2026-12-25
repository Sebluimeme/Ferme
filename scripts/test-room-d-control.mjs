import assert from "node:assert/strict";
import { applyCommand, freshStatus } from "./home-assistant-room-d-bridge.mjs";
import { validProtection, validRoomDRequest } from "../src/lib/room-d-control.ts";

const now = new Date().toISOString();
function states(temp = 67, hvac = "heat", preset = "custom", target = 9, enabled = "off", latched = "off", stop = 63, resume = 66) { return [
  { entity_id: "sensor.sous_station_bat_a_temperature_cuve", state: temp === null ? "unavailable" : String(temp), last_updated: now, attributes: { unit_of_measurement: "°C" } },
  { entity_id: "climate.smart_thermostat_2308108824334860120148e1e9d6496e", state: hvac, attributes: { preset_mode: preset, temperature: target } },
  ...Object.entries({ "input_boolean.ferme_room_d_protection_enabled": enabled, "input_boolean.ferme_room_d_cut_active": latched, "input_number.ferme_room_d_stop": String(stop), "input_number.ferme_room_d_resume": String(resume) }).map(([entity_id, state]) => ({ entity_id, state })),
]; }
assert(validProtection(63, 66));
assert(!validProtection(63, 63));
assert(!validProtection(63, 75));
const id = `${Date.now()}-${"a".repeat(32)}`;
assert(validRoomDRequest({ id, version: 1, requestedBy: "user", createdAt: Date.now(), expiresAt: Date.now()+60000, expectedRevision: 0, command: "protection", status: "pending", enabled: true, stop: 63, resume: 66 }, id));
assert.deepEqual(freshStatus(null, states()).protection, { enabled: false, stop: 63, resume: 66, latched: false });
assert.equal(freshStatus(null, states(67, "heat", "custom", 9, "on", "on")).protection.latched, true);
assert.equal(freshStatus(null, states(67, "heat", "custom", 9, "on", "on", 70, 65)).available, false);
{
  const calls = [];
  const api = { helper: async (...args) => { calls.push(args); }, states: async () => states(67, "heat", "custom", 9, "on", "off", 63, 66) };
  const result = await applyCommand(api, { command: "protection", enabled: true, stop: 63, resume: 66 }, freshStatus(null, states()));
  assert.equal(result.revision, 1);
  assert.deepEqual(calls.map(call => call.slice(0, 3)), [["input_number", "set_value", "input_number.ferme_room_d_stop"], ["input_number", "set_value", "input_number.ferme_room_d_resume"], ["input_boolean", "turn_on", "input_boolean.ferme_room_d_protection_enabled"]]);
}
{
  const calls = [];
  const api = { helper: async (...args) => { calls.push(args); }, call: async (...args) => { calls.push(args); }, states: async () => states(62, "off", "custom", 9, "on", "on") };
  const active = freshStatus(null, states(62, "off", "custom", 9, "on", "on"));
  await assert.rejects(() => applyCommand(api, { command: "heat" }, active), /Protection/);
  const result = await applyCommand(api, { command: "off" }, active);
  assert.equal(result.revision, 1);
  assert.deepEqual(calls[0], ["input_text", "set_value", "input_text.ferme_room_d_restore", { value: "{}" }]);
}
console.log("Room D control tests passed");
