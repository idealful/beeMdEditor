import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { bracketMatching, foldGutter, foldKeymap, indentOnInput } from "@codemirror/language";
import {
  gotoLine,
  highlightSelectionMatches,
  openSearchPanel,
  searchKeymap,
} from "@codemirror/search";
import { EditorState, type Text } from "@codemirror/state";
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { editorTheme, koreanPhrases } from "./editorTheme";

export type SearchKind = "find" | "replace" | "gotoLine";

export interface EditorHandle {
  /** 줄(0부터, 소수 가능)이 맨 위에 오게 한다. */
  scrollToLine(line: number): void;
  /** 편집기를 숨겼다 보이거나 너비를 바꾼 뒤에, 포커스를 주고 줄(0부터)이 맨 위에 오게 한다. */
  showLine(line: number): void;
  canScroll(): boolean;
  /** 글꼴이나 크기가 바뀐 뒤 줄 높이를 다시 잰다. */
  remeasure(): void;
  /** 편집기에 포커스를 주고 찾기/바꾸기/줄 이동 창을 연다. */
  runSearch(kind: SearchKind): void;
}

/**
 * codemirror 패키지의 basicSetup에서 자동 완성을 뺀 것.
 * 자동 완성이 있으면 코드 블록에서 Enter가 줄바꿈 대신 추천 코드를 넣는다.
 */
const basics = [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  foldGutter(),
  drawSelection(),
  dropCursor(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  bracketMatching(),
  closeBrackets(),
  rectangularSelection(),
  crosshairCursor(),
  highlightActiveLine(),
  highlightSelectionMatches(),
  keymap.of([
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    indentWithTab,
  ]),
];

interface MarkdownEditorProps {
  /**
   * 처음 내용. 이후에는 편집기가 내용을 갖고 있다.
   * 다른 파일을 열 때는 key를 바꿔 새로 만든다. 그래야 실행 취소로 이전 파일 내용이 돌아오지 않는다.
   */
  initialText: string;
  onChange: (text: string) => void;
  /** 화면 맨 위 줄(0부터, 소수 가능). 맨 아래까지 내렸으면 Infinity */
  onTopLineChange: (line: number) => void;
  onCursorChange: (offset: number) => void;
  ref?: Ref<EditorHandle>;
}

export function MarkdownEditor({ initialText, ref, ...callbacks }: MarkdownEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView>(null);
  const latest = useRef({ initialText, callbacks });
  latest.current.callbacks = callbacks;

  // App이 처음 화면을 맞출 때 이미 편집기가 있어야 해서 useLayoutEffect를 쓴다.
  useLayoutEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: latest.current.initialText,
        extensions: [
          basics,
          markdown({ codeLanguages: languages, completeHTMLTags: false }),
          EditorView.lineWrapping,
          EditorState.phrases.of(koreanPhrases),
          editorTheme,
          EditorView.updateListener.of((update) => {
            const { onChange, onCursorChange } = latest.current.callbacks;
            if (update.docChanged) onChange(update.state.doc.toString());
            if (update.docChanged || update.selectionSet) {
              onCursorChange(update.state.selection.main.head);
            }
          }),
        ],
      }),
    });
    const reportTopLine = () => latest.current.callbacks.onTopLineChange(topLine(editor));
    editor.scrollDOM.addEventListener("scroll", reportTopLine);
    editor.focus();
    view.current = editor;
    return () => editor.destroy();
  }, []);

  useImperativeHandle(ref, () => ({
    scrollToLine(line) {
      const editor = view.current!;
      const index = Math.min(Math.floor(line), editor.state.doc.lines - 1);
      const block = editor.lineBlockAt(editor.state.doc.line(index + 1).from);
      editor.scrollDOM.scrollTop = block.top + (line - index) * block.height;
    },
    showLine(line) {
      const editor = view.current!;
      editor.focus();
      // 줄 높이가 달라져서 픽셀로는 맞출 수 없다. 글자 위치로 맡기면 편집기가 높이를 다시 재며 맞춘다.
      const pos = offsetOfLine(editor.state.doc, line);
      const scroll = () =>
        editor.dispatch({ effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 0 }) });
      scroll();
      // 처음 가 보는 곳은 이때 줄 높이를 재느라 조금 어긋난다. 다 잰 뒤에 한 번 더 맞춘다.
      requestAnimationFrame(scroll);
    },
    canScroll() {
      const { scrollHeight, clientHeight } = view.current!.scrollDOM;
      return scrollHeight > clientHeight;
    },
    remeasure() {
      view.current!.requestMeasure();
    },
    runSearch(kind) {
      const editor = view.current!;
      editor.focus();
      if (kind === "gotoLine") {
        gotoLine(editor);
        return;
      }
      openSearchPanel(editor);
      const field = (name: string) =>
        editor.dom.querySelector<HTMLInputElement>(`.cm-search input[name=${name}]`);
      // 찾을 말이 이미 있으면(선택한 단어 등) 바로 바꿀 말을 입력하게 한다.
      if (kind === "replace" && field("search")?.value) field("replace")?.select();
    },
  }));

  return <div ref={host} className="editor" />;
}

function offsetOfLine(doc: Text, line: number): number {
  const index = Math.floor(line);
  if (index >= doc.lines) return doc.length;
  const { from, length } = doc.line(index + 1);
  return from + Math.floor((line - index) * length);
}

function topLine(editor: EditorView): number {
  const { scrollTop, clientHeight, scrollHeight } = editor.scrollDOM;
  if (scrollTop > 0 && scrollTop + clientHeight >= scrollHeight - 1) return Infinity;
  const block = editor.lineBlockAtHeight(scrollTop);
  const index = editor.state.doc.lineAt(block.from).number - 1;
  return index + Math.max(0, scrollTop - block.top) / block.height;
}
