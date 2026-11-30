// prune-worktree-deps.py --apply against temporary repositories, with `lsof` replaced by a script on an isolated
// PATH (or absent). Fixture Git commands and the pruning run both use a temporary HOME and XDG config, no global or
// system Git config and no hook templates, so user hooks or signing never run. Only fixture node_modules under the
// temporary directory can be deleted; no live process, launchd job, network or real worktree is touched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../prune-worktree-deps.py', import.meta.url));
const dir = realpathSync(mkdtempSync(join(tmpdir(), 'prune-deps-')));
test.after(() => {
  execFileSync('chmod', ['-R', 'u+rwx', dir]);  // a test may leave a sealed directory behind on failure
  rmSync(dir, { recursive: true, force: true });
});

const which = name => execFileSync('/bin/sh', ['-c', `command -v ${name}`], { encoding: 'utf8' }).trim();
const python = which('python3');
const tools = Object.fromEntries(['git', 'du', 'rm'].map(name => [name, which(name)]));
const caseInsensitive = existsSync(dir.toUpperCase()) && existsSync(dir.toLowerCase());

let n = 0;
/**
 * A main checkout whose origin/main contains a worktree's HEAD (merged), with the worktree clean apart from its
 * node_modules. The worktree is registered at real/wt, then moved to other/wt and replaced by a symlink, so git lists
 * a path whose real path differs: what lsof reports for a process inside it. `tracked(main, base, git)` adds to the
 * commit the worktree checks out; `worktree(wt, base, git)` changes the checkout afterwards (wt is its real path).
 */
function fixture({ tracked, worktree } = {}) {
  const base = join(dir, `f${++n}`);
  mkdirSync(join(base, 'home'), { recursive: true });
  mkdirSync(join(base, 'templates'));
  const isolated = { HOME: join(base, 'home'), XDG_CONFIG_HOME: join(base, 'home/.config'), GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_TEMPLATE_DIR: join(base, 'templates') };
  const git = (cwd, ...args) => execFileSync(tools.git, args, { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, ...isolated,
    GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' } });
  mkdirSync(join(base, 'real'));
  mkdirSync(join(base, 'other'));
  git(base, 'init', '-q', '--bare', '-b', 'main', 'origin.git');
  git(base, 'clone', '-q', 'origin.git', 'main');
  const main = join(base, 'main');
  writeFileSync(join(main, 'README'), 'x\n');
  writeFileSync(join(main, '.gitignore'), 'node_modules/\n');
  git(main, 'add', 'README', '.gitignore');
  tracked?.(main, base, git);
  git(main, 'commit', '-q', '-m', 'init');
  git(main, 'push', '-q', 'origin', 'main');
  git(main, 'worktree', 'add', '-q', '-b', 'done', join(base, 'real/wt'));
  mkdirSync(join(base, 'real/wt/node_modules/pkg'), { recursive: true });
  writeFileSync(join(base, 'real/wt/node_modules/pkg/index.js'), '');
  renameSync(join(base, 'real/wt'), join(base, 'other/wt'));
  symlinkSync(join(base, 'other/wt'), join(base, 'real/wt'));
  worktree?.(join(base, 'other/wt'), base, git);
  assert.match(git(main, 'worktree', 'list', '--porcelain'), new RegExp(`^worktree ${join(base, 'real/wt')}$`, 'm'), 'git lists the symlinked registration');

  const bin = join(base, 'bin');
  mkdirSync(bin);
  for (const [name, path] of Object.entries(tools)) symlinkSync(path, join(bin, name));
  /**
   * A fake lsof printing a cwd record (device, inode, name) per entry, then running any extra shell. An entry is a
   * directory, or { name, as } to print `name` with the identity of directory `as`, or { fields } verbatim.
   */
  const lsof = (entries, extra = '') => {
    const records = entries.map((entry, i) => {
      if (entry.fields) return `p${i + 1}\\nfcwd\\n${entry.fields}`;
      const { name, as } = typeof entry === 'string' ? { name: entry, as: entry } : entry;
      const st = statSync(as, { bigint: true });
      return `p${i + 1}\\nfcwd\\nD0x${st.dev.toString(16)}\\ni${st.ino}\\nn${name}\\n`;
    }).join('');
    // Answers only the invocation the script relies on, so a change to the fields it requests fails here.
    writeFileSync(join(bin, 'lsof'), `#!/bin/sh\n[ "$*" = '-a -d cwd -FDin' ] || { echo "unexpected lsof $*" >&2; exit 2; }\nprintf '${records}'\n${extra}\n`);
    chmodSync(join(bin, 'lsof'), 0o755);
  };
  // No gh on PATH: merged PRs are skipped with a warning and ancestry decides.
  const prune = () => spawnSync(python, ['-I', script, '--repo', main, '--idle-hours', '0', '--apply'],
    { encoding: 'utf8', env: { PATH: bin, ...isolated } });
  const deps = join(base, 'other/wt/node_modules');
  return { base, main, git, isolated, bin, deps, kept: () => existsSync(join(deps, 'pkg/index.js')), lsof, prune };
}

test('control: a merged, clean, idle worktree with no process inside loses its node_modules', () => {
  const f = fixture();
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /delete\s+wt\s+done: 1 dir/);
  assert.equal(existsSync(f.deps), false);
});

test('a process inside the node_modules of a worktree registered through a symlink keeps it', () => {
  const f = fixture();
  f.lsof([f.base, join(f.base, 'other/wt/node_modules/pkg')]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: process running inside/);
  assert.equal(f.kept(), true);
});

test('a process whose cwd lsof spells in a different case keeps the worktree', { skip: !caseInsensitive && 'case-sensitive volume' }, () => {
  const f = fixture();
  f.lsof([{ name: join(f.base, 'OTHER/WT/node_modules/pkg'), as: join(f.base, 'other/wt/node_modules/pkg') }]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: process running inside/);
  assert.equal(f.kept(), true);
});

test('a cwd lsof names in a form that does not exist (escaped or deleted) deletes nothing', () => {
  const f = fixture();
  const pkg = join(f.base, 'other/wt/node_modules/pkg');
  f.lsof([f.base, { name: `${f.base}/other/wt/node_modules/caf\\\\xc3\\\\xa9`, as: pkg }]);
  const run = f.prune();
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /lsof reported a working directory that does not exist as written: .*caf\\\\xc3\\\\xa9.*nothing was deleted/);
  assert.equal(f.kept(), true);
});

