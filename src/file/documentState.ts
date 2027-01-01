import { detectEol, toLf, withEol, type Eol } from "./eol";
import { fileName } from "./paths";

export interface DocumentState {
  /** 아직 저장한 적 없는 새 문서면 null */
  path: string | null;
  /** 마지막으로 열거나 저장했을 때의 내용 (LF) */
  savedText: string;
  /** 지금 편집 중인 내용 (LF) */
  text: string;
  eol: Eol;
  bom: boolean;
  /** 마지막으로 읽거나 쓴 디스크 내용의 지문. 저장하기 전에 밖에서 바뀌었는지 볼 때 쓴다. */
  version: string | null;
}

/** 디스크에서 읽은 그대로의 파일 */
export interface TextFile {
  text: string;
  bom: boolean;
  version: string;
}

export function newDocument(): DocumentState {
  return { path: null, savedText: "", text: "", eol: "\n", bom: false, version: null };
}

export function loadedDocument(path: string, file: TextFile): DocumentState {
  const text = toLf(file.text);
  const { bom, version } = file;
  return { path, savedText: text, text, eol: detectEol(file.text), bom, version };
}

export function isDirty(doc: DocumentState): boolean {
  return doc.text !== doc.savedText;
}

export function windowTitle(doc: DocumentState): string {
  return `beeMdEditor - ${documentTitle(doc)}`;
}

/** 파일 이름. 저장 안 한 글이 있으면 ●가 붙는다. */
export function documentTitle(doc: DocumentState): string {
  const name = doc.path === null ? "제목 없음" : fileName(doc.path);
  return `${name}${isDirty(doc) ? " ●" : ""}`;
}

export function textForDisk(doc: DocumentState): string {
  return withEol(doc.text, doc.eol);
}

/** 저장 결과를 지금 문서에 반영한다. 저장하는 사이에 더 입력한 글은 그대로 남는다. */
export function markSaved(current: DocumentState, saved: DocumentState): DocumentState {
  const { path, savedText, version } = saved;
  return { ...current, path, savedText, version };
}
