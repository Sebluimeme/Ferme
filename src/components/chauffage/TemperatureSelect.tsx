"use client";

import { temperatureOptionValues } from "@/lib/temperature-options";

const formatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
export default function TemperatureSelect({ id, value, onChange, min, max, step = 1, allowEmpty = false, disabled = false, className, describedBy, invalid }: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  step?: number;
  allowEmpty?: boolean;
  disabled?: boolean;
  className?: string;
  describedBy?: string;
  invalid?: boolean;
}) {
  return <select id={id} className={className} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} aria-invalid={invalid || undefined} aria-describedby={describedBy}>
    {allowEmpty && <option value="">Aucun seuil</option>}
    {temperatureOptionValues(min, max, step, value).map(number => <option key={number} value={String(number)}>{formatter.format(number)} °C</option>)}
  </select>;
}
