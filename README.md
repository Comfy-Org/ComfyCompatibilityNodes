# Comfy Compatibility Nodes

This pack provides Nodes 2.0-safe stand-ins for custom nodes that don't work on Nodes 2.0. Each stand-in runs the original node's own code, or, where a V3 stand-in sets `execute`, a reviewed replacement for it, and has the same inputs and outputs, so swapping keeps every link and widget value. A node that adds widgets or inputs when it loads, such as a LoRA stack's rows, keeps them only on a frontend that configures a swapped node from the saved one.

Nothing is swapped silently. When a workflow with an affected node opens while Nodes 2.0 is on, ComfyUI asks:

> Some nodes in this workflow are incompatible with the latest version of ComfyUI. Would you like to use Comfy compatible replacement nodes until the pack author provides an update?

With Nodes 2.0 on, you can also swap a single node from its **Repair** menu. Undo restores the original. Classic-canvas users are never asked, because the originals work there. A stand-in still runs on the classic canvas, but without the original pack's canvas UI (a stand-in mxSlider shows its raw widgets). A frontend with **Use Original Node** offers the swap back from a stand-in's Repair menu, on either canvas.

Each folder can carry a patch for the original pack (`compat/<pack id>/upstream.patch`). [PATCHES.md](PATCHES.md) lists every patch, including those not prepared yet.

**We only collect patches.** Nothing in this repo contacts an upstream pack repo. The `sent` state records that a person sent the patch to the author from an official Comfy account. Patches are authored as `Comfy Compatibility <compat@comfy.org>`.

**Stand-ins are not retired automatically.** Nothing on a user's machine decides that an original is fixed. How a maintainer confirms a fix and retires a stand-in is still open.

