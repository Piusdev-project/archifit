// Drawing rules for any AI that draws. listParts returns them and build.mjs writes them to SKILL.md,
// so they must not mention the CLI, a tool name, or files.

export const WHEN_NOTHING_FITS: readonly string[] = [
  '**The kind of diagram is missing**, such as a mind map, a use case diagram, or a timeline: do not draw it as another kind without asking. Say that ArchiFit does not support it, name the closest domain and what the diagram would lose, and ask whether to draw that or answer in another format such as Mermaid.',
  '**Only a part is missing**, such as a cloud service: use `backend:component`, or `langgraph:custom` in an agent flow, with the real name in `label`. Do not use the part of a different product. Say in the reply which parts are generic.',
  'One diagram can mix parts from several domains, for example an API from `backend` and a database from `infra-aws`.',
  'When the user names only a subject, such as "draw our payment system", choose the domain yourself and do not ask.',
];

export const KEEP_IT_READABLE: readonly string[] = [
  'Aim for 6 to 14 nodes. Past 20, split into an overview and a detail diagram.',
  'Name the thing in `label` (up to about 20 characters) and say what it does in one short line of `description`: up to about 25 characters in English or 13 in Korean. Longer text is cut off with `…` on the diagram and shown in full only after a click.',
  'Parts of `sequence`, `state-machine`, `activity`, `component`, `deployment`, and `erd` do not draw `description`, and neither do `flowchart:decision`, `data-flow:trust-boundary`, `c4:system-boundary`, and `c4:container-boundary`. There, put what the reader needs in `label` or `data.reason`.',
  'Give each frame a different `color`. Parts of `langgraph`, `backend`, `infra-*`, and `deployment` then take the color of their frame, and lines the color of the part they reach, which tells apart lines that leave one part or run side by side. Parts of other domains keep their own color, so set `data.color` on them when they should match their frame.',
  'In a backend diagram, use `be-reads` and `be-writes` for lines to a database, an index, or a cache, and give a generic component the `variant` that matches its layer.',
  'Label an edge only when the label adds something: a condition, a protocol, a data name.',
  '`data.reason` writes a design reason beside a node: a short title, a line break, then one sentence. Use it on at most three nodes, and only for a decision the reader would question.',
  'Write names and text in the language of the conversation. Keep code identifiers as they are.',
];
