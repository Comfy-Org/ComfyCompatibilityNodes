"""DIRK4 development stand-in for ComfyCompatibilityNodes until the skeleton lands.

Each /Users/ben/popbot/workspaces/dirk4/compat/<cnr_id>/compat_nodes.py defines
COMPAT_NODES = {compat_id: (original_id, display_name)}. Web files are copied
from compat/<cnr_id>/web/ to web/<cnr_id>/ by sync.sh.
"""
import importlib.util
import glob
import os

import nodes

COMPAT_ROOT = '/Users/ben/popbot/workspaces/dirk4/compat'


class _ForwardToOriginal(type):
    def __getattr__(cls, name):
        if name.startswith('__'):
            raise AttributeError(name)
        return getattr(cls.original(), name)


def compat_node(original_id):
    class Compat(metaclass=_ForwardToOriginal):
        @classmethod
        def original(cls):
            return nodes.NODE_CLASS_MAPPINGS[original_id]

        def __init__(self):
            self._impl = self.original()()

        def __getattr__(self, name):
            return getattr(self._impl, name)

    return Compat


NODE_CLASS_MAPPINGS = {}
NODE_DISPLAY_NAME_MAPPINGS = {}
for path in sorted(glob.glob(os.path.join(COMPAT_ROOT, '*', 'compat_nodes.py'))):
    spec = importlib.util.spec_from_file_location(f'dirk4_compat_{len(NODE_CLASS_MAPPINGS)}', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    for compat_id, (original_id, display) in module.COMPAT_NODES.items():
        NODE_CLASS_MAPPINGS[compat_id] = compat_node(original_id)
        NODE_DISPLAY_NAME_MAPPINGS[compat_id] = display

WEB_DIRECTORY = './web'