## Requirements
- ComfyUI with the `compatibility` node replacement kind (stacked on Comfy-Org/ComfyUI#17871).
- A ComfyUI frontend that offers compatibility replacements (stacked on Comfy-Org/ComfyUI_frontend#24054 and #23917), and that configures a swapped node from the saved one; without that, a swap drops any widget or input the node added when it loaded.
- The original pack must be installed. A folder whose original pack is missing registers nothing.

## Layout
```
__init__.py              loads compat/*/ and registers their nodes and replacements
comfy_compat/            declarations, the delegate node class, the loader, registration, the patch index, patching
compat/<pack id>/        one folder per original pack: its registry id (cnr_id), lowercase
  __init__.py            PACK = CompatPack(...)
  upstream.patch         the fix for the original pack, against Upstream.base_commit
  UPSTREAM.md            what the author should change, in plain words
  overrides.py           optional: execute overrides for V3 stand-ins, imported when ComfyUI first reads one's execute, not at load
web/compatExtension.js   scopedExtension() for web/<pack id>/ files; globalExtension() and importPackScript() for web/global/ modules
web/package.json         marks web/ as ES modules for Node.js, which runs the tests/web/ tests
web/<pack id>/           frontend code for that pack's stand-ins, if they need any
web/global/<pack id>.js  an approved global module, listed under Global modules below
PATCHES.md               generated: every node's issue, patch, base commit and state
scripts/                 generate.py, make_patch.py
template/                copy this folder to start a new compat/<pack id>/
tests/                   pytest; runs tests/web/*.test.mjs when node is on PATH, which must then be 20.10 or later
```

## Frontend code for a stand-in
`WEB_DIRECTORY = "./web"`, so ComfyUI serves `web/` and loads every `.js` file in it, whether or not that folder's original pack is installed. Each file therefore acts only on its own folder's stand-ins:
```js
import { app } from '../../../scripts/app.js'
import { scopedExtension } from '../compatExtension.js'

app.registerExtension(
  scopedExtension({
    pack: 'comfyui-mxtoolkit',                     // this folder's name
    name: 'titleButtons',                          // registered as Comfy.Compat.comfyui-mxtoolkit.titleButtons
    types: ['mxSeed (Compat)', 'mxStop (Compat)'], // only this pack's stand-ins
    nodeCreated(node) {}                           // runs only for those types
  })
)
```
- `scopedExtension` accepts only the hooks `beforeRegisterNodeDef` (matched on `nodeData.name`), `nodeCreated` and `loadedGraphNode` (matched on `node.comfyClass`), and only types ending in ` (Compat)`. Anything app-wide, such as `setup`, throws when the file loads, as does a hook that isn't a function, a `types` value that isn't a non-empty list or a `pack` or `name` that isn't a non-empty string: the browser console shows the error, and neither that extension nor any after it in the same file is registered.
- `widgetAugmentations` takes the list a frontend with declarative widget augmentations (Comfy-Org/ComfyUI_frontend#23413) reads from an extension. Each entry is copied when the file loads, with its functions bound to it, so later changes to it don't reach the frontend. A `target` naming a `nodeType` must name one of `types`; a `target` function is called only for widgets of those types. An entry the frontend would drop (not an object, no string `id`, an unknown `kind`, a missing target, a missing function or string label, or a text completion's `delimiters`, `minQueryLength` or `openOnClick` of the wrong type or range), an empty `id`, or an `id` listed twice throws when the file loads. A frontend without that feature ignores the field, so the stand-in's widgets have no augmentations there and its hooks run as before.
- A stand-in is registered only when its original pack is installed, so code for a folder whose original is missing matches nothing and does nothing.
- Import everything relatively, as above. `compatExtension.js` sits under this pack's install folder, whose name varies, and ComfyUI may be served under a path prefix. A file in a nested folder needs one more `../`.
- Nothing else global either: no patching of LiteGraph or app prototypes, and no listeners outside the node's own widgets.
- `tests/test_web.py` checks every `.js` and `.mjs` file in `web/`: its folder must match a `compat/<pack id>/`, every extension it registers must be written as `registerExtension(scopedExtension({ pack: '<its folder>', ...`, every `(Compat)` type it names must be one of that folder's stand-ins, and every import must be relative. A module that only exports helpers for the folder's other files registers nothing and is allowed. These are text checks that catch mistakes, not a sandbox; review still decides.

## Global modules
A global module fixes an original pack's own widgets, not a stand-in, so it can't be scoped to `(Compat)` types. Each one is an approved exception to the rules above and is listed here; `tests/test_web.py` refuses any other file in `web/global/`.
```js
app.registerExtension(
  globalExtension({
    pack: 'comfyui-custom-scripts',     // the file's name; registered as Comfy.Compat.global.comfyui-custom-scripts.<name>
    name: 'autocomplete',
    detect: packIsOnWithoutOwnCompletion,           // synchronous: the original pack is on and doesn't fix this itself
    beforeRegisterNodeDef() { return importPackWords() },   // one-off loading the module needs; the frontend waits for it
    widgetAugmentations: [{ id: 'words', kind: 'text-completion', target: isPackPrompt, suggest }]
  })
)
```
- `globalExtension` accepts only `beforeRegisterNodeDef`, which must be a function, and runs it only while `detect()` returns true. `detect` must be synchronous: a promise counts as true. It isn't given `setup` because `setup` runs once, before a pack turned on later has loaded, whereas the frontend calls `beforeRegisterNodeDef` again for every node definition when it loads more packs; do one-off work there, once. The frontend waits for a promise it returns. Don't copy node definitions there: other extensions can still change a definition after this hook, so read what the pack would act on from `LiteGraph.registered_node_types[type].nodeData` when it is needed. Each widget augmentation needs a `target` function, is checked and copied as `scopedExtension` does, and applies only while `detect()` is true.
- `importPackScript(api, entry, path)` imports `path` from the one pack folder ComfyUI serves that also serves `entry`, at the URL the frontend loaded it from, so the module shares the original pack's state instead of loading its own copy. It resolves undefined when no folder, or more than one, serves both, and rejects when the listing or the import fails.
- No patching of LiteGraph, app or pack prototypes, and no listeners on the page, the canvas or the app: a global module contributes only through a frontend API, and listens only to objects it creates itself.

Approved:
- `web/global/comfyui-custom-scripts.js`: ComfyUI-Custom-Scripts' prompt autocomplete attaches to the classic textarea, which Nodes 2.0 doesn't show. This module offers the pack's own word lists (custom words, embeddings, LoRAs, per-input words) as a `text-completion` on the multiline STRING inputs the pack completes that a node definition declares, while Nodes 2.0 is on, because the frontend also shows a text completion on the classic textarea, next to the pack's own popup. It stands down while the pack's extension is turned off or brings its own widget augmentations. It needs a frontend whose text completions take `{ label, insert }` items and `suggest(query, { widget, textAfter })`; on one without, every suggestion fails.
  - Not covered: widgets made at runtime rather than from a node definition (the Note node, a Primitive node's value, other packs' `ComfyWidgets.STRING` widgets); prompts promoted to a subgraph node, whose target names the subgraph rather than the inner node; App mode and the properties panel while Nodes 2.0 is off, because a target can't tell them from the classic textarea.
  - Not carried over: the per-word info dialogs, the hint, priority and value pills, the caret offset, the pack's Tab and Enter insertion settings (the frontend inserts on Enter and closes on Tab), and more than the frontend's 8 suggestions.
  - The filter repeats the pack's private `#getFilteredWords`, and finding the pack reads the deprecated `app.extensions`, so a change to either in the pack or the frontend needs this module changed too.
- `web/global/comfyui_custom_nodes_alekpet.js`: AlekPet's speak and recognize buttons are a canvas widget that positions a page overlay from classic canvas coordinates, so on Nodes 2.0 they don't sit on the prompt. When the pack's speech setting is on, this module offers Speak text and Recognize speech as `text-action`s on the same text areas the pack picks, on Nodes 2.0 only, because on the classic canvas the pack's own buttons still work. Speak uses the voice settings chosen in the pack; a second click cancels. Recognize keeps the widget's `nodeLocator` from the click (a frontend with the node locator in the augmented widget) and, when the speech is recognized, replaces the text in one undo step; if the node or widget is gone, or the text changed while listening, it writes nothing and warns once. A second click stops listening. It stands down while the pack's extension is turned off or brings its own widget augmentations. Not carried over: saving the recorded audio, the per-node clear and save toggles (recognition always replaces the text, the pack's default), and the buttons' speaking and listening states.

## The contract for a compat folder
```python
from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-mxtoolkit",                    # the original's registry id, lowercase; also this folder's name
    upstream=Upstream(
        repo="https://github.com/Smirnov75/ComfyUI-mxToolkit",
        base_commit="7f7a0e58...",                 # the upstream commit upstream.patch applies to
        state=None,                                # None until upstream.patch exists, then one of
    ),                                             # "prepared" | "sent" | "merged upstream" | "fixed upstream"
    nodes=[
        CompatNode(
            original_type="mxSlider",
            compat_type="mxSlider (Compat)",
            display_name="Slider (mxToolkit, compatible)",
            issue="The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown.",
        ),
    ],
    other_folders=[],                              # other custom_nodes folder names, lowercase (comfy-mtb lists "comfy_mtb")
)
```
- The compat class delegates the attributes ComfyUI reads from a V1 node (`V1_NODE_ATTRIBUTES` in `comfy_compat/delegate.py`), except `FUNCTION`, which runs the original, and `RELATIVE_PYTHON_MODULE`, which stays the compat pack's. Each class read looks the original up in `NODE_CLASS_MAPPINGS`, never at import, so load order doesn't matter; an instance keeps the original instance it was created with. The original must be a V1 class loaded from one of the pack's installed folders (its `RELATIVE_PYTHON_MODULE`); otherwise the compat node is invalid. Execution is the original instance's own `FUNCTION` method, so an async original stays async.
- `compat_type` must end in ` (Compat)`; `CompatNode` refuses any other name, because `scopedExtension` and `tests/test_web.py` recognise stand-ins by that suffix.
- A stand-in for a V3 original (`io.ComfyNode`) sets `v3=True`, because its class is built before the original loads. It is an `io.ComfyNode` whose schema is the original's `define_schema()` with the stand-in's `node_id` and `display_name`; its `INPUT_TYPES` is the original's, and its `execute` runs the original's on a locked clone of the original that holds the stand-in's hidden inputs, so `super()`, the original's helpers and `cls.hidden` work as they do in the original. Anything else ComfyUI reads is the stand-in's own: `OUTPUT_NODE`, `CATEGORY` and the like come from the schema, `FUNCTION` follows `execute`, and `RELATIVE_PYTHON_MODULE` is this pack's, so an original that sets one of these as a class attribute is not followed. An original that defines `validate_inputs`, `fingerprint_inputs`, `check_lazy_status` or `IS_CHANGED` is refused, as is a V1 original declared `v3=True` or a V3 original declared without it.
- A V3 stand-in that must run differently sets `execute="<name>"`, a function in `compat/<pack id>/overrides.py` called as `fn(original_module, cls, **inputs)`, where `original_module` is the module that defines the original class and `cls` is that same locked clone of the original. `overrides.py` is imported the first time ComfyUI reads the stand-in's `execute` (its first `/object_info`, or its first prompt when no frontend asked), not while this pack loads; a missing module or function makes the stand-in invalid there.
- A stand-in whose only difference is that it uses core's widgets sets `core_widgets=True`: its `INPUT_TYPES()` is a deep copy of the original's with every input's `widgetType` removed, in required and optional inputs at any depth. Use it only when core has a widget for each such input's type: a `widgetType` then only picks which widget is shown, so the input's type and stored value stay the original's and a swap keeps every value. An input whose type has no core widget gets a socket and no widget, and the frontend's interface check refuses that swap. Everything else is still delegated.
- A folder with only an upstream patch and no stand-in nodes sets `issue="<what the patch fixes>"` instead of `nodes`. PATCHES.md still lists it.
- `state` is set by hand. Nothing in this pack reads upstream repos.
- The original is found by its custom_nodes folder name, lowercased: `cnr_id` (a registry install uses the registry id as the folder name) or one of `other_folders` (a git clone uses the repo name, which can differ, as `comfy_mtb` does from `comfy-mtb`). Each entry's `old_pack` is the folder actually found, which is what the frontend compares with the node's `python_module`. If the original is installed under more than one of the names, each gets its own entry. A folder named anything else is not matched.
- Every compat folder's `__init__.py` is imported at load to read its folder names, so it imports only from `comfy_compat.declarations` and runs no code beyond building `PACK` (plain constants are fine).

| Original pack | Nodes | `NodeReplace` entries |
| --- | --- | --- |
| not installed, or `.disabled` | none | none |
| installed | `<Type> (Compat)` | `<Type>` → `<Type> (Compat)`, `kind="compatibility"`, `old_pack=<the folder found>` |

- Entries are registered while this pack loads. If the running ComfyUI doesn't support the `compatibility` kind (or has no node replacement API), none are registered and one error is logged.
- Compatibility entries are offered only for installed nodes, and are never applied to API prompts.
- A saved workflow that uses a stand-in depends on this pack and on the original pack: a stand-in is only registered when its original is installed. The swap back is the frontend's **Use Original Node**, which the frontend derives from the compatibility entry, so this pack registers nothing more for it.
- Known limit: if the original pack is on disk but doesn't load (an import error, `--disable-all-custom-nodes` without it in the whitelist, a Manager policy, or any other reason ComfyUI skips it), its compat node is still registered and ComfyUI logs it as invalid on each `/object_info` request. The same happens if the pack loads but no longer registers the type from one of its folders as the kind its stand-in declares, V1 or V3 (the node was renamed, moved between V1 and V3, or taken over by another pack). This pack has no hook that runs after all packs have loaded.
- Single-file packs (`custom_nodes/<name>.py`) are not supported.

## Adding a replacement
1. Copy `template/` to `compat/<pack id>/` and fill in `PACK`.
2. Write the fix in a fresh clone of the original at `base_commit`, and mark any new file with `git add -N <file>`. Then run `python scripts/make_patch.py <pack id> <clone> "<commit subject>"`. The patch holds every change to a tracked file, authored as `Comfy Compatibility <compat@comfy.org>`; no commit hook runs and your git identity is not used. Pass the clone's top folder. Untracked files that git doesn't ignore are refused, so delete them (or mark them) first. On success, `upstream.patch` is written and the clone is back at `base_commit` with a clean work tree; on failure, its work tree, index and HEAD are left as they were. Nothing is pushed. Set `Upstream.state="prepared"`. The patch keeps carriage returns, so apply it with `git am --keep-cr` (or `git apply`); plain `git am` fails on CRLF files.
3. Say in `UPSTREAM.md` what the author should change, then run `python scripts/generate.py` to update `PATCHES.md`.
4. Run `python -m pytest` (pytest 8.4 or later). The generated files must be up to date, and a folder with a `state` must have its patch. Tests of V3 stand-ins need ComfyUI's `comfy_api`, so run them with ComfyUI's Python and `COMFYUI_PATH` set to that ComfyUI checkout; CI skips them.

Each pack's work goes on its own branch, `compat/<pack id>`, and reaches `main` through a PR to this repo.
