# Working in this repository

## English only

Everything the public can read here is in English: code comments, test names, documentation, commit messages, branch names, issues, pull requests, reviews, and release notes. This overrides any personal or global setting that asks for another language.

Korean is allowed only in:

- `README.ko.md`. Update it together with `README.md`.
- Markdown front matter, such as the Korean trigger phrases in `plugins/archifit/skills/archifit/SKILL.md`.
- The body of a Markdown file whose front matter has `lang: ko`.
- Values of a `ko:` key in code. They are the product's Korean UI text.

Run `node scripts/check-english.mjs` before you commit. The `english-gate` check runs it on files, commit messages, and pull request text, and `main` requires it to pass. `english-discussion` runs it on issues, reviews, and comments by maintainers.

Visitors may open issues and comment in any language. Never ask them to rewrite. Reply in English, and start with a short English summary of what they wrote.

## Public repository

Leave out internal paths, private repository contents, ticket keys, and credentials.

## Plugin folder

`plugins/archifit` is everything a user installs, and the only folder submitted to plugin directories. Keep development files out of it.

The root `.claude-plugin/plugin.json` is not a plugin. Installed copies read its `version` from `main` to learn about updates, so do not move or remove it.

## Generated files

`plugins/archifit/skills/archifit/scripts/archifit.mjs` and the marked regions of `plugins/archifit/skills/archifit/SKILL.md` are built from `packages/archifit/src`. Run `pnpm build` in `packages/archifit` after you change the source, and commit both.

The question each domain answers is in `catalog/index.ts`, and the drawing rules are in `mcp/guide.ts`. The skill and the archifit.io canvas both use them. Do not write them a second time.

## Shared with archifit.io

The HTML file and the archifit.io canvas draw the same diagram, so whatever both need is written once, here, and exported from the package:

- Colors, corners, fonts, and the CSS every drawing shares: `packages/archifit/src/theme.css`. Do not repeat them in `page.css`.
- How a read-only view opens, zooms, highlights, and names its buttons: `components/playground/preview/view.ts` and `viewText.ts`.
- The input fields an AI may send: `utils/playground/mcp/inputSchema.ts`.
- The logo shape, the example diagram, and the install commands: `logo.ts`, `examples.ts`, and `install.ts`.
- The example requests and the privacy facts: `about.ts`. The README files repeat them for readers who see only one of them, and a test fails when the wording differs.

When `src/html` needs a value the canvas also has, move it to a shared module and add it to `exports` in `package.json`. The build of archifit.io stops when the site declares an exported name again. Before you rename or remove an export, check that the site no longer imports it.

## Release

Users get a change only when the version goes up. Set the same version in `packages/archifit/package.json`, both `plugin.json` files in `plugins/archifit`, and the root `.claude-plugin/plugin.json`, and merge that to `main`. Installed plugins can update right away, and `release.yml` publishes the npm package.

Do not run `npm publish` by hand. If a release fails, fix the cause and run the workflow again on `main`.
