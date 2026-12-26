# Third-Party Notices

RodinaRPS is licensed under the MIT License ([LICENSE](../LICENSE)). The
fonts and icons below are bundled in this repository, so the game never
loads anything from another site. They keep their own licenses, and the
full texts are in this folder, which is published with the game
(`<site>/Notice/`).

| Component | Version | License | Text | Where |
|-----------|---------|---------|------|-------|
| DM Sans (variable, Latin subset) | 4.004 | SIL OFL 1.1 | [DM-Sans-OFL.txt](DM-Sans-OFL.txt) | `src/assets/fonts/` |
| Space Grotesk (variable, Latin subset) | 2.000 | SIL OFL 1.1 | [Space-Grotesk-OFL.txt](Space-Grotesk-OFL.txt) | `src/assets/fonts/` |
| Cairo (variable, Arabic subset) | 3.130 | SIL OFL 1.1 | [Cairo-OFL.txt](Cairo-OFL.txt) | `src/assets/fonts/` |
| Lemonada (variable, Arabic and Latin subsets), X-O screens only | 4.005 | SIL OFL 1.1 | [Lemonada-OFL.txt](Lemonada-OFL.txt) | `src/assets/fonts/` |
| Twemoji graphics (hands, party popper, skull, handshake, trophy, favicon, app icons) | — | CC BY 4.0 | [Twemoji-CC-BY-4.0.txt](Twemoji-CC-BY-4.0.txt) | `src/ui/iconSvg.js` (the seven emoji entries), `favicon.svg`, `icons/` |
| Lucide icons (clock, arrows, pause, play, …) | 1.73.0 | ISC (Feather-derived icons: MIT) | [Lucide-ISC-and-Feather-MIT.txt](Lucide-ISC-and-Feather-MIT.txt) | `src/ui/iconSvg.js` (all other entries) |

## Attribution

- Twemoji graphics © Twitter, Inc. and other contributors, licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source:
  <https://github.com/jdecked/twemoji>. The files were renamed, and their
  XML namespace, width, height and comments are removed when they are
  inlined into the page. The app icons in `icons/` show the raised fist
  (✊) on a purple gradient background.
- Lucide: <https://lucide.dev>. Some of its icons derive from Feather by
  Cole Bemis.
- Fonts: [DM Sans](https://github.com/googlefonts/dm-fonts),
  [Space Grotesk](https://github.com/floriankarsten/space-grotesk),
  [Cairo](https://github.com/Gue3bara/Cairo),
  [Lemonada](https://github.com/Gue3bara/Lemonada).

## Original material

The sound effects in `src/assets/sounds/` are not third-party material.
[`tools/generate-sounds.js`](../tools/generate-sounds.js) calculates them
from scratch, with no recordings or samples, and they are released under the
same MIT license as the code ([Sound-effects-MIT.txt](Sound-effects-MIT.txt)).

## Development only

Vitest and its dependencies are installed from npm to run the tests. They
are not part of the published game.
