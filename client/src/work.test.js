import { describe, expect, it } from 'vitest';
import { billingOf, formatClock, formatHours, manualRange, runningEntry, weekStart, workStats } from './work.js';

const H = 60 * 60 * 1000;
const at = (s) => new Date(s).toISOString();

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
  const fran = { _id: 'f', name: 'Kiosco Fran', billing: 'monthly', fee: 50000 };
  const serapio = { _id: 's', name: 'Serapio', billing: 'project' };
  const stream = { _id: 't', name: 'Streaming', billing: 'none' };
  const entries = [
    { _id: '1', job: 'f', start: at('2026-12-02T10:00:00'), end: at('2026-12-02T14:00:00') }, // 4 h, semana anterior
    { _id: '2', job: 'f', start: at('2026-12-08T10:00:00'), end: at('2026-12-08T16:00:00') }, // 6 h, esta semana
    { _id: '3', job: 'f', start: at('2026-11-20T10:00:00'), end: at('2026-11-20T12:00:00') }, // otro mes
    { _id: '4', job: 's', start: at('2026-12-09T10:00:00'), end: at('2026-12-09T14:00:00') }, // 4 h
    { _id: '5', job: 't', start: at('2026-12-09T20:00:00'), end: null }, // corriendo
  ];
  const quotes = [
    { _id: 'a', job: 's', amount: 100000, status: 'accepted', date: '2026-12-01T00:00:00.000Z', paidAt: null },
    { _id: 'b', job: 's', amount: 90000, status: 'sent', date: '2026-12-01T00:00:00.000Z', paidAt: null },
    { _id: 'c', job: 's', amount: 600000, status: 'paid', date: '2026-10-01T00:00:00.000Z', paidAt: at('2026-10-20T12:00:00') },
  ];
  const now = new Date('2026-12-09T21:30:00').getTime(); // miércoles
  const stats = workStats({ jobs: [fran, serapio, stream], entries, quotes, month: '2026-12', now });
  const [f, s, t] = stats.rows;

  it('fixed per month: your hour = fee ÷ hours of the month, even before charging', () => {
    expect(f).toMatchObject({ msMonth: 10 * H, msWeek: 6 * H, agreedMonth: 50000, perHourMonth: 5000, paidThisMonth: null });
  });

  it('per project: only accepted or paid quotes of the month count; old paid ones are hidden', () => {
    expect(s).toMatchObject({ agreedMonth: 100000, perHourMonth: 25000 });
    expect(s.quotes.map((q) => q._id)).toEqual(['a', 'b']);
  });

  it('only hours: no money, counts the running timer up to now', () => {
    expect(t).toMatchObject({ msMonth: 1.5 * H, perHourMonth: null, agreedMonth: 0 });
  });

  it('month totals', () => {
    expect(stats).toMatchObject({ msMonth: 15.5 * H, paidMonth: 0, owed: 100000 });
  });

  it('a charged month is found', () => {
    const paid = { _id: 'p', job: 'f', amount: 50000, status: 'paid', date: '2026-12-01T00:00:00.000Z', paidAt: at('2026-12-09T12:00:00') };
    const again = workStats({ jobs: [fran], entries, quotes: [paid], month: '2026-12', now });
    expect(again.rows[0].paidThisMonth._id).toBe('p');
    expect(again.paidMonth).toBe(50000);
  });

  it('billing not chosen: per project if it has quotes, otherwise ask', () => {
    expect(billingOf({ _id: 's', billing: null }, quotes)).toBe('project');
    expect(billingOf({ _id: 'x', billing: null }, quotes)).toBeNull();
  });

  it('week starts on Monday', () => {
    expect(new Date(weekStart(now)).getDate()).toBe(7);
  });

  it('finds the running entry', () => {
    expect(runningEntry(entries)._id).toBe('5');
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
