export const slots = ['fasting', 'after_breakfast', 'after_lunch', 'after_dinner'];
export const minPasswordLength = 8;
export const maxPasswordBytes = 72;
const minGlucose = 40;
const maxGlucose = 600;

export function glucoseError(value) {
  if (value == null || value === '') return 'Please enter a glucose value.';
  if (!Number.isInteger(value) || value < minGlucose || value > maxGlucose)
    return `Enter a whole number between ${minGlucose} and ${maxGlucose} mg/dl.`;
}

export function todayInIndia() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
}

export function dateError(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date.startsWith('0000') || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)
    return 'Enter a valid date in YYYY-MM-DD format.';

  if (date > todayInIndia()) return 'Date cannot be in the future.';
}
