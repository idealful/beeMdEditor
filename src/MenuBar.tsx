import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IS_ANDROID } from "./platform";
import type { AppAction } from "./shortcuts";
import type { ViewMode } from "./viewMode";

interface MenuItem {
  action: AppAction;
  label: string;
  shortcut?: string;
  startsGroup?: true;
  /** 이 보기일 때 체크 표시가 붙는다. */
  view?: ViewMode;
}

const MENU_ITEM = '[role^="menuitem"]';

/** letter는 Alt와 함께 눌러 여는 글자 */
const MENUS: { label: string; letter: string; items: MenuItem[] }[] = [
  {
    label: "파일",
    letter: "F",
    items: [
      { action: "newWindow", label: IS_ANDROID ? "새 문서" : "새 창", shortcut: "Ctrl+N" },
      { action: "open", label: "열기...", shortcut: "Ctrl+O" },
      { action: "save", label: "저장", shortcut: "Ctrl+S", startsGroup: true },
      { action: "saveAs", label: "다른 이름으로 저장...", shortcut: "Ctrl+Shift+S" },
      { action: "close", label: IS_ANDROID ? "끝내기" : "창 닫기", shortcut: "Ctrl+W", startsGroup: true },
    ],
  },
  {
    label: "보기",
    letter: "V",
    items: [
      { action: "viewBoth", label: "에디터 & 미리보기", shortcut: "Ctrl+1", view: "both" },
      { action: "viewEditor", label: "에디터만", shortcut: "Ctrl+2", view: "editor" },
      { action: "viewPreview", label: "미리보기만", shortcut: "Ctrl+3", view: "preview" },
    ],
  },
  { label: "설정", letter: "T", items: [{ action: "style", label: "스타일..." }] },
  { label: "도움말", letter: "H", items: [{ action: "about", label: "beeMdEditor 정보" }] },
];

interface MenuBarProps {
  dark: boolean;
  view: ViewMode;
  /** 문서 이름. 제목줄이 없는 Android에서만 보여준다. */
  title: string;
  onAction: (action: AppAction) => void;
  onToggleTheme: () => void;
}

export function MenuBar({ dark, view, title, onAction, onToggleTheme }: MenuBarProps) {
  return (
    // 메뉴를 눌러도 편집기 포커스를 빼앗지 않는다.
    <nav className="menu-bar" onMouseDown={(event) => event.preventDefault()}>
      <Menus view={view} onAction={onAction} />
      {IS_ANDROID ? (
        <span className="document-title">{title}</span>
      ) : (
        <button type="button" className="theme-toggle" onClick={onToggleTheme}>
          <span aria-hidden="true">{dark ? "☀" : "☾"}</span>
          {dark ? "라이트 모드" : "다크 모드"}
        </button>
      )}
    </nav>
  );
}

interface ActiveMenu {
  index: number;
  /** false면 이름만 골라 둔 상태. Alt를 눌렀다 떼면 이렇게 된다. */
  open: boolean;
  /** 키보드로 골랐으면 포커스도 옮긴다. 마우스로 열면 포커스는 편집기에 남는다. */
  byKeyboard: boolean;
}

