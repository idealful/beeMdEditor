import { describe, expect, it } from "vitest";
import { shortcutAction } from "../shortcuts";

const press = (
  code: string,
  mods: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {},
) => shortcutAction({ code, ctrlKey: false, shiftKey: false, altKey: false, ...mods });

describe("shortcutAction", () => {
  it.each([
    ["KeyN", "newWindow"],
    ["KeyO", "open"],
    ["KeyS", "save"],
    ["KeyW", "close"],
    ["KeyF", "find"],
    ["KeyH", "replace"],
    ["KeyG", "gotoLine"],
    ["Digit1", "viewBoth"],
    ["Digit2", "viewEditor"],
    ["Digit3", "viewPreview"],
  ])("Ctrl+%s → %s", (code, action) => {
    expect(press(code, { ctrlKey: true })).toBe(action);
  });

  it("Ctrl+Shift+S는 다른 이름으로 저장", () => {
    expect(press("KeyS", { ctrlKey: true, shiftKey: true })).toBe("saveAs");
  });

  it("다른 조합은 건드리지 않는다", () => {
    expect(press("KeyO", { ctrlKey: true, shiftKey: true })).toBeNull();
    expect(press("KeyS")).toBeNull();
    expect(press("KeyS", { ctrlKey: true, altKey: true })).toBeNull();
    expect(press("KeyZ", { ctrlKey: true })).toBeNull();
    expect(press("constructor", { ctrlKey: true })).toBeNull();
  });
});
