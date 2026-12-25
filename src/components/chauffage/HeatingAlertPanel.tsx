"use client";

import { useEffect, useId, useRef, useState } from "react";
import { BellRing } from "lucide-react";
import TemperatureSelect from "./TemperatureSelect";
import HeatingSettingConfirmation from "./HeatingSettingConfirmation";
import { Field, Notice, farmStyles } from "@/components/ui/FarmUI";
import type { HeatingAlertState } from "@/lib/chauffage-alerts";
import styles from "./HeatingAlertPanel.module.css";

type Choice = { enabled: boolean; woodBoiler: number | null; tankA: number | null };
const fromSettings = (settings: HeatingAlertState): Choice => ({ enabled: settings.enabled, woodBoiler: settings.thresholds.woodBoiler, tankA: settings.thresholds.tankA });

export default function HeatingAlertPanel({ settings, loading, busy, error, offline, onSave }: { settings: HeatingAlertState; loading: boolean; busy: boolean; error: string | null; offline: boolean; onSave: (input: Choice) => Promise<void> }) {
  const id = useId();
  const [choice, setChoice] = useState<Choice>(() => fromSettings(settings));
  const [pending, setPending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const lock = useRef(false);
  const expected = useRef<Choice | null>(null);
  useEffect(() => {
    if (lock.current) return;
    if (expected.current) {
      const current = fromSettings(settings);
      if (current.enabled !== expected.current.enabled || current.woodBoiler !== expected.current.woodBoiler || current.tankA !== expected.current.tankA) return;
      expected.current = null;
    }
    setChoice(fromSettings(settings)); setConfirmed(true);
  }, [settings]);
  async function change(next: Choice) {
    if (lock.current || busy || pending || offline || loading) return;
    lock.current = true; setPending(true); setConfirmed(false); setSaveError(null); setChoice(next);
    try { await onSave(next); expected.current = next; setConfirmed(true); }
    catch (failure) { expected.current = null; setChoice(fromSettings(settings)); setSaveError(failure instanceof Error ? failure.message : "Le réglage n’a pas été confirmé."); }
    finally { lock.current = false; setPending(false); }
  }
  const disabled = loading || offline || busy || pending;
  return <section className={`${farmStyles.theme} ${styles.card}`} aria-labelledby={`${id}-title`}>
    <header className={styles.header}><div><h3 id={`${id}-title`}>Alertes température</h3><p>L’adresse d’envoi est celle configurée avec Resend. Au maximum un e-mail par 24 h et par seuil dépassé.</p></div><BellRing aria-hidden="true" /></header>
    {loading ? <p className={styles.muted}>Chargement des réglages…</p> : <>
      <label className={styles.switch}><input type="checkbox" checked={choice.enabled} disabled={disabled} onChange={event => { void change({ ...choice, enabled: event.target.checked }); }} /><span>Activer les alertes par e-mail</span></label>
      <div className={styles.grid}>
        <Field label="Seuil chaudière bois (°C)" htmlFor={`${id}-boiler`} hint="Pas de 1 °C, entre 0 et 110 °C."><div className={styles.stepper}><TemperatureSelect id={`${id}-boiler`} min={0} max={110} allowEmpty disabled={disabled} value={choice.woodBoiler?.toString() ?? ""} onChange={value => { void change({ ...choice, woodBoiler: value === "" ? null : Number(value) }); }} /></div></Field>
        <Field label="Seuil ballon A (°C)" htmlFor={`${id}-tank`} hint="Pas de 1 °C, entre 0 et 110 °C."><div className={styles.stepper}><TemperatureSelect id={`${id}-tank`} min={0} max={110} allowEmpty disabled={disabled} value={choice.tankA?.toString() ?? ""} onChange={value => { void change({ ...choice, tankA: value === "" ? null : Number(value) }); }} /></div></Field>
      </div>
      <HeatingSettingConfirmation pending={pending || busy} confirmed={confirmed && !saveError} pendingText="Alertes en cours de confirmation…" confirmedText="Alertes enregistrées" idleText="En attente de confirmation" />
      {(error || saveError) && <Notice tone="error">{error || saveError}</Notice>}
    </>}
  </section>;
}
