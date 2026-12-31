# ArchiFit

Diagrams from Claude Code and Codex that open on an editable canvas.

[Korean](README.ko.md)

![A support agent drawn by ArchiFit](https://archifit.io/plugin/support-agent-en-light.webp)

Ask your coding agent for a diagram and you get an HTML file:

- **Read it anywhere.** It opens offline and makes no network requests. Hover to follow connections, and click a part to read what it does. Drag to select parts, then press ⌘C (Ctrl+C) to copy them for the ArchiFit canvas, or ⌘⇧C (Ctrl+Shift+C) to copy them as a PNG.
- **Edit it.** The button at the top right opens the same diagram at [archifit.io](https://archifit.io), where you can move parts, change connections, and share it again. No account needed.

To send the diagram without the file, ask your agent for the link. It is long because it holds the whole diagram.

Every part and connection has a type, so a retry loop, a tool call, and a foreign key each look and read differently.

## Install

You need Node.js 20.12 or later.

**Claude Code**

```
/plugin marketplace add Piusdev-project/archifit
/plugin install archifit@piusdev
```

**Codex**

```
codex plugin marketplace add Piusdev-project/archifit
codex plugin add archifit@piusdev
```

## Update

When a newer version is out, your agent says so after a drawing and offers to update. To do it yourself:

**Claude Code**

```
claude plugin marketplace update piusdev
claude plugin update archifit@piusdev
```

Then run `/reload-plugins`. To update automatically, open `/plugin`, go to **Marketplaces**, select `piusdev`, and turn on auto-update.

**Codex**

```
codex plugin marketplace upgrade piusdev
codex plugin add archifit@piusdev
```

## Use

Ask in your own words:

- "Draw the architecture of this repository"
- "Draw a sequence diagram of the login flow"
- "Draw an ERD of this schema"

The files go to the folder where your project already keeps diagrams, or to `diagrams/`. To keep them somewhere else, say so when you ask, or write the folder in `CLAUDE.md` or `AGENTS.md`.

ArchiFit draws agent and LangGraph flows, layered backends, AWS, GCP, Azure, Cloudflare, and Oracle Cloud infrastructure, UML (class, sequence, state machine, activity, component, deployment), flowcharts, layer stacks, trees and org charts, event models, data flow diagrams, ERDs and database schemas, and C4 models.

## Privacy

- The diagram travels in the part of the link after `#`, which browsers do not send to the server.
- Anyone who has the file or the link can read the whole diagram. Leave out passwords, keys, and internal addresses.
- The plugin and the npm package collect no usage data. archifit.io counts visits only after a visitor accepts cookies, and never receives the diagram.
- At most once a day, drawing a diagram reads the latest version number from GitHub. It is an ordinary web request and carries nothing from the diagram. Set `ARCHIFIT_NO_UPDATE_CHECK=1` to turn it off.

## Run the generator yourself

```
node plugins/archifit/skills/archifit/scripts/archifit.mjs parts
node plugins/archifit/skills/archifit/scripts/archifit.mjs draw input.json -o diagram.html
```

[SKILL.md](plugins/archifit/skills/archifit/SKILL.md) describes the input format.

## Develop

```
cd packages/archifit
pnpm install
pnpm build
pnpm test
```

`pnpm build` rewrites `plugins/archifit/skills/archifit/scripts/archifit.mjs`. Commit it with your change.

The npm package also has import entry points. They exist for archifit.io and can change in any release.

## Credits

[archify](https://github.com/tt-a1i/archify) and [diagram-design](https://github.com/cathrynlavery/diagram-design) shaped how the diagrams read. ArchiFit is built on [React Flow](https://reactflow.dev), [ELK](https://github.com/kieler/elkjs), and [Lucide](https://lucide.dev). Licenses are in [THIRD_PARTY_NOTICES.md](plugins/archifit/skills/archifit/scripts/THIRD_PARTY_NOTICES.md).

## License

[MIT](LICENSE). The AWS, Azure, and Google Cloud icons in [vendor-icons](packages/archifit/vendor-icons) belong to their vendors and are not MIT licensed. Their terms are in [NOTICE.md](packages/archifit/vendor-icons/NOTICE.md).
