import { useEffect, useState } from "react";
import type { Notices } from "../scripts/thirdPartyLicenses.mjs";
import { Dialog } from "./Dialog";
import { LinkButton } from "./LinkButton";

/** 앱에 들어간 오픈소스의 고지. 목록은 빌드할 때 scripts/thirdPartyLicenses.mjs가 만든다. */
export function LicensesDialog({ onClose }: { onClose: () => void }) {
  const [notices, setNotices] = useState<Notices | null>(null);
  useEffect(() => {
    // 원문이 커서, 이 창을 열 때만 불러온다.
    void import("virtual:third-party-licenses").then((module) => setNotices(module.default));
  }, []);

  return (
    <Dialog title="오픈소스 라이선스" className="licenses-dialog" onClose={onClose}>
      <p>beeMdEditor는 아래 오픈소스로 만들었습니다. 이름을 누르면 라이선스 원문이 나옵니다.</p>
      <div className="license-list">
        {notices?.packages.map((item) => (
          <License
            key={`${item.name}@${item.version}@${item.url}`}
            title={`${item.name} ${item.version}`.trim()}
            license={item.license}
            url={item.url}
            text={notices.texts[item.text]}
          />
        ))}
      </div>
      <footer>
        <button type="submit" className="primary">
          닫기
        </button>
      </footer>
    </Dialog>
  );
}

function License(props: { title: string; license: string; url: string; text: string }) {
  // 원문이 백 개가 넘어서, 펼친 것만 그린다.
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span>{props.title}</span>
        <span className="license-name">{props.license}</span>
      </summary>
      {open && (
        <>
          <LinkButton label={props.url} url={props.url} />
          <pre>{props.text}</pre>
        </>
      )}
    </details>
  );
}
