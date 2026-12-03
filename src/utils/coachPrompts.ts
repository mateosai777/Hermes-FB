/**
 * Randomized spoken prompts for the Hands-Free Audio Coach.
 *
 * A single fixed sentence ("Jak powiesz po angielsku: ...") sounds robotic,
 * so the coach rotates through a pool of natural phrasings and never repeats
 * the same template twice in a row.
 */

export type CoachPromptLanguage = 'pl' | 'en';

const PL_ASK_TEMPLATES = [
  'Jak powiesz po angielsku: {X}?',
  'A teraz: {X}. Jak to powiesz?',
  'Twoja kolej — {X}?',
  'Spróbuj powiedzieć: {X}.',
  'Co powiesz, gdy chcesz powiedzieć: {X}?',
  'Następne: {X}. Jak to ujmiesz po angielsku?',
  'Wyobraź sobie sytuację: {X}. Powiedz to po angielsku.',
  'Szybkie powtórzenie — {X}?',
];

const PL_RETRY_TEMPLATES = [
  'Jeszcze raz: {X}?',
  'Powtórka utrwalająca — {X}?',
  'Wróćmy do tego: {X}?',
];

const EN_ASK_TEMPLATES = [
  'How do you say: {X}?',
  'Now this one: {X}. How would you say it?',
  'Your turn — {X}?',
  'Try saying: {X}.',
  'What would you say to express: {X}?',
  'Next up: {X}. How would you put it in English?',
  'Picture this: {X}. Say it in English.',
  'Quick recall — {X}?',
];

const EN_RETRY_TEMPLATES = [
  'One more time: {X}?',
  'Quick review — {X}?',
  "Let's revisit this: {X}?",
];

/** Strips punctuation the TTS would otherwise read aloud and normalizes slashes. */
export function cleanTranslationForPrompt(translation: string, lang: CoachPromptLanguage): string {
  let text = String(translation || '')
    .replace(/[„”"“«»]/g, '')
    .replace(/\.{2,}|…/g, '')
    .replace(/[\s.?!,;:]+$/g, '')
    .trim();
  text = lang === 'pl' ? text.replace(/\s*\/\s*/g, ' lub ') : text.replace(/\s*\/\s*/g, ' or ');
  // A full stop in the middle of the prompt would be read as "kropka" by some voices.
  text = text.replace(/\.\s+/g, ', ');
  return text.replace(/\s{2,}/g, ' ').trim();
}

export interface CoachPromptResult {
  text: string;
  templateIndex: number;
}

/**
 * Builds a spoken prompt. Pass the previously used `avoidIndex` to guarantee
 * the same phrasing is not reused back-to-back.
 */
export function buildCoachPrompt(options: {
  lang: CoachPromptLanguage;
  translation: string;
  isRetry?: boolean;
  avoidIndex?: number;
}): CoachPromptResult {
  const { lang, translation, isRetry, avoidIndex = -1 } = options;
  const pool = lang === 'pl'
    ? isRetry
      ? PL_RETRY_TEMPLATES
      : PL_ASK_TEMPLATES
    : isRetry
    ? EN_RETRY_TEMPLATES
    : EN_ASK_TEMPLATES;

  const candidates = pool.map((_, index) => index).filter(index => index !== avoidIndex);
  const usable = candidates.length > 0 ? candidates : pool.map((_, index) => index);
  const templateIndex = usable[Math.floor(Math.random() * usable.length)];
  const cleanTranslation = cleanTranslationForPrompt(translation, lang);

  return {
    text: pool[templateIndex].replace('{X}', cleanTranslation),
    templateIndex,
  };
}
