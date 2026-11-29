import request from 'supertest';
import app from '../src/app.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const as = (id) => ({
  get: (url) => request(app).get(url).set('X-Visitor-Id', id),
  post: (url, body) => request(app).post(url).set('X-Visitor-Id', id).send(body),
  patch: (url, body) => request(app).patch(url).set('X-Visitor-Id', id).send(body),
  put: (url, body) => request(app).put(url).set('X-Visitor-Id', id).send(body),
  del: (url) => request(app).delete(url).set('X-Visitor-Id', id),
});
const newJob = async (name, who = A) => (await as(who).post('/api/work/jobs', { name })).body.data;

describe('trabajos: clientes', () => {
  it('creates and lists jobs in creation order', async () => {
    await newJob('Kiosco Fran');
    await newJob('Serapio');
    const { body } = await as(A).get('/api/work');
    expect(body.data.jobs.map((j) => j.name)).toEqual(['Kiosco Fran', 'Serapio']);
    expect(body.data).toMatchObject({ entries: [], quotes: [] });
  });

  it('validates the name', async () => {
    expect((await as(A).post('/api/work/jobs', {})).status).toBe(400);
    expect((await as(A).post('/api/work/jobs', { name: 'x'.repeat(41) })).status).toBe(400);
  });

  it('stores how the job pays: only hours, fixed per month or per project', async () => {
    const res = await as(A).post('/api/work/jobs', { name: 'Kiosco Fran', billing: 'monthly', fee: 50000 });
    expect(res.body.data).toMatchObject({ billing: 'monthly', fee: 50000 });
    const job = await newJob('Streaming');
    expect(job.billing).toBeNull();
    const upd = await as(A).patch(`/api/work/jobs/${job._id}`, { billing: 'none' });
    expect(upd.body.data.billing).toBe('none');
    expect((await as(A).patch(`/api/work/jobs/${job._id}`, { billing: 'gratis' })).status).toBe(400);
    expect((await as(A).patch(`/api/work/jobs/${job._id}`, { fee: -1 })).status).toBe(400);
  });

  it('deleting a job deletes its hours and quotes', async () => {
    const job = await newJob('Fran');
    await as(A).post('/api/work/timer/start', { job: job._id });
    await as(A).post('/api/work/quotes', { job: job._id, description: 'Redes', amount: 50000, date: '2026-12-01' });
    expect((await as(A).del(`/api/work/jobs/${job._id}`)).status).toBe(200);
    const { body } = await as(A).get('/api/work');
    expect(body.data).toMatchObject({ jobs: [], entries: [], quotes: [] });
  });
});

describe('trabajos: cronómetro', () => {
  it('starts and stops', async () => {
    const job = await newJob('Fran');
    const started = await as(A).post('/api/work/timer/start', { job: job._id });
    expect(started.status).toBe(201);
    expect(started.body.data.end).toBeNull();

    const stopped = await as(A).post('/api/work/timer/stop');
    expect(stopped.status).toBe(200);
    expect(new Date(stopped.body.data.end).getTime()).toBeGreaterThanOrEqual(
      new Date(stopped.body.data.start).getTime()
    );
    expect((await as(A).post('/api/work/timer/stop')).status).toBe(404);
  });

  it('starting another job closes the running one: never two at once', async () => {
    const fran = await newJob('Fran');
    const serapio = await newJob('Serapio');
    await as(A).post('/api/work/timer/start', { job: fran._id });
    await as(A).post('/api/work/timer/start', { job: serapio._id });
    const { entries } = (await as(A).get('/api/work')).body.data;
    expect(entries).toHaveLength(2);
    expect(entries.filter((e) => e.end === null)).toHaveLength(1);
    expect(entries.find((e) => e.end === null).job).toBe(serapio._id);
  });

  it('rejects an unknown job', async () => {
    expect((await as(A).post('/api/work/timer/start', { job: 'nope' })).status).toBe(400);
    expect((await as(A).post('/api/work/timer/start', { job: '64b7f0000000000000000000' })).status).toBe(404);
  });
});

