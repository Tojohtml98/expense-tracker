import mongoose from 'mongoose';

// "Trabajos": clientes/proyectos, horas dedicadas y presupuestos.
// Las cuentas (horas del mes, valor de la hora) se hacen en el cliente: son pocos
// datos y así "este mes" es el mes del calendario de quien la usa, sin zonas horarias acá.

export const BILLING = ['none', 'monthly', 'project'];

const jobSchema = new mongoose.Schema(
  {
    owner: { type: String, required: true, immutable: true },
    name: {
      type: String,
      trim: true,
      required: [true, 'name is required'],
      maxlength: [40, 'name must be at most 40 characters'],
    },
    // Cómo te paga: solo horas (streaming), fijo por mes (Fran) o por trabajo/presupuesto (Serapio).
    // null = todavía no lo elegiste (la app te lo pregunta).
    billing: {
      type: String,
      enum: { values: [...BILLING, null], message: '{VALUE} is not a valid billing' },
      default: null,
    },
    // Monto fijo por mes (solo para billing = monthly)
    fee: { type: Number, min: [0, 'fee must be positive'], max: [1e12, 'fee is too high'], default: null },
  },
  { timestamps: true }
);
jobSchema.index({ owner: 1, createdAt: 1 });

// Un tramo de trabajo. end = null → el cronómetro está corriendo (uno solo por visitante).
const timeEntrySchema = new mongoose.Schema(
  {
    owner: { type: String, required: true, immutable: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    start: { type: Date, required: [true, 'start is required'] },
    end: { type: Date, default: null },
  },
  { timestamps: true }
);
timeEntrySchema.index({ owner: 1, start: -1 });

export const QUOTE_STATUSES = ['sent', 'accepted', 'paid'];

const quoteSchema = new mongoose.Schema(
  {
    owner: { type: String, required: true, immutable: true },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
    description: {
      type: String,
      trim: true,
      required: [true, 'description is required'],
      maxlength: [100, 'description must be at most 100 characters'],
    },
    amount: {
      type: Number,
      required: [true, 'amount is required'],
      min: [0.01, 'amount must be greater than 0'],
      max: [1e12, 'amount is too high'],
    },
    status: {
      type: String,
      enum: { values: QUOTE_STATUSES, message: '{VALUE} is not a valid status' },
      default: 'sent',
    },
    // Mes al que corresponde (fecha de calendario, medianoche UTC como los gastos)
    date: { type: Date, required: [true, 'date is required'] },
    // Cuándo lo marcaste cobrado: desde ahí suma en "Mi plata"
    paidAt: { type: Date, default: null },
  },
  { timestamps: true }
);
quoteSchema.index({ owner: 1, date: -1 });

export const Job = mongoose.model('Job', jobSchema);
export const TimeEntry = mongoose.model('TimeEntry', timeEntrySchema);
export const Quote = mongoose.model('Quote', quoteSchema);
