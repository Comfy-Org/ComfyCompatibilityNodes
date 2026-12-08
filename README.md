# Comfy Compatibility Nodes

This pack provides Nodes 2.0-safe stand-ins for custom nodes that don't work on Nodes 2.0. Each stand-in runs the original node's own code and has the same inputs and outputs, so swapping is lossless in both directions.

Nothing is swapped silently. When a workflow with an affected node opens while Nodes 2.0 is on, ComfyUI asks:

> Some nodes in this workflow are incompatible with the latest version of ComfyUI. Would you like to use Comfy compatible replacement nodes until the pack author provides an update?

With Nodes 2.0 on, you can also swap a single node from its **Repair** menu. Undo restores the original. Classic-canvas users are never asked, because the originals work there. Stand-ins keep working on the classic canvas, so you can switch renderers after accepting.

Every stand-in comes with a patch for the original pack (`compat/<cnr_id>/upstream.patch`, listed in [PATCHES.md](PATCHES.md)). Once the installed original is fixed, the stand-in is marked deprecated and ComfyUI offers to swap back to the original node.

**We only collect patches.** Nobody opens PRs, issues or forks on, or comments on, any upstream pack repo. Patches are authored as `Comfy Compatibility <compat@comfy.org>`.

## Requirements
- ComfyUI with the `compatibility` node replacement kind (stacked on Comfy-Org/ComfyUI#17871).
- A ComfyUI frontend that offers compatibility replacements (stacked on Comfy-Org/ComfyUI_frontend#24054 and #23917).
- The original pack must be installed. A folder whose original pack is missing registers nothing.

## Layout
```
__init__.py              loads compat/*/ and registers their nodes and replacements
comfy_compat/            helpers: compat_node, signature, CompatPack, Upstream, the gate, the loader
compat/<cnr_id>/         one folder per original pack (its registry id, lowercase)
  __init__.py            PACK = CompatPack(...)
  web/                   the Nodes 2.0-safe frontend (DOM widgets, standard widgets, badges)
  upstream.patch         the fix for the original pack, against Upstream.base_commit
  UPSTREAM.md            the issue, the patch, the base commit, the state, what the author should change
node_replacements.json   generated: what the frontend offers when this pack is not installed
PATCHES.md               generated: every node's issue, patch, base commit and state
upstream_status.json     written by the nightly job: nodes whose broken code is gone upstream
scripts/                 generate.py, make_patch.py, fetch_pinned.py, check_upstream.py
template/                copy this folder to start a new compat/<cnr_id>/
tests/
```
`WEB_DIRECTORY` is `./compat`, so every `compat/<cnr_id>/web/*.js` is loaded as a frontend extension. Each file should act only on its own compatibility types.

## The contract for a compat folder
```python
PACK = CompatPack(
    cnr_id="comfyui-mxtoolkit",                    # the original's [project].name, lowercase = folder name
    upstream=Upstream(
        repo="https://github.com/Smirnov75/ComfyUI-mxToolkit",
        base_commit="7f7a0e58...",                 # the pinned acceptance commit upstream.patch applies to
        state=None,                                # None until upstream.patch exists, then one of
    ),                                             # "prepared" | "sent" | "merged upstream" | "fixed upstream"
    fixed_in=None,                                 # the original's first release with the fix, once known
    nodes=[
        compat_node(
            "mxSlider", "mxSlider (Compat)",
            display_name="Slider (mxToolkit, compatible)",
            issue="NC-01 (FRONT-4441): ...",
            broken_signature=signature(
                # (path glob relative to the pack root, regex for the broken code, regex proving the node is defined)
                ("js/Slider.js", r"\bonDrawForeground\s*=", r"""nodeData\.name\s*===\s*["']mxSlider["']"""),
            ),
        ),
    ],
)
```
- `compat_node` is for Python originals. The class looks the original up in `NODE_CLASS_MAPPINGS` when it is first used, so it takes its schema and execution from the original and doesn't depend on load order. Only V1 originals are supported.
- `frontend_compat_node(original, compat, issue=..., broken_signature=...)` is for frontend-only originals. Your `web/` JS registers the compat type.
- `CompatPack(..., extensions=[compat_extension("<name>", issue=..., broken_signature=...)])` is for a fix that is not a node, e.g. a guard or an autocomplete hook in `web/`. It is listed in PATCHES.md and gets the same signature tests and retirement rule; the marker lists it by name. Its JS loads whatever the server decides, so it must switch itself off unless `GET /comfy_compat/status` reports it active:
  ```json
  { "<cnr_id>": { "installed": true, "version": "1.2.0",
                  "items": { "<node type or extension name>": { "fixed": false, "active": true } } } }
  ```
- The node id, links, widget values and `properties` are kept on swap. The frontend checks that the two schemas are identical before it offers the swap.

## When a compat node retires
The pack checks each node at load time, reading the installed original from disk (`custom_nodes/*/pyproject.toml`). A node counts as **fixed** when any one of these holds:
1. **Its source no longer has the broken code (the main rule).** Every check in `broken_signature` must read fixed:
   - its glob matches at least one file, and every matched file is readable;
   - the "defined" regex matches in at least one of them;
   - the "broken" regex matches in none.

   Anything uncertain counts as not fixed: a missing or moved file, a read error, a bad regex, or the node not found. Built or minified bundles may use `broken_signature=None`; they retire by version or marker only.
2. **Its version:** the installed version is at least `fixed_in`.
3. **The optional marker:** the original's pyproject lists the node in `[tool.comfy] nodes2_compatible = ["mxSlider", ...]`. A patch may add this line.

| Original pack | Nodes | `NodeReplace` entries |
| --- | --- | --- |
| not installed (or `.disabled`) | none | none |
| installed, node not fixed | `<Type> (Compat)` | `<Type>` → `<Type> (Compat)`, `kind="compatibility"`, `old_pack=<cnr_id>` |
| installed, node fixed | `<Type> (Compat)`, `DEPRECATED` | `<Type> (Compat)` → `<Type>`, `kind="deprecated"`, `old_pack="comfycompatibilitynodes"` |

- Compatibility entries are offered only for installed nodes, and are never applied to API prompts.
- When a swap is accepted, the frontend records the original in `properties.compat_original`. If the workflow is later opened without this pack, it offers the swap back to the original, or names the original pack as missing.
- Known limit: frontend-only nodes don't get the deprecated swap back yet, because a frontend-only type has no server definition to mark deprecated.

**This pack not installed:** the frontend reads `node_replacements.json` (from a remote-config URL) to offer installing this pack. Nothing can be read from disk there, so that offer is gated by `fixed_in` only. After the install and restart, this pack's own gate re-checks every signal before the user is asked to swap.

## Adding a replacement
1. Copy `template/` to `compat/<cnr_id>/` and fill in `PACK`.
2. Put the Nodes 2.0 frontend in `web/`. Use only supported APIs: no canvas draw hooks and no `widget.last_y`.
3. Write the fix in a clone of the original at `base_commit`, then run `python scripts/make_patch.py <cnr_id> <clone>`. That commits the fix as `Comfy Compatibility <compat@comfy.org>`, writes `upstream.patch` and resets the clone; nothing is pushed. Set `Upstream.state="prepared"`.
4. Fill in `UPSTREAM.md`, then run `python scripts/generate.py` to update `node_replacements.json` and `PATCHES.md`.
5. Run the tests against the pinned originals:
   ```
   python scripts/fetch_pinned.py /tmp/pinned
   COMFY_COMPAT_PACKS_DIR=/tmp/pinned python -m pytest
   ```
   Every node's signature must read broken on the pinned original, and fixed with `upstream.patch` applied. Every compat node's schema must equal its original's. The generated files must be up to date.

Each pack's work goes on its own branch, `compat/<cnr_id>`, and reaches `main` through a PR to this repo.

## CI and the nightly job
- `ci.yml` fetches the pinned originals and runs every test, so a bad regex or a stale generated file can't merge.
- `upstream-signatures.yml` runs nightly. It clones each original's upstream default branch read-only, runs the signatures, and records "fixed upstream at `<sha>`" in `upstream_status.json` and `PATCHES.md`, in this repo only. When a node flips, set `fixed_in` and release.
