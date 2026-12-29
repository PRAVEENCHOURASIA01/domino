export type NodeKind = 'thing' | 'known' | 'stored' | 'account';
export type Certainty = 'sure' | 'maybe';
export type Mode = 'attack' | 'lockout';

/** One way to obtain a node. Every need is required (AND). */
export interface Path {
  needs: string[];
  certainty: Certainty;
}

/** Something that can be obtained. Any one path is enough (OR). */
export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  /** 1 to 5 for accounts, 0 for everything else. */
  importance: number;
  /** The owner has it today. */
  held: boolean;
  paths: Path[];
}

export interface Graph {
  nodes: GraphNode[];
}

export type FixOp =
  | { op: 'removePath'; node: string; needs: string[] }
  | { op: 'addPath'; node: string; needs: string[] }
  | { op: 'setPaths'; node: string; paths: string[][] }
  | { op: 'hold'; node: string; label?: string };

export interface Fix {
  id: string;
  label: string;
  minutes: number;
  ops: FixOp[];
}

/** Scenario id → the node ids that are taken (attack) or lost (lockout). */
export interface Scenarios {
  attack: Record<string, string[]>;
  lockout: Record<string, string[]>;
}
