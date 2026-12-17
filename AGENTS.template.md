<!--
Template — copy this file to AGENTS.md in a new repository, then:
  1. Replace every {{PLACEHOLDER}}.
  2. Delete the sections that do not apply (4, 5, 7, 10, and the per-language parts of 8).
  3. Keep sections 3, 9, 12, 14, 15, 16, and 17 as written; they are the load-bearing rules.
-->

# AGENTS.md — {{PROJECT}}

> Operating manual for every agent working in this workspace. Read it before changing code.
>
> `PLAN.md` defines what we are building and in what order. `PROGRESS.md` records where we
> are. `notes/` holds the evidence. This file defines how we work.
>
> **Status:** {{STATUS — e.g. "Phase 0 scaffold complete locally; implementation not started"}}

---

## 1. Mission

**{{PROJECT}}** is {{ONE SENTENCE: what it is}}.

It exists to answer concrete questions or deliver a concrete capability:

- {{Capability or question 1}}
- {{Capability or question 2}}
- {{Capability or question 3}}

Success means a fresh checkout can run:

```bash
{{BOOTSTRAP_COMMAND}}
{{VERIFY_COMMAND}}
```

and produce {{the expected result, in one sentence}} with no manual step.

**Non-goals**

- {{Explicitly out of scope, so nobody builds it "just in case"}}
- {{...}}

---

## 2. Active workspace

| Path | Role | Rule |
|---|---|---|
| `{{src/}}` | Application code | The only place implementation changes |
| `PLAN.md` | Scope, architecture, pins, phases, exit gates | Source of truth for *what* and *why* |
| `PROGRESS.md` | Current phase, decisions, debt, risks, next action | Source of truth for *where* |
| `notes/` | Evidence log: commands, outputs, debugging | Append-only; never rewrite old notes |
| `understanding/` | Explanatory notes, tool rationale, walkthroughs | Explanatory only; defer to `PLAN.md` and `PROGRESS.md` |
| `AGENTS.md` | Working rules | This file |

Anything else at the workspace root is **out of scope and read-only** unless the user says
otherwise: reference checkouts, prototypes, abandoned scaffolds. Do not modify, delete, or
copy from them without an explicit request.

{{IF the workspace root is not a git repository, say so here and name the subdirectory that
is. Never initialize a repository at the workspace root.}}

---

## 3. Source-of-truth order

1. **`PLAN.md`** — target architecture, version pins, phase order, acceptance gates.
2. **`PROGRESS.md`** — current state, decisions taken, open risks, next action.
3. **`notes/`** — evidence for claims made in the two documents above.
4. **This file** — conventions and guardrails.

Rules:

- If code and `PLAN.md` disagree, the code is wrong until the plan is formally changed.
- If `PLAN.md` and `PROGRESS.md` disagree, stop and record the conflict in `PROGRESS.md`;
  do not guess.
- Do not duplicate large sections between documents. Link instead.
- Never claim a command passed without pasting the command and its result into a note.

---

## 4. Repository and release policy

{{Describe who owns the remote and whether upstream code is involved. Keep this section if
the project was derived from, forked from, or inspired by another repository; delete it if
the history is entirely original.}}

**Do not push to a remote you do not control.**

Before any public release, choose one path and record it in `PROGRESS.md`:

1. **Fork with attribution** — publish as a fork, keep upstream history, and state clearly
   what we changed.
2. **Original implementation** — replace derived code with original work and start a fresh
   history.

Never present upstream code or commit history as original work. Before every push, run
`git remote -v` and confirm the destination.

Commit rules:

- Do not commit, amend, tag, or push unless the user explicitly asks.
- Keep commits atomic: one logical change per commit.
- Never commit `.env`, credentials, build output, caches, virtual environments, or data.
- Never rewrite `main` or force-push.
- If a commit fails a hook or test, fix the cause in a new commit; do not bypass the check.

---

## 5. Baseline facts

{{Record what actually exists today, audited with commands rather than remembered. Delete
this section once the project is greenfield and there is no inherited state.}}

- Current branch, commit count, and last commit date: {{...}}
- What the current code actually does (data flow, request flow, or job flow): {{...}}
- Known defects, dead ends, and stale documentation: {{...}}
- Version pins in effect, and where each is declared: {{...}}

State plainly which documents are unreliable. If a README references files that do not
exist, trust the filesystem and the commit tree, not the prose.

---

## 6. Target architecture — principles

Pin exact versions in `PLAN.md`; the principles below are not negotiable.

```text
{{ASCII DIAGRAM OF THE TARGET SYSTEM: inputs, processing, storage, serving}}
```

