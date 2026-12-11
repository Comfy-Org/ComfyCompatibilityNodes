# ComfyUI-Inspire-Pack: upstream fix

Base commit: 2f36f941076d29155b3b73b1b4f2b97a1aae61b1 (the acceptance suite's pin, 1 Dec 2026). State: fixed upstream.

## What breaks
ComfyUI's frontend sets `node.imgs` to `undefined` when a node's preview fails to load, and before it loads a newly picked, uploaded, dropped or pasted image. The `imgs` setter that `js/image_util.js` defines on Load Image //Inspire then reads `v[0]` and throws "Cannot read properties of undefined (reading '0')". It happens on the classic canvas and on Nodes 2.0 alike.

## What the author should change
Store an empty value as it is, without converting it to the widget's base64 value. `upstream.patch` does this in the setter: +6 / -1 lines in `js/image_util.js`.

## Upstream status
Upstream fixed the same bug in 7700f10 (2 Dec 2026, "Load Image (Inspire) - ... a picked or uploaded file never reached the node", #299): its setter now returns early on an empty value. The patch only applies to the pinned commit; upstream's current head (36dd621, version 1.26) has the fix and no longer takes this patch. Moving the suite's pin past 7700f10 makes this folder unnecessary.

No compat node is provided.
