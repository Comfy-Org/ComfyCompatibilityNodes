# <Pack name>: upstream fix

| | |
| --- | --- |
| Issue | NC-xx (FRONT-nnnn): <what the user sees on Nodes 2.0, and why> |
| Patch | `upstream.patch`, authored by Comfy Compatibility <compat@comfy.org> |
| Upstream base commit | `<sha>` |
| State | not prepared yet / prepared / sent / merged upstream / fixed upstream |

## What the author should change
<The change in plain words.>

## How the compat node retires
The `broken_signature` in `__init__.py` reads `<file>` for `<broken pattern>`. Once that code is
gone (and the node is still defined), the compat node is deprecated and users are offered the swap
back. Releasing the fix as version `fixed_in`, or listing the node in the pack's
`[tool.comfy] nodes2_compatible`, retires it too.

We only prepare this patch. Nobody opens PRs, issues or forks on the upstream repo.
