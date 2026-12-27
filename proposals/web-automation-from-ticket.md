# Proposal: `web-automation-from-ticket` skill

Status: draft for review. Nothing in `skills/` has been created yet. When you approve,
this becomes `skills/web-automation-from-ticket/SKILL.md` and its lessons file.

## Purpose

Turn Xray test tickets (CDE-xxxxx) into Playwright-BDD automation inside
`cita-automation`, following the repo boilerplate, with assertions that only pass on
real evidence.

## Trigger

"Automate CDE-…", "add these test cases to .feature", "create the automation script
for these tickets".

## Procedure

1. **Extract** with Jira MCP, using one `jira_search` call
   (`key in (…)`, fields `summary,description,labels,issuelinks,customfield_16015,customfield_16023`).
   - `customfield_16015` = Cucumber Scenario, `customfield_16023` = Test Repository Path.
   - The linked Story points to the PRD. Read the PRD only for behaviour details
     (config keys, copy, tracker events). Scope still comes from the ticket.
2. **Place the scenarios.** Group by Test Repository Path and by context.
   - Same path and context as an existing `.feature` file: append to it.
   - No feature covers that page: create `tests/features/<area>/<page>.feature`.
3. **Map to layers.** Reuse first, then extend:
   - Page object `src/page_objects/<page>.page.ts`, registered in `tests/step_definitions/fixture.spec.ts`.
   - Steps go in `tests/step_definitions/<area>/<page>_steps.spec.ts`. System or config steps go in `system/system_steps.spec.ts`.
   - Services live in `src/services/...` (extend `BaseService`). URLs go in `tests/test_data/url.ts`. Copy goes in `validations.ts`. Selectors go in `elements.ts`.
   - Take copy from the app's `cita_config` (localStorage) rather than the ticket wording.
     Example: the ticket says "Melanjutkan Misi", but the app shows "Lanjutkan Misi".
4. **Feature-file conventions**
   - Start with a login pre-condition scenario. Every chained scenario carries `@continue`
     (without it, the hooks close the browser context). The last scenario has no `@continue`.
   - Test tags: `@CDE-xxxxx @critical @continue @positive|@negative`. Setup and cleanup use
     `@pre-condition` / `@post-condition` (spelled exactly so for `pre-running`).
   - Each scenario creates its own test data (for example its own mission with a unique
     keyword) and cleans it up in a post-condition. Restore every config toggle you change.
5. **Avoid false positives**
   - Assert the outcome, not the action. Examples: the URL left the page, app state
     changed (`has_ongoing_mission.status === true`), the CTA label matches.
   - For "X does not happen", record what happened over a time window
     (`framenavigated` log) instead of one `not.toBeVisible` check.
   - For eligibility or config preconditions, assert the backend value
     (`GET /setting/feature-whitelist` → `resolution_button === true`). Never assume it.
   - For Mixpanel, capture the real `/track` requests at context level with
     `src/helpers/mixpanel_tracker.ts`. Assert the event name and its required properties.
6. **Verify offline** before handing over: `npx pre-running`, `npx bddgen` (with the
   feature enabled in `playwright.config.ts`), `eslint` on changed files, and `tsc` on new files.
7. **Hand over.** The user runs the suite, unless they explicitly allow the agent to.
   List every value that still needs confirming (config IDs, locators).

## Self-refinement

After each run, add an entry to `skills/web-automation-from-ticket/LESSONS.md`:
date, tickets, what failed, and the rule that prevents it. When a lesson repeats,
promote it into the procedure above.

## First worked example (this session)

Tickets CDE-61809, 61810, 61817, 61819, 83928, 83934 (Mission Detail Page):
- `tests/features/mission-page/mission_detail.feature` (new)
- `src/page_objects/mission_detail.page.ts`, `src/helpers/mixpanel_tracker.ts`,
  `src/services/cita_feature_whitelist_service.ts` (new)
- `tests/step_definitions/mission-page/mission_detail_steps.spec.ts` (new)
- `cita_master_config.ts`: `setOtpOnMissionStartToggle` (the config ID is still unknown)
- `task_coin.ts`: `createSearchMission` now stores `last_mission_task_id` for cleanup

Lessons so far:
- The lint rule wants snake_case class properties (`detail_url`), not camelCase.
- macOS `sed` has no `\b`. Use `perl -pi -e` for word-boundary renames.
- A stash pop can leave conflict markers, which show up as "duplicate @CDE tags" in `pre-running`.
