import { describe, expect, it, vi } from "vitest";
import { isDirty, loadedDocument, markSaved, newDocument } from "../file/documentState";
import {
  newWindow,
  openFile,
  saveFile,
  type FileDeps,
  type OverwriteChoice,
} from "../file/fileActions";

function fakeDeps(overrides: Partial<FileDeps> = {}) {
  return {
    pickOpenPath: vi.fn(async () => "C:\\picked.md" as string | null),
    pickSavePath: vi.fn(async () => "C:\\saved.md" as string | null),
    readText: vi.fn(async () => ({ text: "# 읽음\r\n", bom: false, version: "v1" })),
    readVersion: vi.fn(async () => "v1" as string | null),
    writeText: vi.fn(async () => "v2"),
    confirmUnsaved: vi.fn(async () => "cancel" as const),
    confirmOverwrite: vi.fn(async (): Promise<OverwriteChoice> => "cancel"),
    showError: vi.fn(async () => {}),
    openWindow: vi.fn(async () => {}),
    ...overrides,
  } satisfies FileDeps;
}

const clean = loadedDocument("C:\\a.md", { text: "x\r\ny", bom: false, version: "v1" });
const dirty = { ...clean, text: "x\ny!" };

describe("openFile", () => {
  it("고른 파일을 연다", async () => {
    const result = await openFile(fakeDeps());
    expect(result).toEqual({
      path: "C:\\picked.md",
      savedText: "# 읽음\n",
      text: "# 읽음\n",
      eol: "\r\n",
      bom: false,
      version: "v1",
    });
  });

  it("BOM 여부를 문서에 담는다", async () => {
    const deps = fakeDeps({ readText: async () => ({ text: "a", bom: true, version: "v1" }) });
    expect((await openFile(deps))?.bom).toBe(true);
  });

  it("경로를 직접 주면 대화상자를 띄우지 않는다", async () => {
    const deps = fakeDeps();
    const result = await openFile(deps, "C:\\dropped.md");
    expect(deps.pickOpenPath).not.toHaveBeenCalled();
    expect(result?.path).toBe("C:\\dropped.md");
  });

  it("대화상자를 취소하면 null", async () => {
    const deps = fakeDeps({ pickOpenPath: vi.fn(async () => null) });
    expect(await openFile(deps)).toBeNull();
    expect(deps.readText).not.toHaveBeenCalled();
  });

  it("읽기에 실패하면 오류를 보여주고 null", async () => {
    const deps = fakeDeps({
      readText: () => Promise.reject("UTF-8 문서가 아닙니다."), // Tauri 명령은 문자열로 거부한다
    });
    expect(await openFile(deps)).toBeNull();
    expect(deps.showError).toHaveBeenCalledExactlyOnceWith("UTF-8 문서가 아닙니다.");
  });
});

describe("saveFile", () => {
  it("경로가 있으면 그 경로에 원래 줄바꿈으로 저장한다", async () => {
    const deps = fakeDeps();
    const result = await saveFile(dirty, deps);
    expect(deps.pickSavePath).not.toHaveBeenCalled();
    expect(deps.writeText).toHaveBeenCalledExactlyOnceWith("C:\\a.md", "x\r\ny!", false);
    expect(result && isDirty(result)).toBe(false);
  });

  it("BOM 문서는 BOM을 유지해 저장한다", async () => {
    const deps = fakeDeps();
    await saveFile({ ...dirty, bom: true }, deps);
    expect(deps.writeText).toHaveBeenCalledExactlyOnceWith("C:\\a.md", "x\r\ny!", true);
  });

  it("새 문서는 저장할 곳을 묻고, 그 경로의 문서가 된다", async () => {
    const deps = fakeDeps();
    const result = await saveFile({ ...newDocument(), text: "새 글" }, deps);
    expect(deps.pickSavePath).toHaveBeenCalledExactlyOnceWith("제목 없음.md");
    expect(deps.writeText).toHaveBeenCalledExactlyOnceWith("C:\\saved.md", "새 글", false);
    expect(result).toMatchObject({ path: "C:\\saved.md", savedText: "새 글" });
  });

  it("다른 이름으로 저장은 경로가 있어도 묻는다", async () => {
    const deps = fakeDeps();
    const result = await saveFile(clean, deps, { saveAs: true });
    expect(deps.pickSavePath).toHaveBeenCalledExactlyOnceWith("C:\\a.md");
    expect(result?.path).toBe("C:\\saved.md");
  });

  it("저장 대화상자를 취소하면 쓰지 않는다", async () => {
    const deps = fakeDeps({ pickSavePath: vi.fn(async () => null) });
    expect(await saveFile(newDocument(), deps)).toBeNull();
    expect(deps.writeText).not.toHaveBeenCalled();
  });

  it("쓰기에 실패하면 오류를 보여주고 null", async () => {
    const deps = fakeDeps({ writeText: () => Promise.reject("파일을 저장할 수 없습니다.") });
    expect(await saveFile(dirty, deps)).toBeNull();
    expect(deps.showError).toHaveBeenCalledExactlyOnceWith("파일을 저장할 수 없습니다.");
  });
});

