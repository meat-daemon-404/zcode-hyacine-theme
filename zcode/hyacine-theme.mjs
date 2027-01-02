// Hyacine (风堇 / Hyacinthia) theme for ZCode — "Dusklight Courtyard" 昏光庭院
// Palette: dusk-indigo translucent surfaces / hyacinth-pink brand / wind-teal accent / dusk-gold warning
// Injector: watches CDP for ZCode renderer targets, registers via
// Page.addScriptToEvaluateOnNewDocument (survives reloads) + injects immediately.
// All var declarations use !important to win over the beautify plugin's auto-Monet.

const CSS = `
html.theme-zai-dark {
  --color-brand: #ffb1c9 !important;
  --color-accent: #8ed4cf !important;
  --color-background-alt: rgba(38, 36, 56, 0.62) !important;
  --color-background-win-alt: rgba(29, 27, 45, 0.62) !important;
  --color-card: rgba(31, 30, 48, 0.72) !important;
  --color-card-border: rgba(108, 98, 140, 0.5) !important;
  --color-card-selected: rgba(51, 46, 77, 0.87) !important;
  --color-border: rgba(108, 98, 140, 0.55) !important;
  --color-border-hover: rgba(122, 112, 158, 0.9) !important;
  --color-border-color-interactive: rgba(108, 98, 140, 0.7) !important;
  --color-border-color-interactive-hover: #7a7098 !important;
  --color-border-color-interactive-active: rgba(255, 170, 205, 0.9) !important;
  --color-input: rgba(51, 46, 77, 0.5) !important;
  --color-input-focused: rgba(51, 46, 77, 0.7) !important;
  --color-input-border: rgba(108, 98, 140, 0.6) !important;
  --color-input-border-focused: rgba(255, 170, 205, 0.9) !important;
  --color-input-border-hover: rgba(142, 132, 176, 0.7) !important;
  --color-foreground: #dbc9f2 !important;
  --color-foreground-subtle: #c8b2e6 !important;
  --color-foreground-subtlest: rgba(200, 178, 230, 0.85) !important;
  --color-foreground-inverse: #2f2a48 !important;
  --divider-color: rgba(120, 110, 160, 0.4) !important;
  --color-header: #1d1b2e !important;
  --color-toast: #262438 !important;
  --color-tooltip: #2a2740 !important;
  --color-tooltip-foreground: #f4effa !important;
  --color-tooltip-tag: #343150 !important;
  --color-tooltip-tag-foreground: #b0a8c8 !important;
  --color-find-highlight: #63324a !important;
  --color-find-highlight-active: #5b3f5e !important;
  --color-idle-task: #8b6ce8 !important;
  --color-idle-task-surface: #1a1240 !important;
  --color-file-node: #64c8c029 !important;
  --color-file-node-foreground: #7fd4cb !important;
  --color-file-node-hover: #64c8c038 !important;
  --color-command-node: #a89ec824 !important;
  --color-command-node-foreground: #c3bbe0 !important;
  --color-command-node-hover: #a89ec833 !important;
  --color-interaction-ask-foreground: #7cc9e8 !important;
  --color-interaction-ask-surface: #062830 !important;
  --color-warning: #f0a24e !important;
  --color-usage-chart-1: #ff8fc0 !important;
  --color-usage-chart-2: #8fdcd2 !important;
  --color-usage-chart-3: #b49ae8 !important;
  --color-usage-chart-4: #f0a24e !important;
  --color-usage-chart-5: #7fb3e8 !important;
  --color-usage-chart-6: #ffc4de !important;
  --color-usage-heatmap-0: color-mix(in oklab, #b49ae8 0%, rgba(23, 18, 19, 0.72)) !important;
  --color-usage-heatmap-1: color-mix(in oklab, #b49ae8 24%, rgba(23, 18, 19, 0.72)) !important;
  --color-usage-heatmap-2: color-mix(in oklab, #b49ae8 42%, rgba(23, 18, 19, 0.72)) !important;
  --color-usage-heatmap-3: color-mix(in oklab, #b49ae8 62%, rgba(23, 18, 19, 0.72)) !important;
  --color-usage-heatmap-4: color-mix(in oklab, #ff8fc0 78%, rgba(23, 18, 19, 0.72)) !important;
  --color-context-breakdown-1: #6a5a9e !important;
  --color-context-breakdown-2: #7d6bb0 !important;
  --color-context-breakdown-3: #907cc2 !important;
  --color-context-breakdown-4: #a38ed4 !important;
  --color-context-breakdown-5: #b6a0e6 !important;
  --color-context-breakdown-6: #c9b2f2 !important;
  --color-context-breakdown-7: #dcc4fa !important;
  scrollbar-color: rgba(255, 150, 195, 0.35) transparent !important;
}
html.theme-zai-light {
  --color-brand: #e8648f !important;
  --color-accent: #1f9e96 !important;
}
::selection {
  background: rgba(255, 150, 190, 0.35);
}
`;

