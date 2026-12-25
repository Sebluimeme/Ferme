/** Shared, read-only heating telemetry contract. No network calls or device commands. */
export const HEATING_STATUS_PATH = "chauffage-ha/status/current";
export const HEATING_TRANSMITTED_ENTITY_ID = "sensor.ferme_chauffage_consigne_envoyee";
export const HEATING_ENTITY_IDS = {
  tankA: "sensor.sous_station_bat_a_temperature_cuve",
  tankB: "sensor.batiment_b_ballon_b",
  tankD: "sensor.esphome_web_61063e_tampon_haut",
  woodBoiler: "sensor.esphome_web_61063e_temp_rature_chaudi_re",
  fuelSetpoint: "climate.chaudiere_fioul",
  servo: "sensor.batiment_b_position_servo_ballon_b",
  woodFault: "binary_sensor.esphome_web_61063e_d_faut_chaudi_re",
  roomD: "climate.smart_thermostat_2308108824334860120148e1e9d6496e",
  roomDSetpoint: "climate.smart_thermostat_2308108824334860120148e1e9d6496e",
} as const;

export type HeatingEntityKey = keyof typeof HEATING_ENTITY_IDS;
export type HeatingFreshness = "fresh" | "aging" | "stale" | "unknown";
export type HeatingAvailability = "available" | "unavailable" | "missing" | "invalid";
export type HeatingSourceError = "ha-unreachable" | "ha-http-error" | "invalid-response";

export interface HeatingEntity {
  entity_id: string;
  state: string;
  attributes: {
    unit_of_measurement?: string;
    temperature_unit?: string;
    temperature?: number | string;
    current_temperature?: number | string;
    preset_mode?: string;
    transmitted_at?: string;
  };
  last_reported?: string;
  last_updated?: string;
  last_changed?: string;
}

export interface HeatingSnapshot {
  version: 1;
  connected: boolean;
  /** Time of the most recent attempt; never used as the measurement timestamp. */
  checkedAt: string;
  /** Most recent successful read of HA; retained across a transport failure. */
  lastSuccessfulAt: string | null;
  errorCode?: HeatingSourceError;
  /** Role keys (tankA, etc.), because Firebase keys cannot contain HA's dots. */
  entities: Partial<Record<HeatingEntityKey, HeatingEntity>>;
  /** Last valid numeric observations, with their original source timestamps. */
  lastValid?: Partial<Record<HeatingEntityKey, HeatingEntity>>;
}

export interface HeatingMetric {
  value: number | null;
  unit: "°C" | "%";
  reportedAt: string | null;
  /** True when value is retained from an earlier valid source observation. */
  isFallback: boolean;
  /** Timestamp of the current source state, distinct from the value timestamp. */
  sourceStateAt: string | null;
  freshness: HeatingFreshness;
  availability: HeatingAvailability;
  label: string;
}

export interface ChauffageStatus {
  connected: boolean;
  checkedAt: string | null;
  lastSuccessfulAt: string | null;
  relayFreshness: HeatingFreshness;
  errorCode?: HeatingSourceError;
  measurements: Record<"tankA" | "tankB" | "tankD" | "woodBoiler", HeatingMetric>;
  fuel: { setpoint: HeatingMetric; mode: string | null; source: "transmitted" | "legacy" | "unknown" };
  roomD: { temperature: HeatingMetric; setpoint: HeatingMetric; mode: "manual" | "automatic" | null; hvacState: string | null };
  diagnostics: { servo: HeatingMetric; woodFault: boolean | null };
  hasData: boolean;
}

const PHYSICAL_FRESH_MS = 5 * 60_000;
const PHYSICAL_STALE_MS = 30 * 60_000;
const MAX_FUTURE_SKEW_MS = 60_000;
const UNAVAILABLE = new Set(["unavailable", "unknown", "none", ""]);
const ERROR_CODES = new Set<HeatingSourceError>(["ha-unreachable", "ha-http-error", "invalid-response"]);

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getHeatingEntityIds(): string[] {
  return [...Object.values(HEATING_ENTITY_IDS), HEATING_TRANSMITTED_ENTITY_ID];
}

