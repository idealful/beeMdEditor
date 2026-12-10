import { openUrl } from "@tauri-apps/plugin-opener";

/** 기본 브라우저나 메일 앱으로 여는 링크 */
export function LinkButton({ label, url }: { label: string; url: string }) {
  return (
    <button type="button" className="link" onClick={() => void openUrl(url)}>
      {label}
    </button>
  );
}