describe('trabajos: horas a mano', () => {
  it('adds and deletes an entry', async () => {
    const job = await newJob('Fran');
    const res = await as(A).post('/api/work/entries', {
      job: job._id, start: '2026-12-02T15:00:00.000Z', end: '2026-12-02T16:30:00.000Z',
    });
    expect(res.status).toBe(201);
    expect((await as(A).del(`/api/work/entries/${res.body.data._id}`)).status).toBe(200);
    expect((await as(A).get('/api/work')).body.data.entries).toHaveLength(0);
  });

  it('validates the range', async () => {
    const job = await newJob('Fran');
    const post = (start, end) => as(A).post('/api/work/entries', { job: job._id, start, end });
    expect((await post('ayer', '2026-12-02T16:00:00Z')).status).toBe(400);
    expect((await post('2026-12-02T16:00:00Z', '2026-12-02T15:00:00Z')).status).toBe(400);
    expect((await post('2026-12-01T00:00:00Z', '2026-12-02T01:00:00Z')).status).toBe(400);
  });
});

describe('trabajos: presupuestos', () => {
  it('goes sent → accepted → paid and records when it was paid', async () => {
    const job = await newJob('Fran');
    const { body } = await as(A).post('/api/work/quotes', {
      job: job._id, description: 'Redes diciembre', amount: 50000, date: '2026-12-01',
    });
    expect(body.data).toMatchObject({ status: 'sent', paidAt: null });

    const url = `/api/work/quotes/${body.data._id}`;
    expect((await as(A).patch(url, { status: 'accepted' })).body.data.paidAt).toBeNull();
    expect((await as(A).patch(url, { status: 'paid' })).body.data.paidAt).not.toBeNull();
    expect((await as(A).patch(url, { status: 'accepted' })).body.data.paidAt).toBeNull();
    expect((await as(A).patch(url, { status: 'regalado' })).status).toBe(400);
  });

  it('validates amount and date', async () => {
    const job = await newJob('Fran');
    const post = (b) => as(A).post('/api/work/quotes', { job: job._id, description: 'x', ...b });
    expect((await post({ amount: 0, date: '2026-12-01' })).status).toBe(400);
    expect((await post({ amount: 100, date: '2026-13-01' })).status).toBe(400);
  });

  it('a paid quote adds to "Mi plata"', async () => {
    const job = await newJob('Serapio');
    await as(A).put('/api/balances/2026-11-29', { amount: 100000 });
    const { body } = await as(A).post('/api/work/quotes', {
      job: job._id, description: 'Web + carta', amount: 600000, date: '2026-11-29',
    });
    expect((await as(A).get('/api/balances')).body.data.estimated).toBe(100000);

    await as(A).patch(`/api/work/quotes/${body.data._id}`, { status: 'paid' });
    const balance = (await as(A).get('/api/balances')).body.data;
    expect(balance).toMatchObject({ earnedSince: 600000, estimated: 700000 });
  });
});

describe('trabajos: aislamiento', () => {
  it("cannot see or touch another visitor's work", async () => {
    const job = await newJob('Mío');
    const entry = (await as(A).post('/api/work/timer/start', { job: job._id })).body.data;
    const quote = (await as(A).post('/api/work/quotes', {
      job: job._id, description: 'x', amount: 1, date: '2026-12-01',
    })).body.data;

    expect((await as(B).get('/api/work')).body.data).toMatchObject({ jobs: [], entries: [], quotes: [] });
    expect((await as(B).post('/api/work/timer/start', { job: job._id })).status).toBe(404);
    expect((await as(B).post('/api/work/timer/stop')).status).toBe(404);
    expect((await as(B).patch(`/api/work/jobs/${job._id}`, { name: 'x' })).status).toBe(404);
    expect((await as(B).del(`/api/work/jobs/${job._id}`)).status).toBe(404);
    expect((await as(B).del(`/api/work/entries/${entry._id}`)).status).toBe(404);
    expect((await as(B).patch(`/api/work/quotes/${quote._id}`, { status: 'paid' })).status).toBe(404);
    expect((await as(B).post('/api/work/quotes', {
      job: job._id, description: 'x', amount: 1, date: '2026-12-01',
    })).status).toBe(404);
  });
});
