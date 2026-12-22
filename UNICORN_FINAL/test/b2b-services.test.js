'use strict';

const { readdirSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const dir = path.resolve(__dirname, '../src/commerce/b2b');
const files = readdirSync(dir).filter(name => name.endsWith('.spec.js')).map(name => path.join(dir, name));
if (!files.length) throw new Error('Missing business service tests.');
const suite = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
if (suite.error) throw suite.error;
process.exitCode = suite.status ?? 1;
