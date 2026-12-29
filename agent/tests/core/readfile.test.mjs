// read_file is for text: for a PDF, a picture or a recording it says which tool reads those, instead of handing over noise.
// Run: npm test -- readfile
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTools } from '../../src/core/tools.mjs';

const no = async () => {}, dir = await fs.mkdtemp(path.join(os.homedir(), 'read-'));
const { tools } = createTools({ allowActions: () => false, ui: () => {}, ask: no, openUrl: no, onCommitments: no, showList: no, fmtWhen: String, commitmentsText: () => '', userName: 'Sam' });
const read = (n) => tools.find((t) => t.name === 'read_file').execute({ path: path.join(dir, n) }, {});
await fs.writeFile(path.join(dir, 'a.pdf'), '%PDF-1.7\n%\0\0'); await fs.writeFile(path.join(dir, 'blob'), Buffer.from([1, 0, 2, 0])); await fs.writeFile(path.join(dir, 'a.txt'), 'hello');
await assert.rejects(read('a.pdf'), /work_on_file/); await assert.rejects(read('blob'), /work_on_file/); assert.equal(await read('a.txt'), 'hello');
await fs.rm(dir, { recursive: true });
console.log('read_file ok');
process.exit(0);
