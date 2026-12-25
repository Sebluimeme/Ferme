"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { auth, database } from "@/lib/firebase";
import { useAppStore } from "@/store/store";
import { ROOM_D_PATH, normalizeRoomDStatus, type RoomDCommand, type RoomDRequest, type RoomDStatus } from "@/lib/room-d-control";
import { readRoomDValue, roomDDatabaseUrl, waitRoomDReceipt } from "@/lib/room-d-control-transport";

const uncertain = "La confirmation n’a pas été reçue. Vérifie l’état actuel avant de réessayer.";
function newerStatus(previous: unknown, next: unknown): unknown {
  const oldTime = previous && typeof previous === "object" && "updatedAt" in previous ? Number(previous.updatedAt) : 0;
  const newTime = next && typeof next === "object" && "updatedAt" in next ? Number(next.updatedAt) : 0;
  return newTime >= oldTime ? next : previous;
}
export function useRoomDControl() {
  const uid = useAppStore().state.user?.uid;
  const [raw, setRaw] = useState<unknown>(null);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const pending = useRef(false);
  const refreshPending = useRef(false);
  const activeUid = useRef(uid);
  activeUid.current = uid;

  const refresh = useCallback(async (): Promise<RoomDStatus> => {
    if (refreshPending.current) throw new Error("Actualisation déjà en cours.");
    const user = auth.currentUser;
    if (!uid || !user || user.uid !== uid) throw new Error("Reconnecte-toi avant de modifier le thermostat.");
    const base = database.app.options.databaseURL;
    if (!base) throw new Error("Configuration de connexion indisponible.");
    refreshPending.current = true; setRefreshing(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const token = await user.getIdToken();
      const value = await readRoomDValue(base, "status", token, controller.signal);
      if (activeUid.current !== uid) throw new Error("Session modifiée.");
      setRaw((previous: unknown) => newerStatus(previous, value)); setNow(Date.now());
      const current = normalizeRoomDStatus(value, Date.now());
      if (!current?.available) throw new Error("Home Assistant ne fournit pas encore d’état récent du thermostat.");
      setError(null);
      return current;
    } catch (failure) {
      const message = failure instanceof Error && failure.name !== "AbortError" ? failure.message : "La lecture des réglages a expiré. Réessaie.";
      if (activeUid.current === uid) setError(message);
      throw new Error(message);
    } finally { window.clearTimeout(timeout); refreshPending.current = false; setRefreshing(false); }
  }, [uid]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update(); window.addEventListener("online", update); window.addEventListener("offline", update);
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => { clearInterval(timer); window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => {
    setRaw(null); setError(null); setResult(null);
    if (!uid) return;
    let active = true;
    const stop = onValue(ref(database, `${ROOM_D_PATH}/status`), snapshot => {
      if (active) { setRaw((previous: unknown) => newerStatus(previous, snapshot.val())); setNow(Date.now()); setError(null); }
    }, () => { if (active) setError("Connexion temps réel interrompue ; lecture directe en cours."); });
    const poll = () => { if (active && !refreshPending.current && document.visibilityState === "visible") void refresh().catch(() => {}); };
    poll();
    const timer = window.setInterval(poll, 20_000);
    const visible = () => { if (document.visibilityState === "visible") poll(); };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", poll);
    return () => { active = false; stop(); clearInterval(timer); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", poll); };
  }, [uid, refresh]);

  const status = useMemo(() => normalizeRoomDStatus(raw, now), [raw, now]);
  const offline = !online;
  async function send(command: RoomDCommand, options: { temperature?: number; enabled?: boolean; stop?: number; resume?: number } = {}) {
    if (pending.current) throw new Error("Une demande est déjà en cours.");
    const user = auth.currentUser;
    if (!uid || !user || user.uid !== uid) throw new Error("Reconnecte-toi avant de modifier le thermostat.");
    const base = database.app.options.databaseURL;
    if (!base) throw new Error("Configuration de connexion indisponible.");
    pending.current = true; setBusy(true); setError(null); setResult(null);
    try {
      const token = await user.getIdToken();
      // Le contrôle final s'appuie toujours sur une lecture réseau, jamais sur le cache ou la connexion WebSocket.
      const preflight = new AbortController();
      const preflightTimeout = window.setTimeout(() => preflight.abort(), 12_000);
      let live: RoomDStatus | null;
      try { live = normalizeRoomDStatus(await readRoomDValue(base, "status", token, preflight.signal), Date.now()); }
      finally { window.clearTimeout(preflightTimeout); }
      if (!live?.available) throw new Error("État du thermostat trop ancien. Vérifie la connexion puis réessaie.");
      setRaw((previous: unknown) => newerStatus(previous, live));
      const createdAt = Date.now();
      const id = `${createdAt}-${crypto.randomUUID().replaceAll("-", "")}`;
      const request: RoomDRequest = { id, version: 1, requestedBy: uid, createdAt, expiresAt: createdAt + 90_000, expectedRevision: live.revision, command, status: "pending", ...options };
      const url = roomDDatabaseUrl(base, `requests/${id}`, token);
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 45_000);
      try {
        const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json", "If-Match": "null_etag" }, body: JSON.stringify(request), signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 412 ? "Demande déjà reçue. Vérifie l’état." : uncertain);
        await waitRoomDReceipt(base, id, token, controller.signal);
      } finally { clearTimeout(timeout); }
      let confirmed: RoomDStatus | null = null;
      const readBack = new AbortController();
      const readBackTimeout = window.setTimeout(() => readBack.abort(), 12_000);
      try {
        confirmed = normalizeRoomDStatus(await readRoomDValue(base, "status", token, readBack.signal), Date.now());
        if (confirmed) { setRaw((previous: unknown) => newerStatus(previous, confirmed)); setNow(Date.now()); }
      } catch { /* L'accusé Home Assistant a déjà confirmé l'action. */ }
      finally { window.clearTimeout(readBackTimeout); }
      setResult("Réglage confirmé par Home Assistant.");
      return confirmed;
    } catch (failure) {
      const message = failure instanceof Error && failure.name !== "AbortError" ? failure.message : uncertain;
      setError(message); throw new Error(message);
    } finally { pending.current = false; setBusy(false); }
  }
  return { status, offline, busy, refreshing, error, result, refresh, send };
}
