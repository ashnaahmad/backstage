#!/usr/bin/env python3
"""Free disk by deleting dependency directories from finished Git worktrees.

A worktree qualifies when all of these hold:
- its HEAD is an ancestor of the remote main branch, or its branch's PR has merged
  (checked with one `gh pr list --state merged` call);
- `git status` shows no changes to tracked files and no untracked files outside the
  dependency directories;
- no running process has its working directory inside it (one lsof scan, compared by
  directory identity; if lsof cannot establish this, the run deletes nothing);
- nothing in it (outside the dependency directories) changed in the last --idle-hours;
- its registered path leads to that registration's own checkout: a linked checkout of
  this repository whose Git directory records that path, at the listed HEAD and branch.

Only the checkout's own directories named node_modules are deleted: at its root and up
to two levels below (e.g. app/node_modules, packages/x/node_modules), reached without
following a symlink or entering .git or another repository, holding no tracked files
and no repository anywhere inside.
Sources, branches, commits and the worktree registration are untouched, so `npm ci`
restores them.

Usage: prune-worktree-deps.py --repo <main checkout> [--root <worktrees dir>]...
       [--remote-main origin/main] [--idle-hours 24] [--apply]
Without --apply it only reports what it would delete (with sizes). With --apply each
dependency directory is first moved into a staging directory created beside it
(instant), then all are removed concurrently.
"""

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

DEP_DIR = "node_modules"


def run(args, cwd=None, check=True):
    return subprocess.run(args, cwd=cwd, check=check, capture_output=True, text=True).stdout


def worktrees(repo):
    out = run(["git", "worktree", "list", "--porcelain"], cwd=repo)
    items, cur = [], {}
    for line in out.splitlines() + [""]:
        if not line:
            if cur:
                items.append(cur)
            cur = {}
        elif line.startswith("worktree "):
            cur["path"] = Path(line[9:])
        elif line.startswith("HEAD "):
            cur["head"] = line[5:]
        elif line.startswith("branch "):
            cur["branch"] = line[7:].removeprefix("refs/heads/")
    return items


def merged_heads(repo):
    try:
        out = run(["gh", "pr", "list", "--state", "merged", "--limit", "1000",
                   "--json", "headRefName,headRefOid"], cwd=repo)
    except (subprocess.CalledProcessError, FileNotFoundError) as error:
        print(f"warning: could not list merged PRs ({error}); using ancestry only", file=sys.stderr)
        return set(), set()
    rows = json.loads(out)
    return {r["headRefName"] for r in rows}, {r["headRefOid"] for r in rows}


class ProcessStateUnknown(Exception):
    """Running processes' working directories could not be established."""


def dir_id(path):
    st = os.stat(path)
    return st.st_dev, st.st_ino


def cwd_records(output):
    """The file records of `lsof -F` output as {field letter: bytes}. Fields are LF-terminated and
    each begins with its one-letter identifier; a record starts at its f (descriptor) field."""
    records, current = [], None
    for line in output.split(b"\n"):
        tag, value = line[:1], line[1:]
        if tag == b"p":
            current = None
        elif tag == b"f":
            current = {}
            records.append(current)
        elif tag and current is not None:
            current[tag] = value
    return records


def locate(record):
    """The real path of the directory a cwd record describes, once its name is shown to be that
    directory: lsof escapes some characters, and a cwd may have been deleted or replaced, so an
    existing path of the same spelling can be a different directory."""
    try:
        dev, ino, name = int(record[b"D"], 16), int(record[b"i"]), os.fsdecode(record[b"n"])
    except (KeyError, ValueError) as error:
        raise ProcessStateUnknown(f"lsof gave an incomplete working-directory record {record!r}") from error
    # Resolve first and verify the resolved path, the one whose ancestors are then walked.
    resolved = Path(os.path.realpath(name))
    try:
        if not name.startswith("/"):
            raise FileNotFoundError(name)
        found = dir_id(resolved)
    except OSError as error:
        raise ProcessStateUnknown(f"lsof reported a working directory that does not exist as written: {name!r}") from error
    if found != (dev, ino):
        raise ProcessStateUnknown(f"lsof reported a working directory as {name!r}, but that path is a different directory")
    return resolved


