// Cuentas de "Trabajos". Todo en hora LOCAL: "este mes" es el mes del calendario de quien la usa.

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const pad = (n) => String(n).padStart(2, '0');

export const QUOTE_STATUS_LABELS = { sent: 'Enviado', accepted: 'Aceptado', paid: 'Cobrado' };

// Los 4 frentes con los que arranca (un toque y quedan creados)
export const STARTER_JOBS = ['Kiosco Fran', 'Serapio', 'Streaming', 'Redes propias'];

export const monthOfDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
// Los presupuestos guardan una fecha de calendario (medianoche UTC): el mes sale del texto
export const monthOfDay = (isoDay) => isoDay.slice(0, 7);

export const entryMs = (entry, now = Date.now()) =>
  Math.max(0, (entry.end ? new Date(entry.end).getTime() : now) - new Date(entry.start).getTime());

export const runningEntry = (entries) => entries.find((e) => !e.end) ?? null;

// 4.500.000 ms → "1 h 15 min"
export function formatHours(ms) {
  const total = Math.round(ms / MIN);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

// 4.513.000 ms → "01:15:13"
export function formatClock(ms) {
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

// Lo que cuenta como plata acordada: lo que el cliente aceptó o ya pagó
const agreed = (q) => q.status === 'accepted' || q.status === 'paid';

const perHour = (money, ms) => (ms > 0 && money > 0 ? money / (ms / HOUR) : null);

// Valor de la hora por cliente = plata acordada ÷ horas dedicadas, del mes y en total
export function workStats({ jobs, entries, quotes, month, now = Date.now() }) {
  const rows = jobs.map((job) => {
    const mine = entries.filter((e) => e.job === job._id);
    const myQuotes = quotes.filter((q) => q.job === job._id && agreed(q));
    const msMonth = mine
      .filter((e) => monthOfDate(new Date(e.start)) === month)
      .reduce((sum, e) => sum + entryMs(e, now), 0);
    const msTotal = mine.reduce((sum, e) => sum + entryMs(e, now), 0);
    const earnedMonth = myQuotes.filter((q) => monthOfDay(q.date) === month).reduce((s, q) => s + q.amount, 0);
    const earnedTotal = myQuotes.reduce((s, q) => s + q.amount, 0);
    return {
      job,
      msMonth,
      msTotal,
      earnedMonth,
      earnedTotal,
      perHourMonth: perHour(earnedMonth, msMonth),
      perHourTotal: perHour(earnedTotal, msTotal),
    };
  });

  const sum = (list) => list.reduce((s, q) => s + q.amount, 0);
  return {
    rows,
    msMonth: rows.reduce((s, r) => s + r.msMonth, 0),
    paidMonth: sum(quotes.filter((q) => q.status === 'paid' && q.paidAt && monthOfDate(new Date(q.paidAt)) === month)),
    toCollect: sum(quotes.filter((q) => q.status === 'accepted')),
    pending: sum(quotes.filter((q) => q.status === 'sent')),
  };
}

// Horas cargadas a mano: "el martes le dediqué 1,5 h" → tramo de 9:00 a 10:30 de ese día
export function manualRange(isoDay, hours) {
  const start = new Date(`${isoDay}T09:00:00`);
  const end = new Date(start.getTime() + hours * HOUR);
  return { start: start.toISOString(), end: end.toISOString() };
}
