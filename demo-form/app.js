import { addInvoice, clearInvoices, findInvoice, listInvoices } from "./store.js";
import { answerArrives, isAvailable } from "./mode.js";
import { FORMATS, formatProblem, isRealDate, pasteProblem } from "./checks.js";

const byId = (id) => document.getElementById(id);

// Fields of the invoice form in screen order. `format` names an entry of FORMATS.
const FIELDS = [
  { id: "invoice-number", missing: "Enter the invoice number." },
  { id: "supplier-name", missing: "Enter the supplier name." },
  { id: "supplier-nuit", missing: "Enter the supplier NUIT.", format: "digits" },
  { id: "currency", missing: "Select a currency." },
  { id: "invoice-date", missing: "Enter the invoice date.", format: "date" },
  { id: "due-date", missing: "Enter the due date.", format: "date" },
  { id: "net-amount", missing: "Enter the net amount.", format: "amount" },
  { id: "vat-amount", missing: "Enter the VAT amount.", format: "amount" },
  { id: "total-amount", missing: "Enter the total amount.", format: "amount" },
];
const fieldFor = (element) => FIELDS.find((field) => field.id === element.id);

// All text is written with textContent, so input is never treated as HTML.
function show(element, text, state = "") {
  element.textContent = text;
  element.dataset.state = state;
}

// --- Messages beside each field, linked to it with aria-describedby ---

function showFieldError(control, text) {
  byId(`${control.id}-error`).textContent = text;
  control.setAttribute("aria-invalid", "true");
}

// A hint explains why typing or a paste was refused. The value itself is unchanged.
function showFieldHint(control, text) {
  byId(`${control.id}-error`).textContent = text;
}

function clearFieldMessage(control) {
  byId(`${control.id}-error`).textContent = "";
  control.removeAttribute("aria-invalid");
}

function showCurrency() {
  const code = byId("currency").value;
  for (const unit of document.querySelectorAll("[data-currency-unit]")) unit.textContent = code;
}

// --- Blocking invalid input; the value is never changed behind the user's back ---

function valueAfterInsert(input, text) {
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? start;
  return input.value.slice(0, start) + text + input.value.slice(end);
}

// Typing is checked here. Pastes are checked in rejectInvalidPaste.
function blockInvalidTyping(event) {
  const field = fieldFor(event.target);
  if (!field?.format) return;
  const input = event.target;
  const rules = FORMATS[field.format];
  if (event.inputType === "insertFromDrop") {
    event.preventDefault(); // Where the text would land is not known here
    return showFieldHint(input, "Type or paste the value instead of dragging it.");
  }
  if (event.inputType !== "insertText" && event.inputType !== "insertReplacementText") return;
  const text = event.data ?? event.dataTransfer?.getData("text/plain") ?? "";
  if (rules.typing.test(valueAfterInsert(input, text))) return;
  event.preventDefault();
  showFieldHint(input, rules.hint);
}

function rejectInvalidPaste(event) {
  const input = event.target;
  const field = fieldFor(input);
  if (!field || !(input instanceof HTMLInputElement)) return;
  const text = event.clipboardData?.getData("text/plain") ?? "";
  const problem = pasteProblem(text, valueAfterInsert(input, text), input.maxLength, field.format);
  if (!problem) return;
  event.preventDefault();
  showFieldHint(input, problem);
}

function onFieldInput(event) {
  if (!fieldFor(event.target)) return;
  clearFieldMessage(event.target);
  if (event.target.id === "currency") showCurrency();
}

// --- Date fields: typed as text, or chosen in the browser's own date picker ---
// A click on the field, or Alt+Down, opens the picker. Typing always works.

