import { ROOM_D_PATH, type RoomDRequest } from "./room-d-control.ts";

/** Lecture directe de Firebase lorsque la connexion temps réel du téléphone est suspendue. */
export function roomDDatabaseUrl(base: string, path: string, token: string): URL {
  const url = new URL(`${base.replace(/\/$/, "")}/${ROOM_D_PATH}/${path}.json`);
  url.searchParams.set("auth", token);
  return url;
}

export async function readRoomDValue(base: string, path: string, token: string, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const response = await fetchImpl(roomDDatabaseUrl(base, path, token), { cache: "no-store", signal });
  if (!response.ok) throw new Error(`Lecture des réglages impossible (HTTP ${response.status}).`);
  return response.json();
}

/** Attente de l'accusé Home Assistant par REST, sans dépendance au WebSocket Firebase. */
export async function waitRoomDReceipt(base: string, id: string, token: string, signal: AbortSignal, fetchImpl: typeof fetch = fetch, sleep: (ms: number) => Promise<unknown> = ms => new Promise(resolve => setTimeout(resolve, ms))): Promise<RoomDRequest> {
  const uncertain = "La confirmation n’a pas été reçue. Vérifie l’état actuel avant de réessayer.";
  while (!signal.aborted) {
    const receipt = await readRoomDValue(base, `requests/${id}`, token, signal, fetchImpl) as RoomDRequest | null;
    if (signal.aborted) break;
    if (receipt?.status === "accepted") return receipt;
    if (receipt?.status === "rejected" || receipt?.status === "uncertain") throw new Error(receipt.message || uncertain);
    await sleep(1_500);
  }
  throw new Error(uncertain);
}
