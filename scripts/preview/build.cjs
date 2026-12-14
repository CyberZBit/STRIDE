// Bundle local screen modules and their actual React runtime for an offline browser.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const output = path.join(root, 'dist/STRIDE.html');
const runtime = {
  react: 'react/cjs/react.production.js',
  'react/jsx-runtime': 'react/cjs/react-jsx-runtime.production.js',
  'react-dom': 'react-dom/cjs/react-dom.production.js',
  'react-dom/client': 'react-dom/cjs/react-dom-client.production.js',
  scheduler: 'scheduler/cjs/scheduler.production.js',
};
const fonts = {
  StrideBody: 'dm-sans/400Regular/DMSans_400Regular.ttf',
  StrideEmphasis: 'dm-sans/600SemiBold/DMSans_600SemiBold.ttf',
  StrideDisplay: 'barlow-condensed/800ExtraBold/BarlowCondensed_800ExtraBold.ttf',
};
function build() {
  const sources = {};
  const mismatched = require('react/package.json').version !== require('react-dom/package.json').version;
  const prefix = mismatched ? 'node_modules/.stride-preview/' : 'node_modules/';
  if (mismatched && !fs.existsSync(path.join(root, prefix, 'react-dom/package.json'))) {
    throw Error('React and React DOM must match. Run npm ci in the STRIDE project to install the locked pair.');
  }
  // An isolated React 18 pair can run this preview on offline Windows installations
  // with out-of-sync packages. A normal npm ci uses the app's locked React 19 pair.
  for (const [name, file] of Object.entries(runtime)) {
    if (mismatched && name === 'react-dom/client') sources[name] = "module.exports = require('react-dom')";
    else sources[name] = read(prefix + (mismatched ? file.replace('.production.', '.production.min.') : file));
  }
  const css = Object.entries(fonts).map(([name, file]) => {
    const data = fs.readFileSync(path.join(root, 'node_modules/@expo-google-fonts', file), 'base64');
    return '@font-face{font-family:' + name + ';src:url(data:font/ttf;base64,' + data + ')}';
  }).join('\n');
  for (const dir of ['src', 'scripts/preview']) {
    for (const relative of fs.readdirSync(path.join(root, dir), {recursive:true})) {
      if (!/\.tsx?$/.test(relative) || relative.includes('node_modules')) continue;
      const file = path.posix.join(dir, relative.replaceAll('\\', '/'));
      const id = file.replace(/\.tsx?$/, '');
      sources[id] = ts.transpileModule(read(file), {
        fileName: file, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.CommonJS, esModuleInterop: true },
      }).outputText;
    }
  }
  const modules = Object.entries(sources).map(([id, source]) =>
    JSON.stringify(id) + ': function(module,exports,require){\n' + source + '\n}').join(',\n');
  const js = 'const factories = {' + modules + '};\n' + read('scripts/preview/loader.js');
  const html = read('scripts/preview/frame.html').replace('/* fonts */', () => css)
    .replace('/* bundle */', () => js.replaceAll('</script', '<\\/script'));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, html);
  console.log('Ready:', output);
  return html;
}

let page = build();
if (process.argv.includes('--serve')) {
  let version = 0, pending;
  for (const dir of ['src', 'scripts/preview']) fs.watch(path.join(root, dir), { recursive: true }, () => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      try { page = build(); version++; } catch (error) { console.error(error); }
    }, 250);
  });
  require('node:http').createServer((req, res) => {
    if (req.url !== '/' && req.url !== '/version') { res.writeHead(404); return res.end(); }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', req.url === '/' ? 'text/html; charset=utf-8' : 'text/plain');
    res.end(req.url === '/' ? page : String(version));
  }).listen(4176, '127.0.0.1', () => console.log('Live preview http://127.0.0.1:4176/'));
}
