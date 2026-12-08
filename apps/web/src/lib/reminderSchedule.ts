const DAY_MS = 86_400_000;

export function isDueAt(dueAt: string, now: number) {
  const timestamp = Date.parse(dueAt);
  return Number.isFinite(timestamp) && timestamp <= now;
}

export function isDueAfterDays(timestamp: string | null, days: number, now: number) {
  if (!timestamp) return true;
  const parsed = Date.parse(timestamp);
  return Number.isFinite(parsed) && parsed + days * DAY_MS <= now;
}

export function daysElapsedAt(timestamp: string | null, now: number): number | null {
  if (!timestamp) return null;
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return null;
  return Math.max(0, Math.floor((now - parsed) / DAY_MS));
}
