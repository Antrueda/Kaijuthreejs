#!/usr/bin/env python3
"""Generate the non-rigged Pyroclast 11A sculpt/blockout GLB.

Requires Python packages: trimesh and numpy. The GLB is an artist handoff asset;
rigging, UV texture authoring and final deformation happen in later Stage 11 steps.
"""
from __future__ import annotations

from pathlib import Path
import math
import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.visual.texture import TextureVisuals

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/assets/kaiju/pyroclast/pyroclast_stage11a_blockout.glb"
OUT.parent.mkdir(parents=True, exist_ok=True)

MATERIALS = {
    "Obsidian_Skin": PBRMaterial(name="Obsidian Skin", baseColorFactor=[37, 31, 29, 255], metallicFactor=0.28, roughnessFactor=0.48),
    "Basalt_Armor": PBRMaterial(name="Basalt Armor", baseColorFactor=[68, 47, 41, 255], metallicFactor=0.42, roughnessFactor=0.34),
    "Magma_Emissive": PBRMaterial(name="Magma Emissive", baseColorFactor=[255, 91, 20, 255], metallicFactor=0.04, roughnessFactor=0.24, emissiveFactor=[1.0, 0.18, 0.015]),
    "Charred_Dark": PBRMaterial(name="Charred Dark", baseColorFactor=[18, 15, 15, 255], metallicFactor=0.12, roughnessFactor=0.72),
}

scene = trimesh.Scene(base_frame="Pyroclast_Root")


def attach(mesh: trimesh.Trimesh, name: str, material: str):
    mesh.visual = TextureVisuals(uv=np.zeros((len(mesh.vertices), 2), dtype=np.float32), material=MATERIALS[material])
    mesh.metadata["stage"] = "11A"
    scene.add_geometry(mesh, geom_name=name, node_name=name)
    return mesh


def ellipsoid(name: str, center, radii, material="Obsidian_Skin", seed=1, subdivisions=(44, 30), displacement=0.018):
    u, v = subdivisions
    m = trimesh.creation.uv_sphere(radius=1, count=[u, v])
    vertices = m.vertices.copy()
    norm = vertices / np.maximum(np.linalg.norm(vertices, axis=1)[:, None], 1e-8)
    x, y, z = norm.T
    n = (np.sin((x * 7.3 + y * 4.1 + z * 5.7) * seed) * .42 +
         np.sin((x * 13.1 - y * 8.7 + z * 9.2) * (seed + .37)) * .2 +
         np.cos((x * 17.4 + y * 11.2 - z * 6.8) * (seed + .81)) * .12)
    deformed = norm * (1 + displacement * n)[:, None]
    m.vertices = deformed * np.asarray(radii)[None, :] + np.asarray(center)[None, :]
    m.merge_vertices()
    m.remove_unreferenced_vertices()
    m.fix_normals()
    return attach(m, name, material)


def align_y(direction):
    direction = np.asarray(direction, dtype=float)
    direction /= max(np.linalg.norm(direction), 1e-8)
    return trimesh.geometry.align_vectors([0, 1, 0], direction)


def cone(name, base, direction, radius, length, material="Basalt_Armor", sections=12):
    d = np.asarray(direction, dtype=float)
    d /= max(np.linalg.norm(d), 1e-8)
    transform = align_y(d)
    transform[:3, 3] = np.asarray(base, dtype=float) + d * (length * 0.5)
    m = trimesh.creation.cone(radius=radius, height=length, sections=sections, transform=transform)
    return attach(m, name, material)


def link(name, a, b, radius, material="Magma_Emissive", sections=9):
    a, b = np.asarray(a, dtype=float), np.asarray(b, dtype=float)
    delta = b - a
    length = np.linalg.norm(delta)
    if length < 1e-5:
        return None
    transform = align_y(delta / length)
    transform[:3, 3] = (a + b) * 0.5
    m = trimesh.creation.cylinder(radius=radius, height=length, sections=sections, transform=transform)
    return attach(m, name, material)


def curved_horn(name, pts, radius, material="Basalt_Armor"):
    # Curved horns are built from connected tapered links for broad DCC compatibility.
    pts = [np.asarray(p, dtype=float) for p in pts]
    for i in range(len(pts) - 1):
        r = radius * (1 - i / (len(pts) + .25))
        link(f"{name}_segment_{i+1}", pts[i], pts[i+1], r, material, 8)


# Core silhouette: forward-leaning heavy reptilian torso, deep chest and low hips.
ellipsoid("Pelvis_Main", (0, 1.00, -0.01), (.62, .38, .48), seed=3)
ellipsoid("Torso_Sculpted_Base", (0, 1.55, 0), (.87, .76, .59), seed=5, subdivisions=(64, 44), displacement=.024)
ellipsoid("Chest_Basalt_Carapace", (0, 1.73, .46), (.69, .43, .15), "Basalt_Armor", seed=7, subdivisions=(48, 32))
ellipsoid("Upper_Back_Mass", (0, 2.02, -.06), (.72, .34, .48), seed=9)

