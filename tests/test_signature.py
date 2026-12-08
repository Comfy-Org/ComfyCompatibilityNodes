import pytest

from ComfyCompatibilityNodes.comfy_compat import SignatureCheck, is_signature_fixed, signature

CHECK = SignatureCheck("js/*.js", r"\bonDrawForeground\s*=", r"""name === ["']mxSlider["']""")


def write(root, files):
    for name, text in files.items():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_text(text)
    return root


@pytest.mark.parametrize("files, expected", [
    pytest.param({"js/a.js": "if (nodeData.name === 'mxSlider') node.onDrawForeground = f"}, False, id="broken"),
    pytest.param({"js/a.js": "if (nodeData.name === 'mxSlider') addDOMWidget()"}, True, id="fixed"),
    pytest.param({"js/a.js": "name === 'mxSlider'", "js/b.js": "x.onDrawForeground = f"}, False,
                 id="broken-in-another-matched-file"),
    pytest.param({"js/a.js": "addDOMWidget()"}, False, id="node-no-longer-defined"),
    pytest.param({"web/a.js": "name === 'mxSlider'"}, False, id="file-moved"),
    pytest.param({}, False, id="no-files"),
])
def test_check(tmp_path, files, expected):
    assert CHECK.is_fixed(write(tmp_path, files)) is expected


def test_bad_regex_counts_as_not_fixed(tmp_path):
    write(tmp_path, {"js/a.js": "name === 'mxSlider'"})
    assert SignatureCheck("js/a.js", "(", "mxSlider").is_fixed(tmp_path) is False


def test_unreadable_file_counts_as_not_fixed(tmp_path):
    (tmp_path / "js").mkdir()
    (tmp_path / "js" / "a.js").write_bytes(b"\xff\xfe name === 'mxSlider'")
    assert CHECK.is_fixed(tmp_path) is False


def test_every_check_must_read_fixed(tmp_path):
    write(tmp_path, {"js/a.js": "name === 'mxSlider'", "py/n.py": "class mxSlider: draw = True"})
    checks = signature(CHECK, ("py/n.py", r"draw = True", r"class mxSlider"))
    assert is_signature_fixed(checks, tmp_path) is False
    assert is_signature_fixed(checks[:1], tmp_path) is True


@pytest.mark.parametrize("checks", [None, ()])
def test_no_signature_never_reads_fixed(tmp_path, checks):
    assert is_signature_fixed(checks, tmp_path) is False
