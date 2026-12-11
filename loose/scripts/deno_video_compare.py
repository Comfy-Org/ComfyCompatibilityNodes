import sys
from pathlib import Path

t = Path(sys.argv[1]).read_text(encoding="utf-8")
out = Path(sys.argv[2])


def cut(text, old, new, count=1):
    assert text.count(old) == count, (old[:80], text.count(old))
    return text.replace(old, new)


t = cut(t, 'import { app } from "../../scripts/app.js";\nimport { api } from "../../scripts/api.js";\n',
        'import { app } from "../../../scripts/app.js";\nimport { api } from "../../../scripts/api.js";\n'
        'import { scopedExtension } from "../compatExtension.js";\n')
t = cut(t, 'const NODE_NAME = "DenoVideoCompare";', 'const NODE_NAME = "DenoVideoCompare (Compat)";')
t = cut(t, """app.registerExtension({
  name: "Deno.VideoCompare",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE_NAME) return;

""", """app.registerExtension(scopedExtension({
  pack: "comfyui-deno-custom-nodes",
  name: "DenoVideoCompare",
  types: [NODE_NAME],
  async beforeRegisterNodeDef(nodeType) {
""")
t = cut(t, """      disposeVideoCompareNode(this);
      return onRemoved?.apply(this, arguments);
    };
  },
});
""", """      disposeVideoCompareNode(this);
      return onRemoved?.apply(this, arguments);
    };
  },
}));
""")

hook = t.index('if (typeof window !== "undefined" && typeof window.__DENO_VIDEO_COMPARE_TEST_HOOK__')
t = t[:hook].rstrip("\n") + "\n"

t = cut(t, """    node.onDrawBackground = function () {
      const result = originalDraw?.apply(this, arguments);
      const state = this.__dvp;
      if (state && !state.destroyed && state.dom?.root?.isConnected) {
        const shouldResume = state.detached && state.resumeOnAttach;
        ensureAnimationLoop(this);
        if (shouldResume) {
          state.resumeOnAttach = false;
          startPlayback(this);
        }
      }
      return result;
    };
  }
""", """    node.onDrawBackground = function () {
      const result = originalDraw?.apply(this, arguments);
      resumeWhenAttached(this);
      return result;
    };
  }
  if (!st.attachObserver && st.dom?.root && typeof ResizeObserver === "function") {
    st.attachObserver = new ResizeObserver(() => resumeWhenAttached(node));
    st.attachObserver.observe(st.dom.root);
  }
""")
t = cut(t, """function hydrateFromWidgets(node, state) {""", """function resumeWhenAttached(node) {
  const state = node.__dvp;
  if (state && !state.destroyed && state.dom?.root?.isConnected) {
    const shouldResume = state.detached && state.resumeOnAttach;
    ensureAnimationLoop(node);
    if (shouldResume) {
      state.resumeOnAttach = false;
      startPlayback(node);
    }
  }
}

function hydrateFromWidgets(node, state) {""")
t = cut(t, """  state.destroyed = true;
  state.playing = false;
""", """  state.destroyed = true;
  state.playing = false;
  state.attachObserver?.disconnect();
  state.attachObserver = null;
""")

header = (
    "/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_video_compare.js at e5b4fe12, GNU General Public "
    "License v3.0 (see LICENSE). Modified by Comfy Compatibility: registered for its stand-in only, without the test "
    "hook. The pack resumes the comparison after its DOM root re-attaches only from onDrawBackground, which Nodes 2.0 "
    "never calls; here a ResizeObserver on the root runs the same resume when the root is laid out again, and the "
    "draw hook stays. */\n"
)
out.write_text(header + t, encoding="utf-8")
