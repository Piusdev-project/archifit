# ArchiFit

Ask Claude Code or Codex for a diagram and get an HTML file that opens offline. A button in the file opens the same diagram on an editable canvas at [archifit.io](https://archifit.io). No account needed.

## What it draws

Agent and LangGraph flows, layered backends, cloud infrastructure, UML, flowcharts, layer stacks, trees and org charts, event models, data flow diagrams, ERDs and database schemas, and C4.

Ask in your own words:

- "Draw the architecture of this repository"
- "Draw a sequence diagram of the login flow"
- "Draw an ERD of this schema"

## What it runs

You need Node.js 20.12 or later. The skill has your agent run one script from this folder, `skills/archifit/scripts/archifit.mjs`. It reads the JSON file your agent wrote and writes one HTML file. It installs nothing.

The script is a minified bundle. Its source is in [packages/archifit](https://github.com/Piusdev-project/archifit/tree/main/packages/archifit), and `pnpm build` there produces the same file.

## What it sends

- **Update check.** At most once a day, drawing a diagram reads the latest version number from GitHub and notes the time in `~/.cache/archifit/update-check`. It is an ordinary web request and carries nothing from the diagram. Set `ARCHIFIT_NO_UPDATE_CHECK=1` to turn it off.
- **Edit link.** The diagram travels in the part of the link after `#`, which browsers do not send to the server. Anyone who has the link can read the whole diagram, so leave out passwords, keys, and internal addresses.
- The plugin collects no usage data.

## License

[MIT](LICENSE). Licenses of the bundled packages are in [THIRD_PARTY_NOTICES.md](skills/archifit/scripts/THIRD_PARTY_NOTICES.md).
