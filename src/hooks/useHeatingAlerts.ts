"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { onValue, ref, set } from "firebase/database";
import { database } from "@/lib/firebase";
import { useAppStore } from "@/store/store";
import { buildHeatingAlertSettings, CHAUFFAGE_ALERTS_PATH, normalizeHeatingAlertSettings, type HeatingAlertState } from "@/lib/chauffage-alerts";

export function useHeatingAlerts() {
  const uid = useAppStore().state.user?.uid;
  const [settings, setSettings] = useState<HeatingAlertState>(normalizeHeatingAlertSettings(null));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const settingsRef = useRef(settings); settingsRef.current = settings;
  useEffect(() => { const update = () => setOnline(navigator.onLine); update(); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []);
  useEffect(() => {
    setLoading(true); setError(null); if (!uid) { setLoading(false); return; }
    const stop = onValue(ref(database, CHAUFFAGE_ALERTS_PATH), snapshot => { setSettings(normalizeHeatingAlertSettings(snapshot.val())); setLoading(false); }, () => { setLoading(false); setError("Les réglages d’alerte n’ont pas pu être chargés."); });
    return () => stop();
  }, [uid]);
  const save = useCallback(async (input: { enabled: boolean; woodBoiler: number | null; tankA: number | null }) => {
    if (!online) throw new Error("Hors connexion : les réglages n’ont pas été enregistrés.");
    const next = buildHeatingAlertSettings(input); setBusy(true); setError(null);
    try { const lastSentAt = Object.fromEntries(Object.entries(settingsRef.current.lastSentAt ?? {}).filter(([, value]) => typeof value === "string")); await set(ref(database, CHAUFFAGE_ALERTS_PATH), { ...next, ...(Object.keys(lastSentAt).length ? { lastSentAt } : {}) }); setSettings({ ...next, lastSentAt }); }
    catch { throw new Error("L’enregistrement n’a pas été confirmé."); }
    finally { setBusy(false); }
  }, [online]);
  return { settings, loading, busy, error, offline: !online, save };
}
