// Turns the rows of a results report into the numbers shown on the page.
import { ReportError } from "./xlsx.js";

export const STATUSES = ["Success", "Rejected", "Failed", "Not processed"];

const COLUMNS = {
  Row: "row",
  InvoiceNumber: "invoiceNumber",
  Status: "status",
  Reason: "reason",
  ConfirmationNumber: "confirmation",
  Attempts: "attempts",
  ProcessedAt: "processedAt",
};

const RULES = {
  BR01: "Empty field",
  BR02: "Supplier NUIT is not valid",
  BR03: "Invoice number used twice in the file",
  BR04: "Problem with a date",
  BR05: "Net and VAT do not match the total",
  BR06: "Currency not allowed",
  BR07: "Total outside the approved range",
};

export function parseReport(rows) {
  const [header = [], ...lines] = rows;
  const positions = Object.keys(COLUMNS).map((name) => header.indexOf(name));
  if (positions.includes(-1)) throw new ReportError("This file is not a results report from the robot.");

  const invoices = lines
    .filter((line) => line.some((value) => value !== ""))
    .map((line) => Object.fromEntries(
      Object.values(COLUMNS).map((key, index) => [key, line[positions[index]] ?? ""]),
    ));
  if (invoices.some((invoice) => !STATUSES.includes(invoice.status))) {
    throw new ReportError("The report contains an unknown status.");
  }
  return invoices;
}

const needsAttention = (invoice) => invoice.status !== "Success";

// Whole percent of the total, or null when there is nothing to divide by.
export const share = (count, total) => (total > 0 ? Math.round((count / total) * 100) : null);
export const formatShare = (value) => (value === null ? "–" : `${value}%`);
export const invoiceCount = (count) => `${count} ${count === 1 ? "invoice" : "invoices"}`;

export function countStatuses(invoices) {
  return STATUSES.map((status) => {
    const count = invoices.filter((invoice) => invoice.status === status).length;
    return { status, count, share: share(count, invoices.length) };
  });
}

const RULE_CODE = /^BR\d\d:\s*/;

// "BR01: empty field SupplierName" becomes "Empty field SupplierName".
function withoutRuleCode(text) {
  const plain = text.replace(RULE_CODE, "");
  return plain === "" ? "No reason given" : plain[0].toUpperCase() + plain.slice(1);
}

// A rejected invoice can break several rules, written as "BR01: ...; BR02: ...".
// Reasons without a rule code, such as "Already registered", stay as they are.
export function reasonForDisplay(reason) {
  if (!RULE_CODE.test(reason)) return reason;
  return reason.split("; ").map(withoutRuleCode).join("; ");
}

// Counted by rule code, so different texts of the same rule share one entry.
function reasonsOf(invoice) {
  if (!RULE_CODE.test(invoice.reason)) {
    const text = invoice.reason || "No reason given";
    return [{ key: text, text }];
  }
  return invoice.reason.split("; ").map((part) => {
    const code = RULE_CODE.test(part) ? part.slice(0, 4) : "";
    return code in RULES ? { key: code, text: RULES[code] } : { key: part, text: withoutRuleCode(part) };
  });
}

