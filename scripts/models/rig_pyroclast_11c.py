#!/usr/bin/env python3
"""Add a Blender-ready glTF skin and semantic armature to the Pyroclast 11B GLB.

The source asset is a set of independently authored meshes in model space.
This rig binds those pieces rigidly to meaningful joints, while the main torso
uses a two-joint smooth blend along its vertical axis. It is a production
blockout rig for animation handoff, not a final sculpt/weight-paint pass.
"""
from __future__ import annotations
import json, math, struct
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ASSET_DIR = ROOT / 'public/assets/kaiju/pyroclast'
SOURCE = ASSET_DIR / 'pyroclast_stage11b_textured.glb'
OUTPUT = ASSET_DIR / 'pyroclast_stage11c_rigged.glb'

# name, parent, world rest position, semantic role
BONES = [
    ('Pyroclast_Root', None, (0.0, 0.0, 0.0), 'root'),
    ('Pelvis', 'Pyroclast_Root', (0.0, 1.00, 0.0), 'body'),
    ('Spine_Lower', 'Pelvis', (0.0, 1.35, 0.0), 'body'),
    ('Spine_Upper', 'Spine_Lower', (0.0, 1.76, 0.0), 'body'),
    ('Chest', 'Spine_Upper', (0.0, 2.06, 0.0), 'body'),
    ('Neck', 'Chest', (0.0, 2.27, 0.02), 'neck'),
    ('Head', 'Neck', (0.0, 2.42, 0.14), 'head'),
    ('Jaw', 'Head', (0.0, 2.17, 0.45), 'jaw'),

    ('Shoulder.L', 'Chest', (-0.78, 2.00, 0.02), 'arm'),
    ('UpperArm.L', 'Shoulder.L', (-0.94, 1.58, 0.08), 'arm'),
    ('Forearm.L', 'UpperArm.L', (-0.98, 1.15, 0.16), 'arm'),
    ('Hand.L', 'Forearm.L', (-0.98, 0.91, 0.29), 'hand'),
    ('Finger1.L', 'Hand.L', (-1.14, 0.79, 0.40), 'finger'),
    ('Finger2.L', 'Hand.L', (-0.98, 0.79, 0.43), 'finger'),
    ('Finger3.L', 'Hand.L', (-0.82, 0.79, 0.40), 'finger'),

    ('Hip.L', 'Pelvis', (-0.46, 0.75, -0.01), 'leg'),
    ('Knee.L', 'Hip.L', (-0.46, 0.38, 0.05), 'leg'),
    ('Ankle.L', 'Knee.L', (-0.46, 0.18, 0.34), 'foot'),
    ('Toe1.L', 'Ankle.L', (-0.65, 0.16, 0.57), 'toe'),
    ('Toe2.L', 'Ankle.L', (-0.46, 0.16, 0.57), 'toe'),
    ('Toe3.L', 'Ankle.L', (-0.27, 0.16, 0.57), 'toe'),

    ('Shoulder.R', 'Chest', (0.78, 2.00, 0.02), 'arm'),
    ('UpperArm.R', 'Shoulder.R', (0.94, 1.58, 0.08), 'arm'),
    ('Forearm.R', 'UpperArm.R', (0.98, 1.15, 0.16), 'arm'),
    ('Hand.R', 'Forearm.R', (0.98, 0.91, 0.29), 'hand'),
    ('Finger1.R', 'Hand.R', (0.82, 0.79, 0.40), 'finger'),
    ('Finger2.R', 'Hand.R', (0.98, 0.79, 0.43), 'finger'),
    ('Finger3.R', 'Hand.R', (1.14, 0.79, 0.40), 'finger'),

    ('Hip.R', 'Pelvis', (0.46, 0.75, -0.01), 'leg'),
    ('Knee.R', 'Hip.R', (0.46, 0.38, 0.05), 'leg'),
    ('Ankle.R', 'Knee.R', (0.46, 0.18, 0.34), 'foot'),
    ('Toe1.R', 'Ankle.R', (0.27, 0.16, 0.57), 'toe'),
    ('Toe2.R', 'Ankle.R', (0.46, 0.16, 0.57), 'toe'),
    ('Toe3.R', 'Ankle.R', (0.65, 0.16, 0.57), 'toe'),

    ('Tail_Base', 'Pelvis', (0.0, 1.03, -0.46), 'tail'),
    ('Tail_01', 'Tail_Base', (0.0, 1.01, -0.74), 'tail'),
    ('Tail_02', 'Tail_01', (0.0, 0.93, -1.16), 'tail'),
    ('Tail_03', 'Tail_02', (0.02, 0.85, -1.52), 'tail'),
    ('Tail_04', 'Tail_03', (0.04, 0.78, -1.88), 'tail'),
    ('Tail_Tip', 'Tail_04', (0.04, 0.75, -2.06), 'tail_tip'),
]


