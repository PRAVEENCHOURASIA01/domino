# Domino

See which of your own accounts could fall together, which ones you could lose for good, and the three fixes that help most.

**Live site: [domino-six-phi.vercel.app](https://domino-six-phi.vercel.app)**

![Domino showing that a stolen SIM could take 9 of 15 sample accounts in three waves](docs/sim-stolen.png)

## The two questions it answers

1. **Attack:** if someone gets my SIM, phone or email, what else could they reach, and in what order?
2. **Lockout:** if I lose my SIM or phone, what can I no longer get back into?

Then it suggests three fixes and proves each one by running the simulation again. It also shows the sensible-sounding fixes it **rejected**, because they could lock you out.

Click **Try with sample data** and pick "SIM stolen". Ananya is invented, but her problem is a common kind: 9 of her 15 accounts could fall in three waves. Five open with the SIM alone, including a forgotten Yahoo address. That address resets Spotify and is still Gmail's recovery email, and Gmail leads to LinkedIn and her domain registrar. Then pick "Phone lost". All 15 lock, because her Gmail backup codes are saved in Bitwarden, and Bitwarden needs Gmail.

It works for anyone, with extra support for India: SIM-linked logins, UPI, DigiLocker and net banking.

## Privacy, and how to check it

- There is no server, account, analytics or third-party request.
- If you import a password export, a Web Worker reads it on your device, keeps the site and username, and discards the rest.
- Your map lives in the tab and is gone when you close it. You can save an encrypted copy.

You don't have to trust that:

- **Look at the header.** `curl -I https://domino-six-phi.vercel.app` shows `connect-src 'none'`, which makes the browser block `fetch`, XHR, WebSocket and beacon requests from the page's code. It doesn't cover every way a page could send data, such as opening another address, so the code is there to read too.
- **Watch the Network tab.** After loading, it stays empty while you use the app.
- **Turn off Wi-Fi** once the page has loaded. Everything still works.
- **Read the test** that plants a marker in every private column and then looks for it in worker messages, the page, app state, storage, the console and downloads: [`tests/e2e/data.spec.ts`](tests/e2e/data.spec.ts).

The limit: browser extensions and harmful software on your device can still read what's on the page. And your export file still holds your passwords until you delete it.

## How it works

```
 what the attacker has ──┐
                         ├──▶  grow the set, wave by wave  ──▶  accounts reached = could fall
 what you hold − lost ───┘     (every need of a path = AND,     accounts not reached = locked out
                                any one path = OR)
                                          ▲
                                          └── try each fix on a copy and run it again
```

The engine is plain TypeScript with no dependencies, in [`src/engine`](src/engine). More in [How it works](docs/HOW_IT_WORKS.md).

## Run it

You need Node 22.12 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | engine, catalog, import, encryption and model tests |
| `npm run build && npm run preview` | the real build, with the real security headers |
| `npx playwright install` then `npm run e2e` | browser tests on Chromium, Firefox, WebKit and a phone size |
| `npm run check` | everything |

### Dependencies

Only three packages run in the browser, besides two bundled fonts (Instrument Sans and Martian Mono, through Fontsource).

| Package | Why |
|---|---|
| `react`, `react-dom` | the interface |
| `tldts` | the public suffix list, so `accounts.google.com` and `amazon.co.in` are both matched to the right site. Loaded only in the worker |

The CSV reader, ring layout and animation are written here. The rest is for development: Vite, TypeScript, Vitest, fast-check, Playwright, axe and ESLint.

## Honest limits

- Domino works from settings, not from your real accounts. Services make extra checks it can't see, so a real result could be better or worse.
- "Not reached" doesn't mean safe. It means not reached on this map.
- The catalog has 41 services. For any other site it uses common settings and asks you to check them.
- Some catalog entries are only "typical", because the official page couldn't be read or didn't say. [The catalog page](docs/CATALOG.md) lists every source.
- The three fixes are picked one at a time, which isn't guaranteed to be the best possible three.
- "Phone lost" assumes your SIM and authenticator app are on that phone.

## How it was built

Claude, an AI model, wrote the code, tests and docs in Claude Code, working from the author's written brief. The brief set the rules, the sample data and the exact results the engine had to match.

## Earlier research

Modelling accounts as a graph to find both security holes and lockout risks isn't a new idea. See [User Account Access Graphs](https://researchportal.hw.ac.uk/en/publications/user-account-access-graphs/) by Hammann, Radomirović, Sasse and Basin (ACM CCS 2019). Domino is a separate project and doesn't implement that paper's method.

## Add a service

1. Read the service's **official** help page about signing in and recovery.
2. Add an entry to [`src/catalog/global.ts`](src/catalog/global.ts) or [`india.ts`](src/catalog/india.ts). Use `sure(...)` only for what the page clearly says, and `maybe(...)` for the rest.
3. Add the page's address with `page(...)`, and today's date.
4. Run `npm test` and `npm run docs:catalog`.

The tests refuse an entry with no source, or one that claims more than its source supports.

## More

[How it works](docs/HOW_IT_WORKS.md) · [Service catalog](docs/CATALOG.md) · [Learn this project](docs/LEARN.md) · [Report a security problem](SECURITY.md) · [MIT license](LICENSE)
