# Whitebox lookup with codegraph

Shared by `api-test-from-ticket` and `e2e-evidence-playwright`. Read it when a ticket,
PRD or Postman collection is not enough to write or check a case.

Source: `knowledge-bank/cita-ct-source/<repo>/`. Each repo has its own `.codegraph/` index.

## Step 1. Align the platform first

Pick the platform before opening any repo. Do not search all repos.

| Signal in the ticket | Platform |
| --- | --- |
| Summary tag `[CITA]`, Xray path `API/Cita/...` or `WEB/Cita/...`, host `cita.api...` or `order...src.id` | **CITA** |
| Summary tag `[Control Tower]`, `[CT]`, `[Principal]`, `[MITA]`, Xray path with Control Tower | **Control Tower** |
| Both appear (for example a CITA screen driven by a Control Tower config) | Start with the platform of the **endpoint or screen under test**. Open the other platform only for the one fact the ticket needs (for example a master config value) |
| None of the above | Ask the owner once. Do not guess |

Then pick the layer from the case type: API case → API repo, WEB (E2E) case → if the test's
Labels say `automated`, `ayo-regression-new` first (see `e2e-evidence-playwright`), else the
front-end repo, then the API it calls.

## Step 2. Repo map

Assumed from folder names, READMEs and the `context-*` skills. Confirm with the owner and
fix this table when it is wrong.

| Platform | Layer | Repo | Stack |
| --- | --- | --- | --- |
| CITA | API | `ayo-cita-backend` | Node.js |
| CITA | WEB | `ayo-cita` | React + Vite |
| CITA | Transactions (shared service, confirm) | `ayo-trans-service` | PHP / Laravel |
| Control Tower | API | `ayo-control-tower-go` | Go (Fiber, GORM): EXIM, MITA inbound whitelist, duplicate phone, users |
| Control Tower | API | `ayo-control-tower-exim` | Go, Docker compose, swagger |
| Control Tower | WEB | `ayo-principal-react` | React + Vite |
| Control Tower | WEB (older) | `ayo-principal` | Angular 6 |
| CITA + Control Tower | WEB automation (reference) | `ayo-regression-new` | Playwright BDD: `tests/features` (tag `@CDE-<n>` = Xray key), `step_definitions`, `src/page_objects`, `test_data/elements.ts` |
| (none yet) | | `ayo-trans-service-v2` | Empty checkout |

## Step 3. Look up with codegraph
**Check for the database first.** `<repo>/.codegraph/codegraph.db` must exist. If it does,
use CodeGraph (MCP tools when loaded, CLI otherwise) and do not read whole files or grep the
repo: this saves tokens and keeps answers tied to the real code. If it is missing or
`codegraph status` shows 0 files, say so, tell the owner to run `setup/setup-codegraph.sh`,
and use a targeted `grep` in that repo only. Whatever the source, answer only from what it
returned. Unknown means `TBD`, never a guess.


Run from the repo folder. Check the index first.

```bash
cd ~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base/knowledge-bank/cita-ct-source/<repo>
codegraph status                  # files and nodes; 0 files means nothing to search
codegraph sync                    # only if the owner pulled new code
codegraph query "<endpoint or screen name>"        # find files and symbols
codegraph explore <keywords>      # symbols, source and call paths in one shot
codegraph node <symbol>           # one symbol's source plus callers and callees
codegraph callers <symbol>        # who calls it
codegraph impact <symbol>         # what a change would touch
codegraph context "<task>"        # context bundle for the whole task
```

If the codegraph MCP is configured, use its tools (`codegraph_explore`, `codegraph_node`)
instead. They return the same output.

Fallback when an index is empty or stale: search with `grep` in that repo only.

**Path to follow**
- API case: route → controller → validation → query or service → table. Also the
  repo's `swagger/` or `postman_collection.json` when present.
- WEB case: route or page component → element ids, `aria-*`, labels, texts → the API
  call it makes → then the API repo for that endpoint.

## Step 4. What to take from the code

| Need | Take |
| --- | --- |
| API case | Exact method and path, parameter names, validation rules and messages, which branch returns 400, 401 or 404, auth middleware, tables, cache |
| WEB case | Page route, element ids and `aria-*` for the Then check, visible texts (id-ID), which API the action calls, which config drives an option |

## Rules

- Read-only. Never edit, build, run or install anything in `cita-ct-source`.
- Never open or quote secrets (`.env*`, tokens, keys, credential config).
- Keep the ticket's scope. Code that shows more behavior does not add cases.
- Code and ticket disagree: keep the ticket, list the gap as an open question for Dev or PO.
- Whitebox facts are not evidence. Evidence comes only from real runs (API response or
  page screenshot). If the run differs from the code, trust the run and report the gap.
- Say in the hand-over which facts came from the code, with repo and file path, so the
  owner can check them. Do not put code citations in the test case Description.
- Keep it small: query one endpoint or screen, read only what it touches.