function setUpCalendar(input) {
  const picker = byId(`${input.id}-picker`);
  if (typeof picker.showPicker !== "function") return; // Old browser: typing only
  const open = () => {
    const typed = input.value.trim();
    picker.value = isRealDate(typed) ? typed : "";
    try {
      picker.showPicker();
    } catch (error) {
      console.warn("Date picker could not open:", error); // The date can still be typed
    }
  };
  input.addEventListener("click", open);
  input.addEventListener("keydown", (event) => {
    if (!event.altKey || event.key !== "ArrowDown") return;
    event.preventDefault();
    open();
  });
  picker.addEventListener("change", () => {
    if (!isRealDate(picker.value)) return; // Picker was cleared
    input.value = picker.value; // Always YYYY-MM-DD
    clearFieldMessage(input);
    input.focus();
  });
}

// --- Submitting ---

function renderRegister() {
  const invoices = listInvoices();
  byId("register-count").textContent = invoices.length;
  byId("register-rows").replaceChildren(...invoices.map((invoice) => {
    const row = document.createElement("tr");
    const total = `${invoice.totalAmount} ${invoice.currency}`;
    for (const text of [invoice.invoiceNumber, invoice.supplierName, total, invoice.confirmation]) {
      row.insertCell().textContent = text;
    }
    return row;
  }));
}

// Basic format checks only. The business rules belong to the robot.
// Marks every field with a problem and returns those fields in screen order.
function markInvalidFields() {
  const invalid = [];
  for (const field of FIELDS) {
    const control = byId(field.id);
    const value = control.value.trim();
    const problem = value === "" ? field.missing : field.format ? formatProblem(field.format, value) : "";
    if (problem) {
      showFieldError(control, problem);
      invalid.push(control);
    } else {
      clearFieldMessage(control);
    }
  }
  return invalid;
}

function resetInvoiceForm(form) {
  form.reset();
  for (const field of FIELDS) clearFieldMessage(byId(field.id));
  showCurrency();
}

async function submitInvoice(event) {
  event.preventDefault();
  const form = event.target;
  const message = byId("submit-message");
  const button = byId("submit-invoice");
  byId("confirmation").hidden = true;
  byId("confirmation-number").textContent = "";

  const invalid = markInvalidFields();
  if (invalid.length > 0) {
    invalid[0].focus();
    const count = invalid.length === 1 ? "1 field" : `${invalid.length} fields`;
    return show(message, `Correct ${count} and submit again.`, "error");
  }
  const invoice = Object.fromEntries(
    [...new FormData(form)].map(([name, value]) => [name, value.trim()]),
  );

  button.disabled = true;
  show(message, "Submitting…");
  try {
    const confirmation = addInvoice(invoice);
    if (!(await answerArrives())) return; // Stays on "Submitting…"
    byId("confirmation-number").textContent = confirmation;
    byId("confirmation").hidden = false;
    show(message, `Invoice ${invoice.invoiceNumber} registered.`, "success");
    resetInvoiceForm(form);
    renderRegister();
  } catch (error) {
    show(message, error.message, "error");
  }
  button.disabled = false;
}

function searchInvoice(event) {
  event.preventDefault();
  const number = byId("search-number").value.trim();
  const result = byId("search-result");
  if (!number) return show(result, "Enter an invoice number.", "error");
  const invoice = findInvoice(number);
  show(result, invoice ? `Registered: ${invoice.confirmation}` : "Not registered");
}

function clearRegister() {
  clearInvoices();
  renderRegister();
  byId("confirmation").hidden = true;
  show(byId("submit-message"), "");
  show(byId("search-result"), "");
}

async function start() {
  const status = byId("page-status");
  if (!(await isAvailable())) return show(status, "Service unavailable. Try again later.", "error");
  const form = byId("invoice-form");
  form.addEventListener("submit", submitInvoice);
  form.addEventListener("beforeinput", blockInvalidTyping);
  form.addEventListener("paste", rejectInvalidPaste);
  form.addEventListener("input", onFieldInput);
  FIELDS.filter((field) => field.format === "date").forEach((field) => setUpCalendar(byId(field.id)));
  byId("search-form").addEventListener("submit", searchInvoice);
  byId("clear-register").addEventListener("click", clearRegister);
  showCurrency();
  renderRegister();
  byId("workspace").hidden = false;
  show(status, "Ready");
}

start();