/** Keep only known entity IDs and the small set of attributes needed by the page. */
export function selectHeatingEntities(states: unknown): HeatingSnapshot["entities"] {
  const output: HeatingSnapshot["entities"] = {};
  const candidates = Array.isArray(states) ? states : record(states) ? Object.values(states) : [];
  for (const [key, id] of Object.entries(HEATING_ENTITY_IDS)) {
    const raw = (key === "fuelSetpoint" ? candidates.find((item: unknown) => record(item) && item.entity_id === HEATING_TRANSMITTED_ENTITY_ID) : undefined)
      ?? candidates.find((item: unknown) => record(item) && item.entity_id === id);
    if (!record(raw) || typeof raw.state !== "string") continue;
    const attributes: HeatingEntity["attributes"] = {};
    if (record(raw.attributes)) {
      for (const field of ["unit_of_measurement", "temperature_unit", "transmitted_at"] as const) {
        if (typeof raw.attributes[field] === "string") attributes[field] = raw.attributes[field];
      }
      if (typeof raw.attributes.temperature === "string" || typeof raw.attributes.temperature === "number") {
        attributes.temperature = raw.attributes.temperature;
      }
      if (typeof raw.attributes.current_temperature === "string" || typeof raw.attributes.current_temperature === "number") {
        attributes.current_temperature = raw.attributes.current_temperature;
      }
      if (typeof raw.attributes.preset_mode === "string") attributes.preset_mode = raw.attributes.preset_mode;
    }
    const entity: HeatingEntity = { entity_id: String(raw.entity_id), state: raw.state, attributes };
    for (const field of ["last_reported", "last_updated", "last_changed"] as const) {
      if (typeof raw[field] === "string") entity[field] = raw[field];
    }
    output[key as HeatingEntityKey] = entity;
  }
  return output;
}

export function buildHeatingSnapshot(states: unknown, checkedAt: string, previous: HeatingSnapshot | null = null): HeatingSnapshot {
  const entities = selectHeatingEntities(states);
  return {
    version: 1, connected: true, checkedAt, lastSuccessfulAt: checkedAt, entities,
    lastValid: mergeHeatingLastValid(previous?.lastValid, previous?.entities, entities, Date.parse(checkedAt)),
  };
}

export function heatingFailureSnapshot(
  previous: HeatingSnapshot | null,
  checkedAt: string,
  errorCode: HeatingSourceError,
): HeatingSnapshot {
  return {
    version: 1, connected: false, checkedAt, errorCode,
    lastSuccessfulAt: previous?.lastSuccessfulAt ?? null,
    entities: selectHeatingEntities(previous?.entities),
    lastValid: mergeHeatingLastValid(previous?.lastValid, previous?.entities, {}, Date.parse(checkedAt)),
  };
}

function validTimestamp(value: unknown, nowMs: number): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time) || time < 0 || time > nowMs + MAX_FUTURE_SKEW_MS) return null;
  return new Date(time).toISOString();
}

export function classifyHeatingFreshness(timestamp: string | null, nowMs: number): HeatingFreshness {
  const valid = validTimestamp(timestamp, nowMs);
  if (!valid) return "unknown";
  const age = Math.max(0, nowMs - Date.parse(valid));
  if (age <= PHYSICAL_FRESH_MS) return "fresh";
  if (age <= PHYSICAL_STALE_MS) return "aging";
  return "stale";
}

/** Orange is an age indication, independent of a temporary connection loss. */
export function heatingReadingNeedsAttention(metric: HeatingMetric): boolean {
  return metric.value !== null && metric.freshness === "stale";
}

