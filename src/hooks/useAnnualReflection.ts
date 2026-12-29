import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import type { YearlyReview } from "../types";
import { useEntries } from "./useEntries";

export const reflectionQuestions = {
  worthwhile: "What experiences made this year worthwhile?",
  proudOf: "What are you proud of?",
  learnedAboutYourself: "What have you learned about yourself?",
  challenges: "What challenges did you face, and what did they teach you?",
} satisfies Record<keyof NonNullable<YearlyReview["reflectionAnswers"]>, string>;

export const lookingAheadQuestions = {
  keep: "What would you like to keep?",
  leaveBehind: "What would you like to leave behind?",
  explore: "What would you like to explore?",
} satisfies Record<keyof NonNullable<YearlyReview["lookingAheadAnswers"]>, string>;

type Field = keyof typeof reflectionQuestions | keyof typeof lookingAheadQuestions | "reflectionText";
type Edits = Partial<Record<Field, string>>;

function mergeAnswers(keys: readonly Field[], stored: Edits = {}, edits: Edits) {
  const answers = { ...stored };
  for (const key of keys) {
    if (edits[key] === undefined) continue;
    if (edits[key].trim()) answers[key] = edits[key];
    else delete answers[key];
  }
  return Object.keys(answers).length ? answers : undefined;
}

export function useAnnualReflection(year: string) {
  const { getYearlyReview, saveYearlyReview, isLoading } = useEntries();
  const saved = getYearlyReview(year);
  const [edits, setEdits] = useState<Edits>({});
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const saving = status === "saving";
  const dirty = Object.keys(edits).length > 0;
  const stored = {
    ...saved?.reflectionAnswers,
    ...saved?.lookingAheadAnswers,
    reflectionText: saved?.reflectionText ?? "",
  };

  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Discard your unsaved changes to this year’s review?")) {
      blocker.proceed();
    } else {
      blocker.reset();
    }
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(field: Field, value: string) {
    setStatus("idle");
    setEdits((prev) => {
      const next = { ...prev };
      if (value === (stored[field] ?? "")) delete next[field];
      else next[field] = value;
      return next;
    });
  }

  const values = { ...stored, ...edits };
  async function save() {
    if (!dirty || saving || isLoading) return;
    setStatus("saving");
    try {
      await saveYearlyReview({
        year,
        reflectionText: values.reflectionText,
        reflectionAnswers: mergeAnswers(
          Object.keys(reflectionQuestions) as Field[], saved?.reflectionAnswers, edits
        ),
        lookingAheadAnswers: mergeAnswers(
          Object.keys(lookingAheadQuestions) as Field[], saved?.lookingAheadAnswers, edits
        ),
      });
      setEdits({});
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  return { values, change, save, status, dirty, saving };
}
