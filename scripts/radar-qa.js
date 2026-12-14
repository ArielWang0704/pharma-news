const fs = require('fs');
const vm = require('vm');
const { execFileSync } = require('child_process');

const root = process.cwd();
const requiredJs = [
  'v40-weekly-20261130.js',
  'v41-weekly-20261214.js',
  'v30-app.js',
  'v24-research-batch.js',
  'v29-research-202609.js'
];

for (const file of requiredJs) {
  execFileSync(process.execPath, ['--check', file], { cwd: root, stdio: 'inherit' });
}

const v41Text = fs.readFileSync('v41-weekly-20261214.js', 'utf8');
if ((v41Text.match(/const RADAR_WEEKLY_20261214_NEW\s*=\s*\{/g) || []).length !== 1) {
  throw new Error('v41 must contain exactly one 2026-12-14 weekly payload');
}
if (v41Text.includes('RADAR_WEEKLY_20261207_NEW')) {
  throw new Error('stale 2026-12-07 payload reference remains in v41');
}
if ((v41Text.match(/"id":\s*"[^"]+"/g) || []).length !== 7) {
  throw new Error('v41 must contain exactly 7 new event IDs');
}

function loadWeekly(extraFiles) {
  const context = {};
  vm.createContext(context);
  for (const file of ['v40-weekly-20261130.js', ...extraFiles]) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
  }
  return vm.runInContext('RADAR_WEEKLY_20261130', context);
}

const base = loadWeekly([]);
const merged = loadWeekly(['v41-weekly-20261214.js']);
const newWeekly = vm.runInContext(
  'RADAR_WEEKLY_20261214_NEW',
  (() => {
    const context = {};
    vm.createContext(context);
    for (const file of ['v40-weekly-20261130.js', 'v41-weekly-20261214.js']) {
      vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
    }
    return context;
  })()
);

const newIds = newWeekly.events.map(e => e.id);
const uniqueNewIds = new Set(newIds);
if (newIds.length !== 7 || uniqueNewIds.size !== 7) {
  throw new Error(`new event IDs are not exactly 7 unique IDs: ${newIds.length}/${uniqueNewIds.size}`);
}
const focus = ['nhsa-national-payment-standard-20261212', 'ribo-sobi-sirna-option-20261210'];
if (JSON.stringify(newWeekly.focus) !== JSON.stringify(focus)) {
  throw new Error('weekly focus IDs are incorrect');
}
for (const id of focus) {
  const event = newWeekly.events.find(e => e.id === id);
  if (!event) throw new Error(`focus event missing: ${id}`);
  if (!Array.isArray(event.research) || event.research.length < 5) {
    throw new Error(`focus event lacks deep research sections: ${id}`);
  }
  if (!Array.isArray(event.sources) || event.sources.length < 3) {
    throw new Error(`focus event lacks sufficient sources: ${id}`);
  }
}

const baseIds = new Set(base.events.map(e => e.id));
const mergedIds = new Set(merged.events.map(e => e.id));
for (const id of baseIds) {
  if (!mergedIds.has(id)) throw new Error(`historical event lost after merge: ${id}`);
}
for (const id of newIds) {
  if (baseIds.has(id)) throw new Error(`new event ID collides with historical archive: ${id}`);
}
if (merged.events.length !== base.events.length + newIds.length) {
  throw new Error(`merged event count mismatch: base=${base.events.length}, new=${newIds.length}, merged=${merged.events.length}`);
}

const index = fs.readFileSync('index.html', 'utf8');
const v40Pos = index.indexOf('v40-weekly-20261130.js');
const v41Pos = index.indexOf('v41-weekly-20261214.js');
const v30Pos = index.indexOf('v30-app.js');
if (!(v40Pos >= 0 && v41Pos > v40Pos && v30Pos > v41Pos)) {
  throw new Error('script load order must be v40 -> v41 -> v30');
}
if (!/v41-weekly-20261214\.js\?v=20261214-[0-9]+/.test(index)) {
  throw new Error('v41 cache version is missing or stale');
}
if (!index.includes('更新至 <strong>2026.12.14</strong>')) {
  throw new Error('index date is not 2026.12.14');
}

console.log(JSON.stringify({
  syntax: 'PASS',
  duplicate_payload: 'PASS',
  new_events: newIds.length,
  historical_events_preserved: base.events.length,
  merged_events: merged.events.length,
  focus,
  script_order: 'PASS',
  index_date: '2026.12.14'
}, null, 2));
