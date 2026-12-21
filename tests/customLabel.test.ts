import { describe, expect, it } from "vitest";
import { BLANK_LABEL, LABEL_STOCKS, NEW_SHEET, parseSheet, runOf, sheetPages, type StockLayout } from "@/lib/customLabel";

const lab = (main: string, copies = 1) => ({ ...BLANK_LABEL, main, copies });

describe("label maker", () => {
  it("every stock fits on its page", () => {
    for (const f of Object.values(LABEL_STOCKS) as StockLayout[]) {
      expect(f.left + f.cols * f.w + (f.cols - 1) * f.colGap).toBeLessThanOrEqual(f.page.w + 1e-9);
      expect(f.top + f.rows * f.h + (f.rows - 1) * f.rowGap).toBeLessThanOrEqual(f.page.h + 1e-9);
    }
  });

  it("repeats copies, skips used spots and leaves blank labels out", () => {
    const pages = sheetPages({ ...NEW_SHEET, skip: 3, labels: [lab("A", 6), lab(" "), lab("B", 2)] });
    expect(pages.map((p) => p.length)).toEqual([10, 1]);
    expect(pages[0].slice(0, 4).map((l) => l?.main ?? null)).toEqual([null, null, null, "A"]);
    expect(pages[1][0]?.main).toBe("B");
    expect(sheetPages({ ...NEW_SHEET, skip: 3 })).toEqual([]);
  });

  it("never skips past the end of a smaller stock", () => {
    expect(sheetPages({ ...NEW_SHEET, stock: "thermal", skip: 9, labels: [lab("A")] })).toEqual([[lab("A")]]);
  });

  it("builds number and letter runs", () => {
    expect(runOf("1", "3")).toEqual(["1", "2", "3"]);
    expect(runOf("08", "10")).toEqual(["08", "09", "10"]);
    expect(runOf("A", "C")).toEqual(["A", "B", "C"]);
    for (const [a, b] of [["3", "1"], ["A", "3"], ["", "3"], ["C", "A"], ["1", "99999"], ["AB", ""]]) expect(runOf(a, b)).toBeNull();
  });

  it("ignores a damaged saved sheet", () => {
    expect(parseSheet(JSON.stringify(NEW_SHEET))).toEqual(NEW_SHEET);
    expect(parseSheet("{oops")).toBeNull();
    expect(parseSheet('{"stock":"9999"}')).toBeNull();
    expect(parseSheet(null)).toBeNull();
  });
});
