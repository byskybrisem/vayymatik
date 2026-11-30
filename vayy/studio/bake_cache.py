"""Validated, portable rigid-body trajectories independent of camera and render resolution."""
import hashlib
import json
import math
from pathlib import Path


def load(path, names, frames):
    try:
        payload=json.loads(path.read_text())
        body=payload["body"]
        if hashlib.sha256(body.encode()).hexdigest()!=payload["sha256"]:
            return None
        data=json.loads(body)
        if not isinstance(data["events"],list) or set(data["objects"])!=set(names):
            return None
        for poses in data["objects"].values():
            if len(poses)!=frames or any(len(row)!=7 or not all(map(math.isfinite,row)) for row in poses):
                return None
        return data
    except (OSError,KeyError,TypeError,ValueError):
        return None


def save(path, data):
    import tempfile
    body=json.dumps(data,separators=(',',':'),allow_nan=False)
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w",dir=path.parent,delete=False) as f:
        json.dump(dict(body=body,sha256=hashlib.sha256(body.encode()).hexdigest()),f)
    Path(f.name).replace(path)
