import { describe, expect, it, vi } from "vitest";
import { DocumentSession } from "../file/documentSession";
import { isDirty } from "../file/documentState";
import type { FileDeps } from "../file/fileActions";

/** 메모리 디스크. slow()로 다음 읽기/쓰기를 원하는 때까지 붙잡아 둘 수 있다. */
function setup(files: Record<string, string> = {}) {
  const disk = new Map(Object.entries(files));
  let gate: Promise<void> = Promise.resolve();
  const slow = () => {
    let release!: () => void;
    gate = new Promise((resolve) => {
      release = resolve;
    });
    return release;
  };
  const deps = {
    pickOpenPath: vi.fn(async () => null as string | null),
    pickSavePath: vi.fn(async () => "C:\\new.md" as string | null),
    readText: vi.fn(async (path: string) => {
      await gate;
      const text = disk.get(path)!;
      return { text, bom: false, version: text };
    }),
    readVersion: vi.fn(async (path: string) => disk.get(path) ?? null),
    writeText: vi.fn(async (path: string, text: string) => {
      await gate;
      disk.set(path, text);
      return text;
    }),
    confirmUnsaved: vi.fn(async () => "cancel" as "save" | "discard" | "cancel"),
    confirmOverwrite: vi.fn(async () => "cancel" as const),
    showError: vi.fn(async () => {}),
    openWindow: vi.fn(async () => {}),
  } satisfies FileDeps;
  const onChange = vi.fn();
  return { disk, deps, slow, onChange, session: new DocumentSession(deps, onChange) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("DocumentSession", () => {
  it("연 문서라고 알려서 편집기를 새로 만들게 한다", async () => {
    const { session, onChange } = setup({ a: "A" });
    await session.open("a");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ text: "A" }), true);
    session.edit("A!");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ text: "A!" }), false);
  });

  it("수정 중에 열다가 취소하면 아무것도 읽지 않는다", async () => {
    const { session, deps } = setup({ a: "A" });
    session.edit("메모");
    await session.open("a");
    expect(deps.readText).not.toHaveBeenCalled();
    expect(session.doc.text).toBe("메모");
  });

  it("파일을 읽는 동안 친 글은 다시 확인한다", async () => {
    const { session, deps, slow } = setup({ a: "A" });
    const release = slow();
    const opening = session.open("a");
    await settle();
    session.edit("그사이 메모");
    release();
    await opening;
    expect(deps.confirmUnsaved).toHaveBeenCalledOnce();
    expect(session.doc).toMatchObject({ path: null, text: "그사이 메모" });
  });

  it("저장하는 중에 다른 파일을 열어도 서로 섞이지 않는다", async () => {
    const { session, deps, disk, slow } = setup({ a: "A", b: "B" });
    await session.open("a");
    session.edit("A2");
    const release = slow();
    const saving = session.save();
    const opening = session.open("b");
    await settle();
    release();
    await Promise.all([saving, opening]);
    expect(deps.confirmUnsaved).not.toHaveBeenCalled();
    expect(session.doc).toMatchObject({ path: "b", text: "B" });
    expect(isDirty(session.doc)).toBe(false);
    expect(Object.fromEntries(disk)).toEqual({ a: "A2", b: "B" });
  });

  it("연달아 저장하면 마지막 내용이 남는다", async () => {
    const { session, disk, slow } = setup({ a: "A" });
    await session.open("a");
    const release = slow();
    session.edit("1");
    const first = session.save();
    await settle();
    session.edit("2");
    const second = session.save();
    release();
    await Promise.all([first, second]);
    expect(disk.get("a")).toBe("2");
    expect(isDirty(session.doc)).toBe(false);
  });

  describe("닫기", () => {
    it("저장된 문서는 묻지 않고 닫는다", async () => {
      const { session, deps } = setup();
      expect(await session.confirmLeave()).toBe(true);
      expect(deps.confirmUnsaved).not.toHaveBeenCalled();
    });

    it("취소하면 닫지 않고, 저장 안 함이면 쓰지 않고 닫는다", async () => {
      const { session, deps } = setup();
      session.edit("메모");
      expect(await session.confirmLeave()).toBe(false);
      deps.confirmUnsaved.mockResolvedValueOnce("discard");
      expect(await session.confirmLeave()).toBe(true);
      expect(deps.writeText).not.toHaveBeenCalled();
    });

    it("저장을 고르면 저장한 뒤 닫는다", async () => {
      const { session, deps, disk } = setup();
      session.edit("메모");
      deps.confirmUnsaved.mockResolvedValueOnce("save");
      expect(await session.confirmLeave()).toBe(true);
      expect(disk.get("C:\\new.md")).toBe("메모");
    });

    it("저장을 골랐지만 저장하지 못했으면 닫지 않는다", async () => {
      const { session, deps } = setup();
      session.edit("메모");
      deps.confirmUnsaved.mockResolvedValue("save");
      deps.pickSavePath.mockResolvedValueOnce(null);
      expect(await session.confirmLeave()).toBe(false);
      deps.writeText.mockRejectedValueOnce("디스크가 꽉 찼습니다.");
      expect(await session.confirmLeave()).toBe(false);
      expect(deps.showError).toHaveBeenCalledExactlyOnceWith("디스크가 꽉 찼습니다.");
    });
  });

  it("한 작업이 예상 못 한 오류로 끝나도 다음 작업은 돈다", async () => {
    const { session, deps } = setup({ a: "A" });
    deps.pickOpenPath.mockRejectedValueOnce(new Error("대화상자 오류"));
    await expect(session.open()).rejects.toThrow("대화상자 오류");
    await session.open("a");
    expect(session.doc.text).toBe("A");
  });
});
