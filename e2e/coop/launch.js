// npm run e2e:coop. Starts run.js in Electron without ELECTRON_RUN_AS_NODE, which some shells set
// and which would run it as plain Node, with no windows.
'use strict';

const { spawn } = require('child_process');
const path = require('path');
const electron = require('electron');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, [path.join(__dirname, 'run.js'), ...process.argv.slice(2)], { env, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 1));
