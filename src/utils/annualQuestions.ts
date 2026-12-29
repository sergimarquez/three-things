import type { YearlyReview } from "../types";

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

export const reflectionFields = { ...reflectionQuestions, reflectionText: "Additional reflections" };

export type Field = keyof typeof reflectionQuestions | keyof typeof lookingAheadQuestions | "reflectionText";
