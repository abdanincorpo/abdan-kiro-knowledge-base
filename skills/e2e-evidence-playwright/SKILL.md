---
name: e2e-evidence-playwright
description: Execute existing Xray WEB (E2E) test cases on the CITA web app with Playwright (visible playwright-cli Edge window first, Playwright MCP or local playwright-core as fallback), check every Then on the page and in the DB through the read-only db-evidence-api, build one evidence image per test, write a review report, and after the owner's review publish it to Jira/Xray (attach to the test, append the DEV table to its description, upload to the test run evidence, set the run status). Use for "run the E2E for CDE-xxxxx in <Test Execution>" or "execute these WEB test cases and attach the evidence".
---
# E2E evidence with Playwright

Executes one existing WEB test case and produces Xray evidence. No test project, no feature
files (automation code in `cita-automation` is the `web-automation-from-ticket` proposal).
Proven on CDE-23355 in CDE-101826 (run 6124979), 16 Dec 2026.
> "we will make it simple, i just need the evidence not the script, i want token efficiency"

Publishing reuses the API skill: `skills/api-test-from-ticket/evidence.md` (append-only
description rule, `xray_publish.py`, auth from the mcp-atlassian PAT).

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

## Automation check (first, per test)
Read the test's **Labels** (`jira_get_issue`, field `labels`, in the same call as the
description in step 1). Then decide where the steps come from:

| Label | Meaning | Reference to read first |
| --- | --- | --- |
| `automated` | A Playwright BDD scenario already exists | `knowledge-bank/cita-ct-source/ayo-regression-new` |
| `manual` or none | No automation | Front-end repo through codegraph (see Whitebox lookup) |

The label can be wrong or stale. For `automated`, find the scenario by its key tag (below).
If it is not there, say so in one line and treat the case as `manual`. For `manual`, a quick
`grep -rl "@<KEY>"` in `ayo-regression-new` is enough to catch an unlabeled scenario.
The label only picks the reference. The browser run and the evidence rules do not change.

## Order of work for a Test Execution (owner's rule)
1. **Execute every test first.** Do steps 1-5 below for each test, but do not publish.
2. **Write the review file** `<ticket>/e2e/execution-report-<TE>.md`: one row per test with the
   verdict (PASS / FAIL / BLOCKED / NOT RUN), the evidence image, the JSON files, and a short
   explanation of each Then line (what was checked, the value seen, and why it passes or
   fails). List open questions for Dev or PO at the end.
3. **Stop and wait for the owner's review.**
4. **Publish only after the owner approves**, with the statuses the owner confirms (step 6).
> "execute all tcs first then list it on markdown attach the evidence and explanation and i will review it then we publish while i'm done reviewing it"

## Procedure (one pass per test, repeatable)
1. **Read the case** (one call): Xray `GET /rest/raven/1.0/api/test?keys=<KEY>` through
   `xray_publish.py`'s auth gives the Cucumber `definition`; `jira_get_issue` gives the
   description (kept for the append) and the Labels (automation check above). Get the run id from the Test Execution
   (`customfield_16027`: `testKey`, `testRunId`).