// Each reason counts once per invoice that needs attention.
export function countReasons(invoices) {
  const attention = invoices.filter(needsAttention);
  const counts = new Map();
  for (const invoice of attention) {
    for (const { key, text } of new Map(reasonsOf(invoice).map((item) => [item.key, item])).values()) {
      counts.set(key, { key, reason: text, count: (counts.get(key)?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()]
    .map((item) => ({ ...item, share: share(item.count, attention.length) }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

const hasReason = (invoice, key) => needsAttention(invoice) && reasonsOf(invoice).some((item) => item.key === key);

const TIME = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)$/;

// "2026-12-27 00:03:23" in milliseconds, or null when it is missing or not a real date and time.
function timeOf(text) {
  const parts = TIME.exec(text);
  if (!parts) return null;
  const [year, month, day, hour, minute, second] = parts.slice(1).map(Number);
  const time = Date.UTC(year, month - 1, day, hour, minute, second);
  const date = new Date(time);
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    && hour < 24 && minute < 60 && second < 60;
  return real ? time : null;
}

// Seconds since the invoice before it in the file. An invoice is left out when its time
// or the time before it is missing, not valid or later than its own: nothing is estimated.
export function timesPerInvoice(invoices) {
  return invoices.flatMap((invoice, index) => {
    const before = index > 0 ? timeOf(invoices[index - 1].processedAt) : null;
    const now = timeOf(invoice.processedAt);
    return before === null || now === null || now < before ? [] : [{ invoice, seconds: (now - before) / 1000 }];
  });
}

export function timesNote(invoices, times) {
  if (invoices.length === 0) return "No invoices.";
  const notes = ["Seconds since the invoice before it in the file. The first invoice has no previous time, so it is left out."];
  const others = invoices.length - 1 - times.length;
  if (others > 0) {
    notes.push(`${invoiceCount(others)} more left out: a ProcessedAt time is missing, not valid or earlier than the one before.`);
  }
  if (times.length === 0) notes.push("No times to show.");
  return notes.join(" ");
}

// The valid ProcessedAt values, earliest first.
function validTimes(invoices) {
  return invoices.map((invoice) => ({ text: invoice.processedAt, time: timeOf(invoice.processedAt) }))
    .filter(({ time }) => time !== null)
    .sort((a, b) => a.time - b.time);
}

export function runPeriod(invoices) {
  const times = validTimes(invoices);
  return times.length > 0 ? { first: times[0].text, last: times.at(-1).text } : null;
}

// The name the browser suggests for the PDF: the report and the day of the run.
// Characters that file systems refuse are removed.
export function printTitle(fileName, invoices) {
  const report = fileName === null ? "sample" : fileName.replace(/\.xlsx$/i, "");
  const day = runPeriod(invoices)?.first.slice(0, 10);
  return ["Invoice robot results", report, day].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]+/g, " ");
}

// Seconds from the first to the last valid ProcessedAt, or null when there is none.
export function runSeconds(invoices) {
  const times = validTimes(invoices);
  return times.length > 0 ? (times.at(-1).time - times[0].time) / 1000 : null;
}

export function registeredTimes(times) {
  return times.filter(({ invoice }) => invoice.status === "Success").map(({ seconds }) => seconds);
}

export const average = (values) => (values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

// A number and its unit are joined by a no-break space, so they never wrap apart.
export function formatSeconds(seconds) {
  if (seconds < 60) return `${Number(seconds.toFixed(1))}\u00a0s`;
  const whole = Math.round(seconds);
  const minutes = Math.floor(whole / 60);
  if (minutes < 60) return `${minutes}\u00a0min ${whole % 60}\u00a0s`;
  return `${Math.floor(minutes / 60)}\u00a0h ${minutes % 60}\u00a0min`;
}

// A selection made in a chart: { type: "status" | "reason" | "invoice", value, label }.
function matches(invoice, { type, value }) {
  if (type === "status") return invoice.status === value;
  if (type === "reason") return hasReason(invoice, value);
  return invoice === value;
}

export function selectInvoices(invoices, { attentionOnly, selection, search }) {
  const text = search.trim().toLowerCase();
  return invoices.filter((invoice) => (!attentionOnly || needsAttention(invoice))
    && (selection === null || matches(invoice, selection))
    && invoice.invoiceNumber.toLowerCase().includes(text));
}

export function describeShown(count, total, { attentionOnly, selection, search }) {
  const parts = [
    selection?.label ?? (attentionOnly ? "Needs attention" : ""),
    search.trim() === "" ? "" : `invoice number contains "${search.trim()}"`,
  ].filter(Boolean);
  return `Showing ${count} of ${total}${parts.length > 0 ? `: ${parts.join(", ")}` : ""}`;
}

const NUMERIC_COLUMNS = ["row", "attempts"];

// Empty or non-numeric values go after the numbers.
function sortValue(invoice, column) {
  if (!NUMERIC_COLUMNS.includes(column)) return column === "reason" ? reasonForDisplay(invoice.reason) : invoice[column];
  const number = Number(invoice[column]);
  return invoice[column] !== "" && Number.isFinite(number) ? number : Infinity;
}

function compare(a, b) {
  if (typeof a !== "number") return a.localeCompare(b, undefined, { numeric: true });
  return a === b ? 0 : a - b;
}

// sort is { column, descending } or null for the order of the file.
export function sortInvoices(invoices, sort) {
  if (sort === null) return invoices;
  const direction = sort.descending ? -1 : 1;
  return [...invoices].sort((a, b) => direction * compare(sortValue(a, sort.column), sortValue(b, sort.column)));
}
