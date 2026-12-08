"""Regenerate node_replacements.json and PATCHES.md from the PACK declarations."""
import importlib

from _package import PACKAGE, ROOT

catalog = importlib.import_module(f"{PACKAGE}.comfy_compat.catalog")

if __name__ == "__main__":
    catalog.write_generated(ROOT, catalog.load_packs(PACKAGE, ROOT / "compat"))
