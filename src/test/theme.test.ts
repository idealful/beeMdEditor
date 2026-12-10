import { beforeEach, describe, expect, it, vi } from "vitest";
import { restoreTheme, toggleTheme } from "../theme";

const setTheme = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@tauri-apps/api/app", () => ({ setTheme }));

beforeEach(() => {
  localStorage.clear();
  setTheme.mockClear();
});

describe("테마", () => {
  it("고른 적이 없으면 Windows 설정을 그대로 따른다", async () => {
    await restoreTheme();
    expect(setTheme).not.toHaveBeenCalled();
  });

  it("바꾼 테마는 다음 실행 때 되살아난다", async () => {
    await toggleTheme(false);
    expect(setTheme).toHaveBeenLastCalledWith("dark");
    setTheme.mockClear();
    await restoreTheme();
    expect(setTheme).toHaveBeenCalledExactlyOnceWith("dark");
  });

  it("다크에서 누르면 라이트가 된다", async () => {
    await toggleTheme(true);
    expect(setTheme).toHaveBeenLastCalledWith("light");
  });

  it("저장된 값이 이상하면 무시한다", async () => {
    localStorage.setItem("theme", "purple");
    await restoreTheme();
    expect(setTheme).not.toHaveBeenCalled();
  });
});