function numberValue(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function metric(
  entity: HeatingEntity | undefined,
  label: string,
  nowMs: number,
  options: { setpoint?: boolean; percentage?: boolean; roomTemperature?: boolean } = {},
): HeatingMetric {
  const unit = options.percentage ? "%" : "°C";
  const transmitted = options.setpoint && entity?.entity_id === HEATING_TRANSMITTED_ENTITY_ID;
  const reportedAt = validTimestamp(transmitted ? entity?.attributes.transmitted_at : entity?.last_reported ?? entity?.last_updated ?? entity?.last_changed, nowMs);
  const sourceStateAt = validTimestamp(entity?.last_updated ?? entity?.last_changed ?? entity?.last_reported, nowMs);
  const base: HeatingMetric = {
    value: null, unit, reportedAt: null, isFallback: false, sourceStateAt,
    freshness: classifyHeatingFreshness(sourceStateAt, nowMs),
    availability: entity ? "unavailable" : "missing", label,
  };
  if (!entity || UNAVAILABLE.has(entity.state.trim().toLowerCase())) return base;
  const rawValue = options.roomTemperature ? entity.attributes.current_temperature
    : options.setpoint && !transmitted ? entity.attributes.temperature : entity.state;
  const value = numberValue(rawValue);
  // HA climate entities do not usually carry a unit. This installation uses °C;
  // an explicit different unit is rejected rather than silently relabelled.
  const sourceUnit = entity.attributes.temperature_unit ?? entity.attributes.unit_of_measurement;
  const supportedUnit = options.percentage
    ? sourceUnit === "%"
    : sourceUnit === "°C" || sourceUnit === "C" || ((options.setpoint && !transmitted || options.roomTemperature) && sourceUnit === undefined);
  if (value === null || !reportedAt || !supportedUnit || (options.percentage && (value < 0 || value > 100))) {
    return { ...base, availability: "invalid" };
  }
  return {
    ...base, value, reportedAt, availability: "available",
    // An unchanged persisted setting is not an old physical measurement.
    freshness: options.setpoint ? "fresh" : classifyHeatingFreshness(reportedAt, nowMs),
  };
}


export const HEATING_METRIC_KEYS = ["tankA", "tankB", "tankD", "woodBoiler", "fuelSetpoint", "servo", "roomD", "roomDSetpoint"] as const;
export type HeatingMetricKey = typeof HEATING_METRIC_KEYS[number];

function metricOptions(key: HeatingMetricKey) {
  return { setpoint: key === "fuelSetpoint" || key === "roomDSetpoint", percentage: key === "servo", roomTemperature: key === "roomD" };
}

/** Never promote malformed values, unknown units or untrustworthy dates to a last-good observation. */
export function mergeHeatingLastValid(
  retained: unknown, priorEntities: unknown, currentEntities: unknown, nowMs = Date.now(),
): NonNullable<HeatingSnapshot["lastValid"]> {
  const result: NonNullable<HeatingSnapshot["lastValid"]> = {};
  for (const source of [retained, priorEntities, currentEntities]) {
    const entities = selectHeatingEntities(source);
    for (const key of HEATING_METRIC_KEYS) {
      const entity = entities[key];
      const value = metric(entity, key, nowMs, metricOptions(key));
      if (entity && value.availability === "available" && value.reportedAt) {
        const oldValue = metric(result[key], key, nowMs, metricOptions(key));
        if (!oldValue.reportedAt || Date.parse(value.reportedAt) >= Date.parse(oldValue.reportedAt)) result[key] = entity;
      }
    }
  }
  return result;
}

function retainedMetric(
  entity: HeatingEntity | undefined, retained: HeatingEntity | undefined, label: string,
  nowMs: number, options: { setpoint?: boolean; percentage?: boolean; roomTemperature?: boolean } = {},
): HeatingMetric {
  const current = metric(entity, label, nowMs, options);
  // A new controller with no transmission yet must not inherit the old thermostat's setpoint.
  const previous = metric(entity?.entity_id === HEATING_TRANSMITTED_ENTITY_ID && retained?.entity_id !== HEATING_TRANSMITTED_ENTITY_ID ? undefined : retained, label, nowMs, options);
  if (current.value !== null && (!previous.reportedAt || !current.reportedAt
    || Date.parse(current.reportedAt) >= Date.parse(previous.reportedAt))) return current;
  if (previous.value === null) return current;
  return {
    ...current, value: previous.value, reportedAt: previous.reportedAt, isFallback: true,
    // Retained settings must also be visibly dated when their source is unavailable.
    freshness: classifyHeatingFreshness(previous.reportedAt, nowMs),
  };
}

/** Accept unknown Firebase data: malformed or older schema is an empty state. */
export function normalizeHeatingSnapshot(raw: unknown, nowMs = Date.now()): ChauffageStatus {
  const snapshot = record(raw) && raw.version === 1 ? raw : null;
  const entities = selectHeatingEntities(snapshot?.entities);
  const lastValid = mergeHeatingLastValid(snapshot?.lastValid, {}, {}, nowMs);
  const fuelEntity = entities.fuelSetpoint;
  const roomDEntity = entities.roomD;
  const checkedAt = validTimestamp(snapshot?.checkedAt, nowMs);
  const lastSuccessfulAt = validTimestamp(snapshot?.lastSuccessfulAt, nowMs);
  const fault = entities.woodFault?.state;
  return {
    connected: snapshot?.connected === true,
    checkedAt, lastSuccessfulAt,
    relayFreshness: classifyHeatingFreshness(lastSuccessfulAt, nowMs),
    ...(typeof snapshot?.errorCode === "string" && ERROR_CODES.has(snapshot.errorCode as HeatingSourceError)
      ? { errorCode: snapshot.errorCode as HeatingSourceError } : {}),
    measurements: {
      tankA: retainedMetric(entities.tankA, lastValid.tankA, "Ballon bâtiment A", nowMs),
      tankB: retainedMetric(entities.tankB, lastValid.tankB, "Ballon bâtiment B", nowMs),
      tankD: retainedMetric(entities.tankD, lastValid.tankD, "Ballon bâtiment D", nowMs),
      woodBoiler: retainedMetric(entities.woodBoiler, lastValid.woodBoiler, "Chaudière à bois", nowMs),
    },
    fuel: {
      setpoint: retainedMetric(fuelEntity, lastValid.fuelSetpoint, fuelEntity?.entity_id === HEATING_TRANSMITTED_ENTITY_ID ? "Dernière consigne transmise via API" : "Ancien réglage mémorisé", nowMs, { setpoint: true }),
      mode: fuelEntity?.entity_id === HEATING_ENTITY_IDS.fuelSetpoint && !UNAVAILABLE.has(fuelEntity.state.trim().toLowerCase()) ? fuelEntity.state : null,
      source: fuelEntity?.entity_id === HEATING_TRANSMITTED_ENTITY_ID ? "transmitted" : fuelEntity?.entity_id === HEATING_ENTITY_IDS.fuelSetpoint ? "legacy" : "unknown",
    },
    roomD: {
      temperature: retainedMetric(roomDEntity, lastValid.roomD, "Température ambiante du bâtiment D", nowMs, { roomTemperature: true }),
      setpoint: retainedMetric(entities.roomDSetpoint, lastValid.roomDSetpoint, "Consigne du thermostat du bâtiment D", nowMs, { setpoint: true }),
      mode: roomDEntity && !UNAVAILABLE.has(roomDEntity.state.trim().toLowerCase())
        ? roomDEntity.attributes.preset_mode === "auto" ? "automatic"
          : roomDEntity.attributes.preset_mode ? "manual" : null
        : null,
      hvacState: roomDEntity && !UNAVAILABLE.has(roomDEntity.state.trim().toLowerCase()) ? roomDEntity.state : null,
    },
    diagnostics: {
      servo: retainedMetric(entities.servo, lastValid.servo, "Position du servomoteur", nowMs, { percentage: true }),
      woodFault: fault === "on" ? true : fault === "off" ? false : null,
    },
    hasData: Object.keys(entities).length > 0 || Object.keys(lastValid).length > 0,
  };
}

export function formatHeatingValue(metricValue: HeatingMetric): string {
  if (metricValue.value === null) return "—";
  return `${metricValue.value.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${metricValue.unit}`;
}
