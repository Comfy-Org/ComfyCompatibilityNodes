import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode, CompatPack, Upstream

UPSTREAM = Upstream(repo="https://example.invalid/pack", base_commit="0" * 40)


def node(original="Original", compat="Original (Compat)"):
    return CompatNode(original_type=original, compat_type=compat, issue="broken")


def test_a_pack_keeps_its_nodes_as_a_tuple():
    assert CompatPack(cnr_id="example-pack", upstream=UPSTREAM, nodes=[node()]).nodes == (node(),)


def test_a_compat_type_must_differ_from_its_original():
    with pytest.raises(ValueError, match="must differ"):
        node(compat="Original")


def test_an_original_is_declared_once_per_pack():
    with pytest.raises(ValueError, match="declared once"):
        CompatPack(cnr_id="example-pack", upstream=UPSTREAM, nodes=[node(), node(compat="Other")])


def test_cnr_id_must_be_lowercase():
    with pytest.raises(ValueError, match="lowercase"):
        CompatPack(cnr_id="Example-Pack", upstream=UPSTREAM)


@pytest.mark.parametrize("state, valid", [(None, True), ("prepared", True), ("fixed upstream", True), ("PR open", False)])
def test_upstream_state(state, valid):
    if valid:
        assert Upstream(repo="r", base_commit="c", state=state).state == state
    else:
        with pytest.raises(ValueError, match="one of"):
            Upstream(repo="r", base_commit="c", state=state)
