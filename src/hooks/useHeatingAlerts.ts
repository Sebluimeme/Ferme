"use client";

import { useCallback, useEffect, useState } from "react";
import { onValue, ref } from "firebase/database";
import { auth, database } from "@/lib/firebase";
import { useAppStore } from "@/store/store";
import { buildHeatingAlertSettings, CHAUFFAGE_ALERTS_PATH, normalizeHeatingAlertSettings, type HeatingAlertState } from "@/lib/chauffage-alerts";

export function useHeatingAlerts() {
  const uid = useAppStore().state.user?.uid;
  const [settings, setSettings] = useState<HeatingAlertState>(normalizeHeatingAlertSettings(null));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  useEffect(() => { const update = () => setOnline(navigator.onLine); update(); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []);
  useEffect(() => {
    setLoading(true); setError(null); if (!uid) { setLoading(false); return; }
    const stop = onValue(ref(database, CHAUFFAGE_ALERTS_PATH), snapshot => { setSettings(normalizeHeatingAlertSettings(snapshot.val())); setLoading(false); }, () => { setLoading(false); setError("Les réglages d’alerte n’ont pas pu être chargés."); });
    return () => stop();
  }, [uid]);
  const save = useCallback(async (input: { enabled: boolean; woodBoiler: number | null; tankA: number | null }) => {
    if (!online) throw new Error("Hors connexion : les réglages n’ont pas été enregistrés.");
    const user = auth.currentUser;
    if (!uid || !user || user.uid !== uid) throw new Error("Reconnecte-toi avant de modifier les alertes.");
    const base = database.app.options.databaseURL;
    if (!base) throw new Error("Configuration de connexion indisponible.");
    const next = buildHeatingAlertSettings(input); setBusy(true); setError(null);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const token = await user.getIdToken();
      const project = database.app.options.projectId ?? "";
      const emulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" && project.startsWith("demo-") && ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
      const url = new URL(`${(emulator ? "http://127.0.0.1:9000" : base).replace(/\/$/, "")}/${CHAUFFAGE_ALERTS_PATH}.json`);
      url.searchParams.set("auth", token);
      if (emulator) url.searchParams.set("ns", `${project}-default-rtdb`);
      const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: next.enabled, thresholds: next.thresholds }), signal: controller.signal });
      if (!response.ok) throw new Error(`L’enregistrement a été refusé (HTTP ${response.status}).`);
      setSettings(previous => ({ ...next, lastSentAt: previous.lastSentAt }));
    } catch (failure) { throw new Error(failure instanceof Error && failure.name !== "AbortError" ? failure.message : "Confirmation non reçue : vérifie les réglages actuels avant de réessayer."); }
    finally { window.clearTimeout(timeout); setBusy(false); }
  }, [online, uid]);
  return { settings, loading, busy, error, offline: !online, save };
}
