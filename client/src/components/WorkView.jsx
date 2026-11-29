import { useEffect, useState } from 'react';
import { formatDay, formatMoney as money, todayLocal } from '../money.js';
import { currentMonth } from '../constants.js';
import {
  BILLING_LABELS,
  LONG_RUN_MS,
  QUOTE_STATUS_LABELS,
  STARTER_JOBS,
  entryMs,
  formatClock,
  formatHours,
  manualRange,
  monthOfDate,
  runningEntry,
  workStats,
} from '../work.js';

// $ 0 en vez de $ 0,00 cuando todavía no hay plata
const formatMoney = (n) => (n === 0 ? '$ 0' : money(n));

const MONTH_FMT = new Intl.DateTimeFormat('es-AR', { month: 'long' });
const monthName = () => MONTH_FMT.format(new Date());

const CloseIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
);

// Corre un pedido mostrando "ocupado" en ese botón; el error ya lo muestra useWork arriba
function useBusy() {
  const [busy, setBusy] = useState(null);
  const run = async (id, fn) => {
    setBusy(id);
    try {
      await fn();
      return true;
    } catch {
      return false;
    } finally {
      setBusy(null);
    }
  };
  return [busy, run];
}

// Hora actual: cada segundo mientras el cronómetro corre, cada minuto si no
function useNow(active) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), active ? 1000 : 60000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function TimerCard({ jobs, running, now, todayMs, onStart, onStop, onDiscard, onAddJob, onAddStarters }) {
  const [busy, run] = useBusy();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const current = running && jobs.find((j) => j._id === running.job);

  const add = async (e) => {
    e.preventDefault();
    if (await run('new', () => onAddJob(name.trim()))) {
      setName('');
      setAdding(false);
    }
  };

  return (
    <section className="timer" aria-labelledby="timer-title">
      <h2 id="timer-title">{current ? 'Trabajando en' : 'Cronómetro'}</h2>

      {current ? (
        <div className="timer-running">
          <p className="timer-job">{current.name}</p>
          <p className="timer-clock" aria-live="off">{formatClock(entryMs(running, now))}</p>
          <button type="button" className="timer-stop" onClick={() => run('stop', onStop)} disabled={busy === 'stop'}>
            Terminé
          </button>
          {entryMs(running, now) > LONG_RUN_MS && (
            <p className="timer-warn">
              Lleva más de 6 horas: ¿te olvidaste de pararlo?{' '}
              <button type="button" onClick={() => run('discard', () => onDiscard(running._id))} disabled={busy === 'discard'}>
                Sí, descartar este tramo
              </button>
            </p>
          )}
        </div>
      ) : (
        <p className="timer-question">{jobs.length ? '¿En qué vas a trabajar?' : 'Primero, tus clientes y proyectos'}</p>
      )}

      {jobs.length === 0 ? (
        <div className="timer-starters">
          <button type="button" className="timer-primary" disabled={busy === 'starters'}
            onClick={() => run('starters', () => onAddStarters(STARTER_JOBS))}>
            Crear mis 4: {STARTER_JOBS.map((j) => j.name).join(', ')}
          </button>
          <small>Después podés sumar o borrar los que quieras.</small>
        </div>
      ) : (
        <>
          {current && <p className="timer-switch">Cambiar a:</p>}
          <ul className="timer-chips">
            {jobs.filter((j) => j._id !== current?._id).map((j) => (
              <li key={j._id}>
                <button type="button" onClick={() => run(j._id, () => onStart(j._id))} disabled={busy === j._id}>
                  <span aria-hidden="true">▶</span> {j.name}
                </button>
              </li>
            ))}
            <li>
              {adding ? (
                <form className="timer-new" onSubmit={add}>
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus
                    placeholder="Nombre del cliente" aria-label="Nombre del cliente nuevo" required />
                  <button type="submit" disabled={busy === 'new'}>Crear</button>
                  <button type="button" className="timer-cancel" onClick={() => setAdding(false)} aria-label="Cancelar">
                    <CloseIcon />
                  </button>
                </form>
              ) : (
                <button type="button" className="timer-add" onClick={() => setAdding(true)}>+ Nuevo cliente</button>
              )}
            </li>
          </ul>
        </>
      )}

      <p className="timer-today">Hoy llevás <strong>{formatHours(todayMs)}</strong></p>
    </section>
  );
}

