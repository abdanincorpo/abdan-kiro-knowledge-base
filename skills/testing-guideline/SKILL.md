---
name: testing-guideline
description: >
  Abdan's rules for writing and publishing Confluence testing guidelines (space CDE):
  page-tree hierarchy (Application > Module > Point), folder-style collapsible sections
  inside a page, and safe publishing steps. Use together with the global skill
  `qa-feature-testing-guideline`, which owns the content template, writing standards,
  quality checklist and storage-XHTML publishing rules.
---

# Testing Guideline (Abdan)

## How this skill combines with the global skill

1. Load the global skill `qa-feature-testing-guideline` first. It decides what goes in the
   page: Steps 1-6 (template, writing standards, quality checklist) and the storage-XHTML
   rules in Step 7.
2. Apply this skill on top. It decides where the page sits in the tree, how sections are
   grouped, and how to push the change safely.
3. If the two disagree, this skill wins (same rule as `abdan-steering`).

## 1. Page tree: Application > Module > Point

The left navigation must collapse like the "AYO Mitra Order PH Testing Guideline" tree.

| Level | Meaning | Example title | Content |
| --- | --- | --- | --- |
| Root | Existing `Testing Guideline` page (id 1777996996) | `Testing Guideline` | Do not edit |
| Application | One guideline per app and country | `AYO Principal ID Testing Guideline` | Short intro and a `children` macro. Use the global Index Page Template when the app is already documented in depth |
| Module | A menu or area of the app | `AYO Principal ID - Control Tower` | One-line intro and a `children` macro |
| Point | One feature or sub-menu: the page that holds the real guideline | `AYO Principal ID - Control Tower - Retailer Mapping` | Full guideline (global template) |

Rules:
- Point title = `<Module title> - <Feature>`. Module title = `<App short name> - <Module>`.
- Create the parents top-down, then place the Point with `parent_id` (`confluence_update_page`
  can move an existing page).
- `children` macro for parent pages:
  `<ac:structured-macro ac:name="children" ac:schema-version="2"><ac:parameter ac:name="sort">title</ac:parameter><ac:parameter ac:name="all">false</ac:parameter></ac:structured-macro>`
- A new feature goes under the existing Module page. Do not create a second Module for the same menu.
- Before creating a parent, search space CDE (`title ~ "<app> Testing Guideline"`) and reuse
  an existing one. If the application or module parent does not exist, say so and confirm the
  names and the root before creating anything.
- Do not split one feature's sections (Overview, Business Flow, ...) into child pages unless
  asked. Sections are grouped inside the page (section 2). A 4th tree level was tried and rejected.

## 2. Folder-style grouping inside a Point page

Use when the page is long (more than about 6 H2 sections) and the user wants it grouped.

- Keep every H2 visible.
- Wrap the content under each H3 in an `expand` macro. Title = the H3 text. Remove the H3 tag.
  Content before the first H3 stays outside the macro.
- An H2 with no H3: wrap its whole content in one `expand` titled `Open: <H2 text>`.
- Change the sidebar `toc` macro to `maxLevel` 2, because H3s are now expand titles.
- Do not change any wording, table or Jira macro. Only add wrappers.
- Nested expands (new expand around an existing one) are fine.
- Expand macro:
  `<ac:structured-macro ac:name="expand" ac:schema-version="1"><ac:parameter ac:name="title">TITLE</ac:parameter><ac:rich-text-body>CONTENT</ac:rich-text-body></ac:structured-macro>`
- Do the transformation with a script (regex split on `<h2>` / `<h3>`), then check the result
  parses as XML before pushing.

## 3. Pushing the change safely

1. Fetch the page with `convert_to_markdown=false`. The output is large, so read it from the
   saved tool-output file and take `metadata.content.value`.
2. Save the original body as a backup file before editing. Tell the user where it is.
3. Send the body with `content_file`. The MCP server only reads files inside the workspace
   folder, so write temp files there, not in `/tmp`.
4. Use `content_format: storage`. Add a `version_comment`.
5. After the write, call `confluence_get_page_children` on each parent to confirm the tree.
6. Delete the temp files. Keep the backup until the user says it can go.
7. Rollback: restore the previous version from Confluence page history.

Deleting pages is destructive. Delete only pages you created in this session, and say so first.

## 4. Building a Point page from sources

