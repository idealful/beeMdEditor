/** Windows 경로를 다루는 순수 함수들. */

export function fileName(path: string): string {
  return path.slice(lastSeparator(path) + 1);
}

export function dirName(path: string): string {
  const dir = path.slice(0, lastSeparator(path));
  return /^[a-z]:$/i.test(dir) ? `${dir}\\` : dir;
}

/**
 * 문서 안의 상대 경로를 절대 경로로 바꾼다.
 * 웹 주소, #제목, 절대 경로처럼 상대 경로가 아닌 것은 null.
 */
export function resolveRelative(baseDir: string, href: string): string | null {
  const isAbsolute = /^([a-z][a-z0-9+.-]*:|[\\/])/i.test(href);
  const relative = href.replace(/[?#].*$/s, "");
  if (isAbsolute || relative === "") return null;

  const { root, rest } = splitRoot(baseDir);
  const segments = rest.split("\\").filter(Boolean);
  for (const segment of decodePercent(relative).split(/[\\/]/)) {
    if (segment === "..") segments.pop();
    else if (segment !== "" && segment !== ".") segments.push(segment);
  }
  return [root, ...segments].join("\\");
}

function lastSeparator(path: string): number {
  return Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
}

/** `C:` 또는 `\\서버\공유`를 떼어낸다. `..`이 이 위로 올라가지 못한다. */
function splitRoot(dir: string): { root: string; rest: string } {
  const normalized = dir.replaceAll("/", "\\");
  const root = /^(\\\\[^\\]+\\[^\\]+|[a-z]:)/i.exec(normalized)?.[0] ?? "";
  return { root, rest: normalized.slice(root.length) };
}

export function decodePercent(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text; // "100%.png"처럼 인코딩이 아닌 %가 든 이름
  }
}
