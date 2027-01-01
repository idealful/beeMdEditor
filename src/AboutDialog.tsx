import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { LicensesDialog } from "./LicensesDialog";
import { LinkButton } from "./LinkButton";
import { IS_ANDROID } from "./platform";

const APP_NAME = "beeMdEditor";
const EMAIL = "idealful@gmail.com";
const REPOSITORY = "https://github.com/idealful/beeMdEditor";

interface AppInfo {
  version: string;
  tauri: string;
  webview: string;
  os: string;
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const [showLicenses, setShowLicenses] = useState(false);
  useEffect(() => {
    void invoke<AppInfo>("app_info").then(setInfo);
  }, []);

  const details: [string, string][] = [
    ["버전", info?.version ?? ""],
    ["커밋", __BUILD__.commit],
    ["빌드 날짜", __BUILD__.date],
    ["Tauri", info?.tauri ?? ""],
    [IS_ANDROID ? "WebView" : "WebView2", info?.webview ?? ""],
    ["OS", info?.os ?? ""],
  ];
  const copy = async () => {
    const lines = details.map(([label, value]) => `${label}: ${value}`);
    await navigator.clipboard.writeText([APP_NAME, ...lines].join("\n"));
    setCopied(true);
  };

  return (
    <>
      <Dialog title={APP_NAME} className="about-dialog" onClose={onClose}>
        <p>가볍게 쓰는 마크다운 에디터</p>
        <dl>
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
          <div>
            <dt>만든이</dt>
            <dd>
              <LinkButton label={EMAIL} url={`mailto:${EMAIL}`} />
            </dd>
          </div>
          <div>
            <dt>저장소</dt>
            <dd>
              <LinkButton label={REPOSITORY.replace("https://", "")} url={REPOSITORY} />
            </dd>
          </div>
          <div>
            <dt>라이선스</dt>
            <dd>MIT License</dd>
          </div>
        </dl>
        <footer>
          <button type="button" onClick={() => setShowLicenses(true)}>
            오픈소스 라이선스
          </button>
          <button type="button" disabled={info === null} onClick={() => void copy()}>
            {copied ? "복사됨" : "복사"}
          </button>
          <button type="submit" className="primary">
            확인
          </button>
        </footer>
      </Dialog>
      {showLicenses && <LicensesDialog onClose={() => setShowLicenses(false)} />}
    </>
  );
}
