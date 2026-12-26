# 這次一起 (this-time)

A LINE app for groups that do things together: open an event, sign up, wait in line, mark who paid. All text a person reads is Traditional Chinese. This repo is public: no names, ids, addresses of servers or secrets of anybody in it.

| Folder | What |
|---|---|
| `src` | the pages: React 19, HeroUI v3, TanStack DB |
| `worker` | the Cloudflare Worker that serves them, and signs people in with LINE |
| `server` | the database: Trailbase, its tables (`migrations`) and every rule that must hold (`src`) |
| `rules.ts` `days.ts` | rules both sides use |
| `config.ts` `site.ts` | what a copy of this project changes |
| `dev` | the whole thing on one computer, with a pretend LINE |
| `docs` | [DEPLOY](docs/DEPLOY.md), [RUNBOOK](docs/RUNBOOK.md) |

```bash
bun install
bun dev            # http://localhost:5173, needs Docker and Node 24
bun run typecheck
bun test           # one database, about a minute
bun run build
bun run push       # the database image, to the registry in .env.image
bun run deploy     # the Worker
```

`bun`, never npm or pnpm. Vite runs in Node (`node dev/start.ts`): Cloudflare's plugin refuses Bun.

## How it is built

- Pages only read tables (`/api/records/v1/…`). Every change is one endpoint under `/app/…` that checks and writes inside `inOne`, one transaction that holds the lock. A rule in the page is a courtesy, the one on the server counts.
- A migration that ran online is never edited. Add a new one.
- `site.ts` is apart from `config.ts` because Cloudflare's plugin locks every file that `cloudflare.config.ts` imports.
- Styles: HeroUI's documented parts, the theme in `src/theme.css`, Tailwind v4. Never build a class name from pieces.
- One wheel for the whole site, in `index.html`. Whatever waits draws `<Loading />`, which only asks for it, so it keeps turning over several waits. A second wheel would flash.
- Design: 320 px wide must work, nobody's name is cut, what loses something asks once more, the button that does it stands on the left, an error is said where the person looks.

## React and the React Compiler

React 19 does not turn the compiler on by itself. `vite.config.ts` does, with Babel 7: with Babel 8 it silently skips functions. `test/compiler.test.ts` fails when it skips any component or hook, `test/build.test.ts` when a build comes out without it.

The compiler is no licence to stop thinking about objects. What it does not do, all found by measuring here:

- **It cannot keep an object that is made new from new data.** `rows.map((e) => ({...e, party}))` after every load is a new object for each row, and every card draws again. Use `useKept`.
- **It does not remember single rows of a `.map()`.** A row of a long list is a `memo()` component, and gets no function made for that row.
- **What is passed to a plain function during drawing counts as changed by it.** `same(s, saved)` tied `saved` to every letter typed, so every callback was new too. Compare inside a handler, or not at all.
- **Things written inside one branch of the JSX share one memory.** Give functions and results a name above the `return`.
- **`work.run()` depends on all of `work`.** Take it apart first: `const {run, isBusy} = useWork()`.
- **No `Date.now()` while drawing**: it would stay at the first answer. `useNow()`, or `useAt(look)` to draw only when the result changes.
- **It gives up on a whole component** for `try`/`finally`, and for a few long `&&`/`||` chains.
- Pass a part the fields it shows, not the object that holds all of them.

TanStack DB keeps a row the same object when a load brings nothing new: ten requests, nothing drawn. Lists load again when a page shows them, so nothing needs a copy in `useState`.

Derive, do not copy into state. Effects are for things outside React.

## Self-review

Before each push that changes what the app does. Over the changed files and what they touch, one or two steps away, not the whole repo.

Go through it axis by axis and answer in a table, one row for each query, endpoint, table or state. Check a finding before believing it: an index with `EXPLAIN QUERY PLAN`, a double read by counting, a wrong state with a test that fails. Then one list, fixed or declined with a reason. Only the owner declines.

| # | Axis | Look for |
|---|---|---|
| 1 | Hooks | two that should be one |
| 2 | Fresh data | a list that a change touches and nobody loads again · one that loads while nobody sees it · one whose failure nobody is told |
| 3 | Reads in a loop | one read for the whole set |
| 4 | Indexes and limits | each `WHERE` + `ORDER BY` has its index · long lists come in parts · what is public has a limit |
| 5 | Read twice | the same row twice in one request |
| 6 | React | the section above · a save that leaves the page keeps its button busy |
| 7 | HeroUI and Tailwind | the documented parts · labels, hints and errors wired for a screen reader |
| 8 | Correct | **every act × every state**: before, near and after the start, full, waiting, no host, canceled, declined, stopped · the settings change between two acts · the same end reached by hand and by itself |

These come back again and again. When one turns up, look for its shape everywhere, not only on that line:

| Mistake | Rule |
|---|---|
| Checked first, written later | both inside one `inOne` |
| An old page saves over something newer | it sends what it had (`was`, `from`, `waits`), the server refuses with `changed`, and the page keeps what was typed |
| An id on an old page | ids are never used again: `AUTOINCREMENT` |
| The answer got lost, the person presses again | what makes something new carries a `key` |
| A sheet about a row | keep its id and look the row up while drawing |
| A late answer closes or leaves something | it closes only its own sheet (`after`), and leaves only the page it began on (`staying`) |
| Something typed is gone | closing by accident or the way back on the phone loses nothing |
| Two answers under way | only the last one asked may speak |
| A test nobody saw fail | break the fix once, watch the test turn red, put it back |

## Git

Conventional commits. Never push tags. Push only when asked.
