"""Refresh the static demo's cache keys from dependencies to entry point."""
import hashlib
import re
from pathlib import Path

DEMO = Path(__file__).resolve().parents[1] / 'demos/vahtahoz'
DEPENDENCIES = {
    'app.js': ['xlsx.js'],
    'memory.js': ['app.js'],
    'workspace.html': ['seed.js', 'purify.js', 'memory.js'],
    'demo.js': ['workspace.html'],
    'index.html': ['style.css', 'demo.js'],
}


def versioned(name):
    source = (DEMO / name).read_text()
    for asset in DEPENDENCIES[name]:
        digest = hashlib.sha256((DEMO / asset).read_bytes()).hexdigest()[:12]
        pattern = r"""(?<=["'])(?:\./)?""" + re.escape(asset) + r"""(?:\?v=[0-9a-f]+)?(?=["'])"""
        source, count = re.subn(pattern, f'{asset}?v={digest}', source)
        if not count:
            raise ValueError(f'{name} does not reference {asset}')
    return source


if __name__ == '__main__':
    for filename in DEPENDENCIES:
        (DEMO / filename).write_text(versioned(filename))
