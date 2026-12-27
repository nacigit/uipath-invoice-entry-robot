import { readSheet, ReportError } from "./xlsx.js";
import {
  average, countReasons, countStatuses, describeShown, formatSeconds, formatShare, parseReport,
  printTitle, reasonForDisplay, registeredTimes, runPeriod, runSeconds, selectInvoices, sortInvoices, timesNote, timesPerInvoice,
} from "./report.js";
import {
  colorKey, drawReasonChart, drawStatusChart, drawTimeChart, element, markOf, showSelection,
} from "./charts.js";

const SAMPLE_REPORT = "../sample-output/results.xlsx";
const MAX_FILE_BYTES = 2_000_000;

const byId = (id) => document.getElementById(id);
const PAGE_TITLE = document.title;
let invoices = [];
let times = [];
let selection = null; // What was chosen in a chart, or null
let sort = null; // { column, descending }, or null for the order of the file
let timeChartWidth = 0;
let pdfTitle = PAGE_TITLE;

function showStatus(message, state = "") {
  byId("page-status").textContent = message;
  byId("page-status").dataset.state = state;
}

function showRunInfo(source) {
  const run = runPeriod(invoices);
  const period = run === null ? "" : ` First invoice: ${run.first}. Last invoice: ${run.last}.`;
  byId("run-info").textContent = `${source}.${period}`;
}

function tile(label, value, detail = "", status = "") {
  return element("div", {},
    element("dt", {}, ...(status ? [colorKey(status)] : []), label),
    element("dd", { text: value }, element("small", { text: detail })));
}

function averageDetail(registeredCount, timedCount) {
  if (registeredCount === 0) return " No registered invoices";
  return timedCount === 0 ? " No valid times" : ` from ${timedCount}`;
}

function showTotals(counts) {
  const [success, ...others] = counts;
  const run = runSeconds(invoices);
  const registered = registeredTimes(times);
  const perInvoice = average(registered);
  byId("totals").replaceChildren(
    tile("Invoices", String(invoices.length)),
    tile("Success rate", formatShare(success.share), ` ${success.count} of ${invoices.length}`, success.status),
    ...others.map(({ status, count, share }) => tile(status, String(count), ` ${formatShare(share)}`, status)),
    tile("Run time", run === null ? "–" : formatSeconds(run), run === null ? " No valid times" : ""),
    tile("Average time per registered invoice", perInvoice === null ? "–" : formatSeconds(perInvoice),
      averageDetail(success.count, registered.length)),
  );
}

function showCharts() {
  const counts = countStatuses(invoices);
  showTotals(counts);
  drawStatusChart(byId("status-chart"), byId("status-legend"), counts, invoices.length);
  drawReasonChart(byId("reasons"), countReasons(invoices));
  byId("times-note").textContent = timesNote(invoices, times);
  drawTimes();
}

function drawTimes() {
  timeChartWidth = byId("time-chart").clientWidth;
  drawTimeChart(byId("time-chart"), byId("time-legend"), times);
  showSelection(byId("report"), selection);
}

function showSortOrder() {
  for (const button of byId("invoices-head").querySelectorAll("button[data-column]")) {
    const header = button.parentElement;
    if (sort?.column === button.dataset.column) header.setAttribute("aria-sort", sort.descending ? "descending" : "ascending");
    else header.removeAttribute("aria-sort");
  }
}

function showInvoices() {
  const choice = { attentionOnly: byId("filter").value === "attention", selection, search: byId("search").value };
  const shown = sortInvoices(selectInvoices(invoices, choice), sort);
  byId("invoices").replaceChildren(...shown.map((invoice) => element("tr", {},
    element("td", { text: invoice.row }),
    element("td", { text: invoice.invoiceNumber }),
    element("td", {}, element("span", { className: "status" }, colorKey(invoice.status), invoice.status)),
    element("td", { text: reasonForDisplay(invoice.reason) }),
    element("td", { text: invoice.confirmation }),
    element("td", { text: invoice.attempts }))));
  byId("no-invoices").hidden = shown.length > 0;
  byId("table-summary").textContent = describeShown(shown.length, invoices.length, choice);
  byId("clear-filter").disabled = selection === null && choice.search.trim() === "";
  showSortOrder();
}

// Choosing the same element again clears it. A chart selection looks at all invoices.
function select(choice) {
  const same = selection?.type === choice.type && selection.value === choice.value;
  selection = same ? null : choice;
  if (selection !== null) byId("filter").value = "all";
  showSelection(byId("report"), selection);
  showInvoices();
}

function clearFilter() {
  selection = null;
  byId("search").value = "";
  showSelection(byId("report"), selection);
  showInvoices();
}

