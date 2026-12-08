import { describe, expect, it } from 'vitest';
import { daysElapsedAt, isDueAfterDays, isDueAt } from './reminderSchedule';

describe('reminder schedule calculations', () => {
  const now = Date.parse('2026-12-02T12:00:00.000Z');

  it('marks a reminder due at its exact scheduled time, but not before', () => {
    expect(isDueAt('2026-12-02T12:00:00.000Z', now)).toBe(true);
    expect(isDueAt('2026-12-02T12:01:00.000Z', now)).toBe(false);
    expect(isDueAt('not-a-date', now)).toBe(false);
  });

  it('reports whole elapsed days since a treatment and handles missing dates', () => {
    expect(daysElapsedAt('2026-11-30T11:59:00.000Z', now)).toBe(2);
    expect(daysElapsedAt('2026-12-03T12:00:00.000Z', now)).toBe(0);
    expect(daysElapsedAt(null, now)).toBeNull();
    expect(daysElapsedAt('not-a-date', now)).toBeNull();
  });

  it('calculates watering checks from the last recorded watering date', () => {
    expect(isDueAfterDays('2026-11-29T12:00:00.000Z', 3, now)).toBe(true);
    expect(isDueAfterDays('2026-11-30T12:00:00.000Z', 3, now)).toBe(false);
    expect(isDueAfterDays(null, 3, now)).toBe(true);
    expect(isDueAfterDays('not-a-date', 3, now)).toBe(false);
  });
});
