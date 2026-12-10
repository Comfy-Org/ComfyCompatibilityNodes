from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="tts_audio_suite",
    upstream=Upstream(
        repo="https://github.com/diodiogod/TTS-Audio-Suite",
        base_commit="fd40291c7a48e61bc33900d63932cd7e241c9415",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="OmniVoiceInstructionBuilderNode",
            compat_type="OmniVoiceInstructionBuilderNode (Compat)",
            display_name="📐 Visual Tag Builder (compatible)",
            issue=(
                "NC-14 (FRONT-5122): the builder panel is sized from widget.last_y and computeSize overrides, which "
                "Nodes 2.0 does not use, so the panel is drawn about 60 px too high, over the title bar"
            ),
        ),
        CompatNode(
            original_type="SRTAdvancedOptionsNode",
            compat_type="SRTAdvancedOptionsNode (Compat)",
            display_name="🔧 SRT Advanced Options (compatible)",
            issue=(
                "NC-14 (FRONT-5122): the options panel is an 8 px DOM widget that overflows into a fake spacer "
                "widget's row, so on Nodes 2.0 it is drawn far above its row, outside the node, and its controls "
                "cannot be clicked where they appear"
            ),
        ),
    ],
    other_folders=["tts-audio-suite"],
)
