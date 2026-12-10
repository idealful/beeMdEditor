/// <reference types="vite/client" />

/** vite.config.ts가 빌드할 때 채운다. */
declare const __BUILD__: { commit: string; date: string };

declare module "virtual:third-party-licenses" {
  const notices: import("../scripts/thirdPartyLicenses.mjs").Notices;
  export default notices;
}
