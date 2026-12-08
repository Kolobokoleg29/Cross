#!/usr/bin/env node
// Summarize the final BP-01/BP-02 browser zone/font/tap evidence.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'docs/polish/evidence/before-after/after/final');
const read = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const files = fs.readdirSync(dir);
const intersection = (a, b) => {
    const width = Math.min(a.css.x + a.css.width, b.css.x + b.css.width) - Math.max(a.css.x, b.css.x);
    const height = Math.min(a.css.y + a.css.height, b.css.y + b.css.height) - Math.max(a.css.y, b.css.y);
    return width > 0.2 && height > 0.2 ? Number((width * height).toFixed(2)) : 0;
};

function summarizeZoneDirectory(directory) {
    const zoneFiles = fs.existsSync(directory) ? fs.readdirSync(directory).filter((name) => name.startsWith('zones-')) : [];
    let zones = 0;
    let undersized = 0;
    let overlaps = 0;
    for (const file of zoneFiles) {
        const report = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
        zones += report.zones.length;
        undersized += report.zones.filter(({ css }) => css.width < 44 || css.height < 44).length;
        for (let index = 0; index < report.zones.length; index += 1) {
            for (const other of report.zones.slice(index + 1)) {
                if (intersection(report.zones[index], other)) overlaps += 1;
            }
        }
    }
    return { zoneReports: zoneFiles.length, zones, undersized, overlaps };
}

const zoneReports = files.filter((name) => name.startsWith('zones-')).map((file) => {
    const report = read(file);
    const zones = report.zones.filter(({ name }) => name && name !== '(anonymous)');
    const overlaps = [];
    for (let index = 0; index < report.zones.length; index += 1) {
        for (const other of report.zones.slice(index + 1)) {
            const area = intersection(report.zones[index], other);
            if (area) overlaps.push({ a: report.zones[index].name, b: other.name, areaCssPx: area });
        }
    }
    const undersized = zones.filter(({ css }) => css.width < 44 || css.height < 44)
        .map(({ name, css }) => ({ name, width: css.width, height: css.height }));
    return { file, profile: report.profile, puzzleId: report.puzzleId, state: report.state,
        namedZones: zones.length, undersized, overlaps };
});
const fontReports = files.filter((name) => name.startsWith('fonts-')).map((file) => {
    const report = read(file);
    const visible = report.fonts.filter(({ visible: isVisible, logicalFontPx }) => isVisible && logicalFontPx);
    return { file, profile: report.profile, state: report.state,
        minimumCssFontPx: Math.min(...visible.map(({ cssFontPx }) => cssFontPx)),
        below10CssPx: visible.filter(({ cssFontPx }) => cssFontPx < 10).map(({ text, cssFontPx }) => ({ text, cssFontPx })) };
});
const interactions = files.filter((name) => name.startsWith('interactions-')).map((file) => {
    const report = read(file);
    const failures = report.records.filter((record) => {
        if (!record.found) return true;
        if (record.name.startsWith('answer-cell-next:')) return record.calls.length !== 0;
        if (/^answer-cell:[^:]+:\d+$/.test(record.name)) {
            return record.calls.length !== (record.editable === false ? 0 : 1);
        }
        return false;
    });
    return {
        file,
        label: report.label,
        taps: report.records.length,
        editableTaps: report.records.filter(({ editable }) => editable === true).length,
        nonEditableTaps: report.records.filter(({ editable }) => editable === false).length,
        failures,
    };
});
const leaks = files.filter((name) => name.startsWith('answer-leaks-')).map((file) => read(file));
const failures = [
    ...zoneReports.flatMap((report) => [
        ...report.undersized.map((zone) => `${report.file}: undersized ${zone.name}`),
        ...report.overlaps.map((overlap) => `${report.file}: overlap ${overlap.a}/${overlap.b}`),
    ]),
    ...fontReports.flatMap((report) => report.below10CssPx.map((font) => `${report.file}: font ${font.cssFontPx} ${font.text}`)),
    ...interactions.flatMap((report) => report.failures.map((failure) => `${report.file}: ${failure.name}`)),
    ...leaks.flatMap((report) => report.leaks.map((leak) => `${report.label}: leaked ${leak.answer}`)),
];
const summary = {
    schemaVersion: 1,
    tasks: ['BP-01', 'BP-02'],
    generatedAt: new Date().toISOString(),
    result: failures.length ? 'FAIL' : 'PASS',
    beforeAfter: {
        before: summarizeZoneDirectory(path.join(root, 'docs/polish/evidence/before-after/before')),
        after: summarizeZoneDirectory(dir),
    },
    zoneReports,
    fontReports,
    interactions,
    answerLeakReports: leaks.map(({ label, puzzleId, leaks: findings }) => ({ label, puzzleId, leaks: findings.length })),
    failures,
};
const output = path.join(root, 'docs/polish/evidence/bp01-bp02-browser-summary.json');
fs.writeFileSync(output, `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ result: summary.result, beforeAfter: summary.beforeAfter, zoneReports: zoneReports.length,
    undersized: zoneReports.reduce((sum, report) => sum + report.undersized.length, 0),
    overlaps: zoneReports.reduce((sum, report) => sum + report.overlaps.length, 0),
    fontReports: fontReports.length, interactions: interactions.reduce((sum, report) => sum + report.taps, 0),
    leakedAnswers: leaks.reduce((sum, report) => sum + report.leaks.length, 0), output }, null, 2));
if (failures.length) process.exitCode = 1;