const TEXT_MAP = [
  [/接下来交给我吧/g, '风堇来守护你的效率哦'],
  [/提出后续修改要求/g, '有什么想改的，尽管告诉风堇～'],
];

const BOOT = `(function(){
  // CDP's document-start hook is also invoked after navigation and in frames.
  if (window.top !== window || !window.location.pathname.endsWith('/renderer/index.html')) return;
  var MAP = ${JSON.stringify(TEXT_MAP.map(([r, s]) => [r.source, s]))};
  var LABELS = MAP.map(function(m){ return [new RegExp('^(?:' + m[0] + ')$'), m[1]]; });
  function replaceText(s){
    for (var i = 0; i < MAP.length; i++) s = s.replace(new RegExp(MAP[i][0], 'g'), MAP[i][1]);
    return s;
  }
  function textLabel(node){
    var el = node.parentElement;
    if (!el || el.closest('script,style,pre,code,textarea,[contenteditable],[role="textbox"],[role="log"]')) return;
    // Restrict personalization to fixed controls, not arbitrary message text.
    if (!el.closest('button,label,[role="button"],[role="status"],[role="alert"]')) return;
    var original = node.textContent, label = original.trim();
    for (var i = 0; i < LABELS.length; i++) {
      if (LABELS[i][0].test(label)) {
        var next = original.replace(label, LABELS[i][1]);
        if (next !== original) node.textContent = next;
        return;
      }
    }
  }
  function placeholder(el){
    if (!el.hasAttribute('placeholder')) return;
    var old = el.getAttribute('placeholder'), next = replaceText(old);
    if (next !== old) el.setAttribute('placeholder', next);
  }
  function walk(root){
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) { textLabel(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) textLabel(n);
    placeholder(root);
    var els = root.querySelectorAll('[placeholder]');
    for (var j = 0; j < els.length; j++) placeholder(els[j]);
  }
  function run(){
    var s = document.getElementById('hyacine-theme');
    if (!s) {
      s = document.createElement('style');
      s.id = 'hyacine-theme';
      document.documentElement.appendChild(s);
    }
    var css = ${JSON.stringify(CSS)};
    if (s.textContent !== css) s.textContent = css;
    walk(document.body);
    if (!window.__hyacineTextObserver) {
      window.__hyacineTextObserver = new MutationObserver(function(records){
        for (var i = 0; i < records.length; i++) {
          var r = records[i];
          if (r.type === 'characterData') textLabel(r.target);
          else if (r.type === 'attributes') placeholder(r.target);
          else for (var j = 0; j < r.addedNodes.length; j++) walk(r.addedNodes[j]);
        }
      });
      window.__hyacineTextObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['placeholder'] });
    }
  }
  // The new-document CDP hook can run before <html> or <body> exists.
  // The immediate Runtime.evaluate hook uses the already loaded document.
  if (document.body) run();
  else document.addEventListener('DOMContentLoaded', run, { once: true });
})();`;

const seen = new Set();

async function injectInto(target) {
  let ws;
  try {
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; setTimeout(() => rej(new Error('ws timeout')), 4000); });
    let id = 0;
    const call = (method, params) => new Promise((resolve, reject) => {
      const msgId = ++id;
      const onMsg = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id === msgId) {
          clearTimeout(timeout);
          ws.removeEventListener('message', onMsg);
          if (msg.error || msg.result?.exceptionDetails) reject(new Error(method + ' failed'));
          else resolve(msg.result);
        }
      };
      const timeout = setTimeout(() => {
        ws.removeEventListener('message', onMsg);
        reject(new Error(method + ' timeout'));
      }, 4000);
      ws.addEventListener('message', onMsg);
      try {
        ws.send(JSON.stringify({ id: msgId, method, params }));
      } catch (e) {
        clearTimeout(timeout);
        ws.removeEventListener('message', onMsg);
        reject(e);
      }
    });
    await call('Page.enable', {});
    await call('Page.addScriptToEvaluateOnNewDocument', { source: BOOT });
    await call('Runtime.evaluate', { expression: BOOT });
    return true;
  } catch (e) {
    return false;
  } finally {
    ws?.close();
  }
}

async function tick() {
  let targets;
  try {
    targets = await fetch('http://127.0.0.1:9222/json/list', { signal: AbortSignal.timeout(2000) }).then(r => r.json());
  } catch { return; } // ZCode not running with CDP; retry later
  for (const t of targets) {
    if (t.type !== 'page' || !/renderer\/index\.html/.test(t.url)) continue;
    if (seen.has(t.id)) continue;
    const ok = await injectInto(t);
    if (ok) { seen.add(t.id); console.log(`[hyacine-theme] injected into target ${t.id}`); }
  }
}

console.log('[hyacine-theme] watcher started (polling 127.0.0.1:9222 every 4s)');
await tick();
setInterval(tick, 4000);
