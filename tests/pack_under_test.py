"""Pytest plugin: import the repo as its package, and collect the repo root as a plain folder,
so pytest never runs the root __init__, which needs ComfyUI."""
import pytest

from _package import ROOT, import_repo

import_repo()


def pytest_collect_directory(path, parent):
    return pytest.Dir.from_parent(parent, path=path) if path.resolve() == ROOT else None
