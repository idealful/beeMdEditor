export interface Notices {
  /** text는 texts의 순번. 같은 원문을 여러 패키지가 나눠 쓴다. */
  packages: { name: string; version: string; license: string; url: string; text: number }[];
  texts: string[];
}

export function thirdPartyLicenses(): {
  name: string;
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
};
export function collectNotices(): Notices;
export function buildNotices(
  entries: { name: string; version: string; license: string; url: string; text: string }[],
): Notices;
export function pickLicenseFiles(license: string, files: string[]): string[];
export function linkedCrates(metadata: object): { name: string }[];
