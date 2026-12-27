# Abdan Kiro Knowledge Base

Extra context for Kiro on QA work: my skills, concrete examples and starter projects.
Use it together with Kiro global skills and MCP tools. When my files and a global skill
disagree, my files win.

Location: `~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base`

## Layout

| Folder | What it holds | When to open it |
| --- | --- | --- |
| `skills/` | My skills, one folder per skill with a `SKILL.md` | Before starting a task, to find the rules that apply |
| `knowledge-bank/` | Concrete examples: test case template and generated test cases | When writing output, to match a real example |
| `starter/` | Projects to clone for a new ticket (`api-testing-bruno`, `e2e-evidence`, `db-evidence-api`, `penetration-testing`) | When a task needs a test script or project. `db-evidence-api` is the only way to check the DB: read-only FastAPI, never a direct query |
| `workflow/` | Step-by-step workflows (`api-testing-workflow/WORKFLOW.md`, `e2e-testing-workflow/WORKFLOW.md`) | When a task matches a workflow, follow it phase by phase |
| `role/` | Role definitions (`qa-engineer.md`) | At the start of a task, to set the role |
| `hooks/` | Hook proposals and hook files | Only when asked to create or change hooks |
| `kg/` | Knowledge graph (empty for now) | Not used yet |

## Skills

| Skill | Use it for |
| --- | --- |
| `skills/qa-design-pattern` | Writing, reviewing or editing test cases in `template.csv` format |
| `skills/api-test-from-ticket` | API: ticket to test cases, Bruno collection, then evidence to Jira/Xray (`evidence.md`, `tools/render_evidence.py`, `tools/xray_publish.py`) |
| `skills/e2e-evidence-playwright` | E2E (WEB): run the Xray WEB tests of a Test Execution in a visible Edge window (`playwright-cli`), check the DB through `db-evidence-api`, build one evidence image per test, write the review report, publish after my review. Workflow: `workflow/e2e-testing-workflow` |
| `skills/testing-guideline` | Confluence testing guidelines: page tree, folder-style sections, building a page from sources (Xray, UAT, pentest, CodeGraph), TBD tracking, safe publishing. Use with the global `qa-feature-testing-guideline` skill |
| `skills/playwright-cli` | Browser automation with `playwright-cli` (token-efficient alternative to the Playwright MCP). Source: microsoft/playwright-cli, installed with `playwright-cli install --skills --global` |
| `skills/bruno-field-resolution` | Bruno scripts that read a flag or field from a response by an env-configured path (`x` or `data.x`) |
| `skills/unit-testing` | Unit tests with Jest, Vitest or pytest: test doubles, AAA, coverage thresholds and CI gate, snapshots, fake timers, mutation testing (`references/patterns.md` has the code) |
| `skills/guideline` (`karpathy-guidelines`) | Writing, reviewing or refactoring code |
| `skills/explainable-ai` | Empty for now |

## How to work

**At the start of a task**
1. Read this file.
2. Find the skills in `skills/` that match the task and read their `SKILL.md`.
3. Look in `knowledge-bank/` for a concrete example of the expected output.
4. If the task needs a project, start from `starter/`. Do not build one from scratch.

**During the task**
- Stay in this knowledge base for rules and examples. Recheck `skills/` when the task
  changes (for example from test cases to the script).
- If no skill or example fits, say so and use Kiro global skills or MCP tools.

## Source code as context

When a task needs the source code as context or knowledge base (an endpoint, a screen, a
validation, a config), follow this order. It keeps token use low and stops guessing.

1. **Align the platform first** (CITA or Control Tower) and pick the repo in
   `knowledge-bank/cita-ct-source/`. Repo map: `skills/api-test-from-ticket/whitebox-codegraph.md`.
2. **Check for a codegraph database** in that repo: `<repo>/.codegraph/codegraph.db` exists
   (or `codegraph status` shows files above 0).
3. **Database exists: use CodeGraph, not file reads.** Prefer the CodeGraph MCP tools
   (`codegraph_explore`, `codegraph_node`, ...). If they are not loaded in the session, use the
   same queries through the CLI from the repo folder (`codegraph query`, `explore`, `node`,
   `callers`, `impact`). Do not read whole files or grep the repo while the index answers.
4. **No database, or it is empty:** say so in one line. Fall back to targeted `grep` in that
   repo only, and tell the owner to run `setup/setup-codegraph.sh`.
5. **Answer only from what CodeGraph or the file returned.** If it shows nothing, write
   `TBD: <what is missing>` or ask. Do not fill the gap from memory or from similar code.
6. Say which facts came from the code (repo and file path). Code is context. Evidence still
   comes only from real runs.

## Ground rules

- Take scope from the ticket only. The PRD is background.
- In test cases, the Description never repeats the Cucumber Scenario and never cites the
  PRD. See `skills/qa-design-pattern` section 8.
- I run the tests. Do not call the API or retrieve tokens unless I ask.
- Never query a database directly. DB checks go through `starter/db-evidence-api`, and its
  JSON response is the evidence. Credentials stay in its `.env` only.
- E2E runs: execute every case first, write the review report, publish only after my review.
  Show me the browser (headed). Before changing account data, tell me what changes and
  whether it can be reverted.
- Write a markdown file for my review before creating hooks or new skills.
- Keep summaries short but complete.
