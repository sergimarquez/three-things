import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import Archive from "./Archive";
import MonthlyReviewPage from "./MonthlyReviewPage";

const save = vi.fn();
const entries = [1, 2, 3].map((day) => ({
  id: `entry-${day}`,
  date: `2024-01-0${day}`,
  time: "12:00",
  items: [0, 1, 2].map((index) => ({ text: `Moment ${day}-${index}`, favorite: true })),
}));
const starred = entries.flatMap((entry) =>
  entry.items.map((item, itemIndex) => ({ ...item, entryId: entry.id, itemIndex }))
);
const review = {
  id: "review",
  month: "2024-01",
  selectedFavorites: ["entry-1-0"],
  reflectionText: "January notes",
  createdAt: "2024-02-01T00:00:00Z",
};

const data = {
  entries,
  monthlyReflections: [review],
  getEntriesForMonth: () => entries,
  getStarredItemsForMonth: () => starred,
  getMonthlyReflection: () => data.monthlyReflections[0],
  saveMonthlyReflection: save,
};

vi.mock("../hooks/useEntries", () => ({ useEntries: () => data, DATA_VERSION: "1" }));

function openPage(path = "/monthly-review/2024-01") {
  render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <Routes>
        <Route path="/archive" element={<Archive />} />
        <Route path="/monthly-review/:month" element={<MonthlyReviewPage />} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  save.mockClear();
  data.monthlyReflections = [review];
});

it("allows temporary over-selection and saves only after returning to five", async () => {
  vi.useFakeTimers();
  data.monthlyReflections = [];
  openPage();
  const button = screen.getByRole("button", { name: "Save Monthly Review" });
  expect(button).toBeDisabled();
  const moments = screen.getAllByRole("button", { name: /Moment \d/ });
  moments.slice(0, 7).forEach((moment) => fireEvent.click(moment));
  expect(screen.getByText("7/5")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("deselect 2 moments");
  moments.forEach((moment) => expect(moment).toBeEnabled());
  expect(button).toBeDisabled();
  fireEvent.click(button);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(save).not.toHaveBeenCalled();

  fireEvent.click(moments[0]);
  expect(screen.getByRole("status")).toHaveTextContent("deselect 1 moment to continue");
  expect(button).toBeDisabled();
  fireEvent.click(moments[1]);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
  expect(button).toBeEnabled();
  fireEvent.click(button);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(save).toHaveBeenCalledWith({
    month: "2024-01",
    selectedFavorites: ["entry-1-2", "entry-2-0", "entry-2-1", "entry-2-2", "entry-3-0"],
    reflectionText: "",
  });
});

it("accepts a single selection when fewer than five moments are available", () => {
  vi.spyOn(data, "getStarredItemsForMonth").mockReturnValue(starred.slice(0, 3));
  openPage();
  expect(screen.getByText("1/5")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save Monthly Review" })).toBeEnabled();
});

it("keeps the mixed Journal and its filters while providing direct access to reviews", async () => {
  openPage("/archive");
  expect(screen.getByText("Moment 2-0")).toBeInTheDocument();
  expect(screen.getByText("January notes")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Filters"));
  fireEvent.click(screen.getByLabelText("Show monthly reviews"));
  expect(screen.queryByText("January notes")).toBeNull();
  fireEvent.click(screen.getByText("Monthly reviews"));
  expect(screen.queryByText("Moment 2-0")).toBeNull();
  expect(screen.getByText("January notes")).toBeInTheDocument();
  fireEvent.click(screen.getByText("All entries"));
  expect(screen.getByLabelText("Show monthly reviews")).not.toBeChecked();
  fireEvent.click(screen.getByText("Monthly reviews"));
  fireEvent.click(screen.getByRole("button", { name: "Edit monthly review for January 2024" }));
  expect(await screen.findByDisplayValue("January notes")).toBeInTheDocument();
  expect(screen.getByText("1/5")).toBeInTheDocument();
});

it("shows a dedicated empty state when no monthly reviews exist", () => {
  data.monthlyReflections = [];
  openPage("/archive");
  fireEvent.click(screen.getByText("Monthly reviews"));
  expect(screen.getByText("No monthly reviews yet.")).toBeInTheDocument();
});

it("counts only distinct valid selections and retains a saved item without a star", () => {
  const keys = ["entry-1-2", "entry-1-2", "missing-0", "entry-2-3", "entry-1-0bad"];
  data.monthlyReflections = [{ ...review, selectedFavorites: keys }];
  vi.spyOn(data, "getStarredItemsForMonth").mockReturnValue([]);
  openPage();
  expect(screen.getByText("1/5")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Moment 1-2"));
  expect(screen.getByText("0/5")).toBeInTheDocument();
  expect(keys).toHaveLength(5);
  expect(save).not.toHaveBeenCalled();
});

it("blocks direct links to the current month", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2024, 11, 31, 23, 59));
  openPage("/monthly-review/2024-12");
  expect(screen.getByText(/after the month ends/)).toBeInTheDocument();
  expect(screen.queryByText("Save Monthly Review")).toBeNull();
});
