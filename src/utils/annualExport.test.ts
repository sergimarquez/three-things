import { expect, it } from "vitest";
import type { Entry, MonthlyReflection } from "../types";
import { getYearSummary } from "./entries";
import { buildAnnualReport, renderMarkdown, renderPrintHtml } from "./annualExport";

function entry(id: string, date: string, text: string): Entry {
  return {
    id, date, time: "09:00",
    items: [{ text }, { text: "Star only", favorite: true }, { text: "Other" }],
  };
}

function review(month: string, selectedFavorites: string[]): MonthlyReflection {
  return { id: month, month, selectedFavorites, reflectionText: "", createdAt: "2025-01-01" };
}

const empty = {
  summary: getYearSummary([], [], "2025"),
  months: [],
  currentMonth: "2025-12",
  pending: new Set<string>(),
  values: {},
};

function printDocument(report: ReturnType<typeof buildAnnualReport>) {
  return new DOMParser().parseFromString(renderPrintHtml(report), "text/html");
}

it("groups only resolved monthly favorites in chronological order in both formats", () => {
  const summary = getYearSummary([
    entry("later", "2025-03-20", "Later"),
    entry("first-id", "2025-01-02", "First"),
    entry("earlier", "2025-03-01", "Earlier"),
  ], [
    review("2025-03", ["later-0", "earlier-0", "later-0", "gone-1", "later-9"]),
    review("2025-01", ["first-id-0", "first-id-1bad"]),
  ], "2025");
  const report = buildAnnualReport({ ...empty, summary, months: ["2025-03", "2025-01"] });
  const md = renderMarkdown(report);
  const doc = printDocument(report);
  expect(doc.title).toBe("Year in Review 2025 - 3Good");
  expect(doc.querySelector(".footer a")?.getAttribute("href")).toBe("https://threegood.netlify.app/");
  expect(doc.querySelectorAll(".stat-item")).toHaveLength(6);
  expect(md).toContain("Total gratitude items: 9");
  for (const text of [md, doc.body.textContent!]) {
    expect(text).toMatch(/Memories.*January 2025.*First.*March 2025.*Earlier.*Later.*Reflection.*Looking ahead/s);
    expect(text.match(/Later/g)).toHaveLength(1);
    expect(text).not.toContain("February");
    expect(text).not.toContain("Star only");
  }
});

it("exports pending and in-progress months with no completed reviews", () => {
  const summary = getYearSummary([
    entry("jan", "2025-01-03", "Unselected"),
    entry("dec", "2025-12-01", "Unselected"),
  ], [], "2025");
  const report = buildAnnualReport({
    ...empty, summary, months: ["2025-01", "2025-12"], pending: new Set(["2025-01"]),
  });
  for (const text of [renderMarkdown(report), printDocument(report).body.textContent!]) {
    expect(text).toMatch(/January 2025.*Monthly review pending/s);
    expect(text).toMatch(/December 2025.*In progress.*January 1, 2026/s);
    expect(text).not.toContain("Star only");
  }
});

it("retains historical notes without entries and skips unanswered questions", () => {
  const report = buildAnnualReport({
    ...empty, values: { reflectionText: "Old notes\nSecond line", proudOf: "  ", explore: "\n" },
  });
  const md = renderMarkdown(report);
  expect(md).toContain("### Additional reflections\n\nOld notes  \nSecond line");
  expect(md).not.toContain("?");
  const doc = printDocument(report);
  expect(doc.querySelectorAll("h3")).toHaveLength(1);
  expect(doc.querySelector(".reflection")?.textContent).toBe("Old notes\nSecond line");
});

it("preserves multiline answers and prints HTML-like user content as plain text", () => {
  const text = "One <script>bad()</script> & two\n" + "x".repeat(5000);
  const summary = getYearSummary([entry("a", "2025-01-02", text)], [review("2025-01", ["a-0"])], "2025");
  const report = buildAnnualReport({
    ...empty, summary, months: ["2025-01"], values: { challenges: text, keep: "Music\nFriends" },
  });
  const md = renderMarkdown(report);
  expect(md).toContain("What challenges did you face, and what did they teach you?");
  expect(md).toContain("What would you like to keep?\n\nMusic  \nFriends");
  expect(md).not.toContain("<script>");
  const doc = printDocument(report);
  expect(doc.querySelector("script")).toBeNull();
  expect(doc.querySelector(".moment-text")?.textContent).toBe(text);
  expect(doc.querySelector(".reflection")?.textContent).toBe(text);
  expect(doc.querySelectorAll(".reflection")[1].textContent).toBe("Music\nFriends");
});
