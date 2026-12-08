"""ComfyCompatibilityNodes: Nodes 2.0-safe stand-ins for pack nodes, swapped in only with the user's consent."""
from pathlib import Path

import folder_paths

from .comfy_compat.loader import load_registration
from .comfy_compat.registration import register_replacements

_registration = load_registration(
    __name__, Path(__file__).parent / "compat", folder_paths.get_folder_paths("custom_nodes")
)
register_replacements(_registration.packs)

NODE_CLASS_MAPPINGS = _registration.node_class_mappings
NODE_DISPLAY_NAME_MAPPINGS = _registration.node_display_name_mappings
WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
