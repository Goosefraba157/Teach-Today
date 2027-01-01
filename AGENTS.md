# Teach Today — Working Instructions

These instructions apply to the entire repository.

## Start every task here

Before changing code or data:

1. Read `HANDOFF.md` for the current state and next safe action.
2. Read `docs/DECISIONS.md` before changing architecture, privacy, storage, routes, or version direction.
3. Check `docs/CHANGELOG.md` for recent work.
4. Inspect the working tree and preserve unrelated user changes.

`HANDOFF.md` is the canonical current-state file. Do not create another project-state, status, or handoff document. If an older note conflicts with it, follow `HANDOFF.md` and record the conflict there.

## Start every lesson plan or edit with the private history

1. Before selecting words, pacing or a draft, read the newest complete Index-*.md in private-input/planning-history or the unshared Mr. Fig Recommendations / Planning History folder on Drive. Compare both copies when available. Read the linked student and group pages, including every intended participant for group work. Match stable identities across transfers. Resolve ambiguous membership before assigning evidence.
2. Compare the latest Stage export and assessments with the last plan, edits, actual taught material and next check. Record the observed responses, uncertainty, why the selections address them and what fresh evidence would change the decision. Keep Section 4, assessed Section 8, attendance, repeats and unassessed work distinct. Never infer a teacher's intent from an edit marker.
3. After each plan, edit, decision or result, update the student and group journal. From the owner checkout containing private-input, run node scripts/planning-history.cjs STAGE_EXPORT [NEW_DRAFT_OR_INBOX] [EVENTS_JSON]. Supply private paths only. Events are a JSON array with date (ISO day), kind (Plan, Edit, Teacher decision, Result or Correction), group key, students (explicit student keys), version, evidence, decision, reason, next and optional outcome. Edits require before and after. Use separate events for individual observations. Preserve previous editions. A read-only collaborator passes changes privately to the owner.
4. Before writing, reconcile any newer Drive edition. Upload only new Markdown pages privately, verify each and upload the new index last. Never put journal content in Git or public notes. If access or sync fails, state what remains unverified.

## Delivering an extra suggestion

- When the teacher requests delivery as an extra draft, use your own independent planning history and a verified current Stage export. Follow issue #57 for numbering. Never assign a plan ID or lesson number. Leave the standard recommendations and the other author's files untouched. Do not send private suggestions through GitHub.
- In the connected teacher Drive account, verify the one unshared, teacher-owned Teach Today Backups folder and the Stage-created `Extra drafts - Original.json` or `Extra drafts - Logos.json` for your account label only. Never create a replacement by name. If missing, Stage Home → Extra drafts → Set up Drive creates the missing empty files after release. Before release use only fictional tests.
- Preserve the original collection and a new suggestion under ignored private-input. A collection is `{"format":"tt-extra-drafts-1","source":"Original","drafts":[]}` or the Logos equivalent. A suggestion contains exactly id (new lowercase UUID v4 per revision, reuse on retry), createdAt (UTC ISO with milliseconds), schoolYearId, groupId, studentId (null for group), label (short display name), title and body (plain text including suggested steps and reasoning). Use stable IDs from the verified export. Run `node scripts/extra-draft.cjs Original INBOX.json SUGGESTION.json` with the correct author and private paths. Output is `private-input/<author>-extra-<id>.json`. Keep the original and each edition privately.
- Use one writer per collection. Check Drive file ID, owner, sharing, parent, version and bytes again immediately before upload. Stop on a conflicting edit or uncertain ownership. Update only that file ID in place as application/json. Read back and compare the whole collection. If interrupted, re-read before retrying. Never remove older entries to make room. Report Drive verification separately from actual Stage receipt.

## Sharing work between Original and Logos

1. Before editing, read the latest main and task handoffs, inspect local changes read-only, and check open GitHub issues, branches and pull requests for overlap. Use one issue per task. Record the account label (Original or Logos), goal, intended files, behavior or data formats, base commit and branch. Recheck the thread after claiming. If claims conflict or GitHub is unavailable, keep overlapping work read-only until ownership is clear.
2. Each account writes only in its own clean clone or worktree on a dedicated task branch. Never switch, clean, stash or reset another checkout. Coordinate shared documentation edits against current main before merging. Keep independent work in separate pull requests.
3. Checkpoint early, after each useful increment, before long operations and before pausing. Update the task branch's HANDOFF.md with completed work, remaining steps, checks and deployment state. Review the staged diff for private material, commit only intended safe files and push to the task branch. Verify the remote commit before posting this short issue update:

   > Owner | active / paused / ready for takeover / done | branch and verified SHA | checks passed, failed or pending | outstanding local work (summary only) | next safe action

