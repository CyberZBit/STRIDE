const cache = {};
function load(name, parent = '') {
  if (name.startsWith('.')) {
    const parts = parent.split('/');
    parts.pop();
    for (const part of name.split('/')) {
      if (part === '..') parts.pop();
      else if (part !== '.') parts.push(part);
    }
    name = parts.join('/');
  }
  if (!cache[name]) {
    const module = cache[name] = { exports: {} };
    if (!factories[name]) throw Error('Missing preview adapter for ' + name);
    factories[name](module, module.exports, child => load(child, name));
  }
  return cache[name].exports;
}
const preview = load('scripts/preview/adapter');
for (const [id, exports] of Object.entries(preview.adapters)) cache[id] = { exports };
load('scripts/preview/app');
if (location.protocol === 'http:') {
  let version;
  setInterval(async () => {
    try {
      const current = await (await fetch('/version')).text();
      if (version !== undefined && version !== current) location.reload();
      version = current;
    } catch {}
  }, 1000);
}
