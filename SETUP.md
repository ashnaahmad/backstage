# Portable setup

Global Pi setup, assessed on 26 October 2026. A fresh-computer/account rehearsal remains outstanding. See [migration requirements](REQUIREMENTS.md) for external dependencies, observed versions and optional features.

## GPT-6.2 models

Refresh the built-in catalog with `pi update --models`.
Pi 1.5.2 supports `openai/gpt-6.2-astra` and
`openai/gpt-6.2-sol` through the existing ChatGPT login.
The enabled picker uses GPT-6 Astra and GPT-6.2 Sol.
The OpenAI quality reviewer remains on Sol 6.2; the default
Claude implementer remains unchanged. GPT-6 Astra uses the
catalog context window (272K); the overrides below apply
to the named models only.
Both 6.2 models completed a short authenticated request on
17 November 2026, and the interactive picker exposed both.
The tracked [model settings](.pi/models.json) set both 6.2
context windows to 1,050,000 tokens. The same override is
kept for [GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol)
sessions without changing their selected model, and for
[GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), whose
documented window is also 1,050,000 (the generated catalog lists 272,000). Install them after
cloning, including when using Pi outside this checkout:

```sh
node scripts/install-model-settings.mjs
```

Pi reads model settings from its global agent directory,
not the checkout's `.pi/models.json`. The installer merges
the tracked values into `~/.pi/agent/models.json`, preserving
other providers and per-model settings. Pass an agent directory
as its argument for a nonstandard installation. It does not
copy credentials or change the generated model catalog.

