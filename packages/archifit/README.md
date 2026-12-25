# archifit

Draw architecture and software diagrams from JSON. Each diagram comes out as an HTML file that opens offline, plus a link that opens it on the editable canvas at [archifit.io](https://archifit.io).

```
npx archifit parts
npx archifit parts erd
npx archifit draw input.json -o diagram.html
```

You need Node.js 20.12 or later. [SKILL.md](https://github.com/Piusdev-project/archifit/blob/main/skills/archifit/SKILL.md) describes the input format.

To have Claude Code or Codex draw for you, [install the plugin](https://github.com/Piusdev-project/archifit#install) instead.

The link carries the whole diagram, so leave out passwords, keys, and internal addresses.

MIT. Licenses of the bundled packages are in `bin/THIRD_PARTY_NOTICES.md`.
