"""Shared test helpers; conftest puts this directory on sys.path."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "ComfyCompatibilityNodes"


def write_pack(root: Path, folder: str, name: str | None = None, version: str | None = None) -> Path:
    path = root / folder
    path.mkdir(parents=True)
    if name is not None:
        lines = ["[project]", f'name = "{name}"']
        if version is not None:
            lines.append(f'version = "{version}"')
        (path / "pyproject.toml").write_text("\n".join(lines) + "\n")
    return path


class Original:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"value": ("INT", {"default": 1, "min": 0, "max": 10})}}

    RETURN_TYPES = ("INT",)
    RETURN_NAMES = ("X",)
    FUNCTION = "main"
    CATEGORY = "utils/example"

    def main(self, value):
        return (value * 2,)
