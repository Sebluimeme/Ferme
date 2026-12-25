/** Seuils et machine d'alerte chauffage. Logique pure, sans réseau ni IA. */
export const CHAUFFAGE_ALERTS_PATH = "chauffage-alertes";
export const TEMPERATURE_ALERT_WINDOW_MS = 24 * 60 * 60_000;

export type HeatingAlertKey = "woodBoiler" | "tankA";
export interface HeatingAlertSettings {
  enabled: boolean;
  thresholds: Record<HeatingAlertKey, number | null>;
}
export interface HeatingAlertState extends HeatingAlertSettings {
  lastSentAt: Partial<Record<HeatingAlertKey, string>>;
}

export const DEFAULT_HEATING_ALERT_SETTINGS: HeatingAlertSettings = { enabled: false, thresholds: { woodBoiler: 70, tankA: 65 } };

export function normalizeHeatingAlertSettings(raw: unknown): HeatingAlertState {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const thresholds = value.thresholds && typeof value.thresholds === "object" && !Array.isArray(value.thresholds) ? value.thresholds as Record<string, unknown> : {};
  const threshold = (key: HeatingAlertKey) => {
    if (!(key in thresholds)) return DEFAULT_HEATING_ALERT_SETTINGS.thresholds[key];
    if (thresholds[key] === null || thresholds[key] === "") return null;
    const n = Number(thresholds[key]);
    return Number.isFinite(n) && n >= 0 && n <= 110 ? Math.round(n * 10) / 10 : null;
  };
  const lastSentAt = value.lastSentAt && typeof value.lastSentAt === "object" && !Array.isArray(value.lastSentAt) ? value.lastSentAt as Record<string, string> : {};
  const cleanLastSentAt: Partial<Record<HeatingAlertKey, string>> = {};
  if (typeof lastSentAt.woodBoiler === "string") cleanLastSentAt.woodBoiler = lastSentAt.woodBoiler;
  if (typeof lastSentAt.tankA === "string") cleanLastSentAt.tankA = lastSentAt.tankA;
  return { enabled: typeof value.enabled === "boolean" ? value.enabled : DEFAULT_HEATING_ALERT_SETTINGS.enabled, thresholds: { woodBoiler: threshold("woodBoiler"), tankA: threshold("tankA") }, lastSentAt: cleanLastSentAt };
}

export function buildHeatingAlertSettings(input: { enabled: boolean; woodBoiler: number | null; tankA: number | null }): HeatingAlertSettings {
  const valid = (value: number | null) => value === null ? null : Number.isFinite(value) && value >= 0 && value <= 110 ? Math.round(value * 10) / 10 : (() => { throw new Error("Un seuil doit être compris entre 0 et 110 °C."); })();
  return { enabled: input.enabled, thresholds: { woodBoiler: valid(input.woodBoiler), tankA: valid(input.tankA) } };
}

export function shouldSendHeatingAlert(value: number | null, threshold: number | null, lastSentAt: string | null, now: number): boolean {
  if (value === null || threshold === null || value >= threshold) return false;
  return !lastSentAt || !Number.isFinite(Date.parse(lastSentAt)) || now - Date.parse(lastSentAt) >= TEMPERATURE_ALERT_WINDOW_MS;
}

export const HEATING_ALERT_LABELS: Record<HeatingAlertKey, string> = { woodBoiler: "Chaudière bois", tankA: "Ballon du bâtiment A" };
