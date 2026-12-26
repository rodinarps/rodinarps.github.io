# Security Policy

## Supported versions

Only the deployed game, the latest commit on `main`, is supported.

## Reporting a vulnerability

Do not open a public issue.

1. Use **Security → Report a vulnerability** on the
   [repository](https://github.com/rodinarps/rodinarps.github.io/security/advisories/new), or
2. email **abukaram01@proton.me**.

Include the browser, reproduction steps and impact.

| Step | Target |
|------|--------|
| Acknowledgement | 7 days |
| Assessment and plan | 14 days |
| Coordinated disclosure | 90 days, sooner once a fix ships |

## Scope

**In scope:** the game's files, the service worker, the Content Security
Policy, backup import, and the deploy workflow.

**Out of scope:**

* GitHub Pages itself. Report it to GitHub.
* Vulnerabilities in the browser.
* Changing your own saved data or scores. The game has no server and no
  leaderboard, so there is nothing to protect from the player.

## Security model

* **Self-contained.** The policy `default-src 'none'; script-src 'self';
  style-src 'self'; font-src 'self'; manifest-src 'self'; img-src 'self';
  connect-src 'self'; base-uri 'none'` allows no inline script or style, no
  `eval` and no other origin. Tests fail if the policy gains `unsafe`, a
  wildcard or an address, or if any source file contains a web address.
* **Nothing leaves the device.** There is no server, no account, no
  analytics and no cookie. History and preferences live in the browser's
  `localStorage` and are never sent anywhere.
* **Backups are untrusted input.** An imported file is parsed as JSON, and
  every record is replayed: moves must be legal, must alternate, and must end
  exactly when a game is decided. Lengths are capped. A hand-edited file, or
  a backup of another game, is refused. Each history keeps only its newest
  500 entries.
* **Safe rendering.** Text is inserted with `textContent`. `innerHTML` is
  used only for the game's own constant SVG markup (icons, marks and board
  lines), never for stored or imported data.
* **Constrained service worker.** It handles only same-origin `GET`
  requests, stores only successful same-origin responses, and never contacts
  another site.
* **No runtime dependencies.** The game is plain files. npm is used only for
  the tests (Vitest), and CI installs from the committed lock file with
  `npm ci`.
* **Safe publishing.** The workflow runs the tests before it publishes, has
  only the permissions Pages needs (`contents: read`, `pages: write`,
  `id-token: write`), uses actions pinned to commit hashes, and holds no
  secrets. It copies only the game's files, never the tests, `node_modules`
  or `package.json`, and a test checks that.

## Known limitations

* The policy is delivered in a `<meta>` tag because GitHub Pages does not
  allow custom headers. `frame-ancestors` and other header-only directives
  are unavailable, so another site can frame the game. It holds nothing
  sensitive, so the impact is limited to visual deception.
* Response headers such as HSTS are set by GitHub Pages, not by this
  repository.
* `localStorage` is shared by every page on the same origin and is not
  encrypted. Keys are prefixed with `rodinarps:` to avoid collisions, not to
  isolate them.
* The pinned actions and the development dependencies are updated by hand;
  there is no automated update configuration.

## Disclosure

Reporters are credited in the release notes unless they ask otherwise.
Good-faith research that follows this policy is welcome.
