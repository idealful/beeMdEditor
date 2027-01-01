import { isDirty, markSaved, newDocument, type DocumentState } from "./documentState";
import { openFile, saveFile, type FileDeps } from "./fileActions";

/**
 * 창 하나의 문서. 열기/저장/닫기를 한 번에 하나씩만 실행한다.
 * 겹치면 이전 파일의 저장 결과가 새 문서에 붙어, 엉뚱한 파일을 덮어쓸 수 있다.
 */
export class DocumentSession {
  doc = newDocument();
  private queue: Promise<unknown> = Promise.resolve();

  /** opened는 다른 파일로 바뀌었을 때만 true */
  constructor(
    private readonly deps: FileDeps,
    private readonly onChange: (doc: DocumentState, opened: boolean) => void,
  ) {}

  edit(text: string): void {
    this.set({ ...this.doc, text });
  }

  open(path?: string): Promise<void> {
    return this.enqueue(async () => {
      if (!(await this.leave())) return;
      const before = this.doc.text;
      const opened = await openFile(this.deps, path);
      if (opened === null) return;
      // 네트워크 드라이브처럼 느린 곳에서 읽는 동안 글을 쳤을 수 있다.
      if (this.doc.text !== before && !(await this.leave())) return;
      this.set(opened, true);
    });
  }

  /** 이 창을 빈 문서로 바꾼다. */
  create(): Promise<void> {
    return this.enqueue(async () => {
      if (await this.leave()) this.set(newDocument(), true);
    });
  }

  /** 앱이 꺼지기 전에 쓰던 문서를 되살린다. */
  restore(doc: DocumentState): void {
    this.set(doc, true);
  }

  save(opts?: { saveAs?: boolean }): Promise<void> {
    return this.enqueue(async () => {
      await this.saveNow(opts);
    });
  }

  /** 창을 닫아도 되면 true */
  confirmLeave(): Promise<boolean> {
    return this.enqueue(() => this.leave());
  }

  private async leave(): Promise<boolean> {
    while (isDirty(this.doc)) {
      const choice = await this.deps.confirmUnsaved();
      if (choice === "discard") return true;
      if (choice === "cancel" || !(await this.saveNow())) return false;
    }
    return true;
  }

  private async saveNow(opts?: { saveAs?: boolean }): Promise<boolean> {
    const saved = await saveFile(this.doc, this.deps, opts);
    if (saved === null) return false;
    this.set(markSaved(this.doc, saved));
    return true;
  }

  private set(doc: DocumentState, opened = false): void {
    this.doc = doc;
    this.onChange(doc, opened);
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }
}
