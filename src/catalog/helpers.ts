import type { CatalogFix, CatalogPath, Slot, Source } from './types';

/** Clearly described on the official page, so it can count as `sure`. */
export const sure = (label: string, ...needs: Slot[]): CatalogPath => ({ label, needs, status: 'verified', certainty: 'sure', usual: true });
/** Common, but the official page doesn't promise it. */
export const maybe = (label: string, ...needs: Slot[]): CatalogPath => ({ label, needs, status: 'typical', certainty: 'maybe', usual: true });
/** Real, but only after the person switches it on. Offered as an empty tick box. */
export const optional = (path: CatalogPath): CatalogPath => ({ ...path, usual: false });

export const page = (url: string): Source => ({ url, read: 'page' });
export const extract = (url: string): Source => ({ url, read: 'extract' });

const KEEP_ON_PAPER = 'Keep the paper at home, away from your phone and not inside your password manager.';

/** Print backup codes, so losing the phone is no longer the end. */
export const printCodes = (what = 'backup codes', ...extra: Slot[][]): CatalogFix => ({
  id: 'codes',
  label: `Print the ${what} for {name}`,
  minutes: 5,
  steps: ["Open the account's security settings.", `Create or view your ${what}.`, 'Print them or write them down.', KEEP_ON_PAPER],
  ops: [{ op: 'hold', slot: 'codes' }, { op: 'addPath', needs: ['password', 'codes'] }, ...extra.map((needs) => ({ op: 'addPath' as const, needs }))],
});

/** Stop a text message on its own from opening the account. */
export const dropSim: CatalogFix = {
  id: 'drop_sim',
  label: 'Remove your phone number as a way into {name}',
  minutes: 4,
  steps: [
    'First check that your email address on this account is right and that you can open it.',
    "Open the account's security or contact settings.",
    'Remove the phone number, or turn off resets by text message if the service offers that.',
  ],
  ops: [{ op: 'removePath', needs: ['sim'] }],
};

export const dropRecoveryEmail: CatalogFix = {
  id: 'drop_email',
  label: 'Remove the old recovery email from {name}',
  minutes: 3,
  steps: ["Open the account's security settings.", 'Find the recovery email.', 'Remove it, or change it to a mailbox you use and protect well.'],
  ops: [{ op: 'removePath', needs: ['sim', 'email'] }, { op: 'removePath', needs: ['email'] }],
};

const twoFactorOps = (reset: boolean): CatalogFix['ops'] => [
  { op: 'removePath', needs: ['password'] },
  { op: 'removePath', needs: ['email'] },
  { op: 'removePath', needs: ['sim'] },
  { op: 'addPath', needs: ['password', 'authenticator'] },
  ...(reset ? [{ op: 'addPath' as const, needs: ['email', 'authenticator'] as Slot[] }] : []),
];

/** The tempting version and the good version of the same idea, so the app can show the difference. */
export const twoFactor = (reset = true): CatalogFix[] => [
  {
    id: 'two_factor_codes',
    label: 'Turn on an authenticator app for {name} and print the codes',
    minutes: 8,
    steps: ["Open the account's security settings.", 'Turn on two-factor sign-in with an authenticator app.', 'Print the backup codes it gives you.', KEEP_ON_PAPER],
    ops: [...twoFactorOps(reset), { op: 'hold', slot: 'codes' }, { op: 'addPath', needs: ['password', 'codes'] }],
  },
  {
    id: 'two_factor',
    label: 'Turn on an authenticator app for {name}, without saving codes',
    minutes: 5,
    steps: ["Open the account's security settings.", 'Turn on two-factor sign-in with an authenticator app.'],
    ops: twoFactorOps(reset),
  },
];

/** A second secret on accounts that otherwise open with one text message. */
export const addPin: CatalogFix = {
  id: 'pin',
  label: 'Turn on two-step verification in {name}',
  minutes: 3,
  steps: ["Open the app's privacy or account settings.", 'Turn on two-step verification.', 'Choose a password or PIN you will remember. Domino never needs to know it.'],
  ops: [{ op: 'removePath', needs: ['sim'] }, { op: 'hold', slot: 'pin' }, { op: 'addPath', needs: ['sim', 'pin'] }],
};
