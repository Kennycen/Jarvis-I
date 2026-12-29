// What Jarvis writes (Markdown) as a page for a PDF: everything escaped, only links to the web or to mail.
// Run: npm test -- pagehtml
import assert from 'node:assert/strict';
import { pageHtml } from '../../../src/skills/builtin/pagehtml.mjs';

const body = (md) => /<body>([\s\S]*)<\/body>/.exec(pageHtml({ title: 'T', text: md, under: 'Made by Jarvis' }))[1].replace(/^[\s\S]*?class="under">[^<]*<\/p>\n?/, '');
assert.match(pageHtml({ title: 'A <b> & "c"', text: '', under: 'x' }), /<h1>A &lt;b&gt; &amp; &quot;c&quot;<\/h1>/);
assert.match(body('## One\n### Two\n#### Three'), /<h2>One<\/h2>\s*<h3>Two<\/h3>\s*<h3>Three<\/h3>/);
assert.match(body('one\ntwo\n\nthree'), /<p>one two<\/p>\s*<p>three<\/p>/);
assert.match(body('**bold** and *thin* and `x*y*z` and snake_case_name'), /<b>bold<\/b> and <i>thin<\/i> and <code>x\*y\*z<\/code> and snake_case_name/);
assert.match(body('2 * 3 * 4 = 24'), /2 \* 3 \* 4 = 24/);
// The title once, also when the text starts with it.
assert.doesNotMatch(body('# T\nhello'), /<h1>/);
// Nothing the model or a web page wrote becomes part of the page's own code.
assert.match(body('<script>alert(1)</script> <img src=x>'), /&lt;script&gt;alert\(1\)&lt;\/script&gt; &lt;img src=x&gt;/);
assert.match(body('[NPR](https://npr.org/a?b=1&c=2)'), /<a href="https:\/\/npr\.org\/a\?b=1&amp;c=2">NPR<\/a>/);
for (const u of ['javascript:alert(1)', 'file:///etc/passwd', '/etc/passwd', 'data:text/html,x']) assert.doesNotMatch(body(`[click](${u})`), /href/, u);
assert.doesNotMatch(body('[a](https://x.org/"onclick="y)'), /"onclick/);
assert.doesNotMatch(body('![a cat](https://x.org/cat.png)'), /<img|href/); assert.match(body('![a cat](https://x.org/cat.png)'), /a cat/);
// Lists keep their marks (macOS drops the ones a list would have), numbers and depth.
const l = body('- one\n- two **b**\n  - inside\n\n3. three\n4. four');
assert.match(l, /•&nbsp;&nbsp;one</); assert.match(l, /•&nbsp;&nbsp;two <b>b<\/b></); assert.match(l, /◦&nbsp;&nbsp;inside</); assert.match(l, /3\.&nbsp;&nbsp;three</); assert.match(l, /4\.&nbsp;&nbsp;four</); assert.doesNotMatch(l, /<[uo]l|<li/);
assert.match(body('- one\n  goes on'), /one goes on</);
const t = body('| Day | Rain |\n|---|:-:|\n| Mon | 2 \\| 3 |\n| Tue |');
assert.match(t, /<th>Day<\/th><th>Rain<\/th>/); assert.match(t, /<td>Mon<\/td><td>2 \| 3<\/td>/); assert.match(t, /<td>Tue<\/td><td><\/td>/);
assert.match(body('> said\n> so'), /class="quote"[^>]*>said so</);
assert.match(body('```js\nif (a < b) {\n  **no**\n}\n```'), /<pre>if \(a &lt; b\) \{\n {2}\*\*no\*\*\n\}<\/pre>/);
assert.match(body('```\nnever closed'), /<pre>never closed<\/pre>/);
// A very long or odd text doesn't hang it.
const at = Date.now(); body('*'.repeat(50_000)); body('['.repeat(50_000)); body(`${'a '.repeat(30_000)}**`); assert.ok(Date.now() - at < 1500, `${Date.now() - at} ms`);
console.log('page html ok');
