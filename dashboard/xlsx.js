// Reads one sheet of an .xlsx file in the browser, without a library.
// An .xlsx file is a ZIP archive that holds XML files.

const MAX_PART_BYTES = 10_000_000; // Protects against archives that expand hugely
const END_RECORD = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const STORED = 0;
const DEFLATED = 8;

export class ReportError extends Error {}

function listParts(buffer) {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== END_RECORD) end -= 1;
  if (end < 0) throw new ReportError("This is not an Excel file (.xlsx).");

  const parts = new Map();
  let position = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    if (view.getUint32(position, true) !== DIRECTORY_ENTRY) throw new ReportError("The Excel file is damaged.");
    const nameLength = view.getUint16(position + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, position + 46, nameLength));
    parts.set(name, {
      method: view.getUint16(position + 10, true),
      size: view.getUint32(position + 20, true),
      header: view.getUint32(position + 42, true),
    });
    position += 46 + nameLength + view.getUint16(position + 30, true) + view.getUint16(position + 32, true);
  }
  return parts;
}

async function readPart(buffer, part) {
  const view = new DataView(buffer);
  const start = part.header + 30 + view.getUint16(part.header + 26, true) + view.getUint16(part.header + 28, true);
  let stream = new Blob([new Uint8Array(buffer, start, part.size)]).stream();
  if (part.method === DEFLATED) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
  else if (part.method !== STORED) throw new ReportError("The Excel file uses an unknown compression.");

  const decoder = new TextDecoder();
  const reader = stream.getReader();
  let text = "";
  let bytes = 0;
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    bytes += chunk.value.length;
    if (bytes > MAX_PART_BYTES) {
      await reader.cancel();
      throw new ReportError("The Excel file is too large.");
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return text + decoder.decode();
}

const elements = (parent, name) => [...parent.getElementsByTagNameNS("*", name)];
const joinText = (parent) => elements(parent, "t").map((item) => item.textContent).join("");

function columnIndex(reference) {
  let index = 0;
  for (const letter of reference.replace(/\d+$/, "")) index = index * 26 + letter.charCodeAt(0) - 64;
  return index - 1;
}

function cellText(cell, sharedStrings) {
  const type = cell.getAttribute("t");
  if (type === "inlineStr") return joinText(cell);
  const value = elements(cell, "v")[0]?.textContent ?? "";
  return type === "s" ? sharedStrings[Number(value)] ?? "" : value;
}

// Returns the rows of the sheet as arrays of text.
export async function readSheet(buffer, sheetName) {
  const parts = listParts(buffer);
  const readXml = async (name) => {
    if (!parts.has(name)) throw new ReportError("The Excel file is incomplete.");
    return new DOMParser().parseFromString(await readPart(buffer, parts.get(name)), "application/xml");
  };

  const sheet = elements(await readXml("xl/workbook.xml"), "sheet")
    .find((item) => item.getAttribute("name") === sheetName);
  if (!sheet) throw new ReportError(`The file has no "${sheetName}" sheet.`);
  const sheetId = [...sheet.attributes].find((item) => item.localName === "id" && item.prefix)?.value;
  const target = elements(await readXml("xl/_rels/workbook.xml.rels"), "Relationship")
    .find((item) => item.getAttribute("Id") === sheetId)?.getAttribute("Target") ?? "";
  const sheetPath = target.startsWith("/") ? target.slice(1) : `xl/${target}`;

  const sharedStrings = parts.has("xl/sharedStrings.xml")
    ? elements(await readXml("xl/sharedStrings.xml"), "si").map(joinText)
    : [];

  return elements(await readXml(sheetPath), "row").map((row) => {
    const values = [];
    for (const cell of elements(row, "c")) {
      values[columnIndex(cell.getAttribute("r") ?? "A1")] = cellText(cell, sharedStrings);
    }
    return Array.from(values, (value) => value ?? "");
  });
}
