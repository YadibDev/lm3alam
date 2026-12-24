# The presentation

`../maalem.html` is the finished file: one file, no internet needed, for Chrome or Edge.
Never change it by hand below the first block: it is built from this folder.

## The talk is 5 minutes

At the top of `content.js`: `talk` is the list of the pages of the talk, `extra` the pages that open only from
"Questions", `limit` the time you have. Move a name from one list to the other to change the talk, then look at
the `seconds` of each page: together they are 4 min 30, to keep a margin. `../maalem-11min.html` is the long version.

## Change a text

Texts, names, notes and planned times are all in `content.js`. The same block is at the top of `maalem.html`,
so a last-minute change can also be made directly there (then copy it back to `content.js`).

## Build and check

```bash
cd frontend && npm ci && cd ..          # once
node presentation/src/build.mjs         # makes presentation/maalem.html
node presentation/src/test.mjs          # plays it in a real browser, about a minute
```

## What is where

| Place | What |
|---|---|
| `content.js` | every text |
| `style.css`, `index.html` | the look, and the empty page |
| `pages/` | one file for each page |
| `engine/` | clock, navigation, sounds, QR code, 3D character, speaker window, keys |
| `assets/` | screenshots of the real site (`phones/`: the page "Two phones"), the QR code, test names, Bouch3ayb's facts |
| `tools/qr.py` | makes the QR code again if the address of the site changes (`site` in `content.js`) |
| `tools/bouch3ayb.py` | takes Bouch3ayb's facts again from the project: `python3 tools/bouch3ayb.py > assets/bouch3ayb.json` |

`assets/tests.json` is the list of the project's 552 tests on 23 December 2026 (0 server, 1 site, 2 browser).
The screenshots were made on the real site with test people. On the still screenshots
the floating Bouch3ayb button is hidden, because it covered some buttons.
