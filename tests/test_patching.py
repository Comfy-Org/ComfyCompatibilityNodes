import os
import subprocess

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import PATCH_AUTHOR
from ComfyCompatibilityNodes.comfy_compat.patching import write_patch

BASE_NODE_JS = "import { app } from 'comfy'\nnode.onDrawForeground = draw\nexport default node\n"
HOSTILE_CONFIG = [
    ("user.name", "Developer"), ("user.email", "developer@example.invalid"),
    ("format.from", "Developer <developer@example.invalid>"), ("format.signOff", "true"),
    ("format.thread", "shallow"), ("format.cc", "developer@example.invalid"),
    ("format.to", "developer@example.invalid"), ("format.headers", "X-Developer: developer@example.invalid"),
    ("format.subjectPrefix", "RFC"), ("format.numbered", "true"), ("format.useAutoBase", "true"),
    ("format.coverLetter", "true"), ("format.attach", "developer"), ("format.signature", "Developer"),
    ("format.noprefix", "true"), ("diff.srcPrefix", "developer/"), ("diff.context", "0"),
    ("commit.gpgsign", "true"), ("gpg.program", "false"),
]


def git(checkout, *args):
    return subprocess.run(["git", "-C", str(checkout), *args], check=True, capture_output=True, text=True).stdout


def commit(checkout, subject):
    git(checkout, "add", "-A")
    git(checkout, "-c", "user.name=Upstream", "-c", "user.email=upstream@example.invalid",
        "commit", "--quiet", "-m", subject)


@pytest.fixture
def global_config(tmp_path, monkeypatch):
    for name in git(tmp_path, "rev-parse", "--local-env-vars").split():
        monkeypatch.delenv(name, raising=False)
    path = tmp_path / "developer-gitconfig"
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(path))
    monkeypatch.setenv("GIT_CONFIG_NOSYSTEM", "1")
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path / "developer-xdg"))
    return path


@pytest.fixture
def clone(tmp_path, global_config):
    checkout = tmp_path / "original"
    checkout.mkdir()
    git(checkout, "init", "--quiet")
    git(checkout, "config", "user.useConfigOnly", "true")
    (checkout / "node.js").write_text(BASE_NODE_JS)
    commit(checkout, "base")
    return checkout


def head(checkout):
    return git(checkout, "rev-parse", "HEAD").strip()


@pytest.mark.parametrize("scope", ["global", "clone"])
def test_the_fix_is_written_as_the_compat_author_and_the_clone_is_left_clean(
    clone, tmp_path, global_config, monkeypatch, scope
):
    monkeypatch.setenv("GIT_AUTHOR_NAME", "Developer")
    monkeypatch.setenv("GIT_COMMITTER_EMAIL", "developer@example.invalid")
    monkeypatch.setenv("GIT_DIFF_OPTS", "-u0")
    hooks = tmp_path / "developer-hooks"
    hooks.mkdir()
    for hook, script in [("pre-commit", "exit 1"), ("commit-msg", "echo 'Signed-off-by: Developer' >> \"$1\"")]:
        (hooks / hook).write_text(f"#!/bin/sh\n{script}\n")
        (hooks / hook).chmod(0o755)
    where = ["--file", str(global_config)] if scope == "global" else []
    for key, value in [*HOSTILE_CONFIG, ("core.hooksPath", str(hooks))]:
        git(clone, "config", *where, key, value)
    base = head(clone)
    (clone / "node.js").write_text(BASE_NODE_JS.replace("node.onDrawForeground = draw", "node.addDOMWidget(slider)"))
    (clone / "slider.js").write_text("export const slider = 1\n")
    git(clone, "add", "-N", "slider.js")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, base, "Draw the slider as a DOM widget", patch)
    text = patch.read_text()
    assert text.splitlines()[1] == f"From: {PATCH_AUTHOR}" == "From: Comfy Compatibility <compat@comfy.org>"
    assert text.count("\nSubject: ") == 1 and "Subject: [PATCH] Draw the slider as a DOM widget\n" in text
    assert "eveloper" not in text and "base-commit" not in text and "Signed-off-by" not in text
    assert "diff --git a/node.js b/node.js\n" in text
    assert "+node.addDOMWidget(slider)\n" in text
    assert text.endswith("+export const slider = 1\n")
    assert head(clone) == base
    assert git(clone, "status", "--porcelain", "--untracked-files=all") == ""
    assert (clone / "node.js").read_text() == BASE_NODE_JS
    git(clone, "apply", str(patch))
    assert (clone / "slider.js").read_text() == "export const slider = 1\n"


