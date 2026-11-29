import mongoose from 'mongoose';
import { Job, TimeEntry, Quote, QUOTE_STATUSES } from '../models/Work.js';
import { AppError } from '../middlewares/errorHandler.js';

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ENTRY_MS = 24 * 60 * 60 * 1000;
const isId = (v) => mongoose.isValidObjectId(v);

const parseDay = (value) => {
  if (!DAY_RE.test(value ?? '')) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};
const parseInstant = (value) => {
  const date = new Date(value ?? '');
  return typeof value === 'string' && !Number.isNaN(date.getTime()) ? date : null;
};

// El trabajo tiene que existir y ser del mismo visitante
async function ownJob(req, id) {
  if (!isId(id)) throw new AppError('job is invalid', 400);
  const job = await Job.findOne({ _id: id, owner: req.visitorId });
  if (!job) throw new AppError('Job not found', 404);
  return job;
}

// Todo de una: la pantalla pinta con un solo pedido
export const getWork = async (req, res) => {
  const owner = req.visitorId;
  const [jobs, entries, quotes] = await Promise.all([
    Job.find({ owner }).sort({ createdAt: 1 }),
    TimeEntry.find({ owner }).sort({ start: -1 }),
    Quote.find({ owner }).sort({ date: -1, createdAt: -1 }),
  ]);
  res.json({ success: true, data: { jobs, entries, quotes } });
};

// ---- clientes / proyectos ----
const JOB_FIELDS = ['name', 'billing', 'fee'];
const pickJob = (body = {}) =>
  Object.fromEntries(JOB_FIELDS.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));

export const createJob = async (req, res) => {
  const job = await Job.create({ ...pickJob(req.body), owner: req.visitorId });
  res.status(201).json({ success: true, data: job });
};

export const updateJob = async (req, res, next) => {
  if (!isId(req.params.id)) return next(new AppError('Job not found', 404));
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, owner: req.visitorId },
    pickJob(req.body),
    { returnDocument: 'after', runValidators: true }
  );
  if (!job) return next(new AppError('Job not found', 404));
  res.json({ success: true, data: job });
};

// Borrar un cliente borra también sus horas y presupuestos
export const deleteJob = async (req, res, next) => {
  if (!isId(req.params.id)) return next(new AppError('Job not found', 404));
  const job = await Job.findOneAndDelete({ _id: req.params.id, owner: req.visitorId });
  if (!job) return next(new AppError('Job not found', 404));
  await Promise.all([
    TimeEntry.deleteMany({ owner: req.visitorId, job: job._id }),
    Quote.deleteMany({ owner: req.visitorId, job: job._id }),
  ]);
  res.json({ success: true, data: {} });
};

// ---- cronómetro ----
// Empezar con otro cliente corta el que venía corriendo: nunca hay dos a la vez
export const startTimer = async (req, res) => {
  const job = await ownJob(req, req.body?.job);
  const now = new Date();
  await TimeEntry.updateMany({ owner: req.visitorId, end: null }, { end: now });
  const entry = await TimeEntry.create({ owner: req.visitorId, job: job._id, start: now });
  res.status(201).json({ success: true, data: entry });
};

export const stopTimer = async (req, res, next) => {
  const entry = await TimeEntry.findOneAndUpdate(
    { owner: req.visitorId, end: null },
    { end: new Date() },
    { returnDocument: 'after' }
  );
  if (!entry) return next(new AppError('No timer running', 404));
  res.json({ success: true, data: entry });
};

// ---- horas cargadas a mano (te olvidaste de prender el cronómetro) ----
export const createEntry = async (req, res, next) => {
  const job = await ownJob(req, req.body?.job);
  const start = parseInstant(req.body?.start);
  const end = parseInstant(req.body?.end);
  if (!start || !end) return next(new AppError('start and end must be dates', 400));
  if (end <= start) return next(new AppError('end must be after start', 400));
  if (end - start > MAX_ENTRY_MS) return next(new AppError('an entry can be at most 24 hours', 400));

  const entry = await TimeEntry.create({ owner: req.visitorId, job: job._id, start, end });
  res.status(201).json({ success: true, data: entry });
};

export const deleteEntry = async (req, res, next) => {
  if (!isId(req.params.id)) return next(new AppError('Entry not found', 404));
  const entry = await TimeEntry.findOneAndDelete({ _id: req.params.id, owner: req.visitorId });
  if (!entry) return next(new AppError('Entry not found', 404));
  res.json({ success: true, data: {} });
};

// ---- presupuestos ----
export const createQuote = async (req, res, next) => {
  const job = await ownJob(req, req.body?.job);
  const date = parseDay(req.body?.date);
  if (!date) return next(new AppError('date must be YYYY-MM-DD', 400));
  const status = req.body?.status ?? 'sent';

  const quote = await Quote.create({
    owner: req.visitorId,
    job: job._id,
    description: req.body?.description,
    amount: req.body?.amount,
    status,
    date,
    paidAt: status === 'paid' ? new Date() : null,
  });
  res.status(201).json({ success: true, data: quote });
};

// Pasar a "cobrado" anota cuándo (suma en Mi plata); sacarlo de cobrado lo resta
export const updateQuote = async (req, res, next) => {
  if (!isId(req.params.id)) return next(new AppError('Quote not found', 404));
  const quote = await Quote.findOne({ _id: req.params.id, owner: req.visitorId });
  if (!quote) return next(new AppError('Quote not found', 404));

  const { description, amount, status } = req.body ?? {};
  if (status !== undefined && !QUOTE_STATUSES.includes(status)) {
    return next(new AppError(`${status} is not a valid status`, 400));
  }
  if (description !== undefined) quote.description = description;
  if (amount !== undefined) quote.amount = amount;
  if (status !== undefined && status !== quote.status) {
    quote.paidAt = status === 'paid' ? new Date() : null;
    quote.status = status;
  }
  await quote.save();
  res.json({ success: true, data: quote });
};

export const deleteQuote = async (req, res, next) => {
  if (!isId(req.params.id)) return next(new AppError('Quote not found', 404));
  const quote = await Quote.findOneAndDelete({ _id: req.params.id, owner: req.visitorId });
  if (!quote) return next(new AppError('Quote not found', 404));
  res.json({ success: true, data: {} });
};
