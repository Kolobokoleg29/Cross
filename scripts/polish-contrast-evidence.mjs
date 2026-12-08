#!/usr/bin/env node
// BP-01: deterministic WCAG contrast evidence for the rendered text tokens.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { contrastRatio } from '../src/game/crosswordShellLayout.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pairs = [
    ['game title', '#172538', '#f3f6fa'],
    ['game badge', '#f6d98d', '#36445d'],
    ['quote header / secondary', '#5b6d82', '#ffffff'],
    ['quote fixed symbol', '#53657b', '#ffffff'],
    ['quote hidden numeric code', '#53657b', '#f0f5fa'],
    ['quote revealed letter', '#276f59', '#e2f3ed'],
    ['clue label', '#2f6697', '#ffffff'],
    ['clue body', '#172538', '#ffffff'],
    ['compose groups', '#8a5a0b', '#ffffff'],
    ['answer section label', '#5b6d82', '#ffffff'],
    ['answer range', '#53657b', '#ffffff'],
    ['answer entered letter', '#203b58', '#ffffff'],
    ['answer locked state', '#586b7e', '#e8edf3'],
    ['answer wrong state', '#a63d3d', '#ffe9e8'],
    ['answer revealed state', '#805816', '#fff3d9'],
    ['answer correct state', '#276c54', '#e4f4ed'],
    ['help normal label', '#354f6a', '#ffffff'],
    ['help pressed label', '#354f6a', '#e8f1ff'],
    ['help disabled label', '#5b6d82', '#f1f4f7'],
    ['pager enabled arrow', '#356aa7', '#eaf2fc'],
    ['pager disabled arrow', '#5b6d82', '#eaf2fc'],
    ['keyboard letter', '#203b58', '#ffffff'],
    ['keyboard correct letter', '#276c54', '#e4f4ed'],
    ['keyboard wrong letter', '#a63d3d', '#ffe9e8'],
    ['keyboard locked letter', '#586b7e', '#e8edf3'],
    ['keyboard disabled letter', '#5b6d82', '#f1f4f7'],
    ['keyboard action label', '#172538', '#2d68b7'],
    ['keyboard disabled action', '#53657b', '#e8edf2'],
    ['Fact title', '#2869ae', '#f3f6fa'],
    ['Fact meta / reward', '#8a5a0b', '#ffffff'],
    ['Fact body', '#30445b', '#ffffff'],
    ['Fact scroll hint', '#5b6d82', '#ffffff'],
];
const rows = pairs.map(([name, foreground, background]) => ({
    name, foreground, background, ratio: Number(contrastRatio(foreground, background).toFixed(2)), threshold: 4.5,
}));
for (const row of rows) row.result = row.ratio >= row.threshold ? 'PASS' : 'FAIL';
// The blue action fill uses white text, not SHELL_COLORS.text. Correct that row explicitly.
const action = rows.find(({ name }) => name === 'keyboard action label');
action.foreground = '#ffffff';
action.ratio = Number(contrastRatio(action.foreground, action.background).toFixed(2));
action.result = action.ratio >= action.threshold ? 'PASS' : 'FAIL';
rows.push({ name: 'keyboard action hover', foreground: '#ffffff', background: '#356aa7', threshold: 4.5,
    ratio: Number(contrastRatio('#ffffff', '#356aa7').toFixed(2)), result: 'PASS' });
rows.at(-1).result = rows.at(-1).ratio >= rows.at(-1).threshold ? 'PASS' : 'FAIL';
const failures = rows.filter(({ result }) => result !== 'PASS');
const output = path.join(root, 'docs/polish/evidence/bp01-contrast.json');
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, `${JSON.stringify({ schemaVersion: 1, task: 'BP-01', generatedAt: new Date().toISOString(),
    result: failures.length ? 'FAIL' : 'PASS', rows, failures }, null, 2)}\n`);
console.log(JSON.stringify({ result: failures.length ? 'FAIL' : 'PASS', checked: rows.length,
    minimum: Math.min(...rows.map(({ ratio }) => ratio)), failures }, null, 2));
if (failures.length) process.exitCode = 1;