function showTooltip(tip, x, y) {
  const tooltip = byId("tooltip");
  tooltip.textContent = tip.join("\n");
  tooltip.hidden = false;
  const above = y - tooltip.offsetHeight - 12;
  tooltip.style.left = `${Math.max(8, Math.min(x + 12, window.innerWidth - tooltip.offsetWidth - 8))}px`;
  tooltip.style.top = `${above < 8 ? y + 16 : above}px`;
}

const hideTooltip = () => { byId("tooltip").hidden = true; };

function resetView() {
  selection = null;
  sort = null;
  byId("filter").value = "attention";
  byId("search").value = "";
  hideTooltip();
}

// Only an opened file is named; the sample report has no note.
function showSourceNote(text) {
  byId("source-note").textContent = text ?? "";
  byId("source-note").hidden = text === null;
}

async function showReport(buffer, source, fileName = null) {
  invoices = parseReport(await readSheet(buffer, "Results"));
  times = timesPerInvoice(invoices);
  resetView();
  byId("report").hidden = false; // Shown first, so the time chart can measure its width
  showSourceNote(fileName === null ? null : `Showing ${fileName}. The file stays in your browser.`);
  pdfTitle = printTitle(fileName, invoices);
  showRunInfo(source);
  showCharts();
  showInvoices();
  byId("export-pdf").disabled = false;
  showStatus(invoices.length === 0 ? "This report has no invoices." : "");
}

// An old report is never left on the page next to an error about a new one.
function showProblem(error) {
  if (!(error instanceof ReportError)) console.error(error);
  byId("report").hidden = true;
  byId("source-note").hidden = true;
  byId("export-pdf").disabled = true;
  showStatus(error instanceof ReportError ? error.message : "The report could not be read.", "error");
}

async function openSample() {
  const response = await fetch(SAMPLE_REPORT);
  if (!response.ok) throw new ReportError("The sample report was not found. Use Open another report.");
  await showReport(await response.arrayBuffer(), "Sample report");
}

async function openFile(event) {
  const [file] = event.target.files;
  event.target.value = ""; // Lets the same file be opened again
  if (!file) return;
  try {
    if (file.size > MAX_FILE_BYTES) throw new ReportError("The file is too large for a results report.");
    await showReport(await file.arrayBuffer(), file.name, file.name);
  } catch (error) {
    showProblem(error);
  }
}

function sortBy(event) {
  const column = event.target.closest("button[data-column]")?.dataset.column;
  if (!column) return;
  sort = { column, descending: sort?.column === column && !sort.descending };
  showInvoices();
}

function chooseMark(event) {
  const mark = markOf(event.target);
  if (mark) select(mark.selection);
}

// SVG columns are not buttons, so Enter and Space are handled here.
function chooseMarkByKey(event) {
  if (!(event.target instanceof SVGElement) || (event.key !== "Enter" && event.key !== " ")) return;
  const mark = markOf(event.target);
  if (!mark) return;
  event.preventDefault();
  select(mark.selection);
}

function tooltipAtPointer(event) {
  const mark = markOf(event.target);
  if (mark) showTooltip(mark.tip, event.clientX, event.clientY);
}

function tooltipAtFocus(event) {
  const mark = markOf(event.target);
  if (!mark) return;
  const box = event.target.getBoundingClientRect();
  showTooltip(mark.tip, box.left + box.width / 2, box.top);
}

const report = byId("report");
report.addEventListener("click", chooseMark);
report.addEventListener("keydown", chooseMarkByKey);
report.addEventListener("pointerover", tooltipAtPointer);
report.addEventListener("pointermove", tooltipAtPointer);
// After a tap the tooltip stays until the next tap elsewhere.
report.addEventListener("pointerout", (event) => { if (event.pointerType !== "touch") hideTooltip(); });
report.addEventListener("focusin", tooltipAtFocus);
report.addEventListener("focusout", hideTooltip);
document.addEventListener("pointerdown", (event) => { if (!markOf(event.target)) hideTooltip(); });
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  hideTooltip();
  clearFilter();
});
new ResizeObserver(() => {
  if (byId("time-chart").clientWidth !== timeChartWidth) drawTimes();
}).observe(byId("time-chart"));

byId("report-file").addEventListener("change", openFile);
byId("filter").addEventListener("change", () => {
  selection = null;
  showSelection(report, selection);
  showInvoices();
});
byId("search").addEventListener("input", showInvoices);
byId("clear-filter").addEventListener("click", clearFilter);
byId("invoices-head").addEventListener("click", sortBy);
byId("export-pdf").addEventListener("click", () => window.print());
// The browser names the PDF after the page title, so it names the report while printing.
window.addEventListener("beforeprint", () => { document.title = pdfTitle; });
window.addEventListener("afterprint", () => { document.title = PAGE_TITLE; });
openSample().catch(showProblem);
