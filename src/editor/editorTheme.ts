import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { EditorView } from "@codemirror/view";

// 설정 > 스타일에서 고른 값(editorStyle.ts). 고르지 않았으면 앱 기본값.
const TEXT = "var(--editor-text, var(--text))";
const BACKGROUND = "var(--editor-bg, var(--bg))";

/** 색은 App.css의 변수를 쓴다. 라이트/다크 전환이 저절로 따라온다. */
export const editorTheme = [
  EditorView.theme({
    "&": { height: "100%", color: TEXT, backgroundColor: BACKGROUND },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      fontFamily: "var(--editor-font, var(--font-mono))",
      fontSize: "var(--editor-size, 14px)",
      lineHeight: "1.6",
    },
    ".cm-content": {
      caretColor: TEXT,
      fontWeight: "var(--editor-weight, normal)",
      fontStyle: "var(--editor-slant, normal)",
      textDecoration: "var(--editor-decoration, none)",
    },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: TEXT },
    ".cm-gutters": {
      color: "var(--text-dim)",
      backgroundColor: BACKGROUND,
      border: "none",
    },
    ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "var(--active-line)" },
    ".cm-activeLineGutter": { color: TEXT },
    "& > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground":
      { backgroundColor: "var(--selection)" },
    ".cm-selectionMatch": { backgroundColor: "var(--match)" },
    ".cm-searchMatch": { backgroundColor: "var(--match)" },
    ".cm-searchMatch-selected": { outline: "1px solid var(--accent)" },
    ".cm-foldPlaceholder": {
      color: "var(--text-dim)",
      backgroundColor: "var(--surface)",
      borderColor: "var(--border)",
    },
    ".cm-panels": {
      color: "var(--text)",
      backgroundColor: "var(--surface)",
      fontFamily: "var(--font-ui)",
    },
    ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--border)" },
    ".cm-textfield": { backgroundColor: "var(--bg)", border: "1px solid var(--border)" },
    ".cm-button": {
      color: "var(--text)",
      backgroundImage: "none",
      backgroundColor: "var(--bg)",
      border: "1px solid var(--border)",
    },
    ".cm-panel button[name=close]": { color: "var(--text)" },
  }),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: tags.heading, color: "var(--accent)", fontWeight: "bold" },
      { tag: tags.strong, fontWeight: "bold" },
      { tag: tags.emphasis, fontStyle: "italic" },
      { tag: tags.strikethrough, textDecoration: "line-through" },
      { tag: [tags.link, tags.url], color: "var(--link)" },
      { tag: tags.monospace, color: "var(--code)" },
      { tag: [tags.quote, tags.comment], color: "var(--text-dim)" },
      { tag: [tags.processingInstruction, tags.contentSeparator], color: "var(--text-dim)" },
      { tag: [tags.keyword, tags.tagName], color: "var(--syntax-keyword)" },
      { tag: [tags.string, tags.special(tags.string)], color: "var(--syntax-string)" },
      { tag: [tags.number, tags.bool, tags.null, tags.atom], color: "var(--syntax-number)" },
      { tag: [tags.typeName, tags.className, tags.attributeName], color: "var(--syntax-type)" },
      { tag: tags.function(tags.variableName), color: "var(--syntax-function)" },
    ]),
  ),
];

/** CodeMirror에 박혀 있는 영어 문구의 번역. 왼쪽 값은 라이브러리가 정한 그대로여야 한다. */
export const koreanPhrases = {
  Find: "찾기",
  Replace: "바꾸기",
  next: "다음",
  previous: "이전",
  all: "모두 선택",
  "match case": "대/소문자 구분",
  regexp: "정규식",
  "by word": "단어 단위",
  replace: "바꾸기",
  "replace all": "모두 바꾸기",
  close: "닫기",
  "Go to line": "이동할 줄 번호",
  go: "이동",
  "current match": "현재 일치",
  "on line": "줄",
  "replaced match on line $": "$번째 줄을 바꿈",
  "replaced $ matches": "$개를 바꿈",
  "Fold line": "접기",
  "Unfold line": "펼치기",
  "Folded lines": "접은 줄",
  "Unfolded lines": "펼친 줄",
  to: "~",
  "folded code": "접힌 내용",
  unfold: "펼치기",
  "Control character": "제어 문자",
};
