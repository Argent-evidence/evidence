import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyOverrides, bestPiece, buildCatalog, buildCharacters, buildGear, compareVersions, nameOf, pickBuild, problemsOf, withNewer } from '../scripts/transform.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));

const tables = {
  p_itemtable: [{ ID: 7, ShowType: 1, HoldLimit: 99 }, { ID: 71705161, Rare: 5, ShowType: 2 }, { ID: 8, ShowType: 3, HoldLimit: 9 }],
  p_itemtypetable: [{ ID: 1, ItemType: 3, StackType: true }, { ID: 2, ItemType: 13 }, { ID: 3, ItemType: 20, StackType: true }],
  c_itemuitable: [{ ID: 7, Name: 70 }, { ID: 71705161, Name: 71 }, { ID: 8, Name: 72 }, { ID: 9, Name: 73 }],
  c_characterclienttable: [{ ID: 101, Name: 1 }, { ID: 1501, Name: 90 }],
  c_monsterinfotable: [{ ID: 7, Name: 91 }],
  p_subequipmentattrgrouptable: [{ ID: 1, MainAttributeType1: 'MAXHP_Add', MainAttributeValue1: 1000, MainAttributeScaleID: [4], SubAttributeType1: 'ATK_CriticalDamage', SubAttributeBaseValue1: 1000, SubAttributeRefineID: [3] }],
  p_subequipmentattrscaletable: [{ ScaleID: 4, Rare: 5, EquipmentLevel: 70, AttributeScale: 17640 }],
  p_subequipmenttable: [1, 2, 3, 4].map((slot) => ({ ID: 71705160 + slot, Slot: slot, EquipmentLevel: 70, AttributeGroupID: 1, SuitID: 14 })),
  p_mainequipmenttable: [
    { ID: 72500019, EquipmentLevel: 1 },
    { ID: 72805195, EquipmentLevel: 60, MainAttributeType1: 'ATK_Multi', MainAttributeValue1: 2400 },
  ],
  p_mainequipmentrefinetable: [{ RefineID: 3, SubAttributeLevel: 0, SubAttributeScale: 10000 }, { RefineID: 3, SubAttributeLevel: 1, SubAttributeScale: 12500 }],
  c_equipmentsuittable: [{ ID: 14, Name: 80 }],
  c_outsideattributedisplaytable: [{ Attribute: 'ATK_Multi', Name: 81 }, { Attribute: 'X' }],
  p_motivetable: [{ ID: 500, Identity: 3, RefineTemplateID: 1 }, { ID: 501, Identity: 1, RefineTemplateID: 999 }],
  p_motiverefinetemplatetable: [{ TemplateID: 1, RefineLevel: 1 }, { TemplateID: 1, RefineLevel: 5 }, { TemplateID: 999, RefineLevel: 1 }],
  p_charactertable: [{ ID: 101, Element_Type: 1 }, { ID: 1501, Element_Type: 1, Identity_Type: 3 }, { ID: 1001, Element_Type: 4, Identity_Type: 1 }],
  p_talenttemplatetable: [{ CharacterID: 1501, TemplateID: 1 }],
  p_talentnodetable: [{ TemplateID: 1, NodeID: 1 }, { TemplateID: 1, NodeID: 5 }],
  p_talentskillcontenttable: [{ CharacterID: 1501, NodeID: 1, Level: 9 }, { CharacterID: 1501, NodeID: 1, Level: 2 }, { CharacterID: 1501, NodeID: 18, Level: 1 }],
  c_equipmentautoweartable: [{ ID: 1501, MainEquipmentIDList: [72500019, 72400019], SubEquipmentSuitIDList: [14] }],
  p_affinitymotive: [{ ID: 1501, MotiveID: 500 }, { ID: 1001, MotiveID: 500 }],
  c_charactermotiveguidetable: [],
};
const texts = { en: { 70: 'Coin', 71: 'Hat', 80: 'City Grime Alliance', 81: 'ATK %', 90: '<TextMask MaskID="1">', 91: 'Wolf' }, th: { 70: 'เหรียญ' } };

test('versions compare by number, not by text', () => {
  assert.equal(compareVersions('1.0.1.16', '1.0.1.6'), 1);
  assert.equal(compareVersions('1.0.1.6', '1.0.1.6'), 0);
  assert.equal(compareVersions('1.0.1.6', undefined), 1);
});

test('a masked name is not a name, and an older name is kept', () => {
  assert.equal(nameOf(texts, 90, null), null);
  assert.deepEqual(nameOf(texts, 70, null), { th: 'เหรียญ', en: 'Coin' });
  assert.deepEqual(nameOf(texts, 999, { th: 'ก', en: 'A' }), { th: 'ก', en: 'A' });
});

