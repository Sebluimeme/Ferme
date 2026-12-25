"use client";

import { ChevronRight, Flame, Thermometer } from "lucide-react";
import { useRouter } from "next/navigation";
import { useChauffage } from "@/hooks/useChauffage";
import styles from "./HeatingHomeCard.module.css";

const fmt = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export default function HeatingHomeCard() {
  const router = useRouter();
  const { status, loading } = useChauffage();
  const tankD = status.measurements.tankD;
  const boiler = status.measurements.woodBoiler;
  const room = status.roomD;
  const mode = room.mode === "automatic" ? "Automatique" : room.mode === "manual" ? "Manuel" : "Mode inconnu";
  const current = room.temperature.value === null ? "—" : `${fmt.format(room.temperature.value)} °C`;
  const setpoint = room.setpoint.value === null ? "—" : `${fmt.format(room.setpoint.value)} °C`;
  const recent = status.connected && status.relayFreshness === "fresh" && room.temperature.freshness === "fresh" && room.temperature.availability === "available";
  return <section className={styles.card} aria-labelledby="home-heating-title">
    <button type="button" className={styles.header} onClick={() => router.push("/chauffage")}>
      <span className={styles.icon}><Flame aria-hidden="true" /></span><span className={styles.title}><strong id="home-heating-title">Chauffage</strong><small>Bâtiment D · vue rapide</small></span><ChevronRight aria-hidden="true" />
    </button>
    <div className={styles.room}>
      <div className={styles.roomHeading}><strong>Thermostat du bâtiment D</strong><span className={styles.mode}><span className={styles.modeCircle} aria-hidden="true">{room.mode === "automatic" ? "A" : room.mode === "manual" ? "M" : "?"}</span><span>{mode}</span></span></div>
      <div className={styles.roomReadings}>
        <div><small>Température ambiante</small><strong>{loading && room.temperature.value === null ? "…" : current}</strong></div>
        <div><small>Consigne</small><strong>{loading && room.setpoint.value === null ? "…" : setpoint}</strong></div>
      </div>
      <p className={styles.roomState}>{room.hvacState === "off" ? "Thermostat arrêté" : !recent && room.temperature.value !== null ? "Dernier relevé connu" : !recent ? "Mesure indisponible" : "Relevé récent"}</p>
    </div>
    <div className={styles.readings}>
      <div><Thermometer aria-hidden="true" /><span><small>Ballon D</small><strong>{loading && tankD.value === null ? "…" : tankD.value === null ? "—" : `${fmt.format(tankD.value)} °C`}</strong></span></div>
      <div><Flame aria-hidden="true" /><span><small>Chaudière bois</small><strong>{boiler.value === null ? "—" : `${fmt.format(boiler.value)} °C`}</strong></span></div>
    </div>
    <button type="button" className={styles.more} onClick={() => router.push("/chauffage")}>Voir plus dans Chauffage</button>
  </section>;
}
