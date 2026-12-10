/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { thirdPartyLicenses } from "./scripts/thirdPartyLicenses.mjs";
// @ts-expect-error type error without @types/node package
import process from "node:process";
// @ts-expect-error type error without @types/node package
import { execSync } from "node:child_process";
const host = process.env.TAURI_DEV_HOST;

/** 프로그램 정보 창에 보여줄 값. 커밋 안 한 변경이 있으면 커밋 뒤에 -dirty가 붙는다. */
function buildInfo() {
  let commit = "알 수 없음";
  try {
    const command = "git describe --always --dirty --abbrev=10 --exclude=*";
    commit = execSync(command, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    // git 없이 소스만 받은 경우
  }
  return { commit, date: new Date().toISOString().slice(0, 10) };
}

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), thirdPartyLicenses()],
  define: { __BUILD__: JSON.stringify(buildInfo()) },

  test: {
    environment: "jsdom",
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
