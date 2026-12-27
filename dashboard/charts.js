// Draws the charts as SVG. Report text is always set with textContent.
import { formatSeconds, formatShare, invoiceCount, STATUSES } from "./report.js";

const SVG = "http://www.w3.org/2000/svg";
const marks = new WeakMap(); // Chart element -> { selection, tip }

// Text is always set with textContent, so a report can never add HTML to the page.
export function element(tag, { text, ...properties } = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  if (text !== undefined) node.textContent = text;
  node.append(...children);
  return node;
}

function svg(tag, attributes = {}, text = undefined) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

export function colorKey(status) {
  const key = element("span", { className: "key" });
  key.dataset.status = status;
  return key;
}

// A chart element that shows a tooltip and filters the table when chosen.
function asMark(node, selection, tip) {
  node.classList.add("mark");
  node.setAttribute("aria-label", tip.join(", "));
  marks.set(node, { selection, tip });
  return node;
}

export const markOf = (node) => marks.get(node.closest?.(".mark"));

export function showSelection(root, selection) {
  for (const node of root.querySelectorAll(".mark")) {
    const own = marks.get(node).selection;
    const chosen = selection !== null && own.type === selection.type && own.value === selection.value;
    node.classList.toggle("faded", selection !== null && !chosen);
    node.setAttribute("aria-pressed", String(chosen));
  }
}

const statusSelection = (status) => ({ type: "status", value: status, label: status });
const statusTip = ({ status, count, share }) => [status, `${invoiceCount(count)}, ${formatShare(share)}`];

const CENTER = 100;
const RADIUS = 80;

function pointAt(angle) {
  return `${CENTER + RADIUS * Math.sin(angle)} ${CENTER - RADIUS * Math.cos(angle)}`;
}

// A whole ring is drawn as two half arcs, because one arc cannot start and end at the same point.
function arcPath(start, end) {
  const arc = (to, large) => `A ${RADIUS} ${RADIUS} 0 ${large} 1 ${pointAt(to)}`;
  if (end - start >= 2 * Math.PI) return `M ${pointAt(0)} ${arc(Math.PI, 1)} ${arc(2 * Math.PI, 1)}`;
  return `M ${pointAt(start)} ${arc(end, end - start > Math.PI ? 1 : 0)}`;
}

function donutSlices(counts, total) {
  const parts = counts.filter(({ count }) => count > 0);
  let start = 0;
  return parts.map((part) => {
    const end = start + (part.count / total) * 2 * Math.PI;
    const gap = parts.length > 1 ? Math.min(0.02, (end - start) / 3) : 0;
    const slice = svg("path", { class: "slice", d: arcPath(start + gap, end - gap), "data-status": part.status });
    start = end;
    return asMark(slice, statusSelection(part.status), statusTip(part));
  });
}

// The legend holds the same choices as the slices, as buttons for the keyboard and screen readers.
export function drawStatusChart(chart, legend, counts, total) {
  const ring = svg("svg", { viewBox: "0 0 200 200", class: "donut", "aria-hidden": "true" });
  ring.append(
    svg("circle", { class: "track", cx: CENTER, cy: CENTER, r: RADIUS }),
    ...donutSlices(counts, total),
    svg("text", { class: "donut-total", x: CENTER, y: CENTER + 6 }, String(total)),
    svg("text", { class: "donut-label", x: CENTER, y: CENTER + 28 }, total === 1 ? "invoice" : "invoices"),
  );
  chart.replaceChildren(ring);
  legend.replaceChildren(...counts.map((part) => element("li", {}, asMark(
    element("button", { type: "button", className: "legend-item", disabled: part.count === 0 },
      colorKey(part.status),
      element("span", { text: part.status }),
      element("span", { className: "amount", text: `${part.count} · ${formatShare(part.share)}` })),
    statusSelection(part.status), statusTip(part)))));
}

