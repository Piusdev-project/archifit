// Writes a diagram in the format persistence.ts reads. A separate file, since the page script needs
// only this and the reader brings the whole catalog.

import {
  SNAPSHOT_VERSION,
  type FrameNode,
  type GraphEdge,
  type GraphNode,
  type PlaygroundSnapshot,
  type StateSchemaField,
  type ToolDefinition,
} from '@/types/playground';

// Builds a serialized snapshot from nodes/edges/frames/stateSchema/toolLibrary. A mutable copy.
export function exportSnapshot(
  nodes: ReadonlyArray<GraphNode>,
  edges: ReadonlyArray<GraphEdge>,
  stateSchema: ReadonlyArray<StateSchemaField> = [],
  toolLibrary: ReadonlyArray<ToolDefinition> = [],
  frames: ReadonlyArray<FrameNode> = []
): PlaygroundSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    // Deep copy by JSON round trip to block outside mutation.
    nodes: JSON.parse(JSON.stringify(nodes)) as GraphNode[],
    edges: JSON.parse(JSON.stringify(edges)) as GraphEdge[],
    stateSchema: JSON.parse(JSON.stringify(stateSchema)) as StateSchemaField[],
    toolLibrary: JSON.parse(JSON.stringify(toolLibrary)) as ToolDefinition[],
    frames: JSON.parse(JSON.stringify(frames)) as FrameNode[],
  };
}
