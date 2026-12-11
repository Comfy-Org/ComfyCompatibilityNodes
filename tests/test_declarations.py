import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode, CompatPack, Upstream

UPSTREAM = Upstream(repo="https://example.invalid/pack", base_commit="0" * 40)


def node(original="Original", compat="Original (Compat)"):
    return CompatNode(original_type=original, compat_type=compat, issue="broken")


def test_a_pack_keeps_its_nodes_as_a_tuple():
    assert CompatPack(cnr_id="example-pack", upstream=UPSTREAM, nodes=[node()]).nodes == (node(),)


def test_a_compat_type_must_differ_from_its_original():
    with pytest.raises(ValueError, match="must differ"):
        node(original="Original (Compat)", compat="Original (Compat)")


@pytest.mark.parametrize("second", [
    pytest.param(node(compat="Other (Compat)"), id="original_type"),
    pytest.param(node(original="Other"), id="compat_type"),
])
def test_each_original_and_compat_type_is_declared_once_per_pack(second, request):
    with pytest.raises(ValueError, match=f"each {request.node.callspec.id} must be declared once"):
        CompatPack(cnr_id="example-pack", upstream=UPSTREAM, nodes=[node(), second])


def test_a_compat_type_ends_in_compat_so_web_code_can_name_it():
    with pytest.raises(ValueError, match="must end in ' \\(Compat\\)'"):
        node(compat="OriginalV2")


def test_cnr_id_must_be_lowercase():
    with pytest.raises(ValueError, match="lowercase"):
        CompatPack(cnr_id="Example-Pack", upstream=UPSTREAM, nodes=[node()])


def test_a_pack_lists_its_registry_id_first_then_its_other_folders():
    pack = CompatPack(cnr_id="comfy-mtb", upstream=UPSTREAM, nodes=[node()], other_folders=["comfy_mtb"])
    assert pack.folders == ("comfy-mtb", "comfy_mtb")


@pytest.mark.parametrize("other_folders, message", [
    pytest.param(["Comfy_MTB"], "lowercase folder names", id="not-lowercase"),
    pytest.param([""], "lowercase folder names", id="empty"),
    pytest.param(["comfy-mtb"], "declared once", id="repeats-cnr_id"),
    pytest.param(["comfy_mtb", "comfy_mtb"], "declared once", id="repeated"),
    pytest.param("comfy_mtb", "not one string", id="a-string"),
])
def test_other_folders_are_distinct_lowercase_names(other_folders, message):
    with pytest.raises(ValueError, match=message):
        CompatPack(cnr_id="comfy-mtb", upstream=UPSTREAM, nodes=[node()], other_folders=other_folders)


@pytest.mark.parametrize("kwargs, message", [
    pytest.param({}, "declare stand-in nodes, global_module or", id="neither"),
    pytest.param({"nodes": [node()], "issue": "broken"}, "not both", id="both"),
    pytest.param({"issue": ""}, "declare stand-in nodes, global_module or", id="empty-issue"),
    pytest.param({"global_module": ""}, "declare stand-in nodes, global_module or", id="empty-global-module"),
])
def test_a_pack_declares_nodes_a_global_module_or_a_patch_only_issue(kwargs, message):
    with pytest.raises(ValueError, match=message):
        CompatPack(cnr_id="example-pack", upstream=UPSTREAM, **kwargs)


@pytest.mark.parametrize("field", ["issue", "global_module"])
def test_a_folder_without_stand_ins_keeps_what_it_fixes(field):
    assert getattr(CompatPack(cnr_id="example-pack", upstream=UPSTREAM, **{field: "broken"}), field) == "broken"


@pytest.mark.parametrize("state", [None, "prepared", "fixed upstream"])
def test_upstream_accepts_no_state_or_a_patch_state(state):
    assert Upstream(repo="r", base_commit="0" * 40, state=state).state == state


def test_upstream_refuses_any_other_state():
    with pytest.raises(ValueError, match="one of"):
        Upstream(repo="r", base_commit="0" * 40, state="PR open")


@pytest.mark.parametrize("base_commit", ["5ae6867a5b", "0" * 41, "A" * 40])
def test_upstream_refuses_anything_but_a_full_lowercase_hash(base_commit):
    with pytest.raises(ValueError, match="full 40-character"):
        Upstream(repo="r", base_commit=base_commit)


def test_a_compat_node_must_say_what_is_broken():
    with pytest.raises(ValueError, match="issue must say"):
        CompatNode(original_type="Original", compat_type="Original (Compat)", issue="")


@pytest.mark.parametrize(("kwargs", "message"), [
    ({"v3": True, "core_widgets": True}, "core_widgets is for V1 originals only"),
    ({"execute": "run"}, "execute must name a function in overrides.py, for a V3 stand-in"),
    ({"v3": True, "execute": "not a name"}, "execute must name a function in overrides.py, for a V3 stand-in"),
    ({"v3": True, "execute": ""}, "execute must name a function in overrides.py, for a V3 stand-in"),
    ({"v3": True, "execute": "class"}, "execute must name a function in overrides.py, for a V3 stand-in"),
])
def test_v3_options_are_refused_where_they_cannot_apply(kwargs, message):
    with pytest.raises(ValueError, match=message):
        CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken", **kwargs)


def test_a_v3_stand_in_may_name_an_execute_override():
    assert CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken", v3=True,
                      execute="run").execute == "run"
