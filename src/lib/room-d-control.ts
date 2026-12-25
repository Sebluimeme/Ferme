export const ROOM_D_PATH = "chauffage-ha/room-d-control";
export const ROOM_D_ENTITY = "climate.smart_thermostat_2308108824334860120148e1e9d6496e";
export const ROOM_D_TANK_A = "sensor.sous_station_bat_a_temperature_cuve";
export type RoomDCommand = "off" | "heat" | "manual" | "auto" | "temperature" | "protection";
export interface RoomDProtection { enabled: boolean; stop: number; resume: number; latched: boolean }
export interface RoomDStatus { available: boolean; updatedAt: number; revision: number; hvac: string | null; preset: string | null; target: number | null; tankA: number | null; protection: RoomDProtection }
export interface RoomDRequest { id: string; version: 1; requestedBy: string; createdAt: number; expiresAt: number; expectedRevision: number; command: RoomDCommand; temperature?: number; enabled?: boolean; stop?: number; resume?: number; status: "pending" | "processing" | "accepted" | "rejected" | "uncertain"; processedAt?: number; message?: string }
export const defaultRoomDProtection = { enabled: false, stop: 63, resume: 66, latched: false };
export function validProtection(stop: number, resume: number) { return Number.isInteger(stop) && stop >= 35 && stop <= 75 && Number.isInteger(resume) && resume >= stop + 1 && resume <= Math.min(80, stop + 10); }
export function validRoomDRequest(value: unknown, key: string, now = Date.now()): value is RoomDRequest {
  if (!value || typeof value !== "object") return false;
  const r = value as RoomDRequest;
  if (!/^\d{13}-[a-f0-9]{32}$/.test(key) || r.id !== key || r.version !== 1 || typeof r.requestedBy !== "string" || !r.requestedBy || r.status !== "pending" || !Number.isInteger(r.createdAt) || !Number.isInteger(r.expiresAt) || r.createdAt > now + 30_000 || r.expiresAt <= now || r.expiresAt > r.createdAt + 90_000 || !Number.isInteger(r.expectedRevision) || r.expectedRevision < 0) return false;
  if (!["off", "heat", "manual", "auto", "temperature", "protection"].includes(r.command)) return false;
  if (r.command === "temperature" || r.command === "manual") return typeof r.temperature === "number" && Number.isFinite(r.temperature) && r.temperature >= 5 && r.temperature <= 35 && r.temperature * 2 === Math.round(r.temperature * 2);
  if (r.command === "protection") return typeof r.enabled === "boolean" && validProtection(r.stop ?? NaN, r.resume ?? NaN);
  return true;
}
export function normalizeRoomDStatus(value: unknown, now = Date.now()): RoomDStatus | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<RoomDStatus>;
  if (!Number.isInteger(v.revision) || !Number.isFinite(v.updatedAt)) return null;
  const p = v.protection;
  return { available: v.available === true && now - (v.updatedAt ?? 0) < 60_000, updatedAt: v.updatedAt!, revision: v.revision!, hvac: typeof v.hvac === "string" ? v.hvac : null, preset: typeof v.preset === "string" ? v.preset : null, target: typeof v.target === "number" ? v.target : null, tankA: typeof v.tankA === "number" ? v.tankA : null, protection: p && validProtection(p.stop, p.resume) ? { enabled: p.enabled === true, stop: p.stop, resume: p.resume, latched: p.latched === true } : defaultRoomDProtection };
}
