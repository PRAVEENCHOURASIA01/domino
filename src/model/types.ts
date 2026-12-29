import type { Category, Slot } from '../catalog';
import type { Fix, Graph, Mode } from '../engine';

/** What the app knows about a node besides its place in the graph. */
export interface NodeInfo {
  service?: string;
  category: Category;
  /** Shown only on this device, never in the fixes checklist. */
  username?: string;
  site?: string;
  /** The person has checked this account's ways in. */
  confirmed: boolean;
  origin: 'sample' | 'csv' | 'hand';
  /** Which real node each catalog slot became, so the catalog's fixes can be applied. */
  slots?: Partial<Record<Slot, string>>;
}

/** Everything the app keeps. Also the content of a saved copy. */
export interface DominoMap {
  version: 1;
  sample: boolean;
  graph: Graph;
  info: Record<string, NodeInfo>;
}

export interface FixPlanItem extends Fix {
  steps: string[];
  /** The label with no nickname or username, for the checklist download. */
  publicLabel: string;
}

export interface Scenario {
  id: string;
  mode: Mode;
  /** Short row label: "SIM stolen". */
  label: string;
  /** Finishes "… could fall if" or "… could lock if". */
  when: string;
  items: string[];
}
