import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { EntriesProvider } from "../context/EntriesContext";
import { STORAGE_KEYS } from "../types";
import YearReview from "./YearReview";
import Export from "./Export";
import Archive from "./Archive";

const records = new Map<string, string>();
const storage = {
  get: async (key: string) => records.get(key) ?? null,
  set: async (key: string, value: string): Promise<{ success: boolean; error?: { type: string; message: string } }> => {
    records.set(key, value);
    return { success: true };
  },
};
vi.mock("../context/StorageContext", () => ({ useStorage: () => storage }));

const key = STORAGE_KEYS.YEARLY_REVIEWS;
const legacy = {
  id: "original", year: "2022", createdAt: "2023-01-02", reflectionText: "Original notes",
};
const saved = () => JSON.parse(records.get(key) ?? "[]");
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const write = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Save Reflection" }));
  await screen.findByText("Yearly reflection saved");
};

function open(path = "/year-review") {
  const router = createMemoryRouter([
    { path: "/year-review", element: <YearReview /> },
    { path: "/streak", element: <p>Progress page</p> },
    { path: "/export", element: <Export /> },
    { path: "/archive", element: <Archive /> },
  ], { initialEntries: [path] });
  return render(
    <EntriesProvider>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </EntriesProvider>
  );
}

afterEach(() => {
  records.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps edits across tabs and explicitly saves, edits and clears partial answers", async () => {
  records.set(key, JSON.stringify([legacy]));
  const page = open();
  expect(await screen.findByRole("tab", { name: "Memories" })).toHaveAttribute("aria-selected", "true");
  openTab("Reflection");
  expect(screen.getAllByRole("textbox")).toHaveLength(5);
  expect(screen.getByLabelText("Additional reflections")).toHaveValue("Original notes");
  write("What are you proud of?", "Learning\nto swim");
  openTab("Looking ahead");
  expect(screen.getAllByRole("textbox")).toHaveLength(3);
  write("What would you like to keep?", "Practice");
  openTab("Memories");
  openTab("Reflection");
  expect(screen.getByLabelText("What are you proud of?")).toHaveValue("Learning\nto swim");
  expect(saved()).toEqual([legacy]);
  await save();
  expect(saved()).toEqual([{
    ...legacy, reflectionAnswers: { proudOf: "Learning\nto swim" },
    lookingAheadAnswers: { keep: "Practice" },
  }]);
  page.unmount();
  open();
  await screen.findByRole("tab", { name: "Reflection" });
  openTab("Reflection");
  write("What are you proud of?", "Edited");
  write("Additional reflections", "");
  openTab("Looking ahead");
  expect(screen.getByLabelText("What would you like to keep?")).toHaveValue("Practice");
  write("What would you like to keep?", "");
  await save();
  expect(saved()).toEqual([{ ...legacy, reflectionText: "", reflectionAnswers: { proudOf: "Edited" } }]);
  openTab("Reflection");
  write("What are you proud of?", "");
  await save();
  expect(saved()).toEqual([{ ...legacy, reflectionText: "" }]);
});

it("warns before reload, leaving or changing years, and isolates drafts by year", async () => {
  records.set(key, JSON.stringify([legacy, { ...legacy, id: "older", year: "2021", reflectionText: "Older" }]));
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  open();
  const select = await screen.findByRole("combobox");
  openTab("Reflection");
  write("Additional reflections", "Draft");
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByText("Progress"));
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  fireEvent.change(select, { target: { value: "2021" } });
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(2));
  expect(select).toHaveValue("2022");
  expect(screen.getByLabelText("Additional reflections")).toHaveValue("Draft");
  confirm.mockReturnValue(true);
  fireEvent.change(select, { target: { value: "2021" } });
  await screen.findByDisplayValue("Older");
  expect(saved()[0]).toEqual(legacy);
  fireEvent.click(screen.getByText("Progress"));
  await screen.findByText("Progress page");
  expect(confirm).toHaveBeenCalledTimes(3);
});

it("retains the draft after a failed save and allows retry", async () => {
  records.set(key, JSON.stringify([legacy]));
  open();
  await screen.findByRole("tab", { name: "Looking ahead" });
  openTab("Looking ahead");
  write("What would you like to explore?", "Art");
  vi.spyOn(storage, "set").mockResolvedValueOnce({
    success: false, error: { type: "unknown", message: "Failed" },
  });
  fireEvent.click(screen.getByText("Save Reflection"));
  await screen.findByText(/Could not save/);
  expect(screen.getByLabelText("What would you like to explore?")).toHaveValue("Art");
  expect(saved()).toEqual([legacy]);
  await save();
  expect(saved()[0].lookingAheadAnswers).toEqual({ explore: "Art" });
});

it("round-trips reviews without journal entries through JSON download and Journal import", async () => {
  const reviews = [legacy, {
    ...legacy, year: "2021", id: "older",
    reflectionAnswers: { worthwhile: "Friends\nFamily", challenges: "Moving" },
    lookingAheadAnswers: { leaveBehind: "Haste", explore: "Música" },
  }];
  records.set(key, JSON.stringify(reviews));
  const download = vi.fn<(blob: Blob) => string>().mockReturnValue("blob:backup");
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = download;
    static revokeObjectURL = vi.fn();
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const page = open("/export");
  fireEvent.click(await screen.findByText("Download Export"));
  await waitFor(() => expect(download).toHaveBeenCalled());
  const file = new File([download.mock.calls[0][0]], "backup.json", { type: "application/json" });
  page.unmount();
  records.clear();
  const { container } = open("/archive");
  await screen.findByText("Your journal is empty");
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
  await waitFor(() => expect(saved()).toEqual(reviews));
});

