'use strict';

const fs = require('node:fs');
const path = require('node:path');

const cliDist = path.dirname(require.resolve('@capacitor/cli'));
const template = path.join(cliDist, 'util', 'template.js');
const source = fs.readFileSync(template, 'utf8');
const original = 'const tar_1 = tslib_1.__importDefault(require("tar"));';
const compatible = 'const tar_1 = { default: require("tar") };';

if (source.includes(compatible)) process.exit(0);
if (source.split(original).length !== 2) {
  throw new Error('Unexpected Capacitor CLI template; refusing to patch.');
}

fs.writeFileSync(template, source.replace(original, compatible));
