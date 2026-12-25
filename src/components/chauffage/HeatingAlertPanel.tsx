"use client";

import { useEffect, useId, useState } from "react";
import { BellRing, Minus, Plus } from "lucide-react";
import { Button, Field, Notice, farmStyles } from "@/components/ui/FarmUI";
import type { HeatingAlertState } from "@/lib/chauffage-alerts";
import styles from "./HeatingAlertPanel.module.css";

export default function HeatingAlertPanel({ settings, loading, busy, error, offline, onSave }: { settings: HeatingAlertState; loading: boolean; busy: boolean; error: string | null; offline: boolean; onSave: (input: { enabled: boolean; woodBoiler: number | null; tankA: number | null }) => Promise<void> }) {
  const id = useId();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [woodBoiler, setWoodBoiler] = useState(settings.thresholds.woodBoiler?.toString() ?? "");
  const [tankA, setTankA] = useState(settings.thresholds.tankA?.toString() ?? "");
  const [done, setDone] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    setEnabled(settings.enabled);
    setWoodBoiler(settings.thresholds.woodBoiler?.toString() ?? ""); setTankA(settings.thresholds.tankA?.toString() ?? "");
  }, [settings]);
  function adjust(setter: (value: string) => void, current: string, delta: number) {
    const value = Number(current);
    setter(String(Math.min(110, Math.max(0, (Number.isFinite(value) ? value : 0) + delta))));
  }
  async function save() { setDone(false); setSaveError(null); try { await onSave({ enabled, woodBoiler: woodBoiler.trim() ? Number(woodBoiler) : null, tankA: tankA.trim() ? Number(tankA) : null }); setDone(true); } catch (failure) { setSaveError(failure instanceof Error ? failure.message : "L’enregistrement n’a pas abouti."); } }
  return <section className={`${farmStyles.theme} ${styles.card}`} aria-labelledby={`${id}-title`}>
    <header className={styles.header}><div><h3 id={`${id}-title`}>Alertes température</h3><p>L’adresse d’envoi est celle configurée avec Resend. Au maximum un e-mail par 24 h et par seuil dépassé.</p></div><BellRing aria-hidden="true" /></header>
    {loading ? <p className={styles.muted}>Chargement des réglages…</p> : <>
      <label className={styles.switch}><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /><span>Activer les alertes par e-mail</span></label>
      <div className={styles.grid}>
        <Field label="Seuil chaudière bois (°C)" htmlFor={`${id}-boiler`} hint="Pas de 1 °C, entre 0 et 110 °C."><div className={styles.stepper}><button type="button" className={styles.stepButton} aria-label="Diminuer le seuil chaudière bois" onClick={() => adjust(setWoodBoiler, woodBoiler, -1)}><Minus size={20} aria-hidden="true" /></button><input id={`${id}-boiler`} type="number" inputMode="numeric" min="0" max="110" step="1" value={woodBoiler} onChange={e => setWoodBoiler(e.target.value)} /><button type="button" className={styles.stepButton} aria-label="Augmenter le seuil chaudière bois" onClick={() => adjust(setWoodBoiler, woodBoiler, 1)}><Plus size={20} aria-hidden="true" /></button></div></Field>
        <Field label="Seuil ballon A (°C)" htmlFor={`${id}-tank`} hint="Pas de 1 °C, entre 0 et 110 °C."><div className={styles.stepper}><button type="button" className={styles.stepButton} aria-label="Diminuer le seuil ballon A" onClick={() => adjust(setTankA, tankA, -1)}><Minus size={20} aria-hidden="true" /></button><input id={`${id}-tank`} type="number" inputMode="numeric" min="0" max="110" step="1" value={tankA} onChange={e => setTankA(e.target.value)} /><button type="button" className={styles.stepButton} aria-label="Augmenter le seuil ballon A" onClick={() => adjust(setTankA, tankA, 1)}><Plus size={20} aria-hidden="true" /></button></div></Field>
      </div>
      {(error || saveError) && <Notice tone="error">{error || saveError}</Notice>}{done && <Notice tone="success">Réglages enregistrés.</Notice>}
      <Button variant="secondary" fullWidth disabled={offline || busy} busy={busy} onClick={() => { void save(); }}>Enregistrer les alertes</Button>
    </>}
  </section>;
}