# Glowing magma channels across the chest and abdomen.
veins = [
    [(-.08, 2.02, .53), (-.18, 1.88, .60), (-.10, 1.72, .64), (-.29, 1.58, .59)],
    [(.04, 2.05, .54), (.17, 1.91, .61), (.11, 1.74, .65), (.29, 1.60, .59)],
    [(-.22, 1.75, .63), (-.38, 1.67, .58), (-.46, 1.52, .51)],
    [(.20, 1.77, .63), (.38, 1.66, .58), (.47, 1.50, .50)],
    [(-.04, 1.51, .63), (.02, 1.39, .64), (-.12, 1.29, .59)],
    [(.06, 1.40, .64), (.20, 1.28, .58), (.15, 1.17, .54)],
]
for path_id, path in enumerate(veins):
    for idx in range(len(path) - 1):
        link(f"Magma_Fissure_{path_id+1}_{idx+1}", path[idx], path[idx+1], .022 if idx else .028, "Magma_Emissive", 7)

# Overlapping dorsal/front armor scales: dark plates with small warm edge variation.
for row in range(5):
    v = -.72 + row * .36
    for col in range(9):
        u = -.88 + col * .22 + (row % 2) * .04
        inside = max(.08, 1 - u*u - v*v)
        x, y = u * .87, 1.55 + v * .76
        z = math.sqrt(inside) * .59 + .014
        ellipsoid(f"Chest_Scale_R{row+1}_C{col+1}", (x, y, z), (.106, .074, .031), "Basalt_Armor", seed=100 + row*11 + col, subdivisions=(14, 10), displacement=.012)

# Heavy digitigrade legs, armored feet and obsidian claws.
for side, label in [(-1, "Left"), (1, "Right")]:
    ellipsoid(f"{label}_Thigh_Muscle", (side*.46, .62, -.01), (.40, .58, .40), seed=12 + side)
    ellipsoid(f"{label}_Shin", (side*.46, .38, .05), (.31, .36, .32), seed=15 + side)
    ellipsoid(f"{label}_Foot_Armor", (side*.46, .18, .34), (.35, .17, .42), "Basalt_Armor", seed=18 + side)
    for toe in range(3):
        x = side*.46 + (toe - 1)*.19
        ellipsoid(f"{label}_Toe_{toe+1}", (x, .16, .56), (.105, .10, .21), seed=20+toe+side)
        cone(f"{label}_Claw_{toe+1}", (x, .155, .69), (0, -.08, 1), .075, .24, "Basalt_Armor", 9)
    for row in range(3):
        for col in range(4):
            x = side*.46 + (col-1.5)*.17
            y = .38 + row*.18
            z = .34 + .025*math.cos(col*1.1)
            ellipsoid(f"{label}_Leg_Scale_{row+1}_{col+1}", (x, y, z), (.084, .066, .027), "Basalt_Armor", seed=30+row*4+col, subdivisions=(12, 8), displacement=.01)

# Broad shoulders, forearms, knuckle plates and claws.
for side, label in [(-1, "Left"), (1, "Right")]:
    ellipsoid(f"{label}_Shoulder_Mass", (side*.80, 2.0, .02), (.43, .40, .43), seed=34+side)
    ellipsoid(f"{label}_Shoulder_Pauldron", (side*.84, 2.14, .13), (.46, .32, .35), "Basalt_Armor", seed=36+side)
    ellipsoid(f"{label}_Upper_Arm", (side*.94, 1.58, .08), (.29, .48, .31), seed=38+side)
    ellipsoid(f"{label}_Forearm", (side*.98, 1.15, .16), (.31, .36, .33), seed=40+side)
    ellipsoid(f"{label}_Fist", (side*.98, .91, .29), (.32, .23, .32), "Basalt_Armor", seed=42+side)
    for digit in range(3):
        x = side*.98 + (digit-1)*.16
        ellipsoid(f"{label}_Knuckle_{digit+1}", (x, .79, .40), (.10, .14, .12), seed=44+digit+side)
        cone(f"{label}_Finger_Claw_{digit+1}", (x, .72, .45), (0, -.34, .94), .06, .18, "Basalt_Armor", 8)
    curved_horn(f"{label}_Shoulder_Horn", [(side*.78, 2.27, -.02), (side*1.02, 2.48, -.13), (side*1.13, 2.63, -.31)], .078)