test('a cwd name that exists but is a different directory from the one lsof identified deletes nothing', () => {
  const f = fixture();
  // As when an escaped name happens to spell another existing path: the name is outside the worktree, the cwd inside.
  f.lsof([{ name: f.base, as: join(f.base, 'other/wt/node_modules/pkg') }]);
  const run = f.prune();
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /but that path is a different directory; nothing was deleted/);
  assert.equal(f.kept(), true);
});

test('a cwd record without a name deletes nothing', () => {
  const f = fixture();
  f.lsof([f.base, { fields: 'D0x1\\ni2\\n' }]);
  const run = f.prune();
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /lsof gave an incomplete working-directory record.*nothing was deleted/);
  assert.equal(f.kept(), true);
});

test('an install reached through a symlinked subdirectory is not the worktree\'s and survives', () => {
  const f = fixture({ tracked: (main, base, git) => {
    // A tracked symlinked subdirectory pointing outside the checkout, at a directory holding its own install.
    mkdirSync(join(base, 'outside/node_modules/ext'), { recursive: true });
    writeFileSync(join(base, 'outside/node_modules/ext/index.js'), '');
    symlinkSync(join(base, 'outside'), join(main, 'nested'));
    git(main, 'add', 'nested');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /delete\s+wt\s+done: 1 dir\(s\)/);
  assert.equal(existsSync(f.deps), false, 'the worktree\'s own install is deleted');
  assert.equal(existsSync(join(f.base, 'outside/node_modules/ext/index.js')), true, 'the external install survives');
});

test('ownership walk: an owned install two levels down goes; one reached through an in-tree symlink beyond that depth stays', () => {
  const f = fixture({ tracked: (main, base, git) => {
    symlinkSync('a/b/c', join(main, 'deep'));
    git(main, 'add', 'deep');
  }, worktree: wt => {
    mkdirSync(join(wt, 'packages/x/node_modules/p'), { recursive: true });
    mkdirSync(join(wt, 'a/b/c/node_modules/q'), { recursive: true });
    writeFileSync(join(wt, 'a/b/c/node_modules/q/index.js'), '');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /delete\s+wt\s+done: 2 dir\(s\)/);
  assert.equal(existsSync(join(f.base, 'other/wt/packages/x/node_modules')), false);
  assert.equal(existsSync(join(f.base, 'other/wt/a/b/c/node_modules/q/index.js')), true);
});

test('an install inside a nested checkout or .git belongs to that repository and stays', () => {
  const f = fixture({ tracked: (main, base, git) => { writeFileSync(join(main, '.gitignore'), 'node_modules/\nsub/\n'); git(main, 'add', '.gitignore'); },
    worktree: (wt, base, git) => {
      git(wt, 'init', '-q', 'sub');
      mkdirSync(join(wt, 'sub/node_modules/s'), { recursive: true });
      writeFileSync(join(wt, 'sub/node_modules/s/index.js'), '');
      mkdirSync(join(wt, 'sub/.git/node_modules'), { recursive: true });
      writeFileSync(join(wt, 'sub/.git/node_modules/m'), '');
    } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /delete\s+wt\s+done: 1 dir\(s\)/);
  assert.equal(existsSync(join(f.base, 'other/wt/sub/node_modules/s/index.js')), true);
  assert.equal(existsSync(join(f.base, 'other/wt/sub/.git/node_modules/m')), true);
});

test('an install with tracked files keeps the worktree', () => {
  const f = fixture({ tracked: (main, base, git) => {
    mkdirSync(join(main, 'node_modules'));
    writeFileSync(join(main, 'node_modules/sentinel'), 'committed\n');
    git(main, 'add', '-f', 'node_modules/sentinel');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: tracked files in an install/);
  assert.equal(f.kept(), true);
});

test('a registration whose path now leads elsewhere deletes nothing there', () => {
  const f = fixture();
  const plain = join(f.base, 'plain');
  mkdirSync(join(plain, 'node_modules/x'), { recursive: true });
  writeFileSync(join(plain, 'node_modules/x/index.js'), '');
  unlinkSync(join(f.base, 'real/wt'));
  symlinkSync(plain, join(f.base, 'real/wt'));
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: /);
  assert.equal(existsSync(join(plain, 'node_modules/x/index.js')), true);
});

test('a registration whose path now leads to the main checkout leaves the main install alone', () => {
  const f = fixture();
  mkdirSync(join(f.main, 'node_modules/m'), { recursive: true });
  writeFileSync(join(f.main, 'node_modules/m/index.js'), '');
  unlinkSync(join(f.base, 'real/wt'));
  symlinkSync(join(f.base, caseInsensitive ? 'MAIN' : 'main'), join(f.base, 'real/wt'));
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.equal(existsSync(join(f.main, 'node_modules/m/index.js')), true);
});

test('a registration whose path now leads to another checkout at the same commit deletes nothing there', () => {
  const f = fixture();
  f.git(f.base, 'clone', '-q', 'origin.git', 'clone2');
  const other = join(f.base, 'clone2');
  mkdirSync(join(other, 'node_modules/y'), { recursive: true });
  writeFileSync(join(other, 'node_modules/y/index.js'), '');
  unlinkSync(join(f.base, 'real/wt'));
  symlinkSync(other, join(f.base, 'real/wt'));
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: the registered path does not lead to its own checkout/);
  assert.equal(existsSync(join(other, 'node_modules/y/index.js')), true);
});

test('a nested checkout named node_modules is not an install', () => {
  const f = fixture({ worktree: (wt, base, git) => git(wt, 'init', '-q', 'node_modules') });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout, /delete/);
  assert.equal(f.kept(), true);
});

test('deletion never replaces an existing sibling, even one at the name an earlier run would use', () => {
  const f = fixture({ tracked: (main, base, git) => { writeFileSync(join(main, '.gitignore'), 'node_modules/\n.node_modules.deleting-*\n'); git(main, 'add', '.gitignore'); },
    worktree: wt => mkdirSync(join(wt, '.node_modules.deleting-4242')) });
  f.lsof([f.base]);
  // Fixes the process id, so a pid-derived aside name would collide with the sibling above.
  const harness = `import importlib.util, os, sys
spec = importlib.util.spec_from_file_location("prune", sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
os.getpid = lambda: 4242
sys.argv = ["prune", "--repo", sys.argv[2], "--idle-hours", "0", "--apply"]
m.main()`;
  const run = spawnSync(python, ['-I', '-c', harness, script, f.main], { encoding: 'utf8', env: { PATH: f.bin, ...f.isolated } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /delete\s+wt\s+done: 1 dir\(s\)/);
  assert.equal(existsSync(f.deps), false);
  assert.equal(existsSync(join(f.base, 'other/wt/.node_modules.deleting-4242')), true);
});

// Reproductions from Sol review toolu_01X6sj55Jn5d43SccA8aN1nV: each install must survive.

test('a linked checkout of another clone registered at the vacated path is not this registration\'s', () => {
  const f = fixture();
  f.git(f.base, 'clone', '-q', 'origin.git', 'clone2');
  unlinkSync(join(f.base, 'real/wt'));
  const wt = join(f.base, 'real/wt');
  f.git(join(f.base, 'clone2'), 'worktree', 'add', '-q', '-b', 'other', wt);
  writeFileSync(join(wt, 'new'), 'x\n');
  f.git(wt, 'add', 'new');
  f.git(wt, 'commit', '-q', '-m', 'unmerged');
  mkdirSync(join(wt, 'node_modules/z'), { recursive: true });
  writeFileSync(join(wt, 'node_modules/z/index.js'), '');
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: the registered path does not lead to its own checkout/);
  assert.equal(existsSync(join(wt, 'node_modules/z/index.js')), true);
});

test('a merged registration whose path now holds another checkout of this repository deletes nothing there', () => {
  // An unmerged checkout moved into the merged registration's path, with its registration's record updated to the
  // new path as `git worktree repair` does for it: both registrations then record, and list, that path.
  const f = fixture();
  const fresh = join(f.base, 'zfresh');
  f.git(f.main, 'worktree', 'add', '-q', '-b', 'fresh', fresh);
  writeFileSync(join(fresh, 'new'), 'x\n');
  f.git(fresh, 'add', 'new');
  f.git(fresh, 'commit', '-q', '-m', 'unmerged');
  mkdirSync(join(fresh, 'node_modules/z'), { recursive: true });
  writeFileSync(join(fresh, 'node_modules/z/index.js'), '');
  unlinkSync(join(f.base, 'real/wt'));
  const wt = join(f.base, 'real/wt');
  renameSync(fresh, wt);
  writeFileSync(join(f.main, '.git/worktrees/zfresh/gitdir'), `${join(wt, '.git')}\n`);
  assert.match(f.git(wt, 'rev-parse', '--absolute-git-dir'), /worktrees\/zfresh$/m, 'the path leads to the unmerged registration');
  assert.equal(f.git(wt, 'status', '--porcelain'), '', 'and that checkout is clean');
  assert.equal(f.git(f.main, 'worktree', 'list', '--porcelain').split(`worktree ${wt}\n`).length - 1, 2, 'two rows list the same path');
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout, /^delete/m);
  assert.equal(existsSync(join(wt, 'node_modules/z/index.js')), true);
});

test('a tracked file whose path starts with a pathspec magic character keeps its install', () => {
  const f = fixture({ tracked: (main, base, git) => {
    mkdirSync(join(main, ':foo/node_modules'), { recursive: true });
    writeFileSync(join(main, ':foo/node_modules/important'), 'committed\n');
    git(main, '--literal-pathspecs', 'add', '-f', ':foo/node_modules/important');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: tracked files in an install/);
  assert.equal(existsSync(join(f.base, 'other/wt/:foo/node_modules/important')), true);
});

test('a tracked file under a directory whose on-disk case differs from the index keeps its install', { skip: !caseInsensitive && 'case-sensitive volume' }, () => {
  const f = fixture({ tracked: (main, base, git) => {
    mkdirSync(join(main, 'App/node_modules'), { recursive: true });
    writeFileSync(join(main, 'App/node_modules/important'), 'committed\n');
    git(main, 'add', '-f', 'App/node_modules/important');
  }, worktree: wt => {
    renameSync(join(wt, 'App'), join(wt, 'tmp-app'));
    renameSync(join(wt, 'tmp-app'), join(wt, 'app'));
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: tracked files in an install/);
  assert.equal(existsSync(join(f.base, 'other/wt/app/node_modules/important')), true);
});

test('a repository cloned into an install keeps it, history included', () => {
  const f = fixture({ worktree: (wt, base, git) => {
    const project = join(wt, 'node_modules/project');
    mkdirSync(project, { recursive: true });
    git(project, 'init', '-q');
    writeFileSync(join(project, 'work.js'), 'x\n');
    git(project, 'add', 'work.js');
    git(project, 'commit', '-q', '-m', 'work');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: a repository inside node_modules\/project/);
  assert.equal(existsSync(join(f.base, 'other/wt/node_modules/project/.git/HEAD')), true);
});

test('an install below a bare repository belongs to that repository', () => {
  const f = fixture({ tracked: (main, base, git) => { writeFileSync(join(main, '.gitignore'), 'node_modules/\nvendor/\n'); git(main, 'add', '.gitignore'); },
    worktree: (wt, base, git) => {
      git(wt, 'init', '-q', '--bare', 'vendor');
      mkdirSync(join(wt, 'vendor/node_modules/v'), { recursive: true });
      writeFileSync(join(wt, 'vendor/node_modules/v/index.js'), '');
    } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.equal(existsSync(join(f.base, 'other/wt/vendor/node_modules/v/index.js')), true);
});

test('a tracked edit counts as a change even when its name contains node_modules', () => {
  const f = fixture({ tracked: (main, base, git) => { writeFileSync(join(main, 'not-node_modules.txt'), 'a\n'); git(main, 'add', 'not-node_modules.txt'); },
    worktree: wt => writeFileSync(join(wt, 'not-node_modules.txt'), 'edited\n') });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: 1 uncommitted change\(s\)/);
  assert.equal(f.kept(), true);
});

// Residuals from Sol review toolu_01JAVjnDJEdXhx4RWUvHGM7f.

test('two registrations leading to one checkout are assessed and renamed once', () => {
  const f = fixture();
  const x = join(f.base, 'x');
  const y = join(f.base, 'zy');
  f.git(f.main, 'worktree', 'add', '-q', '--detach', x);
  f.git(f.main, 'worktree', 'add', '-q', '--detach', y);
  renameSync(x, join(f.base, 'x-away'));
  renameSync(y, x);
  writeFileSync(join(f.main, '.git/worktrees/zy/gitdir'), `${join(x, '.git')}\n`);
  mkdirSync(join(x, 'node_modules/p'), { recursive: true });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stderr, /Traceback/);
  assert.equal(existsSync(join(x, 'node_modules')), false);
  assert.deepEqual(readdirSync(x).filter(name => name.startsWith('.node_modules.deleting-')), [], 'nothing left in staging');
});

test('a tracked file under a Unicode case alias of node_modules keeps its install', { skip: !caseInsensitive && 'case-sensitive volume' }, () => {
  const f = fixture({ tracked: (main, base, git) => {
    mkdirSync(join(main, 'node_module\u017f'));
    writeFileSync(join(main, 'node_module\u017f/important'), 'committed\n');
    git(main, 'add', '-f', 'node_module\u017f/important');
  }, worktree: wt => {
    // The volume folds both spellings to one directory, which also holds the fixture's node_modules/pkg.
    renameSync(join(wt, 'node_module\u017f'), join(wt, 'tmp-nm'));
    renameSync(join(wt, 'tmp-nm'), join(wt, 'node_modules'));
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: tracked files in an install/);
  assert.equal(existsSync(join(f.base, 'other/wt/node_modules/important')), true);
});

test('a linked checkout whose .git file is spelled .Git inside an install keeps it', { skip: !caseInsensitive && 'case-sensitive volume' }, () => {
  const f = fixture({ worktree: (wt, base, git) => {
    git(base, 'init', '-q', '-b', 'main', 'lib');
    git(join(base, 'lib'), 'commit', '-q', '--allow-empty', '-m', 'lib');
    const project = join(wt, 'node_modules/project');
    git(join(base, 'lib'), 'worktree', 'add', '-q', '-b', 'patch', project);
    writeFileSync(join(project, 'work.js'), 'local work\n');
    renameSync(join(project, '.git'), join(project, '.Git'));
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: a repository inside node_modules\/project/);
  assert.equal(existsSync(join(f.base, 'other/wt/node_modules/project/work.js')), true);
});

test('a bare repository whose HEAD is spelled Head inside an install keeps it', { skip: !caseInsensitive && 'case-sensitive volume' }, () => {
  const f = fixture({ worktree: (wt, base, git) => {
    git(join(wt, 'node_modules'), 'init', '-q', '--bare', 'b.git');
    renameSync(join(wt, 'node_modules/b.git/HEAD'), join(wt, 'node_modules/b.git/Head'));
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: a repository inside node_modules\/b\.git/);
  assert.equal(existsSync(join(f.base, 'other/wt/node_modules/b.git/Head')), true);
});

test('an untracked symlink to an install is a change outside it', () => {
  const f = fixture({ worktree: wt => symlinkSync(join(wt, 'node_modules'), join(wt, 'outside-link')) });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: 1 uncommitted change\(s\)/);
  assert.equal(f.kept(), true);
});

test('repository configuration cannot hide untracked files from the clean check', () => {
  const f = fixture({ worktree: (wt, base, git) => {
    git(wt, 'config', 'status.showUntrackedFiles', 'no');
    writeFileSync(join(wt, 'outside.txt'), 'work\n');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /keep\s+wt\s+done: 1 uncommitted change\(s\)/);
  assert.equal(f.kept(), true);
});

test('without an ignore rule, untracked files only inside installs do not make the checkout dirty', () => {
  const f = fixture({ tracked: (main, base, git) => { writeFileSync(join(main, '.gitignore'), ''); git(main, 'add', '.gitignore'); },
    worktree: wt => mkdirSync(join(wt, 'app/node_modules/pkg'), { recursive: true }) });
  writeFileSync(join(f.base, 'other/wt/app/node_modules/pkg/index.js'), '');
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /delete\s+wt\s+done: 2 dir\(s\)/);
});

test('an install that cannot be read in full is kept', () => {
  const locked = [];
  const f = fixture({ worktree: wt => { mkdirSync(join(wt, 'node_modules/sealed/inner'), { recursive: true }); locked.push(join(wt, 'node_modules/sealed')); } });
  chmodSync(locked[0], 0o000);
  try {
    f.lsof([f.base]);
    const run = f.prune();
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /keep\s+wt\s+done: an install could not be read in full/);
  } finally {
    if (existsSync(locked[0])) chmodSync(locked[0], 0o755);
  }
  assert.equal(existsSync(join(locked[0], 'inner')), true);
});

test('a case-variant directory is not an install, so selections never overlap', { skip: !caseInsensitive && 'case-sensitive volume' }, () => {
  const f = fixture({ worktree: wt => {
    rmSync(join(wt, 'node_modules'), { recursive: true });
    mkdirSync(join(wt, 'Node_Modules/pkg/node_modules/inner'), { recursive: true });
    writeFileSync(join(wt, 'Node_Modules/pkg/node_modules/inner/index.js'), '');
  } });
  f.lsof([f.base]);
  const run = f.prune();
  assert.equal(run.status, 0, run.stderr);
  assert.equal(existsSync(join(f.base, 'other/wt/Node_Modules/pkg')), true, 'Node_Modules was not renamed away');
});

test('without lsof nothing is deleted and the run fails with the reason', () => {
  const f = fixture();
  const run = f.prune();
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /cannot tell which worktrees have running processes: lsof could not run.*nothing was deleted/);
  assert.equal(f.kept(), true);
});

test('a failing lsof deletes nothing, even when it printed partial output', () => {
  const f = fixture();
  f.lsof([f.base], "echo 'lsof: boom' >&2; exit 1");
  const run = f.prune();
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /lsof exited with status 1 \(lsof: boom\); nothing was deleted/);
  assert.equal(f.kept(), true);
});