function Menus({ view, onAction }: Pick<MenuBarProps, "view" | "onAction">) {
  const [active, setActive] = useState<ActiveMenu | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** 메뉴로 오기 전에 포커스가 있던 곳 */
  const returnTo = useRef<Element | null>(null);
  /** Alt만 누르고 있는 중인지. 다른 키나 마우스를 같이 쓰면 메뉴로 가지 않는다. */
  const altAlone = useRef(false);

  const activate = (next: ActiveMenu) => {
    if (active === null) returnTo.current = document.activeElement;
    setActive(next);
  };
  const close = () => {
    if (active === null) return;
    setActive(null);
    // 항목에 있던 포커스는 항목과 함께 사라지므로, 원래 자리로 돌려놓는다.
    const focused = document.activeElement;
    const isOurs = focused === document.body || root.current!.contains(focused);
    if (isOurs && returnTo.current instanceof HTMLElement) returnTo.current.focus();
  };

  useLayoutEffect(() => {
    if (!active?.byKeyboard) return;
    const menu = root.current!.children[active.index];
    menu.querySelector<HTMLElement>(active.open ? MENU_ITEM : "button")!.focus();
  }, [active]);

  /** 메뉴가 쓴 키면 true */
  function handleKey(event: KeyboardEvent): boolean {
    const withAlt = event.altKey && !event.ctrlKey && !event.shiftKey;
    if (withAlt || (active && !active.open && !event.ctrlKey)) {
      const index = MENUS.findIndex((menu) => event.code === `Key${menu.letter}`);
      if (index !== -1) {
        activate({ index, open: true, byKeyboard: true });
        return true;
      }
    }
    if (active === null) return false;

    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step !== undefined) {
      const index = (active.index + step + MENUS.length) % MENUS.length;
      setActive({ ...active, index, byKeyboard: true });
      return true;
    }
    if (event.key === "Escape" || event.key === "Tab") {
      close();
      return true;
    }
    const isButtonKey = event.key === "Enter" || event.key === " ";
    if (!active.open) {
      if (isButtonKey || event.key === "ArrowDown" || event.key === "ArrowUp") {
        setActive({ ...active, open: true, byKeyboard: true });
        return true;
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const items = [...root.current!.querySelectorAll<HTMLElement>(MENU_ITEM)];
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "ArrowDown" ? current + 1 : Math.max(current, 0) - 1;
      items.at(next % items.length)!.focus();
      return true;
    }
    // 메뉴 안의 버튼을 누르는 키라면, 뒤따라오는 click이 메뉴를 닫는다.
    if (!isButtonKey || !root.current!.contains(document.activeElement)) close();
    return false;
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isDialogOpen = document.querySelector("dialog[open]") !== null;
      if (event.key === "Alt") {
        // 오른쪽 Alt는 한/영 키로 쓰인다.
        const isLeftOnly = event.code === "AltLeft" && !event.ctrlKey && !event.shiftKey;
        if (!event.repeat) altAlone.current = isLeftOnly && !isDialogOpen;
        return;
      }
      altAlone.current = false;
      if (isDialogOpen || !handleKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Alt" || !altAlone.current) return;
      altAlone.current = false;
      event.preventDefault();
      if (active) close();
      else activate({ index: 0, open: false, byKeyboard: true });
    };
    const onPointerDown = (event: PointerEvent) => {
      altAlone.current = false;
      if (!root.current!.contains(event.target as Node)) close();
    };
    const onBlur = () => {
      altAlone.current = false;
      close();
    };

    // 마우스로 열면 포커스가 편집기에 남아 있어서, 키는 편집기보다 먼저 받는다.
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("keyup", onKeyUp, { capture: true });
    window.addEventListener("pointerdown", onPointerDown, { capture: true });
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("keyup", onKeyUp, { capture: true });
      window.removeEventListener("pointerdown", onPointerDown, { capture: true });
      window.removeEventListener("blur", onBlur);
    };
  });

  return (
    <div className="menus" ref={root}>
      {MENUS.map(({ label, letter, items }, index) => {
        const isOpen = active !== null && active.open && active.index === index;
        return (
          <div className="menu" key={label}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              aria-keyshortcuts={`Alt+${letter}`}
              onClick={() => {
                if (isOpen) close();
                else activate({ index, open: true, byKeyboard: false });
              }}
              onPointerEnter={(event) => {
                // 손가락은 누르는 순간에 이것이 먼저 온다. 여기서 열면 뒤따라오는 click이 도로 닫는다.
                if (event.pointerType === "touch") return;
                if (active?.open && !isOpen) setActive({ index, open: true, byKeyboard: false });
              }}
            >
              {label}
              {!IS_ANDROID && (
                <>
                  (<u>{letter}</u>)
                </>
              )}
            </button>
            {isOpen && (
              <MenuList
                label={label}
                items={items}
                view={view}
                onPick={(action) => {
                  close();
                  onAction(action);
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function MenuList(props: {
  label: string;
  items: MenuItem[];
  view: ViewMode;
  onPick: (action: AppAction) => void;
}) {
  return (
    <div className="menu-list" role="menu" aria-label={props.label}>
      {props.items.map(({ action, label, shortcut, startsGroup, view }) => (
        <button
          key={action}
          type="button"
          role={view ? "menuitemradio" : "menuitem"}
          aria-checked={view && view === props.view}
          className={startsGroup && "starts-group"}
          onClick={() => props.onPick(action)}
        >
          <span>{label}</span>
          {shortcut && !IS_ANDROID && <kbd>{shortcut}</kbd>}
        </button>
      ))}
    </div>
  );
}
