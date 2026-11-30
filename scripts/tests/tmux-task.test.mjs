// What a window becomes when its work ends (scripts/tmux-leftover.sh, called by scripts/tmux-task.sh and the
// hooks in tmux/pi-tabs.conf): its ccmux sidebars close, and so does the window, once nothing else is left
// there, however the work ended; any other pane keeps them. Real Pi (scripted model), real wrapper and hooks;
// the sidebar is a stand-in that tmux reports as `ccmux` and that titles its pane as ccmux does.
//
// Isolation: Pi runs inside the user's tmux, where a bare `tmux` follows $TMUX to the live server. Every call
// here names a disposable socket with $TMUX and $TMUX_PANE unset: the test's own through `t`, and the code
// under test (the wrapper, the helper, the hooks, Pi's extension), which runs bare `tmux`, through a wrapper
// first on PATH. HOME, XDG directories, ccmux's and Pi's own state are temporary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findExecutable } from '../lib/diff-pane.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const TASK = join(root, 'scripts/tmux-task.sh');
const LEFTOVER = join(root, 'scripts/tmux-leftover.sh');
const REAL = findExecutable('tmux');
const sleep = ms => new Promise(done => setTimeout(done, ms));
async function until(check, message, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    try { if (check()) return; } catch {}
  }
  assert.fail(message);
}
const quote = arg => `'${arg.replaceAll("'", `'\\''`)}'`;

function setup({ hooks, path = '' }) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'tmux-task-')));
  const bin = join(dir, 'bin'), sock = join(dir, 'tmux.sock');
  for (const sub of ['bin', 'home', 'config', 'state', 'data', 'cache', 'ccmux', 'agent', 'work']) mkdirSync(join(dir, sub));
  writeFileSync(join(dir, 'tmux.conf'), hooks ? `source-file ${join(root, 'tmux/pi-tabs.conf')}\n` : '');
  writeFileSync(join(bin, 'tmux'), `#!/bin/sh\nunset TMUX TMUX_PANE\nexec '${REAL}' -S '${sock}' -f '${join(dir, 'tmux.conf')}' "$@"\n`);
  chmodSync(join(bin, 'tmux'), 0o755);
  // tmux names a pane by its process's executable, so the stand-in is a program called ccmux. As `ccmux sidebar`
  // it titles its own pane (after SIDEBAR_DELAY ms), as ccmux's sidebar does once started; otherwise (ccmux's
  // picker, or a one-shot `ccmux sidebar --toggle`) it is someone's work.
  writeFileSync(join(dir, 'ccmux.c'), `#include <stdlib.h>
#include <string.h>
#include <unistd.h>
int main(int argc, char **argv) {
  if (argc == 2 && strcmp(argv[1], "sidebar") == 0) {
    if (getenv("SIDEBAR_DELAY")) usleep(atoi(getenv("SIDEBAR_DELAY")) * 1000);
    system("tmux select-pane -t \\"$TMUX_PANE\\" -T ccmux-sidebar");
  }
  for (;;) pause();
}
`);
  execFileSync('cc', ['-o', join(bin, 'ccmux'), join(dir, 'ccmux.c')]);
  writeFileSync(join(dir, 'scripted.ts'), `import { fauxProvider, fauxAssistantMessage } from '@earendil-works/pi-ai';
export default function (pi) {
  const faux = fauxProvider({ provider: 'faux', models: [{ id: 'scripted' }] });
  faux.setResponses([fauxAssistantMessage('done')]);
  pi.registerProvider(faux.provider);
}
`);
  const env = { ...process.env, PATH: `${bin}:${path}${process.env.PATH}`, HOME: join(dir, 'home'), TMUX_TMPDIR: dir,
    XDG_CONFIG_HOME: join(dir, 'config'), XDG_STATE_HOME: join(dir, 'state'), XDG_DATA_HOME: join(dir, 'data'),
    XDG_CACHE_HOME: join(dir, 'cache'), CCMUX_HOME: join(dir, 'ccmux'), PI_CODING_AGENT_DIR: join(dir, 'agent') };
  delete env.TMUX;
  delete env.TMUX_PANE;
  const t = (...args) => execFileSync(REAL, ['-S', sock, ...args], { env, encoding: 'utf8' }).trim();
  t('-f', join(dir, 'tmux.conf'), 'new-session', '-d', '-s', 'work', '-x', '200', '-y', '50', '-n', 'spare', '-c', join(dir, 'work'), 'sleep 1000');
  // The code under test reaches this server, and only it.
  assert.equal(execFileSync(join(bin, 'tmux'), ['display-message', '-p', '#{socket_path}'], { env, encoding: 'utf8' }).trim(), sock);
  assert.ok(!('TMUX' in env) && !('TMUX_PANE' in env) && sock.startsWith(dir), 'isolated before anything runs');
  const pi = ['pi', '--no-session', '--offline', '-ne', '-e', join(root, 'pi/extensions/diff-pane.ts'), '-e', join(dir, 'scripted.ts'),
    '--provider', 'faux', '--model', 'scripted'].map(quote).join(' ');
  const s = {
    dir, t, pi, env,
    // A window whose foreground command is `command`, as the ccmux "+ New Pi" row and scripts/pi-shell.zsh start Pi;
    // its first pane is the command's.
    window: command => {
      const [window, pane] = t('new-window', '-dP', '-F', '#{window_id} #{pane_id}', '-t', 'work', '-c', join(dir, 'work'), command).split(' ');
      return { window, pane };
    },
    split: (target, command) => t('split-window', '-dP', '-F', '#{pane_id}', '-t', target, '-c', join(dir, 'work'), command),
    sidebar: (target, delay = 0) => s.split(target, `exec env SIDEBAR_DELAY=${delay} ${quote(join(bin, 'ccmux'))} sidebar`),
    picker: target => s.split(target, `exec ${quote(join(bin, 'ccmux'))}`),
    isSidebar: pane => t('display-message', '-p', '-t', pane, '#{pane_title}') === 'ccmux-sidebar',
    panes: window => t('list-panes', '-t', window, '-F', '#{pane_id}').split('\n'),
    windows: () => t('list-windows', '-a', '-F', '#{window_id}').split('\n'),
    // The process group of the pane's own process: the wrapper and the Pi it runs.
    signalGroup: (pane, signal) => process.kill(-Number(t('display-message', '-p', '-t', pane, '#{pane_pid}')), signal),
    started: pane => t('show-options', '-pqv', '-t', pane, '@pi_owner') === '1',
    cleanup() {
      try { t('kill-server'); } catch {}
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return s;
}
const skip = (!REAL && 'tmux is not installed') || (!findExecutable('pi') && 'pi is not installed') || (!findExecutable('cc') && 'cc is not installed');

test('a Pi window left to its sidebar closes however the wrapper ends; any other work keeps its window', { skip }, async () => {
  const s = setup({ hooks: true });
  try {
    const wrapped = () => {
      const pi = s.window(`exec ${TASK} ${s.pi}`);
      return { ...pi, sidebar: s.sidebar(pi.window) };
    };
    const stopped = wrapped(), hung = wrapped(), shared = wrapped(), live = wrapped(), kept = wrapped(), picked = wrapped(), pair = wrapped();
    // Someone's own terminal beside a Pi.
    const shell = s.split(shared.pane, 'sleep 1000');
    // A preview of a Pi (a task, as an editor kept for unsaved text is) still running beside it.
    const preview = s.split(kept.pane, `exec ${TASK} sleep 1000`);
    // ccmux's picker (untitled), not a sidebar.
    const picker = s.picker(picked.pane);
    // Another live Pi in the same window as one that is stopped.
    const second = s.split(pair.pane, `exec ${TASK} ${s.pi}`);
    // A sidebar respawned as ccmux's picker, or as a one-shot ccmux command, keeps the sidebar's pane title,
    // but is someone's work now.
    const repicked = wrapped(), retoggled = wrapped();
    await until(() => s.isSidebar(repicked.sidebar) && s.isSidebar(retoggled.sidebar), 'the sidebars to respawn started');
    s.t('respawn-pane', '-k', '-t', repicked.sidebar, `exec ${quote(join(s.dir, 'bin', 'ccmux'))}`);
    s.t('respawn-pane', '-k', '-t', retoggled.sidebar, `exec ${quote(join(s.dir, 'bin', 'ccmux'))} sidebar --toggle`);
    // A Pi started from a shell that stays: the shell is the user's.
    const plain = s.window(`sh -c ${quote(`${s.pi}; exec sleep 1000`)}`);
    plain.sidebar = s.sidebar(plain.window);
    const pis = [stopped, hung, shared, live, kept, picked, pair, plain, repicked, retoggled].map(({ pane }) => pane).concat(second);
    await until(() => pis.every(s.started), 'every Pi started', 30000);
    await until(() => [stopped, hung, shared, live, kept, picked, pair, plain].every(({ sidebar }) => s.isSidebar(sidebar)), 'every sidebar started');

    // The reproduced gap: a signal to the pane's processes stopped the wrapper before its own cleanup, and the
    // sidebar kept the window in the Windows row.
    s.signalGroup(stopped.pane, 'SIGTERM');
    s.signalGroup(hung.pane, 'SIGHUP');
    for (const { pane } of [shared, kept, picked, pair, repicked, retoggled]) s.signalGroup(pane, 'SIGTERM');
    const pid = Number(s.t('show-options', '-pqv', '-t', plain.pane, '@pi_pid').split(' ')[0]);
    process.kill(pid, 'SIGTERM');
    await until(() => !s.windows().includes(stopped.window) && !s.windows().includes(hung.window), 'the stopped Pis\' windows close');
    await until(() => [shared, kept, picked, pair, repicked, retoggled].every(({ window, pane }) => !s.panes(window).includes(pane)), 'the other stopped Pis\' panes close');
    await until(() => { try { process.kill(pid, 0); return false; } catch { return true; } }, 'the unwrapped Pi exits');
    await sleep(1500);   // the hooks' sweeps have run
    assert.deepEqual(s.panes(shared.window).sort(), [shell, shared.sidebar].sort(), 'a terminal keeps its window and sidebar');
    assert.deepEqual(s.panes(kept.window).sort(), [preview, kept.sidebar].sort(), 'a running preview keeps its window and sidebar');
    assert.deepEqual(s.panes(picked.window).sort(), [picker, picked.sidebar].sort(), 'ccmux\'s picker is work: it keeps the window');
    assert.deepEqual(s.panes(pair.window).sort(), [second, pair.sidebar].sort(), 'the other Pi in that window keeps it');
    for (const { window, sidebar } of [repicked, retoggled]) {
      assert.equal(s.t('display-message', '-p', '-t', sidebar, '#{pane_current_command} #{pane_title}'), 'ccmux ccmux-sidebar', 'it has the sidebar\'s title');
      assert.deepEqual(s.panes(window), [sidebar], 'a picker or one-shot command in a sidebar\'s old pane keeps the window');
    }
    assert.ok(s.started(second), 'and runs on');
    assert.deepEqual(s.panes(plain.window).sort(), [plain.pane, plain.sidebar].sort(), 'a Pi started from a shell leaves the shell its window');
    assert.ok(s.windows().includes(live.window) && s.started(live.pane), 'a live idle Pi keeps its window through every sweep');
  } finally { s.cleanup(); }
});

test('a window left to its sidebars closes however it got there: a sidebar still starting, a moved task, an ordinary window', { skip }, async () => {
  const s = setup({ hooks: true });
  try {
    // The sidebar becomes known as one (its title) only after the task beside it has ended.
    const late = s.window(`exec ${TASK} sleep 1`);
    const starting = s.sidebar(late.window, 3000);
    await until(() => !s.panes(late.window).includes(late.pane), 'the task ends');
    assert.deepEqual(s.panes(late.window), [starting], 'a sidebar still starting is not yet known as one');
    await until(() => !s.windows().includes(late.window), 'once it is, the window closes');

    // A task moved into another window, ending normally there or stopped by a signal: that window's sidebar goes.
    for (const stop of [undefined, 'SIGTERM']) {
      const source = s.window(`exec ${TASK} sleep ${stop ? 1000 : 2}`);
      const destination = s.window('sleep 1000');
      const sidebar = s.sidebar(destination.window);
      await until(() => s.isSidebar(sidebar), 'the sidebar started');
      s.t('join-pane', '-d', '-s', source.pane, '-t', destination.pane);
      s.t('kill-pane', '-t', destination.pane);
      assert.ok(s.windows().includes(destination.window), 'the moved task keeps the window');
      if (stop) s.signalGroup(source.pane, stop);
      await until(() => !s.windows().includes(destination.window), `the window closes after the moved task ${stop ? 'is stopped' : 'ends'}`);
    }

    // An ordinary window whose program ends beside a sidebar: nothing of anyone's is left.
    const ordinary = s.window('sleep 2');
    s.sidebar(ordinary.window);
    await until(() => !s.windows().includes(ordinary.window), 'an ordinary window left to its sidebar closes');
    assert.ok(s.windows().includes(s.t('display-message', '-p', '-t', 'work:spare', '#{window_id}')), 'unrelated work stays');
  } finally { s.cleanup(); }
});

test('without the hooks or Node, the wrapper closes its window when the last task there ends, and nothing else', { skip }, async () => {
  // A `node` that fails: the wrapper's own check needs only sh and tmux.
  const shims = realpathSync(mkdtempSync(join(tmpdir(), 'tmux-task-shims-')));
  writeFileSync(join(shims, 'node'), '#!/bin/sh\nexit 127\n');
  chmodSync(join(shims, 'node'), 0o755);
  const s = setup({ hooks: false, path: `${shims}:` });
  try {
    // Two tasks in one window ending together, with a sidebar: the last to look sees the other finished, and
    // neither is closed by the other.
    const together = s.window(`exec ${TASK} sh -c 'sleep 2'`);
    s.split(together.window, `exec ${TASK} sh -c 'sleep 2'`);
    s.sidebar(together.window);
    // A task beside a terminal: the terminal and sidebar stay.
    const beside = s.window(`exec ${TASK} sh -c 'sleep 2'`);
    const shell = s.split(beside.window, 'sleep 1000');
    const sidebar = s.sidebar(beside.window);
    await until(() => !s.windows().includes(together.window), 'the window of the finished tasks closes');
    await until(() => !s.panes(beside.window).includes(beside.pane), 'the task beside the terminal ends');
    await sleep(500);
    assert.deepEqual(s.panes(beside.window).sort(), [shell, sidebar].sort(), 'the terminal and its sidebar stay');

    // A finished wrapper's late check, after its pane was respawned with other work, closes nothing.
    const respawned = s.window(`exec ${TASK} sleep 1000`);
    const its = s.sidebar(respawned.window);
    await until(() => s.isSidebar(its), 'the sidebar started');
    s.t('set-option', '-p', '-t', respawned.pane, '@pi_task_done', s.t('display-message', '-p', '-t', respawned.pane, '#{pane_pid}'));
    s.t('respawn-pane', '-k', '-t', respawned.pane, 'sleep 1000');
    execFileSync('sh', [LEFTOVER, respawned.pane], { env: s.env });
    assert.deepEqual(s.panes(respawned.window).sort(), [respawned.pane, its].sort(), 'the new work and its sidebar stay');
    // Targets that are not a pane or window ID never reach tmux, which would read them as a current window.
    for (const target of ['', 'work', '%', '@', '%1x', ':.']) assert.equal(spawnSync('sh', [LEFTOVER, target], { env: s.env }).status, 2, target);

    // The task's exit status is the wrapper's.
    assert.equal(spawnSync(TASK, ['sh', '-c', 'exit 3'], { env: { PATH: process.env.PATH } }).status, 3);
  } finally {
    s.cleanup();
    rmSync(shims, { recursive: true, force: true });
  }
});
