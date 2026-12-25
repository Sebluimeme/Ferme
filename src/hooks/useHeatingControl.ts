"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { auth, database } from "@/lib/firebase";
import { useAppStore } from "@/store/store";
import { HEATING_CONTROL_PATH, HEATING_CONTROL_VERSION, heatingConfigurationReceiptState, normalizeHeatingControl, validHeatingSettings, type HeatingControlRequest, type HeatingControlSettings } from "@/lib/heating-control";

const pendingKey = (uid: string) => `ferme:heating-control:v2:receipt:${uid}`;
const unconfirmed = "La confirmation n’a pas été reçue. Le réglage peut avoir été mémorisé : vérifie l’état actuel avant de réessayer.";
const accepted = "Mode et réglages enregistrés dans Home Assistant. La transmission de la consigne est suivie séparément.";
function newerHeatingRaw(previous: { uid: string; value: unknown } | null, next: { uid: string; value: unknown }) {
  if (!previous || previous.uid !== next.uid) return next;
  const oldRevision = normalizeHeatingControl(previous.value)?.revision ?? -1;
  const newRevision = normalizeHeatingControl(next.value)?.revision ?? -1;
  return newRevision >= oldRevision ? next : previous;
}

export function useHeatingControl() {
  const uid = useAppStore().state.user?.uid;
  const activeUid = useRef(uid); activeUid.current = uid;
  const [raw, setRaw] = useState<{ uid: string; value: unknown } | null>(null);
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const operation = useRef<AbortController | null>(null);
  const previousReceiptStop = useRef<(() => void) | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update); window.addEventListener("offline", update);
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => { clearInterval(timer); window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);

  useEffect(() => {
    setLoading(true); setRaw(null); setError(null); setResult(null); setBusy(false);
    if (!uid) { setLoading(false); return; }
    let active = true;
    const statusStop = onValue(ref(database, `${HEATING_CONTROL_PATH}/status`), snapshot => {
      if (!active) return;
      setRaw(previous => newerHeatingRaw(previous, { uid, value: snapshot.val() })); setNow(Date.now()); setLoading(false);
    }, () => { if (active) { setLoading(false); setError("Les réglages n’ont pas pu être chargés."); } });
    const poll = async () => {
      if (!active || document.visibilityState !== "visible" || !navigator.onLine) return;
      const user = auth.currentUser;
      const base = database.app.options.databaseURL;
      if (!user || user.uid !== uid || !base) return;
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 12_000);
      try {
        const token = await user.getIdToken();
        const project = database.app.options.projectId ?? "";
        const emulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" && project.startsWith("demo-") && ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
        const url = new URL(`${(emulator ? "http://127.0.0.1:9000" : base).replace(/\/$/, "")}/${HEATING_CONTROL_PATH}/status.json`);
        url.searchParams.set("auth", token);
        if (emulator) url.searchParams.set("ns", `${project}-default-rtdb`);
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (response.ok && active) { const value = await response.json(); setRaw(previous => newerHeatingRaw(previous, { uid, value })); setNow(Date.now()); setLoading(false); }
      } catch { /* La lecture temps réel ou le prochain poll peuvent reprendre. */ }
      finally { window.clearTimeout(timeout); }
    };
    void poll();
    const pollTimer = window.setInterval(() => { void poll(); }, 20_000);
    const visible = () => { void poll(); };
    document.addEventListener("visibilitychange", visible);
    const timer = window.setTimeout(() => { if (active) setLoading(false); }, 8_000);
    let previousStop: (() => void) | undefined;
    try {
      const id = localStorage.getItem(pendingKey(uid));
      if (id && /^\d{13}-[a-f0-9]{32}$/.test(id)) {
        previousStop = onValue(ref(database, `${HEATING_CONTROL_PATH}/requests/${id}`), snapshot => {
          if (!active) return;
          const receipt = heatingConfigurationReceiptState(snapshot.val(), id, uid);
          if (receipt === "accepted") {
            setError(null); setResult(accepted); localStorage.removeItem(pendingKey(uid));
          } else if (receipt === "rejected" || receipt === "uncertain") {
            setResult(null); setError(receipt === "rejected" ? "La précédente demande a été refusée ou a expiré." : unconfirmed);
            localStorage.removeItem(pendingKey(uid));
          } else setError("Une précédente demande n’a pas encore été confirmée. Consulte les réglages actuels avant de réessayer.");
        });
        previousReceiptStop.current = previousStop;
      }
    } catch { /* A receipt cache is optional and never a command queue. */ }
    return () => {
      active = false; clearTimeout(timer); clearInterval(pollTimer); document.removeEventListener("visibilitychange", visible); statusStop(); previousStop?.();
      if (previousReceiptStop.current === previousStop) previousReceiptStop.current = null;
      operation.current?.abort(); operation.current = null;
    };
  }, [uid]);

  const status = useMemo(() => raw && raw.uid === uid ? normalizeHeatingControl(raw.value, now) : null, [raw, uid, now]);
  const offline = !online;

  async function save(settings: HeatingControlSettings, expectedRevision: number) {
    if (operation.current) throw new Error("Une demande est déjà en cours.");
    if (!uid || offline || !navigator.onLine) throw new Error("Attends le retour de la connexion.");
    if (!validHeatingSettings(settings)) throw new Error("Réglage invalide.");
    previousReceiptStop.current?.(); previousReceiptStop.current = null;
    const controller = new AbortController(); operation.current = controller;
    setBusy(true); setError(null); setResult(null);
    const timeout = window.setTimeout(() => controller.abort(), 45_000);
    let abortListener: (() => void) | undefined;
    const aborted = new Promise<never>((_, reject) => {
      abortListener = () => reject(new Error(unconfirmed));
      controller.signal.addEventListener("abort", abortListener, { once: true });
    });
    try {
      const user = auth.currentUser;
      if (!user || user.uid !== uid) throw new Error("Reconnecte-toi avant de modifier les réglages.");
      const token = await Promise.race([user.getIdToken(), aborted]);
      if (activeUid.current !== uid || controller.signal.aborted) throw new Error(unconfirmed);
      const base = database.app.options.databaseURL;
      if (!base) throw new Error("Configuration de connexion indisponible.");
      const project = database.app.options.projectId ?? "";
      const emulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" && project.startsWith("demo-") && ["localhost", "127.0.0.1", "[::1]", "::1"].includes(location.hostname);
      const requestBase = emulator ? "http://127.0.0.1:9000" : base;
      const statusUrl = new URL(`${requestBase.replace(/\/$/, "")}/${HEATING_CONTROL_PATH}/status.json`);
      statusUrl.searchParams.set("auth", token);
      if (emulator) statusUrl.searchParams.set("ns", `${project}-default-rtdb`);
      const liveResponse = await fetch(statusUrl, { cache: "no-store", signal: controller.signal });
      if (!liveResponse.ok) throw new Error("Impossible de vérifier les réglages actuels.");
      const current = normalizeHeatingControl(await liveResponse.json());
      if (!current?.available || !current.fresh || current.revision !== expectedRevision) throw new Error("Les réglages ont changé. Recharge les réglages actuels.");
      const createdAt = Date.now();
      const id = `${createdAt}-${crypto.randomUUID().replaceAll("-", "")}`;
      const request: HeatingControlRequest = { version: HEATING_CONTROL_VERSION, id, requestedBy: uid, createdAt, expiresAt: createdAt + 90_000, expectedRevision, status: "pending", ...settings };
      const url = new URL(`${requestBase.replace(/\/$/, "")}/${HEATING_CONTROL_PATH}/requests/${id}.json`);
      url.searchParams.set("auth", token);
      if (emulator) url.searchParams.set("ns", `${project}-default-rtdb`);
      try { localStorage.setItem(pendingKey(uid), id); } catch { /* No queued write. */ }
      const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json", "If-Match": "null_etag" }, body: JSON.stringify(request), signal: controller.signal });
      if (!response.ok) {
        // A definite client-side refusal created no request. Keep the receipt only
        // when the server outcome is uncertain (5xx) or an existing key was found.
        if (response.status >= 400 && response.status < 500 && response.status !== 412) {
          try { localStorage.removeItem(pendingKey(uid)); } catch { /* Optional receipt cache. */ }
        }
        throw new Error(response.status === 412 ? "Cette demande existe déjà. Vérifie son état." : "L’enregistrement n’a pas été confirmé. Aucun nouvel essai automatique ne sera effectué.");
      }
      while (!controller.signal.aborted) {
        const receiptResponse = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!receiptResponse.ok) throw new Error(unconfirmed);
        const state = heatingConfigurationReceiptState(await receiptResponse.json(), id, uid);
        if (state === "accepted") break;
        if (state === "rejected") throw new Error("La demande a été refusée ou a expiré. Recharge les réglages actuels.");
        if (state === "uncertain") throw new Error(unconfirmed);
        await Promise.race([new Promise(resolve => window.setTimeout(resolve, 1_500)), aborted]);
      }
      if (controller.signal.aborted) throw new Error(unconfirmed);
      if (activeUid.current !== uid) throw new Error(unconfirmed);
      const confirmedResponse = await fetch(statusUrl, { cache: "no-store", signal: controller.signal });
      if (confirmedResponse.ok) { const value = await confirmedResponse.json(); setRaw(previous => newerHeatingRaw(previous, { uid, value })); setNow(Date.now()); }
      try { localStorage.removeItem(pendingKey(uid)); } catch { /* Optional receipt cache. */ }
      setResult(accepted);
    } catch (failure) {
      const text = failure instanceof Error && failure.name !== "AbortError" ? failure.message : unconfirmed;
      if (activeUid.current === uid) setError(text);
      throw new Error(text);
    } finally {
      clearTimeout(timeout);
      if (abortListener) controller.signal.removeEventListener("abort", abortListener);
      if (operation.current === controller) { operation.current = null; if (activeUid.current === uid) setBusy(false); }
    }
  }
  return { status, loading, offline, busy, error, result, save };
}
