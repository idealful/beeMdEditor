import type { DocumentState } from "./file/documentState";
import {
  cursorInfo,
  documentStats,
  encodingLabel,
  eolLabel,
  formatCount,
} from "./file/statusInfo";

interface StatusBarProps {
  doc: DocumentState;
  cursorOffset: number;
}

export function StatusBar({ doc, cursorOffset }: StatusBarProps) {
  const stats = documentStats(doc);
  const cursor = cursorInfo(doc.text, cursorOffset, doc.eol);
  return (
    <footer className="status-bar">
      <div>
        <span>길이: {formatCount(stats.length)}</span>
        <span>줄: {formatCount(stats.lines)}</span>
      </div>
      <div>
        <span>줄: {formatCount(cursor.line)}</span>
        <span>열: {formatCount(cursor.column)}</span>
        <span>위치: {formatCount(cursor.position)}</span>
      </div>
      <div>{eolLabel(doc.eol)}</div>
      <div>{encodingLabel(doc.bom)}</div>
    </footer>
  );
}
