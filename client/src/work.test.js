import { describe, expect, it } from 'vitest';
import { formatClock, formatHours, manualRange, runningEntry, workStats } from './work.js';

const H = 60 * 60 * 1000;
const at = (s) => new Date(s).toISOString();
const fran = { _id: 'f', name: 'Kiosco Fran' };
const serapio = { _id: 's', name: 'Serapio' };

describe('formatos', () => {
  it('formats hours', () => {
    expect(formatHours(45 * 60 * 1000)).toBe('45 min');
    expect(formatHours(2 * H)).toBe('2 h');
    expect(formatHours(1.25 * H)).toBe('1 h 15 min');
  });
  it('formats the clock', () => {
    expect(formatClock(H + 15 * 60 * 1000 + 13 * 1000)).toBe('01:15:13');
  });
});

describe('workStats', () => {
  const entries = [
    { _id: '1', job: 'f', start: at('2026-12-02T10:00:00'), end: at('2026-12-02T14:00:00') }, // 4 h
    { _id: '2', job: 'f', start: at('2026-12-05T10:00:00'), end: at('2026-12-05T16:00:00') }, // 6 h
    { _id: '3', job: 'f', start: at('2026-11-20T10:00:00'), end: at('2026-11-20T12:00:00') }, // otro mes
    { _id: '4', job: 's', start: at('2026-12-06T10:00:00'), end: null }, // corriendo
  ];
  const quotes = [
    { _id: 'a', job: 'f', amount: 50000, status: 'paid', date: '2026-12-01T00:00:00.000Z', paidAt: at('2026-12-03T12:00:00') },
    { _id: 'b', job: 's', amount: 600000, status: 'accepted', date: '2026-11-01T00:00:00.000Z', paidAt: null },
    { _id: 'c', job: 's', amount: 90000, status: 'sent', date: '2026-12-01T00:00:00.000Z', paidAt: null },
  ];
  const now = new Date('2026-12-06T11:30:00').getTime();
  const stats = workStats({ jobs: [fran, serapio], entries, quotes, month: '2026-12', now });

  it('value of the hour = agreed money of the month ÷ hours of the month', () => {
    const f = stats.rows[0];
    expect(f.msMonth).toBe(10 * H);
    expect(f.earnedMonth).toBe(50000);
    expect(f.perHourMonth).toBe(5000);
    expect(f.perHourTotal).toBe(50000 / 12);
  });

  it('counts the running timer up to now and ignores quotes only sent', () => {
    const s = stats.rows[1];
    expect(s.msMonth).toBe(1.5 * H);
    expect(s.earnedMonth).toBe(0);
    expect(s.perHourMonth).toBeNull();
    expect(s.earnedTotal).toBe(600000);
  });

  it('month totals', () => {
    expect(stats).toMatchObject({ msMonth: 11.5 * H, paidMonth: 50000, toCollect: 600000, pending: 90000 });
  });

  it('finds the running entry', () => {
    expect(runningEntry(entries)._id).toBe('4');
    expect(runningEntry([])).toBeNull();
  });
});

describe('manualRange', () => {
  it('turns "1,5 h that day" into a 9:00–10:30 local range', () => {
    const { start, end } = manualRange('2026-12-02', 1.5);
    expect(new Date(end) - new Date(start)).toBe(1.5 * H);
    expect(new Date(start).getHours()).toBe(9);
    expect(new Date(start).getDate()).toBe(2);
  });
});
