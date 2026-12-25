"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { onValue, ref } from "firebase/database";
import { auth, database } from "@/lib/firebase";
import { useAppStore } from "@/store/store";
import { ROOM_D_PATH, normalizeRoomDStatus, type RoomDCommand, type RoomDRequest } from "@/lib/room-d-control";

const uncertain = "La confirmation n’a pas été reçue. Vérifie l’état actuel avant de réessayer.";
export function useRoomDControl() {
  const uid = useAppStore().state.user?.uid;
  const [raw, setRaw] = useState<unknown>(null);
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update(); window.addEventListener("online", update); window.addEventListener("offline", update);
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => { clearInterval(timer); window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, []);
  useEffect(() => {
    setRaw(null); setError(null); setResult(null);
    if (!uid) return;
    const stop = onValue(ref(database, `${ROOM_D_PATH}/status`), snapshot => setRaw(snapshot.val()), () => setError("État du thermostat indisponible."));
    const connection = onValue(ref(database, ".info/connected"), snapshot => setConnected(snapshot.val() === true));
    return () => { stop(); connection(); };
  }, [uid]);
  const status = useMemo(() => normalizeRoomDStatus(raw, now), [raw, now]);
  const offline = !online || !connected;
  async function send(command: RoomDCommand, options: { temperature?: number; enabled?: boolean; stop?: number; resume?: number } = {}) {
    if (pending.current) throw new Error("Une demande est déjà en cours.");
    if (offline || !status?.available) throw new Error("Attends un état récent et la connexion.");
    const user = auth.currentUser;
    if (!uid || !user || user.uid !== uid) throw new Error("Reconnecte-toi avant de modifier le thermostat.");
    pending.current = true; setBusy(true); setError(null); setResult(null);
    try {
      const token = await user.getIdToken();
      const createdAt = Date.now();
      const id = `${createdAt}-${crypto.randomUUID().replaceAll("-", "")}`;
      const request: RoomDRequest = { id, version: 1, requestedBy: uid, createdAt, expiresAt: createdAt + 90_000, expectedRevision: status.revision, command, status: "pending", ...options };
      const base = database.app.options.databaseURL;
      if (!base) throw new Error("Configuration de connexion indisponible.");
      const url = new URL(`${base.replace(/\/$/, "")}/${ROOM_D_PATH}/requests/${id}.json`);
      url.searchParams.set("auth", token);
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 45_000);
      try {
        const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/json", "If-Match": "null_etag" }, body: JSON.stringify(request), signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 412 ? "Demande déjà reçue. Vérifie l’état." : uncertain);
        await new Promise<void>((resolve, reject) => {
          const stop = onValue(ref(database, `${ROOM_D_PATH}/requests/${id}`), snapshot => {
            const receipt = snapshot.val() as RoomDRequest | null;
            if (receipt?.status === "accepted") { stop(); resolve(); }
            else if (receipt?.status === "rejected" || receipt?.status === "uncertain") { stop(); reject(new Error(receipt.message || uncertain)); }
          }, () => { stop(); reject(new Error(uncertain)); });
          controller.signal.addEventListener("abort", () => { stop(); reject(new Error(uncertain)); }, { once: true });
        });
      } finally { clearTimeout(timeout); }
      setResult("Réglage confirmé par Home Assistant.");
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : uncertain;
      setError(message); throw new Error(message);
    } finally { pending.current = false; setBusy(false); }
  }
  return { status, offline, busy, error, result, send };
}
