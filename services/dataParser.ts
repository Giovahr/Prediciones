
import * as XLSX from "xlsx";

function detectSeparator(line: string): string {
  const candidates = [",", ";", "\t", "|"];
  let best = ",";
  let bestCount = 0;
  for (const sep of candidates) {
    const c = (line.match(new RegExp(`\\${sep}`, "g")) || []).length;
    if (c > bestCount) {
      best = sep;
      bestCount = c;
    }
  }
  return best;
}

export function parseDelimited(content: string): any[] {
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
  if (lines.length < 2) throw new Error("File has no readable content.");
  const sep = detectSeparator(lines[0]);
  const headers = lines[0].split(sep).map((h) => h.trim());
  return lines.slice(1).map((l) => {
    const parts = l.split(sep);
    const obj: { [key: string]: string } = {};
    headers.forEach((h, i) => (obj[h] = (parts[i] ?? "").trim()));
    return obj;
  });
}

export async function parseExcel(file: File): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: "array" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sheet, { defval: "" });
        resolve(json);
      } catch {
        reject(new Error("Error reading Excel file."));
      }
    };
    reader.onerror = () => reject(new Error("Could not read Excel file."));
    reader.readAsArrayBuffer(file);
  });
}

export function toNumeric(rows: any[]): { data: any[]; numericColumns: string[] } {
  if (!rows || rows.length === 0) {
      return { data: [], numericColumns: [] };
  }
  const allCols = Object.keys(rows[0] || {});
  const numericColumns = allCols.filter((c) => rows.some((r) => r[c] != null && !isNaN(parseFloat(String(r[c]).replace(",","."))))));

  const data = rows.map((r) => {
    const o: { [key: string]: number } = {};
    numericColumns.forEach((c) => {
      const n = parseFloat(String(r[c]).replace(",", "."));
      if (!isNaN(n)) o[c] = n;
    });
    return o;
  }).filter(row => Object.keys(row).length > 0);

  return { data, numericColumns };
}
