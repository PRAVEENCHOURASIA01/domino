# Learn this project

This page is for the owner of the project. The aim is that you can explain every part of Domino without help. Read it with the code open.

Start with the story, because interviews start there:

> "Domino models your accounts as a graph. It grows a set of what an attacker can reach, wave by wave. The same algorithm, started from what you hold minus what you lost, tells you what you'd be locked out of. Then it tests every possible fix by running the simulation again, and rejects any that would lock you out."

## The ideas

### 1. Graphs

A graph is a set of things (**nodes**) and the links between them (**edges**). Here a node is anything a person can have: a SIM, a password, an account.

The types are in [`src/engine/types.ts`](../src/engine/types.ts): `GraphNode`, `Path`, `Graph`.

### 2. AND and OR paths

In a normal graph, one edge is enough to move on. Here it isn't. "Password **and** SIM" needs both. So a node has several **paths**; inside a path everything is needed (AND), and any one path will do (OR).

See `Path.needs` in [`types.ts`](../src/engine/types.ts), and the four Gmail paths in [`ananya.json`](../src/engine/fixtures/ananya.json).

### 3. Breadth-first waves

Breadth-first search explores a graph level by level: first everything one step away, then two steps, and so on. Domino does the same, and calls each level a **wave**.

See `closure` in [`src/engine/closure.ts`](../src/engine/closure.ts). `frontier` is the last wave. Each path has a counter in `unmet`. When a new node arrives, we subtract 1 from every path that needs it. At 0, that path is open.

This is close to Kahn's algorithm for topological sorting, which also counts down unmet needs. It is also how forward chaining works in logic programming (Horn clauses).

### 4. Fixed points

If you keep applying a rule until nothing changes, you have reached a **fixed point**. `closure` stops when a round adds nothing. Two facts make this safe:

- The set only grows, and there are finitely many nodes, so it must stop.
- Adding more to the start can never give a smaller result. This is called being **monotone**.

Both are checked with random graphs in [`engine.property.test.ts`](../tests/unit/engine.property.test.ts).

### 5. Cycles

Gmail's codes are in Bitwarden, and Bitwarden needs Gmail. That is a cycle. Growing from what you hold handles it for free: neither is ever added, so both are locked. To *explain* it, `shortestLoop` in [`explain.ts`](../src/engine/explain.ts) runs a breadth-first search that ends when it gets back to where it began.

### 6. Greedy choice

A greedy algorithm takes the best option now and doesn't look ahead. `chooseFixes` in [`fixes.ts`](../src/engine/fixes.ts) takes the best fix, applies it, recalculates and repeats. It is fast and easy to explain, but it isn't guaranteed to find the best set of three.

### 7. Web Workers

JavaScript on a page runs on one thread. A Web Worker is a second thread with its own memory. It can only talk to the page by sending messages.

Domino uses one for two reasons: a big file doesn't freeze the page, and passwords stay in the worker's memory. The page only ever receives site and username. See [`worker.ts`](../src/import/worker.ts), [`parseExport`](../src/import/parse.ts) and [`client.ts`](../src/import/client.ts).

`CsvReader` in [`csv.ts`](../src/import/csv.ts) is a **state machine**: it reads one character at a time and remembers whether it is inside quotes.

### 8. Content Security Policy

A CSP is a header that tells the browser what a page may do. Domino's says `default-src 'none'`, then allows only its own scripts, styles, fonts and worker. `connect-src 'none'` blocks `fetch` and similar calls. So even a bug in Domino's code couldn't send your data out that way.

It is in [`vercel.json`](../vercel.json). The local preview reads the same file (`vercelHeaders` in [`vite.config.ts`](../vite.config.ts)), so the tests run under the real rules.

### 9. PBKDF2 and AES-GCM

These protect a saved copy. See `sealMap` and `openMap` in [`src/state/crypto.ts`](../src/state/crypto.ts).

