#!/usr/bin/env node
// Rebuilds catalog.json, characters.json, gear.json and manifest.json from the game tables.
//
//   node scripts/sync-data.mjs                                    # daily job: use the public data repository when it is newer
//   node scripts/sync-data.mjs --tables <dir> --version 1.0.1.16  # use tables extracted from a local client
// //   node scripts/sync-data.mjs --dry-run                          # report, write nothing
//
// Nothing is written unless every check passes, so a broken source leaves the site as it was.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { applyOverrides, buildCatalog, buildCharacters, buildGear, compareVersions, problemsOf, TABLES, withNewer } from './transform.mjs';

const SOURCE = 'https://raw.githubusercontent.com/alt3ri/SilverPalace_Data/main';
const ROOT = resolve(import.meta.dirname, '..');
const { values: args } = parseArgs({
  options: { tables: { type: 'string' }, version: { type: 'string' }, 'dry-run': { type: 'boolean' } },
});

async function getJson(path) {
  let problem;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(`${SOURCE}/${path}`, { signal: AbortSignal.timeout(60_000) });
      if (response.ok) return await response.json();
      problem = `HTTP ${response.status}`;
    } catch (error) {
      problem = error.message;
    }
    await new Promise((done) => setTimeout(done, 1500 * attempt));
  }
  throw new Error(`${path}: ${problem}`);
}

const readJson = (name) => (existsSync(join(ROOT, name)) ? JSON.parse(readFileSync(join(ROOT, name), 'utf8')) : null);
// Extracted tables are { rows: [...] }, the public repository has the bare array.
const rowsOf = (table) => (Array.isArray(table) ? table : table.rows);
const localTable = (name) => {
  const file = [`${name}.data.json`, `${name}.json`].map((entry) => join(args.tables, entry)).find(existsSync);
  if (!file) throw new Error(`${name} is not in ${args.tables}`);
  return JSON.parse(readFileSync(file, 'utf8'));
};

const previous = { manifest: readJson('manifest.json'), catalog: readJson('catalog.json'), characters: readJson('characters.json'), gear: readJson('gear.json') };
const overrides = readJson('overrides.json') ?? {};
if (args.tables && !args.version) throw new Error('--tables needs --version, for example --version 1.0.1.16');

const current = previous.manifest?.game?.version;
const source = args.tables ? 'local client' : 'alt3ri/SilverPalace_Data';
let version = args.version ?? (await getJson('version.json')).ResVer;
let next;
if (args.tables || compareVersions(version, current) > 0) {
  const tables = Object.fromEntries(await Promise.all(TABLES.map(async (name) => [name, rowsOf(args.tables ? localTable(name) : await getJson(`BinData/${name}.json`))])));
  const texts = Object.fromEntries(await Promise.all(['th', 'en'].map(async (lang) => [lang, await getJson(`TextMaps/${lang}.json`)])));
  if (compareVersions(version, current) < 0) throw new Error(`These tables are ${version}, the site already has ${current}`);
  const gear = buildGear(tables, texts, previous.gear);
  next = { gear, characters: buildCharacters(tables, gear, overrides, previous.characters), catalog: buildCatalog(tables, texts, previous.catalog, overrides) };
} else {
  console.log(`Source has ${version}, the site has ${current}. Only overrides.json can change something.`);
  version = current;
  next = { gear: previous.gear, ...applyOverrides(previous.characters, previous.catalog.items, overrides) };
}
next = withNewer(next, overrides);
const problems = problemsOf(next, previous);
if (problems.length) {
  console.error(`Not written:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const files = {
  'catalog.json': JSON.stringify({ gameVersion: version, items: next.catalog }),
  'characters.json': JSON.stringify(next.characters),
  'gear.json': JSON.stringify(next.gear),
};
const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);
const hashes = Object.fromEntries(Object.entries(files).map(([name, text]) => [name, hash(text)]));
// Pictures cannot be made here: they need the game client. The list says what to export next.
// Asked from git, because the daily job does not download the pictures.
const images = (folder) =>
  new Set(execFileSync('git', ['ls-tree', '--name-only', 'HEAD', `${folder}/`], { cwd: ROOT, encoding: 'utf8' }).split('\n').map((file) => Number.parseInt(file.split('/')[1], 10)));
const without = (folder, ids) => { const have = images(folder); return ids.filter((id) => !have.has(id)); };
const playable = Object.keys(next.characters).map(Number).filter((id) => id < 10_000);
const ofType = (test) => next.catalog.filter(test).map(({ id }) => id);
const missingImages = {
  character: without('character', playable), bust: without('bust', playable), full: without('full', playable),
  motive: without('motive', Object.keys(next.gear.motives).map(Number)),
  monster: without('monster', ofType(({ type }) => type === 'monster')),
  item: without('item', ofType(({ type }) => type !== 'monster' && type !== 'character')),
};
const manifest = {
  game: { version, source: version === current && !args.tables ? previous.manifest.game.source : source },
  updatedAt: new Date().toISOString(),
  files: hashes,
  counts: { characters: playable.length, builds: playable.filter((id) => next.characters[id].build).length, gear: Object.keys(next.gear.items).length, items: next.catalog.length },
  missingImages,
};
console.log(`${current ?? 'none'} -> ${version}`, JSON.stringify(manifest.counts));
console.log('without a picture:', Object.entries(missingImages).map(([name, ids]) => `${name} ${ids.length}`).join(', '));
if (JSON.stringify(previous.manifest?.files) === JSON.stringify(hashes) && current === version) {
  console.log('No change.');
} else if (!args['dry-run']) {
  for (const [name, text] of Object.entries(files)) writeFileSync(join(ROOT, name), text);
  writeFileSync(join(ROOT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log('Written.');
}
