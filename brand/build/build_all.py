"""Rebuild every generated brand asset. Needs fonttools, brotli, uharfbuzz and Google Chrome."""
import runpy, pathlib, sys
here = pathlib.Path(__file__).parent
sys.path.insert(0, str(here))
for name in ("build_logo", "build_og", "build_diagram", "build_tokens"):
    runpy.run_path(str(here / f"{name}.py"), run_name="__main__")