export function drawReasonChart(list, reasons) {
  const highest = reasons[0]?.count ?? 1;
  list.replaceChildren(...reasons.map(({ key, reason, count, share }) => {
    const bar = svg("svg", { class: "bar", "aria-hidden": "true" });
    bar.append(svg("rect", { height: "100%", width: `${(count / highest) * 100}%`, rx: 3 }));
    const tip = [reason, `${invoiceCount(count)}, ${formatShare(share)} of those that need attention`];
    return element("li", {}, asMark(
      element("button", { type: "button", className: "reason-item" },
        element("span", { className: "reason-text", text: reason }),
        element("span", { className: "bar-line" }, bar, element("span", { text: count }))),
      { type: "reason", value: key, label: reason }, tip));
  }));
  if (reasons.length === 0) list.append(element("li", { className: "note", text: "None." }));
}

const HEIGHT = 230;
const PLOT = { top: 22, right: 8, bottom: 42, left: 44 };
const MAX_COLUMN_WIDTH = 40;

// 1, 2 or 5 times a power of ten, so that about four steps reach the highest value.
function tickStep(highest) {
  if (highest <= 0) return 1;
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((factor) => factor * power).find((step) => step >= rough);
}

function secondsAxis(chart, top, width, y) {
  const step = tickStep(top);
  for (let value = 0; value <= top + step / 2; value += step) {
    chart.append(
      svg("line", { class: "grid", x1: PLOT.left, x2: width - PLOT.right, y1: y(value), y2: y(value) }),
      svg("text", { class: "tick", x: PLOT.left - 6, y: y(value) + 4, "text-anchor": "end" }, String(Number(value.toFixed(2)))),
    );
  }
  chart.append(svg("text", { class: "axis-title", x: 0, y: 12 }, "Seconds"));
}

function timeColumn(item, x, y, width, bottom) {
  const { invoice, seconds } = item;
  const height = Math.max(bottom - y(seconds), 2); // A column of 0 seconds stays visible
  const column = svg("rect", {
    class: "column", x, y: bottom - height, width, height, "data-status": invoice.status, tabindex: 0, role: "button",
  });
  const name = invoice.invoiceNumber || "No invoice number";
  const tip = [name, `Row ${invoice.row}`, invoice.status, formatSeconds(seconds)];
  return asMark(column, { type: "invoice", value: invoice, label: `${name}, row ${invoice.row}` }, tip);
}

export function drawTimeChart(container, legend, times) {
  if (times.length === 0) {
    container.replaceChildren();
    legend.replaceChildren();
    return;
  }
  const width = Math.max(container.clientWidth, 280);
  const bottom = HEIGHT - PLOT.bottom;
  const highest = Math.max(...times.map(({ seconds }) => seconds));
  const step = tickStep(highest);
  const top = Math.max(step, Math.ceil(highest / step) * step);
  const y = (seconds) => bottom - (seconds / top) * (bottom - PLOT.top);
  const band = (width - PLOT.left - PLOT.right) / times.length;
  const labelEvery = Math.ceil(28 / band);

  const chart = svg("svg", { width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, role: "group", "aria-label": "Time per invoice in seconds" });
  secondsAxis(chart, top, width, y);
  times.forEach((item, index) => {
    const x = PLOT.left + index * band;
    const columnWidth = Math.min(Math.max(band * 0.7, 1), MAX_COLUMN_WIDTH);
    chart.append(timeColumn(item, x + (band - columnWidth) / 2, y, columnWidth, bottom));
    if (index % labelEvery === 0) {
      chart.append(svg("text", { class: "tick", x: x + band / 2, y: bottom + 16, "text-anchor": "middle" }, String(item.invoice.row)));
    }
  });
  chart.append(
    svg("line", { class: "axis-line", x1: PLOT.left, x2: width - PLOT.right, y1: bottom, y2: bottom }),
    svg("text", { class: "axis-title", x: PLOT.left + (width - PLOT.left - PLOT.right) / 2, y: HEIGHT - 4, "text-anchor": "middle" }, "Row in the file"),
  );
  container.replaceChildren(chart);
  const shown = STATUSES.filter((status) => times.some(({ invoice }) => invoice.status === status));
  legend.replaceChildren(...shown.map((status) => element("li", {}, colorKey(status), status)));
}
