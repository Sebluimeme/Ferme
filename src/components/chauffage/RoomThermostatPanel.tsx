"use client";

import { ChartNoAxesCombined, Thermometer } from "lucide-react";
import type { ChauffageStatus, HeatingMetric } from "@/lib/chauffage";
import styles from "./RoomThermostatPanel.module.css";

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

function display(metric: HeatingMetric, loading: boolean) {
  if (metric.value === null) return loading ? "…" : "—";
  return `${number.format(metric.value)} °C`;
}

export default function RoomThermostatPanel({ room, connected, loading, onShowHistory }: {
  room: ChauffageStatus["roomD"];
  connected: boolean;
  loading: boolean;
  onShowHistory: () => void;
}) {
  const mode = room.mode === "automatic" ? "Automatique" : room.mode === "manual" ? "Manuel" : "Mode inconnu";
  const recent = connected && room.temperature.availability === "available" && room.temperature.freshness === "fresh";
  const state = room.hvacState === "off" ? "Thermostat arrêté" : recent ? "Relevé récent" : room.temperature.value !== null ? "Dernier relevé connu" : "Mesure indisponible";

  return <section className={styles.panel} aria-labelledby="room-d-title">
    <header className={styles.header}>
      <div className={styles.title}><Thermometer aria-hidden="true" /><h2 id="room-d-title">Thermostat · bâtiment D</h2></div>
      <div className={styles.mode}><span className={styles.modeCircle} aria-hidden="true">{room.mode === "automatic" ? "A" : room.mode === "manual" ? "M" : "?"}</span><span>{mode}</span></div>
    </header>
    <div className={styles.readings}>
      <div><span>Température ambiante</span><strong>{display(room.temperature, loading)}</strong></div>
      <div><span>Consigne</span><strong>{display(room.setpoint, loading)}</strong></div>
    </div>
    <p className={styles.state}>{state}</p>
    <button type="button" className={styles.history} onClick={onShowHistory}><ChartNoAxesCombined aria-hidden="true" />Voir la courbe de température</button>
  </section>;
}
