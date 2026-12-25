"""Test both loopback launch commands without opening an interactive browser."""
import os
import subprocess
import sys
import time
from pathlib import Path
from urllib.request import urlopen

base = Path(__file__).resolve().parents[2]
dist = base / "gan-ar" / "dist"
for cmd in (["node", "gan-ar/scripts/start.mjs", "--open"], [sys.executable, "打开展厅.py", "--ar"]):
    process = subprocess.Popen(cmd + ["--no-open"], cwd=base,
                               env={**os.environ, "PORT": "4173"},
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        origin = 'http://127.0.0.1:4173/'
        for _ in range(60):
            if process.poll() is not None:
                raise RuntimeError("本机端口已占用或启动失败")
            try:
                with urlopen(origin, timeout=1) as res:
                    assert res.read() == (dist / "ar.html").read_bytes()
                break
            except OSError:
                time.sleep(.08)
        else:
            raise TimeoutError("启动超时")
        for item in ("ar.html", "gallery.html", "yaji.html", "src/spirit-ui.js", "assets/spirits/huyan.svg", "assets/targets.mind", "assets/models/08_mask.glb"):
            with urlopen(origin + item, timeout=8) as res:
                assert res.status == 200 and res.read() == (dist / item).read_bytes(), item
        assert process.poll() is None
        print(cmd[1], 'OK', flush=True)
    finally:
        process.terminate()
        process.wait(timeout=5)