Existing sessions retain their selected model. When idle,
use `/model` to select the new model and verify the footer.
An in-memory cycling scope can survive `/reload`; use
`/scoped-models` to update it. Check older checkouts for
local `.pi/settings.json` overrides before relying on the
global selection. Do not interrupt active turns or drafts.
To refresh context metadata in a running session, wait for it
to become idle with an empty input, open `/model`, wait for
"Model catalogs refreshed", then select the same model with
Enter. This refreshes the selected model without restarting
the session or reloading extensions. A direct `/model <id>`
can reuse cached metadata. Verify the footer shows `1.1M`
(Pi's rounded display of 1,050,000).

[Official migration guidance](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-astra)
requires Responses for tools and supported reasoning
levels. Preserve conversation prefixes when continuing:
editing earlier instructions or downgrading models can
discard retained reasoning. Do not rewrite saved sessions
to install new guidance.

## Restore the workspace

Clone `https://github.com/ashnaahmad/backstage.git` into a dedicated directory and run these commands from its root. Install Git, Python 3 for the probes, and Node.js >=22.19.0 with npm. The current machine uses Node 25.3.0, Pi 1.5.2 and Claude Code 2.1.304.

```sh
npm install -g @earendil-works/pi-coding-agent@1.5.2
```

Install Claude Code using its supported installer and sign in with the account intended for the new computer. Claude login is separate from Pi's GPT login. Run Pi in this checkout and use its login flow for the intended ChatGPT subscription. Verify available models and account entitlements for your accounts; the sample model selection is configurable.

Install the pinned packages globally (omit `-l`):

```sh
pi install npm:pi-claude-bridge@0.12.0
pi install npm:@tmustier/pi-files-widget@0.2.1
pi install npm:pi-studio@0.11.1
pi install npm:pi-markdown-preview@0.24.0
pi install npm:pi-secrets@0.1.1
brew install bat git-delta glow pandoc hunk neovim
scripts/install-markdown-editor.sh
```

Claude bridge 0.12.0 requires Pi 1.5.1 or newer. It registers
Fable 5.2 with 1M context.

Fable 5.2 defaults to low thinking through `modelThinkingLevels` in [.pi/settings.json](.pi/settings.json). Existing sessions retain their saved level; use `/thinking` to change it.

Install Chrome or another renderer-supported Chromium browser for image previews. PDF/LaTeX and Studio's optional Quarto/REPL dependencies are outside the current setup. Restart Pi or `/reload`; accept project trust only after reviewing the checkout.

In `~/.pi/agent/settings.json`, preserve unrelated settings and add the absolute paths of this checkout's `pi/extensions/code-quality.ts`, `pi/extensions/quality-feedback.ts`, `pi/extensions/diff-pane.ts`, `pi/extensions/idle-exit.ts`, `pi/extensions/wait.ts`, `pi/extensions/task-brief.ts`, `pi/extensions/handoff.ts` and `pi/extensions/delivery-guards.ts` to `extensions`, and the directory `skills` to `skills`. Copy the `defaultProvider`, `defaultModel`, `enabledModels` and `modelThinkingLevels` values from [.pi/settings.json](.pi/settings.json). Merge [.pi/claude-bridge.json](.pi/claude-bridge.json) into the global file of the same name. Recompute these paths after moving the checkout. `pi/extensions/` and `skills/` are deliberately not directories Pi discovers on its own: the harness loads once, from this main checkout, in every directory, including other worktrees of this branch (see [testing in a worktree](#testing-harness-changes-in-a-worktree)). Its local npm pins match the global ones.

If migrating an existing agent setup, reconcile its quality hooks and skills with this bundle so the same guidance does not load twice. Back up settings before removing registrations.

Claude Code supports repository `AGENTS.md` directly from v2.1.277. No root `CLAUDE.md` pointer is needed here. Native Claude Code defaults to `CLAUDE.md` instead if one (or `CLAUDE.local.md`) exists in the working directory or an ancestor; check its Project instructions setting in that case. In Pi, the bridge uses Pi-supplied context and excludes native project instruction loading to avoid duplicates. See [Claude Code memory documentation](https://code.claude.com/docs/en/memory#agentsmd).

## Private credential entry

[pi-secrets](https://github.com/liamvinberg/pi-secrets) provides
`request_secret`: a masked prompt outside the chat composer.
Commands receive the value through a named environment variable;
the tool reports only its name and length. `/secrets` lists or
clears held values. Captured secrets live in the Pi process, not
in the portable configuration; enter them again after restarting.

A dummy-token probe on 30 October 2026 passed through Opus 5.5
and Claude bridge 0.9.3: the shell received the expected value,
raw/Base64/URL-encoded tool output was redacted, and none of those
values appeared in the saved Pi transcript. This is accidental
leak protection, not isolation from an agent with shell access.
Use narrowly scoped credentials. Store a credential in AWS only
when that destination and purpose are intended; this extension
itself is not an encrypted remote credential store.

## Mobile terminal

The Pi workspace in a phone browser, at a fixed private URL:
[ttyd](https://github.com/tsl0922/ttyd) on loopback port 7681,
run at login by a macOS LaunchAgent, and published to the tailnet
only through Tailscale Serve on HTTPS port 8443. It shows the
existing tmux session; it is not another Pi. Requires ttyd
(`brew install ttyd`; tested with 1.7.7), Tailscale on the Mac and
phone, and the [tab rows](tmux/pi-tabs.conf) installed. From this
checkout, `install` starts it now and at each login and adds the
Serve route; `status` shows the service and URL; `uninstall` stops
it and removes the LaunchAgent and this Serve route:

```sh
scripts/mobile-terminal.sh install
scripts/mobile-terminal.sh status
scripts/mobile-terminal.sh uninstall
```

`install` takes an optional session name (default `pi-workspace`)
and refuses while port 7681 is in use by something else, or while
Serve port 8443 has another route, a public Funnel, or a
configuration it cannot read. `uninstall` removes the Serve route
only when it is exactly this proxy. macOS refuses a LaunchAgent
access to `~/Documents` ("Operation not permitted"), so `install`
copies the files the service uses (this script,
`scripts/tmux-sidebar.sh`, `scripts/tmux-mobile-select.sh`,
`tmux/mobile.conf`, `mobile/page.js`)
to `~/.local/share/pi-mobile-terminal`, and the LaunchAgent
(`~/Library/LaunchAgents/local.pi-harness.mobile-terminal.plist`)
runs that copy. Rerun `install` from the checkout after changing
them; it replaces the copy only once the new plist is valid, and
`uninstall` deletes it. The LaunchAgent also records the installing
shell's `PATH` and the tmux server its `tmux` reaches. The service
keeps ttyd running and regenerates its page
at each start, writing it and `ttyd.log` to
`~/.local/state/pi-mobile-terminal`. It never starts tmux; without
the session, a connection closes at once. Each phone connection is
a tmux client with its own view of the session (the tab rows'
[view hook](scripts/tmux-view.sh)), which closes when the page
does. Anyone on the tailnet allowed to reach the Mac controls the
terminal; ttyd accepts one connection at a time.

The page is ttyd's own, with a viewport tag (pinch zoom still
works) and [a bar above the terminal](mobile/page.js):

- **Paste field:** iOS offers no Paste in the terminal itself.
  Hold the field to paste, then **Paste** sends one line to the
  active pane, as if typed, without Return, and clears the field.
  It is masked, for credentials such as a pi-secrets prompt;
  **Show** reveals ordinary text. Nothing is stored or sent
  elsewhere. The field holds one line, so pasted line breaks
  (which could act as Return) do not reach the terminal; control
  characters are refused.
- **Text:** shows the active pane's text (its last 1,000 lines of
  history and the screen) as ordinary page text: the terminal itself
  offers no selection on iPhone. Drag sideways to read rows wider
  than the screen; hold on the text to select it, then use the
  menu's Copy, or **Copy** or **Copy as one line**, which removes
  the line breaks and the spaces around them, for a link that Pi or
  another program broke across rows. tmux sends the text only to
  this page, as a clipboard sequence (OSC 52) that the page accepts
  only just after Text is pressed, and does not keep it among its
  paste buffers. **Close** clears it from the page.
- **Sidebar**, **−** and **+:** open or close the Sessions sidebar
  in the window shown, as Ctrl+Q does, and narrow or widen it by
  5 columns until it closes.
- **Focus:** shows only the active pane, or every pane again
  (tmux zoom). Tap a pane to make it active.
- **Sessions**, **Agent** and **Preview:** make the window's
  sidebar, Pi pane, or Markdown editor / diff pane the active
  one, keeping Focus, so with Focus on they switch between full
  screens. Repeated presses do not cycle documents, diffs or agent
  sessions: use the bottom Panels and Windows tabs to choose those.
  Nothing is opened; a missing pane is reported by tmux.
  Sidebar still opens or closes the sidebar itself.
- **Edit**, **Esc** and **Save:** start typing, stop typing and
  save in the Markdown editor pane. They act only when that
  editor is the active pane; otherwise tmux says to tap it first,
  and nothing is typed into Pi.

The buttons send key sequences that tmux maps to commands for the
page's own client, in the window it shows ([tmux/mobile.conf](tmux/mobile.conf),
sourced as each connection attaches). Windows and their layouts
are shared with the desktop: a sidebar, width or Focus change on
the phone appears on a desktop showing the same window. The
sidebar resize hook leaves a focused (zoomed) window alone, so
the phone keyboard opening does not undo Focus; `ccmux sidebar
--toggle` registers ccmux's own hook again, until the next
connection or sidebar button. On a phone-width window, closing the
sidebar gives its columns to the pane beside it, which can leave
another pane very narrow; Focus shows that pane at full width.

### Mobile gcloud login (agent procedure)

Use this when the user asks for phone-only Google Cloud sign-in.
The agent prepares the terminal and supplies the fresh sign-in
link in chat; the user should not have to select a wrapped URL
from terminal output or use the Mac browser. This flow was
confirmed working on a phone on 27 November 2026.

1. Run `scripts/mobile-terminal.sh status` for the current URL
   and service state. Read the installed LaunchAgent arguments
   for its entry session and `PI_MOBILE_TMUX_SOCKET`; use that
   server for tmux commands. Do not reinstall a running service
   just to log in.
2. Inspect the `phone-gcloud` window before reusing it: the pane
   must be an idle shell with no unfinished input or other task.
   Otherwise create a separate plain-shell window in the entry
   session. Keep it to one terminal pane, without Pi, Neovim or
   a sidebar. Do not interrupt another session to obtain a shell.
3. Use the credential type required by the task. For application
   default credentials (ADC), run:

   ```sh
   gcloud auth application-default login \
     --no-launch-browser
   ```

   If the project requires service-account impersonation, add
   `--impersonate-service-account=ACCOUNT` using the account from
   that project's guidance or verified existing configuration.
   Do not guess it or copy it into harness documentation. Send
   the complete command as **one literal line**, then Return;
   the multiline display above is for reading, not mobile paste.
   `gcloud auth login` is a different credential store and is not
   a substitute for ADC.
4. Select the login window in the **entry session**, not whichever
   desktop view happens to be current. For the default entry:

   ```sh
   tmux select-window -t pi-workspace:phone-gcloud
   ```

   Apply the installed socket when needed. A connected phone may
   already have its own grouped session: inspect `list-clients`
   and identify that client before selecting its window, or ask
   the user to reload after selecting the entry session. Never
   switch every desktop client. Confirm the selected window has
   only the intended shell pane. An agent/editor view means the
   wrong window is selected, not that the user pasted incorrectly.
5. Read only the **new attempt's** Google authorization URL and
   waiting prompt. `capture-pane -p -J -t PANE` joins wrapped rows;
   filter the output locally before displaying it so old codes,
   credentials and scrollback are not exposed. Give the fresh
   URL as a clickable chat link alongside the mobile terminal URL.
   Do not reuse a link from a previous attempt or save it in Git.
6. The user opens Google on the phone, grants access, copies the
   verification code, then opens/reloads the mobile terminal.
   They paste into the **top paste field**, tap **Paste**, then
   tap the terminal and press **Return** on the phone keyboard.
   **Sessions** and **Agent** select Pi-related panes; they do not
   activate this plain login shell. Hide an obstructing sidebar
   with **Sidebar**; **Focus** can enlarge the active terminal.
7. Verify completion without printing the code or credentials.
   For ADC, check the command's exit status with token output
   discarded:

   ```sh
   gcloud auth application-default print-access-token \
     >/dev/null
   ```

   Report success only if that succeeds. If another credential
   store was requested, verify that store instead.

Do not substitute `--no-browser`: its remote-bootstrap flow needs
another machine with gcloud installed. Default browser launch can
send the user to the Mac or a localhost callback the phone cannot
reach. The installed CLI's `gcloud auth application-default login
--help` documents the distinction. If a retry is required, cancel
only this login command in its verified pane, start a fresh attempt
and send its new URL. Never put verification codes or tokens in
chat, retained screenshots, handoffs or tracked files.

Tests: `node --test scripts/tests/mobile-terminal.test.mjs`
(disposable tmux servers; stub `launchctl` and `tailscale`). On
17 November 2026, in Chromium's iPhone 13 emulation against a
disposable workspace with Pi and ttyd: the terminal fits the screen
(the page's layout had kept it wider, cutting off the right of every
row), and Text with Copy as one line copied a dummy 186-character
link that Pi had broken across five rows. Checked
on 30 October 2026 in Chromium's iPhone 13 emulation against a
disposable workspace with the real pi-secrets prompt and Markdown
editor, and with a real LaunchAgent under a test label (started
by bootstrap, restarted by KeepAlive from its copy after the
source was deleted, removed by uninstall).
Earlier, the trial's masked field delivered a real token from an
iPhone. Not yet confirmed: holding to select in Text and its copy buttons
on the iPhone itself, the buttons, tapping a pane and the
keyboard staying open after a button press on the iPhone itself,
and the service starting at login after a real restart
(`RunAtLoad` is configured, not yet exercised).

## Skills

Pi loads every skill in this checkout's `skills/` through that global `skills` entry, from any directory; `skills/` is not discovered as project skills, so a worktree adds no second copy:

- [code-quality](skills/code-quality/SKILL.md): implementation, testing and review.
- [orchestrating-delivery](skills/orchestrating-delivery/SKILL.md): coordinate implementation, QA, publication and repeated human review with one current landing map. For Claude Code/Codex discovery, link `~/.agent-skills/orchestrating-delivery` to this checkout’s `skills/orchestrating-delivery`; recreate the link after migration. Existing sessions can read the file directly; Pi discovers the catalogue entry after `/reload`.
- [writing-handoffs](skills/writing-handoffs/SKILL.md): returning delegated work or preserving context for a fresh session. For Claude Code/Codex discovery, link `~/.agent-skills/writing-handoffs` to this checkout’s `skills/writing-handoffs` directory; recreate the link after migration.
- [new-model](skills/new-model/SKILL.md): adopt a model release and revise relevant guidance. Link `pi/prompts/new-model.md` into `~/.pi/agent/prompts/new-model.md` for `/new-model <model>`; `/skill:new-model` also works. For Claude Code/Codex discovery, link `~/.agent-skills/new-model` to this checkout’s `skills/new-model` directory; recreate the link after migration.
- [claude-companion](skills/claude-companion/SKILL.md): a bundled Claude Code wrapper for new and resumed sessions; requires Claude Code, zsh and Python 3.
- [three-way-conversation](skills/three-way-conversation/SKILL.md): informal conversations between the user and two assistants. Uses the bundled `claude-companion.sh`; requires Claude Code, zsh, Python 3 and private API credentials; see its [transport reference](skills/three-way-conversation/references/transport.md).
- [skill-creator](skills/skill-creator/SKILL.md): creating or revising skills for any workflow.
- [research-collaboration](skills/research-collaboration/SKILL.md): iterative source-led research and argument testing with an author, keeping research separate from publication prose.
- [writing](skills/writing/SKILL.md): drafting and revising prose; it selects the [Claude](guidance/claude-writing.md) or [Astra](guidance/astra-writing.md) detailed guide by model family, only for relevant writing tasks.

Other clients can load these same skill directories using their own configuration. Check a new or changed skill with `/reload`, the startup resource list (Ctrl+O) and `/skill:name`.

Pi reads `~/.pi/agent/AGENTS.md` in every directory but the shared `~/AGENTS.md` only through a directory's ancestors, so a temporary worktree outside home would miss it. Link the tracked [entrypoint](guidance/pi-global-context.md), which tells the model to read `$HOME/AGENTS.md` unless it is already in context:

```sh
ln -s "$PWD/guidance/pi-global-context.md" ~/.pi/agent/AGENTS.md
```

### Testing harness changes in a worktree

Any directory, including a worktree of this branch, runs the extensions, skills and `/implement` installed from the main checkout. To run a worktree's own versions instead, start Pi from that worktree's root with extension, skill and prompt-template loading turned off and those pieces named explicitly, the provider bridge included:

```sh
B=~/.pi/agent/npm/node_modules/pi-claude-bridge
pi -ne -ns -np \
  -e "$B/src/index.ts" \
  -e pi/extensions/code-quality.ts \
  -e pi/extensions/quality-feedback.ts \
  -e pi/extensions/diff-pane.ts \
  -e pi/extensions/idle-exit.ts \
  -e pi/extensions/wait.ts \
  -e pi/extensions/task-brief.ts \
  -e pi/extensions/handoff.ts \
  -e pi/extensions/delivery-guards.ts \
  --skill skills --prompt-template pi/prompts
```

`-ne`, `-ns` and `-np` stop Pi loading discovered and configured extensions (package extensions included), skills and prompt templates, so neither the installed harness nor its global skills and `/implement` load; the explicit paths still do. Other settings, such as the model, themes and context files, still apply. A worktree created before `pi/extensions/` existed still has `.pi/extensions/`, `.agents/skills/` and `.pi/prompts/`, which Pi discovers on top of the installed copies and rejects as conflicting tools; start such a worktree with the command above (using its old paths) or rebase it onto the current branch.

## What travels in Git

- [Project settings](.pi/settings.json) pin packages and select models. [Bridge settings](.pi/claude-bridge.json) carry the provider configuration without credentials.
- [Code-quality skill](skills/code-quality/SKILL.md) and [quality extension](pi/extensions/code-quality.ts) are referenced by the global configuration. The [review transport](scripts/lib/quality-review.ts) uses the global bridge installation, including from other repositories.
- **Point-in-time document feedback:** [Pi event hook](pi/extensions/quality-feedback.ts), [detector](scripts/lib/quality-feedback.ts), [scope configuration](.pi/quality-checks.json) and [tests](scripts/tests/quality-feedback.test.mjs). These are tracked despite `.pi` being hidden in many file browsers. The hook adds advisory tool-result feedback; it does not rewrite or block edits. It flags newly introduced chronology markers in configured standing documents, not all possible stale prose. Current scope: PLAN.md, README.md, AGENTS.md and guidance/. Other repositories default to AGENTS.md, README.md and PLAN.md; their own `standingDocuments` list replaces that scope, and `[]` disables it.
- [AGENTS.md](AGENTS.md) governs work on this repository. [Global instructions](guidance/global-agents.md) are a portable template for cross-project guidance, not an automatically discovered filename. Reconcile them with `~/AGENTS.md`; the [Pi entrypoint](guidance/pi-global-context.md) tells Pi to read that file from any working directory. The writing skill separately selects its model-specific guide. Recreate shared skill symlinks against the new checkout; do not copy this Mac's absolute links.

The hook runs inside Pi for either model. It does nothing in repositories whose configuration sets `standingDocuments` to `[]`. It does not automatically run in an outer Codex or Claude session. The old Claude quality hook has been removed; Pi is the unified quality surface.

The default implementer is Opus 5.5 through `claude-bridge`;
`quality_review` selects Sol 6.1 for that provider. Existing
sessions can retain their selected model: switch with `/model`
or start a new session to use the new default.

## Check the restored setup

Local checks without model calls. Before running tmux or ccmux tests, use an isolated test server and temporary HOME, XDG and ccmux state, with TMUX and TMUX_PANE unset. Every tmux command must target the test socket; never let a test reach a live workspace:

```sh
node --test scripts/tests/*.test.mjs
```

The synthetic provider handoff uses both subscriptions:

```sh
python3 scripts/check-model-handoff.py
```

Then verify skill/context discovery, a real edit receiving document feedback, independent review, and the writing commands in [README](README.md#writing-surfaces). Inspect inherited ancestor/global instructions and Claude hooks: an old installation can silently add context absent from this checkout. Test Git authentication and pushing from the new computer separately.

On this Mac, the resource loader finds the harness skills once in the main harness checkout, another repository and a neutral directory. A harness worktree loads the same single copy; only a worktree created before `pi/extensions/` existed loads duplicates (see [testing in a worktree](#testing-harness-changes-in-a-worktree)). A synthetic Claude bridge request included the selected skill and excluded native instruction/rule/skill canaries. Claude settings still load, and unrelated hooks may run; this is not blanket isolation. AskClaude stays disabled. Recheck this boundary when changing the bridge version.

A fresh Claude session outside the harness discovered and read the global skill, updated quality status and successfully called Sol through `quality_review`. The reverse reviewer transport also returned the expected marker through the global Opus bridge. These synthetic checks verify discovery and transport, not a complete application implementation.

## Configuration outside this bundle

Configure account access, MCP connections and additional skills separately. Credentials, local caches and conversations are not bundled. Reinstall packages rather than copying `.pi/npm`.

## AWS cloud-agent experiment

The verified assignment flow needs the AWS CLI, this checkout's runner
and the focused [cloud-assignment skill](skills/cloud-assignment/SKILL.md).
It does not require the AWS Agent Toolkit, its broad skill catalogue or
an AWS MCP server. Keep model login and cloud configuration in a dedicated
profile as described below.

Install the AWS CLI with AWS's user-local installer (see
[requirements](REQUIREMENTS.md#optional-features--install-only-when-used)),
then select your own profile and AWS region. The verified trial used
`eu-north-1`:

```sh
curl -fsSL https://awscli.amazonaws.com/v2/install.sh -o /tmp/aws-install.sh
bash /tmp/aws-install.sh            # ~/.local/bin/aws; add ~/.local/bin to PATH
aws configure set region eu-north-1 --profile personal
aws login --region eu-north-1 --profile personal
```

If browser sign-in cannot open from tmux, run it from a plain shell.
Use the region assigned to your AWS project; do not copy another account's
profile or credentials. Install additional AWS tooling only when a task
actually needs it.

[pi-cloud-agents/](pi-cloud-agents/) is vendored from
[AntApper/pi-cloud-agents](https://github.com/AntApper/pi-cloud-agents)
at `cf75c94`; compare against that commit before taking upstream
changes. Local commits on top fix the
upstream deployment and launch failures and move the runner to
Pi 1.4.0, which has the 5.5 models; use only current models, never
an older fallback.

The package is not on npm, so run it from source. Its `verify`
reports some checks (smoke run, network connector) as PASS without
running them; judge a deployment by a real assignment instead.
Use [cloud-assignment](skills/cloud-assignment/SKILL.md) for launch,
result recovery and cleanup. The [personal cloud trial](pi-cloud-agents/docs/evidence/personal-cloud-trial.md)
verified a real ChatGPT assignment, suspend/resume and recovery after termination.

### Separate cloud profiles

Keep each account's cloud configuration in a dedicated agent directory.
Start with an empty directory and use Pi's login flow for the intended
provider. Set both `PI_AGENT_DIR` and `PI_CODING_AGENT_DIR` to that directory
when running the cloud CLI or extension; do not copy the global auth file
or settings bundle. Configure `stackName`, `aws.profile`, `aws.region`,
`image.name`, the exact model, and an explicit `providers.synced` list.
Rotating OAuth credentials also require `providers.oauthOptIn`.

For a personal ChatGPT trial, select provider `openai`, model
`gpt-6.1-sol`, and `oauthOptIn: ["openai"]`. Disable Bedrock, use
`github.mode: "none"` with an owned public repository, and pass
`autoPush: false` through `cloud_agent`; also set `defaults.autoPush: false`
in the selected cloud configuration as the fallback. Bound tests
with `defaults.maxDurationHours: 1` and `defaults.maxConcurrent: 1`.
Do not use an existing stack that holds credentials from another account.
A fresh stack provides a separate artifact bucket, execution role and
Secrets Manager namespace. The test convention is `pi-cloud-agents-test*`
with the `pi-cloud-agents:test=true` tag; use a short stack name because
the existing role-name template must fit IAM's 64-character limit.

```sh
cd pi-cloud-agents
npm ci
npm run build
# With the selected agent-directory environment already set:
node dist/cli/main.js setup --non-interactive --config "$PI_AGENT_DIR/pi-cloud-agents.json" --dry-run
# After reviewing the selected account, stack and providers:
node dist/cli/main.js setup --non-interactive --config "$PI_AGENT_DIR/pi-cloud-agents.json"
```

Inspect the selected configuration before `setup`, `sync` or `update`:
these operations can deploy infrastructure or transfer credentials. Setup
also syncs the selected providers. `--skip-providers` clears that selection;
it is not a way to defer sync while retaining it. `sync` reads the selected profile's auth, model settings and instructions;
it does not package the local skill catalogue. `buildBundle` accepts an
explicit map of skill files when a task needs them. Keep cloud instructions
small and task-specific.

Do not run local and cloud processes against the same rotating OAuth
credential concurrently. The runner currently reads provider secrets;
it does not save guest token refreshes back to Secrets Manager. Repeated
or scheduled subscription assignments need a verified renewal strategy.

### Scheduled one-shot cloud tasks (pi-tick, prototype)

A pi-tick job created with `--runner aws` (or `runner: "aws"` in
`tick_create`) runs in AWS at its requested time, whether or not this
Mac or Pi is running. One-shot jobs only. An EventBridge Scheduler
`at()` schedule (UTC, group `pi-tick`, deleted after firing) invokes
the `pi-tick-aws-launcher` Lambda. The Lambda starts a pi-cloud-agents
MicroVM, waits for its runner and submits the prompt. `/tick show <id>`
reads the launch record and the final assistant message from S3.
Implementation: [scheduled cloud tasks](pi-cloud-agents/scheduled/).

pi-tick is [gscode1/pi-tick](https://github.com/gscode1/pi-tick) (MIT)
at `74c9cd7` plus [a harness patch](patches/pi-tick-74c9cd7-aws-runner.patch).
The AWS side is `pi-cloud-agents/scheduled/` with its own stack next
to the core stack. Setup, after the cloud-agent setup above:

```sh
scripts/install-patched-pi-tick.sh
tick=~/.local/share/harness/pi-tick/extensions/tick
cd pi-cloud-agents && npm ci
export AWS_PROFILE=backstage
export AWS_REGION=eu-north-1
scripts/deploy-scheduled.sh
node "$tick/bin/pi-tick.mjs" config set \
  aws-helper "$PWD/dist/scheduled/cli.js"
pi -e "$tick"
```

The installer checks out into
`~/.local/share/harness/pi-tick` and refuses a non-empty
path. `pi -e` is for trials; use `pi install` once the
runner is adopted.

`pi-tick show <id> --json` returns the same record unformatted. The
scheduling identity needs `scheduler:CreateSchedule`, `GetSchedule`
and `DeleteSchedule` in group `pi-tick`, `iam:PassRole` on the stack's
`SchedulerRole`, `cloudformation:DescribeStacks` on `pi-tick-aws` and
S3 writes to `tick/tasks/*`. The core stack's operator policy does not include these permissions; configure them for the scheduling identity. Task records hold the prompt, repository and secret *names*;
secrets stay in Secrets Manager.

Limits of the prototype:

- The shared runner now mirrors session records during a run and publishes
  idle/suspend policy after preserving a settled turn. The shared result
  reader can return an answer before VM termination. Existing deployments
  need the rebuilt image and scheduled helper to gain these changes; the
  earlier scheduled end-to-end trial does not verify the updated path.
- **At most once.** Duplicate deliveries are ignored, and a launcher
  that fails after claiming the task is not retried. `/tick show`
  reports `launching` for up to 11 minutes, then `incomplete`.
- The run clones the job directory's `origin` branch as it is when
  the schedule fires; it does not pin a commit. `autoPush` is off.

To remove the stack, delete its schedules first, then:
`aws cloudformation delete-stack --stack-name pi-tick-aws`. Task
records and launcher zips remain under `tick/` in the core bucket.

## Pruning worktree dependencies

Delegated work leaves many worktrees, each holding about 1 GB of `node_modules`. `scripts/prune-worktree-deps.py --repo <main checkout>` reports, and with `--apply` deletes, dependency installs that belong to an inactive checkout. A worktree qualifies when its HEAD is merged (an ancestor of `origin/main`, or the head of a merged PR), it has no uncommitted or untracked changes (any tracked change counts; only untracked files inside its installs are exempt), no process running inside, no file changed in the last 24 hours, and its registered path still leads to that registration's own checkout: a linked checkout of this repository whose Git directory records that path, at the listed HEAD and branch. A registration recorded with relative paths and reached through a symlink fails this check and is kept. Its installs are the `node_modules` directories at its root and up to two levels below, reached without following a symlink or entering `.git` or another repository (a checkout or a bare repository), holding no tracked files (judged by directory identity against the index, so case aliases and unusual names count) and no repository anywhere inside. That last check walks every directory of each install, typically tens of thousands for a 1 GB `node_modules`; it runs only for worktrees that pass every other check, in parallel, and an install it cannot read in full is kept. Status is read with explicit options (`--untracked-files=all --ignore-submodules=none`), so repository configuration cannot hide a change. Several registrations leading to one checkout are assessed once. Running processes come from one `lsof` scan before deletion, compared with each worktree by directory identity (device and inode), so symlinks and case differences cannot hide one. Each name `lsof` prints must be the directory it identified; if `lsof` cannot run, fails, or gives a cwd that cannot be placed that way (escaped, deleted or replaced), the run deletes nothing and exits with an error. Only process-wide working directories at scan time are seen: a process entering afterwards, or a thread-local working directory, is not. Sources, branches and worktree registrations stay; `npm ci` restores the dependencies. Each install is moved into a staging directory the run creates beside it, then all are removed concurrently. Tests (temporary repositories with isolated Git config and a fake `lsof`): `node --test scripts/tests/prune-worktree-deps.test.mjs`.

`scripts/install-prune-worktree-deps.sh <main checkout> [HH:MM]` installs a daily launchd job (default 03:30, log in `~/.local/state/prune-worktree-deps/`); `--remove <main checkout>` uninstalls it.

## Delegated implementation reminder

Link `pi/prompts/implement.md` from this checkout into
`~/.pi/agent/prompts/implement.md` on each machine (`pi/`, like
`pi/extensions/`, is not discovered per project, so a worktree
adds no second `/implement`). Invoke
`/implement` with the delegation brief (or an attached brief
and a short pointer). Include the original user request and
subsequent decisions separately from the proposed approach.
Pi expands the scope reminder at invocation; ordinary prompts
bypass it. Existing sessions need `/reload`. The reminder
does not block tools or impose a fixed implementation plan.

Link `pi/prompts/browser-verify.md` the same way. Invoke
`/browser-verify` with a brief for browser verification or
configuration of a running application; it adds the same
scope check plus read-back evidence and stop-at-gate rules.
It selects the installed pi-playwright skill and its
`scripts/pw.js` wrapper explicitly, with an owned named
session and a Chromium launch preflight before app startup.
Application guidance's `hb` examples do not select a different
runtime. Missing browsers are reported, not installed during
QA. Existing Pi sessions need `/reload` after prompt changes.

## Handoff submission

The [handoff extension](pi/extensions/handoff.ts) gives Pi a
`submit_handoff` tool. A delegated session calls it when its
existing Markdown handoff is ready for the Codex owner to act on,
passing the file's path, the QA state it reports (`pending`,
`passed`, `failed`, `blocked` or `not-applicable`) and the
owner's Codex thread id. Writing the file or ending a reply
submits nothing.

Routing is explicit: the owner thread id comes from the current
brief, so put it there when delegating (inside Codex,
`$CODEX_THREAD_ID` is the current thread). Nothing is inferred
from the environment, and a session whose brief names no owner
has nothing to submit to. A transferred assignment's new brief
names the new owner.

The tool runs `codex queue --thread <owner> --message <text>`
once. The message names the handoff path, the QA state, and the
sender's Pi session id, name, model, working directory and tmux
pane, and asks the owner to read the handoff and its evidence,
reconcile the landing plan and coordinate the next action. The
owner reads the file itself; nothing from it is copied. The
tool result (kept in the Pi transcript) records the submission
and what the transport reported:

- `queued`: the CLI printed its acknowledgement for that thread.
  If it then ended abnormally, the exit code or signal is
  recorded beside the acknowledgement. With the CLI bundled in
  the desktop app (0.166.0-alpha.6), an idle desktop chat then
  started a turn and a busy one took the message after its
  current turn; that was observed, not guaranteed by the
  acknowledgement. It is not evidence that the owner read or
  accepted the handoff, or updated the plan.
- `unconfirmed`: the CLI ran but printed no acknowledgement for
  that thread: it exited non-zero, was killed (30 s timeout,
  cancellation or excess output) or printed something
  unfamiliar. Only complete acknowledgement lines count. The message may or may not be queued, so check
  with the owner before submitting again.
- `not-sent`: no CLI ran (none found, an invalid
  `CODEX_CLI_PATH`, a CLI that could not be started, or
  cancellation first).

Unconfirmed and not-sent results are tool errors, and nothing is
retried. The CLI is `CODEX_CLI_PATH` whenever that is set, even
to an empty or invalid value, and must then be an absolute path
to the executable. Otherwise it is the one bundled with the Codex
desktop app in `/Applications` or `~/Applications`. A different
Codex CLI on `PATH` is not used unless named, because its `queue`
behaviour has not been tested.
Tests: `node --test scripts/tests/handoff.test.mjs` (fake CLI;
no Codex thread is contacted).

## Session snapshot

`ccmux last` can print an older reply while a newer instruction
to the same session is still unanswered. For an orchestrator
polling a Pi session, run:

```sh
since=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)   # just before ccmux send
scripts/session-snapshot.mjs pi_pane12 --since "$since"
scripts/session-snapshot.mjs %12 --json --no-text
```

The session is matched exactly by ccmux id, `%pane` or Pi
session id, and checked against the transcript header. Activity
is what the running ccmux daemon's `GET /sessions` reports
(usually the Pi extension's marker, sometimes pane rules); the
script never starts or replaces the daemon and honours
`CCMUX_PORT`. The Pi transcript is read backwards along
`parentId` from the newest persisted entry, so a branch that
later entries left is excluded; `/tree` navigation with nothing
written since is not visible. The output gives that activity,
the latest user message (typed, sent with `ccmux send`, or sent
by an extension as user input), what followed it, the latest
finished reply and its order, with entry IDs and timestamps,
then a verdict about the persisted path and reported activity:
`reply-observed`, `reply-observed-still-working`,
`in-progress`, `interrupted`, `errored-no-reply` (Pi may still
retry), `ended-without-reply`, `idle-without-reply`,
`no-user-message-since` or `unknown`, with notes on anything
uncertain.

A reply after the user message shows order, not fulfilment.
An extension message after the reply, which may have started a
turn, makes the verdict `unknown`. `--since` is an observation
window: queued input is not in the transcript until Pi delivers
it, several messages in the window are listed rather than
paired, and absence is reported only when the whole path was
read and every message is dated. Only `text` blocks are output;
`--no-text` also drops those. Other agents get ccmux activity
and `unknown`.

It needs Node 18 or later, works with running sessions, and
changes nothing. Rollback: delete the script. Tests (Pi in RPC
mode with a scripted model, a stub daemon on a free port, no
tmux): `node --test scripts/tests/session-snapshot.test.mjs`.

## Coordination record

`scripts/coordination-record.mjs` keeps one local record of
delegated work: the accountable owner, implementing session and
checkout writer (three roles, transferred separately), parent
and dependencies (`includes`, `awaits-handoff`, `slot-order`,
`note`), pinned inputs, the current blocker or handoff, and
evidence. `map` and `handoff` are generated from it, together
with the checkout's state observed now. Actors are self-reported.
The implementer is the native Pi session id, which
[brief restoration](#restoring-the-current-brief) and
[session snapshots](#session-snapshot) match exactly; the
accountable owner and checkout writer are actor names.
The brief stays the authority for requirements; the record holds
operational fields and evidence references.

```sh
# Keep the record outside any repository.
export COORDINATION_RECORD=~/agent-briefs/coord.json
export COORDINATION_ACTOR=orchestrator
R=scripts/coordination-record.mjs
# The implementing Pi's session id: for a new session,
# launch Pi with --session-id "$ID" (see restoring the
# current brief below); for a running one, use its
# nativeSessionId from ccmux show --json instead.
ID=$(uuidgen | tr A-Z a-z)
$R init
$R assign feat --title "Feature" \
  --accountable orchestrator --implementer "$ID" \
  --brief brief.md
$R checkout feat --path ../feat-checkout \
  --cover src --cover test --writer feat-impl \
  --expect-rev 1
COORDINATION_ACTOR=feat-impl $R evidence feat \
  --check unit --result pass \
  --scope "source-only unit tests" \
  --exclusion "live app" --ref unit.log --capture
$R inspect E1 --note "read unit.log"
$R transfer feat --role writer --to feat-impl-2 \
  --expect-rev 2 --note "prepared checkout"
$R handoff feat
# Also: show feat [--json], map [--json]
```

Every change that replaces recorded state needs `--expect-rev`
(from `show`); a stale one is refused with the current roles and
the last change. Evidence, inspections and reproductions are
appended and never upgraded: `reproduce E1 ...` is a new claim on
its own subject. Each evidence item names its subject: `--capture`
(the assignment's checkout, observed now), `--receipt <file>` (an
existing manifest or log, by path and hash; any identity it
reports is labelled as reported) or `--subject-unknown`.

Capture covers only the `--cover` paths. Git supplies HEAD, the
branch, in-progress operations and index entries through
read-only plumbing (no filters, hooks, fsmonitor or index
writes); covered tracked and new non-ignored files are read and
hashed here as raw bytes, so `assume-unchanged` and
`skip-worktree` do not hide changes, and paths beneath a
symlinked directory are reported as not covered. A view compares
the evidence subject with the checkout now: unchanged; content
unchanged with HEAD or index changed (a commit of the tested
tree); earlier revision with the changed paths; or unknown.
Nothing is called verified or ready, and old evidence is never
deleted or rerun.

Writes take a lock file beside the record, replace it atomically
and keep the previous generation as `.prev`. A lock left by a
dead writer is reported with its token. `unlock --token <token>`
removes it only when that holder is no longer running on this
host, one recovery at a time; for a holder on another host, stop
its writers first.
A malformed record is an error, never reset; recover by copying
`.prev` over it deliberately. Symlinked or hard-linked record
paths and records inside a Git work tree are refused.
Rollback: stop using or revert the CLI and its guidance;
retain the record and receipts so no evidence is lost.
Tests (temporary repositories and records, no tmux):
`node --test scripts/tests/coordination-record.test.mjs`.

### Restoring the current brief

`brief <id>` prints an assignment's current brief for an agent
to hold: identity (accountable, implementer, path, hash) and the
recorded brief verbatim, only when the file still matches the
recorded hash. A missing, unreadable, unrecorded or edited brief,
or one over 12,000 bytes, is reported with its path instead of
shown or cut; that grants no permission. The text says later
corrections in the conversation take precedence and that the
result is reconciled against the brief at handoff.
`brief --session <id>` finds the assignment whose implementer is
exactly that native session id; names are never matched.

The [task-brief extension](pi/extensions/task-brief.ts) calls it
for Pi. Bind a session by recording its native id as implementer
and giving Pi the record:

```sh
ID=$(uuidgen | tr A-Z a-z)
$R assign feat --title "Feature" --accountable orchestrator \
  --implementer "$ID" --brief brief.md
COORDINATION_RECORD=$COORDINATION_RECORD pi --session-id "$ID" --name feat
```

For a session already running, use its `nativeSessionId` from
`ccmux show --json` with `assign` or `transfer --role implementer`;
that Pi also needs the record path in its environment, so
restoration begins once it is relaunched with it. Afterwards the
session remembers the path in its own restorations, on any branch.

Before each model request, including mid-run after a record or
brief change or a compaction inside a run, the extension adds a
visible restoration if the context Pi will send lacks one for the
current state: after compaction or `/tree` removes it, or when the
brief (content or path), implementer or accountable changes. A
status update, `/reload` or an unchanged context does not repeat
it. Session start and resume restore once more as explicit
transitions, even when the context still holds the brief. A result counts only when the record
and brief were unchanged across the read; if they keep changing,
nothing is confirmed, a session already holding a brief is told
once that it may be out of date, and the next boundary reads again.

Assignment ownership is not inherited. A fork keeps its parent's conversation,
earlier restorations included, but gets no new restoration and is
told it is not the implementer; `/new` and unbound sessions get
nothing. Codex has no such hooks: run `brief <id>` at start, after
resuming or compaction, when told the assignment changed, and
before handoff.

Rollback: remove the extension from settings; the record is
unchanged. Tests (real Pi in RPC mode with a scripted model and a
CLI preload that changes the record between reads, temporary home,
record and sessions, no tmux):
`node --test scripts/tests/task-brief.test.mjs`.

### Codex stop gate

`scripts/codex-stop-gate.mjs` keeps an accountable Codex
orchestrator from ending its turn while a delegate's reply is due
or still being worked on, the failure where a dispatched Pi
session's reply was left unread. It is a Codex `Stop` and
`Interrupt` hook plus commands the orchestrator runs. Installing
the hook enrolls nothing: a session is checked only after it runs
`enroll` itself, and an unenrolled session gets `{}` at once.

```sh
# Inside Codex; <harness> is this checkout.
gate() { node <harness>/scripts/codex-stop-gate.mjs "$@"; }
gate enroll --as orchestrator \
  --record "$COORDINATION_RECORD"
# Note the time, then delegate:
since=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
ccmux send ...
gate watch feat --since "$since"
# Read the reply, act, record the outcome:
gate settle feat
# or: gate block feat --reason ...
# or: gate schedule feat --owner ... \
#       --at ... --ref wake.md
gate pause --reason ...  # resume re-arms
gate status
```

The session id comes from `CODEX_THREAD_ID` (inside Codex,
commands act on that session only; `--session` is for operators
outside Codex). `--as` names the coordination-record actor the
session represents; `watch` accepts only assignments that actor is
accountable for, and the watched delegate is the assignment's
recorded implementer.

On `Stop`, each awaiting watch is checked with
[session-snapshot](#session-snapshot) and one read of the record:

- reply delivered, delegate interrupted or errored: the turn
  continues with instructions to read it and record an outcome;
- delegate still working: it continues with one bounded
  blocking `wait` (default 300 s, `enroll --wait-seconds`);
- sent message not visible, or state unknown: it continues to
  inspect;
- accountable or implementer changed in the record: the watch is
  stale and never continues the session.

`blocked` and `scheduled` watches let the turn end. `schedule`
is an attestation that an already-arranged wake or handoff
checks later: `--ref` names a file describing it (read and hashed
when recorded), `--at` must be in the future, and the gate does
not verify that scheduler. Once `--at` passes without an outcome,
the next `Stop` reconsiders follow-through here; nothing wakes the
session at that time.

**Pausing.** A user interruption (Esc, or `turn/interrupt`) or
`pause` writes a marker; any unacknowledged marker pauses the
whole gate until `resume`, which removes only the markers it has
read. Plain-language "stop" relies on the agent running `pause`;
the gate does not interpret prose.

**Bounding.** A continuation counts as acted on only when the agent
records an outcome, or a `wait` started on busy work and either
observed a reply (or other due state) or lasted the full enrolled
period with every observation busy; it credits only the
continuation current when it began, and not while paused. After
`--max-unacted` (default 3, an engineering default) consecutive
unacted continuations the watch becomes `needs-attention`: `Stop`
stops continuing for it and warns at every turn end. Re-arming it
(`watch` with the same real send time) is the explicit recovery;
replaying `watch` on an active watch changes nothing. A slow
delegate can be waited on indefinitely, one bounded wait per
continuation.

**Failure modes.** Any error in the gate, a held state lock or an
unreadable record lets the turn end with a warning. `Stop`
observes delegates without the state lock (Codex ends the hook
process when the user interrupts mid-check) and holds it only to
decide and save; a crash in that short window leaves a lock that
`unlock --token` removes once its holder is gone, as for the
coordination record. The final pause read narrows, but cannot
close, the interval before Codex acts on a returned continuation.
Two overlapping `Stop` deliveries are not deduplicated.

**Install.** Add to `$CODEX_HOME/hooks.json` (default
`~/.codex/hooks.json`), with absolute paths for this machine (hooks
run without your shell's `PATH`; `command -v node`):

```json
{"hooks": {
  "Stop": [{"hooks": [{
    "type": "command", "timeout": 30,
    "command": "/abs/node /abs/gate.mjs hook"
  }]}],
  "Interrupt": [{"hooks": [{
    "type": "command", "timeout": 3,
    "command": "/abs/node /abs/gate.mjs hook"
  }]}]
}}
```

Here `/abs/gate.mjs` is this checkout's
`scripts/codex-stop-gate.mjs`.

New or changed hooks do not run until trusted: review and trust
them in `/hooks` (CLI) or Codex **Settings > Hooks** (Desktop).
That is the user's step; do not write `trusted_hash` into live
configuration or bypass trust. Trust records the hook definition,
so it does not cover later edits to the script; review the diff
when updating the harness. State lives in
`$XDG_STATE_HOME/harness/codex-stop-gate` (default
`~/.local/state/...`, or `CODEX_STOP_GATE_HOME`).

**Verification.** Unit and process tests (temporary gate home and
record, stub ccmux daemon, synthetic Pi transcripts, no tmux):
`node --test scripts/tests/codex-stop-gate.test.mjs`. Native
lifecycle checks spend model calls in a disposable `CODEX_HOME`
(linking the existing `auth.json`) and never touch live
configuration:
`CODEX_BIN=<codex> CODEX_E2E_MODEL=<model> node scripts/tests/codex-stop-gate.e2e.mjs`.
They use real Codex and model with a synthetic delegate; `exec`
scenarios pass `--dangerously-bypass-hook-trust` for those runs
only, and app-server scenarios record trust in the disposable
home. They were run with the CLI bundled in the Codex Desktop app
(0.166.0-alpha.6) and `gpt-6.2-astra`; point `CODEX_BIN` at the
CLI whose model access matches the sessions you use.

Rollback: remove the two hook entries (or withdraw sessions with
`withdraw`); delete the state directory if no longer wanted.

## Delivery guards

Deterministic checks for the [orchestrating-delivery](skills/orchestrating-delivery/SKILL.md) loop, in one Pi
extension, [delivery-guards.ts](pi/extensions/delivery-guards.ts). The checks live in `scripts/lib/delivery-checks.mjs`; `scripts/delivery-check.mjs` runs them from the
shell (`stalls`, `quiet`, `readiness <assignment|owner/name#n|#n>`, `wait-check <command>`), read-only.

**Blocking waits** (coordinator and relay): a bash call that
sleeps over 5 seconds, loops around a sleep, or watches (`gh run watch`, `gh pr checks --watch`, `watch`,
`tail -f`) is blocked with a pointer to the `wait` tool, because messages arrive only between tool calls. Only
words in command position count (`echo sleep 30` passes); quoted text and heredoc bodies are ignored. It is a
pattern check, not a shell parser.

**Landing map.** The coordination record is the landing map: `pr <id>` sets an assignment's PR (repo and number,
case-insensitive and unique across assignments), head, stage, next action with its owner, live-QA head and review
request (a Slack permalink with its thread), each value replacing the last. A new PR identity drops the previous
PR's facts. `map` shows a landing-map table that marks QA or a request on an earlier head. `--stage merge-ready`,
and a change of head or QA on an entry that is merge-ready, are refused unless the readiness check below passes on
the proposed entry; it is run outside the record lock and the write is refused if the entry changed meanwhile.

**Readiness** (`gh api graphql`): human approval on the current head (bots excluded), no changes requested, no
unresolved review thread whose reviewer wrote the last comment (P3/nit excepted), required checks passing (the
aggregate state when no check is marked required), not behind its base or conflicting, and live QA recorded on the
head. More than 100 reviews, threads or checks is reported as not fully checked. Whether a reply fixed a finding,
findings outside review threads, and a PR description's accuracy are not established.

**Coordinator and relay:** the guards are active only in a session
declared with `/delivery coordinator <record> <actor>` or `/delivery relay <record> <actor>` (remembered in the
session; `/delivery off` ends it), or launched with `DELIVERY_ROLE`, `COORDINATION_RECORD` and
`COORDINATION_ACTOR`. A coordinator's actor is the record's accountable owner.

- A coordinator's model request that answers an incoming message (typed, `ccmux send`, steered mid-run or an
  announcement below) carries a reminder right after it to check whether the landing map should change and to
  rewrite entries in place rather than append. It is added per request and not stored; tool-only continuations do
  not repeat it.
- When the record has changed (by any writer), the coordinator's next tool result carries the landing map's stalls:
  an open PR (any stage but landed or parked) with no stage or no next action and owner, awaiting review without a
  request or with one on an earlier head, awaiting review or merge-ready without live QA on the head, and quiet
  implementers.
- Every 5 minutes (`DELIVERY_IDLE_CHECK_SECONDS`), implementers of the coordinator's open PRs are checked through
  the ccmux daemon. One that is idle with no report since its latest instruction (on its transcript's persisted
  path) is announced once per instruction, as a user message, which also ends a running `wait`. A report is a
  `ccmux send` whose result names this session (ccmux id, pane or Pi session id), or a queued `submit_handoff`.
  Sessions ccmux cannot see, whose transcript belongs to another session, or with no instruction found are
  reported as not checked rather than quiet. Entries too large to parse are followed by their envelope.
- `gh pr merge` runs only in one plain form, `gh [--repo owner/name] pr merge <number|URL> [--squash|--merge|--rebase]
  [--delete-branch]`, naming a PR in the map that passes the readiness check. It is rewritten to exactly
  `gh pr merge <n> --repo <repo> [flags] --match-head-commit <checked head>`, so a later push makes GitHub refuse
  it. Quotes, comments, chaining, `--auto`, `--admin` and custom subjects are refused rather than parsed. A reply that calls
  a mapped PR merge-ready (questions, conditional, future and negated clauses excepted) while the check disagrees is
  followed by one correction per incoming message. The reply itself has already been shown; this corrects it.
- A Slack post (`mcp__slack__slack_send_message` or `…_schedule_message`) that asks for review and names a PR in
  the map, or asks for review in a recorded request's thread (naming the PR when the thread holds several), is a
  review request. A coordinator's is refused: the relay owns review requests. The relay's needs live QA on the
  PR's head and that head published on GitHub. A PR already requested gets a new post only as a reply in the
  recorded thread and channel, and only after its head has changed (any new commit dismisses approval, so any
  change of SHA counts). One request per PR
  is in flight at a time; after the post, its permalink and thread are recorded with the head that was checked.
  A post whose result has no permalink holds further requests for that PR until one is recorded by hand.

Tests (real Pi in RPC mode with a scripted model, fake `gh`, Slack tool and ccmux daemon; temporary home and
record; no tmux or network): `node --test scripts/tests/delivery-checks.test.mjs scripts/tests/delivery-guards.test.mjs
scripts/tests/codex-delivery-hook.test.mjs`.

**Codex coordinator** ([codex-delivery-hook.mjs](scripts/codex-delivery-hook.mjs)). Only the coordinator ever runs
in Codex (for reaching it from mobile); implementers, QA and the relay stay in Pi with the guards above. The hook is
active only in a Codex session enrolled in the [stop gate](#codex-stop-gate) (`enroll --as <actor> --record
<file>`), which names the record and actor:

- `UserPromptSubmit`: the landing-map reminder as context, for your messages and delegates' handoffs. Stop-gate
  continuations do not trigger it.
- `PreToolUse` (Bash): the same `gh pr merge` guard, denying or rewriting the command to the checked PR and head.
- `PostToolUse`: when the record has changed since the session last looked (baseline: its first message after
  enrolling), the landing map's stalls as context. Quiet delegates are the stop gate's job.
- `Stop`: once per turn, a continuation when the reply calls a mapped PR merge-ready and the check disagrees.

There is no blocking-wait guard in Codex: the stop gate's own bounded wait is how a Codex coordinator waits. Errors
let Codex continue, with a visible message. Verified on Codex 0.160.1 with `codex exec` in a temporary Codex home:
each event fires, context reaches the model, a Bash command can be rewritten or denied, and a Stop continuation does
not fire `UserPromptSubmit`. Install alongside the stop gate in `$CODEX_HOME/hooks.json`, with absolute paths, then
trust it in `/hooks`:

```json
"UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "/path/to/node <harness>/scripts/codex-delivery-hook.mjs", "timeout": 30 }] }],
"PreToolUse": [{ "matcher": "Bash", "hooks": [{ "type": "command", "command": "/path/to/node <harness>/scripts/codex-delivery-hook.mjs", "timeout": 30 }] }],
"PostToolUse": [{ "matcher": "Bash", "hooks": [{ "type": "command", "command": "/path/to/node <harness>/scripts/codex-delivery-hook.mjs", "timeout": 30 }] }]
```

and add the same command as a second handler under the existing `Stop` entry.

## Terminal session sidebar and browser QA

Installed trial: ccmux 1.4.4, tmux 3.8 and
`pi-playwright@0.1.2`. The browser skill works with the
current Node 25 runtime; pi-browser-actions 1.1.1 excludes
that runtime and was not installed.

On a new machine:

```sh
brew tap epilande/tap
brew install epilande/tap/ccmux tmux
ccmux setup --agent pi
pi install npm:pi-playwright@0.1.2
```

Version 0.1.2's skill examples use the obsolete `network`
command. Apply the tracked two-line correction after each
install of that version (already applied on this machine):

```sh
pkg="$HOME/.pi/agent/npm/node_modules/pi-playwright"
patch -p1 -d "$pkg" < \
  patches/pi-playwright-0.1.2-requests.patch
```

The current command is `requests`; this changes only the
skill examples, not the browser runtime.

A second tracked patch adds the skill's route for an interactive
two-factor or SSO sign-in with no saved state, which the bundled
Chrome for Testing cannot complete (headless with saved state stays
the default): attach to the user's signed-in Chrome through
Playwright's Chrome extension (`attach --extension=chrome`),
trying `attach` before asking for the extension. It also covers
bringing the attached tab to the front and typing into code
editors. Apply it after the first:

```sh
patch -p1 -d "$pkg" < \
  patches/pi-playwright-0.1.2-chrome-bridge.patch
```

The ccmux setup regenerates its Pi tracking extension at
`~/.pi/agent/extensions/ccmux.js` with the new machine's
home path. It reports session identity/activity; it does
not introduce a parallel code-quality workflow.
Install the Chromium build required by the package's
resolved Playwright CLI using that CLI's `install-browser`
command directly (the skill wrapper adds a session argument
which that setup command rejects).
That is machine provisioning, not a QA-session fallback.
Verified on 18 November 2026: pi-playwright 0.1.2 resolves
@playwright/cli 0.1.22 and Chromium/headless-shell revision
1247, already installed. The separate browse `hb` runtime
requested missing revision 1208; `/browser-verify` uses the
pi-playwright wrapper instead. Recheck the resolved package
and browser after upgrades rather than installing an older
revision to satisfy another runtime.

Source [the shell shortcut](scripts/pi-shell.zsh) from your
`~/.zshrc`, using the checkout's location on that machine:

```sh
source /path/to/harness/scripts/pi-shell.zsh
```

Bare `pi` in an interactive terminal creates a window in
`pi-workspace` at the current directory and attaches to it.
Each terminal attaches its own view: a session grouped with
`pi-workspace` (the same windows), whose current window is
its own, so a monitor and the laptop screen can show
different Pis. The view closes when its terminal does. With
[the tab rows](tmux/pi-tabs.conf) installed, a plain
`tmux attach` to a session another terminal is showing gets
a view the same way ([the hook](scripts/tmux-view.sh));
a terminal alone in its session is left as it is. Tests:
`node --test scripts/tests/tmux-views.test.mjs` (its own tmux
servers, stub `pi` and sidebar; `CCMUX_BIN` picks the ccmux).
The launcher uses [the task wrapper](scripts/tmux-task.sh)
so exiting Pi also closes a window left to its ccmux sidebar.
Any additional shell or process pane is preserved.
Inside tmux it starts normally. Calls with arguments and
non-terminal calls pass straight through; `command pi`
also bypasses the shortcut. Existing terminals need to
source the snippet or restart. Existing Pi conversations
are not moved: exit the old process first, then use
`pi --resume` inside tmux to resume it.

For disposable agent/test windows, run the command through
`scripts/tmux-task.sh` as the window's foreground command.
Do not append a fallback shell; capture logs to a file when
needed. This wrapper preserves the command's exit status
and, after it ends, closes its window's ccmux sidebars
(and so the window) when nothing else is left there but
other finished tasks, including when several tasks in one
window end together. [The rule](scripts/tmux-leftover.sh)
needs only `sh` and tmux. With [the tab rows](tmux/pi-tabs.conf)
installed, their hooks apply the same rule to any window
left with only sidebars, however its work ended (for
example a signal that stopped the wrapper before its own
check) and once a sidebar that was still starting titles
itself. A sidebar is a pane titled `ccmux-sidebar` whose
own process (its pane PID) runs exactly `ccmux sidebar`, as
every launcher starts it; tmux rechecks that process before
closing it. ccmux's picker, a one-shot `ccmux sidebar
--toggle`, a shell or any other pane keeps the window, even
in a pane that once held a sidebar. Tests:
`node --test scripts/tests/tmux-task.test.mjs` (its own tmux
server, real Pi with a scripted model, a sidebar stand-in
built with `cc`).

Start Pi inside tmux, then run `ccmux sidebar --toggle`
from a shell inside tmux. Enable tmux mouse support for
clicking and `extended-keys` for modified Enter keys.
Persist Pi's preferred key encoding in `~/.tmux.conf`:

```tmux
set -g extended-keys on
set -g extended-keys-format csi-u
set -g mouse on
bind-key -n C-q run-shell "ccmux sidebar --toggle"
```

Apply it to a running server without restarting sessions:

```sh
tmux set -g extended-keys on
tmux set -g extended-keys-format csi-u
```
Press **Ctrl+Q** to hide or restore the sessions
sidebar, from Pi, Hunk or Neovim. With [the tab
rows](tmux/pi-tabs.conf) installed (sourced after the line
above, so it replaces it), Ctrl+Q acts on the window you are
looking at only, through [a small script](scripts/tmux-sidebar.sh)
using ccmux's configured width and side (and ccmux's resize
hook, which keeps that width when a window resizes); another screen
changes only if it shows that window. Without it, ccmux's
built-in toggle opens or closes sidebars in every window, and
`ccmux sidebar --toggle` still does. New windows follow
ccmux's auto-open setting from that toggle. Drag the vertical
divider between panes to adjust their width (no resize
pointer appears; press on the divider itself). Agent and
preview panes stay running. For an existing server, apply
the binding with `tmux source-file ~/.tmux.conf`.

### New Pi from the sidebar

With the sidebar grouped by directory (`g` cycles grouping),
each directory heading has a `+ New Pi` line under it.
Clicking it starts a fresh Pi in exactly that directory, in a
new window of the same tmux session, and switches to it;
quitting that Pi closes its window, sidebar included. This is
a harness patch to ccmux v1.4.4 (upstream commit `643fe6a`,
MIT), kept in [patches](patches/ccmux-1.4.4-new-pi-row.patch)
with [a second patch](patches/ccmux-1.4.4-grouped-sessions.patch)
for the per-terminal views above: without it, Ctrl+Q opens one
sidebar per view in every window, the daemon counts each
agent once per view, and a sidebar, "+ New Pi" or notification
jump can move the other screen (a bare pane target resolves in
whichever view was used last). A [third
patch](patches/ccmux-1.4.4-worktrees-group.patch) puts every
session in an agent-made worktree (a folder inside one named
`*-worktrees`, such as `example-worktrees/task-123`) into one
collapsible "worktrees" group at the bottom, without a
`+ New Pi` line. Those sessions have orchestrating agents, so
they never join the "needs attention" band. A [fourth
patch](patches/ccmux-1.4.4-switch-client-focus.patch) moves the
highlighted (active) session when a terminal switches with
`switch-client` (a sidebar row, a jump, the Windows tab row), not
only on `select-pane`/`select-window`; the daemon installs those
hooks when it starts, so restart it after installing. All four are built by
[the installer](scripts/install-patched-ccmux.sh), which needs
`bun`:

```sh
scripts/install-patched-ccmux.sh
```

It clones the pinned tag, checks the commit, applies the patches,
runs the changed files' tests, and installs `~/.local/bin/ccmux`
(which must come before Homebrew's on `PATH`, in shells and in
tmux) and `~/.local/bin/ccmux-pi`, the launcher the line starts
(`exec scripts/tmux-task.sh pi`). In
`~/.config/ccmux/ccmux.json` it sets only
`agents.pi.executable` to `exec ~/.local/bin/ccmux-pi`. The
Homebrew ccmux is left in place. The patch also makes the
daemon pass directories containing `#` to tmux literally. The
daemon reads that setting only when it starts, so restart it
with the patched build (`ccmux daemon restart`, which `PATH`
resolves to `~/.local/bin/ccmux`; running agents are
unaffected), then restart the sidebars (`ccmux sidebar --toggle`
twice). The
install path must need no shell quoting. Rollback: delete `~/.local/bin/ccmux` and
`~/.local/bin/ccmux-pi`, remove `agents.pi.executable`, and
restart the daemon and sidebars.

To try a ccmux build away from the live sidebars, give it its own
`CCMUX_PORT` as well as `CCMUX_HOME`. On the default port, a sidebar
of a different build replaces the running daemon with one started
in its own environment. A sidebar in a disposable tmux server once
left the live daemon watching that server, and every sidebar
showed no sessions until the daemon was restarted from the real one.

When a Pi turn's tool calls change what the repository's
working diff shows, the [diff pane extension](pi/extensions/diff-pane.ts) opens
`hunk diff HEAD --watch` in a split beside that Pi pane,
leaving Pi focused. It compares the files' content and mode
before the turn's first mutating call with their state after
the whole turn, so parallel calls never see a sibling's
half-finished `git checkout`/`pull`; staging, timestamps,
and turns that move HEAD (checkout, pull, commit, reset)
open nothing. A turn that both moves HEAD and edits files
opens nothing either; the next editing turn does. It shows the whole working diff (staged,
unstaged and untracked), including changes that predate the
prompt, not only the agent's edits. The tracked
[sorting extension](extensions/hunk/recent-files.mjs) puts
recently modified files first and reapplies on live refresh.
It uses filesystem timestamps, not agent attribution;
deleted/unavailable files follow dated files, with ties
keeping their existing order. Existing changes,
read-only tools and changes that leave a clean tree do not
open it. Whenever Hunk itself would show "No changes to
review." (zero files after its own loading, at start or
after a live refresh), the
[close-when-empty extension](extensions/hunk/close-when-empty.mjs)
exits it and marks the Pi pane, so a later change in the same
prompt reopens it; a file filter that hides every file
keeps it open. Press `q` in Hunk to close it; it stays closed
until the next prompt. Pi keeps its previews across
`/reload` and `/new`, and closes them on `/quit`, Ctrl-D or the 48-hour idle exit (an editor with unsaved
text stays). A Pi that goes without quitting (stopped by a signal such as `kill`, killed outright, or
losing its owner pane) has its previews closed the same way, with their windows and Panels rows: its
diffs, and its editor unless that holds unsaved text or does not answer. A kept editor stays as an
ordinary window listed in the Windows row, without the gone Pi's row, and later sweeps leave it alone;
save and close it yourself, or resume that session (`pi -c`, `pi --resume`), in any pane, which takes it
back with its unsaved text and document tabs. Closing an entire window destroys its saved panes; the
window-bar close action first moves an editor with unsaved text out. A Pi that dies is noticed by the
orphan sweep, triggered by a pane or window closing (with its own pane, when Pi runs under the task
wrapper); one that dies back to a surviving shell waits for the next such sweep. A window where another
Pi runs keeps that Pi's mark and row. Other Pi sessions leave them alone. If something
still runs in the old Pi's pane, Pi says so and opens no second editor by itself (`/edit` still does).
Previews opened before this behaviour existed are not recognised: save and close them yourself.

Only one preview is visible beside Pi. Others (another
repository's Hunk, or the editor) wait in their own windows
of Pi's tmux session. With [the tab rows](tmux/pi-tabs.conf)
installed, the bottom of the terminal has two labelled rows:

- `Windows`: the session's windows as `index:name` (`*` on
  screen, `-` previous). `π` marks a window running Pi,
  labelled by Pi's pane number instead of the index
  (`438:π name` for pane `%438`; `+` joins two Pis' numbers).
  The label follows Pi's pane wherever it moves; clicks and
  closing still act on the window itself.
  Waiting previews are not listed here. Click a name to show
  that window; click its `×` for a menu (Keep window first,
  also on Escape) that says what closing ends, including a
  Pi session. An editor with unsaved text in that window
  moves to its own `edit` window instead of closing; the
  closed Pi's other previews close, except an editor with
  unsaved text, which stays as an ordinary window.
- `Panels`: for the Pi you are in (or whose preview you are
  in; also while the ccmux sidebar is active, when one Pi
  runs in the window): `Diff: <repository>` per open Hunk and
  a tab per Markdown document of that Pi, `●` when unsaved,
  what is beside Pi highlighted. Documents are every
  Markdown file the agent changed, opened with `/edit`, or
  chosen in `/panels`, and skill Markdown the agent edited
  anywhere (below); they stay tabs until closed, across
  `/reload`, and whether or not the editor is open. Any file
  the editor holds is one of them too, so a document it shows
  always has a tab. Clicking
  a document shows it in the one editor beside Pi (starting
  it if needed); the document left keeps its unsaved text.
  An agent change does not switch away from unsaved text; it
  adds the tab and notes it in the editor. `×` on a Hunk
  closes it (dismissed until the next prompt). `×` on a
  document closes only that document; with unsaved text it
  asks first: Keep editing (also Escape), Save and close
  (refuses a file changed on disk and reports write errors,
  staying open), or Discard and close. Closing the last
  document closes the editor. Repositories without changes
  have no tab.

**Writing view.** Pi's editor in its own `write` window,
while Pi keeps running in its window, unseen. `✎ Write`
(first in the Panels row, once Pi has a document) moves the
editor there as it is, one document filling the window;
it adds nothing. A second document comes only from
right-clicking a document tab, which offers only `Open on
left`: that document takes the left, Pi's place, and the one
shown stays on the right (it also enters the writing view;
already writing, it replaces only the left; the right side's
document swaps sides rather than show twice; for Pi's only
document it says another is needed and changes nothing). A
right-click never offers tmux's window menu there, whose Kill
and Respawn would end Pi; the Windows row keeps it. Ctrl+Q
adds a sidebar to the writing window, the third panel. A
document tab click fills the side with the cursor, or puts the
cursor on the side already showing it; each of two sides has
its own bar beneath it, and its own typing mode: moving the
cursor to the other side (a click or a tab) never carries
typing there, and coming back to a side left while typing
resumes typing (where it stopped, unless a click moves the
cursor). Copying and pasting between the sides
uses the one clipboard described below: a mouse drag or `y` on
one side, `p` on the other; each side saves on its own with
`w`. The document a side leaves keeps its unsaved text, and
closing a document on screen fills its side with one that is
not, or closes that side. Agent changes add tabs as usual but
never take the editor out of the writing view, nor does
`/panel`. `π Show agent` (first in the row) brings Pi back
with the right side's document beside it, wherever the cursor
was; Pi quitting does the same before its unsaved check. It is
one Neovim, so unsaved text, saving and closing behave as
above.

To activate an update of the editor's code (`init.lua`), as
with this one: `/reload` each running Pi, then in each open editor
save what is unsaved (`w` in each document) and press `q`,
and reopen it from a document tab: closing the editor keeps
every tab. (A document tab's `×` would remove that tab.)
`q` asks rather than drop unsaved text. Do not re-source `init.lua` in a running
editor: it would start a second set of timers and hooks. An
editor from before this update still works, but `✎ Write`
asks for it to be reopened (nothing moves) and its open files
are not added to the tabs. After changing `pi-tabs.conf`, also
run `tmux source-file ~/.tmux.conf`. A new tmux server and new
Pi sessions load the change themselves. Tests: the `writing
view` tests in `scripts/tests/diff-pane.test.mjs` and
`scripts/tests/markdown-editor.test.mjs`.

Install by adding one line to `~/.tmux.conf`, with this
checkout's path on that machine, then
`tmux source-file ~/.tmux.conf` (running sessions stay):

```tmux
source-file /path/to/harness/tmux/pi-tabs.conf
```

It needs `node` on the tmux server's `PATH` (Node 22.18 or
later, which imports the TypeScript helper directly) and
`perl`, whose `flock` serialises document changes between
Pi and tab clicks (preinstalled on macOS and most Linux). It
replaces `status-left`, the window formats and the default
`MouseDown1Status` binding; any other status click behaves
as before. Pi redraws Panels when its previews change; the
editor and the [task wrapper](scripts/tmux-task.sh) redraw it
when the editor's file or unsaved state changes or a preview
exits. Editors opened before installing lack the hooks: their
`●` updates only when Pi redraws, and closing a document from
the tab reports a failure and leaves it open; close such an
editor with `q` and reopen documents from their tabs. Pi asks
the editor itself what is unsaved (`PiMarkdownState`), so an
editor started by an older harness shows no `●` and is treated
as holding unsaved text until it is reopened. A Pi
started before installing shows document tabs after its next
`/reload`. The ccmux sidebar lists Pi sessions; it
is separate from both rows.

`/panels` also opens a selector in Pi, styled like `/model`'s:
type to filter, ↑↓ to move, Enter to show, Esc to cancel. It
lists repositories (one with changes but no Hunk, closed or
changed before this prompt, opens; clean ones are dimmed and
cannot be chosen), this Pi's documents, Markdown changed or
new in those repositories by Git's view, then every other
Markdown file in them (tracked or untracked, not ignored),
the top level of a working directory outside Git, and the
top level of its parent folder, each with where it is.
Choosing a file opens it as `/edit` does and makes it a
document tab.
`/panel` cycles to the next preview; `/panel edit` shows the
editor. `/panel <repository>` uses the repository's folder
name to show its open diff or open a changed repository
listed by `/panels`, including a launched worktree. A clean
repository with no open diff reports no changes to show.
Any other name is a document: `/panel PLAN.md` opens a file
as `/edit` does,
or picks the document tab of that name (two tabs with one
name need the path). Switching swaps
panes, so nothing restarts and unsaved edits stay. A turn's
change takes the visible slot (the editor first, then the
first changed repository), unless the visible preview is the
active pane or an editor with unsaved text; Pi then says
which `/panel` shows it. After `/reload`, Pi adopts its open
previews. On quit a waiting editor comes back beside Pi
before the unsaved check. Previews run under the task
wrapper, so a waiting window closes with its preview rather
than leaving a ccmux sidebar behind.

A linked worktree (`git worktree add`, as sandbox and
verification runs make) also watches the main checkout it was
made from, with no configuration: its changes open diffs and
its Markdown is listed in `/panels`. A main checkout, or a
worktree of a bare repository, adds nothing. Tests:
`node --test scripts/tests/preview-roots.test.mjs`.

The other way round, a worktree a session works in (as an
orchestrator does before handing work to an agent there) can
be watched like the session's own repository: a turn that
changes it opens its diff beside Pi, and `/panels` lists it
with its change count and changed Markdown after the
session's own repositories. A worktree becomes the session's
when the agent edits or writes a file in it with its own
tools, or when it is chosen by its top-level folder:
`/panel ../my-worktree`, or the agent's `show_panel` with
that path, whose description asks the agent to do this after
creating a worktree with a command or script. The choice is
recorded in the session, so it lasts across `/reload` and
resume, until the worktree is removed; a new session starts
without it. Nothing is inferred from commands or from a
worktree appearing in `git worktree list`, which another agent
may have made; records from before this change are not read.

A session's own files in a temporary folder (`/tmp`, `/var/tmp`
or the per-user folder `TMPDIR` names; `/tmp` and
`/private/tmp` are one place on macOS) show the same way,
file by file, beside its repositories and worktrees. A file
there becomes the session's when the agent edits or writes it
with its own tools, or when it is named by path with
`/panel /tmp/run/out.csv` or the agent's `show_panel`, whose
description asks the agent to name what a command or script
made. Nothing else in a temporary folder is the session's:
other agents write there too, so commands are not read,
folders are not scanned, and a temporary folder cannot be
named as a whole. Files of a watched repository or session
worktree inside a temporary folder keep the repository's diff.
Markdown opens in the editor as a document tab; any other
file opens its own Hunk (`hunk diff --files`), a `Diff:` tab
like a repository's, comparing the file with a copy of what
it held just before the session first touched it. A file that
was new, or that was named only after a command made it, has
an empty copy and shows as added. Later turns that change the
file, by any tool, update or reopen its diff. A diff closes
(without counting as the user closing it) when it has nothing
true to show: the file was deleted or returned to its copy,
the copy has gone, or the path now leads elsewhere (a symlink
or moved folder). Pi checks this after every turn and when it
selects, brings forward or adopts a preview; a diff chosen by
clicking its Panels tab is checked at the end of the next turn.
A turn does not open temporary Markdown whose path leads
elsewhere either, though an editor already holding that path
keeps its buffer as Neovim does.

The session records each file and where its copy is in its
session file, so `/reload`, resume and forks keep them; the
copies themselves stay out of the conversation, under
`${XDG_STATE_HOME:-~/.local/state}/pi-harness/temp-baselines/<session id>/`
(private to the user). A fork reads its parent's copies by
path. A copy that has gone is reported when the session
starts and its diff is unavailable: it is never rebuilt from
what the file holds now (an added file's empty copy is made
again, being empty by definition). A temporary diff carried
into a new session in the same pane (`/new`, or a resume
adopting a gone Pi's previews) brings its file and copy with
it. Nothing removes the copies yet: they last as long as the
sessions that may resume or fork from them; delete a
session's folder once nothing will resume it.

Diffs leave out the page snapshots Playwright's CLI writes into
a `.playwright-cli` folder wherever it runs: they neither open
a diff nor count as changes.

To preview another repository's changes too, list it in the
working repository's Git config, relative to its top level:

```sh
git config --worktree --add pi.previewRoot ../notes-repository
```

`--worktree` (with `extensions.worktreeConfig` enabled)
keeps it to that checkout; plain `git config` applies to all
its worktrees. Every mutating turn then compares each listed
repository against its own HEAD, including shell edits;
aliases of one repository count once. A value that is not
a Git repository is skipped with a single warning.
Outside tmux, and in print/RPC child processes, it does
nothing.

Copying a selection in Hunk (drag, then `y`) reaches the Mac
clipboard. Hunk copies only with OSC 52, and under tmux it wraps
that for passthrough, which tmux neither keeps nor forwards with
the harness's settings and which Terminal.app could not use
anyway. So where `pbcopy` exists, each Hunk preview's output is
piped (`tmux pipe-pane -O`) to
[scripts/hunk-clipboard.mjs](scripts/hunk-clipboard.mjs), which
picks out the copies and hands their text to that `pbcopy` on
stdin; everything else is discarded. A pane already piped keeps
its pipe. Malformed or oversized sequences copy nothing; while
one copy runs only the newest waits; a `pbcopy` that stalls is
killed after 5 seconds, and failures show in tmux without the
copied text. Other platforms keep Hunk's own OSC 52. tmux's
clipboard settings are unchanged. Hunk panes opened before this
change have no pipe until reopened. Tests:
`scripts/tests/hunk-clipboard.test.mjs` (real Hunk, a fake
`pbcopy`).

`HUNK_MCP_DISABLE=1` stops Hunk from starting its
background session daemon, so Hunk's agent-session commands
do not reach this pane. Tests:
`node --test scripts/tests/diff-pane.test.mjs` and
`scripts/tests/temp-panels.test.mjs` (disposable tmux server
and scripted model; no model calls). Run them with `HOME`,
`XDG_*`, `TMUX_TMPDIR`, `CCMUX_HOME` and `TMPDIR` pointed at a
temporary folder, `TMUX`/`TMUX_PANE` unset and
`HUNK_MCP_DISABLE=1`: Hunk and Neovim write state under `HOME`,
and a Hunk started without that variable launches a daemon.
Link or copy the installed `pi-markdown` data folder into the
test `XDG_DATA_HOME` so the editor finds its renderer;
`temp-panels` refuses to run with the real `HOME`.
`/readfiles` remains available for browsing files.

Use `/edit PLAN.md` to open an existing document on demand,
without an agent edit or Git diff. Paths are relative to
Pi's working directory; absolute paths and spaces work too.
This reuses the same editor, shows it beside Pi, and respects unsaved edits.
`/create notes/idea.md` makes a new empty file there and opens
it the same way. It never overwrites an existing file and does
not create missing folders.

The agent can do what `/panel` does through its `show_panel`
tool: a file path opens that document in the editor (or, for a
temporary file, makes it the session's as above), and a tab
or repository name shows that preview. With no name, it cycles
to the next preview. The interactive `/panels` menu stays with
the user.

When a turn changes Markdown (`.md`, `.markdown`) instead,
the extension opens the newest changed document in an
editable Neovim beside Pi; code changes in the same turn
also open Hunk, waiting in its own window. Skill Markdown
(`SKILL.md`, or Markdown in a folder below one) that the
agent's `edit` or `write` tool changes opens the same way,
wherever it lives and whether or not Git tracks it, such as
`~/.agent-skills`; a skill changed only through `bash` does
not. Neovim runs as
`NVIM_APPNAME=pi-markdown nvim -u nvim/pi-markdown/init.lua`,
so personal Vim/Neovim settings are neither read nor
changed. [The install script](scripts/install-markdown-editor.sh)
pins render-markdown.nvim v8.14.0 under
`~/.local/share/pi-markdown`; Neovim 0.12's bundled
Markdown parsers suffice. Icons are plain Unicode; no Nerd
Font is needed. Optional HTML, LaTeX and YAML frontmatter
rendering is not installed. Outside typing, the cursor's
line stays rendered like the rest (the renderer's
anti-conceal is off), except a table row too wide for the
pane, which shows its Markdown while the cursor is on it:
the renderer cannot place the cursor in its wrapped
lines. Typing shows the Markdown. A read-only index of common keys
sits above the document (outside typing, every key is a
command): `i` to type, `Esc` to stop, `w` to save and `q` to
close (asks about unsaved edits), undo, delete, copy, paste
and find. Clicking it returns to the document. The line
beneath it names the document and shows the warnings below.

Copying uses the system clipboard, shared with other apps
and with the editor in every other panel (each is its own
Neovim): `y` copies, `dd` (or `d`/`c` with a motion) cuts,
and `p` pastes from it. The delete key, `x` and typing over
a selection only delete. The mouse belongs to Neovim, so
the terminal's Cmd-C and right-click Copy find no selection;
Terminal.app's right-click Copy replaces the clipboard with
the word under the pointer, so skip it. Outside
typing, a mouse selection (drag, double or triple click) is
copied on release. While typing, a selection is not copied,
so pasting over it inserts what was copied elsewhere.

The editor starts in the home directory, not the document's
folder, so removing a worktree cannot leave it without a
working directory (which broke rendering on every redraw);
if its directory disappears anyway, it moves home. A
document whose file has been gone for three seconds closes,
and its Panels tab disappears, unless the buffer has unsaved
text, which stays with a "File removed from disk" note.
Closing the last document closes the editor. A tab returns
if the file is recreated.

Unsaved edits stay yours. A clean buffer follows agent
writes and switches to the next changed document; a
modified one does neither. It shows "Also requested: <file>" or
"Changed on disk; edits kept", and Neovim's own write check
asks before `:w` overwrites the agent's version (`:e!`
loads it instead). Both checks use size and modification
time, so a write that restores the file's exact original
size and mtime goes undetected. Pi quit closes the editor only when
nothing is unsaved; otherwise it stays open with a notice.
Reload keeps it; `q` dismisses it until the next prompt.
Without Neovim, Markdown changes open in Hunk. Tests:
`node --test scripts/tests/markdown-editor.test.mjs`.

Browser QA: request the `playwright-browser` skill and a
headed browser when you want to watch. Concurrent agents
must use distinct `PLAYWRIGHT_CLI_SESSION` values or explicit
`-s=<name>` arguments: the package default is per project,
not per agent. Reuse a name only for intentional sharing.

Verified on 26 October: two running Pi processes discovered
by ccmux; QA activity changed from working to idle; Sol
loaded the skill and inspected a visible example.com page.
Two explicit browser sessions had separate localStorage.
The page had title Example Domain and no h1; the agent
reported that accurately. Browser windows remain separate
from the terminal. Mouse switching has not been visually
verified in an attached user terminal.

### Gemini Neon through the Google API

The Pi model shortlist uses `google/gemini-4-neon`. Run `pi auth login google --api-key` and enter the key in the hidden prompt. Pi stores it in the user's local credential file. Keep credentials out of project settings.

Start Pi and use `/model neon` to select Neon. To pin the provider when launching a session, use `pi --model google/gemini-4-neon`. Requests use the Google API key's project quota and billing.
