/**
 * Merge two transcripts of the same utterance stream without duplication.
 *
 * Fast-Talk runs two independent sources in parallel:
 *   1. the browser's streaming SpeechRecognition (instant interim text), and
 *   2. the Web Audio 16 kHz WAV capture → Whisper/Gemini (delayed, accurate).
 *
 * Naively concatenating them duplicates words, so we detect the longest suffix
 * of `base` that is a prefix of `incoming` and splice at that overlap.
 */
export function mergeTranscripts(base: string, incoming: string): string {
  const a = (base || '').trim();
  const b = (incoming || '').trim();
  if (!a) return b;
  if (!b) return a;
  if (a.toLowerCase().endsWith(b.toLowerCase())) return a;
  if (b.toLowerCase().startsWith(a.toLowerCase())) return b;

  const aWords = a.split(/\s+/);
  const bWords = b.split(/\s+/);
  const maxOverlap = Math.min(aWords.length, bWords.length, 12);

  for (let size = maxOverlap; size > 0; size--) {
    const aTail = aWords.slice(-size).join(' ').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '');
    const bHead = bWords.slice(0, size).join(' ').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, '');
    if (aTail && aTail === bHead) {
      return [...aWords, ...bWords.slice(size)].join(' ');
    }
  }

  return `${a} ${b}`.replace(/\s+/g, ' ').trim();
}
