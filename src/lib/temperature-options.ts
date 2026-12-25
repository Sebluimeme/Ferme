/** Valeurs proposées par les sélecteurs natifs des réglages chauffage. */
export function temperatureOptionValues(min: number, max: number, step: number, current?: string): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(step) || step <= 0 || max < min || (max - min) / step > 500) return [];
  const values = Array.from({ length: Math.floor((max - min) / step + 1e-8) + 1 }, (_, index) => Math.round((min + index * step) * 100) / 100);
  const selected = current === undefined || current.trim() === "" ? Number.NaN : Number(current);
  if (Number.isFinite(selected) && selected >= min && selected <= max && !values.includes(selected)) values.push(selected);
  return values.sort((a, b) => a - b);
}
