import { convertFileSrc } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { AboutDialog } from "./AboutDialog";
import "./App.css";
import { hasSafeContextMenu } from "./contextMenu";
import { MarkdownEditor, type EditorHandle, type SearchKind } from "./editor/MarkdownEditor";
import { saveEditorStyle, styleVariables, useEditorStyle } from "./editor/editorStyle";
import { StyleDialog } from "./editor/StyleDialog";
import { documentTitle } from "./file/documentState";
import { newWindow } from "./file/fileActions";
import { dirName } from "./file/paths";
import { documentStats } from "./file/statusInfo";
import { tauriDeps } from "./file/tauriDeps";
import { leaveApp } from "./file/useAndroidDocument";
import { useDocument } from "./file/useDocument";
import type { LinkAction } from "./preview/links";
import { MenuBar } from "./MenuBar";
import { IS_ANDROID } from "./platform";
import { Preview, type PreviewHandle } from "./preview/Preview";
import { createRenderer, type Block } from "./preview/renderMarkdown";
import { shortcutAction, type AppAction } from "./shortcuts";
import { StatusBar } from "./StatusBar";
import { toggleTheme, useIsDark } from "./theme";
import { loadViewMode, saveViewMode, type ViewMode } from "./viewMode";

const RENDER_DELAY_MS = 100;

export default function App() {
  const { doc, loadId, session } = useDocument();
  const baseDir = doc.path === null ? null : dirName(doc.path);
  const [cursorOffset, setCursorOffset] = useState(0);
  const [split, setSplit] = useState(50);
  const [view, setView] = useState(loadViewMode);
  const [blocks, updatePreview] = usePreviewBlocks(doc.text, baseDir, view !== "editor");
  const dark = useIsDark();
  const style = useEditorStyle();
  const [dialog, setDialog] = useState<"style" | "about" | null>(null);

  const editor = useRef<EditorHandle>(null);
  const preview = useRef<PreviewHandle>(null);
  /** 화면 맨 위에 보이는 원본의 줄. 보기를 바꿔도 이 줄을 계속 보여준다. */
  const topLine = useRef(0);
  /** 사용자가 마지막으로 만진 쪽. 이쪽 스크롤만 반대쪽을 움직여서, 서로 밀고 당기지 않는다. */
  const scrollSource = useRef<"editor" | "preview">("editor");

  useLayoutEffect(() => {
    setCursorOffset(0);
    topLine.current = 0;
    scrollSource.current = "editor";
  }, [loadId]);

  // 글을 고쳐 미리보기 높이가 달라져도 편집 중인 위치를 계속 보여준다.
  useLayoutEffect(() => {
    // 원본이 짧아 스크롤이 없으면 기준이 없다. 그때는 보던 자리를 그대로 둔다.
    const hasSource = view === "preview" || editor.current?.canScroll();
    if (scrollSource.current === "editor" && hasSource) {
      preview.current?.scrollToLine(topLine.current);
    }
  }, [blocks]);

  // 숨겼던 쪽은 스크롤을 따라오지 못했으므로, 다시 보일 때 자리를 맞춘다.
  useLayoutEffect(() => {
    const line = topLine.current;
    if (view !== "editor") preview.current?.scrollToLine(line);
    if (view === "preview") preview.current?.focus();
    else editor.current?.showLine(line);
  }, [view]);

  useLayoutEffect(() => editor.current?.remeasure(), [style]);

  function changeView(next: ViewMode) {
    saveViewMode(next);
    // 숨어 있는 동안 밀린 글이 있으면, 옛 글이 잠깐이라도 보이지 않게 함께 그린다.
    if (next !== "editor") updatePreview();
    setView(next);
  }

  function runSearch(kind: SearchKind) {
    // 편집기가 숨어 있으면 찾기 창을 열 수 없다.
    if (view === "preview") flushSync(() => changeView("both"));
    editor.current?.runSearch(kind);
  }

  const actions: Record<AppAction, () => void> = {
    newWindow: () => void (IS_ANDROID ? session.create() : newWindow(tauriDeps)),
    open: () => void session.open(),
    save: () => void session.save(),
    saveAs: () => void session.save({ saveAs: true }),
    close: () => void (IS_ANDROID ? leaveApp(session) : getCurrentWindow().close()),
    find: () => runSearch("find"),
    replace: () => runSearch("replace"),
    gotoLine: () => runSearch("gotoLine"),
    viewBoth: () => changeView("both"),
    viewEditor: () => changeView("editor"),
    viewPreview: () => changeView("preview"),
    style: () => setDialog("style"),
    about: () => setDialog("about"),
  };
  useAppShortcuts(actions);
  useSafeContextMenu();

  function followLink(action: LinkAction) {
    if (action.kind === "external") {
      openUrl(action.url).catch((error) => tauriDeps.showError(String(error)));
    } else if (action.kind === "file") {
      void newWindow(tauriDeps, action.path);
    }
  }

  function markScrollSource(source: "editor" | "preview") {
    const mark = () => {
      scrollSource.current = source;
    };
    return { onWheelCapture: mark, onPointerDownCapture: mark, onKeyDownCapture: mark };
  }

  function dragDivider(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, top, width, height } = event.currentTarget.parentElement!.getBoundingClientRect();
    // 폰에서는 위아래로 나뉘어 경계선이 가로로 눕는다.
    const { offsetWidth, offsetHeight } = event.currentTarget;
    const ratio =
      offsetWidth > offsetHeight ? (event.clientY - top) / height : (event.clientX - left) / width;
    const percent = ratio * 100;
    setSplit(Math.min(80, Math.max(20, percent)));
  }

  return (
    <div className="app">
      <MenuBar
        dark={dark}
        view={view}
        title={documentTitle(doc)}
        onAction={(action) => actions[action]()}
        onToggleTheme={() => void toggleTheme(dark)}
      />

      <div className={`panes view-${view}`} style={{ "--split": `${split}%` } as CSSProperties}>
        <section
          className="pane"
          aria-label="원본"
          hidden={view === "preview"}
          style={styleVariables(style, dark)}
          {...markScrollSource("editor")}
        >
          <MarkdownEditor
            key={loadId}
            ref={editor}
            initialText={doc.text}
            onChange={(text) => session.edit(text)}
            onCursorChange={setCursorOffset}
            onTopLineChange={(line) => {
              topLine.current = line;
              if (scrollSource.current === "editor") preview.current?.scrollToLine(line);
            }}
          />
        </section>
        <div
          className="divider"
          hidden={view !== "both"}
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={dragDivider}
        />
        <section
          className="pane"
          aria-label="미리보기"
          hidden={view === "editor"}
          {...markScrollSource("preview")}
        >
          <Preview
            ref={preview}
            blocks={blocks}
            lineCount={documentStats(doc).lines}
            baseDir={baseDir}
            onLink={followLink}
            onTopLineChange={(line) => {
              if (scrollSource.current !== "preview") return;
              topLine.current = line;
              editor.current?.scrollToLine(line);
            }}
          />
        </section>
      </div>

      <StatusBar doc={doc} cursorOffset={cursorOffset} />

      {dialog === "style" && (
        <StyleDialog
          style={style}
          dark={dark}
          onChange={saveEditorStyle}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "about" && <AboutDialog onClose={() => setDialog(null)} />}
    </div>
  );
}

