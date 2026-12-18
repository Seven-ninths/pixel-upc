'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// Read the single source of model data without executing the generated script.
module.exports = function readModel() {
  const data = fs.readFileSync(path.join(__dirname, '..', 'assets3d', 'campus-data.js'), 'utf8');
  const start = data.indexOf('Z2xURgIA');
  const end = data.indexOf(data[start - 1], start);
  if (start <= 0 || end <= start) throw Error('No embedded GLB found');
  const base64 = data.slice(start, end);
  const buffer = Buffer.from(base64, 'base64');
  const sha = /GLB SHA-256: ([0-9a-f]{64})/.exec(data.slice(0, start))?.[1];
  if (createHash('sha256').update(buffer).digest('hex') !== sha) throw Error('GLB checksum mismatch');
  return { base64, buffer };
};
