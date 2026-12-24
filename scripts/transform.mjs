// Turns the game's own tables into the files SPtool reads.
// Nothing here touches the network or the disk, so tests can call every function.

export const TABLES = [
  'c_characterclienttable', 'c_charactermotiveguidetable', 'c_equipmentautoweartable', 'c_equipmentsuittable',
  'c_itemuitable', 'c_monsterinfotable', 'c_outsideattributedisplaytable', 'p_affinitymotive', 'p_charactertable', 'p_itemtable',
  'p_itemtypetable', 'p_mainequipmentrefinetable', 'p_mainequipmenttable', 'p_motiverefinetemplatetable', 'p_motivetable', 'p_subequipmentattrgrouptable',
  'p_subequipmentattrscaletable', 'p_subequipmenttable', 'p_talentnodetable', 'p_talentskillcontenttable', 'p_talenttemplatetable',
];

const ELEMENTS = [null, 'fire', 'ice', 'thunder', 'gravity', 'radiation', 'burst', 'corrosion'];
// The same words as the PS uses, so an item picked here can be granted there.
const ITEM_TYPES = [
  null, 'player-data', 'satiety', 'material', 'character-card', 'motive', 'satiety-buff', 'satiety-attr', 'stamina-restore',
  'silver-creature', 'currency', 'gem', 'auto-drop', 'equipment', 'collection', 'book', 'constellation', 'task', 'hunt',
  'main-equipment', 'furniture', 'character-skin',
];
const FLAT_STATS = new Set(['MAXHP_Add', 'ATK_Add', 'DEF_Add', 'ATK_Pursue_BreakDEF']);
const RECORD_SLOT = 5;
const WHOLE = 10_000;

const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const byId = (rows) => new Map(rows.map((row) => [row.ID, row]));
const sorted = (entries) => Object.fromEntries([...entries].sort(([a], [b]) => Number(a) - Number(b)));

/** "1.0.1.16" is newer than "1.0.1.6". */
export function compareVersions(a, b) {
  const [left, right] = [a, b].map((text) => String(text ?? '0').split('.').map(Number));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference) return Math.sign(difference);
  }
  return 0;
}

/** A name the game hides behind a mask, or an empty one, is no name. */
export function nameOf(texts, id, previous) {
  const read = (lang) => {
    const text = String(texts[lang]?.[id] ?? '');
    return /<TextMask/i.test(text) ? '' : text.replace(/<[^>]*>/g, '').trim();
  };
  const th = read('th') || previous?.th || null;
  const en = read('en') || previous?.en || null;
  return th || en ? { th: th ?? en, en: en ?? th } : null;
}

const stat = (type, value, scale = WHOLE) => {
  const percent = !FLAT_STATS.has(type);
  const scaled = (value * scale) / WHOLE;
  return [type, percent ? Math.round(scaled) / 100 : Math.floor(scaled), percent];
};
const mainStats = (row) =>
  [1, 2].flatMap((n) => (row[`MainAttributeType${n}`] && row[`MainAttributeValue${n}`] ? [[row[`MainAttributeType${n}`], row[`MainAttributeValue${n}`], n - 1]] : []));
const subStats = (row) =>
  [1, 2, 3].flatMap((n) => (row[`SubAttributeType${n}`] ? [[row[`SubAttributeType${n}`], row[`SubAttributeBaseValue${n}`], list(row.SubAttributeRefineID)[n - 1] ?? 0]] : []));

export function buildGear(tables, texts, previous) {
  const rarity = new Map(tables.p_itemtable.map((row) => [row.ID, row.Rare]));
  const groups = byId(tables.p_subequipmentattrgrouptable);
  const scales = new Map(tables.p_subequipmentattrscaletable.map((row) => [`${row.ScaleID}/${row.Rare}/${row.EquipmentLevel}`, row.AttributeScale]));
  const items = [];
  for (const row of tables.p_mainequipmenttable) {
    // 72500019 is volume 19; pieces that have levels carry the volume one digit further left (72805235 is volume 23).
    const setId = row.EquipmentLevel === 1 ? row.ID % 1000 : Math.floor(row.ID / 10) % 100;
    items.push([row.ID, { slot: RECORD_SLOT, setId, level: row.EquipmentLevel, rare: rarity.get(row.ID) ?? 0, main: mainStats(row).map(([type, value]) => stat(type, value)), sub: subStats(row) }]);
  }
  for (const row of tables.p_subequipmenttable) {
    const group = groups.get(row.AttributeGroupID);
    if (!group) continue;
    const scaleIds = list(group.MainAttributeScaleID);
    const rare = rarity.get(row.ID) ?? 0;
    const main = mainStats(group)
      .filter(([, , index]) => index < scaleIds.length)
      .map(([type, value, index]) => stat(type, value, scales.get(`${scaleIds[index]}/${rare}/${row.EquipmentLevel}`)));
    // SuitID decides the set. The digits of the ID do not: sets 14 and 16 are swapped there.
    items.push([row.ID, { slot: row.Slot, setId: row.SuitID, level: row.EquipmentLevel, rare, main, sub: subStats(group) }]);
  }
  const refineScale = {};
  const steps = new Map();
  for (const row of tables.p_motiverefinetemplatetable) steps.set(row.TemplateID, Math.max(steps.get(row.TemplateID) ?? 0, row.RefineLevel));
  const top = Math.max(0, ...steps.values());
  for (const row of tables.p_mainequipmentrefinetable) (refineScale[row.RefineID] ??= [])[row.SubAttributeLevel ?? 0] = row.SubAttributeScale;
  return {
    items: sorted(items),
    sets: sorted(tables.c_equipmentsuittable.map((row) => [row.ID, nameOf(texts, row.Name, previous?.sets?.[row.ID])])),
    stats: Object.fromEntries(
      tables.c_outsideattributedisplaytable.flatMap((row) => {
        const name = row.Name ? nameOf(texts, row.Name, previous?.stats?.[row.Attribute]) : null;
        return name ? [[row.Attribute, name]] : [];
      }),
    ),
    motives: sorted(tables.p_motivetable.map((row) => [row.ID, row.Identity])),
    // Only the Motives that stop before the usual highest refinement.
    motiveRefine: sorted(tables.p_motivetable.flatMap((row) => (steps.has(row.RefineTemplateID) && steps.get(row.RefineTemplateID) < top ? [[row.ID, steps.get(row.RefineTemplateID)]] : []))),
    refineScale,
  };
}

