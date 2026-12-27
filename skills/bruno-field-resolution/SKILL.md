---
name: bruno-field-resolution
description: Read and assert response fields in Bruno API tests. Use when writing, reviewing or fixing Bruno scripts that check a flag or field in the response body using a path from an environment variable (for example field_confirmation). Assert the real value (true/false) directly; accept both "x" and "data.x" paths. Fixes false "missing" results and confusing enabled/disabled mappings.
---

# Bruno field resolution

Use this whenever a Bruno test checks a field in the response body. Paste the helper
below. Do not hand-write path readers.

## Real response (CITA)

```json
{ "code": 200, "error": {}, "metadata": {},
  "data": { "confirmation_button": true, "resolution_button": true, "voucher_redemption": true } }
```

## Rules

1. **Assert the real value.** The API returns booleans. Test `true` or `false` directly.
   Do not map values to words like "enabled" or "disabled" through `enabled_values` or
   `disabled_values`. That layer hid the real value and caused wrong results. Do not add it back.
2. **Accept both path forms.** `field_confirmation` may be `confirmation_button` or
   `data.confirmation_button`. Try `data.` + path first, then the path as given.
3. **Strict type.** `true` is not `"true"`. A string flag fails and shows `'true'` in the message.
4. **Clear failures.** Not found gives `[contract] <path> not found in response body`.
   Wrong value gives `[regression] <path>: expected true to equal false`.
5. **Never throw while reading.** A null, HTML or empty body gives "not found", not a crash.
6. **Log every read.** `[field] field_confirmation = data.confirmation_button -> true`.
7. **Tokens can live in either place.** `environments/dev.bru` (typed directly) or `.env`
   via `{{process.env.CITA_TOKEN_X}}`. The pre-request check must accept both, or every
   request skips in the desktop app.
8. **The generator must not overwrite the owner's environment.** `build_bruno.py` keeps
   values already set in `environments/dev.bru`.

## Helper (in `tests`, and in `script:post-response` for loops)

```js
const env = k => { const v = bru.getEnvVar(k); return v === undefined || v === null ? '' : String(v).trim(); };

// The API returns plain booleans: { "data": { "confirmation_button": true, ... } }.
// field_* holds the path. 'confirmation_button' and 'data.confirmation_button' both work.
const readField = key => {
  const requested = env(key);
  const paths = requested.startsWith('data.') ? [requested, requested.slice(5)] : ['data.' + requested, requested];
  let body;
  try { body = res.getBody(); } catch (e) { body = undefined; }
  for (const path of paths) {
    let cur = body, ok = !!requested;
    for (const part of path.split('.')) {
      if (cur !== null && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, part)) { cur = cur[part]; }
      else { ok = false; break; }
    }
    if (ok) { console.log('[field] ' + key + ' = ' + path + ' -> ' + JSON.stringify(cur)); return { path, found: true, value: cur }; }
  }
  console.log('[field] ' + key + ' = ' + requested + ' -> not found in response body');
  return { path: requested, found: false, value: undefined };
};

// Assert one flag is exactly true or false (boolean, not the string "true").
const expectFlag = (key, expected) => {
  const f = readField(key);
  expect(f.found, '[contract] ' + f.path + ' not found in response body').to.equal(true);
  expect(f.value, '[regression] ' + f.path).to.equal(expected);
};
```

Usage:

```js
test("Then the response must return HTTP 200", () => { expect(res.getStatus()).to.equal(200); });
test("Then the confirmation button status must be enabled", () => { expectFlag('field_confirmation', true); });
test("Then the resolution button status must be disabled", () => { expectFlag('field_resolution', false); });
```

Expected values from the environment (for example `master_inactive_confirmation`) are
`true` or `false`: `expectFlag('field_confirmation', env('master_inactive_confirmation') === 'true')`.

## Token check (pre-request)

```js
const needToken = k => {
  const v = env(k);
  const ref = v.match(/^\{\{process\.env\.(\w+)\}\}$/);
  const value = ref ? String(bru.getProcessEnv(ref[1]) || '').trim() : v;
  if (!value) { blocked.push(k + ' is empty (set it in environments/dev.bru or ' + (ref ? ref[1] + ' in .env' : '.env') + ')'); }
};
```

## Verified (Node, real generated scripts, no API call)

| Case | `field_confirmation` | Response `data` | Result |
| --- | --- | --- | --- |
| Real response | `confirmation_button` | `confirmation_button: true` | expect `true`: PASS |
| Real response | `data.confirmation_button` | `confirmation_button: true` | expect `true`: PASS |
| Real response | `confirmation_button` | `confirmation_button: true` | expect `false`: FAIL `[regression] ... expected true to equal false` |
| Field missing | `confirmation_button` | `{}` | FAIL `[contract] ... not found in response body` |
| String flag | `confirmation_button` | `confirmation_button: "true"` | FAIL `expected 'true' to equal true` |
| Token only in `.env` ref, `.env` empty | any | n/a | SKIPPED with the variable name |

## Reading a run

- `[contract] ... not found`: the path is wrong or the API changed the field name.
  Check the `[field]` log, then the real response.
- `[regression] ... expected true to equal false`: the field exists with the wrong value.
  First check the test account. If every token is the same account, every case gets the
  same flags, and the "not whitelisted" cases fail for the wrong reason.
