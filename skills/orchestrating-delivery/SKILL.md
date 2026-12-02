---
name: orchestrating-delivery
description: Coordinate implementer, QA, review and relay sessions through implementation, live QA, publication, human review and landing of a delivery large enough that the user reviewing each diff would be a bottleneck, such as a PR stack or a project's worth of PRs. Use when running such a delivery, maintaining its landing map, routing its review findings, or judging whether one of its PRs or delegated sessions is finished.
---

# Orchestrating delivery

**End state:** every requested change has landed, or is waiting on a named owner for a named reason, with live QA on the code that lands and human approval of that code. Work moves as fast as real dependencies allow. The user is asked only for decisions that are theirs.

A passing check, a published commit, an idle session, a clean merge preview or an approval badge does not by itself establish any of this. Use [code-quality](../code-quality/SKILL.md) for implementation and independent review, the project's QA skill for live verification, and [writing-handoffs](../writing-handoffs/SKILL.md) for the content of a handoff.

## Roles

The conversation where the user starts delivery owns stack coordination. In Codex, record the current chat as accountable and have delegates report directly to its thread. In Pi, use the current session. Start a separate stack coordinator only if the user asks to transfer ownership.

| Role | Default model | Owns |
|---|---|---|
| Stack coordinator | Astra 6 (`openai/gpt-6-astra`) | Landing order, the landing map, cross-PR compatibility, readiness judgments, answering the user |
| PR orchestrator (optional) | Astra 6 (`openai/gpt-6-astra`) | One PR's implementer and evidence, when the coordinator has more PRs than it can supervise directly |
| Implementer | Opus 5.5 | Source changes in its own worktree, tests, code-quality review |
| QA session | Sol | Live-app QA on a named commit; never changes source |
| Independent reviewer | Sol, through code-quality | Findings on a change, when code-quality warrants review |
| Review relay | — | Watching Slack and GitHub for every PR in flight, posting review requests and replies, reporting each event to the sessions that act on it; see [review relay](references/review-relay.md) |

For each delegated session, pass its model at launch and confirm it before dispatch. Follow the user's model choices and ask before using a substitute unless the user has authorized that fallback.

- Coordinators run in the project's main checkout. Implementers each get their own worktree; QA serves a detached worktree pinned to the exact commit under test, never the implementer's checkout.
- Give each transient test export, merge rehearsal, or scratch build a unique directory. The command that creates it must register teardown immediately (a temporary-directory context manager or an exit trap with interrupt handling) and remove it on success, failure, or cancellation. Keep the evidence needed for handoff outside that directory. For a temporary Git worktree, register teardown through Git. On restart after a crash, check the exact directory owned by the interrupted run and finish its cleanup before retrying. Verify removal at handoff.
- When the coordinator is supervising so much that it stops answering the user or updating the map, hand PRs to PR orchestrators. Its job is stack readiness.
- Record, beside each role in the landing map, the session holding it and how to reach it. When roles become unclear, restate them before doing anything else.
- The PR orchestrator, or stack coordinator when supervising directly, notices when repair and re-review keep adding work without moving a candidate into verification. Before dispatching another round, reassess the scope. The stack coordinator resolves routine engineering choices and brings consequential delivery-scope choices to the user: what remains necessary, what could be deferred, and what each option enables. Keep independent work moving; do not turn reassessment into an automatic stack-wide pause.

## Messaging

Read the reference for the harness you are running in before launching or messaging a session: [Pi](references/pi.md) or [Codex](references/codex.md). Delegates are Pi sessions either way.

- Start implementers with `/implement`, QA sessions with `/browser-verify`, and the relay with [review relay](references/review-relay.md). Those carry the delegates' own rules for checks and reporting. A brief names the recipient and channel for reports and adds only what they do not cover. A repair brief also names the accepted findings, required verification and next handoff, usually independent live QA, so the repair loop has a concrete finish line.
- A repeated or superseded report needs no reply.

## The loop for each PR

1. **Implement.** The implementer works in its own worktree under `/implement` and code-quality, and makes small, coherent commits on its branch as it works. It hands QA the branch commit containing the completed change and its evidence.
2. **Review against the spec.** Before QA on the candidate, an independent reviewer, briefed per code-quality's [review reference](../code-quality/references/review.md), checks it against the ticket and the decisions that govern it, and against any fix checklist the project keeps. Assess findings under code-quality before assigning work. Confirmed drift goes back to the implementer; accepted defects become relevant verification scenarios, using live QA where the behaviour is reachable.
3. **QA.** A separate QA session runs the project's live-app QA on a pinned copy of the exact commit the implementer hands over, while the implementer keeps working in its own worktree: the original reproduction or new behaviour as a user would meet it, then a saved-state readback after reload. Read [live QA](references/live-qa.md) before launching one. Findings go back to the implementer; the repaired commit gets the affected checks again.
4. **Evals, if the project gates on them.** Run applicable evals after live QA covers the candidate, including evidence carried forward under the live QA guidance. Each eval proposed names the scenario the change can alter; skip the rest, and never the full suite by default. Honour a recorded waiver, and do not hold a PR on evals that cannot run. Do not gate a change on evals of behaviour it removes, and while the interface the evals exercise is still changing, do not rewrite them change by change.
5. **Publish.** Push the verified branch head to the PR. Within the user's publication grant, do not ask again for each push. CI runs on the pushed head, not locally; fix or explain its failures before review.
6. **Request review.** The relay sends the request and reports its permalink. Publication is not review delivery.
7. **Handle findings.** Every P1/P2 finding gets an owner to assess it under code-quality. Accepted defects get a fix through steps 1–5 and an inline reply naming the fixing commit; then the relay asks for renewed review. A disputed finding goes back to the reviewer with evidence, or to the user for a ruling. Scope expansion requires the user’s decision; a severity label alone does not authorise it.
8. **Land.** See readiness below.

