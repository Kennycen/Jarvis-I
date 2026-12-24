// Google's full-duplex voice takes only JPEG pictures, so a PNG is turned into one before it is sent.
import assert from 'node:assert/strict';
import { jpegOf } from '../../src/core/tools.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
assert.equal(await jpegOf('abc', 'image/jpeg'), 'abc', 'a JPEG goes as it is');
if (process.platform === 'darwin') {
  const out = Buffer.from(await jpegOf(PNG, 'image/png'), 'base64');
  assert.deepEqual([...out.subarray(0, 3)], [0xff, 0xd8, 0xff], 'a PNG comes back as a JPEG');
}
console.log('jpegof tests: passed');