def test_a_fix_to_a_crlf_file_keeps_its_carriage_returns_and_applies(clone, tmp_path):
    (clone / "node.py").write_bytes(b"x = 1\r\n")
    commit(clone, "crlf")
    base = head(clone)
    (clone / "node.py").write_bytes(b"x = 2\r\n")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, base, "Fix x", patch)
    git(clone, "apply", str(patch))
    assert (clone / "node.py").read_bytes() == b"x = 2\r\n"


def test_a_clone_checked_out_with_crlf_endings_patches_only_the_fixed_line(clone, tmp_path, global_config):
    (clone / "node.py").write_bytes(b"x = 1\ny = 1\n")
    commit(clone, "lf")
    base = head(clone)
    git(clone, "config", "--file", str(global_config), "core.autocrlf", "true")
    (clone / "node.py").unlink()
    git(clone, "checkout", "--", "node.py")
    assert (clone / "node.py").read_bytes() == b"x = 1\r\ny = 1\r\n"
    (clone / "node.py").write_bytes(b"x = 2\r\ny = 1\r\n")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, base, "Fix x", patch)
    assert b"-x = 1\n+x = 2\n y = 1\n" in patch.read_bytes()


def test_a_same_size_edit_in_the_same_instant_as_the_index_is_still_found(clone, tmp_path):
    git(clone, "config", "core.trustctime", "false")
    os.utime(clone / "node.js", (1_000_000_000, 1_000_000_000))
    git(clone, "update-index", "--refresh")
    cached = (clone / "node.js").stat()
    (clone / "node.js").write_text(BASE_NODE_JS.replace("draw", "drew"))
    for path in (clone / "node.js", clone / ".git" / "index"):
        os.utime(path, ns=(cached.st_atime_ns, cached.st_mtime_ns))
    patch = tmp_path / "upstream.patch"
    write_patch(clone, head(clone), "subject", patch)
    assert "+node.onDrawForeground = drew\n" in patch.read_text()


def test_a_git_environment_the_developer_exported_does_not_redirect_the_clone(clone, tmp_path, monkeypatch):
    other = tmp_path / "other"
    other.mkdir()
    git(other, "init", "--quiet")
    monkeypatch.setenv("GIT_DIR", str(other / ".git"))
    monkeypatch.setenv("GIT_WORK_TREE", str(other))
    base = subprocess.run(["git", "-C", str(clone), "--git-dir", str(clone / ".git"), "rev-parse", "HEAD"],
                          check=True, capture_output=True, text=True).stdout.strip()
    (clone / "node.js").write_text("fixed\n")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, base, "subject", patch)
    assert "+fixed\n" in patch.read_text()


def test_files_the_developer_ignores_globally_are_not_refused(clone, tmp_path, global_config):
    ignore = tmp_path / "developer-ignore"
    ignore.write_text(".DS_Store\n")
    git(clone, "config", "--file", str(global_config), "core.excludesFile", str(ignore))
    (clone / ".DS_Store").write_text("finder\n")
    (clone / "node.js").write_text("fixed\n")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, head(clone), "subject", patch)
    text = patch.read_text()
    assert "+fixed\n" in text
    assert ".DS_Store" not in text


