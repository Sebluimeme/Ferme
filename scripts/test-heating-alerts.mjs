import assert from "node:assert/strict";
import { HEATING_ENTITY_IDS, buildHeatingSnapshot } from "../src/lib/chauffage.ts";
import { dispatchHeatingAlerts } from "../src/lib/chauffage-alert-mail.ts";
import { normalizeHeatingAlertSettings } from "../src/lib/chauffage-alerts.ts";

const now = Date.parse("2026-10-22T12:00:00Z");
const sensor = (key, value, ageMinutes = 1) => {
  const at = new Date(now - ageMinutes * 60_000).toISOString();
  return { entity_id: HEATING_ENTITY_IDS[key], state: String(value), attributes: { unit_of_measurement: "°C" }, last_reported: at, last_updated: at, last_changed: at };
};
function fixture(settings, states) {
  let saved = settings;
  const sent = [];
  return {
    sent,
    store: {
      async read(path) { return { value: path === "chauffage-alertes" ? saved : buildHeatingSnapshot(states, new Date(now).toISOString()), version: "1" }; },
      async write(_path, value) { saved = value; return true; },
    },
    transport: { async send(message) { sent.push(message); } },
    get settings() { return saved; },
  };
}
const run = (db) => dispatchHeatingAlerts({ store: db.store, transport: db.transport, to: "test@example.org", from: "ferme@example.org", now });
assert.equal(normalizeHeatingAlertSettings(null).enabled, false);
const disabled = fixture(null, [sensor("tankA", 60), sensor("woodBoiler", 68)]);
assert.equal(await run(disabled), 0);
const active = fixture({ enabled: true, thresholds: { tankA: 65, woodBoiler: 70 } }, [sensor("tankA", 60), sensor("woodBoiler", 68)]);
assert.equal(await run(active), 2);
assert.equal(active.sent.length, 2);
assert.equal(await run(active), 0);
const old = fixture({ enabled: true, thresholds: { tankA: 65, woodBoiler: 70 } }, [sensor("tankA", 60, 60), sensor("woodBoiler", 68, 60)]);
assert.equal(await run(old), 0);
console.log("Heating alert tests passed");
