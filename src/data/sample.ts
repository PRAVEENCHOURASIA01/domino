import type { Category } from '../catalog';
import type { Fix, Graph, Scenarios } from '../engine';
import ananya from '../engine/fixtures/ananya.json';
import type { DominoMap, FixPlanItem, NodeInfo } from '../model/types';

/** Ananya is invented. Her settings are examples, not claims about how these services treat everyone. */
const accounts: Record<string, { category: Category; service?: string }> = {
  gmail: { category: 'email', service: 'google' },
  yahoo: { category: 'email', service: 'yahoo' },
  bitwarden: { category: 'manager', service: 'bitwarden' },
  upi: { category: 'money' },
  netbanking: { category: 'money', service: 'indianbank' },
  digilocker: { category: 'government', service: 'digilocker' },
  whatsapp: { category: 'messages', service: 'whatsapp' },
  instagram: { category: 'social', service: 'instagram' },
  linkedin: { category: 'social', service: 'linkedin' },
  github: { category: 'work', service: 'github' },
  vercel: { category: 'work', service: 'vercel' },
  registrar: { category: 'work' },
  amazon: { category: 'shopping', service: 'amazon' },
  netflix: { category: 'fun', service: 'netflix' },
  spotify: { category: 'fun', service: 'spotify' },
};

const steps: Record<string, string[]> = {
  gmail_drop_yahoo: ["Open your Google Account's security settings.", 'Find the recovery email.', 'Remove the old Yahoo address, or change it to a mailbox you still use.'],
  gmail_codes_paper: ["Open your Google Account's security settings.", 'Create a new set of backup codes.', 'Print them, or write them down.', 'Keep the paper at home, away from your phone and not inside Bitwarden.'],
  yahoo_drop_sim: ['Open the Yahoo account security page.', 'Remove the recovery phone number.'],
  github_codes: ["Open GitHub's two-factor settings.", 'View your recovery codes.', 'Print them and keep the paper at home, away from your phone.'],
  social_drop_sim: ['In each app, check that the email address is right.', 'Then remove the phone number as a way to sign in or reset.'],
  registrar_2fa: ["Open the registrar's security settings.", 'Turn on sign-in codes from an authenticator app.'],
  registrar_2fa_codes: ["Open the registrar's security settings.", 'Turn on sign-in codes from an authenticator app.', 'Print the backup codes and keep the paper at home.'],
};

export const sampleMap = (): DominoMap => ({
  version: 1,
  sample: true,
  graph: structuredClone({ nodes: ananya.nodes }) as Graph,
  info: Object.fromEntries(
    Object.entries(accounts).map(([id, a]): [string, NodeInfo] => [id, { ...a, confirmed: true, origin: 'sample' }]),
  ),
});

export const sampleFixes: FixPlanItem[] = (ananya.fixes as Fix[]).map((fix) => ({
  ...fix,
  publicLabel: fix.label,
  steps: steps[fix.id] ?? [],
}));

export const sampleScenarios: Scenarios = { attack: ananya.attack, lockout: ananya.lockout };
