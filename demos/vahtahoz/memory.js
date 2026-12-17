// The opaque sandbox has no access to portfolio cookies or browser storage.
const entries = new Map();
const localStorage = new Proxy({
  getItem(key) { return entries.get(key) ?? null; },
  setItem(key, value) { entries.set(key, String(value)); },
  removeItem(key) { entries.delete(key); },
  key(i) { return [...entries.keys()][i] ?? null; },
  get length() { return entries.size; }
}, {
  ownKeys: () => [...entries.keys()],
  getOwnPropertyDescriptor: (_, key) => entries.has(key) ? {enumerable:true, configurable:true} : undefined
});
function reloadDemo() {
  parent.postMessage({type:'switch', entries:[...entries]}, new URL(document.URL).origin);
}
if (parent === window) location.replace('./');
else {
  window.addEventListener('message', function receive(event) {
    if (event.origin !== new URL(document.URL).origin || event.source !== parent || !Object.hasOwn(event.data ?? {}, 'snapshot')) return;
    window.removeEventListener('message', receive);
    for (const [k,v] of event.data.snapshot || []) entries.set(k,v);
    const script = document.createElement('script');
    script.src = 'app.js?v=1f1ff69ff3e5';
    document.head.append(script);
  });
  parent.postMessage('ready', '*');
}
