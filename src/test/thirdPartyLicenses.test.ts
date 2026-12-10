import { describe, expect, it } from "vitest";
import { buildNotices, linkedCrates, pickLicenseFiles } from "../../scripts/thirdPartyLicenses.mjs";

describe("pickLicenseFiles", () => {
  const dual = ["Cargo.toml", "LICENSE-APACHE", "LICENSE-MIT", "README.md"];

  it("MIT를 고를 수 있으면 MIT 원문만 쓴다", () => {
    expect(pickLicenseFiles("MIT OR Apache-2.0", dual)).toEqual(["LICENSE-MIT"]);
    expect(pickLicenseFiles("Unlicense/MIT", ["COPYING", "LICENSE-MIT", "UNLICENSE"])).toEqual([
      "LICENSE-MIT",
    ]);
  });

  it("모두 지켜야 하거나(AND) MIT 파일이 따로 없으면 전부 쓴다", () => {
    expect(pickLicenseFiles("Apache-2.0 AND MIT", dual)).toEqual(["LICENSE-APACHE", "LICENSE-MIT"]);
    expect(pickLicenseFiles("(MIT OR Apache-2.0) AND Unicode-3.0", [...dual, "LICENSE-UNICODE"]))
      .toHaveLength(3);
    expect(pickLicenseFiles("MIT", ["LICENSE"])).toEqual(["LICENSE"]);
  });

  it("NOTICE는 언제나 함께 넣는다", () => {
    expect(pickLicenseFiles("MIT OR Apache-2.0", [...dual, "NOTICE"])).toEqual([
      "LICENSE-MIT",
      "NOTICE",
    ]);
  });
});

it("linkedCrates는 앱에 실제로 들어가는 것만 고른다", () => {
  const crate = (name: string, kind = "lib") => ({
    id: name,
    name,
    targets: [{ kind: [kind] }],
  });
  const dep = (pkg: string, kind: string | null = null) => ({ pkg, dep_kinds: [{ kind }] });
  const metadata = {
    packages: [
      crate("app"),
      crate("used"),
      crate("deep"),
      crate("macro", "proc-macro"),
      crate("macro-dep"),
      crate("build-only"),
      crate("test-only"),
    ],
    resolve: {
      root: "app",
      nodes: [
        { id: "app", deps: [dep("used"), dep("macro"), dep("build-only", "build"), dep("test-only", "dev")] },
        { id: "used", deps: [dep("deep")] },
        { id: "macro", deps: [dep("macro-dep")] },
        { id: "deep", deps: [dep("used")] },
      ],
    },
  };
  expect(linkedCrates(metadata).map(({ name }: { name: string }) => name)).toEqual(["deep", "used"]);
});

describe("buildNotices", () => {
  const entry = { version: "1", license: "MIT", url: "https://a" };

  it("이름순으로 늘어놓고, 같은 원문은 한 번만 담는다", () => {
    const notices = buildNotices([
      { ...entry, name: "b", text: "같음\r\n" },
      { ...entry, name: "A", text: "같음" },
      { ...entry, name: "c", text: "다름" },
    ]);
    expect(notices.packages.map(({ name }: { name: string }) => name)).toEqual(["A", "b", "c"]);
    expect(notices.packages.map(({ text }: { text: number }) => text)).toEqual([0, 0, 1]);
    expect(notices.texts).toEqual(["같음", "다름"]);
  });

  it("원문을 못 찾은 것이 있으면 이름을 알려주고 멈춘다", () => {
    expect(() =>
      buildNotices([
        { ...entry, name: "ok", text: "글" },
        { ...entry, name: "missing", text: "" },
      ]),
    ).toThrow(/missing/);
  });
});
