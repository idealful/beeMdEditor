import { invoke } from "@tauri-apps/api/core";
import { message, open, save } from "@tauri-apps/plugin-dialog";
import { IS_ANDROID } from "../platform";
import type { FileDeps } from "./fileActions";
import { fileName } from "./paths";

const filters = [
  { name: "Markdown", extensions: ["md", "markdown"] },
  { name: "모든 파일", extensions: ["*"] },
];

const APP_NAME = "beeMdEditor";

export const tauriDeps: FileDeps = {
  // Android에서 dialog 플러그인으로 고른 파일은 읽기만 될 수 있어서 직접 만든 것을 쓴다. DocumentPlugin.kt 참고
  pickOpenPath: () =>
    IS_ANDROID ? invoke("pick_open_path") : open({ multiple: false, directory: false, filters }),
  pickSavePath: (defaultPath) =>
    IS_ANDROID
      ? invoke("pick_save_path", { name: fileName(defaultPath) })
      : save({ defaultPath, filters }),
  readText: (path) => invoke("read_text_file", { path }),
  writeText: (path, contents, bom) => invoke("write_text_file", { path, contents, bom }),
  readVersion: (path) => invoke("file_version", { path }),
  confirmUnsaved: () =>
    choose("저장하지 않은 변경이 있습니다. 저장할까요?", [
      ["save", "저장"],
      ["discard", "저장 안 함"],
      ["cancel", "취소"],
    ]),
  confirmOverwrite: () =>
    choose("파일이 다른 곳에서 바뀌었습니다. 덮어쓰면 그 변경이 사라집니다.", [
      ["saveAs", "다른 이름으로 저장"],
      ["overwrite", "덮어쓰기"],
      ["cancel", "취소"],
    ]),
  showError: async (text) => {
    await message(text, { title: APP_NAME, kind: "error" });
  },
  openWindow: (path) => invoke("open_window", { path }),
};

/** 이 창이 열리자마자 보여줄 파일. 한 번 물으면 사라진다. */
export function takeStartupFile(): Promise<string | null> {
  return invoke("take_startup_file");
}

/** 저장 안 한 글이 있으면 Windows 종료/로그오프를 막는다. */
export function setUnsaved(unsaved: boolean): Promise<void> {
  return invoke("set_unsaved", { unsaved });
}

/** Enter는 첫 버튼, Esc와 X는 마지막 버튼이 된다. 두 자리에는 글을 잃지 않는 선택만 둔다. */
async function choose<T extends string>(
  text: string,
  choices: [[T, string], [T, string], [T, string]],
): Promise<T> {
  const [yes, no, cancel] = choices;
  const answer: string = await message(text, {
    title: APP_NAME,
    kind: "warning",
    buttons: { yes: yes[1], no: no[1], cancel: cancel[1] },
  });
  return (choices.find(([, label]) => label === answer) ?? cancel)[0];
}
