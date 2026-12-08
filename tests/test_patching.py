import subprocess

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import PATCH_AUTHOR
from ComfyCompatibilityNodes.comfy_compat.patching import write_patch


def git(checkout, *args):
    return subprocess.run(["git", "-C", str(checkout), *args], check=True, capture_output=True, text=True).stdout


@pytest.fixture
def clone(tmp_path, monkeypatch):
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(tmp_path / "no-global-gitconfig"))
    monkeypatch.setenv("GIT_CONFIG_NOSYSTEM", "1")
    checkout = tmp_path / "original"
    checkout.mkdir()
    git(checkout, "init", "--quiet")
    git(checkout, "config", "user.useConfigOnly", "true")
    (checkout / "node.js").write_text("node.onDrawForeground = draw\n")
    git(checkout, "add", "-A")
    git(checkout, "-c", "user.name=Upstream", "-c", "user.email=upstream@example.invalid",
        "commit", "--quiet", "-m", "base")
    return checkout


def head(checkout):
    return git(checkout, "rev-parse", "HEAD").strip()


def test_the_fix_is_written_as_the_compat_author_and_the_clone_is_left_clean(clone, tmp_path, monkeypatch):
    monkeypatch.setenv("GIT_AUTHOR_NAME", "Developer")
    monkeypatch.setenv("GIT_AUTHOR_EMAIL", "developer@example.invalid")
    for key, value in [("format.from", "Developer <developer@example.invalid>"), ("format.signOff", "true"),
                       ("format.thread", "shallow"), ("format.cc", "developer@example.invalid"),
                       ("format.to", "developer@example.invalid"),
                       ("format.headers", "X-Developer: developer@example.invalid"),
                       ("commit.gpgsign", "true"), ("gpg.program", "false")]:
        git(clone, "config", key, value)
    base = head(clone)
    (clone / "node.js").write_text("node.addDOMWidget('slider', 'div', slider)\n")
    (clone / "slider.js").write_text("export const slider = 1\n")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, base, "Draw the slider as a DOM widget", patch)
    text = patch.read_text()
    assert text.splitlines()[1] == f"From: {PATCH_AUTHOR}"
    assert "eveloper" not in text
    assert text.endswith("+export const slider = 1\n")
    assert "Subject: [PATCH] Draw the slider as a DOM widget" in text
    assert "+node.addDOMWidget('slider', 'div', slider)" in text and "slider.js" in text
    assert head(clone) == base
    assert git(clone, "status", "--porcelain") == ""
    assert (clone / "node.js").read_text() == "node.onDrawForeground = draw\n"


def test_a_fix_to_a_crlf_file_keeps_its_carriage_returns_and_applies(clone, tmp_path):
    (clone / "node.py").write_bytes(b"x = 1\r\n")
    git(clone, "add", "-A")
    git(clone, "-c", "user.name=Upstream", "-c", "user.email=upstream@example.invalid",
        "commit", "--quiet", "-m", "crlf")
    base = head(clone)
    (clone / "node.py").write_bytes(b"x = 2\r\n")
    patch = tmp_path / "upstream.patch"
    write_patch(clone, base, "Fix x", patch)
    git(clone, "apply", str(patch))
    assert (clone / "node.py").read_bytes() == b"x = 2\r\n"


def test_a_clone_not_at_the_base_commit_is_refused_untouched(clone, tmp_path):
    (clone / "node.js").write_text("fixed\n")
    with pytest.raises(ValueError, match="must be checked out at"):
        write_patch(clone, "0" * 40, "subject", tmp_path / "upstream.patch")
    assert (clone / "node.js").read_text() == "fixed\n"
    assert not (tmp_path / "upstream.patch").exists()


def test_a_patch_that_cannot_be_written_leaves_the_fix_in_the_clone(clone, tmp_path):
    base = head(clone)
    (clone / "node.js").write_text("fixed\n")
    with pytest.raises(OSError):
        write_patch(clone, base, "subject", tmp_path / "missing-folder" / "upstream.patch")
    assert head(clone) == base
    assert (clone / "node.js").read_text() == "fixed\n"
    assert git(clone, "diff", "--cached") == ""


def test_a_fix_that_cannot_be_committed_is_left_unstaged_in_the_clone(clone, tmp_path):
    base = head(clone)
    hook = clone / ".git" / "hooks" / "pre-commit"
    hook.write_text("#!/bin/sh\necho 'lint failed' >&2\nexit 1\n")
    hook.chmod(0o755)
    (clone / "node.js").write_text("fixed\n")
    with pytest.raises(RuntimeError, match="git .*commit.* failed: lint failed"):
        write_patch(clone, base, "subject", tmp_path / "upstream.patch")
    assert head(clone) == base
    assert (clone / "node.js").read_text() == "fixed\n"
    assert git(clone, "diff", "--cached") == ""


def test_a_clone_without_a_fix_is_refused_with_gits_reason(clone, tmp_path):
    with pytest.raises(RuntimeError, match="nothing to commit"):
        write_patch(clone, head(clone), "subject", tmp_path / "upstream.patch")
    assert not (tmp_path / "upstream.patch").exists()
