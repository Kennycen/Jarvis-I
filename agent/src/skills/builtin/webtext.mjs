// @ts-check
// A page web_fetch gave (Markdown), as words only: what the model needs from it, at a fraction of the size. Used by news and research.

/** @param {string} md @returns {string} */
export function cleanPage(md) {
  const text = String(md)
    // Pictures: the address may hold brackets of its own.
    .replace(/!\[[^\]]*\]\((?:[^()\s]|\([^()]*\))*(?:\s+"[^"]*")?\)/g, '')
    .replace(/\[([^\]]*)\]\((?:[^()\s]|\([^()]*\))*(?:\s+"[^"]*")?\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/(?<![\w*])\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*(?![\w*])/g, '$1');
  return text.split('\n').map((l) => l.trim()).filter((l) => !/hide caption|toggle caption|^(?:advertisement|enlarge this image|image source|getty images)\b/i.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
