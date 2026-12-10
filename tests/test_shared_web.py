import re

from _package import ROOT

NEW_FILE = re.compile(r"^diff --git a/(\S+) b/\1\nnew file mode [0-7]+\n(?:.*\n)*?@@ [^\n]*@@\n", re.MULTILINE)


def files_added_by(patch):
    """The path and text of each file the patch creates."""
    added = {}
    for match in NEW_FILE.finditer(patch):
        lines = []
        for line in patch[match.end():].splitlines(keepends=True):
            if not line.startswith("+"):
                break
            lines.append(line[1:])
        added[match.group(1)] = "".join(lines)
    return added


def shared_web_mismatches(root):
    """Files a pack's upstream patch adds under the name of one of its web/ files, but with other text."""
    mismatches = []
    for patch_file in sorted(root.glob("compat/*/upstream.patch")):
        web = root / "web" / patch_file.parent.name
        for path, text in files_added_by(patch_file.read_text(encoding="utf-8")).items():
            shared = web / path.rsplit("/", 1)[-1]
            if shared.is_file() and shared.read_text(encoding="utf-8") != text:
                mismatches.append(f"{patch_file.parent.name}: {path} differs from web/{web.name}/{shared.name}")
    return mismatches


def test_a_patch_ships_its_stand_ins_shared_web_files_unchanged():
    assert shared_web_mismatches(ROOT) == []


def test_a_shared_web_file_that_drifted_is_reported(tmp_path):
    (tmp_path / "compat" / "pack-a").mkdir(parents=True)
    (tmp_path / "web" / "pack-a").mkdir(parents=True)
    (tmp_path / "web" / "pack-a" / "gallery.js").write_text("export const a = 1\n", encoding="utf-8")
    (tmp_path / "compat" / "pack-a" / "upstream.patch").write_text(
        "diff --git a/web/gallery.js b/web/gallery.js\n"
        "new file mode 100644\n"
        "index 0000000..1111111\n"
        "--- /dev/null\n"
        "+++ b/web/gallery.js\n"
        "@@ -0,0 +1 @@\n"
        "+export const a = 2\n",
        encoding="utf-8",
    )

    assert shared_web_mismatches(tmp_path) == ["pack-a: web/gallery.js differs from web/pack-a/gallery.js"]
