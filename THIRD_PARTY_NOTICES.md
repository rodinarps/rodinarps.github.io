# Third-party material shipped with the game

Everything below is bundled in this repository, so the game never loads anything from another site.
The full license texts are in [`licenses/`](licenses/) and are published with the game
(`<site>/licenses/`).

| What | Where | Author | License |
|---|---|---|---|
| **DM Sans** font (variable, latin subset) | `src/assets/fonts/` | The DM Sans Project Authors | SIL Open Font License 1.1 |
| **Space Grotesk** font (variable, latin subset) | `src/assets/fonts/` | The Space Grotesk Project Authors | SIL Open Font License 1.1 |
| **Cairo** font (variable, Arabic subset) | `src/assets/fonts/` | The Cairo Project Authors | SIL Open Font License 1.1 |
| **Lemonada** font (variable, Arabic and Latin subsets), used only on the X-O screen | `src/assets/fonts/` | The Lemonada Project Authors | SIL Open Font License 1.1 |
| **Twemoji** graphics (hands, party popper, skull, handshake, trophy, favicon, app icons) | `src/ui/iconSvg.js` (the seven emoji entries), `favicon.svg`, `icons/` | Twitter, Inc. and other contributors | CC BY 4.0 |
| **Lucide** icons (clock, arrows, pause, play, …) | `src/ui/iconSvg.js` (all the other entries) | Lucide Icons and contributors (some derived from Feather by Cole Bemis) | ISC (Feather-derived icons: MIT) |

## Attribution

- Twemoji graphics © Twitter, Inc. and other contributors, licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source: <https://github.com/jdecked/twemoji>.
  The files were renamed, and their XML namespace, width/height and comments are removed when they are inlined into the page.
  The app icons in `icons/` show the raised fist (✊) on a purple gradient background.
- Lucide: <https://lucide.dev>. DM Sans: <https://github.com/googlefonts/dm-fonts>.
  Space Grotesk: <https://github.com/floriankarsten/space-grotesk>.
  Cairo: <https://github.com/Gue3bara/Cairo>.

## Original material

The sound effects in `src/assets/sounds/` are not third-party material. They are generated from scratch by
[`tools/generate-sounds.js`](tools/generate-sounds.js) (no recordings, no samples) and released under the same MIT license
as the code. [`licenses/Sound-effects-MIT.txt`](licenses/Sound-effects-MIT.txt) says so next to the other licenses.

The font and icon files keep their own licenses; they are not covered by the MIT license of the game's code (see [LICENSE](LICENSE)).