2. **Drive the browser.**
   - **Visible browser (owner's default, proven on CDE-103562).** The owner watches the run, so
     use `playwright-cli` headed, not headless (skill `skills/playwright-cli`):
     ```bash
     export PATH=~/.nvm/versions/node/v20.20.2/bin:$PATH
     playwright-cli -s=live open https://order.dev.src.id/login --browser=msedge --headed
     playwright-cli -s=live resize 412 915
     r(){ playwright-cli -s=live snapshot 2>&1 | grep -E "$1" | grep -oE 'ref=[a-z0-9]+' | head -1 | cut -d= -f2; }
     playwright-cli -s=live click $(r 'button "Ubah Nomor HP"')    # refs change every snapshot
     playwright-cli -s=live requests | grep phone-update            # numbered network list
     playwright-cli -s=live response-body <n>                       # API response = evidence
     ```
     Keep one session (`-s=live`) for the whole Test Execution. A second account or device gets
     its own session (`-s=dev2`). Close extra sessions when done.
   - **API responses from the page** are evidence too: save `response-body <n>` to
     `evidence/<KEY>-<ENV>-api-<name>.json`. Never save request headers or `request-body` of
     calls that carry `device_signature`, tokens or OTP.
   - **Playwright MCP** (when its tools are loaded): `browser_navigate`, `browser_snapshot`,
     `browser_type`, `browser_click`, `browser_wait_for`, `browser_take_screenshot`. Use the
     snapshot refs, not guessed selectors.
   - The Playwright MCP is in the top-level `mcpServers` of `~/.kiro/settings/mcp.json`
     (added 16 Dec 2026, copy also kept under `powers`; backup `mcp.json.bak`). If its tools
     still do not load in a session, say so in one line and use the fallback without asking.
   - **Fallback:** `starter/e2e-evidence/lib.js` (copy to `<ticket>/e2e/`, `npm i playwright-core`, `cp .env.example .env && chmod 600 .env`) (`playwright-core` + Microsoft Edge,
     `loggedIn()` and `openRateableOrder()`), plus a 20-line script for the case steps.
     Do not grow it into a framework.
3. **Steps per Gherkin line.** Do the Given and When actions, then check every Then on the
   page itself (DOM state, `aria-*`, `checked`), not only in the picture. Mobile viewport
   412x915, locale id-ID.
4. **Screenshot and build the evidence image.** Take one screenshot per step
   (`evidence/<KEY>-<ENV>-1-before.png`, `-2-result.png`, `-3-after.png`). If a Then or
   Expected Result names a table, also follow "Database checks" below; the verdict needs both.
   Then build one image per test from a spec (`starter/e2e-evidence/tools/spec.example.json`):
   ```bash
   cp ~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base/starter/e2e-evidence/tools/* <ticket>/e2e/
   python3 build_evidence.py evidence/spec-<KEY>.json   # writes evidence/<KEY>-<ENV>.html
   ./render.sh <KEY>-<ENV>                              # local server + headless Edge -> .png
   ```
   The image holds the title, one line per Then (`true` PASS, `false` FAIL, `null` PENDING, with
   the value seen), the screenshots and the JSON panels. Open the PNG (read_file) and check it
   before it goes anywhere. No PIL on this Mac: render HTML, do not draw images in Python.
   `file://` URLs do not open in playwright-cli; `render.sh` serves the folder on 127.0.0.1.
5. **On any problem, show it at once.** Screenshot the failing step, show it with
   `create_artifact`, name the step, the expected and the actual value, and ask how to
   proceed (for example: change config, update the case, record as EXECUTING).
   > "Where is the evidence!!!!! pls attach the screenshot too if u get a problem"
6. **Publish** (same rules as `api-test-from-ticket/evidence.md`):
   - attach the PNG to the test and **append** the `|DEV|` table to its description (read,
     concat, write, verify; never replace the owner's text);
   - `python3 ~/Documents/b2b-cita-qa/abdan-kiro-knowledge-base/skills/api-test-from-ticket/tools/xray_publish.py --exec <TE> --manifest evidence/e2e-manifest.json --map
     evidence/e2e-map.csv --no-reports` for the run evidence and status (PASS from the
     checks; anything else only with the owner's `--status`).
   - A re-run gets a new file name (`<KEY>-<ENV>-PASS.png`) so Jira does not show an older
     image with the same name.
   - JSON evidence goes to the run too: copy the case's `*.json` into
     `evidence/run-<KEY>/` and pass `--reports evidence/run-<KEY>` instead of `--no-reports`.
   - Publish one case at a time with `--cases <KEY>`, dry run first, then `--apply`.
   - **Correcting a published image:** attach `<KEY>-<ENV>-v2.png`, append a second table with a
     header that says what changed (`|DEV (v2, corrected: max per store is 2)|`), add the PNG
     to the run. Never edit or remove the first table.
   - The MCP returns `_` as `*` or `\_` in the description text (`phone*change*count`). Write
     it back exactly as read; the rendered HTML still shows underscores. Check
     `expand=renderedFields` after every write.
   - Read all runs back: `xray_publish.py --exec <TE> --manifest ... --map ... --check`.
7. **Report** in one table: test, run id, verdict, run status, run evidence, description.
   Example review file: `CDE-76122/e2e/execution-report-CDE-103562.md`.

## Test data and side effects (phone change cases)
- A phone change cannot always be undone: the released number goes into cooldown
  (`phone_change_cooldown_days`) and the store's `phone_change_count` rises toward
  `phone_change_max_per_store`. Before the first change, tell the owner which store and number
  are used and that a revert may be blocked. The owner decides whether to revert.
  > "PLS REMEMBER AFTER THE TESTING FINISHED ... TO REVERT THE PHONE NUMBER" (later: "doesn't need to revert")
- Never change the owner's main account unless told to; ask for a spare store.
- Plan the changes: one successful change can serve several cases (here CDE-96938, CDE-88668,
  CDE-103556/7/8). Take every "before" snapshot first, then make the change once.
- Read the live config before judging limits: `GET /config/phone-change` on the DB API. Do not
  trust the case's precondition values (DEV had max per store 2, the case said 5).
- Record the store state after the run (phone, `phone_change_count`) at the end of the report.

## Database checks (when a Then or Expected Result names a table)
A case is not PASS until every DB expectation is checked. Never publish PASS from the
screen alone when the case names a table or column.
> "for this scenario u need to lookup to DB ... RESTRICTED DIRECT QUERY, YOU NEED TO CREATE A SIMPLE ENDPOINT USING FAST API TO QUERY THE DB ... put the API Response as Evidence"

- **No direct queries.** Never run SQL from the shell, a DB client or an MCP. Use the
  read-only FastAPI service `starter/db-evidence-api` (fixed, parameterized SELECTs, read-only
  transaction, `127.0.0.1:8799`).
- **Credentials:** they live only in `starter/db-evidence-api/.env` (chmod 600,
  git-ignored). If the owner pastes them in chat, write them there with a script (URL-encode
  the password with `quote_plus`), never echo them, mask them in any log you show
  (`sed -E 's#//[^@]*@#//***@#g'`), and suggest a rotation after testing. Missing `.env`: say
  so in one line and stop the DB part.
- **Start the API** in the background and check it:
  `nohup .venv/bin/uvicorn main:app --host 127.0.0.1 --port 8799 > /tmp/db-evidence-api.log 2>&1 &`,
  then `curl -s http://127.0.0.1:8799/health`. Restart it after every `main.py` or `.env` change.
- **DEV database map (CDE-103562).** Both are MySQL on port 3306, same user.

  | `.env` key | Host | Database | Tables used |
  | --- | --- | --- | --- |
  | `SOURCE_DB_URL` | `dev-aurora-micro-master` | `ayo_source` | `retailer_mapping` |
  | `MASTER_DB_URL` | `dev-aurora-micro-master` | `ayo_master` | `master_config` |
  | `LOG_DB_URL` | `dev-aurora-micro-log` | `ayo_log` | `cita_phone_update_audit_logs`, `infobip_sms_logs` |

  Control Tower reads the log DB from `DB_LOG_HOST_WRITE` (`ayo-control-tower-go/config/config.go`).
  Timestamps in these tables are WIB: take `since` with `TZ=Asia/Jakarta date +%Y-%m-%dT%H:%M:%S`.
- **Unknown table:** confirm names with `/meta/tables?db=log&contains=<part>` and columns with
  `/meta/columns?db=log&table=<name>` (names only, no data), then write the fixed query. If
  the table does not exist anywhere, the check is PENDING (not PASS, not FAIL); ask the owner
  where it lives. Example: `cita_phone_update_rejection_histories` is in neither DB on DEV.
- **"No row" checks need a live table.** Before judging "nothing was written", show the table
  gets rows at all (`/sms/logs/activity?since=`, count only). A table with no activity makes
  the check inconclusive.
- **Find the table and columns in the code first** (whitebox, below). If the case names a
  table that the code does not write, use the code's table, report the mismatch and ask the
  owner to fix the case. Example: CDE-101452 says `cita_phone_update_rejection_histories`;
  `ayo-control-tower-go` writes `cita_phone_change_rejection_logs`.
- **New check, new endpoint:** add one fixed query per endpoint in `main.py`, run
  `selftest.py`, and list the endpoint in its README. Never add an endpoint that takes SQL.
- **Order of a run:**
  1. Before the action: note `since` (ISO time) and call the "before" endpoints (for example
     `/phone-change/retailer` for `phone_change_count`).
  2. Do the UI steps and screenshot as usual.
  3. After the action: call the "after" endpoints with the same `since`
     (`/phone-change/audit-logs`, `/phone-change/retailer`, `/sms/logs`). Wait about 25 s
     before reading async writes such as SMS logs.
  4. Judge each expectation from the JSON (count, value, before vs after). Any unmet
     expectation is FAIL, not PASS.
- **Evidence:** save each response to `evidence/<KEY>-<ENV>-db-<check>.json` and put the JSON
  next to the screenshots in `evidence/<KEY>-<ENV>.png` (one panel per check, with the
  expectation and its result). Attach the JSON files to the test run with the PNG.
- A missed "before" value (for example `phone_change_count`) cannot be rebuilt later. Re-run
  the case with a before call instead of guessing.

## Whitebox lookup (codegraph)
Repo map, commands and rules: `skills/api-test-from-ticket/whitebox-codegraph.md`. All repos
are in `knowledge-bank/cita-ct-source/` and each has its own `.codegraph/` index. Read-only,
no secrets, no new steps beyond the test case.

**A. Label `automated`: start with `ayo-regression-new`** (Playwright BDD, `@playwright/test`).
1. Find the scenario by the test key. Every scenario carries its Xray key as a tag:
   `grep -rn "@CDE-<number>" ayo-regression-new/tests/features` (the file is the feature,
   the scenario title repeats the Xray Summary).
2. Read the whole feature file, not only the scenario. Scenarios tagged `@continue` run in
   order and share state, and `@pre-condition` scenarios set up what the case assumes (login,
   delivery option, cart). Do the same setup before the case.
3. Follow each Given/When/Then to its step definition (`tests/step_definitions/`), then to
   the page object (`src/page_objects/`, Control Tower pages under `principal/`). Use
   `codegraph query "<step text>"` or `codegraph node <function>` from the
   `ayo-regression-new` folder.
4. Take from it: selectors and element ids (`tests/test_data/elements.ts`), URLs
   (`url.ts`, `api_url.ts`), test data and accounts (`test_data/`), the expected texts and the
   assertion each Then makes. Never copy credentials from `accounts*.ts` into the report.
5. Drive the browser with Playwright MCP using those facts, then confirm each one on the page.
   The snapshot decides. If a selector or text differs, use the page, say so in one line, and
   note that the automation looks out of date.
6. The scenario is a reference, not evidence. Do not run the repo (`npm`, `start.sh`,
   `run_test.js`) and do not use its Jira upload scripts. Evidence comes from this run only.

**B. Label `manual`, no label, or no scenario found: use the product front end.**
1. **Align the platform first** from the test case (Summary tag, Xray path `WEB/Cita/...` or
   Control Tower, site host). Ask once if unclear.
2. Open only that platform's front-end repo (CITA: `ayo-cita`; Control Tower:
   `ayo-principal-react`, or `ayo-principal` for the older Angular app).
   `codegraph query "<screen or button text>"`, then `codegraph node <component>` for the
   route, element ids, `aria-*`, texts and the API the action calls.
3. For a Then about data (a master config option, a status), look at the API repo of the
   same platform for where the value comes from. A CITA option driven by Control Tower
   config means one lookup in Control Tower, only for that value.

Both: the page decides over the code, and the screenshot is the evidence.

## CITA web knowledge (order.dev.src.id)
| Need | How |
| --- | --- |
| Login | `/login`, `#field_phone` = number without +62, `#loginButton`, button "SMS ke", 6 OTP boxes, OTP = plain text from the OTP endpoint. A trusted device skips the OTP and lands on `/`: handle both |
| Session | Do not inject `access_token` or reuse `storageState`; part of the session is in sessionStorage. Log in through the UI each run |
| Order History | Home, "Riwayat Pesanan" (button), "Tambahkan Lagi" loads more orders |
| Rateable order | Status Selesai with a "Nilai" button |
| Rating form | Stars `#npsFirstStar`..`#npsFifthStar` (`#npsThirdStar` = 3), state `#starContainer[aria-valuetext="3 out of 5 stars"]`, options in `#experienceContainer` with a checked `input` |
| Options per star | Come from the rating template in CITA Master Config (Control Tower). A missing option is a config gap, not a UI bug: report it |
| Logout | Profile, "Keluar Akun", dialog "Ya, keluar" |
| One session per account | A new login ends the account's other session (`/login?phoneNumber=null`). A "logged in on a second device" precondition cannot be set up on DEV |
| Profile visible | `GET /api/v1/profile/permission` must return `visible: true`. With `show_profile_page` = 1, a REGISTERED retailer needs its territory in `cita_profile_page_whitelist` (owner adds it). Reload after a change: the app caches the answer |
| Phone change (Profile) | `/profile` → "No HP" → `/profile/phone-number` → "Ubah Nomor HP" (`GET /phone-update/eligibility`) → `/profile/change-phone`: textbox "Nomor HP baru", "Cek" (`POST /phone-update/pre-check`, then the OTP page for the new number) → back on the form "No. HP dapat digunakan" → "Verifikasi No HP baru" (`POST /phone-update/execute`) → drawer "Nomor HP berhasil diperbarui", "Oke" |
| Phone change messages | Format: "Min. 9 angka", "Maks. 12 angka", "Gunakan 08 atau +62 di awal nomor HP." (front end, no request). Taken by a verified store: "Nomor HP sudah terdaftar pada akun lain" (`ERRPHONE400001`). Cooldown or limit: "Nomor tidak dapat digunakan saat ini" (`ERRPHONE400004`). Store at the limit: drawer "Perubahan Nomor HP belum tersedia" with `error_phone_update_cooldown_message` |
| Phone change (Login page) | Recovery flow, only for a store with `otp_verified` 0: `/login` → OTP screen → link "Ubah nomor HP" → `/profile/change-phone/retailer-code` (textbox "Kode Retailer", "Cek" = `POST /recovery/validate-retailer`, "Lanjut") → change form → `POST /recovery/complete`. A verified store gets `ERRRECOVERY400001` "Toko ini sudah terdaftar dan terverifikasi...". A trusted device skips the OTP screen: close the session and open a fresh one to see the link |
| Phone format trap | `execute` also validates the store's current phone. A current phone that is not `08…`/`628…` (for example `62100010002`) always fails with `ERRPHONE400003`: use another account |
| OTP for a number | `https://users.api.dev.src.id/otp/+62<number>`, plain 6 digits. Read it into a variable and type it; never print it |
| Selector reference | `knowledge-bank/cita-ct-source/ayo-regression-new` first (`tests/test_data/elements.ts`, `src/page_objects/*.page.ts`), then `~/Documents/b2b-cita-qa/cita-automation`: read only, never run |

## Rules
- Do not submit or change data (Selesai, Kirim, checkout) unless the case is about that.
  Check that no rating POST was sent when the case only selects.
- Token and OTP stay in `<ticket>/e2e/.env` (chmod 600, git-ignored). Never print them.
- The owner runs nothing here; the agent runs the case only when asked in that message.
- Keep token use low: no bundle dumps, no full-page text dumps, one snapshot per screen.
- Verdicts: PASS only when every Then is met on the page and in the DB. FAIL when one is not
  met. BLOCKED when a precondition cannot be set up. NOT RUN when test data is missing.
  Inconclusive "no row" checks stay EXECUTING. Never call a weak check PASS without saying why
  in the report.
- A case and the code disagree (table name, scenario label, limit value): keep the case's
  wording in the report, show what the system stores, and list it as an open question.

