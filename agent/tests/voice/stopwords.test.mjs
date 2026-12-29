// "Stop" said on its own, in many languages, is a stop; the same word inside a request isn't. Run: npm test -- stopwords
import assert from 'node:assert/strict';
import { isStop, meansStop } from '../../src/voice/stopwords.mjs';

for (const t of ['stop', 'Stop!', 'Stop, stop.', 'stop stop stop', 'Okay, stop it please', 'Hey Jarvis, stop', 'Never mind.', 'Cancel that', 'Arrête !', 'arrêtez', "Arrête, s'il te plaît", '¡Para!', 'Hör auf', 'توقف', 'أَوقِف', 'रुको', '停', '止めて。', '멈춰', 'Стоп', '[noise] stop (cough)']) assert.ok(isStop(t), t);
for (const t of ['', 'Stop the timer', "Don't stop", 'Cancel my subscription', 'bus stop', 'stop and go', 'please', 'okay', 'para todos', '[BLANK_AUDIO]', null, undefined]) assert.ok(!isStop(t), String(t));
// What people say first when it does the wrong thing (Freefall's pull request #2771).
for (const t of ['No, stop.', 'No, no, stop!', 'Nope, stop it.', 'Wait, stop!', 'Wait, no, cancel that.', 'Hold on, stop.', 'Oh, stop.', 'Just stop.', 'Okay, just stop, please.', 'Stop right now!', 'Non, arrête !', 'Attends, arrête.', 'Nein, stopp!', 'Warte, hör auf.', 'Espera, para.', 'Нет, стоп!']) assert.ok(isStop(t), t);
for (const t of ['No.', 'Wait.', 'Oh no.', 'No, stop the timer', 'Just stop the music', 'No, type stop', "Don't stop.", 'No pare.', 'No parar.', 'Não pare.', 'No cancela', 'لا توقف', 'Stop right now and then']) assert.ok(!isStop(t), t);
// While a task runs, these can only mean stop as well (#2791).
for (const t of ['Stop', 'Wait.', 'Wait, wait!', 'Hold on.', 'No, no, no!', 'Oh no, wait!', 'Pause.', "Okay, that's enough.", 'That’s enough', 'Enough!', 'Stop typing.', 'Stop doing that!', 'Wait, stop clicking.', 'Stop right there.', 'Hold on a second.', 'Stop everything.', "Stop what you're doing.", 'Jarvis, wait']) assert.ok(meansStop(t), t);
for (const t of ['', null, 'No.', 'Okay.', 'Please.', "Don't stop.", "Don't wait.", 'Stop after the third line.', 'Stop the timer.', 'Wait for the page to load.', 'Pause the music.', "That's enough for the first page, open the next one.", 'Type wait.', 'wait '.repeat(5000)]) assert.ok(!meansStop(t), String(t).slice(0, 40));
console.log('stopwords tests: passed');