1. **{{One deployment / one network / one cluster.}}** Every service is reachable by name.
2. **{{One canonical store.}}** No parallel storage layout, no dead-end branch.
3. **{{One model of the data or domain.}}** Do not build two independent pipelines for the
   same outcome.
4. **{{Typed contracts at every boundary.}}** Explicit schemas; validation at ingress.
5. **{{Idempotent by construction.}}** Every curated write is replay-safe.
6. **{{Orchestration owns scheduled work.}}** Long-running services are not DAG tasks.
7. **Test every boundary.** A phase is not done because a process starts; it is done when
   its contract test passes.

If a task cannot fit these principles, stop and raise it. Do not add a parallel path to
avoid fixing the current one.

---

## 7. Domain rules

{{Replace with the rules specific to this project — data semantics, business invariants,
regulatory constraints. Keep them testable. Delete the examples below if they do not apply.}}

- **Identity.** {{How is an entity keyed? State the deterministic rule and forbid
  collision-prone shortcuts.}}
- **Time.** {{Which timezone and format is canonical at each layer? Never mix naive and
  aware timestamps.}}
- **Money and measures.** {{Precision, rounding, and which values must never be summed.}}
- **Reference data.** {{Which lookup tables are versioned, and how unknown values are
  handled.}}
- **Missing or malformed input.** {{Quarantine, reject, or default — and where the count is
  exposed.}}

---

## 8. Engineering conventions

### 8.1 Language and tooling

- **Runtime:** {{language and version}}. Managed exclusively with {{package manager}}.
- `{{manifest}}` plus `{{lockfile}}` are committed. Do not add a second dependency path.
- **Package layout:** `{{src/...}}`. New logic goes into the package, not into scripts.
- Type hints on public functions. No untyped escape hatches unless the boundary is genuinely
  untyped.
- Lint and format with {{linter}}. Line length {{N}}.

{{Add a short subsection per language actually used, covering the idioms that matter for
this codebase. Delete the ones that do not apply.}}

### 8.2 Tests

- Naming: `tests/unit/`, `tests/contract/`, `tests/integration/`.
- Unit tests are deterministic: no network, no containers, no clock dependence.
- Small committed fixtures only. Never download test data at runtime.
- Integration and contract tests must pass from a clean state, not only on a warm machine.

### 8.3 Configuration

- Configuration comes from environment variables with development-safe defaults in
  `.env.example`. Secrets never appear in committed files.
- Parse configuration once at startup and validate it; missing keys fail fast.
- No credentials in source, config files, notebooks, or tests.

---

## 9. Testing and evidence

Test-driven development is mandatory.

1. Write the failing test first.
2. Run it and record the failure.
3. Implement the smallest change that passes.
4. Refactor with the test green.
5. Record the final command and result in the phase note.

| Layer | Location | Requirements |
|---|---|---|
| Unit | `tests/unit/` | No containers, no network, deterministic |
| Integration | `tests/integration/` | Marked, requires the running stack |
| Contract | `tests/contract/` | Asserts infrastructure, config, and asset invariants |
| End-to-end | `{{where}}` | Exercises the documented user path |

Rules:

- Every bug fix starts with a regression test that fails for the right reason.
- No skipped tests, weakened assertions, or deleted tests to make a build pass.
- A claim of "working" requires a command and output in `notes/`.
- A gate passes from a clean state, not from the developer's current state.

---

## 10. Data and recovery

{{Keep for data, storage, or stateful systems; delete otherwise.}}

- Every run emits counts for read, written, rejected, and deduplicated records.
- A bad record must not disappear silently: quarantine it and expose the count.
- Replay drill: reprocess the same input twice and prove the output does not change.
- Restart drill: stop a process mid-run, restart it, and prove recovery from the checkpoint.
- Freshness is measured and exposed, never assumed.

---

## 11. Security

- Never commit credentials, private keys, tokens, or connection strings with passwords.
- Use `.env.example` with placeholders and environment interpolation in deployment files.
- Do not print secrets in logs, test output, or notes.
- Local development credentials are still credentials: use unique values per service.
- If a committed secret is found anywhere in the workspace, stop and report it. Do not copy
  it, and do not rewrite history to remove it without explicit approval.

---

## 12. Notes and progress protocol

After every meaningful unit of work:

1. Write `notes/YYYY-MM-DD-<topic>.md` with the exact commands, exit codes, key output, and
   links to changed files.
2. Redact secrets and irrelevant personal paths.
3. Update the index in `notes/README.md`.
4. Update `PROGRESS.md` in the same turn: phase status, decisions, risks, next action.

Debugging gets its own note when an investigation takes more than one attempt: symptom,
hypotheses, checks, root cause, fix, regression test, prevention. Keep failed attempts; they
are evidence.

