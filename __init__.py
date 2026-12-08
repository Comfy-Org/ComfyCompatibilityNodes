"""ComfyCompatibilityNodes: Nodes 2.0-safe stand-ins for pack nodes, offered to the user until each pack ships a fix."""
from pathlib import Path

import folder_paths
from aiohttp import web
from server import PromptServer

from .comfy_compat import load_compat_folders, register_replacements

WEB_DIRECTORY = "./compat"

_registration = load_compat_folders(
    __name__, Path(__file__).parent / "compat", folder_paths.get_folder_paths("custom_nodes")
)
register_replacements(_registration.replacements)


@PromptServer.instance.routes.get("/comfy_compat/status")
async def compat_status(request):
    return web.json_response(_registration.status)


NODE_CLASS_MAPPINGS = _registration.node_class_mappings
NODE_DISPLAY_NAME_MAPPINGS = _registration.node_display_name_mappings

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
