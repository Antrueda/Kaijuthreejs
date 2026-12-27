#!/usr/bin/env python3
"""Refine Pyroclast's modular GLB skin weights for organic 11I.4 deformation.

The existing production mesh is authored as modular pieces. This script keeps
rigid armor/claws/spikes intact and blends only major muscle/soft-volume meshes
between their adjacent joints. It writes a new GLB, never overwriting 11F.
"""
from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import Iterable

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "public/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb"
OUTPUT = ROOT / "public/assets/kaiju/pyroclast/pyroclast_stage11f_11i4_flexible.glb"

# Each list follows the anatomical chain. Only these deformable volumes are
# softened; basalt plates, claws, spikes and small mechanical/rock details stay
# on their authored single-joint weights to preserve their silhouette.
RULES: dict[str, tuple[list[str], float]] = {
    "Pelvis_Main": (["Spine_Lower", "Pelvis", "Hip.L", "Hip.R"], 0.48),
    "Upper_Back_Mass": (["Spine_Upper", "Chest", "Shoulder.L", "Shoulder.R"], 0.54),
    "Left_Shoulder_Mass": (["Chest", "Shoulder.L", "UpperArm.L"], 0.48),
    "Right_Shoulder_Mass": (["Chest", "Shoulder.R", "UpperArm.R"], 0.48),
    "Left_Upper_Arm": (["Shoulder.L", "UpperArm.L", "Forearm.L"], 0.43),
    "Right_Upper_Arm": (["Shoulder.R", "UpperArm.R", "Forearm.R"], 0.43),
    "Left_Forearm": (["UpperArm.L", "Forearm.L", "Hand.L"], 0.39),
    "Right_Forearm": (["UpperArm.R", "Forearm.R", "Hand.R"], 0.39),
    "Left_Thigh_Muscle": (["Pelvis", "Hip.L", "Knee.L"], 0.48),
    "Right_Thigh_Muscle": (["Pelvis", "Hip.R", "Knee.R"], 0.48),
    "Left_Shin": (["Hip.L", "Knee.L", "Ankle.L", "Toe2.L"], 0.40),
    "Right_Shin": (["Hip.R", "Knee.R", "Ankle.R", "Toe2.R"], 0.40),
    "Left_Foot_Armor": (["Knee.L", "Ankle.L", "Toe1.L", "Toe2.L"], 0.36),
    "Right_Foot_Armor": (["Knee.R", "Ankle.R", "Toe1.R", "Toe2.R"], 0.36),
}

TAIL_JOINTS = ["Tail_Base", "Tail_01", "Tail_02", "Tail_03", "Tail_04", "Tail_Tip"]
for segment in range(1, 5):
    current = segment
    TAIL_JOINTS_FOR_SEGMENT = TAIL_JOINTS[max(0, current - 1):min(len(TAIL_JOINTS), current + 2)]
    RULES[f"Tail_Segment_{segment}"] = (TAIL_JOINTS_FOR_SEGMENT, 0.43)


def read_glb(path: Path) -> tuple[dict, bytearray, bytes]:
    raw = path.read_bytes()
    magic, version, total = struct.unpack_from("<4sII", raw, 0)
    if magic != b"glTF" or version != 2 or total != len(raw):
        raise ValueError(f"Unsupported or corrupt GLB: {path}")
    cursor = 12
    json_doc = None
    bin_payload = None
    while cursor < len(raw):
        chunk_length, chunk_type = struct.unpack_from("<II", raw, cursor)
        cursor += 8
        chunk = raw[cursor:cursor + chunk_length]
        cursor += chunk_length
        if chunk_type == 0x4E4F534A:
            json_doc = json.loads(chunk.decode("utf-8").rstrip(" \0"))
        elif chunk_type == 0x004E4942:
            bin_payload = bytearray(chunk)
    if json_doc is None or bin_payload is None:
        raise ValueError("GLB must contain JSON and BIN chunks")
    return json_doc, bin_payload, raw


def accessor_view(gltf: dict, accessor_index: int) -> tuple[dict, dict, int, int]:
    accessor = gltf["accessors"][accessor_index]
    view = gltf["bufferViews"][accessor["bufferView"]]
    offset = int(view.get("byteOffset", 0)) + int(accessor.get("byteOffset", 0))
    stride = int(view.get("byteStride", 0)) or 4
    return accessor, view, offset, stride


def read_positions(gltf: dict, binary: bytearray, accessor_index: int) -> np.ndarray:
    accessor, _view, offset, stride = accessor_view(gltf, accessor_index)
    if accessor["componentType"] != 5126 or accessor["type"] != "VEC3":
        raise ValueError("POSITION accessor must be FLOAT VEC3")
    count = int(accessor["count"])
    if stride == 12:
        return np.frombuffer(binary, dtype="<f4", count=count * 3, offset=offset).reshape(count, 3).copy()
    out = np.empty((count, 3), dtype=np.float32)
    for i in range(count):
        out[i] = struct.unpack_from("<3f", binary, offset + i * stride)
    return out


def write_vec4_u8(gltf: dict, binary: bytearray, accessor_index: int, values: np.ndarray) -> None:
    accessor, _view, offset, stride = accessor_view(gltf, accessor_index)
    if accessor["componentType"] != 5121 or accessor["type"] != "VEC4":
        raise ValueError("JOINTS_0 and WEIGHTS_0 must be UNSIGNED_BYTE VEC4")
    count = int(accessor["count"])
    if values.shape != (count, 4):
        raise ValueError("Incorrect influence array shape")
    packed = values.astype(np.uint8, copy=False)
    if stride == 4:
        binary[offset:offset + count * 4] = packed.tobytes(order="C")
    else:
        for i in range(count):
            binary[offset + i * stride:offset + i * stride + 4] = packed[i].tobytes()