def parse_glb(path: Path):
    data = path.read_bytes()
    if data[:4] != b'glTF' or struct.unpack_from('<I', data, 4)[0] != 2:
        raise ValueError('Expected a GLB 2.0 file')
    total = struct.unpack_from('<I', data, 8)[0]
    if total != len(data):
        raise ValueError('GLB declared length mismatch')
    offset = 12
    json_doc = None
    binary = b''
    while offset < len(data):
        length, kind = struct.unpack_from('<II', data, offset)
        offset += 8
        chunk = data[offset:offset+length]
        offset += length
        if kind == 0x4E4F534A:
            json_doc = json.loads(chunk.decode('utf8').rstrip(' \t\r\n\x00'))
        elif kind == 0x004E4942:
            binary = chunk
    if json_doc is None:
        raise ValueError('GLB has no JSON chunk')
    return json_doc, bytearray(binary)


def encode_glb(gltf, binary: bytearray, path: Path):
    gltf['buffers'][0]['byteLength'] = len(binary)
    json_bytes = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf8')
    json_bytes += b' ' * ((4 - len(json_bytes) % 4) % 4)
    bin_bytes = bytes(binary) + b'\x00' * ((4 - len(binary) % 4) % 4)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    out = bytearray(struct.pack('<4sII', b'glTF', 2, total))
    out.extend(struct.pack('<II', len(json_bytes), 0x4E4F534A)); out.extend(json_bytes)
    out.extend(struct.pack('<II', len(bin_bytes), 0x004E4942)); out.extend(bin_bytes)
    path.write_bytes(out)


def append_blob(gltf, binary, raw: bytes, target=None):
    while len(binary) % 4:
        binary.append(0)
    offset = len(binary)
    binary.extend(raw)
    view = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw)}
    if target is not None:
        view['target'] = target
    index = len(gltf.setdefault('bufferViews', []))
    gltf['bufferViews'].append(view)
    return index


def add_accessor(gltf, binary, values, component_type, kind, normalized=False, target=34962):
    arr = np.ascontiguousarray(values)
    view = append_blob(gltf, binary, arr.tobytes(), target)
    acc = {
        'bufferView': view, 'byteOffset': 0, 'componentType': component_type,
        'count': int(arr.shape[0]), 'type': kind,
    }
    if normalized:
        acc['normalized'] = True
    idx = len(gltf.setdefault('accessors', []))
    gltf['accessors'].append(acc)
    return idx


def read_position_accessor(gltf, binary, accessor_index):
    acc = gltf['accessors'][accessor_index]
    if acc['componentType'] != 5126 or acc['type'] != 'VEC3':
        raise ValueError('POSITION accessor must be FLOAT VEC3')
    view = gltf['bufferViews'][acc['bufferView']]
    start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    stride = view.get('byteStride', 12)
    out = np.empty((acc['count'], 3), dtype=np.float32)
    for i in range(acc['count']):
        out[i] = struct.unpack_from('<3f', binary, start + i * stride)
    return out


def bone_parent_world():
    mapping = {name: (parent, np.array(pos, dtype=np.float64), role) for name, parent, pos, role in BONES}
    world = {}
    for name, parent, pos, role in BONES:
        p = np.array(pos, dtype=np.float64)
        if parent is None:
            world[name] = p
        else:
            if parent not in world:
                raise ValueError(f'Bone parent must be defined first: {parent}')
            world[name] = p
    return mapping, world


