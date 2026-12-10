import { describe, expect, it, vi } from "vitest";
import { tauriDeps } from "../file/tauriDeps";

type Buttons = { yes: string; no: string; cancel: string };
const message = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/plugin-dialog", () => ({ message, open: vi.fn(), save: vi.fn() }));

/** Windows 확인창은 Enter면 첫 버튼, Esc나 X면 cancel 자리 버튼의 글자를 돌려준다. */
const press = (button: keyof Buttons) =>
  message.mockImplementationOnce(async (_text: string, options: { buttons: Buttons }) => {
    expect(Object.keys(options.buttons)).toEqual(["yes", "no", "cancel"]);
    return options.buttons[button];
  });
const ENTER = "yes";
const ESC = "cancel";

describe("확인창", () => {
  it("저장 안 한 글: Enter는 저장, Esc는 취소", async () => {
    press(ENTER);
    expect(await tauriDeps.confirmUnsaved()).toBe("save");
    press("no");
    expect(await tauriDeps.confirmUnsaved()).toBe("discard");
    press(ESC);
    expect(await tauriDeps.confirmUnsaved()).toBe("cancel");
  });

  it("밖에서 바뀐 파일: Enter나 Esc로는 덮어쓰지 않는다", async () => {
    press(ENTER);
    expect(await tauriDeps.confirmOverwrite()).toBe("saveAs");
    press("no");
    expect(await tauriDeps.confirmOverwrite()).toBe("overwrite");
    press(ESC);
    expect(await tauriDeps.confirmOverwrite()).toBe("cancel");
  });
});
