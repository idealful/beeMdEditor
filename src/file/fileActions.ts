import { loadedDocument, textForDisk, type DocumentState, type TextFile } from "./documentState";

export type UnsavedChoice = "save" | "discard" | "cancel";
export type OverwriteChoice = "saveAs" | "overwrite" | "cancel";

/** 화면 밖(디스크, 대화상자, 창)에 닿는 일. 실제 구현은 tauriDeps.ts */
export interface FileDeps {
  pickOpenPath(): Promise<string | null>;
  pickSavePath(defaultPath: string): Promise<string | null>;
  readText(path: string): Promise<TextFile>;
  /** 지금 디스크에 있는 내용의 지문. 파일이 없으면 null */
  readVersion(path: string): Promise<string | null>;
  /** 쓴 내용의 지문을 돌려준다. */
  writeText(path: string, text: string, bom: boolean): Promise<string>;
  confirmUnsaved(): Promise<UnsavedChoice>;
  confirmOverwrite(): Promise<OverwriteChoice>;
  showError(message: string): Promise<void>;
  openWindow(path: string | null): Promise<void>;
}

/** 새로 연 문서를 돌려준다. 취소했거나 실패하면 null. */
export async function openFile(deps: FileDeps, path?: string): Promise<DocumentState | null> {
  const target = path ?? (await deps.pickOpenPath());
  if (target === null) return null;
  try {
    return loadedDocument(target, await deps.readText(target));
  } catch (error) {
    await deps.showError(String(error));
    return null;
  }
}

/** 저장된 시점의 문서를 돌려준다. 취소했거나 실패하면 null. */
export async function saveFile(
  doc: DocumentState,
  deps: FileDeps,
  { saveAs = false } = {},
): Promise<DocumentState | null> {
  const asks = doc.path === null || saveAs;
  const target = asks ? await deps.pickSavePath(doc.path ?? "제목 없음.md") : doc.path;
  if (target === null) return null;
  try {
    // 새 경로를 고를 때는 Windows 저장 대화상자가 덮어쓸지 이미 물었다.
    if (!asks && (await changedOutside(doc, target, deps))) {
      const choice = await deps.confirmOverwrite();
      if (choice === "saveAs") return saveFile(doc, deps, { saveAs: true });
      if (choice === "cancel") return null;
    }
    const version = await deps.writeText(target, textForDisk(doc), doc.bom);
    return { ...doc, path: target, savedText: doc.text, version };
  } catch (error) {
    await deps.showError(String(error));
    return null;
  }
}

async function changedOutside(doc: DocumentState, path: string, deps: FileDeps): Promise<boolean> {
  const onDisk = await deps.readVersion(path);
  return onDisk !== null && onDisk !== doc.version;
}

export async function newWindow(deps: FileDeps, path?: string): Promise<void> {
  try {
    await deps.openWindow(path ?? null);
  } catch (error) {
    await deps.showError(String(error));
  }
}
