import { useEffect, useRef, useState } from "react";
import type { AppAction } from "./shortcuts";

interface MenuItem {
  action: AppAction;
  label: string;
  shortcut?: string;
  startsGroup?: true;
}

const MENUS: { label: string; items: MenuItem[] }[] = [
  {
    label: "파일",
    items: [
      { action: "newWindow", label: "새 창", shortcut: "Ctrl+N" },
      { action: "open", label: "열기...", shortcut: "Ctrl+O" },
      { action: "save", label: "저장", shortcut: "Ctrl+S", startsGroup: true },
      { action: "saveAs", label: "다른 이름으로 저장...", shortcut: "Ctrl+Shift+S" },
      { action: "close", label: "창 닫기", shortcut: "Ctrl+W", startsGroup: true },
    ],
  },
  { label: "설정", items: [{ action: "style", label: "스타일..." }] },
  { label: "도움말", items: [{ action: "about", label: "beeMdEditor 정보" }] },
];

interface MenuBarProps {
  dark: boolean;
  onAction: (action: AppAction) => void;
  onToggleTheme: () => void;
}

export function MenuBar({ dark, onAction, onToggleTheme }: MenuBarProps) {
  return (
    // 메뉴를 눌러도 편집기 포커스를 빼앗지 않는다.
    <nav className="menu-bar" onMouseDown={(event) => event.preventDefault()}>
      <Menus onAction={onAction} />
      <button type="button" className="theme-toggle" onClick={onToggleTheme}>
        <span aria-hidden="true">{dark ? "☀" : "☾"}</span>
        {dark ? "라이트 모드" : "다크 모드"}
      </button>
    </nav>
  );
}

function Menus({ onAction }: Pick<MenuBarProps, "onAction">) {
  /** 열린 메뉴의 순서. 모두 닫혔으면 null */
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const isOpen = openIndex !== null;

  useEffect(() => {
    if (!isOpen) return;
    const before = document.activeElement;
    const close = () => setOpenIndex(null);
    const move = (step: number) =>
      setOpenIndex((index) => (index! + step + MENUS.length) % MENUS.length);

    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    // 마우스로 열면 포커스가 편집기에 남아 있어서, 키는 편집기보다 먼저 받는다.
    const onKeyDown = (event: KeyboardEvent) => {
      const items = [...root.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
      const current = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === "ArrowDown") {
        items[(current + 1) % items.length].focus();
      } else if (event.key === "ArrowUp") {
        items[current <= 0 ? items.length - 1 : current - 1].focus();
      } else if (event.key === "ArrowRight") {
        move(1);
      } else if (event.key === "ArrowLeft") {
        move(-1);
      } else if (event.key === "Escape") {
        close();
      } else {
        // 메뉴 안의 버튼을 누르는 키라면, 뒤따라오는 click이 메뉴를 닫는다.
        const pressesButton =
          (event.key === "Enter" || event.key === " ") &&
          root.current!.contains(document.activeElement);
        if (!pressesButton) close();
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };

    window.addEventListener("pointerdown", onPointerDown, { capture: true });
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, { capture: true });
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("blur", close);
      // 항목에 있던 포커스는 항목과 함께 사라지므로, 열기 전 자리로 돌려놓는다.
      if (document.activeElement === document.body && before instanceof HTMLElement) before.focus();
    };
  }, [isOpen]);

  return (
    <div className="menus" ref={root}>
      {MENUS.map(({ label, items }, index) => (
        <div className="menu" key={label}>
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={openIndex === index}
            onClick={() => setOpenIndex(openIndex === index ? null : index)}
            onPointerEnter={() => isOpen && setOpenIndex(index)}
          >
            {label}
          </button>
          {openIndex === index && (
            <MenuList
              label={label}
              items={items}
              onPick={(action) => {
                setOpenIndex(null);
                onAction(action);
              }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

function MenuList(props: {
  label: string;
  items: MenuItem[];
  onPick: (action: AppAction) => void;
}) {
  return (
    <div className="menu-list" role="menu" aria-label={props.label}>
      {props.items.map(({ action, label, shortcut, startsGroup }) => (
        <button
          key={action}
          type="button"
          role="menuitem"
          className={startsGroup && "starts-group"}
          onClick={() => props.onPick(action)}
        >
          <span>{label}</span>
          {shortcut && <kbd>{shortcut}</kbd>}
        </button>
      ))}
    </div>
  );
}