/** Best piece of a set for a slot: highest level, then rarity. */
export function bestPiece(gear, slot, setId) {
  const [best] = Object.entries(gear.items)
    .filter(([, item]) => item.slot === slot && item.setId === setId)
    .sort(([, a], [, b]) => b.level - a.level || b.rare - a.rare);
  return best ? Number(best[0]) : null;
}

/**
 * The build SPtool wears for a character in one click.
 *   manual - overrides.json builds[id], any of { suit, record, motive }
 *   game   - the first choices of the game's own tables
 * A hand-written value replaces the game's one field at a time.
 */
export function pickBuild({ manual, game }) {
  const build = { suit: manual?.suit ?? game.suit ?? null, record: manual?.record ?? game.record ?? null, motive: manual?.motive ?? game.motive ?? null };
  if (build.suit === null && build.record === null && build.motive === null) return null;
  return { ...build, source: manual && Object.keys(manual).length ? 'manual' : 'game' };
}

export function buildCharacters(tables, gear, overrides, previous) {
  const template = new Map(tables.p_talenttemplatetable.map((row) => [row.CharacterID, row.TemplateID]));
  const autoWear = byId(tables.c_equipmentautoweartable);
  const guide = byId(tables.c_charactermotiveguidetable);
  const affinity = new Map(tables.p_affinitymotive.map((row) => [row.ID, row.MotiveID]));
  const skillLevels = new Map();
  for (const row of tables.p_talentskillcontenttable) {
    const key = `${row.CharacterID}/${row.NodeID}`;
    skillLevels.set(key, Math.max(skillLevels.get(key) ?? 0, row.Level));
  }
  // Some characters are in the gear table of a client before they are in its character table.
  const known = byId(tables.p_charactertable);
  const ids = [...new Set([...known.keys(), ...autoWear.keys(), ...Object.keys(previous ?? {}).map(Number)])].filter((id) => id >= 1000);
  return sorted(
    ids.map((id) => {
      const row = known.get(id);
      const old = previous?.[id];
      const identity = row?.Identity_Type ?? old?.identity ?? null;
      // The table ranks every record at every rarity; the volume alone gives the order.
      const records = [...new Set(list(autoWear.get(id)?.MainEquipmentIDList).map((entry) => entry % 1000))];
      const suits = list(autoWear.get(id)?.SubEquipmentSuitIDList);
      const signature = list(guide.get(id)?.MotiveList)[0] ?? affinity.get(id);
      // A Motive of another identity cannot be worn, whatever a table says.
      const motive = signature !== undefined && gear.motives[signature] === identity ? signature : undefined;
      const nodes = tables.p_talentnodetable.filter((node) => node.TemplateID === template.get(id));
      return [id, {
        element: ELEMENTS[row?.Element_Type] ?? old?.element ?? null,
        identity,
        records,
        suits,
        talents: sorted(nodes.map((node) => [node.NodeID, skillLevels.get(`${id}/${node.NodeID}`) ?? 1])),
        signature: motive ?? null,
        build: pickBuild({ manual: overrides.builds?.[id], game: { suit: suits[0], record: records[0], motive } }),
      }];
    }),
  );
}

/** Uses edited hand-written values with the data that is already here, for when no newer tables exist. */
export function applyOverrides(characters, catalog, overrides) {
  return {
    characters: Object.fromEntries(
      Object.entries(characters).map(([id, entry]) => [id, {
        ...entry,
        build: pickBuild({ manual: overrides.builds?.[id], game: { suit: entry.suits[0], record: entry.records[0], motive: entry.signature } }),
      }]),
    ),
    catalog: catalog.map((item) => (item.type === 'character' && overrides.names?.[item.id] ? { ...item, name: overrides.names[item.id] } : item)),
  };
}

