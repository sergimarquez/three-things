import { useEntries } from "./useEntries";
import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import { reflectionQuestions, lookingAheadQuestions, type Field } from "../utils/annualQuestions";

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