# Skull, tapered muzzle, cheek armor, brow ridges, nostrils and tusks.
ellipsoid("Skull_Main", (0, 2.43, .14), (.43, .35, .44), seed=17, subdivisions=(48, 32), displacement=.02)
ellipsoid("Muzzle_Tapered", (0, 2.31, .43), (.34, .21, .34), "Basalt_Armor", seed=18)
for side, label in [(-1, "Left"), (1, "Right")]:
    ellipsoid(f"{label}_Cheek_Armor", (side*.34, 2.36, .23), (.19, .22, .26), "Obsidian_Skin", seed=18+side)
    ellipsoid(f"{label}_Brow_Ridge", (side*.22, 2.60, .48), (.24, .085, .13), "Basalt_Armor", seed=19+side)
    ellipsoid(f"{label}_Eye_Socket", (side*.22, 2.48, .49), (.13, .115, .075), "Charred_Dark", seed=20+side)
    ellipsoid(f"{label}_Magma_Eye", (side*.22, 2.48, .55), (.075, .048, .035), "Magma_Emissive", seed=21+side, subdivisions=(20, 12))
    ellipsoid(f"{label}_Nostril", (side*.12, 2.34, .72), (.035, .025, .018), "Charred_Dark", seed=22+side, subdivisions=(12, 8))
    curved_horn(f"{label}_Cranial_Horn", [(side*.28, 2.63, .02), (side*.40, 2.80, -.02), (side*.35, 2.93, -.16)], .078)
ellipsoid("Lower_Jaw_Hinge", (0, 2.17, .47), (.32, .12, .25), "Basalt_Armor", seed=23)
for tooth in range(5):
    x = (tooth-2)*.115
    cone(f"Lower_Fang_{tooth+1}", (x, 2.23, .70), (0, 1, .18), .038, .13, "Magma_Emissive", 7)

# Dorsal spines form a continuous silhouette from neck through the tail root.
for idx, (y, z, height, radius) in enumerate([(2.24,-.43,.52,.18),(1.96,-.52,.45,.16),(1.66,-.56,.38,.14),(1.38,-.51,.31,.12)]):
    cone(f"Dorsal_Spine_{idx+1}", (0, y, z), (0, .72, -.70), radius, height, "Basalt_Armor", 8)

# Long, muscular tail tapered into a heavy armored tip.
tail_parts = [
    ((0, 1.03, -.74), (.30, .29, .43)),
    ((0, .93, -1.16), (.23, .22, .38)),
    ((.02, .85, -1.52), (.16, .16, .34)),
    ((.04, .78, -1.82), (.085, .09, .30)),
]
for idx, (center, radii) in enumerate(tail_parts):
    ellipsoid(f"Tail_Segment_{idx+1}", center, radii, "Obsidian_Skin" if idx == 0 else "Basalt_Armor", seed=50+idx, subdivisions=(28, 18))
    cone(f"Tail_Dorsal_Spike_{idx+1}", (center[0], center[1]+radii[1]*.75, center[2]), (0, .65, -.75), .12-idx*.02, .28-idx*.035, "Basalt_Armor", 7)
cone("Tail_Obsidian_Tip", (.04, .77, -2.03), (0, -.04, -1), .14, .52, "Basalt_Armor", 8)

# Include simple, semantically named rig placeholders to make the artist handoff explicit.
# These are empty scene nodes, not a real skin/armature; Stage 11C will create the rig.
for node in ["RigRoot_Placeholder", "Pelvis_Pivot", "Spine_01_Pivot", "Spine_02_Pivot", "Neck_Pivot", "Head_Pivot", "Jaw_Pivot", "Left_Shoulder_Pivot", "Left_Elbow_Pivot", "Right_Shoulder_Pivot", "Right_Elbow_Pivot", "Left_Hip_Pivot", "Left_Knee_Pivot", "Right_Hip_Pivot", "Right_Knee_Pivot", "Tail_01_Pivot", "Tail_02_Pivot", "Tail_03_Pivot"]:
    scene.graph.update(frame_to=node, frame_from=scene.graph.base_frame, matrix=np.eye(4))

# Normalize metadata and ensure the asset's ground plane and scale match the game rig.
scene.metadata.update({
    "asset": "Pyroclast Stage 11A sculpt blockout",
    "speciesId": "pyroclast",
    "units": "game units; Y-up; front is +Z",
    "targetHeight": 3.45,
    "reference": "User-provided Kaiju Brawler Pyroclast concept art",
    "rigStatus": "unrigged blockout; semantic pivot placeholders only",
})
blob = scene.export(file_type="glb")
OUT.write_bytes(blob)
print(f"Wrote {OUT.relative_to(ROOT)} ({len(blob):,} bytes; {len(scene.geometry)} meshes)")