def determine_bone(mesh_name: str):
    n = mesh_name
    if n == 'Pelvis_Main': return 'Pelvis'
    if n == 'Torso_Sculpted_Base': return '__SMOOTH_TORSO__'
    if n in ('Chest_Basalt_Carapace', 'Upper_Back_Mass') or n.startswith(('Magma_Fissure_', 'Chest_Scale_')):
        return 'Chest'
    if n.startswith('Left_Thigh') or n.startswith('Left_Leg_Scale_1_') or n.startswith('Left_Leg_Scale_2_'):
        return 'Hip.L'
    if n.startswith('Left_Shin') or n.startswith('Left_Leg_Scale_3_'):
        return 'Knee.L'
    if n.startswith('Left_Foot_Armor'): return 'Ankle.L'
    if n.startswith('Right_Thigh') or n.startswith('Right_Leg_Scale_1_') or n.startswith('Right_Leg_Scale_2_'):
        return 'Hip.R'
    if n.startswith('Right_Shin') or n.startswith('Right_Leg_Scale_3_'):
        return 'Knee.R'
    if n.startswith('Right_Foot_Armor'): return 'Ankle.R'
    if n.startswith('Left_Toe_') or n.startswith('Left_Claw_'):
        num = int(n.rsplit('_', 1)[1]); return f'Toe{num}.L'
    if n.startswith('Right_Toe_') or n.startswith('Right_Claw_'):
        num = int(n.rsplit('_', 1)[1]); return f'Toe{num}.R'
    if n.startswith('Left_Shoulder_'): return 'Shoulder.L'
    if n.startswith('Left_Upper_Arm'): return 'UpperArm.L'
    if n.startswith('Left_Forearm'): return 'Forearm.L'
    if n.startswith('Left_Fist') or n.startswith('Left_Knuckle_'): return 'Hand.L'
    if n.startswith('Left_Finger_Claw_'):
        num = int(n.rsplit('_', 1)[1]); return f'Finger{num}.L'
    if n.startswith('Right_Shoulder_'): return 'Shoulder.R'
    if n.startswith('Right_Upper_Arm'): return 'UpperArm.R'
    if n.startswith('Right_Forearm'): return 'Forearm.R'
    if n.startswith('Right_Fist') or n.startswith('Right_Knuckle_'): return 'Hand.R'
    if n.startswith('Right_Finger_Claw_'):
        num = int(n.rsplit('_', 1)[1]); return f'Finger{num}.R'
    if n in ('Skull_Main', 'Muzzle_Tapered') or any(n.startswith(prefix) for prefix in (
        'Left_Cheek_', 'Right_Cheek_', 'Left_Brow_', 'Right_Brow_', 'Left_Eye_', 'Right_Eye_',
        'Left_Magma_Eye', 'Right_Magma_Eye', 'Left_Nostril', 'Right_Nostril',
        'Left_Cranial_Horn_', 'Right_Cranial_Horn_',
    )): return 'Head'
    if n == 'Lower_Jaw_Hinge' or n.startswith('Lower_Fang_'): return 'Jaw'
    if n.startswith('Dorsal_Spine_'):
        num = int(n.rsplit('_', 1)[1]); return 'Chest' if num <= 2 else 'Spine_Upper'
    if n.startswith('Tail_Segment_'):
        num = int(n.rsplit('_', 1)[1]); return f'Tail_{num:02d}'
    if n.startswith('Tail_Dorsal_Spike_'):
        num = int(n.rsplit('_', 1)[1]); return f'Tail_{num:02d}'
    if n == 'Tail_Obsidian_Tip': return 'Tail_Tip'
    raise ValueError(f'No rig binding for mesh: {n}')


def torso_weights(positions, bone_indices):
    # Smooth vertical distribution across pelvis -> lower spine -> upper spine -> chest -> neck.
    anchors = [
        (1.00, bone_indices['Pelvis']),
        (1.35, bone_indices['Spine_Lower']),
        (1.76, bone_indices['Spine_Upper']),
        (2.06, bone_indices['Chest']),
        (2.27, bone_indices['Neck']),
    ]
    joints = np.zeros((len(positions), 4), dtype=np.uint8)
    weights = np.zeros((len(positions), 4), dtype=np.uint8)
    for i, p in enumerate(positions):
        y = float(p[1])
        if y <= anchors[0][0]:
            j0, j1, w0 = anchors[0][1], anchors[1][1], 1.0
        elif y >= anchors[-1][0]:
            j0, j1, w0 = anchors[-2][1], anchors[-1][1], 0.0
        else:
            for k in range(len(anchors)-1):
                y0, b0 = anchors[k]; y1, b1 = anchors[k+1]
                if y0 <= y <= y1:
                    t = (y-y0)/(y1-y0)
                    j0, j1, w0 = b0, b1, 1.0-t
                    break
        joints[i, 0] = j0; joints[i, 1] = j1
        weights[i, 0] = int(round(max(0,min(1,w0))*255))
        weights[i, 1] = 255 - weights[i, 0]
    return joints, weights


