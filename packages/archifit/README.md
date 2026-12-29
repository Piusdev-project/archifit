# archifit

Draw architecture and software diagrams from JSON. Each diagram comes out as an HTML file that opens offline, plus a link that opens it on the editable canvas at [archifit.io](https://archifit.io).

```
npx archifit parts
npx archifit parts erd
npx archifit draw input.json -o diagram.html
```

You need Node.js 20.12 or later. [SKILL.md](https://github.com/Piusdev-project/archifit/blob/main/plugins/archifit/skills/archifit/SKILL.md) describes the input format.

To have Claude Code or Codex draw for you, [install the plugin](https://github.com/Piusdev-project/archifit#install) instead.

## What it sends

- The diagram travels in the part of the link after `#`, which browsers do not send to the server.
- Anyone who has the file or the link can read the whole diagram. Leave out passwords, keys, and internal addresses.
- The plugin and the npm package collect no usage data.
- At most once a day, drawing a diagram reads the latest version number from GitHub. It is an ordinary web request and carries nothing from the diagram. Set `ARCHIFIT_NO_UPDATE_CHECK=1` to turn it off. When there is a newer version, the output of `draw` has `update`.

## License

MIT. Licenses of the bundled packages are in `bin/THIRD_PARTY_NOTICES.md`.
