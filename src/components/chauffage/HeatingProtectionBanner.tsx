"use client";

import { ShieldAlert } from "lucide-react";
import type { RoomDStatus } from "@/lib/room-d-control";
import styles from "./HeatingProtectionBanner.module.css";

const temperature = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export default function HeatingProtectionBanner({ status }: { status: RoomDStatus | null }) {
  if (!status?.protection.enabled) return null;
  const { stop, resume, latched } = status.protection;
  const reading = status.tankA === null ? null : `${temperature.format(status.tankA)} °C`;
  const detail = !status.available
    ? "Dernier état connu : synchronisation de la protection en attente."
    : latched
      ? reading === null
        ? "Chauffage D coupé. Sonde A sans relevé récent ; la protection attend une nouvelle mesure."
        : `Chauffage D coupé · ballon A à ${reading}. Reprise à ${resume} °C.`
      : reading === null
        ? "Sonde A sans relevé récent. Le chauffage D conserve son état actuel."
        : `Ballon A à ${reading} · coupure de D à ${stop} °C, reprise à ${resume} °C.`;
  return <aside className={`${styles.banner} ${latched ? styles.cut : ""}`} aria-label="Protection du ballon A">
    <ShieldAlert aria-hidden="true" />
    <div><strong>Protection du ballon A</strong><p>{detail}</p></div>
  </aside>;
}
