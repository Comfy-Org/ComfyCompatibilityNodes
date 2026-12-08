# <Pack name>: upstream fix

Pinned commit: <sha> (version <x.y.z>).

## What breaks on Nodes 2.0
<What the user sees, and the cause code (NC-xx).>

## What the author should change
<The change in plain words. The patch is `upstream.patch`, against the pinned commit.>

## Version gate
Once the fix is released, set `fixed_in` in `__init__.py` to that version. Users on that
version or later are offered the swap back to the original node.
