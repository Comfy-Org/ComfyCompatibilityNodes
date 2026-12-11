# Objective checks: /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-rev2-out

Range `d1983d57102600baf17de417383fe7d4db353303..2731e1e8a70e7dab85a6fe9d510872e5588df5cb` (merge-base of `d1983d5710`). Added lines: 14 production, 268 test. Hit lists: `/Users/ben/popbot/workspaces/dirk4/review/nc06/round2-outside-in/oc/hits.tsv`; per row and file: `/Users/ben/popbot/workspaces/dirk4/review/nc06/round2-outside-in/oc/per-file.tsv`.
Kind: **M** a hit is a no. **H** each hit is read and listed as fixed, or dismissed with a reason. **R** judgement.

| Row | Kind | Hits prod / other | First hits |
| --- | --- | --- | --- |
| C1 | M | 0 / 0 |  |
| C1.jsdoc-long | M | 0 / 0 |  |
| C1.jsdoc-not-export | H | 0 / 1 | src/lib/litegraph/src/LGraphCanvas.gesture.test.ts:1412 const PAST_A: Point = [125, 70] |
| C2 | M | 0 / 0 |  |
| C3 | M | 0 / 0 |  |
| C4 | M | 0 / 0 |  |
| C5 | M | 0 / 2 | browser_tests/tests/vueNodes/interactions/node/domWidgetDrag.spec.ts:13 const node = window.app!.graph.nodes.f;browser_tests/tests/vueNodes/interactions/node/domWidgetDrag.spec.ts:29 const { canvas } = window.app! |
| C6 | H | 0 / 0 |  |
| C7 | H | 0 / 0 |  |
| C8 | M | 0 / 0 |  |
| C8.warn | H | 0 / 0 |  |
| C9 | M | 0 / 0 |  |
| C10 | H | 1 / 2 | src/lib/litegraph/src/LGraphCanvas.gesture.test.ts file changed under src/lib/litegraph;src/lib/litegraph/src/LGraphCanvas.ts file changed under src/lib/litegraph;src/lib/litegraph/src/__fixtures__/canvasHarness.ts file changed under src/lib/litegraph |
| C11 | M | 0 / 0 |  |
| C11.typed | H | 0 / 0 |  |
| C12.alias | H | 0 / 0 |  |
| C12 | H | 0 / 0 |  |
| C13 | H | 0 / 0 |  |
| C14 | H | 0 / 0 |  |
| C15 | H | 0 / 0 |  |
| C16 | R | - | read every registration, pack callback call, public entry and value handed to a pack |
| C17 | R | - | read every registration, pack callback call, public entry and value handed to a pack |
| C18 | R | - | read every registration, pack callback call, public entry and value handed to a pack |
| C19 | R | - | read every registration, pack callback call, public entry and value handed to a pack |
| C20 | H | 0 / 0 |  |
| C21 | R | - | see objective-checks.md |
| C22 | R | - | see objective-checks.md |
| C23 | R | - | see objective-checks.md |
| C24 | R | - | see objective-checks.md |
| C25 | H | 0 / 0 |  |
| C26 | R | - | read every reportError call the diff adds |
| C27 | H | 0 / 0 |  |
| C28 | R | - | see objective-checks.md |
| C29 | R | - | see objective-checks.md |
| C30 | R | - | see objective-checks.md |
| C31 | R | - | see objective-checks.md |
| C32 | R | - | see objective-checks.md |
| C33 | H | 0 / 0 |  |
| C34 | R | - | read the contract file |
| C35 | M | 0 / 0 |  |
| C36 | H | 0 / 0 |  |
| C37 | H | 0 / 0 |  |
| C38 | H | 0 / 0 |  |
| C39 | R | - | read every await, then, microtask or timer inside a load or remote scope |
| C40 | H | 0 / 0 |  |
| T1 | R | - | remove each behaviour and run; MUTATION=N adds a mutation sample |
| T2 | H | 0 / 0 |  |
| T3 | R | - | read |
| T4 | R | - | read |
| T5 | M | 0 / 0 |  |
| T5.fails | H | 0 / 0 |  |
| T6 | M | 0 / 0 |  |
| T6.mock | R | 0 / 0 |  |
| T6.remote | M | 0 / 0 |  |
| T7 | M | 0 / 0 |  |
| T7.fake-timers | H | 0 / 0 |  |
| T8 | M | 0 / 0 |  |
| T9 | R | - | see objective-checks.md |
| T10 | R | - | see objective-checks.md |
| T11 | R | - | see objective-checks.md |
| T12 | R | - | see objective-checks.md |
| T13 | R | - | see objective-checks.md |
| T14 | R | - | see objective-checks.md |
| T15 | R | - | see objective-checks.md |
| T16 | R | - | see objective-checks.md |
| T17 | R | - | see objective-checks.md |
| T18 | R | - | see objective-checks.md |
| T19 | R | - | see objective-checks.md |
| T20 | R | - | see objective-checks.md |
| T21 | R | - | see objective-checks.md |
| T22 | R | - | see objective-checks.md |
| W1 | R | - | read each W2 hit and the JSDoc of each changed symbol |
| W2 | H | 0 / 0 |  |
| W3 | R | - | see objective-checks.md |

| G8 baseline | State | Counts |
| --- | --- | --- |
| oxlint-suppressions.json | same | base 954, head 954 |
| eslint-suppressions.json | same | base 38, head 38 |
| tools/expected-failures/baseline.json | same | base 17, head 17 |
| .fallow-baselines/dead-code.json | same | base 527, head 527 |
| .fallow-baselines/dupes.json | same | base 21, head 21 |
| .fallow-baselines/health.json | same | base 1152, head 1152 |

S1: non-test lines and files under the API folders (.ts and .vue; tests and /simulacra/ left out):
  src/platform/extApi/: +0 -0 lines in 0 changed files
  src/platform/extApi at head: 0 non-test lines in 0 files
  src/platform/nodeApi/: +0 -0 lines in 0 changed files
  src/platform/nodeApi at head: 0 non-test lines in 0 files

No command run. GATES=1, E2E=1, E2E_CLOUD_URL or MUTATION=N runs them in /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-rev2-out.