def active_dirs():
    """Identities (device, inode) of every running process's working directory and its ancestors, from lsof.

    Directories are compared by identity, not by spelling, so symlinked registrations and case or
    Unicode differences cannot hide a process. Raises ProcessStateUnknown when lsof cannot run or
    exits with an error, or when a working directory cannot be placed (see locate): "no process
    found" must never stand in for "no process could be seen".
    """
    try:
        # A UTF-8 locale, so lsof prints non-ASCII names as they are rather than escaped.
        result = subprocess.run(["lsof", "-a", "-d", "cwd", "-FDin"], capture_output=True,
                                env={**os.environ, "LC_ALL": "C.UTF-8"})
    except OSError as error:
        raise ProcessStateUnknown(f"lsof could not run ({error})") from error
    if result.returncode != 0:
        detail = result.stderr.decode(errors="replace").strip() or "no message"
        raise ProcessStateUnknown(f"lsof exited with status {result.returncode} ({detail})")
    ids, seen = set(), set()
    for record in cwd_records(result.stdout):
        current = locate(record)
        for directory in (current, *current.parents):
            if directory in seen:
                break
            seen.add(directory)
            try:
                ids.add(dir_id(directory))
            except OSError as error:
                raise ProcessStateUnknown(f"cannot identify {directory} ({error})") from error
    return ids


def same_dir(a, b):
    """Whether two paths name the same directory; when either cannot be read, assume they might."""
    try:
        return dir_id(a) == dir_id(b)
    except OSError:
        return True


def has_process_inside(path, active):
    """Whether a running process's working directory is path or below it."""
    try:
        return dir_id(path) in active
    except OSError:
        return True  # cannot place it, so keep it


def looks_like_repository(dirnames, filenames):
    """Whether a directory with these entries is a checkout root (.git) or a bare repository (HEAD,
    objects, refs). Names are case-folded, as a case-insensitive volume resolves them."""
    dirs = {d.casefold() for d in dirnames}
    files = {f.casefold() for f in filenames}
    return ".git" in dirs or ".git" in files or ({"objects", "refs"} <= dirs and "head" in files)


def is_repository(directory):
    try:
        entries = list(os.scandir(directory))
    except OSError:
        return True  # cannot tell, so do not treat it as this checkout's own
    dirnames = [e.name for e in entries if e.is_dir(follow_symlinks=False)]
    return looks_like_repository(dirnames, [e.name for e in entries if e.name not in dirnames])


def holds_repository(install):
    """The first repository found anywhere in an install (symlinks are not followed), or None. A
    repository cloned into node_modules is someone's work, not a reinstallable dependency. Raises
    OSError when part of the install cannot be read, since absence must be seen, not assumed. This
    walks every directory of the install, so it runs only for a worktree that passes every other check."""
    def fail(error):
        raise error
    for dirpath, dirnames, filenames in os.walk(install, onerror=fail):
        if looks_like_repository(dirnames, filenames):
            return Path(dirpath)
    return None


def dep_dirs(path):
    """The checkout's own dependency directories, at its root and up to two levels below.

    The walk does not follow symlinks, enter .git or another repository (a checkout with its own
    .git, or a bare repository), or descend into an install it has selected, so no directory
    returned contains another. What lies inside a selected install is checked in assess.
    """
    found = []

    def walk(directory, depth):
        try:
            entries = list(os.scandir(directory))
        except OSError:
            return
        for entry in entries:
            child = Path(entry.path)
            if entry.name == ".git" or not entry.is_dir(follow_symlinks=False) or is_repository(child):
                continue  # not a directory of this checkout's own (a repository's contents are its own)
            if entry.name == DEP_DIR:
                found.append(child)
            elif depth < 2:
                walk(child, depth + 1)

    walk(path, 0)
    return found


