// A spreadsheet app runs text that starts with one of these as a formula. A leading apostrophe makes it plain text.
const FORMULA_START = /^[=+\-@\t\r\n]/;

// Numbers are written as they are, so a negative amount stays a number
export const csvCell = (v) => {
  let s = String(v ?? '');
  if (typeof v !== 'number' && FORMULA_START.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (rows) => rows.map(r => r.map(csvCell).join(',')).join('\n');