- **PBKDF2** turns a passphrase into a key. It repeats a hash 600,000 times, so guessing passphrases is slow. A random **salt** makes the same passphrase give a different key each time, so nobody can prepare a table of keys in advance.
- **AES-GCM** encrypts, and also adds a **tag** that proves the file wasn't changed. A wrong passphrase gives a wrong tag, which is how Domino can say "that passphrase doesn't open this file". It needs a fresh random **IV** every time. Using the same key and IV twice would break it.

### 10. Property-based testing

A normal test checks one example. A property test states a rule ("the fast and simple versions always agree") and a library invents many inputs to try to break it. If it finds one, it shrinks it to the smallest failing case. See [`engine.property.test.ts`](../tests/unit/engine.property.test.ts).

## 15 likely interview questions

1. **What does Domino do?** It shows which of your accounts could fall if someone gets your SIM, phone or email, what you'd lose if those went missing, and which three fixes help most.

2. **Why not plain BFS or Dijkstra?** In those, one edge is enough to reach a node. Here a path can need several things at once, so I count unmet needs per path.

3. **What's the running time of `closure`?** Linear in nodes, paths and needs, because each need is counted down at most once. Sorting each wave adds a small log factor.

4. **How do you handle cycles?** I don't need a special case. The set grows from what you hold, so two accounts that only recover each other are never added.

5. **Why does attack count "maybe" but lockout doesn't?** Both assume the worse outcome. A door that might open is a risk against a thief, and can't be relied on by you.

6. **How do you know the fast version is right?** A simple version in the tests rescans everything. 1,000 random graphs, with cycles, must give the same waves in both. There is also an exact, separately checked example.

7. **How do you choose the fixes?** Each one is applied to a copy of the graph and everything is simulated again. The best is kept, then I repeat. Fixes that would cause a new lockout are rejected.

8. **Is that the best possible set of three?** Not always. It's greedy. Trying all sets of three costs about n³/6 simulations. I chose speed and steps that are easy to explain, and the docs say so.

9. **How can users trust you with a password file?** They don't have to. The CSP blocks outgoing requests, the worker drops the passwords row by row, a test plants a marker in the private columns and looks for it everywhere, and the app works with Wi-Fi off.

10. **What can the CSP not stop?** Browser extensions and malware on the device. Also, links that the person clicks still work. The app says the first part openly.

11. **Why a Web Worker?** The page stays smooth, and secrets stay in separate memory. Only site and username cross over.

12. **Why does the app load the worker before it's needed?** If it loaded on click, that would be a network request at exactly the moment someone opens a password file. Loading it early keeps the promise of no requests after loading.

13. **What happens with a wrong passphrase?** AES-GCM's tag check fails and `decrypt` throws. I show a clear message. I can't tell a wrong passphrase from a damaged file, because the tag fails for both.

14. **How do you avoid wrong claims about real services?** Each catalog entry has an official link and a date. Only paths I could read on that page can be `sure`, and a test enforces it. The rest say "Usual setting. Please check yours".

15. **What would you improve next?** Scenarios with two losses at once, a "synced authenticator" option, and more services. I'd also like to compare greedy with the true best three on small maps.

## 5 small changes to make by hand

Do these yourself, without help. Run `npm test` after each one.

1. **Add a service.** Pick one you use, read its official help page, add it to [`global.ts`](../src/catalog/global.ts) and run `npm run docs:catalog`. Watch which catalog test fails if you leave out the source.
2. **Add a scenario.** Add "Debit card lost" to `scenariosFor` in [`scenarios.ts`](../src/model/scenarios.ts) for people who have a card on their map. Work out by hand what it should show, then check.
3. **Break the algorithm on purpose.** In `closure`, change `unmet[index] === 0` to `<= 1`. Which tests fail, and why? Put it back.
4. **Write a property test.** Rule: removing a path never makes more accounts fall in an attack. Add it next to the others.
5. **Change the wave speed.** Make a wave last 600 ms. You need `WAVE_MS` in [`hooks.ts`](../src/ui/hooks.ts) and `--step` in [`tokens.css`](../src/styles/tokens.css). Explain why both exist.
