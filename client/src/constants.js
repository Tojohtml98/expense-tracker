// Las que se eligen al cargar un gasto, en este orden (pedido de Tomás 29/11)
export const CATEGORIES = ['food', 'entertainment', 'sport', 'treats', 'other'];

// Las de antes ya no se eligen, pero los gastos viejos se siguen viendo con su nombre.
// Todas deben existir en el enum del backend (server/src/models/Expense.js).
export const LEGACY_CATEGORIES = ['transport', 'housing', 'health', 'education'];
export const ALL_CATEGORIES = [...CATEGORIES, ...LEGACY_CATEGORIES];

export const CATEGORY_LABELS = {
  food: 'Compras del mes',
  entertainment: 'Planes',
  sport: 'Deporte',
  treats: 'Gustos',
  other: 'Otro',
  transport: 'Transporte',
  housing: 'Vivienda',
  health: 'Salud',
  education: 'Educación',
};

export const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};
