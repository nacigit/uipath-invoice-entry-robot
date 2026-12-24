// Keeps registered invoices in this browser only.
const STORAGE_KEY = "invoice-desk.register";

function read() {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
  return saved ?? { lastConfirmation: 0, invoices: [] };
}

function write(register) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(register));
}

const normalise = (number) => number.trim().toUpperCase();

export function listInvoices() {
  return read().invoices;
}

export function findInvoice(number) {
  return read().invoices.find((item) => normalise(item.invoiceNumber) === normalise(number));
}

export function addInvoice(invoice) {
  if (findInvoice(invoice.invoiceNumber)) {
    throw new Error(`Invoice ${invoice.invoiceNumber} is already registered.`);
  }
  const register = read();
  register.lastConfirmation += 1;
  const confirmation = `CNF-${String(register.lastConfirmation).padStart(6, "0")}`;
  register.invoices.push({ ...invoice, confirmation });
  write(register);
  return confirmation;
}

export function clearInvoices() {
  localStorage.removeItem(STORAGE_KEY);
}