def leads_to_registration(path, wt, common_dir):
    """Whether the registered path is the root of the checkout that supplies this row's evidence: a
    linked checkout of this repository (same common Git directory) whose Git directory records this
    path (`gitdir`), at the row's HEAD and branch. A path that now leads to a plain directory, the main
    checkout, another repository's checkout or another checkout of this one does not. A registration
    recorded relatively and reached through a symlink fails this check and is kept."""
    try:
        top, git_dir, common, head = run(["git", "rev-parse", "--path-format=absolute", "--show-toplevel",
                                          "--absolute-git-dir", "--git-common-dir", "HEAD"], cwd=path).splitlines()
        recorded = (Path(git_dir) / "gitdir").read_text().strip()
        branch = run(["git", "symbolic-ref", "-q", "HEAD"], cwd=path, check=False).strip().removeprefix("refs/heads/")
    except (subprocess.CalledProcessError, ValueError, OSError):
        return False
    recorded = os.path.normpath(os.path.join(git_dir, recorded))
    return (recorded == os.path.normpath(path / ".git") and same_dir(top, path) and same_dir(common, common_dir)
            and head == wt.get("head") and (branch or None) == wt.get("branch"))


def inside(root, relative, ids):
    """Whether root/relative, or a directory above it below root, is one of the directories in ids,
    by identity (so case or other spelling aliases of an install are recognised). Symlinks are not
    followed: a link to an install is not inside it. None when the path cannot be read."""
    path = root / os.fsdecode(relative)
    try:
        while path != root:
            st = os.lstat(path)
            if (st.st_dev, st.st_ino) in ids:
                return True
            path = path.parent
    except OSError:
        return None
    return False


def changes_and_tracked(path, deps):
    """From one NUL-delimited status and index read: the number of changes outside the installs (any
    tracked change, and untracked paths not inside a selected install), and whether any tracked file
    lies inside an install. Paths are compared by identity, never parsed as pathspecs or matched as
    substrings. Raises CalledProcessError when Git cannot report."""
    ids = {dir_id(d) for d in deps}
    # Explicit options, so repository configuration cannot hide untracked files or submodule changes.
    status = subprocess.run(["git", "status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignore-submodules=none"],
                            cwd=path, check=True, capture_output=True).stdout
    entries = status.split(b"\0")
    changes, i = 0, 0
    while i < len(entries):
        entry = entries[i]
        i += 1
        if not entry:
            continue
        code, name = entry[:2], entry[3:]
        if code[:1] in (b"R", b"C"):
            i += 1  # the original path of a rename or copy follows
        if code != b"??" or inside(path, name, ids) is not True:
            changes += 1
    index = subprocess.run(["git", "ls-files", "-z"], cwd=path, check=True, capture_output=True).stdout
    # Only an entry with a component that case-folds to node_modules can be inside an install (Git
    # does not track through symlinks), so only those are checked by identity.
    tracked = any(inside(path, name, ids) is not False for name in index.split(b"\0")
                  if any(part.casefold() == DEP_DIR for part in os.fsdecode(name).split("/")))
    return changes, tracked


def recently_changed(path, hours):
    cutoff = time.time() - hours * 3600
    for dirpath, dirnames, filenames in os.walk(path):
        dirnames[:] = [d for d in dirnames if d not in (DEP_DIR, ".git")]
        for name in filenames:
            try:
                if os.lstat(os.path.join(dirpath, name)).st_mtime > cutoff:
                    return True
            except OSError:
                pass
    return False