describe("밖에서 바뀐 파일", () => {
  it("연 뒤로 내용이 바뀌었으면 덮어쓸지 묻고, 고른 대로 한다", async () => {
    const confirmOverwrite = vi.fn<() => Promise<OverwriteChoice>>();
    const deps = fakeDeps({ readVersion: vi.fn(async () => "남이 고침"), confirmOverwrite });
    confirmOverwrite.mockResolvedValueOnce("cancel");
    expect(await saveFile(dirty, deps)).toBeNull();
    expect(deps.writeText).not.toHaveBeenCalled();
    confirmOverwrite.mockResolvedValueOnce("overwrite");
    expect((await saveFile(dirty, deps))?.path).toBe(dirty.path);
    confirmOverwrite.mockResolvedValueOnce("saveAs");
    expect((await saveFile(dirty, deps))?.path).toBe("C:\\saved.md");
  });

  it("그대로면 묻지 않는다", async () => {
    const deps = fakeDeps();
    await saveFile(dirty, deps);
    expect(deps.confirmOverwrite).not.toHaveBeenCalled();
  });

  it("지워졌으면 묻지 않고 다시 만든다", async () => {
    const deps = fakeDeps({ readVersion: vi.fn(async () => null) });
    expect(await saveFile(dirty, deps)).not.toBeNull();
    expect(deps.confirmOverwrite).not.toHaveBeenCalled();
  });

  it("다른 이름으로 저장은 대화상자가 이미 물었으므로 또 묻지 않는다", async () => {
    const deps = fakeDeps({ readVersion: vi.fn(async () => "다른 파일") });
    await saveFile(dirty, deps, { saveAs: true });
    expect(deps.confirmOverwrite).not.toHaveBeenCalled();
  });
});

describe("markSaved", () => {
  it("저장하는 동안 더 입력한 글을 잃지 않는다", async () => {
    const saved = await saveFile(dirty, fakeDeps());
    const typedMeanwhile = { ...dirty, text: "x\ny!!!" };
    const merged = markSaved(typedMeanwhile, saved!);
    expect(merged.text).toBe("x\ny!!!");
    expect(merged.savedText).toBe("x\ny!");
    expect(isDirty(merged)).toBe(true);
  });
});

describe("newWindow", () => {
  it("경로를 그대로 넘기고, 없으면 null", async () => {
    const deps = fakeDeps();
    await newWindow(deps, "C:\\b.md");
    await newWindow(deps);
    expect(deps.openWindow).toHaveBeenNthCalledWith(1, "C:\\b.md");
    expect(deps.openWindow).toHaveBeenNthCalledWith(2, null);
  });

  it("실패하면 오류를 보여준다", async () => {
    const deps = fakeDeps({ openWindow: () => Promise.reject("새 창을 열 수 없습니다.") });
    await newWindow(deps);
    expect(deps.showError).toHaveBeenCalledExactlyOnceWith("새 창을 열 수 없습니다.");
  });
});