function BillingChooser({ job, onSave, onRemove, onCancel }) {
  const [billing, setBilling] = useState(job.billing ?? null);
  const [fee, setFee] = useState(job.fee ? String(job.fee) : '');
  const [confirm, setConfirm] = useState(false);
  const [busy, run] = useBusy();
  const ready = billing && (billing !== 'monthly' || Number(fee) > 0);

  const save = (e) => {
    e.preventDefault();
    run('save', () => onSave({ billing, fee: billing === 'monthly' ? Number(fee) : null }));
  };

  return (
    <form className="front-chooser" onSubmit={save}>
      <p>¿Cómo te paga {job.name}?</p>
      <div className="front-options" role="radiogroup" aria-label={`Cómo te paga ${job.name}`}>
        {Object.entries(BILLING_LABELS).map(([value, label]) => (
          <button key={value} type="button" role="radio" aria-checked={billing === value}
            className={billing === value ? 'is-active' : ''} onClick={() => setBilling(value)}>
            {label}
            <small>{BILLING_HINTS[value]}</small>
          </button>
        ))}
      </div>
      {billing === 'monthly' && (
        <label className="planned-field front-fee">
          <span>Cuánto por mes</span>
          <input type="number" inputMode="decimal" min="1" step="1" value={fee} required autoFocus
            onChange={(e) => setFee(e.target.value)} placeholder="50000" />
        </label>
      )}
      <div className="front-chooser-actions">
        <button type="submit" className="front-action" disabled={!ready || busy === 'save'}>Listo</button>
        {onCancel && <button type="button" className="front-link" onClick={onCancel}>Cancelar</button>}
        {onRemove && (confirm ? (
          <button type="button" className="work-danger" disabled={busy === 'del'} onClick={() => run('del', onRemove)}>
            Sí, borrar {job.name} con sus horas
          </button>
        ) : (
          <button type="button" className="front-link front-link-danger" onClick={() => setConfirm(true)}>Borrar</button>
        ))}
      </div>
    </form>
  );
}

const BILLING_HINTS = {
  none: 'No cobrás, solo contás horas',
  monthly: 'Te paga lo mismo cada mes',
  project: 'Pasás presupuesto por cada trabajo',
};

const NEXT_STATUS = {
  sent: { to: 'accepted', label: 'Aceptó' },
  accepted: { to: 'paid', label: 'Cobré' },
  paid: { to: 'accepted', label: '✓ Cobrado' },
};

function ProjectQuotes({ job, quotes, month, onAdd, onStatus, onRemove }) {
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ description: '', amount: '' });
  const [busy, run] = useBusy();

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run('new', () =>
      onAdd({ job: job._id, description: form.description, amount: Number(form.amount), date: `${month}-01` })
    );
    if (ok) {
      setForm({ description: '', amount: '' });
      setAdding(false);
    }
  };

  return (
    <div className="front-quotes">
      {quotes.map((q) => (
        <div key={q._id} className={`front-quote is-${q.status}`}>
          <span className="front-quote-desc">
            {q.description}
            <small>{QUOTE_STATUS_LABELS[q.status]}{q.status === 'sent' ? ' · esperando respuesta' : ''}</small>
          </span>
          <strong>{formatMoney(q.amount)}</strong>
          <button type="button" className={q.status === 'paid' ? 'front-done' : 'front-action'} disabled={busy === q._id}
            onClick={() => run(q._id, () => onStatus(q._id, NEXT_STATUS[q.status].to))}
            title={q.status === 'paid' ? 'Tocalo si lo marcaste por error' : undefined}>
            {NEXT_STATUS[q.status].label}
          </button>
          <button type="button" className="planned-remove" disabled={busy === q._id}
            onClick={() => run(q._id, () => onRemove(q._id))} aria-label={`Borrar «${q.description}»`}>
            <CloseIcon />
          </button>
        </div>
      ))}
      {adding ? (
        <form className="front-quote-form" onSubmit={submit}>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
            maxLength={100} placeholder="Qué: cartel + mantenimiento" aria-label="Qué incluye" required autoFocus />
          <input type="number" inputMode="decimal" min="0.01" step="0.01" value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="Monto" aria-label="Monto" required />
          <button type="submit" className="front-action" disabled={busy === 'new'}>Agregar</button>
          <button type="button" className="front-link" onClick={() => setAdding(false)}>Cancelar</button>
        </form>
      ) : (
        <button type="button" className="front-link" onClick={() => setAdding(true)}>+ Nuevo presupuesto</button>
      )}
    </div>
  );
}

