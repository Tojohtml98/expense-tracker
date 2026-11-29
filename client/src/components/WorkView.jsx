import { useEffect, useState } from 'react';
import { formatDay, formatMoney as money, todayLocal } from '../money.js';
import { currentMonth } from '../constants.js';
import {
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

function TimerCard({ jobs, running, now, todayMs, onStart, onStop, onAddJob, onAddStarters }) {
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
        </div>
      ) : (
        <p className="timer-question">{jobs.length ? '¿En qué vas a trabajar?' : 'Primero, tus clientes y proyectos'}</p>
      )}

      {jobs.length === 0 ? (
        <div className="timer-starters">
          <button type="button" className="timer-primary" disabled={busy === 'starters'}
            onClick={() => run('starters', () => onAddStarters(STARTER_JOBS))}>
            Crear mis 4: {STARTER_JOBS.join(', ')}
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

function SummaryCard({ stats, onRemoveJob }) {
  const [confirm, setConfirm] = useState(null);
  const [busy, run] = useBusy();

  return (
    <section className="work-card" aria-labelledby="work-month-title">
      <header className="work-header">
        <h2 id="work-month-title">Este mes · {monthName()}</h2>
        <p>Valor de tu hora = lo que te pagan (aceptado o cobrado) ÷ las horas que le dedicaste.</p>
      </header>

      <div className="work-boxes">
        <div className="planned-box">
          <span className="planned-box-label">Horas</span>
          <strong>{formatHours(stats.msMonth)}</strong>
          <small>trabajadas este mes</small>
        </div>
        <div className="planned-box planned-box-result">
          <span className="planned-box-label">Cobrado</span>
          <strong>{formatMoney(stats.paidMonth)}</strong>
          <small>entra en «Mi plata»</small>
        </div>
        <div className="planned-box">
          <span className="planned-box-label">A cobrar</span>
          <strong>{formatMoney(stats.toCollect)}</strong>
          <small>{stats.pending > 0 ? `+ ${formatMoney(stats.pending)} enviados` : 'aceptados sin cobrar'}</small>
        </div>
      </div>

      {stats.rows.length > 0 && (
        <ul className="work-rows">
          {stats.rows.map((r) => (
            <li key={r.job._id}>
              <span className="work-row-name">
                {r.job.name}
                <small>Total: {formatHours(r.msTotal)} · {formatMoney(r.earnedTotal)}</small>
              </span>
              <span className="work-row-stat">
                <small>Horas</small>
                {formatHours(r.msMonth)}
              </span>
              <span className="work-row-stat">
                <small>Plata</small>
                {formatMoney(r.earnedMonth)}
              </span>
              <span className={`work-row-stat work-row-rate ${r.perHourMonth ? '' : 'is-empty'}`}>
                <small>Tu hora</small>
                {r.perHourMonth ? formatMoney(r.perHourMonth) : '—'}
              </span>
              <span className="work-row-actions">
                {confirm === r.job._id ? (
                  <>
                    <button type="button" className="work-danger" disabled={busy === r.job._id}
                      onClick={() => run(r.job._id, () => onRemoveJob(r.job._id))}>
                      Borrar todo
                    </button>
                    <button type="button" className="planned-remove" onClick={() => setConfirm(null)} aria-label="No borrar">
                      <CloseIcon />
                    </button>
                  </>
                ) : (
                  <button type="button" className="planned-remove" onClick={() => setConfirm(r.job._id)}
                    aria-label={`Borrar ${r.job.name}`} title="Borra el cliente con sus horas y presupuestos">
                    <CloseIcon />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function QuotesCard({ jobs, quotes, onAdd, onStatus, onRemove }) {
  const empty = { job: '', description: '', amount: '', month: currentMonth() };
  const [form, setForm] = useState(empty);
  const [busy, run] = useBusy();
  const names = Object.fromEntries(jobs.map((j) => [j._id, j.name]));
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const job = form.job || jobs[0]?._id || '';

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run('new', () =>
      onAdd({ job, description: form.description, amount: Number(form.amount), date: `${form.month}-01` })
    );
    if (ok) setForm({ ...empty, job });
  };

  return (
    <section className="work-card" aria-labelledby="quotes-title">
      <header className="work-header">
        <h2 id="quotes-title">Presupuestos</h2>
        <p>Enviado → Aceptado → Cobrado. Al marcarlo cobrado, suma en «Mi plata».</p>
      </header>

      {jobs.length > 0 && (
        <form className="work-form work-form-quote" onSubmit={submit}>
          <label className="planned-field">
            <span>Cliente</span>
            <select name="job" value={job} onChange={change}>
              {jobs.map((j) => <option key={j._id} value={j._id}>{j.name}</option>)}
            </select>
          </label>
          <label className="planned-field work-field-wide">
            <span>Qué</span>
            <input name="description" value={form.description} onChange={change} maxLength={100}
              placeholder="Ej: redes diciembre, web + carta" required />
          </label>
          <label className="planned-field">
            <span>Monto</span>
            <input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01"
              value={form.amount} onChange={change} placeholder="0" required />
          </label>
          <label className="planned-field">
            <span>Mes</span>
            <input name="month" type="month" value={form.month} onChange={change} required />
          </label>
          <button type="submit" disabled={busy === 'new'}>{busy === 'new' ? 'Agregando…' : 'Agregar'}</button>
        </form>
      )}

      {quotes.length === 0 ? (
        <p className="list-status">{jobs.length ? 'Todavía no cargaste presupuestos.' : 'Creá un cliente arriba para cargar presupuestos.'}</p>
      ) : (
        <ul className="work-list">
          {quotes.map((q) => (
            <li key={q._id}>
              <span className="planned-desc">
                {q.description}
                <small>{names[q.job]} · {formatMonth(q.date)}</small>
              </span>
              <span className="planned-amount">{formatMoney(q.amount)}</span>
              <span className="planned-actions">
                <select className={`work-status is-${q.status}`} value={q.status} disabled={busy === q._id}
                  onChange={(e) => run(q._id, () => onStatus(q._id, e.target.value))}
                  aria-label={`Estado de «${q.description}»`}>
                  {Object.entries(QUOTE_STATUS_LABELS).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
                <button type="button" className="planned-remove" disabled={busy === q._id}
                  onClick={() => run(q._id, () => onRemove(q._id))} aria-label={`Borrar «${q.description}»`}>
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

const MONTH_YEAR_FMT = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatMonth = (isoDate) => MONTH_YEAR_FMT.format(new Date(isoDate));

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
        onStart={work.start} onStop={work.stop} onAddJob={work.addJob} onAddStarters={work.addJobs} />
      <SummaryCard stats={stats} onRemoveJob={withMoney(work.removeJob)} />
      <QuotesCard jobs={work.jobs} quotes={work.quotes} onAdd={withMoney(work.addQuote)}
        onStatus={withMoney(work.setQuoteStatus)} onRemove={withMoney(work.removeQuote)} />
      <HoursCard jobs={work.jobs} entries={work.entries} now={now} onAdd={work.addEntry} onRemove={work.removeEntry} />
    </>
  );
}