it("waits for annual data and preserves untouched answers when a refresh arrives", async () => {
  let finishLoad!: (value: string) => void;
  const delayed = new Promise<string>((resolve) => { finishLoad = resolve; });
  vi.spyOn(storage, "get").mockImplementation(async (name) =>
    name === key ? delayed : records.get(name) ?? null
  );
  open();
  expect(screen.getByText("Loading...")).toBeInTheDocument();
  expect(screen.queryByRole("textbox")).toBeNull();
  finishLoad(JSON.stringify([legacy]));
  await screen.findByRole("tab", { name: "Reflection" });
  openTab("Reflection");
  write("What are you proud of?", "Local draft");
  const refreshed = {
    ...legacy, reflectionText: "New notes", lookingAheadAnswers: { keep: "Walks" },
  };
  vi.restoreAllMocks();
  records.set(key, JSON.stringify([refreshed]));
  window.dispatchEvent(new Event("reloadMonthlyReflections"));
  await screen.findByDisplayValue("New notes");
  expect(screen.getByLabelText("What are you proud of?")).toHaveValue("Local draft");
  await save();
  expect(saved()).toEqual([{ ...refreshed, reflectionAnswers: { proudOf: "Local draft" } }]);
});

it("creates a review with only one Looking ahead answer", async () => {
  records.set(STORAGE_KEYS.ENTRIES, JSON.stringify([{
    id: "day", date: "2021-08-03", time: "09:15",
    items: [{ text: "One" }, { text: "Two" }, { text: "Three" }],
  }]));
  open();
  await screen.findByRole("tab", { name: "Looking ahead" });
  openTab("Looking ahead");
  write("What would you like to leave behind?", "Rushing");
  await save();
  expect(saved()[0]).toMatchObject({
    year: "2021", reflectionText: "", lookingAheadAnswers: { leaveBehind: "Rushing" },
  });
  expect(saved()[0]).not.toHaveProperty("reflectionAnswers");
});

it("exports the live draft from every tab without writing it to storage", async () => {
  records.set(key, JSON.stringify([legacy]));
  const download = vi.fn<(blob: Blob) => string>().mockReturnValue("blob:annual");
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = download;
    static revokeObjectURL = vi.fn();
  });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const print = vi.fn();
  const doc = document.implementation.createHTMLDocument();
  vi.spyOn(window, "open").mockReturnValue({ document: doc, print, focus: vi.fn() } as unknown as Window);
  open();
  await screen.findByRole("tab", { name: "Memories" });
  openTab("Reflection");
  write("What are you proud of?", "My draft");
  write("Additional reflections", "Updated notes");
  expect(screen.getByText(/Exports include your unsaved changes/)).toBeInTheDocument();
  openTab("Looking ahead");
  write("What would you like to explore?", "New places");
  fireEvent.click(screen.getByRole("button", { name: "Markdown" }));
  expect(click.mock.instances[0]).toHaveAttribute("download", "year-review-2022.md");
  const reader = new FileReader();
  reader.readAsText(download.mock.calls[0][0]);
  await waitFor(() => expect(reader.readyState).toBe(FileReader.DONE));
  openTab("Memories");
  fireEvent.click(screen.getByRole("button", { name: "PDF" }));
  await waitFor(() => expect(print).toHaveBeenCalledOnce());
  for (const text of [reader.result, doc.body.textContent]) {
    expect(text).toContain("My draft");
    expect(text).toContain("Updated notes");
    expect(text).toContain("New places");
    expect(text).not.toContain("Original notes");
  }
  expect(saved()).toEqual([legacy]);
  expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
});

it("keeps the draft on its original year when a refresh adds a newer default", async () => {
  records.set(key, JSON.stringify([legacy]));
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  open();
  await screen.findByRole("combobox");
  openTab("Reflection");
  write("Additional reflections", "Draft for 2022");
  const newer = { ...legacy, id: "newer", year: "2023", reflectionText: "Newer notes" };
  records.set(key, JSON.stringify([legacy, newer]));
  window.dispatchEvent(new Event("storageDataChanged"));
  await screen.findByRole("option", { name: "2023" });
  expect(screen.getByRole("combobox")).toHaveValue("2022");
  expect(screen.getByLabelText("Additional reflections")).toHaveValue("Draft for 2022");
  expect(confirm).not.toHaveBeenCalled();
  await save();
  expect(saved()).toEqual([{ ...legacy, reflectionText: "Draft for 2022" }, newer]);
});

it("persists legacy entry repairs once without rewriting monthly favorites", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const entry = {
    date: "2022-01-03",
    items: [{ text: "One" }, { text: "Two" }, { text: "Three" }],
  };
  records.set(STORAGE_KEYS.ENTRIES, JSON.stringify([entry]));
  const monthly = JSON.stringify([{
    id: "jan", month: "2022-01", selectedFavorites: ["gone-0", "gone-0"],
    reflectionText: "", createdAt: "2022-02-01",
  }]);
  records.set(STORAGE_KEYS.MONTHLY_REFLECTIONS, monthly);
  const set = vi.spyOn(storage, "set");
  const page = open();
  await screen.findByRole("combobox");
  const repaired = records.get(STORAGE_KEYS.ENTRIES)!;
  expect(JSON.parse(repaired)).toMatchObject([{ ...entry, id: expect.any(String), time: expect.any(String) }]);
  page.unmount();
  open();
  await screen.findByRole("combobox");
  expect(set).toHaveBeenCalledTimes(1);
  expect(records.get(STORAGE_KEYS.ENTRIES)).toBe(repaired);
  expect(records.get(STORAGE_KEYS.MONTHLY_REFLECTIONS)).toBe(monthly);
});
