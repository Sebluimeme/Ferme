"use client";

import { useState } from "react";
import { Settings, Thermometer } from "lucide-react";
import { Button, Notice, Sheet } from "@/components/ui/FarmUI";
import type { ChauffageStatus, HeatingMetric } from "@/lib/chauffage";
import type { RoomDCommand, RoomDStatus } from "@/lib/room-d-control";
import { validProtection } from "@/lib/room-d-control";
import styles from "./RoomThermostatPanel.module.css";

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
function display(metric: HeatingMetric, loading: boolean) { return metric.value === null ? loading ? "…" : "—" : `${number.format(metric.value)} °C`; }
function RoomDSettings({ status, offline, busy, error, result, onSend, onClose }: { status: RoomDStatus | null; offline: boolean; busy: boolean; error: string | null; result: string | null; onSend: (command: RoomDCommand, options?: { temperature?: number; enabled?: boolean; stop?: number; resume?: number }) => Promise<void>; onClose: () => void }) {
  const [temperature, setTemperature] = useState(String(status?.target ?? 9));
  const [enabled, setEnabled] = useState(status?.protection.enabled ?? false);
  const [stop, setStop] = useState(String(status?.protection.stop ?? 63));
  const [resume, setResume] = useState(String(status?.protection.resume ?? 66));
  const [localError, setLocalError] = useState<string | null>(null);
  const ready = !!status?.available && !offline && !busy;
  const protectedNow = status?.protection.enabled && status.protection.latched;
  const target = Number(temperature);
  const validTarget = Number.isFinite(target) && target >= 5 && target <= 35 && target * 2 === Math.round(target * 2);
  const stopValue = Number(stop); const resumeValue = Number(resume);
  const validLimits = validProtection(stopValue, resumeValue);
  async function send(command: RoomDCommand, options = {}) { setLocalError(null); try { await onSend(command, options); } catch (failure) { setLocalError(failure instanceof Error ? failure.message : "Commande non confirmée."); } }
  return <Sheet title="Thermostat · bâtiment D" description="Meross · chauffage et protection du ballon A" onClose={onClose} busy={busy}>
    <div className={styles.sheetBody}>
      {!ready && <Notice tone="warning">Les commandes nécessitent une connexion et un état récent du thermostat.</Notice>}
      <section><h3>Chauffage</h3><div className={styles.choices}>
        <Button variant="secondary" disabled={!ready} onClick={() => { void send("off"); }}>Arrêter</Button>
        <Button variant="secondary" disabled={!ready || !!protectedNow} onClick={() => { void send("heat"); }}>Mettre en marche</Button>
      </div></section>
      <section><h3>Mode</h3><div className={styles.choices}>
        <Button variant="secondary" disabled={!ready || !!protectedNow || !validTarget} onClick={() => { void send("manual", { temperature: target }); }}>Manuel</Button>
        <Button variant="secondary" disabled={!ready || !!protectedNow} onClick={() => { void send("auto"); }}>Suivre le planning</Button>
      </div><p className={styles.hint}>Le planning est celui enregistré dans le thermostat Meross.</p></section>
      <section><label htmlFor="room-d-target">Consigne manuelle</label><div className={styles.inputRow}><input id="room-d-target" type="number" inputMode="decimal" min="5" max="35" step="0.5" value={temperature} onChange={event => setTemperature(event.target.value)} /><span>°C</span><Button variant="secondary" disabled={!ready || !!protectedNow || !validTarget} onClick={() => { void send("manual", { temperature: target }); }}>Appliquer</Button></div>{!validTarget && <p className={styles.error}>Choisis une valeur de 5 à 35 °C, par pas de 0,5 °C.</p>}</section>
      <section className={styles.protection}><h3>Protection du ballon A</h3><p className={styles.hint}>Coupe le chauffage D quand le ballon A atteint le seuil bas ; le réautorise au seuil haut.</p><label className={styles.toggle}><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} />Activer la protection</label><div className={styles.limits}><label>Couper sous<input type="number" inputMode="numeric" min="35" max="75" step="1" value={stop} onChange={event => setStop(event.target.value)} />°C</label><label>Reprendre à<input type="number" inputMode="numeric" min="36" max="80" step="1" value={resume} onChange={event => setResume(event.target.value)} />°C</label></div><p className={styles.hint}>Écart réglable de 1 à 10 °C. La protection est désactivée au départ.</p>{protectedNow && <Notice tone="warning">Chauffage D coupé par la protection du ballon A.</Notice>}<Button variant="primary" disabled={!ready || !validLimits} onClick={() => { void send("protection", { enabled, stop: stopValue, resume: resumeValue }); }}>Enregistrer la protection</Button>{!validLimits && <p className={styles.error}>Le seuil haut doit dépasser le seuil bas de 1 à 10 °C.</p>}</section>
      {(localError || error) && <Notice tone="error">{localError || error}</Notice>}{result && <p role="status" className={styles.result}>{result}</p>}
    </div>
  </Sheet>;
}
export default function RoomThermostatPanel({ room, connected, loading, onShowHistory, control, offline, busy, error, result, onSend }: {
  room: ChauffageStatus["roomD"]; connected: boolean; loading: boolean; onShowHistory: () => void;
  control: RoomDStatus | null; offline: boolean; busy: boolean; error: string | null; result: string | null;
  onSend: (command: RoomDCommand, options?: { temperature?: number; enabled?: boolean; stop?: number; resume?: number }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const mode = room.mode === "automatic" ? "Planning" : room.mode === "manual" ? "Manuel" : "Mode inconnu";
  const recent = connected && room.temperature.availability === "available" && room.temperature.freshness === "fresh";
  return <section className={styles.panel} aria-labelledby="room-d-title"><header className={styles.header}><div className={styles.title}><Thermometer aria-hidden="true" /><h3 id="room-d-title">Thermostat Meross</h3></div><div className={styles.headerRight}><span className={styles.mode} title={mode}>{room.mode === "automatic" ? "A" : room.mode === "manual" ? "M" : "?"}</span><button type="button" className={styles.settings} onClick={() => setOpen(true)} aria-label="Régler le thermostat du bâtiment D"><Settings aria-hidden="true" /></button></div></header>
    <button type="button" className={styles.readings} onClick={onShowHistory} aria-label="Voir la courbe de température du thermostat du bâtiment D"><span>Ambiante <strong>{display(room.temperature, loading)}</strong></span><span>Consigne <strong>{display(room.setpoint, loading)}</strong></span></button>
    <p className={styles.state}>{control?.protection.latched ? "Coupé par protection du ballon A" : room.hvacState === "off" ? "Chauffage arrêté" : recent ? mode : "Dernier relevé connu"}</p>
    {open && <RoomDSettings status={control} offline={offline} busy={busy} error={error} result={result} onSend={onSend} onClose={() => setOpen(false)} />}
  </section>;
}
