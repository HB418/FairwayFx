// Run before every push:   node make-version.js          (bumps the version only if something changed)
//                          node make-version.js 1.05     (sets an exact version)
// Writes version.json (version + a fingerprint of every clip and app file) and
// updates APP_VERSION inside index.html.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = __dirname;
const AUDIO = /\.(wav|mp3|ogg|m4a|aac|flac)$/i;
const APP = /\.(html|js|css|jpg|jpeg|png|svg|woff2|webmanifest|ico)$/i;
const SKIP = new Set(['version.json', 'make-version.js']);
const VER = /var APP_VERSION = '[^']*';/;

const sha = buf => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
const rel = p => path.relative(root, p).split(path.sep).join('/');
function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

const indexPath = path.join(root, 'index.html');
const indexText = fs.readFileSync(indexPath, 'utf8');
const normIndex = indexText.replace(VER, "var APP_VERSION = '';");

const soundFiles = fs.existsSync(path.join(root, 'sounds'))
  ? walk(path.join(root, 'sounds'), []).filter(p => AUDIO.test(p)) : [];
const appFiles = fs.readdirSync(root, { withFileTypes: true })
  .filter(e => e.isFile() && APP.test(e.name) && !SKIP.has(e.name)).map(e => path.join(root, e.name));

// Fingerprint used only to decide whether anything changed (index.html ignoring its own version line).
const sigParts = [];
soundFiles.map(rel).sort().forEach(f => sigParts.push(f + ':' + sha(fs.readFileSync(path.join(root, f)))));
appFiles.map(rel).sort().forEach(f => sigParts.push(f + ':' + (f === 'index.html' ? sha(normIndex) : sha(fs.readFileSync(path.join(root, f))))));
const sig = sha(sigParts.join('\n'));

let prev = {};
try { prev = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')); } catch (e) {}

let version = process.argv[2];
if (!version) {
  version = prev.version || '1.01';
  if (prev.sig !== sig && prev.version) {
    let [maj, min] = prev.version.split('.').map(Number);
    min++; if (min > 99) { maj++; min = 0; }
    version = maj + '.' + String(min).padStart(2, '0');
  }
}

fs.writeFileSync(indexPath, indexText.replace(VER, "var APP_VERSION = '" + version + "';"));

const files = {}, app = {};
soundFiles.map(rel).sort().forEach(f => { files[f] = sha(fs.readFileSync(path.join(root, f))); });
appFiles.map(rel).sort().forEach(f => { app[f] = sha(fs.readFileSync(path.join(root, f))); });

fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ version, sig, app, files }, null, 1) + '\n');
console.log('version ' + version + ' | ' + Object.keys(files).length + ' clips | ' + Object.keys(app).length + ' app files');
