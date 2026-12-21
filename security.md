# Security

The security surface of Aftertouch and the rules that protect it. General rules are in
[principles.md](principles.md); how the pieces fit in [architecture.md](architecture.md).
Update this file whenever the surface changes (new input, endpoint, secret, dependency,
permission).

## Reporting a vulnerability

Report privately through a GitHub private security advisory on the repository: Security →
[Report a vulnerability](https://github.com/pearpages/aftertouch/security/advisories/new).
Never open a public issue for an unfixed vulnerability.

## Surface

Small: a static site with no backend, no accounts and no network calls of its own.

- **The match sheet** is the one structured input. It comes from Futbol Manager in the same
  page, or from the demo's bundled samples. It is validated against the contract version
  before the engine sees it; an unsupported or malformed sheet is refused, never patched up.
  Team and player names are drawn as text on the canvas, never inserted as HTML.
- **Keyboard and gamepad input** only produce engine commands, and M, − and + the sound
  settings.
- **Local storage** holds one key, `aftertouch.sound`: the volume and mute (#27), nothing
  personal. It is read as untrusted: anything but a whole volume 0–10 and a boolean is ignored
  for the defaults, and a storage that throws (blocked, full) is ignored too.
- **Web Audio** plays sound synthesised in the page; nothing is fetched.
- No cookies, no storage of personal data. If analytics are added to the demo, they follow
  the same cookie-free approach as Futbol Manager.

## Secrets

- Never committed. There are none today; GitHub Pages deploys need no secret beyond the
  workflow's own token.
- `.env*` files are gitignored; an example file lists names only.

## Dependencies

Minimal runtime dependencies: the engine and contract have none, the client needs none beyond
the browser. Lockfile committed. CI (`.github/workflows/ci.yml`) runs with read-only
permissions, its actions pinned by full commit SHA; only its `deploy` job, on a push to `main`
after every check passes, gets `pages: write` and `id-token: write` to publish the demo.
`release.yml`, on a version tag only, gets `contents: write` to create the GitHub Release; it
runs no project code. @vitest/coverage-v8 is a dev dependency only, never shipped. Dependabot (`.github/dependabot.yml`) opens
weekly update PRs for npm packages and those actions; each bump still updates
[docs/stack.md](docs/stack.md).

## Known risks

None known.