def main():
    gltf, binary = parse_glb(SOURCE)
    bone_names = [b[0] for b in BONES]
    bone_index = {name: i for i, name in enumerate(bone_names)}

    # Add semantic armature nodes after all current mesh nodes.
    old_node_count = len(gltf['nodes'])
    bone_node_index = {name: old_node_count + i for i, name in enumerate(bone_names)}
    child_map = {name: [] for name in bone_names}
    local_translations = {}
    for name, parent, world_pos, role in BONES:
        pos = np.array(world_pos, dtype=np.float64)
        if parent:
            parent_pos = np.array(next(b[2] for b in BONES if b[0] == parent), dtype=np.float64)
            local = pos - parent_pos
            child_map[parent].append(name)
        else:
            local = pos
        local_translations[name] = local
    for name, parent, world_pos, role in BONES:
        node = {
            'name': name,
            'translation': [float(x) for x in local_translations[name]],
            'extras': {'jointRole': role, 'stage': '11C', 'restWorldPosition': list(world_pos)},
        }
        if child_map[name]:
            node['children'] = [bone_node_index[c] for c in child_map[name]]
        gltf['nodes'].append(node)
    root_node = gltf['nodes'][0]
    root_node.setdefault('children', []).append(bone_node_index['Pyroclast_Root'])

    # Inverse bind matrices. The bind pose reproduces the source model exactly.
    ibm = []
    world_mats = {}
    for name, parent, world_pos, role in BONES:
        m = np.eye(4, dtype=np.float64)
        m[:3, 3] = np.array(world_pos, dtype=np.float64)
        world_mats[name] = m
        ibm.append(np.linalg.inv(m).astype(np.float32).T.reshape(-1))
    ibm_arr = np.asarray(ibm, dtype='<f4')
    ibm_view = append_blob(gltf, binary, ibm_arr.tobytes(), target=None)
    ibm_accessor = len(gltf.setdefault('accessors', []))
    gltf['accessors'].append({'bufferView': ibm_view, 'byteOffset': 0, 'componentType': 5126,
                              'count': len(BONES), 'type': 'MAT4'})
    gltf['skins'] = [{
        'name': 'Pyroclast_Armature_11C',
        'skeleton': bone_node_index['Pyroclast_Root'],
        'joints': [bone_node_index[n] for n in bone_names],
        'inverseBindMatrices': ibm_accessor,
        'extras': {
            'stage': '11C',
            'binding': 'Rigid bind for articulated plates/limbs; blended weights for main torso',
            'jointCount': len(BONES),
            'blenderHandoff': True,
        },
    }]

    mesh_count = 0
    weighted_vertices = 0
    bindings = {}
    for node in gltf['nodes'][:old_node_count]:
        if 'mesh' not in node:
            continue
        node_name = node['name']
        assignment = determine_bone(node_name)
        mesh = gltf['meshes'][node['mesh']]
        for primitive in mesh['primitives']:
            pos_idx = primitive['attributes']['POSITION']
            positions = read_position_accessor(gltf, binary, pos_idx)
            count = len(positions)
            if assignment == '__SMOOTH_TORSO__':
                joints, weights = torso_weights(positions, bone_index)
                bindings[node_name] = 'smooth torso blend'
            else:
                j = bone_index[assignment]
                joints = np.zeros((count, 4), dtype=np.uint8)
                weights = np.zeros((count, 4), dtype=np.uint8)
                joints[:, 0] = j
                weights[:, 0] = 255
                bindings[node_name] = assignment
            joints_accessor = add_accessor(gltf, binary, joints, 5121, 'VEC4')
            weights_accessor = add_accessor(gltf, binary, weights, 5121, 'VEC4', normalized=True)
            primitive['attributes']['JOINTS_0'] = joints_accessor
            primitive['attributes']['WEIGHTS_0'] = weights_accessor
            weighted_vertices += count
        node['skin'] = 0
        mesh_count += 1

    gltf.setdefault('asset', {})['generator'] = 'Kaiju Brawler Stage 11C Pyroclast Armature Builder'
    scene = gltf['scenes'][gltf.get('scene', 0)]
    scene.setdefault('extras', {}).update({
        'stage': '11C',
        'rigStatus': 'skinned GLB armature; rigidly bound modular parts and blended torso weights; ready for Blender pose/weight refinement',
        'armature': 'Pyroclast_Armature_11C',
        'jointCount': len(BONES),
        'meshCount': mesh_count,
        'weightedVertexCount': weighted_vertices,
        'weightingNote': 'Primary torso mesh uses vertical two-joint blending; separately modeled anatomy parts use one-joint rigid weights.',
    })
    gltf.setdefault('extras', {})['stage11C'] = {
        'character': 'pyroclast',
        'armature': 'Pyroclast_Armature_11C',
        'joints': bone_names,
        'meshBindings': bindings,
        'sourceAsset': SOURCE.name,
        'targetAsset': OUTPUT.name,
    }
    encode_glb(gltf, binary, OUTPUT)
    print(f'Created {OUTPUT.name}: {len(BONES)} joints, {mesh_count} skinned mesh nodes, {weighted_vertices} weighted vertices.')
    print(f'GLB size: {OUTPUT.stat().st_size / 1024 / 1024:.2f} MB')

if __name__ == '__main__':
    main()
