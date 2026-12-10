import { decodePercent, resolveRelative } from "../file/paths";

export type LinkAction =
  | { kind: "external"; url: string }
  | { kind: "anchor"; id: string }
  | { kind: "file"; path: string }
  | { kind: "ignore" };

/** 미리보기에서 누른 링크를 어떻게 처리할지 정한다. 모르는 것은 무시한다. */
export function classifyLink(href: string | null, baseDir: string | null): LinkAction {
  if (!href) return { kind: "ignore" };
  if (/^https?:\/\//i.test(href)) return { kind: "external", url: href };
  if (href.startsWith("#")) return { kind: "anchor", id: decodePercent(href.slice(1)) };

  const path = baseDir === null ? null : resolveRelative(baseDir, href);
  if (path !== null && /\.(md|markdown)$/i.test(path)) return { kind: "file", path };
  return { kind: "ignore" };
}
