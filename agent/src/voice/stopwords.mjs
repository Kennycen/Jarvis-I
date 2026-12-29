// @ts-check
// Whether everything somebody said was "stop", in many languages. "Stop the timer" is a request, not a stop.
//
// Ported from Freefall's src/freefall/audio/utterance.py (https://github.com/walidboulanouar/freefall), under this licence:
//
// MIT License. Copyright (c) 2026 Freefall contributors
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
// this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

/** @param {string} s small letters, no punctuation or accents, single spaces */
const plain = (s) => s.replace(/’/g, "'").toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/(?!['-])\p{P}/gu, ' ').replace(/\s+/g, ' ').replace(/^[ '-]+|[ '-]+$/g, '');

const WORDS = new Set([
  'stop', 'stop it', 'stop now', 'stop right now', 'stop that', 'cancel', 'cancel that', 'cancel it', 'abort', 'halt', 'never mind', 'nevermind', 'freeze',
  'arrête', 'arrêtez', 'arrête-toi', 'arrête toi', 'arrête ça', 'stoppe', 'annule', 'annuler',
  'para', 'pare', 'detente', 'alto', 'cancela', 'basta', 'parar', 'stopp', 'abbrechen', 'aufhören', 'hör auf',
  'توقف', 'وقف', 'قف', 'أوقف', 'اوقف', 'كفى', 'إلغاء', 'الغاء', 'ألغ', 'الغ', 'रुको', 'बंद करो', 'रुक जाओ',
  '停', '停止', '停下', '别动', '取消', '止めて', 'やめて', 'ストップ', '止まれ', '멈춰', '그만', '정지', 'стоп', 'остановись', 'хватит', 'отмена',
].map(plain));
const POLITE = "(?:hey|ok|okay|please|jarvis|s'il te plait|por favor|bitte|من فضلك)";
// "No, stop!", "wait, stop": what people say first when it does the wrong thing. Not before "pare", "parar" or "cancela":
// "no pare" means don't stop. No Arabic word for the same reason.
const BEFORE = '(?:(?:no|nope)(?!\\s+(?:pare|parar|cancela)(?:\\s|$))|wait|hold on|oh|just|non|attends|attendez|nein|warte|espera|нет|подожди)';
const LEAD = new RegExp(`^(?:(?:${POLITE}|${BEFORE})\\s+)+`), TRAIL = new RegExp(`(?:\\s+${POLITE})+$`);
// What speech-to-text writes for noise: [BLANK_AUDIO], (coughs), *laughs*, ♪.
const NOISE = /\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|[♪♫]+/g;

/** @param {unknown} text all of what they said */
export function isStop(text) {
  const s = plain(String(text ?? '').replace(NOISE, ' ')).replace(LEAD, '').replace(TRAIL, '').trim();
  if (WORDS.has(s)) return true;
  const w = s.split(' '); // "stop, stop"
  return w.length > 1 && w.length < 4 && new Set(w).size === 1 && WORDS.has(w[0]);
}

// "Wait", "hold on" and "that's enough" said while a task runs (also from Freefall: server/session.py in its pull request #2791).
const HALT = "(?:wait|hold on|hang on)(?: (?:a|one) (?:second|sec|moment|minute))?|pause|(?:that's |that is )?enough"
  + "|stop(?: (?:it|that|this|everything|the task|what(?:ever)? (?:you're|you are) doing|doing (?:that|this|it)|typing|clicking|scrolling|writing|moving|there|right there|immediately))?";
const HALTS = new RegExp(`(?:^| )(?:${HALT}|no no)(?= |$)`), ONLY_HALTS = new RegExp(`^(?:(?:${HALT}|no|oh|ok|okay|hey|please|just|now|jarvis)(?: |$))+$`);

/** Whether this means "stop" when something is running: a stop word, or "wait" and the like. With nothing running these are
 *  ordinary requests. @param {unknown} text all of what they said */
export function meansStop(text) {
  if (String(text ?? '').length > 100) return false;
  const s = plain(String(text ?? '').replace(NOISE, ' '));
  return isStop(text) || (HALTS.test(s) && ONLY_HALTS.test(s));
}
