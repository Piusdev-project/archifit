// JSON Schema of the input that draws a diagram. diagram.ts reads the allowed fields from here, and
// the archifit.io MCP server shows it to the AI.

import { FRAME_COLORS } from '@/types/playground';

const string = (description: string) => ({ type: 'string', description }) as const;

export const NODES = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      id: string('Short name used within this call. ids in the result maps it to the canvas id.'),
      part: string('A part value from list_parts, such as langgraph:llm-call'),
      label: string('Name. Defaults to the part name.'),
      description: string('One line on what it does here'),
      parent: string('id of the frame or containing node that holds this node'),
      row: {
        type: 'integer',
        description: 'Message row where an Activation or Fragment starts (from 0)',
      },
      span: { type: 'integer', description: 'Number of Lifelines a Fragment covers' },
      data: {
        type: 'object',
        description: 'Fields for this part, as given by list_parts. Put variant here too.',
      },
    },
    required: ['id', 'part'],
  },
} as const;

export const EDGES = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      from: string('Source node id'),
      to: string('Target node id'),
      kind: string(
        "An edgeKinds value from list_parts. Defaults to the default kind for the source node's domain"
      ),
      label: string('Text on the edge'),
      data: { type: 'object', description: 'Fields for this edge kind, as given by list_parts' },
    },
    required: ['from', 'to'],
  },
} as const;

export const FRAMES = {
  type: 'array',
  description: "Sections that group parts. Put a frame id in a node's parent to place it inside.",
  items: {
    type: 'object',
    properties: {
      id: string('Short name used within this call'),
      label: string('Section name'),
      color: { type: 'string', enum: FRAME_COLORS },
      parent: string('id of the outer frame'),
    },
    required: ['id'],
  },
} as const;

export const DIRECTIONS = ['DOWN', 'RIGHT'] as const;

export const DIRECTION = {
  type: 'string',
  enum: DIRECTIONS,
  description: 'Flow direction. Defaults to the canvas setting.',
} as const;
