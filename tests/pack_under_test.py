"""Pytest plugin: collect the repo root as a plain folder, so pytest never runs its __init__, which needs ComfyUI."""
import pytest

from support import ROOT


def pytest_collect_directory(path, parent):
    return pytest.Dir.from_parent(parent, path=path) if path == ROOT else None
