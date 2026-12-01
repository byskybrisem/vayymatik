"""Reuse full-decode validation only for the exact bytes and media specification."""
import hashlib
import json
import tempfile
from pathlib import Path

from . import check_clip


def digest_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_json(path):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return None


def write_json(path, data):
    file = tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False)
    temporary = Path(file.name)
    try:
        with file:
            json.dump(data, file)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def verify(path, spec):
    """Decode new or changed files. Older cache files are verified on first use."""
    proof = path.with_suffix(".verified.json")
    digest = digest_file(path)
    expected = dict(sha256=digest, size=spec["size"], fps=spec["fps"], frames=spec["frames"])
    if read_json(proof) != expected:
        check_clip(path, spec)
        write_json(proof, expected)
    return digest


def publish(part, target):
    """Publish media before its proof. An interruption leaves a verifiable file."""
    part.replace(target)
    part.with_suffix(".verified.json").replace(target.with_suffix(".verified.json"))
