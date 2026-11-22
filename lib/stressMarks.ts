const ACUTE = '\u0301';
const DIAERESIS = '\u0308';
const VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';

const isMark = (ch: string | undefined): boolean => ch === ACUTE || ch === DIAERESIS;
const isVowel = (ch: string | undefined): boolean => !!ch && VOWELS.includes(ch);
const isWordChar = (ch: string | undefined): boolean => !!ch && (/[а-яёА-ЯЁ]/.test(ch) || isMark(ch));
const isYo = (ch: string | undefined): boolean => ch === 'ё' || ch === 'Ё';

/**
 * Stress toggle for the letter at the caret (or the last vowel of a selection).
 * Returns the range to replace, its replacement and the caret after it; null when there is nothing to change.
 */
export function toggleStress(text: string, start: number, end: number): { from: number; to: number; insert: string; caret: number } | null {
  let target: number;

  if (start < end) {
    while (end < text.length && isMark(text[end])) end++;
    const sel = text.slice(start, end);
    if (/[\u0301\u0308]/.test(sel)) {
      const insert = sel.replace(/[\u0301\u0308]/g, '');
      return { from: start, to: end, insert, caret: start + insert.length };
    }
    let i = end - 1;
    while (i >= start && !isVowel(text[i])) i--;
    if (i < start) return null;
    target = i;
  } else {
    let c = start;
    while (c < text.length && isMark(text[c])) c++;
    let j = c - 1;
    while (j >= 0 && isMark(text[j])) j--;
    if (isVowel(text[j])) target = j;
    else if (isVowel(text[c])) target = c;
    else return null;
  }

  const after = target + 1;
  let m = after;
  while (m < text.length && isMark(text[m])) m++;
  if (m > after) return { from: target, to: m, insert: text[target], caret: after };

  let ws = target;
  while (ws > 0 && isWordChar(text[ws - 1])) ws--;
  let we = after;
  while (we < text.length && isWordChar(text[we])) we++;

  let word = '';
  let caretInWord = 0;
  for (let k = ws; k < we; k++) {
    const ch = text[k];
    if (isMark(ch)) continue;
    word += ch;
    if (k === target) {
      if (!isYo(ch)) word += ACUTE;
      caretInWord = word.length;
    }
  }

  if (word === text.slice(ws, we)) return null;
  return { from: ws, to: we, insert: word, caret: ws + caretInWord };
}