4. A usage limit may interrupt work without a final update. Silence alone never transfers ownership. Resume when the owner explicitly releases the task or the user confirms the previous session stopped and requests takeover. Check the latest issue, PR, remote commit and available local changes again. Record the transfer in the issue and recheck for competing claims. A returning session must check ownership before writing or pushing again.
5. Continue from the verified task commit on a new branch. Preserve unpublished work in place. If needed, inspect it read-only and port only reviewed, relevant, non-private changes. If the checkpoint is missing or conflicts with local work, resolve the gap before proceeding. Recheck unfinished tests and external operations before retrying. Never infer permission to merge, deploy or modify live records from a handoff. Original handles integration and deployment unless the user reassigns them.

### Resuming after an interruption

- In your own checkout inspect `git status --short --branch`, `git diff --stat`, `git diff --cached --stat` and recent commits. Fetch without changing working files. In another account's checkout use read-only inspection only. Never pull over unfinished work.
- Compare the user's goal, the latest handoff, Git history, working files and test results. GitHub cannot show unpublished edits or private conversations. If several next steps remain plausible, ask for the missing detail. Preserve verified progress.
- In each checkpoint include the goal, branch and base, changed files, completed and pending work, test results, blockers, deployment state and exact next safe action. Mark unverified results explicitly. Keep private details, chat logs, credentials and proprietary material out of shared notes. Never deploy to synchronize accounts.
- For a review-only transfer, name the recipient and scope in the issue. The recipient checks the current branch SHA against the checkpoint, posts their account label and findings, and explicitly returns the task. If the SHA or owner changed, stop and reconcile. Review gives no permission to edit or merge.

## Product boundaries

- V1 (`TeachToday.html` and its existing teacher/student/presenter flow) is the active product.
- Preserve V1's visual design and working routes.
- `/v2/` is paused reference material. Do not route users to it or extend it unless the user explicitly reactivates it.
- Slides and presentation mode are the current product priority after the privacy rollout is safely completed.
- Do not move or rename runtime files without auditing GitHub Pages paths, Firebase references, service-worker caches, and links.

## Student privacy and uploads

- Treat rosters, student identifiers, assessment results, notes, exports, screenshots, PDFs, and spreadsheets containing student information as private educational records.
- Never commit private student data, Firebase exports, credentials, tokens, or unredacted roster files to Git or GitHub.
- Use first name plus last initial for teacher-facing recognition when practical. Keep permanent student IDs private and separate from display names.
- Put any local private source files under `private-input/`; Git ignores its contents except for its instructions file.
- A chat attachment is temporary input, not permission to publish it. Extract only what the requested task requires, write only the minimum necessary data to the authorized private store, and do not copy the source into tracked repository paths.
- Before bulk importing or migrating student records, preview the mapping/counts, preserve the original data, and obtain explicit user confirmation for any destructive or irreversible step.
- Do not claim FERPA compliance as a legal conclusion. Describe the safeguards implemented and flag remaining operational duties.

## Updating shared memory

After every material change:

1. Update `HANDOFF.md` with what changed, current deployment/migration status, and the exact next step.
2. Add a concise entry to `docs/CHANGELOG.md`.
3. Add or revise `docs/DECISIONS.md` only when a durable product, architecture, privacy, or workflow decision changes.
4. Commit these documentation updates with the related code and push them so other computers/accounts receive the same state.

Do not place secrets or student-identifying information in any memory document.

## Git and deployment safety

- Pull/fetch before starting work on a different computer or account.
- Use small, reviewable commits. Never force-push or rewrite shared history without explicit authorization and a verified backup.
- GitHub Pages publication and Firebase rules deployment are separate operations.
- For the current privacy rollout: publish application code, run and verify the signed-in legacy ownership migration, and only then deploy strict Firebase rules.

## Fast recovery rule

When the teacher reports missing or conflicting Teach Today data, use the lowest-token recovery path first:

1. Stop writes: tell the teacher not to press Upload / merge, Restore backup, sign out, clear app data, or continue editing on another device.
2. Ask for the downloaded `teach-today-cloud-recovery-*.json` checkpoint from **Records -> Cloud backup timeline**, preferably the newest checkpoint from before the loss. A dated local-folder `teach-today-backup-*.json` is the second choice.
3. Do not begin by scanning every Firebase revision when either file is available. The checkpoint is a complete self-contained recovery package.
4. Before any cloud write, preserve the current Firebase main payload as a new immutable recovery revision and verify that the live pointer has not changed.
5. Compare by stable group, lesson, student, and record IDs; preview counts; then perform an additive merge only. Never restore an older whole-app snapshot over newer valid records, delete unmatched data, or overwrite an existing revision.
6. If no downloaded file exists, use the app's Cloud backup timeline date/time to retrieve that specific immutable revision directly. Search broadly only when the selected revision is unavailable or corrupt.

Recommended teacher prompt: `Teach Today recovery. Use the attached checkpoint from [date and time] as the last known good copy. Preserve the current Firebase copy first. Perform an additive recovery only. Do not delete or overwrite newer valid records.`
