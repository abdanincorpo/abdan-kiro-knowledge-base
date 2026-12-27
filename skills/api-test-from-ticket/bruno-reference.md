# Bruno reference for API tests

Everything needed to write the Bruno collection for one ticket. Proven on CDE-83059
(18 cases, Bruno CLI 4.3.0). Start from `starter/api-testing-bruno/collection`.

No TypeScript or JavaScript project. The only JavaScript is the short script inside each
`.bru` file (Bruno's own `script:` and `tests` blocks).

## 1. Collection layout

```
<ticket-folder>/bruno/
  bruno.json
  .gitignore                 .env and reports/
  .env.example               CITA_TOKEN_* names, no values
  run_bruno.sh               bru run -r with HTML, JUnit, JSON reports
  environments/dev.bru       base_url, field names, thresholds, token refs
  00-preflight/              token check, runs first
  01-success-200/
    folder.bru               meta { name, seq }
    TC-01-<slug>/
      folder.bru             meta + docs { the whole test case }
      1-when-call-endpoint.bru
  02-bad-request-400/  03-not-found-404/  04-unauthorized-401/
  05-caching/  06-performance/        only the groups the ticket needs
```

- One folder per CSV row, numbered `TC-NN` in CSV order. The folder name is the CSV Summary
  without the `[API][CITA][...]` prefix.
- Inside a case folder: one request per Given/When step that sends a call. `seq` sets the
  order. A case with two users (cache leak) has a `Given` request and a `When` request.
- Group folders follow the CSV scenario types: Success, Bad Request, Not Found,
  Unauthorized. Add Caching and Performance only when the ticket asks for them.

## 2. Docs: the test case lives in the collection

Put the full CSV row in a `docs` block on the case folder and on every request in it, so
the case reads in the Bruno Docs tab. Markdown, indented 2 spaces inside the block:

```
docs {
  # TC-02 <title>
  - **Summary:** ...
  - **Priority:** ...
  - **Labels:** ...
  - **Test Repository Path:** ...
  ## Cucumber Scenario
  ```gherkin
  Given ...
  When ...
  Then ...
  ```
  ## Description
  <Description cell from the CSV>
}
```

Write the test names in `tests` as the Gherkin Then wording
(`Then the response must return HTTP 200`). The report then reads like the CSV.

## 3. Environment and secrets

`environments/dev.bru`:

```
vars {
  base_url: https://cita.api.dev.src.id
  endpoint_path: /api/v1/setting/feature-whitelist
  field_confirmation:
  token_valid: {{process.env.CITA_TOKEN_VALID}}
}
```

- Tokens are never written in the collection. They come from `bruno/.env` (git-ignored)
  through `{{process.env.CITA_TOKEN_*}}`. Raw token, no `Bearer ` prefix.
- Bruno reads `.env` from the collection root. Reopen the collection after creating it.
- Blank values mean "not provided". The request is skipped with the reason (section 4).
- Several values of one kind become numbered variables (`invalid_query_1_key`,
  `invalid_query_1_value`, `invalid_path_1_last`), not one separated string.
- Account names follow the test data: `valid`, `confirmation_whitelisted`,
  `not_whitelisted`, `no_territory`, `expired`, and so on, one `CITA_TOKEN_<NAME>` each.

## 4. Pre-request: skip instead of guess

Every request starts with a `script:pre-request` that lists what it needs and skips
itself when something is missing. A skipped case is visible in the report with the reason.

```js
const env = k => { const v = bru.getEnvVar(k); return v === undefined || v === null ? '' : String(v).trim(); };
const blocked = [];
const need = (...keys) => keys.forEach(k => { if (!env(k)) blocked.push(k + ' is empty'); });
const needToken = k => { const n = 'CITA_' + k.toUpperCase(); if (!String(bru.getProcessEnv(n) || '').trim()) blocked.push(n + ' is empty in .env'); };
const needTrue = k => { if (env(k).toLowerCase() !== 'true') blocked.push(k + ' is not true (manual precondition not confirmed)'); };
const needAuth = () => { if (bru.getVar('auth_rejected') === 'true') blocked.push('preflight: the server rejected the token (401)'); };

need('field_confirmation', 'field_resolution');
needToken('token_valid');
needAuth();                                   // every request that sends a token
if (blocked.length) {
  console.log('SKIPPED <request name>: BLOCKED: ' + blocked.join('; '));
  bru.runner.skipRequest();
  return;
}
```

- Manual preconditions (master config changed, whitelist updated) are `precondition_*`
  variables the owner sets to `true`. Use `needTrue`.
- A request that expects 401 with no token does not call `needAuth`.

### Known payload goes in the Body tab
When the request body is known (a payload example from the owner or Dev), write it as a
`body:json` block with `{{variables}}`, so it shows in Bruno's Body tab and is sent as is.
Do not build the body in the pre-request script. Leave a field out of the block when the
case tests that field missing.
```
body:json {
  {
    "session": "{{rating_session}}",
    "invoice_number": "{{order_tc01}}",
    "star_rate": {{star_valid}}
  }
}
```
- A value the request needs but the tester must get first (for example `session`) is a
  precondition: a blank env variable that the pre-request `need()`s, so the case skips
  until it is filled. Add it to the CSV Pre-Condition as well
  (`User has obtained a session id for the rating request.`), except for the case that
  tests it missing.
  > "when u known that we need to give the payload before requesting like session, then it needs to be appended in the body"
  > "also session payload will be the precondition"
- Computed values (a too-long comment) are set with `bru.setVar` in the pre-request and
  referenced in the block (`"comment": "{{comment_too_long}}"`).
## 5. Preflight: the token check comes first

`00-preflight/1-preflight-token-accepted.bru` calls the endpoint with `token_valid`. Its
`script:post-response` sets `bru.setVar('auth_rejected', 'true')` on a 401. Every request
that sends a token calls `needAuth()`, so a rejected token gives one clear failure and
skipped cases, not many misleading ones.

A token can look valid (well-formed JWT, `exp` in the future) and still be rejected by the
server (wrong environment, revoked session). The preflight is the only real check.

## 6. Tests

```js
tests {
  test("Then the response must return HTTP 200", () => { expect(res.getStatus()).to.equal(200); });
}
```

- Status first, then the one thing that matters (a flag value, a field).
- Read flags and fields with `readField` and `expectFlag` from
  `skills/bruno-field-resolution/SKILL.md`. Assert the real value (`true` or `false`). No
  enabled/disabled mapping. Both `confirmation_button` and `data.confirmation_button` work.
- Missing field or unknown value fails with a message that names the path.
- Failures state category and reason (`auth`, `performance`, `regression`, `validation`,
  `security`, `contract`, `reliability`, `server`) in the assertion message when it helps.

## 7. Patterns

| Need | Pattern |
| --- | --- |
| Different tokens per case | One `token_<account>` variable per account. Header `authorization: Bearer {{token_<account>}}` |
| No token | Omit the `authorization` header |
| Token without `Bearer ` | Header value `{{token_valid}}` alone |
| Invalid token | `Bearer INVALID_TOKEN` literal |
| Cache warm-up then second user | Request 1 `Given` (assert 200). Request 2 `When` with the other token (assert the result) |
| Invalid query | `params:query` block plus the same query in the `url`. Key and value from variables |
| Invalid path | Path segment from a variable (`{{invalid_path_1_last}}`) |
| Wait for cache TTL | Pre-request: `await bru.sleep(ttl * 1000)` when `cache_ttl_seconds` > 0 |
| Expected status that needs Dev confirmation | A variable (`no_territory_status`), blank means skip |
| Repeat N times | Loop request (below) |

**Loop request** (repeat calls, light latency check). Collect in `script:post-response`,
assert once in `tests` on the last iteration:

```js
// script:post-response
const key = 'tc13';
const total = Number(env('cache_repeat_calls') || 10);
const calls = JSON.parse(bru.getVar(key + '_calls') || '[]');
calls.push({ status: res.getStatus(), ms: res.getResponseTime() });
if (calls.length < total) {
  bru.setVar(key + '_calls', JSON.stringify(calls));
  bru.runner.setNextRequest('<this request name>');
} else {
  bru.setVar(key + '_calls', '');
  bru.setVar(key + '_running', 'false');
  bru.setVar(key + '_final', JSON.stringify(calls));
}
```

Pre-request resets `key_calls` when `key_running` is not `'true'`, then sets it to `'true'`.
`tests` runs `if (bru.getVar(key + '_final')) { ...assertions... }`.

## 8. Performance cases

Bruno sends requests one after another. The loop gives a p95 and max latency over N
sequential calls (`perf_requests`, default 50). That is a light check, not concurrent
load. Say so in the case Description. Real load (concurrency, production call volume)
needs k6, JMeter or Postman's performance runner. Never mark a latency case as passed
unless every sample returned the expected status.

## 9. Running and evidence

The owner runs it, in the Bruno desktop app (Run on the collection) or:

```bash
./run_bruno.sh            # bru run -r --env dev with HTML, JUnit and JSON reports in ./reports
```

- Reports are the execution evidence. They can include request headers, so tokens. Keep
  `reports/` git-ignored and redact before attaching anywhere.
- After the owner's run, read `reports/report.json`, brief the owner on FAIL and SKIP
  (category, reason, who acts), and say the token check first.
- Never write results or responses by hand. Evidence is only what the run produced.
- If `bru` fails to start with `Cannot find module`, the CLI install is broken
  (`npm install -g @usebruno/cli`). Do not reinstall globally without asking.

## 10. Checks before handing over

- Every `.bru` file parses (open the collection in Bruno, or run one skipped folder with
  `bru run <folder> --env dev`; a case that skips sends no request).
- Case count and order match the CSV. Folder names match the Summary.
- No token anywhere in the collection. `.env.example` has names only.
- Open questions for Dev or PO appear as blank variables that skip, not as guesses.
