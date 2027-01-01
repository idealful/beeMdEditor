import { exit, onBackButtonPress } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { IS_ANDROID } from "../platform";
import type { DocumentSession } from "./documentSession";
import { newDocument, type DocumentState } from "./documentState";
import { clearDraft, keepDraft, loadDraft } from "./draft";
import { takeStartupFile } from "./tauriDeps";

const KEEP_DELAY_MS = 500;

/** 저장 안 한 글이 있으면 묻고 앱을 닫는다. */
export async function leaveApp(session: DocumentSession): Promise<void> {
  if (!(await session.confirmLeave())) return;
  // 버리기로 한 글이 앱이 닫히는 순간 다시 보관되어, 다음에 되살아나지 않게 한다.
  session.restore(newDocument());
  clearDraft();
  await exit(0);
}

/** Android에서만 하는 일: 글 임시 보관, 뒤로 가기, 다른 앱에서 연 파일 받기 */
export function useAndroidDocument(session: DocumentSession, doc: DocumentState): void {
  useEffect(() => {
    if (!IS_ANDROID) return;
    const draft = loadDraft();
    if (draft !== null) session.restore(draft);

    const keepNow = () => {
      if (document.visibilityState === "hidden") keepDraft(session.doc);
    };
    document.addEventListener("visibilitychange", keepNow);

    const openGiven = async () => {
      const path = await takeStartupFile();
      if (path !== null) await session.open(path);
    };
    const opened = listen("file-opened", () => void openGiven());

    const back = onBackButtonPress(() => {
      const dialogs = document.querySelectorAll<HTMLDialogElement>("dialog[open]");
      if (dialogs.length > 0) dialogs[dialogs.length - 1].close();
      else void leaveApp(session);
    });

    return () => {
      document.removeEventListener("visibilitychange", keepNow);
      void opened.then((stop) => stop());
      void back.then((listener) => listener.unregister());
    };
  }, [session]);

  useEffect(() => {
    if (!IS_ANDROID) return;
    const timer = setTimeout(() => keepDraft(session.doc), KEEP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [session, doc]);
}
