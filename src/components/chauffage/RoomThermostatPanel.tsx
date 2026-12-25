"use client";

import { useEffect, useRef, useState } from "react";
import { Settings, Thermometer } from "lucide-react";
import { Button, Notice, Sheet } from "@/components/ui/FarmUI";
import type { ChauffageStatus, HeatingMetric } from "@/lib/chauffage";
import type { RoomDCommand, RoomDProtection, RoomDStatus } from "@/lib/room-d-control";
import { validProtection } from "@/lib/room-d-control";
import TemperatureSelect from "./TemperatureSelect";
import HeatingSettingConfirmation from "./HeatingSettingConfirmation";
import styles from "./RoomThermostatPanel.module.css";

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
function display(metric: HeatingMetric, loading: boolean) { return metric.value === null ? loading ? "…" : "—" : `${number.format(metric.value)} °C`; }
const protectionMatches = (a: RoomDProtection, b: RoomDProtection) => a.enabled === b.enabled && a.stop === b.stop && a.resume === b.resume;
type Send = (command: RoomDCommand, options?: { temperature?: number; enabled?: boolean; stop?: number; resume?: number }) => Promise<RoomDStatus | null>;

function RoomDSettings({ status, offline, busy, refreshing, error, onRefresh, onSend, onClose }: { status: RoomDStatus | null; offline: boolean; busy: boolean; refreshing: boolean; error: string | null; onRefresh: () => Promise<RoomDStatus>; onSend: Send; onClose: () => void }) {
  const [temperature, setTemperature] = useState(String(status?.target ?? 9));
  const [protection, setProtection] = useState<RoomDProtection>(status?.protection ?? { enabled: false, stop: 63, resume: 66, latched: false });
  const [pendingKind, setPendingKind] = useState<"mode" | "temperature" | "protection" | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const lock = useRef(false);
  const awaitingStatus = useRef<{ protection: RoomDProtection; since: number } | null>(null);
  useEffect(() => {
    if (!status || lock.current) return;
    if (awaitingStatus.current) {
      if (protectionMatches(status.protection, awaitingStatus.current.protection) || Date.now() - awaitingStatus.current.since > 30_000) awaitingStatus.current = null;
      else return;
    }
    setProtection(status.protection);
    setTemperature(String(status.target ?? 9));
  }, [status]);
  useEffect(() => { void onRefresh().catch(() => {}); }, [onRefresh]);
  const ready = !!status?.available && !busy && pendingKind === null;
  const protectedNow = status?.protection.enabled && status.protection.latched;
  const target = Number(temperature);
  const validTarget = Number.isFinite(target) && target >= 5 && target <= 35 && target * 2 === Math.round(target * 2);

  async function send(command: RoomDCommand, options: Parameters<Send>[1] = {}, kind: "mode" | "temperature" = "mode") {
    if (lock.current || !ready) return;
    lock.current = true; setPendingKind(kind); setLocalError(null);
    try {
      const confirmed = await onSend(command, options);
      if (confirmed) setTemperature(String(confirmed.target ?? temperature));
    } catch (failure) { setTemperature(String(status?.target ?? 9)); setLocalError(failure instanceof Error ? failure.message : "Commande non confirmée."); }
    finally { lock.current = false; setPendingKind(null); }
  }
  async function applyProtection(next: RoomDProtection) {
    if (lock.current || !ready || !validProtection(next.stop, next.resume)) return;
    lock.current = true; setPendingKind("protection"); setLocalError(null); setProtection(next);
    try {
      const confirmed = await onSend("protection", { enabled: next.enabled, stop: next.stop, resume: next.resume });
      if (confirmed && !protectionMatches(confirmed.protection, next)) throw new Error("Le réglage retourné ne correspond pas au choix. Vérifie l’état actuel.");
      if (confirmed) setProtection(confirmed.protection);
      else awaitingStatus.current = { protection: next, since: Date.now() };
    } catch (failure) {
      awaitingStatus.current = null;
      if (status) setProtection(status.protection);
      setLocalError(failure instanceof Error ? failure.message : "Protection non confirmée.");
    } finally { lock.current = false; setPendingKind(null); }
  }
  function selectStop(value: string) {
    const nextStop = Number(value);
    const margin = Math.min(10, Math.max(1, protection.resume - protection.stop));
    const nextResume = Math.min(80, nextStop + margin);
    void applyProtection({ ...protection, stop: nextStop, resume: nextResume });
  }
  function selectResume(value: string) { void applyProtection({ ...protection, resume: Number(value) }); }
  function selectTemperature(value: string) {
    setTemperature(value);
    void send("manual", { temperature: Number(value) }, "temperature");
  }
  return <Sheet title="Thermostat · bâtiment D" description="Meross · chauffage et protection du ballon A" onClose={onClose} busy={busy || pendingKind !== null}>
    <div className={styles.sheetBody}>
      {!ready && pendingKind === null && <><Notice tone="warning">{offline ? "Le téléphone signale une connexion interrompue. Réessaie la lecture." : error || "État récent du thermostat en attente. Vérifie la connexion."}</Notice><Button variant="secondary" busy={refreshing} disabled={refreshing} onClick={() => { void onRefresh().catch(() => {}); }}>Vérifier la connexion</Button></>}
      <section><h3>Chauffage</h3><div className={styles.choices} role="group" aria-label="État du chauffage du bâtiment D">
        <Button variant="secondary" aria-pressed={!!status?.available && status.hvac === "off"} disabled={!ready} onClick={() => { void send("off"); }}>Arrêter</Button>
        <Button variant="secondary" aria-pressed={!!status?.available && status.hvac === "heat"} disabled={!ready || !!protectedNow} onClick={() => { void send("heat"); }}>Mettre en marche</Button>
      </div></section>
      <section><h3>Mode</h3><div className={styles.choices} role="group" aria-label="Mode du thermostat du bâtiment D">
        <Button variant="secondary" aria-pressed={!!status?.available && status.preset === "custom"} disabled={!ready || !!protectedNow || !validTarget} onClick={() => { void send("manual", { temperature: target }); }}>Manuel</Button>
        <Button variant="secondary" aria-pressed={!!status?.available && status.preset === "auto"} disabled={!ready || !!protectedNow} onClick={() => { void send("auto"); }}>Suivre le planning</Button>
      </div><p className={styles.hint}>Le planning est celui enregistré dans le thermostat Meross.</p>
        <HeatingSettingConfirmation pending={pendingKind === "mode"} confirmed={!!status?.available && pendingKind !== "mode"} pendingText="Mode en cours de confirmation…" confirmedText={`Mode actuel : ${status?.preset === "auto" ? "planning" : status?.preset === "custom" ? "manuel" : status?.hvac === "off" ? "arrêt" : "chauffage"}`} />
      </section>
      <section><label htmlFor="room-d-target">Consigne manuelle</label><div className={styles.inputRow}><TemperatureSelect id="room-d-target" min={5} max={35} step={0.5} value={temperature} disabled={!ready || !!protectedNow} onChange={selectTemperature} /></div><p className={styles.hint}>Choisir une température active le mode manuel.</p>
        <HeatingSettingConfirmation pending={pendingKind === "temperature"} confirmed={!!status?.available && status.target === Number(temperature) && pendingKind !== "temperature"} pendingText="Consigne en cours de confirmation…" confirmedText={`Consigne enregistrée : ${status?.target ?? "—"} °C`} idleText="Consigne en attente de confirmation" />
      </section>
      <section className={styles.protection}><h3>Protection du ballon A</h3><p className={styles.hint}>Coupe le chauffage D quand le ballon A atteint le seuil bas ; le réautorise au seuil haut.</p>
        <label className={styles.toggle}><input type="checkbox" checked={protection.enabled} disabled={!ready} onChange={event => { void applyProtection({ ...protection, enabled: event.target.checked }); }} />Activer la protection</label>
        <HeatingSettingConfirmation pending={pendingKind === "protection"} confirmed={!!status?.available && protection.enabled && pendingKind !== "protection"} pendingText="Protection en cours de confirmation…" confirmedText="Protection activée dans Home Assistant" idleText="Protection désactivée" />
        <div className={styles.limits}><label>Couper sous<TemperatureSelect min={35} max={75} value={String(protection.stop)} disabled={!ready} onChange={selectStop} /></label><label>Reprendre à<TemperatureSelect min={Math.max(36, protection.stop + 1)} max={Math.min(80, protection.stop + 10)} value={String(protection.resume)} disabled={!ready} onChange={selectResume} /></label></div>
        <p className={styles.hint}>Écart de 1 à 10 °C. Chaque choix est enregistré et confirmé automatiquement.</p>
        {protectedNow && <Notice tone="warning">Chauffage D coupé par la protection du ballon A.</Notice>}
      </section>
      {localError && <Notice tone="error">{localError}</Notice>}
    </div>
  </Sheet>;
}
export default function RoomThermostatPanel({ room, connected, loading, onShowHistory, control, offline, busy, refreshing, error, onRefresh, onSend }: {
  room: ChauffageStatus["roomD"]; connected: boolean; loading: boolean; onShowHistory: () => void;
  control: RoomDStatus | null; offline: boolean; busy: boolean; refreshing: boolean; error: string | null; onRefresh: () => Promise<RoomDStatus>;
  onSend: Send;
}) {
  const [open, setOpen] = useState(false);
  const mode = room.mode === "automatic" ? "Planning" : room.mode === "manual" ? "Manuel" : "Mode inconnu";
  const recent = connected && room.temperature.availability === "available" && room.temperature.freshness === "fresh";
  return <section className={styles.panel} aria-labelledby="room-d-title"><header className={styles.header}><div className={styles.title}><Thermometer aria-hidden="true" /><h3 id="room-d-title">Thermostat Meross</h3></div><div className={styles.headerRight}><span className={styles.mode} title={mode}>{room.mode === "automatic" ? "A" : room.mode === "manual" ? "M" : "?"}</span><button type="button" className={styles.settings} onClick={() => setOpen(true)} aria-label="Régler le thermostat du bâtiment D"><Settings aria-hidden="true" /></button></div></header>
    <button type="button" className={styles.readings} onClick={onShowHistory} aria-label="Voir la courbe de température du thermostat du bâtiment D"><span>Ambiante <strong>{display(room.temperature, loading)}</strong></span><span>Consigne <strong>{display(room.setpoint, loading)}</strong></span></button>
    <p className={styles.state}>{control?.protection.latched ? "Coupé par protection du ballon A" : room.hvacState === "off" ? "Chauffage arrêté" : recent ? mode : "Dernier relevé connu"}</p>
    {open && <RoomDSettings status={control} offline={offline} busy={busy} refreshing={refreshing} error={error} onRefresh={onRefresh} onSend={onSend} onClose={() => setOpen(false)} />}
  </section>;
}