**Align the platform first.** Decide whether the page is CITA or Control Tower (page title,
Xray folder `WEB/Cita/...` or `WEB/Principal/ID/Control Tower/...`, the business-context page).
Ask once if unclear. Every code lookup below goes to that platform's repos only. The repo
map is in `skills/api-test-from-ticket/whitebox-codegraph.md`.

Gather in this order. Stop at the first source that answers a question, and cite it on the page
(ticket key or page title) in a `Source` column.

1. Business-context page `[BC] <App> <Platform> - <Module> - <Feature>` (Confluence, CDE).
   It is often short. It gives menu path, URL, features and business rules.
2. Xray tests in the feature folder. Folder path pattern: `WEB/Principal/ID/Control Tower/<Feature>`.
   JQL: `issuetype = Test AND issue in testRepositoryFolderTests("CDE", "<path>", "true") ORDER BY key`.
   Read `summary`, `description` and the Cucumber scenario. Each test becomes one flow.
3. UAT and test-scenario pages (example: `(PRD) Control Tower UAT`, `Test Scenario - Control Tower`).
4. Pentest evidence pages (example: CDE-8791). They give endpoints and parameter names.
5. Source code through codegraph (section 5) for routes, controllers, validation, screens and tables.
6. Search Confluence for a dedicated PRD by title in all spaces. If none exists, say so on the
   page (Open Questions) and do not invent one.

Rules:
- Never copy credentials from test descriptions. Point to the Test Data page.
- Do not state anything that no source shows. Write `TBD: <what is missing>`.
- Use the screen labels the user sees (example: Kode, Tipe), with the API name in brackets.
- Check cross-module effects and write them in Regression Impact (example: area data feeds
  Territory Code whitelisting, which affects Retailer Mapping).
- Page sections follow the global template: 1 Overview, 2 Mechanics, 3 Business Flow,
  4 Configuration Reference, 5 Test Data and Setup, 6 How to Use / Test Steps,
  7 Regression Impact, 8 Risks & Validations, 9 Related Resources (Open Questions, Terminology).

## 5. Source code lookup with codegraph

Use the local codegraph only. Do not use the remote CodeGraph MCP or `curl`. Each repo in `knowledge-bank/cita-ct-source/` has its own
index. After aligning the platform (section 4), run from that repo's folder:
`codegraph status`, `codegraph query "<feature or endpoint>"`, `codegraph explore <keywords>`,
`codegraph node <symbol>`, `codegraph callers <symbol>`. Commands, repo map and rules:
`skills/api-test-from-ticket/whitebox-codegraph.md`.
- Use it for the guideline sections it can answer: Mechanics (route, controller, query),
  Configuration Reference (parameters, config keys), Business Flow (what the screen calls),
  Regression Impact (`codegraph impact <symbol>`), Risks & Validations (validation rules and
  error messages).
- Cite the repo and file path in the `Source` column. Anything the code does not show stays
  `TBD: <what is missing>`.
- Read-only. Never open or quote secrets. Do not state behavior the code does not show.
- If a run or ticket contradicts the code, record what the evidence shows and add an Open Question.

## 6. Keeping TBDs under control

- Every `TBD` on the page has a matching row in Open Questions. When an answer arrives, fix the
  text where it appears and delete the row. Renumber the rest.
- When the user sends a numbered answer, map it by content, not by number, and say so if the
  numbering does not match.
- If an answer contradicts a screenshot or ticket, record what the evidence shows and ask.
- A screenshot cannot be attached by the agent. Ask the user to attach it and say so in the block that cites it.
- List all TBDs on request, grouped by section, and say who or what can answer each.

## 7. Editing an existing page

- Small change to one section: `confluence_update_page_section` (storage format). It replaces
  everything under the heading up to the next heading, including the `<hr />`, so resend the
  whole section body.
- Change spread over several sections: fetch with `convert_to_markdown=false`. When the output is
  over 30,000 characters it is saved to a file. Edit that file with a script (assert each
  replacement matches exactly once), write the result inside the workspace and push it with
  `content_file`.
- Do not run page updates in parallel. Each one bumps the version and the next fails with
  "Version must be incremented".
- Pass long XML in a file. Inline strings need `\u` escapes for box-drawing characters.

## 8. Report back

State the final tree (indented), what changed in the page, where the backup is, and that the
rendering was not checked in a browser unless it was.
