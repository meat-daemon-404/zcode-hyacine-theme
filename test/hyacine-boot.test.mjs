import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const watcher = readFileSync(new URL('../zcode/hyacine-theme.mjs', import.meta.url), 'utf8');

// Capture precisely the script that the production watcher sends to the
// document-start and immediate CDP hooks. This fixture has no network access.
async function captureBoot() {
  const calls = [];
  class Socket {
    constructor() { queueMicrotask(() => this.onopen()); this.listeners = new Set(); }
    addEventListener(_, fn) { this.listeners.add(fn); }
    removeEventListener(_, fn) { this.listeners.delete(fn); }
    send(raw) {
      const call = JSON.parse(raw);
      calls.push(call);
      queueMicrotask(() => {
        for (const fn of this.listeners) fn({ data: JSON.stringify({ id: call.id, result: {} }) });
      });
    }
    close() {}
  }
  await runInNewContext('(async () => {\n' + watcher + '\n})()', {
    fetch: async (url) => {
      assert.equal(url, 'http://127.0.0.1:9222/json/list');
      return { json: async () => [{ id: 'fixture', type: 'page', url: 'file:///fixture/renderer/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/fixture' }] };
    },
    WebSocket: Socket,
    AbortSignal,
    queueMicrotask,
    setTimeout() {}, clearTimeout() {},
    setInterval() {},
    console: { log() {} },
  });
  assert.deepEqual(calls.map(c => c.method), ['Page.enable', 'Page.addScriptToEvaluateOnNewDocument', 'Runtime.evaluate']);
  assert.equal(calls[1].params.source, calls[2].params.expression);
  return calls[1].params.source;
}

function fixture({ loaded = true, pathname = '/fixture/renderer/index.html', frame = false } = {}) {
  const text = (textContent, tags) => ({
    nodeType: 3, textContent,
    parentElement: { closest: selectors => tags.some(tag => selectors.split(',').includes(tag)) },
  });
  const greeting = text('  接下来交给我吧  ', ['button']);
  const message = text('接下来交给我吧', ['p']);
  const chat = text('接下来交给我吧', ['button', '[role="log"]']);
  const code = text('接下来交给我吧', ['code', 'button']);
  const editable = text('接下来交给我吧', ['[contenteditable]', 'button']);
  const ordinary = text('Keep this text', ['button']);
  const input = {
    nodeType: 1,
    value: '提出后续修改要求',
    attr: '提出后续修改要求',
    hasAttribute: key => key === 'placeholder',
    getAttribute() { return this.attr; },
    setAttribute(_, value) { this.attr = value; },
  };
  const body = {
    nodeType: 1,
    texts: [greeting, message, chat, code, editable, ordinary],
    hasAttribute: () => false,
    querySelectorAll: () => [input],
  };
  const styles = [];
  const listeners = new Map();
  const document = {
    body: loaded ? body : null,
    documentElement: { appendChild: style => styles.push(style) },
    getElementById: id => styles.find(style => style.id === id),
    createElement: () => ({ textContent: '' }),
    createTreeWalker(root) {
      const iterator = (root.texts ?? [])[Symbol.iterator]();
      return { nextNode: () => iterator.next().value };
    },
    addEventListener(type, fn) { listeners.set(type, fn); },
  };
  const observers = [];
  const window = { location: { pathname } };
  window.top = frame ? {} : window;
  const context = {
    document, window, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1 }, NodeFilter: { SHOW_TEXT: 4 },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; observers.push(this); }
      observe(root, options) { assert.equal(root, body); this.options = options; }
    },
  };
  return { context, document, body, listeners, styles, observers, greeting, message, chat, code, editable, ordinary, input, text };
}

