# ComfyUI_Custom_Nodes_AlekPet: upstream fix

Base commit: 7bc4c10f2407ee63d5900b0e69c13cee41a11a1a. It is the acceptance-suite pin (`nodes2AcceptancePacks.json`). State: prepared.

## What breaks on Nodes 2.0
**Speak text & Recognition speech** (CLOSE-12 #8): when the pack's speech setting is on, each multiline prompt gets a hidden `speak_and_recognation_type` widget. Its button row is an element on `document.body`, which the widget's `draw` places over the classic prompt textarea. Nodes 2.0 doesn't draw the canvas widgets and shows its own textarea, so the prompt has no speech buttons. A row left over from the classic canvas stays where it was last drawn.

## What the author should change
In `extras_speech_and_recognition.js`, the extension declares two `text-action` widget augmentations, the frontend's declarative per-widget actions:
- **Speak text** speaks the prompt with the pack's own voice and settings (`speakSynthesisUtterance`), or cancels speech that is already playing.
- **Recognize speech** listens once, then writes what it heard back into that prompt. It finds the node again through `app.extensionManager.workflow.nodeLocatorIdToNode`, because the answer arrives after the click. A node locator names a node only in the workflow that is open, so it first checks that the active workflow is still the one it started in. If the workflow changed, the text changed or the node is gone while it was listening, it writes nothing and logs one warning for each reason. The write is one undo step (`emitBeforeChange` and `emitAfterChange`). The node's "clear text" checkbox value is honoured: replace by default, append when it is off.

Both actions target, on Nodes 2.0 only and only while the pack's setting is on, the multiline STRING inputs (not `forceInput`) of a node that has such a required input or a STRING output. That is the pack's own test in `onNodeCreated`. Recognize speech is offered only when the browser has speech recognition and the frontend passes the widget's node locator.

On Nodes 2.0, `onNodeCreated` adds no button-row widget, and the widget's `draw` hides the row. The classic canvas is unchanged.

## Not carried over
- Saving the recorded audio (the "save" checkbox and Save as) and the recording indicator. Text actions return text only.
- The speech settings dialog stays in the pack's setting row, unchanged.

## Frontend requirements
The text actions need frontend #23413 (draft) plus the completion items and options stacked on it (gap PR A), including `nodeLocator` on the widget and `extensionManager.workflow.nodeLocatorIdToNode`. Don't send this patch until they are released. On a frontend without them the pack's extension still loads, and the Nodes 2.0 prompt has no speech buttons, as today.

## Evidence
- `git apply --check` is clean at the base commit, and `node --check` passes on both patched files.
- A Node harness loads the real patched extension against fake `app`, `speechSynthesis` and `SpeechRecognition` objects. It covers:
  - targeting: CLIPTextEncode `text` yes and `clip` no; an optional prompt on a STRING-output node yes; an optional prompt on a non-STRING node no; a `forceInput` prompt no; a prototype key no; classic canvas no; Recognize without a locator no;
  - Speak, including the empty-field message;
  - Recognize: replace, append when "clear" is off, no stale overwrite, no write after a workflow switch (this case fails without the check), one undo bracket, one warning for each reason;
  - no button-row widget on Nodes 2.0.
- Browser: the acceptance row `packs.alekpet.spec.ts` "Speech and recognition buttons on the CLIP Text Encode prompt…" in Run B.
