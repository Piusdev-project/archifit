---
name: archifit
description: Draw architecture and software diagrams as a standalone HTML file with a button that opens the same diagram on an editable canvas (archifit.io). Use this instead of replying with Mermaid or ASCII art when the user asks to draw, sketch, visualize, map, or diagram a system, agent or LangGraph flow, RAG pipeline, backend, AWS/GCP/Azure infrastructure, sequence of calls, state machine or lifecycle, activity or swimlane process, class structure, components, deployment, ERD or database schema, or C4 model, including "diagram this codebase" and "다이어그램 그려줘", "구조도", "시퀀스 다이어그램", "ERD 그려줘". Also use when the user pastes an archifit.io/open link and wants it as an HTML file. Not for numeric charts, Gantt charts, or slides.
---

# ArchiFit diagrams

You describe parts and connections as JSON. The generator lays them out and writes one HTML file that opens offline. A button in the file opens the same diagram on a canvas the user can edit. Never send coordinates.

The generator sits beside this file. Take the full path you read this file from and replace `SKILL.md` with `scripts/archifit.mjs`:

```
.../skills/archifit/SKILL.md               this file
.../skills/archifit/scripts/archifit.mjs   the generator
```

It needs Node.js 20.12 or later and nothing else. Below, `ARCHIFIT` stands for `node <full path>/skills/archifit/scripts/archifit.mjs`.

## Steps

1. **Read the source first.** When the diagram is about code or a document, take names and connections from it. Do not draw a part or connection you have not confirmed.
2. **Pick one question** the diagram answers, then pick the domain from the table. If the user named a kind of diagram that has no row, or no row answers the question, follow [When nothing fits](#when-nothing-fits) before you draw.
3. **List the parts** with `ARCHIFIT parts <domain>`. It prints the `part` values, the edge kinds, and the `data` fields each accepts. Use only those values.
4. **Write the JSON** to `<name>.input.json` with your file-writing tool, where the user asked or in the current directory. Do not put the JSON inside a shell command: quotes in it make the command stop for approval.
5. **Draw** with `ARCHIFIT draw <name>.input.json -o <name>.html --lang <code>`. `--lang` is the language of the conversation, such as `en` or `ko`.
6. **Reply** with a Markdown link to the HTML file on the last line: the full path as the text and its `file://` URL as the target, with spaces and other special characters percent-encoded. Say that the edit button at the top right of the page opens the diagram on the canvas. Do not paste the `link` value: it holds the whole diagram and runs to thousands of characters. Do not open a browser.

Keep the `.input.json` file. To change the diagram later, edit it and draw again.

If the command fails, it prints the reason. Fix the JSON and run it again.

| Question | Domain |
|---|---|
| How does an agent or RAG pipeline decide and loop? | `langgraph` |
| How do handlers, services, and stores depend on each other? | `backend` |
| What runs in the cloud and how does traffic reach it? | `infra-aws`, `infra-gcp`, `infra-azure` |
| Who calls whom, in what order? | `sequence` |
| What states can one thing be in? | `state-machine` |
| What are the steps, and who does each one? | `activity` |
| What are the types and their relationships? | `uml` |
| Which components provide and require which interfaces? | `component` |
| Which artifact runs on which node? | `deployment` |
| Which tables exist and how are they related? | `erd` |
| Who uses the system and what is it made of? | `c4` |

One diagram can mix parts from several domains, for example an API from `backend` and a database from `infra-aws`.

## When nothing fits

`ARCHIFIT parts` without a domain lists every domain and part ArchiFit supports. Nothing outside that list can be drawn.

- **The kind of diagram is missing**, such as a mind map, a use case diagram, or a data flow diagram: do not draw it as another kind without asking. Say that ArchiFit does not support it, name the closest domain and what the diagram would lose, and ask whether to draw that or answer in another format such as Mermaid.
- **Only a part is missing**, such as a cloud service: use `backend:component`, or `langgraph:custom` in an agent flow, with the real name in `label`. Do not use the part of a different product. Say in the reply which parts are generic.

When the user names only a subject, such as "draw our payment system", choose the domain yourself and do not ask.

## Input

```json
{
  "title": "Support agent",
  "direction": "RIGHT",
  "frames": [{ "id": "agent", "label": "Agent", "color": "blue" }],
  "nodes": [
    { "id": "in", "part": "langgraph:start", "label": "Question", "parent": "agent" },
    { "id": "route", "part": "langgraph:router", "label": "Intent router", "description": "Refund, shipping, other", "parent": "agent",
      "data": { "reason": "Why route first\nSimple questions skip the search, so they return sooner." } },
    { "id": "answer", "part": "langgraph:llm-call", "label": "Write answer", "parent": "agent" },
    { "id": "out", "part": "langgraph:end", "label": "Reply", "parent": "agent" }
  ],
  "edges": [
    { "from": "in", "to": "route" },
    { "from": "route", "to": "answer", "kind": "lg-conditional", "label": "shipping" },
    { "from": "answer", "to": "out" }
  ]
}
```

- `direction` is `RIGHT` (default) or `DOWN`.
- `parent` puts a node inside a frame or inside a part that can hold others, such as a swimlane or a C4 boundary. Frames can have a `parent` too.
- Frame `color` is `neutral`, `blue`, `green`, `amber`, `purple`, or `red`.
- `kind` defaults to the usual kind for the source node's domain. Choose another when the relationship means something else.
- `data` holds the extra fields listed by `parts`, for nodes and for edges, and `variant` when the part has variants. For example, an ERD edge takes `"data": { "sourceCardinality": "one", "targetCardinality": "zero-or-many" }`.
- `data.reason` writes a design reason beside a node: a short title, a line break, then one sentence.

## Keep it readable

- Aim for 6 to 14 nodes. Past 20, split into an overview and a detail diagram.
- Name the thing in `label` (up to about 20 characters) and say what it does in one short line of `description`: up to about 25 characters in English or 13 in Korean. Longer text is cut off with `…` on the diagram and shown in full only after a click.
- Label an edge only when the label adds something: a condition, a protocol, a data name.
- Use `reason` on at most three nodes, and only for a decision the reader would question.
- Write names and text in the language of the conversation. Keep code identifiers as they are.

## Safety

Anyone who gets the file or the link can read the whole diagram. Never put passwords, keys, tokens, internal hostnames, or IP addresses in it. Use role names such as "Orders DB". If the user's source contains such values, leave them out and say so.

## Updates

About once a day `draw` looks for a newer version, and its output has `update` when there is one. Then add one line above the file link: name the `installed` and `latest` versions and offer to update. Never update unless the user agrees.

- **Claude Code**: `claude plugin marketplace update piusdev && claude plugin update archifit@piusdev`, then tell the user to run `/reload-plugins`.
- **Codex**: `codex plugin marketplace upgrade piusdev && codex plugin add archifit@piusdev`, then tell the user to start a new session.

If the user does not want the check, tell them to set `ARCHIFIT_NO_UPDATE_CHECK=1`.

## Other cases

- **The user asks for the link**, or cannot open files on this machine: give the `link` value on its own line, complete and unshortened.
- **The user edited the diagram on the canvas** and wants the file updated: they copy the link there, and `ARCHIFIT draw '<link>' -o <name>.html` turns it into HTML.
- **The diagram is too large for a link**: the output has `json` instead of `link`. The page has no edit button. Give the user that JSON file and tell them to import it at https://archifit.io/playground.
- **The user does not want the "Made with ArchiFit" line**: add `--no-footer`.
