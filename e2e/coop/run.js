// Plays each scenario in e2e/coop/scenarios with two game windows. Log and screenshots go to e2e/coop/out.
'use strict';

const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const { createHarness } = require('./harness');

const OUT = path.join(__dirname, 'out');
const PORT = Number(process.env.FIREDOG_E2E_PORT) || 2604;
const SCENARIO_DIR = path.join(__dirname, 'scenarios');
const MAX_MINUTES = 40;

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-') && !arg.endsWith('run.js') && arg !== '.');
const verbose = process.argv.includes('--verbose');
const all = fs.readdirSync(SCENARIO_DIR).filter((f) => f.endsWith('.js')).sort()
    .map((f) => require(path.join(SCENARIO_DIR, f)));
const chosen = args.length ? all.filter((s) => args.includes(s.name)) : all;
const unknown = args.filter((name) => !all.some((s) => s.name === name));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
app.setPath('userData', path.join(OUT, 'userData')); // never the game's own: no save is touched
app.disableHardwareAcceleration();
app.on('window-all-closed', () => {});

app.whenReady().then(async () => {
    if (unknown.length) {
        console.error(`No such scenario: ${unknown.join(', ')}. There are: ${all.map((s) => s.name).join(', ')}`);
        app.exit(2);
        return;
    }
    const h = createHarness({ out: OUT, port: PORT, verbose });
    const timer = setTimeout(() => { h.log('HARD TIMEOUT'); h.stop(); app.exit(3); }, MAX_MINUTES * 60 * 1000);
    const results = [];
    try {
        await h.start();
        for (const scenario of chosen) {
            const before = h.failures.length;
            h.log(`\n==== scenario ${scenario.name}: ${scenario.title}`);
            let crashed = null;
            try {
                await scenario.run(h);
            } catch (error) {
                crashed = error;
                h.log(`   FAIL ${scenario.name} stopped: ${error.stack || error}`);
                h.failures.push(`${scenario.name} stopped`);
            }
            await h.endSession();
            results.push([scenario.name, h.failures.length - before, crashed]);
        }
    } catch (error) {
        h.log(`   FAIL the run: ${error.stack || error}`);
        h.failures.push('the run');
    } finally {
        clearTimeout(timer);
        await h.stop();
    }
    console.log('\nSummary');
    for (const [name, failed, crashed] of results) {
        console.log(`  ${failed ? 'FAIL' : 'ok  '} ${name}${failed ? ` (${failed} failed${crashed ? ', stopped' : ''})` : ''}`);
    }
    console.log(`\n${h.failures.length ? `${h.failures.length} check(s) failed` : 'All checks passed'}. Log: ${path.join(OUT, 'log.txt')}`);
    app.exit(h.failures.length ? 1 : 0);
});
