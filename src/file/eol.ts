export type Eol = "\r\n" | "\n";

/** 첫 줄바꿈으로 종류를 정한다. 줄바꿈이 없으면 LF. */
export function detectEol(text: string): Eol {
  return /\r?\n/.exec(text)?.[0] === "\r\n" ? "\r\n" : "\n";
}

/** 편집기는 줄바꿈을 항상 LF로 다룬다. */
export function toLf(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

export function withEol(text: string, eol: Eol): string {
  return eol === "\n" ? text : text.replaceAll("\n", eol);
}