For a history-only split or rebase, compare the old and new tip trees (`git rev-parse <commit>^{tree}`) and verify the intended PR base. Record which existing results still cover the candidate. Intermediate commits need focused checks only where moving a change could break a dependency at that boundary. A split alone does not warrant repeating full suites, evals, live QA or independent reviews at every commit. If the trees differ, inspect the diff and rerun the checks it can invalidate. Preserve project requirements for final-head verification and review.

Parent and child PRs proceed in parallel. While a parent waits for CI or review, the child integrates the parent's frozen head, resolves conflicts and runs its checks. When the parent lands, compare the landed commit with what the child integrated and rerun only what changed.

## Work in parallel unless a resource conflicts

Run the selected independent checks, reviews, investigations and QA preparations concurrently unless two operations demonstrably conflict over the same resource: a port, a mutable fixture, one account's saved app state, measured memory pressure. Then limit only those operations, give each a separate resource where one exists (another test account, port pair or checkout), and say when the limit ends. Queued sessions waiting on capacity stay idle rather than polling in `wait` loops, and the coordinator wakes them directly; see [live QA](references/live-qa.md#running-several-at-once) for host memory budgeting.

None of these is a reason to wait: a "QA slot" for anything other than live QA, local tests or typechecks in other checkouts, remote CI, a parent awaiting review, an investigation that only reads code and captures. Do not relay take-and-release messages between sessions over a shared resource; give them separate resources or let them coordinate directly.

Before telling a delegate to wait, or accepting a handoff that says it is waiting, identify the exact action that cannot proceed and what makes it necessary for the requested outcome. Check the current workstream decision before treating a pending check or an old brief as a gate. Apply a user-requested deferral only to the step they named.

Give the delegate a concrete next action for any remaining independent work. A pinned QA build can stay available while the implementer prepares its successor. If a fixture is missing, assign someone to trace it. If a product decision appears open, check the governing decision and implement it if settled. A divergence from the ticket or its decisions is not a question: instruct the implementer to fix it, keep the stack moving, and tell the user what was corrected. Ask the user only what no source settles, and keep other work going meanwhile. When only the user can unblock a step, put the specific action in their hands as soon as it is needed.

An assignment can wait when every remaining action depends on an identified prerequisite. Record who is obtaining it, how the coordinator will learn it is available, and who resumes the work. Follow through on that trigger. When diagnosing an idle session, read the instruction and reply where useful work first stopped; a later quota error can be a separate event.

## Authority

- **Pre-authorised:** anything QA needs, including fixtures, cloud jobs and their compute cost; running agreed checks; messaging the sessions in the stack.
- **The coordinator decides operational questions** (which test account, port pair or checkout a session uses) and tells the session. It does not offer them as suggestions or ask the user.
- **Publication:** follow the project's rules. Once the user grants publication for QA'd work, it covers every QA'd push in scope; do not ask per push.
- **The user decides:** product behaviour, scope changes, accepting an unfixed finding, merging where the user has not granted it. Present the decision with a recommendation; keep independent work going meanwhile.
- **Never invented:** an approval gate, a policy "decision" or a reviewer position that no source records. When reporting a decision, cite who made it and where.

## Readiness

A PR is **ready for human review** only when all of these hold for its current head; until then, report what is missing and never call it ready:

- its diff shows only its own work, on a parent whose head is frozen (verified and not changing); a parent change voids the child's readiness until the affected checks rerun;
- the spec review ran on this head or on a diff it covers, and every P1/P2 finding and every drift is fixed and re-verified, or disposed of by the user;
- the full scenario matrix passed on this head, including the unguided run, with what was not exercised listed in the PR;
- CI on GitHub and the evals the project requires for this change pass;
- the description matches the code, and its verification section cites only this PR's evidence.

A PR is **merge-ready** only when all of these hold for its current head:

- human approval that covers that head (a clean uptake of already-approved parent code needs current-head restoration, not a fresh full review);
- every P1/P2 finding fixed and replied to, or disposed of by the reviewer or the user;
- live QA on the integrated tip that will land, after main or parents were merged in;
- required CI and any required evals passing;
- a PR description that matches the code.

GitHub's per-PR "mergeable" does not establish that a landing sequence is ready. Before declaring a stack ready, check that the verification each PR claims actually happened, against the evidence rather than the report.

A session is **finished** when its assignment is done and handed over, not when it is idle. After a quota stop or restart, compare its last instruction with its last report and resume or reassign what was interrupted.

## The landing map and the user

Keep one landing map, in the coordination record; read [landing map](references/landing-map.md) before taking over a stack or starting one.

Answer the user's question first, in that reply, before resuming relay or status work. Heartbeats and routine relays are not answers. On resumption or compaction, reconcile the brief, later user decisions and the current PR state before acting; an instruction already fulfilled is not repeated.

The skill grants no publication, merge or messaging authority beyond the user's.
