import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import { DocumentSession } from "./documentSession";
import { isDirty, windowTitle } from "./documentState";
import { IS_ANDROID } from "../platform";
import { setUnsaved, takeStartupFile, tauriDeps } from "./tauriDeps";
import { useAndroidDocument } from "./useAndroidDocument";

/** 이 창의 문서 하나와, 창이 문서에 대해 하는 일(제목, 끌어다 놓기, 닫기 확인)을 맡는다. */
export function useDocument() {
  /** 다른 파일을 열 때마다 바뀐다. 편집기를 새로 만들 때를 알려준다. */
  const [loadId, setLoadId] = useState(0);
  const [session] = useState(
    () =>
      new DocumentSession(tauriDeps, (next, opened) => {
        setDoc(next);
        if (opened) setLoadId((id) => id + 1);
      }),
  );
  const [doc, setDoc] = useState(session.doc);

  // 아래에서 시작 파일을 열기 전에, 되살린 글이 먼저 들어와 있어야 저장할지 물을 수 있다.
  useAndroidDocument(session, doc);

  const title = windowTitle(doc);
  useEffect(() => {
    if (IS_ANDROID) return; // 제목줄이 없다. 이름은 메뉴 막대에 보인다.
    void getCurrentWindow().setTitle(title);
  }, [title]);

  const unsaved = isDirty(doc);
  useEffect(() => {
    if (IS_ANDROID) return;
    void setUnsaved(unsaved);
  }, [unsaved]);

  useEffect(() => {
    void takeStartupFile().then((path) => {
      if (path !== null) void session.open(path);
    });

    if (IS_ANDROID) return; // 끌어다 놓기와 창 닫기가 없다.
    const unlisten = [
      getCurrentWebview().onDragDropEvent(({ payload }) => {
        if (payload.type !== "drop") return;
        const path = payload.paths.find((p) => /\.(md|markdown)$/i.test(p));
        if (path !== undefined) void session.open(path);
      }),
      getCurrentWindow().onCloseRequested(async (event) => {
        if (!(await session.confirmLeave())) event.preventDefault();
      }),
    ];
    return () => {
      for (const registered of unlisten) void registered.then((stop) => stop());
    };
  }, [session]);

  return { doc, loadId, session };
}