/**
 * Fills gaps with overrides.json newer: rows read from a client that is ahead of these tables.
 * A value from the tables always wins, so an entry here goes quiet by itself later.
 */
export function withNewer({ gear, characters, catalog }, { newer } = {}) {
  const motives = newer?.motives ?? {};
  return {
    gear: {
      ...gear,
      motives: sorted(Object.entries({ ...motives, ...gear.motives })),
      motiveRefine: sorted(Object.entries({ ...newer?.motiveRefine, ...gear.motiveRefine })),
    },
    characters: Object.fromEntries(
      Object.entries(characters).map(([id, entry]) => {
        const extra = newer?.characters?.[id];
        if (!extra) return [id, entry];
        return [id, { ...entry, identity: entry.identity ?? extra.identity, talents: Object.keys(entry.talents ?? {}).length ? entry.talents : extra.talents }];
      }),
    ),
    // Still not enabled: the PS cannot hand out what its own tables do not have.
    catalog: catalog.map((item) => (item.type === 'UNKNOWN' && item.id in motives ? { ...item, type: 'motive', stackable: false, maxStack: null } : item)),
  };
}

/** Entries the tables no longer list are kept: they come from newer clients the site already shows. */
export function buildCatalog(tables, texts, previous, overrides) {
  const old = new Map((previous?.items ?? []).map((item) => [`${kindOf(item.type)}:${item.id}`, item]));
  const kinds = new Map(tables.p_itemtypetable.map((row) => [row.ID, { type: ITEM_TYPES[row.ItemType] ?? 'UNKNOWN', stackable: row.StackType === true }]));
  const limits = byId(tables.p_itemtable);
  const next = new Map();
  const add = (kind, id, textId, rest) => {
    const key = `${kind}:${id}`;
    const name = overrides.names?.[id] && kind === 'character' ? overrides.names[id] : nameOf(texts, textId, old.get(key)?.name);
    next.set(key, { id, name, ...rest });
  };
  for (const row of tables.c_itemuitable) {
    const item = limits.get(row.ID);
    if (!item) continue;
    const { type, stackable } = kinds.get(item.ShowType) ?? { type: 'UNKNOWN', stackable: true };
    // What the PS can hand out: stacks of materials and currency, and gear.
    const enabled = ((type === 'material' || type === 'currency') && stackable) || ['motive', 'equipment', 'main-equipment'].includes(type);
    add('item', row.ID, row.Name, { type, stackable, maxStack: stackable ? item.HoldLimit || null : null, enabled });
  }
  for (const row of tables.c_characterclienttable) if (row.ID >= 1000) add('character', row.ID, row.Name, { type: 'character', stackable: false, maxStack: null, enabled: true });
  for (const row of tables.c_monsterinfotable) add('monster', row.ID, row.Name, { type: 'monster', stackable: true, maxStack: null, enabled: false });
  // No table says what an unknown item is, so the PS cannot hand it out either.
  for (const [key, item] of old) if (!next.has(key)) next.set(key, item.type === 'UNKNOWN' ? { ...item, enabled: false } : item);
  const order = { item: 0, character: 1, monster: 2 };
  return [...next.values()]
    .map(({ id, type, name, stackable, maxStack, enabled }) => ({ id, type, name, stackable, maxStack, enabled }))
    .sort((a, b) => order[kindOf(a.type)] - order[kindOf(b.type)] || a.id - b.id);
}
const kindOf = (type) => (type === 'character' || type === 'monster' ? type : 'item');

/** Everything that must hold before a file may replace the one on the site. */
export function problemsOf(next, previous) {
  const problems = [];
  const lost = (label, before, after) => {
    const gone = Object.keys(before ?? {}).filter((key) => !(key in after));
    if (gone.length) problems.push(`${label}: ${gone.length} would disappear (${gone.slice(0, 8).join(', ')})`);
  };
  lost('characters', previous?.characters, next.characters);
  lost('gear', previous?.gear?.items, next.gear.items);
  lost('motives', previous?.gear?.motives, next.gear.motives);
  for (const [id, { build, identity, element }] of Object.entries(next.characters)) {
    if (!element) problems.push(`character ${id}: unknown element, add it to scripts/transform.mjs and to SPtool`);
    if (build?.motive != null && next.gear.motives[build.motive] !== identity) problems.push(`character ${id}: Motive ${build.motive} is not for its identity`);
    if (build?.suit != null) for (const slot of [1, 2, 3, 4]) if (!bestPiece(next.gear, slot, build.suit)) problems.push(`character ${id}: set ${build.suit} has no piece for slot ${slot}`);
    if (build?.record != null && !bestPiece(next.gear, RECORD_SLOT, build.record)) problems.push(`character ${id}: record ${build.record} does not exist`);
  }
  const named = next.catalog.filter((item) => item.name).length;
  if (named < next.catalog.length * 0.6) problems.push(`catalog: only ${named} of ${next.catalog.length} entries have a name`);
  return problems;
}