def build_influences(
    positions: np.ndarray,
    joint_names: list[str],
    rest_positions: dict[str, np.ndarray],
    joint_lookup: dict[str, int],
    sigma: float,
) -> tuple[np.ndarray, np.ndarray]:
    candidates = np.stack([rest_positions[name] for name in joint_names], axis=0)
    delta = positions[:, None, :] - candidates[None, :, :]
    distances_sq = np.sum(delta * delta, axis=2)
    # Gaussian falloff gives soft, stable transitions around elbow/knee/hip
    # seams while preserving each piece's intended primary joint.
    scores = np.exp(-distances_sq / (2.0 * sigma * sigma)).astype(np.float64)
    scores = np.maximum(scores, 1e-8)
    influence_count = min(4, len(joint_names))
    indices = np.argsort(scores, axis=1)[:, ::-1][:, :influence_count]
    chosen = np.take_along_axis(scores, indices, axis=1)
    chosen /= np.maximum(chosen.sum(axis=1, keepdims=True), 1e-12)
    joints = np.zeros((len(positions), 4), dtype=np.uint8)
    weights = np.zeros((len(positions), 4), dtype=np.uint8)
    for column in range(influence_count):
        names_at_column = [joint_names[int(index)] for index in indices[:, column]]
        joints[:, column] = np.asarray([joint_lookup[name] for name in names_at_column], dtype=np.uint8)
    # UNORM8 weights must sum exactly to 255. Largest-remainder allocation
    # avoids systematic bias from independent rounding.
    scaled = chosen * 255.0
    base = np.floor(scaled).astype(np.int16)
    remainder = 255 - base.sum(axis=1)
    fractions = scaled - base
    for row in range(len(positions)):
        if remainder[row] > 0:
            order = np.argsort(fractions[row])[::-1]
            base[row, order[:remainder[row]]] += 1
        elif remainder[row] < 0:
            order = np.argsort(fractions[row])
            base[row, order[:(-remainder[row])]] -= 1
    weights[:, :influence_count] = np.clip(base, 0, 255).astype(np.uint8)
    # Any unused slots retain joint index zero with a zero weight.
    return joints, weights


def build_glb(gltf: dict, binary: bytearray) -> bytes:
    gltf["buffers"][0]["byteLength"] = len(binary)
    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_bytes += b" " * ((4 - len(json_bytes) % 4) % 4)
    bin_bytes = bytes(binary)
    bin_bytes += b"\0" * ((4 - len(bin_bytes) % 4) % 4)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    return (
        struct.pack("<4sII", b"glTF", 2, total)
        + struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
        + struct.pack("<II", len(bin_bytes), 0x004E4942) + bin_bytes
    )


def main() -> None:
    if not SOURCE.exists():
        raise FileNotFoundError(SOURCE)
    gltf, binary, _raw = read_glb(SOURCE)
    skin = gltf["skins"][0]
    joints_in_skin = skin["joints"]
    joint_lookup: dict[str, int] = {}
    rest_positions: dict[str, np.ndarray] = {}
    for skin_index, node_index in enumerate(joints_in_skin):
        node = gltf["nodes"][node_index]
        name = node.get("name")
        if not name:
            continue
        joint_lookup[name] = skin_index
        rest = node.get("extras", {}).get("restWorldPosition")
        if rest is not None:
            rest_positions[name] = np.asarray(rest, dtype=np.float64)
    if not joint_lookup:
        raise RuntimeError("No named joints found in the first skin")

    patched: list[dict] = []
    patched_mesh_names: set[str] = set()
    for mesh in gltf.get("meshes", []):
        mesh_name = mesh.get("name", "")
        if mesh_name not in RULES:
            continue
        joint_names, sigma = RULES[mesh_name]
        missing = [name for name in joint_names if name not in joint_lookup or name not in rest_positions]
        if missing:
            raise RuntimeError(f"{mesh_name}: missing joints/rest positions: {missing}")
        for primitive in mesh.get("primitives", []):
            attributes = primitive.get("attributes", {})
            if not all(key in attributes for key in ("POSITION", "JOINTS_0", "WEIGHTS_0")):
                continue
            positions = read_positions(gltf, binary, attributes["POSITION"])
            joints, weights = build_influences(positions, joint_names, rest_positions, joint_lookup, sigma)
            write_vec4_u8(gltf, binary, attributes["JOINTS_0"], joints)
            write_vec4_u8(gltf, binary, attributes["WEIGHTS_0"], weights)
            primitive.setdefault("extras", {})["stage11i4Skinning"] = {
                "method": "gaussian-adjacent-joint-blend",
                "joints": joint_names,
                "sigma": sigma,
                "maxInfluences": 4,
            }
        patched.append({"mesh": mesh_name, "joints": joint_names, "sigma": sigma})
        patched_mesh_names.add(mesh_name)

    missing_meshes = sorted(set(RULES) - patched_mesh_names)
    if missing_meshes:
        raise RuntimeError(f"Expected deformable meshes missing from GLB: {missing_meshes}")
    gltf.setdefault("asset", {}).setdefault("extras", {})["stage11i4Skinning"] = {
        "source": SOURCE.name,
        "patchedMeshes": len(patched),
        "description": "Soft weights on muscular volumes and tail segments; armor and claws remain rigid.",
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(build_glb(gltf, binary))
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")
    print(f"Patched meshes: {len(patched)}")
    for entry in patched:
        print(f"  {entry['mesh']}: {', '.join(entry['joints'])} (sigma={entry['sigma']})")


if __name__ == "__main__":
    main()
