# Domino: working rules

Domino answers two questions about a person's **own** accounts: *Attack* ("if someone gets my SIM, phone or email, what else could they reach, in what order?") and *Lockout* ("if I lose my SIM or phone, what can I no longer get into?"). Then it proves the three most useful fixes by re-running the simulation. Audience: ordinary people, with extra support for India.

**Protect this moment:** sample data → "SIM stolen" → 9 of 15 fall in three waves → "Phone lost" → all 15 lock (Gmail codes are in Bitwarden, Bitwarden needs Gmail).

## How to work
- Decide and keep going. Ask only for missing logins or anything outside this project. `PLAN.md` holds the phases; tick a box only when its check passes; commit after each phase.
- Report honestly. Never weaken a test, change expected numbers, or hardcode a result.
- One public repo and one Vercel project are approved. Never touch any other repo or project.

## Never break
1. Never ask for, store, show or log a password, PIN, OTP, backup code, card number or Aadhaar number.
2. No backend, analytics or third-party requests. Zero network requests once the import worker is ready.
3. Own accounts only. No checking whether an email or number has an account; no looking people up.
4. Describe risk; never teach the attack.
5. Say "could", not "will". Never call anyone "safe". No overall score; show counts ("9 of 15 accounts").
6. Never invent how a real service works. Catalog entries need an official help URL.

## Engine (`src/engine`, pure TypeScript, no React or browser APIs)
- Node kinds `thing | known | stored | account`; a path is an AND list of `needs`; any path is enough (OR); certainty `sure | maybe`.
- `closure` grows a set in waves with a worklist. Attack counts sure + maybe. Lockout starts from held minus lost and counts only sure; accounts not reached are locked.
- Display waves contain accounts only, empty waves dropped; an account the attacker starts with isn't "fallen".
- Fixes: greedy top three by impact gain; reject any fix that creates a new lockout; ties by minutes, then id.
- `src/engine/fixtures/ananya.json` and `ananya.expected.json` are fixed. If numbers differ, the engine is wrong.

## Catalog (`src/catalog`)
- `verified` = the official page clearly describes the path; only these may be `sure`. `typical` = `maybe`, shown as "Usual setting. Please check yours".
- No blogs, no memory. Leave out what can't be supported and list it in `docs/CATALOG.md`.
- A stolen SIM alone must never appear to empty an Indian bank account.

## Data in
- CSV is parsed in a Web Worker that keeps only site + username. Never log a row. CSV text is untrusted: render as text only.
- Confirmed path → `sure`; unticked → removed; unconfirmed results are labelled.
- Map lives in `sessionStorage`. Saved copies are AES-GCM + PBKDF2-SHA-256 (≥600k). The fixes checklist has no usernames.

## UI
- Plain English for a 13-year-old: "ways in", "falls", "locked out". No jargon ("attack vector", "blast radius").
- Dark console look. Colour means state only: ember fallen, ice locked, mint improved. State also has shape + wave number. No green-on-black, padlocks, gradients, glass, fake terminals.
- Tokens are defined once in `src/styles/tokens.css`; components use CSS modules. Martian Mono for numbers, Instrument Sans for the rest.
- Ring diagram positions never move. One big animation (~450 ms a wave), everything else < 200 ms, respects reduced motion.
- 360 px works with no sideways scroll, 44 px targets; keyboard and screen reader complete; the list is the diagram's text version.

## Security and tests
- Strict CSP in `vercel.json`, also used by the preview server. Never add `unsafe-inline`. First-screen JS < 200 KB gzipped.
- `npm run check` runs everything: typecheck, lint, Vitest, build, size, Playwright on three engines, axe.
