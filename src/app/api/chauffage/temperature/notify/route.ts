import { NextResponse } from "next/server";
import { dispatchHeatingAlerts, type HeatingAlertTransport } from "@/lib/chauffage-alert-mail";
import { createRestHeatingAlertStore } from "@/lib/cendres-store-server";

export const dynamic = "force-dynamic";
class ResendTransport implements HeatingAlertTransport { constructor(private key: string, private fetchImpl: typeof fetch = fetch) {} async send(message: Parameters<HeatingAlertTransport["send"]>[0]) { const response = await this.fetchImpl("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${this.key}`, "Content-Type": "application/json", "Idempotency-Key": message.idempotencyKey }, body: JSON.stringify({ from: message.from, to: [message.to], subject: message.subject, text: message.text }) }); if (!response.ok) throw new Error(`Resend a refusé l’envoi (HTTP ${response.status}).`); } }
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  if (process.env.CENDRES_EMAIL_ENABLED !== "true" || !process.env.RESEND_API_KEY || !process.env.CENDRES_EMAIL_FROM || !process.env.CENDRES_EMAIL_TO) return NextResponse.json({ outcome: "disabled" });
  try { const sent = await dispatchHeatingAlerts({ store: createRestHeatingAlertStore(), transport: new ResendTransport(process.env.RESEND_API_KEY), to: process.env.CENDRES_EMAIL_TO, from: process.env.CENDRES_EMAIL_FROM, now: Date.now() }); return NextResponse.json({ outcome: sent ? "sent" : "none", sent }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Erreur" }, { status: 500 }); }
}
