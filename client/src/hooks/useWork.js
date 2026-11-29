import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/expenses.js';
import { readCache, writeCache } from '../api/cache.js';

const EMPTY = { jobs: [], entries: [], quotes: [] };

export function useWork() {
  const [work, setWork] = useState(() => readCache('work') ?? EMPTY);
  const [loading, setLoading] = useState(() => readCache('work') === undefined);
  const [error, setError] = useState(null);

  const store = (data) => {
    setWork(data);
    writeCache('work', data);
  };

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const data = await api.getWork();
      setWork(data);
      writeCache('work', data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Hace el pedido y vuelve a traer todo; si falla, muestra el error y deja que el componente reaccione
  const run = (fn) => async (...args) => {
    setError(null);
    try {
      await fn(...args);
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      await refresh();
    }
  };

  // El cronómetro responde al toque: se pinta ya y la API confirma por detrás
  const start = run(async (job) => {
    const now = new Date().toISOString();
    store({
      ...work,
      entries: [
        { _id: 'tmp', job, start: now, end: null },
        ...work.entries.map((e) => (e.end ? e : { ...e, end: now })),
      ],
    });
    await api.startTimer(job);
  });

  const stop = run(async () => {
    const now = new Date().toISOString();
    store({ ...work, entries: work.entries.map((e) => (e.end ? e : { ...e, end: now })) });
    await api.stopTimer();
  });

  // Uno por uno para que queden en el orden en que se crean
  const addJobs = run(async (list) => {
    for (const job of list) await api.createJob(job);
  });

  return {
    ...work,
    loading,
    error,
    refresh,
    start,
    stop,
    addJob: run(api.createJob),
    addJobs,
    updateJob: run(api.updateJob),
    removeJob: run(api.deleteJob),
    addEntry: run(api.createEntry),
    removeEntry: run(api.deleteEntry),
    addQuote: run(api.createQuote),
    setQuoteStatus: run((id, status) => api.updateQuote(id, { status })),
    removeQuote: run(api.deleteQuote),
  };
}
