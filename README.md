# Comfy Compatibility Nodes

This pack provides Nodes 2.0-safe stand-ins for custom nodes that don't work on Nodes 2.0. Each stand-in runs the original node's own code and has the same inputs and outputs, so swapping is lossless in both directions.

Nothing is swapped silently. When a workflow with an affected node opens while Nodes 2.0 is on, ComfyUI asks:

> Some nodes in this workflow are incompatible with the latest version of ComfyUI. Would you like to use Comfy compatible replacement nodes until the pack author provides an update?

You can also swap a single node from its **Repair** menu. Undo restores the original.

When the original pack releases a fix, the stand-in is marked deprecated, and ComfyUI offers to swap back to the original node.

## Requirements
- ComfyUI with the `compatibility` node replacement kind (stacked on Comfy-Org/ComfyUI#17871).
- A ComfyUI frontend that offers compatibility replacements (stacked on Comfy-Org/ComfyUI_frontend#24054 and #23917).
- The original pack must be installed. A folder whose original pack is missing registers nothing.

## Layout
```
__init__.py            loads compat/*/ and registers their nodes and replacements
comfy_compat/          helpers: compat_node, CompatPack, the version gate, the loader
compat/<cnr_id>/       one folder per original pack (its registry id, lowercase)
  __init__.py          PACK = CompatPack(cnr_id=..., fixed_in=..., nodes=[...])
  web/                 the Nodes 2.0-safe frontend (DOM widgets, standard widgets, badges)
  upstream.patch       the fix for the pack author, against the pinned commit
  UPSTREAM.md          what breaks, what the author should change, the pinned commit
template/              copy this folder to start a new compat/<cnr_id>/
tests/
```
`WEB_DIRECTORY` is `./compat`, so every `compat/<cnr_id>/web/*.js` is loaded as a frontend extension. A file there should act only on its own compatibility types.

## Adding a replacement
1. Copy `template/` to `compat/<cnr_id>/`, where `<cnr_id>` is the original pack's `[project].name` in lowercase.
2. Declare each node:
   - `compat_node("<OriginalType>", "<OriginalType> (Compat)", display_name=...)` for Python nodes. The class looks the original up in `NODE_CLASS_MAPPINGS` when first used, so it takes its schema and `execute` from the original and doesn't depend on load order. Only V1 originals are supported.
   - `frontend_compat_node(...)` for frontend-only originals (no Python class). Your `web/` JS registers the new type.
3. Put the Nodes 2.0 frontend in `web/`. Use only supported APIs: no canvas draw hooks and no `widget.last_y`.
4. Write `upstream.patch` and `UPSTREAM.md`.
5. Leave `fixed_in=None` until the author releases the fix, then set it to that version.
6. Run the tests, including the schema check against the real pack:
   ```
   COMFY_COMPAT_PACKS_DIR=/path/to/custom_nodes PYTHONPATH=/path/to/ComfyUI python -m pytest
   ```

Each pack's work goes on its own branch, `compat/<cnr_id>`.

## What gets registered
The pack finds the original by reading `custom_nodes/*/pyproject.toml` on disk.

| Original pack | Nodes | `NodeReplace` entries |
| --- | --- | --- |
| not installed (or `.disabled`) | none | none |
| installed, below `fixed_in` (or `fixed_in=None`, or version unknown) | `<Type> (Compat)` | `<Type>` → `<Type> (Compat)`, `kind="compatibility"`, `old_pack=<cnr_id>` |
| installed, at or above `fixed_in` | `<Type> (Compat)`, `DEPRECATED` | `<Type> (Compat)` → `<Type>`, `kind="deprecated"`, `old_pack="comfycompatibilitynodes"` |

Compatibility entries are offered only for installed nodes and are never applied to API prompts. When a swap is accepted, the frontend records the original in `properties.compat_original`. If a workflow is later opened without this pack, it offers the swap back to the original, or names the original pack as missing.

Known limit: frontend-only nodes don't get the deprecated swap back yet, because a frontend-only type has no server definition to mark deprecated.
