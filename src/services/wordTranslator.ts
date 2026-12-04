/**
 * Instant word translation for chat bubbles.
 *
 * 1. `WORD_DICTIONARY` — generated from the whole drill corpus (836 words),
 *    so tapping a word in a phrase is answered locally with zero latency.
 * 2. localStorage cache — every AI answer is remembered for future taps.
 * 3. `/api/buddy/translate-word` — AI fallback for words outside the corpus.
 */

import { WORD_DICTIONARY } from '../data/wordDictionary';

const CACHE_KEY = 'fluent_buddy_word_translations_v1';

type Cache = Record<string, string>;

let memoryCache: Cache | null = null;

function loadCache(): Cache {
  if (memoryCache) return memoryCache;
  let parsed: Cache = {};
  if (typeof localStorage !== 'undefined') {
    try {
      parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
    } catch {
      parsed = {};
    }
  }
  memoryCache = parsed;
  return parsed;
}

function persist(word: string, translation: string) {
  const cache = loadCache();
  cache[word] = translation;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // quota exceeded — memory cache still serves this session
  }
}

export function normalizeWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/^[^\p{L}]+|[^\p{L}']+$/gu, '');
}

/** Synchronous lookup: corpus dictionary → local cache. */
export function lookupWordSync(raw: string): string | null {
  const word = normalizeWord(raw);
  if (!word) return null;
  if (WORD_DICTIONARY[word]) return WORD_DICTIONARY[word];
  const cached = loadCache()[word];
  return cached || null;
}

export interface WordTranslation {
  word: string;
  translation: string;
  source: 'dictionary' | 'cache' | 'ai';
  error?: string;
}

export async function translateWord(
  raw: string,
  context: string,
  credentials: { apiKey?: string; groqApiKey?: string } = {}
): Promise<WordTranslation> {
  const word = normalizeWord(raw);
  if (!word) return { word: raw, translation: '', source: 'dictionary', error: 'empty' };

  if (WORD_DICTIONARY[word]) {
    return { word, translation: WORD_DICTIONARY[word], source: 'dictionary' };
  }

  const cached = loadCache()[word];
  if (cached) return { word, translation: cached, source: 'cache' };

  try {
    const res = await fetch('/api/buddy/translate-word', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        word,
        context,
        apiKey: credentials.apiKey,
        groqApiKey: credentials.groqApiKey
      })
    });
    const data = await res.json().catch(() => ({}));
    const translation = String(data?.translation || '').trim();
    if (res.ok && translation) {
      persist(word, translation);
      return { word, translation, source: 'ai' };
    }
    return {
      word,
      translation: '',
      source: 'ai',
      error: data?.error || 'Nie udało się przetłumaczyć słowa.'
    };
  } catch {
    return { word, translation: '', source: 'ai', error: 'Brak połączenia z serwerem.' };
  }
}

export function dictionarySize(): number {
  return Object.keys(WORD_DICTIONARY).length;
}
