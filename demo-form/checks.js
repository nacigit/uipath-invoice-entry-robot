// Format checks for the invoice form. The business rules belong to the robot.

// `typing`: what the field may hold while it is being filled in.
// `complete`: what it must hold when the invoice is submitted.
export const FORMATS = {
  digits: {
    typing: /^\d*$/,
    complete: /^\d+$/,
    hint: "Use digits only (0-9).",
  },
  amount: {
    typing: /^\d*(\.\d{0,2})?$/,
    complete: /^\d+(\.\d{1,2})?$/,
    hint: "Use digits and one decimal point, with at most two decimals, for example 1234.56.",
  },
  date: {
    typing: /^(\d{0,4}|\d{4}-\d{0,2}|\d{4}-\d{2}-\d{0,2})$/,
    complete: /^\d{4}-\d{2}-\d{2}$/,
    hint: "Use the format YYYY-MM-DD, for example 2026-03-31.",
  },
};

// True only for a YYYY-MM-DD date that exists, so 2026-02-30 is false.
export function isRealDate(text) {
  if (!FORMATS.date.complete.test(text)) return false;
  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day); // Also right for years below 100
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// Returns a message when a filled-in value has the wrong format, otherwise "".
export function formatProblem(format, value) {
  const rules = FORMATS[format];
  if (!rules.complete.test(value)) return rules.hint;
  if (format === "date" && !isRealDate(value)) return "This date does not exist. Check the day and the month.";
  return "";
}

// Returns a message when pasting `text` would give an invalid value, otherwise "".
// The paste is then rejected whole: the value is never changed silently.
export function pasteProblem(text, result, maxLength, format) {
  if (/[\u0000-\u001f\u007f]/.test(text)) return "Paste rejected: the text contains a line break or a tab.";
  if (maxLength >= 0 && result.length > maxLength) {
    return `Paste rejected: the value would be longer than ${maxLength} characters.`;
  }
  if (format && !FORMATS[format].typing.test(result)) return `Paste rejected. ${FORMATS[format].hint}`;
  return "";
}
