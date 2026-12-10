import { textForDisk, type DocumentState } from "./documentState";
import type { Eol } from "./eol";

export function documentStats(doc: DocumentState): { length: number; lines: number } {
  return {
    length: textForDisk(doc).length,
    lines: countNewlines(doc.text, doc.text.length) + 1,
  };
}

/** text는 LF 기준, offset은 0부터. 결과는 모두 1부터 센다. */
export function cursorInfo(
  text: string,
  offset: number,
  eol: Eol,
): { line: number; column: number; position: number } {
  const newlines = countNewlines(text, offset);
  const lineStart = offset === 0 ? 0 : text.lastIndexOf("\n", offset - 1) + 1;
  return {
    line: newlines + 1,
    column: offset - lineStart + 1,
    position: offset + newlines * (eol.length - 1) + 1,
  };
}

export function eolLabel(eol: Eol): string {
  return eol === "\r\n" ? "Windows (CR LF)" : "Unix (LF)";
}

export function encodingLabel(bom: boolean): string {
  return bom ? "UTF-8 BOM" : "UTF-8";
}

const countFormat = new Intl.NumberFormat("ko-KR");

export function formatCount(n: number): string {
  return countFormat.format(n);
}

function countNewlines(text: string, end: number): number {
  let count = 0;
  let at = text.indexOf("\n");
  while (at !== -1 && at < end) {
    count++;
    at = text.indexOf("\n", at + 1);
  }
  return count;
}
