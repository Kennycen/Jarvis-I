// Which processes belong to a command (proctree.mjs), from a made-up process list. Nothing is ended here. Run: npm test
import assert from 'node:assert/strict';
import { descendants } from '../../src/core/proctree.mjs';

const table = '    1     0\n  100     1\n  101   100\n  102   101\n  103   100\n  200     1\n  201   200\n\n';
assert.deepEqual(descendants(100, table).sort(), [101, 102, 103], 'children and theirs, nobody else\'s');
assert.deepEqual(descendants(201, table), []);
assert.deepEqual(descendants(100, '100 100\n101 100\n100 101'), [101], 'a loop in the list ends');
assert.deepEqual(descendants(100, 'garbage\n0 100\n1 100\n-5 100'), [], 'never the system\'s own, or a number that means everything');
console.log('proctree tests: passed');