/** 입력이 잠깐 멈추면 미리보기를 다시 만든다. 미리보기가 숨어 있으면 만들지 않는다. */
function usePreviewBlocks(text: string, baseDir: string | null, visible: boolean) {
  const renderer = useMemo(() => createRenderer({ baseDir, toAssetUrl: convertFileSrc }), [baseDir]);
  const [preview, setPreview] = useState({ text: "", renderer, blocks: [] as Block[] });
  const upToDate = preview.text === text && preview.renderer === renderer;

  function update() {
    if (!upToDate) setPreview({ text, renderer, blocks: renderer(text) });
  }

  useEffect(() => {
    if (!visible || upToDate) return;
    const timer = setTimeout(update, RENDER_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, renderer, visible, upToDate]);

  return [preview.blocks, update] as const;
}

function useAppShortcuts(actions: Record<AppAction, () => void>) {
  useEffect(() => {
    // 편집기보다 먼저 받으려고 캡처 단계에서 듣는다.
    const onKeyDown = (event: KeyboardEvent) => {
      const action = shortcutAction(event);
      if (action === null) return;
      event.preventDefault();
      event.stopPropagation();
      // 키를 누르고 있어도 창이나 대화상자가 여러 개 뜨지 않게 한다.
      const dialogOpen = document.querySelector("dialog[open]") !== null;
      if (!event.repeat && !dialogOpen) actions[action]();
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  });
}

function useSafeContextMenu() {
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if (!hasSafeContextMenu(event.target as Element)) event.preventDefault();
    };
    window.addEventListener("contextmenu", onContextMenu);
    return () => window.removeEventListener("contextmenu", onContextMenu);
  }, []);
}
