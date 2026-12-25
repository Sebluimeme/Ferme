"use client";

import { CheckCircle2 } from "lucide-react";
import styles from "./HeatingSettingConfirmation.module.css";

export default function HeatingSettingConfirmation({ pending = false, confirmed = false, pendingText = "Confirmation en cours…", confirmedText = "Réglage confirmé", idleText = "En attente" }: {
  pending?: boolean;
  confirmed?: boolean;
  pendingText?: string;
  confirmedText?: string;
  idleText?: string;
}) {
  return <p className={`${styles.state} ${!pending && confirmed ? styles.confirmed : ""}`} role="status">
    <CheckCircle2 aria-hidden="true" />
    <span>{pending ? pendingText : confirmed ? confirmedText : idleText}</span>
  </p>;
}