function Front({ row, month, onUpdateJob, onRemoveJob, onAddQuote, onQuoteStatus, onRemoveQuote }) {
  const { job, billing } = row;
  const [editing, setEditing] = useState(false);
  const [busy, run] = useBusy();
  const choosing = billing === null || editing;
  const save = async (changes) => {
    await onUpdateJob(job._id, changes);
    setEditing(false);
  };

  return (
    <li className={`front is-${billing ?? 'unset'}`}>
      <div className="front-head">
        <h3>{job.name}</h3>
        {billing && (
          <span className="front-badge">
            {billing === 'monthly' ? `${formatMoney(job.fee ?? 0)} por mes` : BILLING_LABELS[billing]}
          </span>
        )}
        {billing && !editing && (
          <button type="button" className="front-link front-edit" onClick={() => setEditing(true)}>Cambiar</button>
        )}
      </div>

      <p className="front-hours">
        <strong>{formatHours(row.msMonth)}</strong> este mes · {formatHours(row.msWeek)} esta semana
      </p>

      {choosing ? (
        <BillingChooser job={{ ...job, billing }} onSave={save}
          onCancel={billing ? () => setEditing(false) : undefined} onRemove={() => onRemoveJob(job._id)} />
      ) : (
        <>
          {billing !== 'none' && (
            <p className="front-rate">
              <span>Tu hora</span>
              <strong>{row.perHourMonth ? formatMoney(row.perHourMonth) : '—'}</strong>
              <small>
                {row.agreedMonth > 0
                  ? `${formatMoney(row.agreedMonth)} ÷ ${formatHours(row.msMonth)}`
                  : 'Aparece cuando tengas un presupuesto aceptado este mes'}
              </small>
            </p>
          )}

          {billing === 'monthly' && (row.paidThisMonth ? (
            <button type="button" className="front-done" disabled={busy === 'pay'}
              onClick={() => run('pay', () => onRemoveQuote(row.paidThisMonth._id))}
              title="Tocalo si lo marcaste por error">
              ✓ Cobrado {monthName()}
            </button>
          ) : (
            <button type="button" className="front-action" disabled={busy === 'pay' || !job.fee}
              onClick={() => run('pay', () => onAddQuote({
                job: job._id, description: `Mes de ${monthName()}`, amount: job.fee, date: `${month}-01`, status: 'paid',
              }))}>
              Cobré {monthName()} ({formatMoney(job.fee ?? 0)})
            </button>
          ))}

          {billing === 'project' && (
            <ProjectQuotes job={job} quotes={row.quotes} month={month}
              onAdd={onAddQuote} onStatus={onQuoteStatus} onRemove={onRemoveQuote} />
          )}
        </>
      )}
    </li>
  );
}

function FrontsCard({ stats, month, ...actions }) {
  const parts = [`${formatHours(stats.msMonth)} trabajadas`];
  if (stats.paidMonth > 0) parts.push(`cobraste ${formatMoney(stats.paidMonth)}`);
  if (stats.owed > 0) parts.push(`te deben ${formatMoney(stats.owed)}`);

  return (
    <section className="work-card" aria-labelledby="fronts-title">
      <header className="work-header">
        <h2 id="fronts-title">Mis frentes · {monthName()}</h2>
        <p>{parts.join(' · ')}</p>
      </header>
      {stats.rows.length === 0 ? (
        <p className="list-status">Creá tus frentes arriba, en el cronómetro.</p>
      ) : (
        <ul className="fronts">
          {stats.rows.map((r) => <Front key={r.job._id} row={r} month={month} {...actions} />)}
        </ul>
      )}
    </section>
  );
}

