import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import type { Entry, MonthlyReflection } from "../types";
import { getReviewPromptYear, getReviewYears, getYearSummary, resolveFavorites } from "../utils/entries";
import YearReview from "./YearReview";

const entry: Entry = {
  id: "entry-with-dashes",
  date: "2025-11-15",
  time: "09:00",
  items: [{ text: "Star only", favorite: true }, { text: "Chosen" }, { text: "Also chosen" }],
};
const yearlyReviews = [{
  id: "annual", year: "2023", reflectionText: "Notes without entries", createdAt: "2024-01-01",
}];
const data = {
  entries: [entry, { ...entry, id: "dec", date: "2025-12-01" }],
  monthlyReflections: [] as MonthlyReflection[],
  yearlyReviews,
  getYearlyReview: (year: string) => yearlyReviews.find((r) => r.year === year),
  getYearSummary: (year: string) => getYearSummary(data.entries, data.monthlyReflections, year),
};
vi.mock("../hooks/useEntries", () => ({ useEntries: () => data }));

function reviewPage() {
  const router = createMemoryRouter([{ path: "/", element: <YearReview /> }]);
  return <RouterProvider router={router} future={{ v7_startTransition: true }} />;
}

afterEach(() => {
  vi.useRealTimers();
  data.monthlyReflections = [];
});

it.each([
  [new Date(2025, 10, 30, 23, 59), ["2023"], null],
  [new Date(2025, 11, 1, 0, 0), ["2025", "2023"], "2025"],
  [new Date(2025, 11, 31, 23, 59), ["2025", "2023"], "2025"],
  [new Date(2026, 0, 1), ["2025", "2023"], "2025"],
  [new Date(2026, 1, 1), ["2025", "2023"], null],
])("uses local year boundaries and reminder dates at %s", (date, years, prompt) => {
  expect(getReviewYears([entry], [], yearlyReviews, date)).toEqual(years);
  expect(getReviewPromptYear(date)).toBe(prompt);
});

it("keeps every valid key once without modifying the source", () => {
  const keys = ["gone-1", "entry-with-dashes-2", "entry-with-dashes-2", "entry-with-dashes-3",
    "entry-with-dashes--1", "entry-with-dashes-1junk", "entry-with-dashes-1", "broken"];
  Object.freeze(keys);
  expect(resolveFavorites([entry], keys).map((item) => item.text)).toEqual(["Also chosen", "Chosen"]);
});

it("opens December without monthly reviews and keeps saved years with no entries accessible", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2025, 11, 1));
  render(reviewPage());
  const select = screen.getByRole("combobox");
  expect(select).toHaveValue("2025");
  expect(screen.getByText("Monthly review pending")).toBeInTheDocument();
  expect(screen.getByText("Create review")).toHaveAttribute("href", "/monthly-review/2025-11");
  expect(screen.getByText("December 2025")).toBeInTheDocument();
  expect(screen.queryByText("Star only")).toBeNull();
  fireEvent.change(select, { target: { value: "2023" } });
  fireEvent.click(screen.getByRole("tab", { name: "Reflection" }));
  await waitFor(() => expect(screen.getByDisplayValue("Notes without entries")).toBeInTheDocument());
});

it("updates the monthly selection and never substitutes stars for deleted moments", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2025, 11, 10));
  const review = {
    id: "nov", month: "2025-11", createdAt: "2025-12-01", reflectionText: "",
    selectedFavorites: ["entry-with-dashes-1", "gone-0"],
  };
  data.monthlyReflections = [review];
  const { rerender } = render(reviewPage());
  expect(screen.getByText("Chosen")).toBeInTheDocument();
  expect(screen.getByText("Edit review")).toHaveAttribute("href", "/monthly-review/2025-11");
  data.monthlyReflections = [{ ...review, selectedFavorites: ["gone-0"] }];
  rerender(reviewPage());
  expect(screen.queryByText("Chosen")).toBeNull();
  expect(screen.queryByText("Star only")).toBeNull();
  expect(screen.getByText("Edit review")).toBeInTheDocument();
});

it("shows December in progress until the first local midnight of January", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2025, 11, 31, 23, 59, 59));
  const { container, rerender } = render(reviewPage());
  expect(screen.getByText("In progress")).toBeInTheDocument();
  expect(screen.getByText("Monthly Review available on January 1, 2026")).toBeInTheDocument();
  const decemberLink = () => container.querySelector('a[href="/monthly-review/2025-12"]');
  expect(decemberLink()).toBeNull();

  vi.setSystemTime(new Date(2026, 0, 1));
  rerender(reviewPage());
  expect(screen.queryByText("In progress")).toBeNull();
  expect(decemberLink()).toHaveTextContent("Create review");
});