def test_untracked_files_are_refused_with_the_clone_untouched(clone, tmp_path):
    (clone / "node.js").write_text("fixed\n")
    (clone / "__pycache__").mkdir()
    (clone / "__pycache__" / "node.pyc").write_text("junk\n")
    with pytest.raises(ValueError, match=r"git add -N: \['__pycache__/node.pyc'\]"):
        write_patch(clone, head(clone), "subject", tmp_path / "upstream.patch")
    assert (clone / "node.js").read_text() == "fixed\n"
    assert not (tmp_path / "upstream.patch").exists()


def test_a_subfolder_of_the_clone_is_refused(clone, tmp_path):
    (clone / "sub").mkdir()
    (clone / "sub" / "kept.js").write_text("x\n")
    commit(clone, "sub")
    (clone / "node.js").write_text("fixed\n")
    with pytest.raises(ValueError, match="must be the top folder"):
        write_patch(clone / "sub", head(clone), "subject", tmp_path / "upstream.patch")
    assert (clone / "node.js").read_text() == "fixed\n"


def test_a_failing_git_command_is_reported_and_the_clone_is_left_as_it_was(clone, tmp_path):
    base = head(clone)
    (clone / "node.js").write_text("fixed\n")
    (clone / "node.js").chmod(0)
    try:
        with pytest.raises(RuntimeError, match="git add --update failed: .*node.js"):
            write_patch(clone, base, "subject", tmp_path / "upstream.patch")
    finally:
        (clone / "node.js").chmod(0o644)
    assert (clone / "node.js").read_text() == "fixed\n"
    assert not (tmp_path / "upstream.patch").exists()


def test_a_clone_not_at_the_base_commit_is_refused_untouched(clone, tmp_path):
    (clone / "node.js").write_text("fixed\n")
    with pytest.raises(ValueError, match="must be checked out at"):
        write_patch(clone, "0" * 40, "subject", tmp_path / "upstream.patch")
    assert (clone / "node.js").read_text() == "fixed\n"
    assert not (tmp_path / "upstream.patch").exists()


def test_a_patch_that_cannot_be_written_leaves_the_clone_as_it_was(clone, tmp_path):
    base = head(clone)
    (clone / "node.js").write_text("fixed\n")
    (clone / "slider.js").write_text("new\n")
    git(clone, "add", "-N", "slider.js")
    before = git(clone, "status", "--porcelain")
    with pytest.raises(OSError):
        write_patch(clone, base, "subject", tmp_path / "missing-folder" / "upstream.patch")
    assert head(clone) == base
    assert git(clone, "status", "--porcelain") == before
    assert (clone / "node.js").read_text() == "fixed\n"


def test_a_clone_without_a_fix_is_refused(clone, tmp_path):
    with pytest.raises(ValueError, match="has no fix"):
        write_patch(clone, head(clone), "subject", tmp_path / "upstream.patch")
    assert not (tmp_path / "upstream.patch").exists()


def test_a_linked_worktree_of_the_clone_is_patched(clone, tmp_path):
    base = head(clone)
    worktree = tmp_path / "worktree"
    git(clone, "worktree", "add", "--quiet", "--detach", str(worktree))
    (worktree / "node.js").write_text("fixed\n")
    patch = tmp_path / "upstream.patch"
    write_patch(worktree, base, "subject", patch)
    assert "+fixed\n" in patch.read_text()
    assert git(worktree, "status", "--porcelain") == ""


@pytest.mark.parametrize("subject", ["", "   "])
def test_a_blank_subject_is_refused_untouched(clone, tmp_path, subject):
    (clone / "node.js").write_text("fixed\n")
    with pytest.raises(ValueError, match="subject must not be blank"):
        write_patch(clone, head(clone), subject, tmp_path / "upstream.patch")
    assert (clone / "node.js").read_text() == "fixed\n"
    assert not (tmp_path / "upstream.patch").exists()
