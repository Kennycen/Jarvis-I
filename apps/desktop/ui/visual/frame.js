// The page of the sealed frame, as text: the policy, the kit, then the program an AI wrote (docs/decisions/0005).
// The policy refuses the network and everything else that isn't in this text. visual.js puts it in a sandboxed frame.
// API: Jarvis.visualFrame.page({ kit, css, program, lang, reduced, fonts }) → the page's HTML
(() => {
  const R = (window.Jarvis ??= {});
  const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";
  const RTL = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'yi']);
  // Inside a script, these three would end it, start another or open a comment. With the backslash they mean the same
  // in the program's own strings.
  const inScript = (js) => String(js).replace(/<\/(script)/gi, '<\\/$1').replace(/<(script)/gi, '<\\$1').replace(/<!--/g, '<\\!--');
  const inStyle = (css) => String(css).replace(/</g, '\\3c ');
  // Answers the host's "still there?", and passes on a mistake the program makes while it loads.
  const START = `
    window.JarvisKit = { tell: (m) => parent.postMessage(m, '*') };
    addEventListener('message', (e) => { if (e.source === parent && e.data && e.data.ping) JarvisKit.tell({ pong: true }); });
    addEventListener('error', (e) => JarvisKit.tell({ checked: true, problems: ['The program stopped: ' + e.message] }));`;
  function page({ kit, css, program, lang, reduced, fonts }) {
    const said = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(lang ?? '') ? lang : 'en';
    return `<!doctype html><html lang="${said}"${RTL.has(said.slice(0, 2).toLowerCase()) ? ' dir="rtl"' : ''}${reduced ? ' data-still' : ''}><head><meta charset="utf-8">`
      + `<meta http-equiv="Content-Security-Policy" content="${POLICY}"><style>${inStyle(fonts ?? '')}${inStyle(css)}</style></head><body>`
      + `<script>${START}\n${inScript(kit)}</script>`
      + `<script id="program">JarvisKit.run(function (k) {"use strict";\n${inScript(program)}\n});</script></body></html>`;
  }
  R.visualFrame = { page };
})();
