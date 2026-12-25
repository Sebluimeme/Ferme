"use client";

import { useChauffage } from "@/hooks/useChauffage";
import { useState } from "react";
import { useHeatingHistory, type HeatingHistoryRange } from "@/hooks/useHeatingHistory";
import type { HeatingHistoryKey } from "@/lib/chauffage-history";
import HeatingDashboard from "./HeatingDashboard";
import HeatingHistoryPanel from "./HeatingHistoryPanel";
import HeatingControlPanel from "./HeatingControlPanel";
import { useHeatingControl } from "@/hooks/useHeatingControl";
import CendresPanel from "./CendresPanel";
import { useCendres } from "@/hooks/useCendres";
import RoomThermostatPanel from "./RoomThermostatPanel";
import { useRoomDControl } from "@/hooks/useRoomDControl";
import HeatingAlertPanel from "./HeatingAlertPanel";
import { useHeatingAlerts } from "@/hooks/useHeatingAlerts";

export default function ChauffagePageContent() {
  const { status, loading, error, refreshing, refresh, offline } = useChauffage();
  const [selected, setSelected] = useState<HeatingHistoryKey | null>(null);
  const [range, setRange] = useState<HeatingHistoryRange>(() => ({ start: Date.now() - 86_400_000, end: Date.now() }));
  const history = useHeatingHistory(selected, range);
  const control = useHeatingControl();
  const cendres = useCendres();
  const roomControl = useRoomDControl();
  const alerts = useHeatingAlerts();
  const metrics = { ...status.measurements, fuelSetpoint: status.fuel.setpoint, servo: status.diagnostics.servo, roomD: status.roomD.temperature };
  function select(key: HeatingHistoryKey) {
    const end = Date.now();
    setRange({ start: end - 86_400_000, end });
    setSelected(key);
  }
  return <>
    <HeatingDashboard status={status} loading={loading} error={error} refreshing={refreshing} offline={offline} onRefresh={refresh} onSelectMetric={select} protectionStatus={roomControl.status} controlPanel={<HeatingControlPanel status={control.status} loading={control.loading} offline={control.offline} busy={control.busy} error={control.error} result={control.result} onSave={control.save} />} roomPanel={<RoomThermostatPanel room={status.roomD} connected={status.connected && status.relayFreshness === "fresh" && !offline} loading={loading} onShowHistory={() => select("roomD")} control={roomControl.status} offline={roomControl.offline} busy={roomControl.busy} refreshing={roomControl.refreshing} onRefresh={roomControl.refresh} error={roomControl.error} result={roomControl.result} onSend={roomControl.send} />} extraPanel={<><CendresPanel state={cendres.state} loading={cendres.loading} loadError={cendres.loadError} offline={cendres.offline} busy={cendres.busy} emailEnabled={process.env.NEXT_PUBLIC_CENDRES_EMAIL_ENABLED === "true"} onClean={cendres.recordCleaning} onRemove={cendres.removeCleaning} onSaveReminder={cendres.saveReminder} onCancelReminder={cendres.cancelReminder} /><details><summary>Alertes température</summary><HeatingAlertPanel settings={alerts.settings} loading={alerts.loading} busy={alerts.busy} error={alerts.error} offline={alerts.offline} onSave={alerts.save} /></details></>} />
    {selected && <HeatingHistoryPanel metricKey={selected} metric={metrics[selected]} points={history.points} loading={history.loading} error={history.error} offline={offline} range={range} onRangeChange={setRange} onClose={() => setSelected(null)} />}
  </>;
}
