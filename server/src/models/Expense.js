import mongoose from 'mongoose';

const CATEGORIES = [
  'food',
  'transport',
  'housing',
  'health',
  'entertainment',
  'education',
  'other',
  'sport',
  'treats',
];

const expenseSchema = new mongoose.Schema(
  {
    // UUID anónimo del navegador que creó el gasto (ver middlewares/visitor.js)
    owner: { type: String, required: true, immutable: true },
    amount: {
      type: Number,
      required: [true, 'amount is required'],
      min: [0.01, 'amount must be greater than 0'],
    },
    category: {
      type: String,
      required: [true, 'category is required'],
      enum: { values: CATEGORIES, message: '{VALUE} is not a valid category' },
    },
    description: {
      type: String,
      trim: true,
      maxlength: [200, 'description must be at most 200 characters'],
      default: '',
    },
    date: {
      type: Date,
      required: [true, 'date is required'],
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Toda consulta filtra por owner primero
expenseSchema.index({ owner: 1, date: -1 });
expenseSchema.index({ owner: 1, category: 1 });

export const Expense = mongoose.model('Expense', expenseSchema);
export { CATEGORIES };
