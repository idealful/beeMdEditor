import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { loadedDocument } from "../file/documentState";
import { StatusBar } from "../StatusBar";

afterEach(cleanup);

it("CRLF 문서의 상태를 Notepad++ 형식으로 보여준다", () => {
  render(<StatusBar doc={loadedDocument("a.md", { text: "ab\r\ncd", bom: false, version: "v1" })} cursorOffset={4} />);
  const cells = [...screen.getByRole("contentinfo").children].map((cell) => cell.textContent);
  expect(cells).toEqual([
    "길이: 6줄: 2",
    "줄: 2열: 2위치: 6",
    "Windows (CR LF)",
    "UTF-8",
  ]);
});

it("BOM 문서는 UTF-8 BOM으로 표시하고, 큰 수에는 쉼표를 넣는다", () => {
  const text = "a".repeat(58_724);
  render(<StatusBar doc={loadedDocument("a.md", { text, bom: true, version: "v1" })} cursorOffset={0} />);
  expect(screen.getByText("UTF-8 BOM")).toBeTruthy();
  expect(screen.getByText("길이: 58,724")).toBeTruthy();
});
