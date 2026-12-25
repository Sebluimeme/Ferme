import { normalizeHeatingSnapshot } from "./chauffage.ts";
import { CHAUFFAGE_ALERTS_PATH, HEATING_ALERT_LABELS, normalizeHeatingAlertSettings, shouldSendHeatingAlert, type HeatingAlertKey } from "./chauffage-alerts.ts";

export interface HeatingAlertStore { read(path: string): Promise<{ value: unknown; version: string }>; write(path: string, value: unknown, version: string): Promise<boolean>; }
export interface HeatingAlertMail { to: string; from: string; subject: string; text: string; idempotencyKey: string }
export interface HeatingAlertTransport { send(message: HeatingAlertMail): Promise<void> }

export function heatingAlertText(label: string, value: number, threshold: number) { return `Attention : température basse.\n\n${label} est à ${value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} °C, sous le seuil défini de ${threshold.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} °C.\n\nVérifie l’installation de chauffage.`; }

export async function dispatchHeatingAlerts({ store, transport, to, from, now }: { store: HeatingAlertStore; transport: HeatingAlertTransport; to: string; from: string; now: number }) {
  const [settingsRaw, snapshotRaw] = await Promise.all([store.read(CHAUFFAGE_ALERTS_PATH), store.read("chauffage-ha/status/current")]);
  const settings = normalizeHeatingAlertSettings(settingsRaw.value);
  if (!settings.enabled || !to || !from) return 0;
  const status = normalizeHeatingSnapshot(snapshotRaw.value, now);
  const freshValue = (key: HeatingAlertKey): number | null => {
    const metric = status.measurements[key];
    return status.connected && status.relayFreshness === "fresh" && metric.freshness === "fresh" && metric.availability === "available" && !metric.isFallback ? metric.value : null;
  };
  const values: Record<HeatingAlertKey, number | null> = { woodBoiler: freshValue("woodBoiler"), tankA: freshValue("tankA") };
  let sent = 0;
  const next = { ...settings, lastSentAt: { ...(settings.lastSentAt ?? {}) } };
  for (const key of ["woodBoiler", "tankA"] as const) {
    const threshold = settings.thresholds[key]; const value = values[key];
    if (!shouldSendHeatingAlert(value, threshold, settings.lastSentAt?.[key] ?? null, now)) continue;
    await transport.send({ to, from, subject: `Attention : température basse — ${HEATING_ALERT_LABELS[key]}`, text: heatingAlertText(HEATING_ALERT_LABELS[key], value!, threshold!), idempotencyKey: `chauffage-temperature-${key}-${Math.floor(now / 86_400_000)}` });
    next.lastSentAt[key] = new Date(now).toISOString(); sent++;
  }
  if (sent) await store.write(CHAUFFAGE_ALERTS_PATH, next, settingsRaw.version);
  return sent;
}