def size_bytes(path):
    out = run(["du", "-sk", str(path)], check=False)
    return int(out.split()[0]) * 1024 if out else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", required=True, type=Path)
    ap.add_argument("--root", action="append", type=Path, default=[],
                    help="only consider worktrees under these directories (default: all but the main checkout)")
    ap.add_argument("--remote-main", default="origin/main")
    ap.add_argument("--idle-hours", type=float, default=24)
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    repo = args.repo.resolve()
    run(["git", "fetch", "--quiet", "origin"], cwd=repo, check=False)
    merged_names, merged_oids = merged_heads(repo)
    try:
        active = active_dirs()
    except ProcessStateUnknown as error:
        sys.exit(f"error: cannot tell which worktrees have running processes: {error}; nothing was deleted")
    roots = [r.resolve() for r in args.root]
    common_dir = run(["git", "rev-parse", "--path-format=absolute", "--git-common-dir"], cwd=repo).strip()
    candidates, seen = [], set()
    for wt in worktrees(repo):
        if not wt["path"].exists() or same_dir(wt["path"], repo):
            continue
        if roots and not any(wt["path"].resolve().is_relative_to(r) for r in roots):
            continue
        try:
            key = dir_id(wt["path"])
        except OSError:
            continue
        if key in seen:
            # Several registrations lead to one checkout: it is assessed (and renamed) once, through
            # the first; the registration check decides whether that row's evidence is its own.
            continue
        seen.add(key)
        candidates.append(wt)

    def assess(wt):
        path = wt["path"]
        deps = dep_dirs(path)
        if not deps:
            return None
        name = wt.get("branch") or f"detached {wt.get('head', '')[:9]}"
        ancestor = subprocess.run(["git", "merge-base", "--is-ancestor", wt.get("head", "HEAD"), args.remote_main],
                                  cwd=repo, capture_output=True).returncode == 0
        reasons = []
        if not leads_to_registration(path, wt, common_dir):
            reasons.append("the registered path does not lead to its own checkout")
        if not (ancestor or wt.get("branch") in merged_names or wt.get("head") in merged_oids):
            reasons.append("not merged")
        try:
            changes, tracked = changes_and_tracked(path, deps)
            if changes:
                reasons.append(f"{changes} uncommitted change(s)")
            if tracked:
                reasons.append("tracked files in an install")
        except (subprocess.CalledProcessError, OSError):
            reasons.append("git status failed")
        if has_process_inside(path, active):
            reasons.append("process running inside")
        if not reasons and recently_changed(path, args.idle_hours):
            reasons.append(f"changed in the last {args.idle_hours:g}h")
        if not reasons:
            try:
                found = next(filter(None, map(holds_repository, deps)), None)
                if found:
                    reasons.append(f"a repository inside {found.relative_to(path)}")
            except OSError as error:
                reasons.append(f"an install could not be read in full ({error})")
        size = 0 if reasons or args.apply else sum(size_bytes(d) for d in deps)
        return path, name, deps, reasons, size

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = [r for r in pool.map(assess, candidates) if r]

    doomed = []
    for path, name, deps, reasons, size in sorted(results, key=lambda r: r[0].name):
        if reasons:
            print(f"keep   {path.name:45} {name}: {', '.join(reasons)}")
        elif args.apply:
            for d in deps:
                # A staging directory this run creates, so the rename never replaces an existing path.
                staging = Path(tempfile.mkdtemp(prefix=f".{DEP_DIR}.deleting-", dir=d.parent))
                os.rename(d, staging / DEP_DIR)
                doomed.append(staging)
            print(f"delete {path.name:45} {name}: {len(deps)} dir(s)")
        else:
            print(f"would delete {path.name:45} {name}: {len(deps)} dir(s), {size / 2**30:.1f} GiB")

    if args.apply:
        procs = [subprocess.Popen(["rm", "-rf", str(d)]) for d in doomed]
        failed = [d for d, p in zip(doomed, procs) if p.wait() != 0]
        print(f"removed {len(doomed) - len(failed)} of {len(doomed)} dependency directories")
        for d in failed:
            print(f"failed to remove {d}", file=sys.stderr)
    else:
        print(f"would free {sum(r[4] for r in results if not r[3]) / 2**30:.1f} GiB")


if __name__ == "__main__":
    main()
