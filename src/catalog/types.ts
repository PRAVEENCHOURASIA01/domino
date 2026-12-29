/**
 * What a way in can ask for. A slot becomes a real node when someone's map is built: "sim" turns
 * into their own SIM, "email" into the mailbox that account uses. The last three are other
 * services in this catalog, for "sign in with GitHub" and similar.
 */
export const SLOTS = [
  'password', 'sim', 'phone', 'email', 'authenticator', 'codes', 'pin', 'bank_card', 'aadhaar', 'pan', 'secret_key',
  'google', 'github', 'indianbank',
] as const;
export type Slot = (typeof SLOTS)[number];

/** `verified`: the official page clearly describes it. `typical`: common, but not confirmed there. */
export type Status = 'verified' | 'typical';

export interface CatalogPath {
  needs: Slot[];
  /** Plain words for the tick box, starting with what the person would use. */
  label: string;
  status: Status;
  certainty: 'sure' | 'maybe';
  /** Ticked before the person has said anything. Off for options that must be switched on first. */
  usual: boolean;
}

export type SlotOp =
  | { op: 'removePath'; needs: Slot[] }
  | { op: 'addPath'; needs: Slot[] }
  | { op: 'hold'; slot: 'codes' | 'pin' };

export interface CatalogFix {
  id: string;
  /** "{name}" is replaced by the account's name. */
  label: string;
  minutes: number;
  steps: string[];
  ops: SlotOp[];
}

export interface Source {
  url: string;
  /** `page`: opened and read. `extract`: the site blocks automated reading, so only a search extract of the official page was seen. */
  read: 'page' | 'extract';
}

export const CATEGORIES = ['email', 'manager', 'money', 'government', 'messages', 'social', 'work', 'files', 'shopping', 'fun', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Service {
  id: string;
  name: string;
  domains: string[];
  category: Category;
  /** Also a mailbox, so other accounts can be reset through it. */
  mailbox?: true;
  region: 'global' | 'india';
  defaultImportance: 1 | 2 | 3 | 4 | 5;
  paths: CatalogPath[];
  possibleFixes: CatalogFix[];
  sources: Source[];
  lastChecked: string;
  status: Status;
  /** Something worth knowing that the paths can't say. */
  note?: string;
}
