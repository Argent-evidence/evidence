# Silver Palace images

Every UI picture in the game as WebP, plus the pictures and data sorted by ID that [SPtool Web](https://sptool.vercel.app) reads. The art and data belong to the game and its owners.

| Folder | Pictures | Named by |
|---|---|---|
| `item/` | 3,077 | item ID, up to 256 px |
| `character/` | 31 | character ID, head icon |
| `bust/`, `full/` | 22 each | character ID, half and full body |
| `motive/` | 74 | Motive ID, large card art |
| `monster/` | 114 | monster ID |
| `element/` | 7 | `fire` `ice` `thunder` `gravity` `radiation` `burst` `corrosion` |
| `board/` | 9 | the wall behind the character board, made from the game's clue board |
| `ui/` | 16,839 | the path inside the game, full size |

Useful places in `ui/Common/Atlas/Icon/`: `Character/` (elements, attributes, skills, cards), `Enemy/`, `Item_L/`, `Item_Furniture/`, `Item_Food/`, `Navigation/`, `BigMap/`, `Title/`, `Achievement/`.

## Game data

| File | Content |
|---|---|
| `characters.json` | element, identity, talent caps, the game's gear order and the recommended `build` |
| `gear.json` | slot, set, level and stats of every piece, set and stat names, Motive identities |
| `catalog.json` | Thai and English names, categories and stack limits |
| `manifest.json` | game version, content hashes and the list of pictures still missing |
| `art.json` | where each half body picture sits inside the full body picture, for the zoom between pages |
| `overrides.json` | written by hand, always wins |

**These files update themselves.** A daily job reads [alt3ri/SilverPalace_Data](https://github.com/alt3ri/SilverPalace_Data) and rebuilds them when it has a newer version than the site. An older version never replaces a newer one, and nothing is written if a character, piece of gear or most names would disappear.

A recommended build is chosen one field at a time: `overrides.json` first, then the game. The set and case record come from `C_EquipmentAutoWearTable`, the Motive from `C_CharacterMotiveGuideTable` and `P_AffinityMotive`. To change one, edit `overrides.json` and push:

```json
{ "builds": { "1001": { "suit": 13, "record": 9, "motive": 12051001 } } }
```

`newer` in the same file holds rows from a client that is ahead of the tables, such as a new character's identity and Motive. They only fill gaps, and the tables win once they have the row.

To use tables extracted from your own client before the daily job has them:

```bash
node scripts/sync-data.mjs --tables <folder with the .data.json tables> --version 1.0.1.16
```

Pictures cannot update themselves, because they have to be exported from an installed game. `manifest.json` lists what is missing after each update.

Pictures come from client 1.0.67.8. The ones it does not have come from Prod 1.0. Effect textures such as noise and masks are left out. Some monsters show a placeholder that the game itself ships.

SPtool Web downloads everything except `ui/` with `npm run images`.
