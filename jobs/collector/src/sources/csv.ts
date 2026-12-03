import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { parse } from "csv-parse/sync";
import { mapHeaders, toRawRow, type RawRow } from "./fields.ts";

/** The yearly CSVs from data.seoul.go.kr may be UTF-8 (with or without BOM) or CP949/EUC-KR. */
export function decodeCsv(buf: Buffer): { text: string; encoding: string } {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: buf.subarray(3).toString("utf8"), encoding: "utf-8-bom" };
  }
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(buf), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("euc-kr").decode(buf), encoding: "euc-kr" };
  }
}

export interface CsvReadResult {
  file: string;
  encoding: string;
  headers: string[];
  unknownHeaders: string[];
  rows: RawRow[];
}

/** Read one File-service CSV into RawRows. Throws if a required column cannot be identified. */
export async function readCsv(path: string): Promise<CsvReadResult> {
  const { text, encoding } = decodeCsv(await readFile(path));
  const records = parse(text, {
    columns: true,
    skip_empty_lines: true,
    relax_column_count: true,
    relax_quotes: true,
    trim: true,
  }) as Record<string, string>[];
  const headers = records[0] ? Object.keys(records[0]) : [];
  const { mapping, unknown, missingRequired } = mapHeaders(headers);
  if (missingRequired.length > 0) {
    throw new Error(
      `${basename(path)}: unmapped required field(s) ${missingRequired.join(", ")}. ` +
        `Headers: ${headers.join(" | ")} (add them to FIELD_ALIASES in sources/fields.ts)`,
    );
  }
  return {
    file: basename(path),
    encoding,
    headers,
    unknownHeaders: unknown,
    rows: records.map((r) => toRawRow(r, mapping)),
  };
}
