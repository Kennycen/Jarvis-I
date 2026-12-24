// The sealed frame a visual's program runs in: what its page may do, and that a program can't end its own script.
// Run: npm test -- visuals/frame
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../../../apps/desktop/ui/visual/${f}`, import.meta.url), 'utf8');
const window = { Jarvis: {} };
vm.runInNewContext(read('frame.js'), { window });
const { page } = window.Jarvis.visualFrame;
const plain = { kit: 'var a = 1;', css: 'p { color: red }', program: 'k.text("hi")', lang: 'en', reduced: false, fonts: '' };

const html = page(plain);
const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
assert.equal(policy, "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'");
assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'the policy comes before any script');
assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/, 'nothing points at the internet');
assert.ok(html.indexOf('var a = 1;') < html.indexOf('k.text("hi")'), 'the kit comes before the program');

const tricky = page({ ...plain, kit: '', css: '</style><script>x</script>', program: 'a("</script><!--<script>", "</SCRIPT >")' });
assert.equal((tricky.match(/<\/script/gi) ?? []).length, 2, 'the program cannot end its own script');
assert.equal((tricky.match(/<script/gi) ?? []).length, 2, 'or start another');
assert.doesNotMatch(tricky, /<!--/);
assert.equal(vm.runInNewContext(`(${JSON.stringify(['</script>'])})[0]`), '</script>');
{
  // What the program says is unchanged by the escaping.
  const body = page({ ...plain, program: 'out.push("</script><!--")' }).match(/<script id="program">([\s\S]*?)<\/script>/)[1], out = [];
  vm.runInNewContext(body, { out, JarvisKit: { run: (f) => f({}) } });
  assert.deepEqual(out, ['</script><!--']);
}
assert.match(page({ ...plain, lang: '"><script>' }), /<html lang="en"/, 'an odd language is English');
assert.match(page({ ...plain, lang: 'ar' }), /<html lang="ar" dir="rtl"/);

const host = read('visual.js');
assert.match(host, /setAttribute\('sandbox', 'allow-scripts'\)/);
assert.doesNotMatch(host, /allow-same-origin|innerHTML/);
assert.match(host, /e\.source !== /, 'messages count only from the frame that is up or coming');
console.log('visual frame tests: passed');
