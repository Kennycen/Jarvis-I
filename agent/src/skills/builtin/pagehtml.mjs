// @ts-check
// What Jarvis writes (Markdown) as an HTML page, for macOS to turn into a PDF (makefile.mjs). Its own small reader: headings,
// paragraphs, lists, tables, quotes, code and links. Everything is escaped first, so text from a web page can't add
// code, and only links to the web or to mail stay links. Pictures become their description: nothing is loaded.

const esc = (/** @type {unknown} */ s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STYLE = `body{font-family:"Helvetica Neue",Helvetica,Arial;font-size:11pt;line-height:1.45;color:#1b2430}
h1{font-size:22pt;line-height:1.2;margin:0 0 4pt;color:#0b2a3c} h2{font-size:15pt;margin:16pt 0 4pt;color:#0b4f6c} h3{font-size:12pt;margin:12pt 0 2pt}
p{margin:0 0 8pt} p.li{margin-bottom:4pt} p.quote{color:#51606b;font-style:italic;margin-top:6pt} p.under{color:#6a7781;font-size:9.5pt;margin-bottom:14pt}
pre{font-family:Menlo;font-size:9pt;background:#f2f5f7;margin:4pt 0 10pt} code{font-family:Menlo;font-size:9.5pt}
table{border-collapse:collapse;margin:4pt 0 10pt;width:100%} td,th{border:1px solid #c5d0d8;padding:4pt 6pt;text-align:left} th{background:#e8f1f6}`;

/** One line's bold, italics, code and links. Code is set aside first, so nothing in it is read as anything else. @param {string} s */
function inline(s) {
  /** @type {string[]} */
  const kept = [];
  const keep = (/** @type {string} */ html) => `\u0000${kept.push(html) - 1}\u0000`;
  return esc(s.replace(/\u0000/g, ''))
    .replace(/`([^`]{1,500})`/g, (_, c) => keep(`<code>${c}</code>`))
    .replace(/!\[([^\][]{0,300})\]\([^()\s]{0,2000}\)/g, '$1')
    .replace(/\[([^\][]{1,300})\]\(([^()\s]{1,2000})\)/g, (_, words, url) => (/^(https?:\/\/|mailto:)/i.test(url) && !/&quot;/.test(url) ? keep(`<a href="${url}">`) + words + keep('</a>') : words))
    .replace(/\*\*(?=\S)([^*]{1,2000})(?<=\S)\*\*/g, '<b>$1</b>')
    .replace(/(?<![\w*])\*(?=[^\s*])([^*]{1,1000})(?<=\S)\*(?![\w*])/g, '<i>$1</i>')
    .replace(/(?<![\w_])_(?=[^\s_])([^_]{1,1000})(?<=\S)_(?![\w_])/g, '<i>$1</i>')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}
const cells = (/** @type {string} */ row) => row.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim().replace(/\\\|/g, '|')));
const ITEM = /^(\s*)(?:([-*+•])|(\d{1,4})[.)])\s+(.*)$/, RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const starts = (/** @type {string} */ l) => /^(#{1,6}\s|\s*>|\s*```|\s*\|)/.test(l) || ITEM.test(l) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(l);

/** @param {string} md @param {string} title left out when the text starts with it */
function blocks(md, title) {
  const lines = md.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i], item = ITEM.exec(l), head = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (!l.trim()) continue;
    if (/^\s*```/.test(l)) {
      const code = [];
      while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre>${esc(code.join('\n'))}</pre>`);
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) out.push('<p>&nbsp;</p>');
    else if (head) { if (out.length || head[2].trim() !== title.trim()) out.push(head[1].length < 3 ? `<h2>${inline(head[2])}</h2>` : `<h3>${inline(head[2])}</h3>`); }
    else if (l.includes('|') && lines[i + 1]?.includes('-') && lines[i + 1].includes('|') && RULE.test(lines[i + 1])) {
      const top = cells(l), rows = [];
      for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim(); i++) { const c = cells(lines[i]); rows.push(`<tr>${top.map((_, k) => `<td>${c[k] ?? ''}</td>`).join('')}</tr>`); }
      i--;
      out.push(`<table><tr>${top.map((c) => `<th>${c}</th>`).join('')}</tr>${rows.join('')}</table>`);
    } else if (/^\s*>/.test(l)) {
      const said = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) said.push(lines[i].replace(/^\s*>\s?/, ''));
      i--;
      out.push(`<p class="quote" style="margin-left:16pt">${inline(said.join(' ').trim())}</p>`);
    } else if (item) {
      const words = [item[4]], deep = Math.min(3, Math.floor(item[1].length / 2));
      while (lines[i + 1]?.trim() && /^\s{2,}/.test(lines[i + 1]) && !starts(lines[i + 1])) words.push(lines[++i].trim());
      // Not <ul>: macOS leaves the marks out of the PDF. This way they are words like the rest.
      out.push(`<p class="li" style="margin-left:${deep * 16 + 14}pt;text-indent:-14pt">${item[3] ? `${item[3]}.` : deep % 2 ? '◦' : '•'}&nbsp;&nbsp;${inline(words.join(' '))}</p>`);
    } else {
      const words = [l.trim()];
      while (lines[i + 1]?.trim() && !starts(lines[i + 1])) words.push(lines[++i].trim());
      out.push(`<p>${inline(words.join(' '))}</p>`);
    }
  }
  return out.join('\n');
}

/** The whole page. under: a small line below the title. @param {{ title: string, text: string, under: string }} o */
export const pageHtml = ({ title, text, under }) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head>
<body><h1>${esc(title)}</h1>
<p class="under">${esc(under)}</p>
${blocks(text, title)}
</body></html>`;
