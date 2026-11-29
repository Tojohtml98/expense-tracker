// Cuentas de "Trabajos". Todo en hora LOCAL: "este mes" es el mes del calendario de quien la usa.

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const pad = (n) => String(n).padStart(2, '0');

export const QUOTE_STATUS_LABELS = { sent: 'Enviado', accepted: 'Aceptado', paid: 'Cobrado' };

// Los 4 frentes con los que arranca (un toque y quedan creados, ya con cómo te pagan)
export const STARTER_JOBS = [
  { name: 'Kiosco Fran', billing: 'monthly', fee: 50000 },
  { name: 'Serapio', billing: 'project' },
  { name: 'Streaming', billing: 'none' },
  { name: 'Redes propias', billing: 'none' },
];

export const BILLING_LABELS = { none: 'Solo horas', monthly: 'Fijo por mes', project: 'Por trabajo' };

// Si el cronómetro corre más que esto, seguro te olvidaste de pararlo
export const LONG_RUN_MS = 6 * 60 * 60 * 1000;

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

// Lunes 00:00 local de la semana de `now`
export function weekStart(now = Date.now()) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

// Sin elegir todavía: si ya tiene presupuestos es "por trabajo", si no, la app pregunta
export const billingOf = (job, quotes) =>
  job.billing ?? (quotes.some((q) => q.job === job._id) ? 'project' : null);

// Un resumen por frente, mostrando solo lo que le corresponde según cómo te paga:
//  - none:    solo horas (streaming, redes propias)
//  - monthly: fijo por mes → tu hora = fijo ÷ horas del mes; «Cobré» una vez por mes
//  - project: presupuestos → tu hora = aceptado/cobrado del mes ÷ horas del mes
export function workStats({ jobs, entries, quotes, month, now = Date.now() }) {
  const monday = weekStart(now);
  const rows = jobs.map((job) => {
    const billing = billingOf(job, quotes);
    const mine = entries.filter((e) => e.job === job._id);
    const msMonth = mine
      .filter((e) => monthOfDate(new Date(e.start)) === month)
      .reduce((sum, e) => sum + entryMs(e, now), 0);
    const msWeek = mine
      .filter((e) => new Date(e.start).getTime() >= monday)
      .reduce((sum, e) => sum + entryMs(e, now), 0);
    const myQuotes = quotes.filter((q) => q.job === job._id);
    const thisMonth = myQuotes.filter((q) => monthOfDay(q.date) === month);

    let agreedMonth = 0;
    if (billing === 'monthly') agreedMonth = job.fee ?? 0;
    if (billing === 'project') agreedMonth = thisMonth.filter(agreed).reduce((s, q) => s + q.amount, 0);

    return {
      job,
      billing,
      msMonth,
      msWeek,
      agreedMonth,
      perHourMonth: billing === 'none' ? null : perHour(agreedMonth, msMonth),
      // Mensual: el cobro de este mes (si ya tocaste «Cobré»)
      paidThisMonth: thisMonth.find((q) => q.status === 'paid') ?? null,
      // Por trabajo: los de este mes y los viejos que todavía no se cobraron
      quotes: myQuotes.filter((q) => monthOfDay(q.date) === month || q.status !== 'paid'),
    };
  });

  const sum = (list) => list.reduce((s, q) => s + q.amount, 0);
  return {
    rows,
    msMonth: rows.reduce((s, r) => s + r.msMonth, 0),
    paidMonth: sum(quotes.filter((q) => q.status === 'paid' && q.paidAt && monthOfDate(new Date(q.paidAt)) === month)),
    owed: sum(quotes.filter((q) => q.status === 'accepted')),
  };
}

// Horas cargadas a mano: "el martes le dediqué 1,5 h" → tramo de 9:00 a 10:30 de ese día
export function manualRange(isoDay, hours) {
  const start = new Date(`${isoDay}T09:00:00`);
  const end = new Date(start.getTime() + hours * HOUR);
  return { start: start.toISOString(), end: end.toISOString() };
}
