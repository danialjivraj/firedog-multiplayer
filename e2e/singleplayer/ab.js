// Singleplayer A/B: plays each map alone the same way (play.test.js) on a git revision's game/ and on
// the working tree's, and compares them frame by frame (docs/multiplayer-testing.md).
// Flags: --maps=Map1,Map7 --base=<revision> --over --frames=3000 --keep
'use strict';

const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '../..');
const OUT = path.join(__dirname, 'out');
const MAPS = ['Map1', 'Map2', 'Map3', 'Map4', 'Map5', 'Map6', 'Map7', 'BonusMap1', 'BonusMap2', 'BonusMap3'];
const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const BASE = arg('base') ?? 'HEAD';
const maps = arg('maps') ? arg('maps').split(',') : MAPS;
const FRAMES = arg('frames') ?? '7200';
const OVER = process.argv.includes('--over');
const KEEP = process.argv.includes('--keep');
const COPIED = /\.(js|html|css)$/;

function git(...args) {
    return execFileSync('git', args, { cwd: REPO, maxBuffer: 64 * 1024 * 1024 });
}

function prepare() {
    fs.rmSync(path.join(OUT, 'base'), { recursive: true, force: true });
    fs.rmSync(path.join(OUT, 'work'), { recursive: true, force: true });
    const baseFiles = git('ls-tree', '-r', '--name-only', BASE, 'game').toString().split('\n').filter((f) => COPIED.test(f));
    for (const file of baseFiles) {
        const to = path.join(OUT, 'base', file);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.writeFileSync(to, git('show', `${BASE}:${file}`));
    }
    const workFiles = git('ls-files', '-co', '--exclude-standard', 'game').toString().split('\n').filter((f) => COPIED.test(f));
    for (const file of workFiles) {
        const to = path.join(OUT, 'work', file);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(path.join(REPO, file), to);
    }
    return { base: baseFiles.length, work: workFiles.length };
}

function play(side, map, over) {
    const jest = require.resolve('jest/bin/jest', { paths: [REPO] });
    const run = spawnSync(process.execPath, [jest, '--config', path.join(__dirname, 'jest.config.js')], {
        cwd: REPO,
        env: { ...process.env, AB_SIDE: side, AB_MAP: map, AB_FRAMES: FRAMES, AB_OVER: over ? '1' : '0' },
        encoding: 'utf8',
    });
    const name = `${side}-${map}${over ? '-over' : ''}`;
    if (run.status !== 0) throw new Error(`${name}: the run failed\n${(run.stdout + run.stderr).slice(-3000)}`);
    return {
        trace: fs.readFileSync(path.join(OUT, `trace-${name}.jsonl`), 'utf8').split('\n').filter(Boolean),
        summary: JSON.parse(fs.readFileSync(path.join(OUT, `trace-${name}.summary.json`), 'utf8')),
    };
}

function differences(a, b, at = '') {
    if (JSON.stringify(a) === JSON.stringify(b)) return [];
    if (a && b && typeof a === 'object' && typeof b === 'object') {
        const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
        return keys.flatMap((k) => differences(a[k], b[k], at ? `${at}.${k}` : k));
    }
    return [`${at}: ${JSON.stringify(a)} -> ${JSON.stringify(b)}`];
}

function covered(trace) {
    const rows = trace.map((line) => JSON.parse(line));
    const cutscenes = [];
    for (const row of rows) if (row.cs && cutscenes.at(-1) !== row.cs) cutscenes.push(row.cs);
    const bossLives = rows.filter((row) => row.boss).map((row) => row.boss[3]);
    return {
        frames: rows.length,
        cutscenes,
        enemyKinds: new Set(rows.flatMap((row) => row.e.map((e) => e[0]))).size,
        items: new Set(rows.flatMap((row) => [...row.pu, ...row.pd].map((e) => e[0]))).size,
        paused: rows.some((row) => row.ps),
        gameOver: rows.some((row) => row.go),
        boss: bossLives.length ? `${Math.max(...bossLives)} lives down to ${Math.min(...bossLives)}` : null,
        ended: rows.at(-1)?.mn ?? rows.at(-1)?.gs,
    };
}

const count = (side) => (function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? walk(path.join(dir, e.name)) : 1), 0); })(path.join(OUT, side));
const copied = KEEP ? { base: count('base'), work: count('work') } : prepare();
console.log(`singleplayer A/B: ${BASE} (${copied.base} files) against the working tree (${copied.work} files), ${maps.length} map(s), ${FRAMES} frames${OVER ? ', with a game over' : ''}`);
let failed = 0;
for (const map of maps) {
    const base = play('base', map, OVER);
    const work = play('work', map, OVER);
    const problems = [base, work].map((side) => side.summary.updateError).filter(Boolean);
    const length = Math.max(base.trace.length, work.trace.length);
    let first = -1;
    for (let i = 0; i < length; i++) {
        if (base.trace[i] !== work.trace[i]) { first = i; break; }
    }
    if (first === -1 && problems.length === 0) {
        console.log(`  same       ${map}: ${JSON.stringify(covered(work.trace))}`);
        continue;
    }
    failed++;
    if (first === -1) {
        console.log(`  ERROR      ${map}: the same frames, but the game failed: ${problems.join(' / ')}`);
        continue;
    }
    const a = base.trace[first] ? JSON.parse(base.trace[first]) : null;
    const b = work.trace[first] ? JSON.parse(work.trace[first]) : null;
    console.log(`  DIFFERENT  ${map}: from frame ${first} (of ${base.trace.length} / ${work.trace.length})`);
    for (const line of (a && b ? differences(a, b) : [`one side ended at frame ${first}`]).slice(0, 20)) console.log(`             ${line}`);
    if (problems.length) console.log(`             errors: ${problems.join(' / ')}`);
}
console.log(failed ? `${failed} map(s) differ.` : 'Every map is the same on both.');
process.exit(failed ? 1 : 0);
