// Run before every push, in this folder:   node make-version.js
//   - bumps the version if any clip or app file changed since the last run (1.01 -> 1.02)
//   - node make-version.js 1.05   sets an exact version instead
// Writes version.json and updates APP_VERSION inside index.html.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = __dirname;
const APP = /\.(html|js|css|jpg|jpeg|png|svg|woff2|webmanifest|ico)$/i;
const SKIP = new Set(['version.json', 'make-version.js']);
const VER = /var APP_VERSION = '[^']*';/;

const sha = buf => crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);

// Only the clips listed in sounds.js count.
const win = {};
new Function('window', fs.readFileSync(path.join(root, 'sounds.js'), 'utf8'))(win);
const listed = [];
Object.values(win.SOUNDS || {}).forEach(g => Object.values(g).forEach(arr => arr.forEach(c => listed.push('sounds/' + c.file))));
const missingFiles = listed.filter(f => !fs.existsSync(path.join(root, f)));
if (missingFiles.length) console.log('WARNING: listed in sounds.js but not on disk:\n  ' + missingFiles.join('\n  '));
const soundFiles = [...new Set(listed)].filter(f => fs.existsSync(path.join(root, f))).sort();

const appFiles = fs.readdirSync(root, { withFileTypes: true })
  .filter(e => e.isFile() && APP.test(e.name) && !SKIP.has(e.name)).map(e => e.name).sort();

const indexPath = path.join(root, 'index.html');
const indexText = fs.readFileSync(indexPath, 'utf8');
const normIndex = indexText.replace(VER, "var APP_VERSION = '';");

// Change detector (index.html ignoring its own version line).
const sigParts = [];
soundFiles.forEach(f => sigParts.push(f + ':' + sha(fs.readFileSync(path.join(root, f)))));
appFiles.forEach(f => sigParts.push(f + ':' + (f === 'index.html' ? sha(normIndex) : sha(fs.readFileSync(path.join(root, f))))));
const sig = sha(sigParts.join('\n'));

let prev = {};
try { prev = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')); } catch (e) {}

let version = process.argv[2];
if (!version) {
  version = prev.version || '1.01';
  if (prev.version && prev.sig !== sig) {
    let [maj, min] = prev.version.split('.').map(Number);
    min++; if (min > 99) { maj++; min = 0; }
    version = maj + '.' + String(min).padStart(2, '0');
  }
}

fs.writeFileSync(indexPath, indexText.replace(VER, "var APP_VERSION = '" + version + "';"));

const files = {}, app = {};
soundFiles.forEach(f => { files[f] = sha(fs.readFileSync(path.join(root, f))); });
appFiles.forEach(f => { app[f] = sha(fs.readFileSync(path.join(root, f))); });

fs.writeFileSync(path.join(root, 'version.json'), JSON.stringify({ version, sig, app, files }, null, 1) + '\n');
console.log('version ' + version + ' | ' + Object.keys(files).length + ' clips | ' + Object.keys(app).length + ' app files');
