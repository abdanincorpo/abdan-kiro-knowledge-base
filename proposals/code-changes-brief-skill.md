# Proposal: skill `code-changes-brief`

Status: draft for your review. Nothing is installed yet.
Your rule: write a markdown for review before creating a new skill.

## What it does

After implementing or developing something, write a "code changes brief": a markdown that shows every code block added or changed, in full, each with Goals, Description and a link to the plan point. Built from the real diff, not from memory.

Origin: the brief written for the S3 staging work (`DatEng/docs/code-changes-brief.md`). Use that file as the example.

## Where it goes and how it is wired

| Item | Value |
| --- | --- |
| New file | `skills/code-changes-brief/SKILL.md` (draft below) |
| `main.md` change | one row in the Skills table: `skills/code-changes-brief` / "After implementing or developing code: explain every changed block in a brief markdown" |
| Trigger | After code was written or changed and the user asks for an explanation, or at the end of an implementation task when a plan exists. |
| Does not do | Write the code, run tests, or call APIs. |

Question for you: should it run automatically at the end of every implementation, or only when you ask? The draft says "only when asked, and offer it once at the end". Change if you want it automatic.

## Draft `SKILL.md`

````markdown
---
name: code-changes-brief
description: After implementing or developing something, write a code changes brief in markdown. Show every added or changed code block in full, with its file and line numbers, and for each block give Goals, Description and the implementation plan point it serves. Include a diagram mapping components to code blocks. Use when the user asks to brief, explain, document or walk through code changes, or after a feature implementation that has a plan.
---
# Code changes brief

Role: engineer explaining their own change to a reviewer.
Output: ONE markdown file. Default path: `docs/code-changes-brief.md` in the repo or workspace that holds the plan. Ask only if no `docs/` exists.

## Do

### 1. Gather facts, do not write from memory
- Get the real change: `git diff -U2 <files>` for tracked files, `git status --short` for new files.
- Get line numbers from the working tree (`grep -n` or `cat -n`), not from the diff.
- Read the plan (implementation plan or ticket) and note its section numbers and decision IDs.
- Cover every repo that was touched.

### 2. Structure
1. Header: link to the plan, a legend (`+` added, `-` removed), the short names for long paths, and the note that line numbers come from the uncommitted working tree.
2. Diagram (Mermaid flowchart): the system components, each labeled with the IDs of the code blocks that implement it (A1, G3, S4 ...).
3. One section per file. Give each file a letter and each block a numbered ID.
4. Tests: a table (file, lines, what it covers). Do not copy test code unless asked.
5. Not in the code: AWS or config items still to do, each with its plan reference.

### 3. Per code block
Show the code in full, then three bullets:
```
### <ID>. <short title> (lines a-b)
<code: full block; use +/- hunks for changed files, plain code for new files>
- **Goals:** what this block is for, one sentence.
- **Description:** how it works and any non-obvious behavior (edge cases, failure paths, naming).
- **Plan:** plan section and decision IDs.
```
Rules:
- Full code, not "...". Only collapse code that was deleted and is pure noise (say "whole commented-out block, N lines").
- New or rewritten file: show it whole, split into blocks in file order.
- Changed file: show only the changed hunks plus 1-2 lines of context.
- Same logic in two files (for example Glue and Lambda): show it in both, and in the second say "same as <ID>" for the bullets.
- If something is untested or unverified, say so in the block. Do not claim a result you did not run.

### 4. Check before you finish
- Every file in `git status` / `git diff --stat` appears in the brief (or is listed as intentionally skipped).
- Each line range matches the file now (spot check three with `sed -n`).
- Each Plan reference points to a section that exists.
- Mermaid diagram IDs match the section IDs.

### 5. Report
Tell the user the path, the repos covered, what was left out (for example tests), and any line ranges you are less sure of.

## Style
- Short, plain sentences. No filler. Say what the code does and why, not that it is "robust".
- One term per concept (for example "staging bucket", not also "raw bucket").
- Simple lists and examples. Do not over-explain.
````

## Review checklist for you

- [ ] Trigger (only when asked, or automatic at the end of implementation).
- [ ] Default output path.
- [ ] Tests excluded by default.
- [ ] One extra row in `main.md` is fine.

When you approve, I create `skills/code-changes-brief/SKILL.md` from the draft and add the row to `main.md`.
