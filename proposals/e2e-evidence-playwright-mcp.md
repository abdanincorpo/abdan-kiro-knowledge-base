# Proposal: `e2e-evidence-playwright` skill

Status: APPROVED 16 Dec 2026 and saved as
`skills/e2e-evidence-playwright/SKILL.md`, and `starter/e2e-evidence/` gets `lib.js` and
`.env.example`. Proven on CDE-23355 in Test Execution CDE-101826 (run 6124979), 16 Dec 2026.

Not the same as `web-automation-from-ticket` (which writes Playwright-BDD code in
`cita-automation`). This skill **executes** an existing WEB test case once and produces
Xray evidence. No test project, no feature files.
> "we will make it simple, i just need the evidence not the script, i want token efficiency"

## Trigger
"Run the E2E for CDE-xxxxx in CDE-<TE>", "execute these WEB test cases and attach the
evidence", "E2E testing with Playwright MCP".

## Inputs (ask once if missing)
| Input | Example |
| --- | --- |
| Test key(s) | `CDE-23355` |
| Test Execution | `CDE-101826` |
| Site | `https://order.dev.src.id` |
| Login | phone `+62100010002`, OTP from `https://users.api.dev.src.id/otp/+62100010002` |
| Environment label | `DEV` |

## Procedure (one pass per test, repeatable)
1. **Read the case** (one call): Xray `GET /rest/raven/1.0/api/test?keys=<KEY>` through
   `xray_publish.py`'s auth gives the Cucumber `definition`; `jira_get_issue` gives the
   description (kept for the append). Get the run id from the Test Execution
   (`customfield_16027`: `testKey`, `testRunId`).
2. **Drive the browser.**
   - **Playwright MCP first.** Tools: `browser_navigate`, `browser_snapshot`, `browser_type`,
     `browser_click`, `browser_wait_for`, `browser_take_screenshot`. Use the snapshot refs, not
     guessed selectors.
   - The Playwright MCP only loads if it is in the top-level `mcpServers` of
     `~/.kiro/settings/mcp.json`. Under `powers` it is not available to the agent. If the
     tools do not load, say so in one line and use the fallback without asking again.
   - **Fallback:** `starter/e2e-evidence/lib.js` (`playwright-core` + Microsoft Edge,
     `loggedIn()` and `openRateableOrder()`), plus a 20-line script for the case steps.
     Do not grow it into a framework.
3. **Steps per Gherkin line.** Do the Given and When actions, then check every Then on the
   page itself (DOM state, `aria-*`, `checked`), not only in the picture. Mobile viewport
   412x915, locale id-ID.
4. **Screenshot** the state that proves the Then lines: `evidence/<KEY>-<ENV>.png`. Open it
   (read_file) and check it shows the asserted state.
5. **On any problem, show it at once.** Screenshot the failing step, show it with
   `create_artifact`, name the step, the expected and the actual value, and ask how to
   proceed (for example: change config, update the case, record as EXECUTING).
   > "Where is the evidence!!!!! pls attach the screenshot too if u get a problem"
6. **Publish** (same rules as `api-test-from-ticket/evidence.md`):
   - attach the PNG to the test and **append** the `|DEV|` table to its description (read,
     concat, write, verify; never replace the owner's text);
   - `xray_publish.py --exec <TE> --manifest evidence/e2e-manifest.json --map
     evidence/e2e-map.csv --no-reports` for the run evidence and status (PASS from the
     checks; anything else only with the owner's `--status`).
   - A re-run gets a new file name (`<KEY>-<ENV>-PASS.png`) so Jira does not show an older
     image with the same name.
7. **Report** in one table: test, run id, verdict, run status, run evidence, description.

## CITA web knowledge (order.dev.src.id)
| Need | How |
| --- | --- |
| Login | `/login`, `#field_phone` = number without +62, `#loginButton`, button "SMS ke", 6 OTP boxes, OTP = plain text from the OTP endpoint. A trusted device skips the OTP and lands on `/`: handle both |
| Session | Do not inject `access_token` or reuse `storageState`; part of the session is in sessionStorage. Log in through the UI each run |
| Order History | Home, "Riwayat Pesanan" (button), "Tambahkan Lagi" loads more orders |
| Rateable order | Status Selesai with a "Nilai" button |
| Rating form | Stars `#npsFirstStar`..`#npsFifthStar` (`#npsThirdStar` = 3), state `#starContainer[aria-valuetext="3 out of 5 stars"]`, options in `#experienceContainer` with a checked `input` |
| Options per star | Come from the rating template in CITA Master Config (Control Tower). A missing option is a config gap, not a UI bug: report it |
| Selector reference | `~/Documents/b2b-cita-qa/cita-automation` (`tests/test_data/elements.ts`, `src/page_objects/*.page.ts`): read only, never run |

## Rules
- Do not submit or change data (Selesai, Kirim, checkout) unless the case is about that.
  Check that no rating POST was sent when the case only selects.
- Token and OTP stay in `<ticket>/e2e/.env` (chmod 600, git-ignored). Never print them.
- The owner runs nothing here; the agent runs the case only when asked in that message.
- Keep token use low: no bundle dumps, no full-page text dumps, one snapshot per screen.

## Files to create on approval
| Path | Content |
| --- | --- |
| `skills/e2e-evidence-playwright/SKILL.md` | This procedure, CITA knowledge and rules |
| `starter/e2e-evidence/lib.js` | Copy of `CDE-83167/e2e/lib.js` (login + rateable order) |
| `starter/e2e-evidence/.env.example` | `BASE_URL`, `PHONE`, `OTP_URL` names only |
| `skills/api-test-from-ticket/evidence.md` | Replace its E2E section with a link to the new skill |
| `main.md` skills table | One row for the new skill |

## Open points for you
1. Move the Playwright MCP entry to the top-level `mcpServers` so step 2 uses the MCP? I can
   make that edit (with a backup) when you say so.
2. Skill name OK (`e2e-evidence-playwright`)?