test('the set comes from SuitID, and stats are scaled like in the game', () => {
  const gear = buildGear(tables, texts, null);
  assert.equal(gear.items[71705161].setId, 14);
  assert.deepEqual(gear.items[71705161].main, [['MAXHP_Add', 1764, false]]);
  assert.deepEqual(gear.items[72805195].main, [['ATK_Multi', 24, true]]);
  assert.equal(gear.items[72500019].setId, 19);
  assert.equal(bestPiece(gear, 5, 19), 72805195);
  assert.deepEqual(gear.refineScale, { 3: [10000, 12500] });
});

test('only Motives that cannot be refined all the way have a limit', () => {
  const gear = buildGear(tables, texts, null);
  assert.deepEqual(gear.motiveRefine, { 501: 1 });
  assert.deepEqual(withNewer({ gear, characters: {}, catalog: [] }, { newer: { motiveRefine: { 7: 1 } } }).gear.motiveRefine, { 7: 1, 501: 1 });
});

test('a build uses the first choices of the game, and a Motive only for its identity', () => {
  const gear = buildGear(tables, texts, null);
  const characters = buildCharacters(tables, gear, {}, { 1508: { element: 'gravity', identity: 1 } });
  assert.deepEqual(Object.keys(characters), ['1001', '1501', '1508']);
  assert.deepEqual(characters[1501].build, { suit: 14, record: 19, motive: 500, source: 'game' });
  assert.deepEqual(characters[1501].talents, { 1: 9, 5: 1 });
  assert.equal(characters[1001].build, null);
  assert.equal(characters[1508].element, 'gravity');
});

test('a hand-written value wins one field at a time', () => {
  assert.deepEqual(pickBuild({ manual: { motive: 9 }, game: { suit: 1, record: 2, motive: 3 } }), { suit: 1, record: 2, motive: 9, source: 'manual' });
  assert.equal(pickBuild({ manual: undefined, game: {} }), null);
});

test('editing overrides works without newer tables, and removing one brings the game choice back', () => {
  const characters = { 1: { suits: [3], records: [4], signature: 5, build: { suit: 9, record: 4, motive: 5, source: 'manual' } } };
  assert.deepEqual(applyOverrides(characters, [], {}).characters[1].build, { suit: 3, record: 4, motive: 5, source: 'game' });
  assert.equal(applyOverrides(characters, [], { builds: { 1: { suit: 7 } } }).characters[1].build.suit, 7);
  assert.equal(applyOverrides({}, [{ id: 1, type: 'character', name: null }], { names: { 1: { en: 'A' } } }).catalog[0].name.en, 'A');
});

test('the catalog has categories, keeps older entries and hand-written names', () => {
  const items = buildCatalog(tables, texts, { items: [{ id: 12, type: 'UNKNOWN', name: null, stackable: true, maxStack: 5, enabled: true }] }, { names: { 1501: { th: 'C', en: 'C' } } });
  assert.deepEqual(items.map(({ id, type, enabled }) => [id, type, enabled]), [
    [7, 'material', true], [8, 'furniture', false], [12, 'UNKNOWN', false], [71705161, 'equipment', true], [1501, 'character', true], [7, 'monster', false],
  ]);
  assert.equal(items.find(({ type }) => type === 'character').name.en, 'C');
  assert.equal(items[3].maxStack, null);
});

test('data that lost something is refused', () => {
  const gear = buildGear(tables, texts, null);
  const next = { gear, characters: buildCharacters(tables, gear, {}, null), catalog: [{ name: { en: 'x' } }] };
  assert.deepEqual(problemsOf(next, null), []);
  assert.match(problemsOf(next, { characters: { 9999: {} } })[0], /9999/);
  assert.match(problemsOf({ ...next, catalog: [{ name: null }] }, null)[0], /have a name/);
});

test('rows from a newer client fill gaps, and the tables win once they have them', () => {
  const newer = { motives: { 7: 2, 8: 2 }, characters: { 1508: { identity: 2, talents: { 1: 9 } } } };
  const item = { id: 7, type: 'UNKNOWN', name: { en: 'x' }, stackable: true, maxStack: 999, enabled: false };
  const filled = withNewer({ gear: { motives: { 8: 3 } }, characters: { 1508: { identity: null, talents: {} } }, catalog: [item] }, { newer });
  assert.deepEqual(filled.gear.motives, { 7: 2, 8: 3 });
  assert.deepEqual(filled.characters[1508], { identity: 2, talents: { 1: 9 } });
  assert.deepEqual(filled.catalog[0], { ...item, type: 'motive', stackable: false, maxStack: null });
  assert.equal(withNewer({ gear: { motives: {} }, characters: { 1508: { identity: 4, talents: { 1: 3 } } }, catalog: [] }, { newer }).characters[1508].identity, 4);
});

test('the files in this repository agree with each other', () => {
  const [catalog, characters, gear] = ['catalog.json', 'characters.json', 'gear.json'].map(read);
  assert.deepEqual(problemsOf({ catalog: catalog.items, characters, gear }, null), []);
  assert.equal(read('manifest.json').game.version, catalog.gameVersion);
});
