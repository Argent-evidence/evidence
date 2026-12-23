# Silver Palace images

Every UI picture in the game as WebP, plus the pictures sorted by ID that SPtool Web reads. Keep this repository private: the art belongs to the game.

| Folder | Pictures | Named by |
|---|---|---|
| `item/` | 3,077 | item ID, up to 256 px |
| `character/` | 31 | character ID, head icon |
| `bust/`, `full/` | 22 each | character ID, half and full body |
| `motive/` | 74 | Motive ID, large card art |
| `monster/` | 114 | monster ID |
| `element/` | 7 | `fire` `ice` `thunder` `gravity` `radiation` `burst` `corrosion` |
| `ui/` | 16,839 | the path inside the game, full size |

Useful places in `ui/Common/Atlas/Icon/`: `Character/` (elements, attributes, skills, cards), `Enemy/`, `Item_L/`, `Item_Furniture/`, `Item_Food/`, `Navigation/`, `BigMap/`, `Title/`, `Achievement/`.

| File | Content |
|---|---|
| `catalog.json` | Thai and English names and stack limits |
| `characters.json` | element, identity, talent caps and the game's gear order |
| `gear.json` | slot, set, level, stat names and Motive identity |

Pictures come from client 1.0.67.8. The ones it does not have come from Prod 1.0. Effect textures such as noise and masks are left out.
Some monsters show a placeholder that the game itself ships. 22 items name an icon that is in neither client.

SPtool Web downloads everything except `ui/` with `npm run images`.