function verify(f) {
  assert.equal(f.greeting.textContent, '  风堇来守护你的效率哦  ');
  assert.equal(f.input.attr, '有什么想改的，尽管告诉风堇～');
  assert.equal(f.input.value, '提出后续修改要求');
  assert.equal(f.ordinary.textContent, 'Keep this text');
  for (const node of [f.message, f.chat, f.code, f.editable]) {
    assert.equal(node.textContent, '接下来交给我吧');
  }
  assert.equal(f.observers.length, 1);
  assert.equal(f.styles.length, 1);
  assert.match(f.styles[0].textContent, /--color-brand: #ffb1c9/);
}

test('CDP boot safely customizes the loaded renderer and its new controls', async () => {
  const boot = await captureBoot();
  const f = fixture();
  runInNewContext(boot, f.context);
  verify(f);
  const newLabel = f.text('接下来交给我吧', ['[role="status"]']);
  f.observers[0].fn([{ type: 'childList', addedNodes: [newLabel] }]);
  assert.equal(newLabel.textContent, '风堇来守护你的效率哦');
  f.input.attr = '提出后续修改要求';
  f.observers[0].fn([{ type: 'attributes', target: f.input }]);
  assert.equal(f.input.attr, '有什么想改的，尽管告诉风堇～');
  runInNewContext(boot, f.context);
  verify(f);
});

test('a document-start hook waits for body and ignores non-renderer pages and frames', async () => {
  const boot = await captureBoot();
  const f = fixture({ loaded: false });
  runInNewContext(boot, f.context);
  assert.equal(f.styles.length, 0);
  assert.equal(f.observers.length, 0);
  f.document.body = f.body;
  f.listeners.get('DOMContentLoaded')();
  verify(f);
  for (const blocked of [fixture({ pathname: '/other/index.html' }), fixture({ frame: true })]) {
    runInNewContext(boot, blocked.context);
    assert.equal(blocked.styles.length, 0);
    assert.equal(blocked.observers.length, 0);
    assert.equal(blocked.greeting.textContent, '  接下来交给我吧  ');
  }
});

test('failed protocol commands do not mark a target injected; the next tick retries', async () => {
  for (const failure of ['Page.enable', 'Runtime.evaluate']) {
    const calls = [], logs = [];
    let sockets = 0, closes = 0, retry;
    class Socket {
      constructor() { this.attempt = ++sockets; this.listeners = new Set(); queueMicrotask(() => this.onopen()); }
      addEventListener(_, fn) { this.listeners.add(fn); }
      removeEventListener(_, fn) { this.listeners.delete(fn); }
      send(raw) {
        const call = JSON.parse(raw);
        calls.push(call.method);
        const failed = this.attempt === 1 && call.method === failure;
        const reply = failed
          ? (failure === 'Page.enable' ? { error: { code: -1 } } : { result: { exceptionDetails: {} } })
          : { result: {} };
        queueMicrotask(() => {
          for (const fn of this.listeners) fn({ data: JSON.stringify({ id: call.id, ...reply }) });
        });
      }
      close() { closes++; }
    }
    await runInNewContext('(async () => {\n' + watcher + '\n})()', {
      fetch: async () => ({ json: async () => [{ id: 'fixture', type: 'page',
        url: 'file:///fixture/renderer/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/fixture' }] }),
      WebSocket: Socket, AbortSignal, queueMicrotask,
      setTimeout() {}, clearTimeout() {}, setInterval(fn) { retry = fn; },
      console: { log(line) { logs.push(line); } },
    });
    assert.equal(logs.some(line => line.includes('injected into')), false);
    assert.equal(closes, 1);
    const count = calls.length;
    await retry();
    assert.deepEqual(calls.slice(count), ['Page.enable', 'Page.addScriptToEvaluateOnNewDocument', 'Runtime.evaluate']);
    assert.equal(logs.filter(line => line.includes('injected into')).length, 1);
    assert.equal(closes, 2);
    await retry();
    assert.equal(sockets, 2);
  }
});

test('missing CDP replies time out, clean up, and let the watcher retry', async () => {
  for (const failure of ['Page.enable', 'Runtime.evaluate']) {
    const calls = [], logs = [], sockets = [], timers = new Map();
    let timerId = 0, retry;
    class Socket {
      constructor() { sockets.push(this); this.listeners = new Set(); this.closed = false; queueMicrotask(() => this.onopen()); }
      addEventListener(_, fn) { this.listeners.add(fn); }
      removeEventListener(_, fn) { this.listeners.delete(fn); }
      send(raw) {
        const call = JSON.parse(raw);
        calls.push(call.method);
        if (sockets.length === 1 && call.method === failure) return;
        queueMicrotask(() => {
          for (const fn of this.listeners) fn({ data: JSON.stringify({ id: call.id, result: {} }) });
        });
      }
      close() { this.closed = true; }
    }
    const started = runInNewContext('(async () => {\n' + watcher + '\n})()', {
      fetch: async () => ({ json: async () => [{ id: 'fixture', type: 'page',
        url: 'file:///fixture/renderer/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/fixture' }] }),
      WebSocket: Socket, AbortSignal, queueMicrotask,
      setTimeout(fn) { timers.set(++timerId, fn); return timerId; },
      clearTimeout(id) { timers.delete(id); },
      setInterval(fn) { retry = fn; },
      console: { log(line) { logs.push(line); } },
    });
    // A full event-loop turn lets every successful reply settle; the only
    // outstanding command is the intentionally missing reply.
    await new Promise(setImmediate);
    assert.equal(calls.at(-1), failure);
    assert.equal(sockets[0].listeners.size, 1);
    for (const [id, fn] of timers) { timers.delete(id); fn(); }
    await new Promise(setImmediate);
    assert.equal(typeof retry, 'function', 'initial tick must finish after a missing reply');
    await started;
    assert.equal(sockets[0].closed, true);
    assert.equal(sockets[0].listeners.size, 0);
    assert.equal(logs.some(line => line.includes('injected into')), false);
    const count = calls.length;
    await retry();
    assert.deepEqual(calls.slice(count), ['Page.enable', 'Page.addScriptToEvaluateOnNewDocument', 'Runtime.evaluate']);
    assert.equal(sockets[1].closed, true);
    assert.equal(sockets[1].listeners.size, 0);
    assert.equal(logs.filter(line => line.includes('injected into')).length, 1);
    await retry();
    assert.equal(sockets.length, 2);
  }
});