function HoursCard({ jobs, entries, now, onAdd, onRemove }) {
  const empty = { job: '', day: todayLocal(), hours: '' };
  const [form, setForm] = useState(empty);
  const [busy, run] = useBusy();
  const names = Object.fromEntries(jobs.map((j) => [j._id, j.name]));
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const job = form.job || jobs[0]?._id || '';
  const month = currentMonth();
  const recent = entries.filter((e) => e.end && monthOfDate(new Date(e.start)) === month);

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run('new', () => onAdd({ job, ...manualRange(form.day, Number(form.hours)) }));
    if (ok) setForm({ ...empty, job });
  };

  return (
    <section className="work-card" aria-labelledby="hours-title">
      <header className="work-header">
        <h2 id="hours-title">Horas de {monthName()}</h2>
        <p>Las del cronómetro aparecen solas. ¿Te olvidaste de prenderlo? Sumalas a mano.</p>
      </header>

      {jobs.length > 0 && (
        <form className="work-form work-form-hours" onSubmit={submit}>
          <label className="planned-field">
            <span>Cliente</span>
            <select name="job" value={job} onChange={change}>
              {jobs.map((j) => <option key={j._id} value={j._id}>{j.name}</option>)}
            </select>
          </label>
          <label className="planned-field">
            <span>Día</span>
            <input name="day" type="date" value={form.day} max={todayLocal()} onChange={change} required />
          </label>
          <label className="planned-field">
            <span>Horas</span>
            <input name="hours" type="number" inputMode="decimal" min="0.25" max="24" step="0.25"
              value={form.hours} onChange={change} placeholder="1,5" required />
          </label>
          <button type="submit" disabled={busy === 'new'}>{busy === 'new' ? 'Sumando…' : 'Sumar'}</button>
        </form>
      )}

      {recent.length === 0 ? (
        <p className="list-status">Todavía no hay horas este mes.</p>
      ) : (
        <ul className="work-list work-list-hours">
          {recent.map((e) => (
            <li key={e._id}>
              <span className="planned-desc">
                {names[e.job]}
                <small>{formatDay(todayLocal(new Date(e.start)))}</small>
              </span>
              <span className="planned-amount">{formatHours(entryMs(e, now))}</span>
              <span className="planned-actions">
                <button type="button" className="planned-remove" disabled={busy === e._id}
                  onClick={() => run(e._id, () => onRemove(e._id))} aria-label={`Borrar horas de ${names[e.job]}`}>
                  <CloseIcon />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function WorkView({ work, onMoneyChange }) {
  const running = runningEntry(work.entries);
  const now = useNow(Boolean(running));
  const month = currentMonth();
  const stats = workStats({ jobs: work.jobs, entries: work.entries, quotes: work.quotes, month, now });
  const today = todayLocal(new Date(now));
  const todayMs = work.entries
    .filter((e) => todayLocal(new Date(e.start)) === today)
    .reduce((sum, e) => sum + entryMs(e, now), 0);

  // Cobrar o des-cobrar cambia la plata que tenés
  const withMoney = (fn) => async (...args) => {
    await fn(...args);
    onMoneyChange();
  };

  return (
    <>
      <TimerCard jobs={work.jobs} running={running} now={now} todayMs={todayMs}
        onStart={work.start} onStop={work.stop} onDiscard={work.removeEntry} onAddJob={work.addJob} onAddStarters={work.addJobs} />
      <FrontsCard stats={stats} month={month} onUpdateJob={work.updateJob} onRemoveJob={withMoney(work.removeJob)}
        onAddQuote={withMoney(work.addQuote)} onQuoteStatus={withMoney(work.setQuoteStatus)}
        onRemoveQuote={withMoney(work.removeQuote)} />
      <HoursCard jobs={work.jobs} entries={work.entries} now={now} onAdd={work.addEntry} onRemove={work.removeEntry} />
    </>
  );
}
