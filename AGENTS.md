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

## Colors

`packages/archifit/src/theme.css` is the only place for the colors, corners, and fonts of a diagram. The HTML file and the archifit.io canvas both import it (`archifit/theme.css`). Do not redefine its tokens in `page.css`.

## Release

Users get a change only when the version goes up. Set the same version in `packages/archifit/package.json`, both `plugin.json` files in `plugins/archifit`, and the root `.claude-plugin/plugin.json`, and merge that to `main`. Installed plugins can update right away, and `release.yml` publishes the npm package.

Do not run `npm publish` by hand. If a release fails, fix the cause and run the workflow again on `main`.
