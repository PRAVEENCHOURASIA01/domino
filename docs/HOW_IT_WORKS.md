# How it works

## The model

Domino keeps a small graph of **things a person can have**.

- A **node** is one of them: a `thing` (SIM, phone, card), a `known` secret (a password you remember), a `stored` secret (a password in a manager, printed codes) or an `account`.
- A node has zero or more **paths**. A path is a list of `needs`, and all of them are required. Any one path is enough.
- A path is `sure` or `maybe`. `maybe` means the service might allow it, but doesn't promise to.

For example, Gmail in the sample data has four paths:

```
password AND SIM            sure
backup codes AND password   sure
SIM AND old Yahoo           maybe
unlocked phone              sure
```

So it is a graph with AND inside a path and OR between paths. Domino never stores a secret. A node only says that one exists.

## One algorithm, two questions

`closure(start, graph, mode)` in [`src/engine/closure.ts`](../src/engine/closure.ts) grows a set. It starts with some nodes. In each round it adds every node that has at least one path whose needs are all in the set. A round is a **wave**. It stops when a round adds nothing.

| | Starts with | Paths used | Result |
|---|---|---|---|
| **Attack** | what the attacker has | `sure` and `maybe` | accounts that were added could fall |
| **Lockout** | everything held, minus what was lost | `sure` only | accounts that were **not** added are locked |

### Why the two modes treat "maybe" differently

Both assume the worse outcome. If a service *might* let a stranger in, an attack should count it. If it *might* let you back in, you shouldn't rely on it.

### Running time

Each path keeps a count of needs that are still unmet, and each node keeps a list of the paths waiting for it. When a node joins the set, only those paths are touched. Every need is counted down at most once, so the work is proportional to nodes + paths + needs, plus sorting each wave so results are always in the same order.

The simple version looks at every path again in every round, which can take (rounds × all paths). It lives only in [the tests](../tests/unit/engine.property.test.ts), where random graphs check that the two always agree.

### Why circular recovery works

Suppose A can only be recovered through B, and B only through A. The set grows from what you hold, and neither is ever added, because each waits for the other. So both show as locked, which is right. There is no special case for loops. Searching backwards from an account would have needed one.

This is exactly what happens in the sample. With the phone gone, Gmail needs its backup codes, the codes are inside Bitwarden, and Bitwarden needs Gmail.

## Explaining a result

- **Fallen accounts**: for each one, `reason` picks the path that worked, always by the same rules: a `sure` path first, then the shortest. `chain` follows those reasons back to the start ([`explain.ts`](../src/engine/explain.ts)).
- **Locked accounts**: `explainLock` lists what each path is missing and finds the shortest loop, using a breadth-first search over "is waiting for".
- **The order of a lockout**: the algorithm gives a set of locked accounts, not an order. `lockWaves` ([`lockwaves.ts`](../src/engine/lockwaves.ts)) adds one for telling the story: an account shuts once every path to it needs something already gone, and when only loops are left, the innermost loops shut together. This never changes which accounts are locked, and a test checks that.
- **The least someone would need**: `smallestDoors` ([`doors.ts`](../src/engine/doors.ts)) tries every set of 1, 2 and then 3 starting items and skips any set that contains a smaller answer. It first walks backwards from the account so that only relevant items are tried.

## Choosing fixes

A fix is a small change to the graph: remove a path, add one, replace them all, or hold a copy on paper.

- **Impact** is the total importance of every fallen account over all attack scenarios, plus every locked account over all lockout scenarios.
- **Gain** is the impact before a fix minus the impact after it, measured on a changed copy.

`chooseFixes` ([`fixes.ts`](../src/engine/fixes.ts)) then repeats three times:

1. Throw out any fix that would lock an account that isn't locked now, in any lockout scenario or with nothing lost.
2. Take the fix with the highest gain. Ties go to fewer minutes, then to the id.
3. Apply it, and work everything out again.

Rejected fixes are kept and shown, because "remove the phone number from your old email" sounds sensible until you see that it locks you out.

### This isn't guaranteed to be the best three

Picking the best single fix each time is a **greedy** method. Two fixes can be worth little alone and a lot together, and greedy choice can miss that. Trying every set of three would find the true best, but takes roughly n³/6 full simulations. Greedy is quick, and each step is easy to explain and to check, which matters more here.

For a person's own map, candidate fixes come from the service catalog, and only the first 80, by account importance, are tried.

## From a file to a map

1. A Web Worker reads the CSV row by row, keeps the site and username, and drops the rest ([`parse.ts`](../src/import/parse.ts)).
2. Sites are matched to the [catalog](CATALOG.md) by domain, using the public suffix list.
3. The person says which numbers, email accounts and authenticator they use, then corrects the usual settings for their 12 most important accounts.
4. `buildMap` ([`build.ts`](../src/model/build.ts)) turns this into the graph. Ticked paths become `sure`, unticked ones are removed, and unanswered accounts keep the catalog's settings and are marked "Not confirmed".

Each imported password becomes a `stored` node that is reached through the place the file came from. That is how Domino knows what falls if the password manager falls.

## Limits

- Results are only as good as the settings. Services make extra checks (device, location, waiting periods) that Domino can't see.
- "Phone lost" assumes the SIMs and the authenticator are on that phone, and that the authenticator isn't backed up elsewhere.
- Every scenario starts from one loss. Two unrelated losses at once aren't simulated.
