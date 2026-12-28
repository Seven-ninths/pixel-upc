// Build a static HTTP(S) site. The source index.html still works on file://.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'dist', 'web');
const { buffer } = require('./read-model.cjs')();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))"/g)].map(match => match[1]);
files.push('portrait3d.js','actors3d.js', 'world3d.js', 'paving3d.js', 'assets3d/engine.js','assets3d/landscape-data.js','landscape3d.js','architecture3d.js','avenue3d.js','assets3d/district.js','grounds3d.js','elevations3d.js','terraces3d.js',
  'assets3d/README.md', 'assets3d/THREE-LICENSE.txt');
fs.mkdirSync(path.join(out, 'assets3d'), { recursive: true });
for (const file of files) fs.copyFileSync(path.join(root, file), path.join(out, file));
fs.writeFileSync(path.join(out, 'assets3d', 'campus.glb'), buffer);
fs.writeFileSync(path.join(out, 'index.html'), html.replace('</head>',
  `  <link rel="icon" href="data:,">\n  <meta name="campus-glb" content="assets3d/campus.glb" data-bytes="${buffer.length}">\n</head>`));
console.log(out, 'GLB bytes', buffer.length);
