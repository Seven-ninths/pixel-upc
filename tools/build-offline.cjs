// Run with Node.js. The generated file opens directly from disk, even offline.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = filename => fs.readFileSync(path.join(root, filename), 'utf8');
const scripts = [];
let html = read('index.html')
  .replace(/<link rel="stylesheet" href="([\w.-]+)">/g, (_, file) => '<style>\n'+read(file)+'\n</style>')
  .replace(/<script defer src="([\w.-]+)"[^>]*><\/script>/g, (_, file) => {
    scripts.push(file);
    return '';
  });
if (scripts.at(-1) !== 'game.js') throw Error('Check entry script order before bundling');
const { base64 } = require('./read-model.cjs')();
const preloads = ['assets3d/engine.js','assets3d/landscape-data.js','landscape3d.js','architecture3d.js','avenue3d.js','assets3d/district.js','grounds3d.js','elevations3d.js','terraces3d.js','world3d.js','paving3d.js','portrait3d.js','actors3d.js'];
const tag = file => '<script>\n'+read(file).replace(/<\/script/gi, '<\\/script')+'\n</script>';
const bodyEnd = html.lastIndexOf('</body>');
const license = '<!-- Three.js r170\n'+read('assets3d/THREE-LICENSE.txt')+'\n-->';
const output = path.join(root,'dist','唐岛湾校园生活3D.html');
fs.mkdirSync(path.dirname(output),{recursive:true});
const packed = [
  html.slice(0,bodyEnd),license,
  '<script type="application/octet-stream" id="embedded-campus">'+base64+'</script>',
  ...preloads.map(tag),...scripts.map(tag),html.slice(bodyEnd),
].join('\n');
if (/<script[^>]*\ssrc=|<link[^>]*rel="stylesheet"/i.test(packed)) throw Error('External script or stylesheet remaining');
fs.writeFileSync(output,packed,'utf8');
console.log(output,fs.statSync(output).size,'bytes');