Never rewrite or delete an old note. Supersede it and link back.

### 12.1 Phase task log

Every phase keeps a written task log, and the log outlives the phase.

- **Keep the list.** The checklist you use to track work during a phase is part of the phase
  record. Do not discard it when the phase closes.
- **Store it in the phase note.** The checklist lives at the top of
  `notes/YYYY-MM-DD-<phase>-<slug>.md`, one line per task with its final state.
- **Explain every task.** Each task gets its own subsection below the checklist, with exactly
  these three parts:

  ```markdown
  ### <task name>

  **What it is** — the mechanism or artifact, in one or two sentences, without assuming the
  reader already knows why it exists.

  **Why we did it** — the problem it solves, and what we rejected instead.

  **What we implemented** — the files added or changed, the command that proves it, and the
  result. Link paths; do not paste whole files.
  ```

- **Explain tasks that failed or changed.** If a task was dropped, replaced, or turned out to
  be the wrong approach, keep it in the list and say so. The reasoning is the value.
- **Do not rewrite history.** When a later phase changes a decision recorded here, append a
  correction and link forward to the superseding note.
- **Keep the shape consistent.** Same headings, same order as the checklist, so a phase can
  be read as a sequence of decisions rather than a pile of commands.

---

## 13. Command contract

These commands are the supported interface. Keep them working and keep them documented.

| Command | Purpose |
|---|---|
| `{{make up}}` | Start the local environment |
| `{{make down}}` | Stop without deleting state |
| `{{make reset}}` | Stop and delete local state |
| `{{make seed}}` | Fetch or generate sample input |
| `{{make run}}` | Execute the main pipeline or build |
| `{{make test}}` | Unit tests |
| `{{make test-integration}}` | Tests against the running stack |
| `{{make verify}}` | Lint, unit tests, config validation |

Direct commands invoked by the tooling and CI:

```bash
{{lint_command}}
{{unit_test_command}}
{{config_validation_command}}
```

---

## 14. Definition of done

A change is done only when all of these are true:

- [ ] The failing test was written first and now passes.
- [ ] Lint and the unit test suite pass locally.
- [ ] Infrastructure or config validation passes for the touched components.
- [ ] Integration or contract tests pass when infrastructure is involved.
- [ ] No secret, generated artifact, cache, or downloaded dataset is staged.
- [ ] `PLAN.md` and `PROGRESS.md` reflect reality.
- [ ] A note records the commands and evidence.
- [ ] No unrelated refactor was mixed into the change.

A phase is done only when its exit gate in `PLAN.md` passes from a clean environment.

---

## 15. Decisions and change control

- Every architectural decision gets a row in `PROGRESS.md` (decision log): date, decision,
  alternatives, reason, affected phase.
- Changing a version pin requires a decision-log entry and re-running the gate that depends
  on it.
- Adding a dependency requires a stated need and a check that the standard library or an
  existing dependency cannot do the job.
- Adding a second way to ingest, store, transform, or serve data is a scope change, not a
  refactor. It requires explicit approval.
- When a fix fails twice, stop and write a debug note before trying a third approach.

---

## 16. Agent behavior

- Read `PLAN.md` and `PROGRESS.md` before touching code. If either is missing, stop and ask;
  do not invent scope.
- Inspect the actual files before proposing changes. READMEs, diagrams, and comments may be
  stale.
- Plan multi-step work before editing. Mark progress in `PROGRESS.md`, not in chat alone.
- Make the smallest change that satisfies the phase. Do not mix cleanup, renames, and
  features in one step.
- Use Context7 or official documentation for library and version questions. Do not rely on
  memory for API details.
- Prefer deletion of dead code over keeping two paths "just in case".
- Do not create a second pipeline, storage layout, or orchestration path to avoid fixing the
  first.
- Do not run destructive git commands, delete volumes, or rewrite history without explicit
  approval.
- Do not start implementation merely because a plan exists. Wait for the user's go-ahead.
- When blocked, ask one precise question with a recommended default. Do not guess silently.
- Never fabricate test results, query outputs, or version compatibility. Verify or say it is
  unverified.
- Report failures plainly, including what was attempted and what remains broken.

---

## 17. Deliverable documentation

Delivered artifacts must stand on their own. In the project README, user-facing docs, code
comments, commit messages, and pull-request text:

- Do not mention project status, phase progress, or roadmap state.
- Do not link or refer to `PLAN.md`, `PROGRESS.md`, or `understanding/`.

Those files are internal working records. Keep them updated per §12 and §15, but never cite
them in what ships. Describe the system as it is: what it does, how to run it, and what it
guarantees. Future work belongs in the internal documents, not in the deliverable.
