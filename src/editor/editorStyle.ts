import { useMemo, useSyncExternalStore, type CSSProperties } from "react";

/** null이면 앱 기본 색 */
export interface StyleColors {
  text: string | null;
  background: string | null;
}

export interface EditorStyle {
  /** 한쪽에 맞춘 색은 반대쪽에서 읽기 어려워서, 색만 라이트/다크를 따로 둔다. */
  light: StyleColors;
  dark: StyleColors;
  /** null이면 앱 기본 글꼴 */
  font: string | null;
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

export const DEFAULT_STYLE: EditorStyle = {
  light: { text: null, background: null },
  dark: { text: null, background: null },
  font: null,
  size: 14,
  bold: false,
  italic: false,
  underline: false,
};

export const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 32];

const STORAGE_KEY = "editorStyle";
const CHANGED = "editorstylechange";

export function loadEditorStyle(): EditorStyle {
  return parse(localStorage.getItem(STORAGE_KEY));
}

export function saveEditorStyle(style: EditorStyle): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(style));
  window.dispatchEvent(new Event(CHANGED));
}

/** 지금 스타일. 어느 창에서 바꾸든 열린 창 전부에 적용된다. */
export function useEditorStyle(): EditorStyle {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(STORAGE_KEY));
  return useMemo(() => parse(raw), [raw]);
}

/** editorTheme.ts가 쓰는 CSS 변수. 값이 없으면 앱 기본값이 쓰인다. */
export function styleVariables(
  style: EditorStyle,
  dark: boolean,
): CSSProperties & Record<`--${string}`, string | undefined> {
  const { text, background } = dark ? style.dark : style.light;
  // 글꼴이 없는 PC에서는 기본 글꼴로 넘어간다.
  const font = style.font === null ? undefined : `${JSON.stringify(style.font)}, var(--font-mono)`;
  return {
    "--editor-text": text ?? undefined,
    "--editor-bg": background ?? undefined,
    "--editor-font": font,
    "--editor-size": `${style.size}px`,
    "--editor-weight": style.bold ? "bold" : undefined,
    "--editor-slant": style.italic ? "italic" : undefined,
    "--editor-decoration": style.underline ? "underline" : undefined,
  };
}

// 같은 창의 변경은 CHANGED로, 다른 창의 변경은 브라우저가 storage로 알려준다.
function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function parse(raw: string | null): EditorStyle {
  const saved = toRecord(tryParseJson(raw));
  return {
    light: parseColors(saved.light),
    dark: parseColors(saved.dark),
    font: typeof saved.font === "string" ? saved.font : DEFAULT_STYLE.font,
    size: FONT_SIZES.includes(saved.size as number) ? (saved.size as number) : DEFAULT_STYLE.size,
    bold: saved.bold === true,
    italic: saved.italic === true,
    underline: saved.underline === true,
  };
}

function parseColors(value: unknown): StyleColors {
  const { text, background } = toRecord(value);
  return { text: parseColor(text), background: parseColor(background) };
}

function parseColor(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function tryParseJson(raw: string | null): unknown {
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
}
