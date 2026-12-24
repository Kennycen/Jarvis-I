// "Stop" said on its own, in many languages, is a stop; the same word inside a request isn't. Run: npm test -- stopwords
import assert from 'node:assert/strict';
import { isStop } from '../../src/voice/stopwords.mjs';

for (const t of ['stop', 'Stop!', 'Stop, stop.', 'stop stop stop', 'Okay, stop it please', 'Hey Jarvis, stop', 'Never mind.', 'Cancel that', 'Arrête !', 'arrêtez', "Arrête, s'il te plaît", '¡Para!', 'Hör auf', 'توقف', 'أَوقِف', 'रुको', '停', '止めて。', '멈춰', 'Стоп', '[noise] stop (cough)']) assert.ok(isStop(t), t);
for (const t of ['', 'Stop the timer', "Don't stop", 'Cancel my subscription', 'bus stop', 'stop and go', 'please', 'okay', 'para todos', '[BLANK_AUDIO]', null, undefined]) assert.ok(!isStop(t), String(t));
console.log('stopwords tests: passed');
