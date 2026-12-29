// A fetched page as words only: no picture links, no addresses behind words, no lines that only name a photographer.
// Run: npm test -- webtext
import assert from 'node:assert/strict';
import { cleanPage } from '../../../src/skills/builtin/webtext.mjs';

const page = '# The title\n\n![A man (left) speaks](https://x.example/a_(1).jpg?url=https%3A%2F%2Fy)\n\nA man speaks. **Alex Brandon/AP** ****hide caption****\n\nThe council [criticized](https://x.example/b) the *strikes* on Monday.\n\n\n\nIt meets **today**.\n\n[](https://x.example/c)';
assert.equal(cleanPage(page), 'The title\n\nThe council criticized the strikes on Monday.\n\nIt meets today.');
assert.equal(cleanPage('2 * 3 * 4 and snake_case_name'), '2 * 3 * 4 and snake_case_name', 'sums and names stay');
assert.equal(cleanPage(''), '');
console.log('webtext ok');
