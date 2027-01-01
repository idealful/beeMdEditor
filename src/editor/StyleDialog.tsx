import { invoke } from "@tauri-apps/api/core";
import { useEffect, useId, useState } from "react";
import { Dialog } from "../Dialog";
import { IS_ANDROID } from "../platform";
import { DEFAULT_STYLE, FONT_SIZES, type EditorStyle, type StyleColors } from "./editorStyle";

/** name은 CSS에 쓰는 이름, label은 Windows가 보여주는 이름(예: Malgun Gothic / 맑은 고딕) */
interface Font {
  name: string;
  label: string;
}

interface StyleDialogProps {
  style: EditorStyle;
  dark: boolean;
  onChange: (style: EditorStyle) => void;
  onClose: () => void;
}

export function StyleDialog({ style, dark, onChange, onClose }: StyleDialogProps) {
  const fonts = useInstalledFonts(style.font);
  const mode = dark ? "dark" : "light";
  const colors = style[mode];
  const setColors = (change: Partial<StyleColors>) =>
    onChange({ ...style, [mode]: { ...colors, ...change } });

  return (
    <Dialog title="스타일" className="style-dialog" onClose={onClose}>
      <div className="style-groups">
        <fieldset>
          <legend>색상 형식 ({dark ? "다크" : "라이트"} 모드)</legend>
          <ColorField
            label="글자색"
            value={colors.text ?? themeColor("--text")}
            onChange={(text) => setColors({ text })}
          />
          <ColorField
            label="배경색"
            value={colors.background ?? themeColor("--bg")}
            onChange={(background) => setColors({ background })}
          />
        </fieldset>
        <fieldset>
          <legend>글꼴 형식</legend>
          <label>
            글꼴 이름
            <select
              value={style.font ?? ""}
              onChange={(event) => onChange({ ...style, font: event.target.value || null })}
            >
              <option value="">{IS_ANDROID ? "기본" : "기본 (D2Coding / Consolas)"}</option>
              {fonts.map(({ name, label }) => (
                <option key={name} value={name}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            크기
            <select
              value={style.size}
              onChange={(event) => onChange({ ...style, size: Number(event.target.value) })}
            >
              {FONT_SIZES.map((size) => (
                <option key={size}>{size}</option>
              ))}
            </select>
          </label>
          <div className="style-checks">
            <CheckField
              label="굵게"
              checked={style.bold}
              onChange={(bold) => onChange({ ...style, bold })}
            />
            <CheckField
              label="기울임"
              checked={style.italic}
              onChange={(italic) => onChange({ ...style, italic })}
            />
            <CheckField
              label="밑줄"
              checked={style.underline}
              onChange={(underline) => onChange({ ...style, underline })}
            />
          </div>
        </fieldset>
      </div>
      <p className="dialog-note">
        {IS_ANDROID ? "편집기" : "왼쪽 편집기"}에 바로 적용됩니다. 미리보기는 바뀌지 않습니다.
      </p>
      <footer>
        <button type="button" onClick={() => onChange(DEFAULT_STYLE)}>
          기본값으로
        </button>
        <button type="submit" className="primary">
          닫기
        </button>
      </footer>
    </Dialog>
  );
}

function ColorField(props: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <label>
      {props.label}
      <input
        type="color"
        value={props.value}
        onChange={(event) => props.onChange(event.target.value)}
      />
    </label>
  );
}

function CheckField(props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <span>
      <input
        id={id}
        type="checkbox"
        checked={props.checked}
        onChange={(event) => props.onChange(event.target.checked)}
      />
      <label htmlFor={id}>{props.label}</label>
    </span>
  );
}

/** 지금 쓰는 글꼴은 목록을 받기 전이거나 지워진 글꼴이어도 목록에 넣는다. */
function useInstalledFonts(current: string | null): Font[] {
  const [fonts, setFonts] = useState<Font[]>([]);
  useEffect(() => {
    if (IS_ANDROID) return; // 폰의 글꼴 목록은 받을 방법이 없다.
    invoke<Font[]>("list_fonts").then(setFonts, () => {
      // 목록을 못 받아도 기본 글꼴과 나머지 설정은 쓸 수 있다.
    });
  }, []);
  if (current === null || fonts.some(({ name }) => name === current)) return fonts;
  return [{ name: current, label: current }, ...fonts];
}

/** 색 선택 칸은 #rrggbb만 받는다. 빌드하면서 #rgb로 줄어든 색은 다시 편다. */
function themeColor(variable: "--text" | "--bg"): string {
  const color = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return /^#[0-9a-f]{3}$/i.test(color) ? color.replace(/[0-9a-f]/gi, "$&$&") : color || "#000000";
}
