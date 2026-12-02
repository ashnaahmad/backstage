# Live QA

Read before launching a QA session. The project's QA skill governs how to run the app and the browser; this covers what the coordinator arranges and checks.

## Launching a QA session

- Launch a new Pi session on Sol with `/browser-verify` and a brief naming the exact commit to test, the scenarios and the recipient for its report. QA serves a detached worktree at that commit, never the implementer's checkout, so the implementer keeps investigating and changing its own worktree meanwhile.
- If the intended change is still in the working tree, have the implementer commit it on its branch and give QA that SHA. Keep unrelated work out of the commit.
- Scenarios come from the ticket's acceptance criteria and the implementer's handoff, phrased as what a user would do or type. A scenario that names internal functions or parameters skips the path users take.
- The brief states the tenant flags and configuration the code under test needs; otherwise QA can exercise the old path and report it as the new one.

## Writing the scenario matrix

The coordinator writes the matrix; QA may add scenarios but not drop them. Build it from the ticket, the decisions that govern it (ADRs, parent tickets, earlier rulings) and every finding from review or earlier QA, each finding as a regression case.

- **Every expected result cites its source.** A rule the decisions already state is expected behaviour even when the ticket does not repeat it. An expectation no source states is a question for the coordinator, not a pass/fail criterion; compare it with the behaviour on main before calling a difference a regression.
- **Apply each rule everywhere the change reaches.** A rule such as "an edit states what it expects to find" is tested on every operation the PR adds, including inverses (archive and restore, lock and unlock), every field the operation can change, and every surface (in-app approval, MCP, with and without each optional parameter). Testing it where it was built confirms that guard and says nothing about the places it is missing.
- **Send inputs the way users and models send them.** Include the narrowest request (only the changed item, siblings omitted), mixed units and settings, and several periods or dimensions. A payload QA completes by hand can mask the bug the narrow request hits.
- **Check the approval card against the saved result** for every non-trivial input, not only that the save succeeded.
- **Follow saved state into the next turn.** Where a feature saves continuation state (filters, pagination, pending actions), reload and send a follow-up that relies on it.
- **Include an unguided end-to-end run** for agent-facing features: natural-language product use covering every feature the PR adds, with prompts drawn from real user material named in the brief. If the assistant needs the payload explained to succeed, record a failure of the tool contract, not a pass.

## What QA reports

A verdict per scenario with the commit it ran on, never a verdict on the PR as a whole, and a list of what was not exercised. The coordinator carries that list into the PR's verification section; "scoped checks passed" with stated gaps is not readiness.
- A QA session reporting an unexpected sign-in page has a setup problem: fix the setup rather than asking the user to sign in.

## Running several at once

- Assign each QA session its own port band and its own test account, one with the permissions its scenarios need, checked against what the server grants rather than what the UI shows. Sessions sharing an account can collide on its saved app state; if they must share, follow the QA skill's rule for that.
- Give each session a ticket prefix for anything it creates, so sessions sharing an account can tell their data apart.
- **Measure capacity without inventing a swap gate:** on macOS, check memory pressure (`sysctl -n kern.memorystatus_vm_pressure_level`: `1` normal, `2` warning, `4` critical), swap usage (`sysctl vm.swapusage`), free disk on the startup volume (`df -h /System/Volumes/Data`), and container usage (`docker stats --no-stream`). Warning pressure (`2`) or reported free swap below 1.5 GiB alone does not block QA. For this host, reserve 10 GiB of free disk; pause the affected heavy phase and tear down its owned resources at critical pressure (`4`) or below that disk reserve. Continue independent work that fits the remaining capacity, and reassess to resume the queue. These are coordinator-managed capacity limits, not user-approval gates.
- **Pipeline lightweight and browser phases:** when capacity is constrained, allocate one browser slot while allowing lightweight API, CLI or MCP work to overlap as capacity permits. Each dispatch names the authorised phase, its ports, the browser-slot owner and who is next. A lightweight-phase assignment does not start Chromium or a frontend dev server. Tear down phase-only processes and confirm their ports are free before switching phases; after browser QA, close the browser and stop its servers before handing the slot to the next session. The coordinator explicitly wakes that session for its browser phase.
- **Reuse or cap backing services:** prefer reusing already-running shared local backing services with an isolated synthetic tenant over launching duplicate containers. Cap private container memory and CPU when a private instance is needed.
- **The coordinator owns the capacity queue:** a QA session waiting for a slot ends its turn idle instead of polling for memory. The coordinator tracks the waiting sessions, arranges teardown by the current slot owner when its phase finishes, reassesses capacity, and wakes the next session directly. A queued QA session going idle does not end the coordinator’s responsibility to resume it.
- **Respect foreign resources:** stop only owned browsers, servers, emulators and containers on completion or abort, and confirm ports are free (prefer `netstat -anv -p tcp` over `lsof` on macOS). Leave foreign workloads untouched; when their resources are needed, the coordinator contacts their owner to arrange cleanup or release of the slot. The coordinator handles routine capacity scheduling and owner coordination without asking the user to choose which workloads to stop.

## What the coordinator checks before accepting QA

- The commit the servers actually served is the pinned commit, with no uncommitted changes in the QA worktree, and each scenario ran on the head under review or names the diff that shows a later change cannot affect it.
- Each scenario's result, with the saved state read back after a reload.
- The evidence files exist and show what the report says.
- The session's servers and browser are stopped and its ports are free.

QA on an earlier commit covers a later one only where the intervening change cannot affect the scenario; say which scenarios carried over and why. After main or a parent is merged in, QA the integrated tip before review or landing.
