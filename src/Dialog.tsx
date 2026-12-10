import { useEffect, useRef, type ReactNode } from "react";

interface DialogProps {
  title: string;
  className: string;
  onClose: () => void;
  children: ReactNode;
}

/** 창 안에 뜨는 대화상자. Esc로 닫히고, 닫히면 포커스가 원래 자리로 돌아간다. */
export function Dialog({ title, className, onClose, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    // 기본은 첫 칸(링크나 색)에 포커스가 간다. Enter를 바로 누르면 닫히게 한다.
    element.querySelector<HTMLElement>("button.primary")?.focus();
  }, []);
  return (
    <dialog ref={dialog} className={`dialog ${className}`} aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          dialog.current!.close();
        }}
      >
        {children}
      </form>
    </dialog>
  );
}
