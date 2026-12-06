# Security

The security surface of Aftertouch and the rules that protect it. General rules are in
[principles.md](principles.md); how the pieces fit in [architecture.md](architecture.md).
Update this file whenever the surface changes (new input, endpoint, secret, dependency,
permission).

## Reporting a vulnerability

Report privately through a GitHub private security advisory on the repository (being enabled
in [#8](https://github.com/pearpages/aftertouch/issues/8)). Never open a public issue for an
unfixed vulnerability.

## Surface

Small: a static site with no backend, no accounts and no network calls of its own.

- **The match sheet** is the one structured input. It comes from Futbol Manager in the same
  page, or from the demo's bundled samples. It is validated against the contract version
  before the engine sees it; an unsupported or malformed sheet is refused, never patched up.
  Team and player names are drawn as text on the canvas, never inserted as HTML.
- **Keyboard and gamepad input** only produce engine commands.
- No cookies, no storage of personal data. If analytics are added to the demo, they follow
  the same cookie-free approach as Futbol Manager.

## Secrets

- Never committed. There are none today; GitHub Pages deploys need no secret beyond the
  workflow's own token.
- `.env*` files are gitignored; an example file lists names only.

## Dependencies

Minimal runtime dependencies: the engine and contract have none, the client needs none beyond
the browser. Lockfile committed, CI actions pinned. Dependabot comes with CI
([#7](https://github.com/pearpages/aftertouch/issues/7)).

## Known risks

None known.
