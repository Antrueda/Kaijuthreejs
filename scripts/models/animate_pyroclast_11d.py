#!/usr/bin/env python3
"""Append authored glTF animation clips to the Pyroclast 11C skinned GLB."""
from __future__ import annotations
import json, math, struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'public/assets/kaiju/pyroclast/pyroclast_stage11c_rigged.glb'
OUTPUT = ROOT / 'public/assets/kaiju/pyroclast/pyroclast_stage11d_animated.glb'


def align4(data: bytearray) -> None:
    while len(data) % 4:
        data.append(0)


def quat_xyz(euler):
    x, y, z = euler
    cx, sx = math.cos(x/2), math.sin(x/2)
    cy, sy = math.cos(y/2), math.sin(y/2)
    cz, sz = math.cos(z/2), math.sin(z/2)
    # Quaternion for intrinsic XYZ Euler order; glTF stores xyzw.
    return [
        sx*cy*cz + cx*sy*sz,
        cx*sy*cz - sx*cy*sz,
        cx*cy*sz + sx*sy*cz,
        cx*cy*cz - sx*sy*sz,
    ]


def rad(values):
    return [math.radians(v) for v in values]


def R(times, degrees):
    return ('rotation', times, [quat_xyz(rad(v)) for v in degrees])


def T(times, values):
    return ('translation', times, values)


CLIPS = [
    {
        'name': 'Pyroclast_Idle_Threat', 'loop': True, 'duration': 3.2,
        'description': 'Idle pesado: respiración torácica, cuello alerta, mandíbula y cola compensando.' ,
        'tracks': {
            'Spine_Lower': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(1.6,0,0),(0,0,0),(-1.2,0,0),(0,0,0)])],
            'Spine_Upper': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(2.2,0,0),(0,0,0),(-1.5,0,0),(0,0,0)])],
            'Chest': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(2.8,0,0),(0,0,0),(-1.8,0,0),(0,0,0)])],
            'Neck': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(-1.0,1.8,0),(0,0,0),(0.8,-1.4,0),(0,0,0)])],
            'Head': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(-2.0,2.5,0.8),(0,0,0),(1.5,-1.8,-.6),(0,0,0)])],
            'Jaw': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(1.8,0,0),(0,0,0),(1.2,0,0),(0,0,0)])],
            'Tail_Base': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(0,-5,2),(0,0,0),(0,5,-2),(0,0,0)])],
            'Tail_01': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(0,-8,1),(0,0,0),(0,8,-1),(0,0,0)])],
            'Tail_02': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(0,-10,0),(0,0,0),(0,10,0),(0,0,0)])],
            'Tail_03': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(0,-12,-1),(0,0,0),(0,12,1),(0,0,0)])],
            'Tail_04': [R([0,.8,1.6,2.4,3.2], [(0,0,0),(0,-14,-2),(0,0,0),(0,14,2),(0,0,0)])],
        },
    },
    {
        'name': 'Pyroclast_Gait_Heavy_Walk', 'loop': True, 'duration': 1.1,
        'description': 'Marcha pesada asimétrica con compresión en apoyo, elevación de rodilla y contrapeso de cola.',
        'tracks': {
            'Pelvis': [T([0,.275,.55,.825,1.1], [[0,1,0],[0,.965,0],[0,1.02,0],[0,.965,0],[0,1,0]]), R([0,.275,.55,.825,1.1], [(0,0,0),(2,0,1),(0,0,0),(-2,0,-1),(0,0,0)])],
            'Hip.L': [R([0,.275,.55,.825,1.1], [(22,0,0),(0,0,0),(-22,0,0),(0,0,0),(22,0,0)])],
            'Hip.R': [R([0,.275,.55,.825,1.1], [(-20,0,0),(0,0,0),(23,0,0),(0,0,0),(-20,0,0)])],
            'Knee.L': [R([0,.275,.55,.825,1.1], [(4,0,0),(14,0,0),(3,0,0),(1,0,0),(4,0,0)])],
            'Knee.R': [R([0,.275,.55,.825,1.1], [(2,0,0),(1,0,0),(15,0,0),(3,0,0),(2,0,0)])],
            'Ankle.L': [R([0,.275,.55,.825,1.1], [(-6,0,0),(5,0,0),(9,0,0),(-2,0,0),(-6,0,0)])],
            'Ankle.R': [R([0,.275,.55,.825,1.1], [(8,0,0),(-2,0,0),(-6,0,0),(6,0,0),(8,0,0)])],
            'UpperArm.L': [R([0,.275,.55,.825,1.1], [(-8,0,-5),(3,0,-8),(12,0,-4),(0,0,-2),(-8,0,-5)])],
            'UpperArm.R': [R([0,.275,.55,.825,1.1], [(10,0,5),(1,0,8),(-10,0,4),(2,0,2),(10,0,5)])],
            'Chest': [R([0,.275,.55,.825,1.1], [(2,0,-1),(0,1,1),(-2,0,1),(0,-1,-1),(2,0,-1)])],
            'Head': [R([0,.275,.55,.825,1.1], [(-1,0,0),(2,-1,1),(1,0,0),(-2,1,-1),(-1,0,0)])],
            'Tail_Base': [R([0,.275,.55,.825,1.1], [(0,-5,0),(0,5,1),(0,8,0),(0,-5,-1),(0,-5,0)])],
            'Tail_01': [R([0,.275,.55,.825,1.1], [(0,-8,0),(0,2,1),(0,9,0),(0,-2,-1),(0,-8,0)])],
            'Tail_02': [R([0,.275,.55,.825,1.1], [(0,-10,0),(0,0,1),(0,10,0),(0,0,-1),(0,-10,0)])],
            'Tail_03': [R([0,.275,.55,.825,1.1], [(0,-12,0),(0,-1,1),(0,11,0),(0,1,-1),(0,-12,0)])],
            'Tail_04': [R([0,.275,.55,.825,1.1], [(0,-14,0),(0,-2,1),(0,12,0),(0,2,-1),(0,-14,0)])],
        },
    },
    {
        'name': 'Pyroclast_Gait_Sprint', 'loop': True, 'duration': .72,
        'description': 'Carrera baja y explosiva con zancada corta de alta cadencia y cola estabilizadora.',
        'tracks': {
            'Pelvis': [T([0,.18,.36,.54,.72], [[0,1.02,0],[0,.93,0],[0,1.08,0],[0,.93,0],[0,1.02,0]]), R([0,.18,.36,.54,.72], [(8,0,0),(2,0,2),(-8,0,0),(2,0,-2),(8,0,0)])],
            'Hip.L': [R([0,.18,.36,.54,.72], [(30,0,0),(0,0,0),(-30,0,0),(0,0,0),(30,0,0)])],
            'Hip.R': [R([0,.18,.36,.54,.72], [(-28,0,0),(0,0,0),(28,0,0),(0,0,0),(-28,0,0)])],
            'Knee.L': [R([0,.18,.36,.54,.72], [(8,0,0),(25,0,0),(5,0,0),(2,0,0),(8,0,0)])],
            'Knee.R': [R([0,.18,.36,.54,.72], [(2,0,0),(2,0,0),(26,0,0),(8,0,0),(2,0,0)])],
            'UpperArm.L': [R([0,.18,.36,.54,.72], [(-18,0,-9),(5,0,-11),(19,0,-7),(-2,0,-4),(-18,0,-9)])],
            'UpperArm.R': [R([0,.18,.36,.54,.72], [(18,0,9),(-2,0,11),(-18,0,7),(5,0,4),(18,0,9)])],
            'Chest': [R([0,.18,.36,.54,.72], [(12,0,0),(8,2,1),(10,0,0),(8,-2,-1),(12,0,0)])],
            'Neck': [R([0,.18,.36,.54,.72], [(-5,0,0),(-2,-1,0),(-5,0,0),(-2,1,0),(-5,0,0)])],
            'Head': [R([0,.18,.36,.54,.72], [(-3,0,0),(1,-2,1),(-3,0,0),(1,2,-1),(-3,0,0)])],
            'Tail_Base': [R([0,.18,.36,.54,.72], [(0,-10,0),(0,7,3),(0,12,0),(0,-6,-3),(0,-10,0)])],
            'Tail_01': [R([0,.18,.36,.54,.72], [(0,-14,0),(0,3,4),(0,14,0),(0,-3,-4),(0,-14,0)])],
            'Tail_02': [R([0,.18,.36,.54,.72], [(0,-17,0),(0,0,4),(0,16,0),(0,0,-4),(0,-17,0)])],
            'Tail_03': [R([0,.18,.36,.54,.72], [(0,-18,0),(0,-2,4),(0,17,0),(0,2,-4),(0,-18,0)])],
            'Tail_04': [R([0,.18,.36,.54,.72], [(0,-20,0),(0,-3,3),(0,18,0),(0,3,-3),(0,-20,0)])],
        },
    },
    {
        'name': 'Pyroclast_Roar_Threat', 'loop': False, 'duration': 1.45,
        'description': 'Rugido con inspiración, elevación del pecho, apertura de mandíbula y caída de cabeza al final.',
        'tracks': {
            'Pelvis': [T([0,.18,.42,.72,1.05,1.45], [[0,1,0],[0,.94,0],[0,1.02,0],[0,1.05,0],[0,1.02,0],[0,1,0]])],
            'Spine_Lower': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(7,0,0),(4,0,0),(-5,0,0),(-2,0,0),(0,0,0)])],
            'Spine_Upper': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(9,0,0),(13,0,0),(-9,0,0),(-4,0,0),(0,0,0)])],
            'Chest': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(12,0,0),(18,0,0),(-13,0,0),(-5,0,0),(0,0,0)])],
            'Neck': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(-8,0,0),(-12,0,0),(8,0,0),(3,0,0),(0,0,0)])],
            'Head': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(-7,0,0),(-15,0,0),(9,0,0),(4,0,0),(0,0,0)])],
            'Jaw': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(4,0,0),(34,0,0),(30,0,0),(15,0,0),(0,0,0)])],
            'UpperArm.L': [R([0,.18,.42,.72,1.05,1.45], [(0,0,-3),(-8,0,-14),(-14,0,-20),(-7,0,-10),(0,0,-5),(0,0,-3)])],
            'UpperArm.R': [R([0,.18,.42,.72,1.05,1.45], [(0,0,3),(-8,0,14),(-14,0,20),(-7,0,10),(0,0,5),(0,0,3)])],
            'Tail_Base': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(0,-6,0),(0,-9,1),(0,5,-1),(0,4,0),(0,0,0)])],
            'Tail_02': [R([0,.18,.42,.72,1.05,1.45], [(0,0,0),(0,-8,0),(0,-12,1),(0,6,-1),(0,3,0),(0,0,0)])],
        },
    },
    {
        'name': 'Pyroclast_Attack_Heavy_Slam', 'loop': False, 'duration': .96,
        'description': 'Ataque pesado: carga baja, transferencia de peso, golpe descendente, sobreextensión y recuperación.',
        'tracks': {
            'Pelvis': [T([0,.14,.28,.39,.52,.7,.96], [[0,1,0],[0,.9,0],[0,.88,0],[0,.96,0],[0,1.02,0],[0,1,0],[0,1,0]])],
            'Hip.L': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(16,0,-3),(18,0,-4),(-8,0,1),(-5,0,0),(1,0,0),(0,0,0)])],
            'Hip.R': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(12,0,3),(15,0,4),(-5,0,-1),(-3,0,0),(1,0,0),(0,0,0)])],
            'Knee.L': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(24,0,0),(28,0,0),(4,0,0),(-5,0,0),(1,0,0),(0,0,0)])],
            'Knee.R': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(18,0,0),(22,0,0),(2,0,0),(-3,0,0),(1,0,0),(0,0,0)])],
            'Spine_Lower': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(8,0,-5),(12,0,-8),(-14,0,4),(8,0,0),(3,0,0),(0,0,0)])],
            'Spine_Upper': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(15,0,-8),(21,0,-12),(-19,0,7),(13,0,0),(4,0,0),(0,0,0)])],
            'Chest': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(18,0,-10),(24,0,-15),(-28,0,9),(17,0,0),(5,0,0),(0,0,0)])],
            'UpperArm.L': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,-4),(24,0,-22),(32,0,-26),(-42,0,16),(-22,0,8),(-5,0,3),(0,0,0)])],
            'UpperArm.R': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,4),(20,0,22),(28,0,26),(-48,0,-16),(-24,0,-8),(-5,0,-3),(0,0,0)])],
            'Forearm.L': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(-8,0,0),(-12,0,0),(18,0,0),(7,0,0),(2,0,0),(0,0,0)])],
            'Forearm.R': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(-8,0,0),(-12,0,0),(18,0,0),(7,0,0),(2,0,0),(0,0,0)])],
            'Neck': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(-5,0,0),(-8,0,0),(14,0,0),(-4,0,0),(0,0,0),(0,0,0)])],
            'Head': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(-7,0,-4),(-11,0,-6),(18,0,8),(-6,0,0),(-1,0,0),(0,0,0)])],
            'Tail_Base': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(0,-18,5),(0,-24,8),(0,18,-5),(0,14,-3),(0,4,0),(0,0,0)])],
            'Tail_01': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(0,-20,4),(0,-28,8),(0,21,-5),(0,16,-3),(0,4,0),(0,0,0)])],
            'Tail_02': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(0,-22,2),(0,-30,5),(0,22,-3),(0,16,-2),(0,4,0),(0,0,0)])],
            'Tail_03': [R([0,.14,.28,.39,.52,.7,.96], [(0,0,0),(0,-24,0),(0,-30,2),(0,22,0),(0,14,0),(0,3,0),(0,0,0)])],
        },
    },
    {
        'name': 'Pyroclast_Attack_Claw_Cross', 'loop': False, 'duration': .62,
        'description': 'Zarpazo cruzado con giro anticipado de pelvis, hombro conductor y cola compensatoria.',
        'tracks': {
            'Pelvis': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,-9,0),(0,-13,0),(0,12,0),(0,5,0),(0,0,0)])],
            'Spine_Upper': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,-14,-4),(0,-19,-5),(0,25,8),(0,9,2),(0,0,0)])],
            'Chest': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,-17,-6),(0,-23,-8),(0,30,10),(0,10,3),(0,0,0)])],
            'Shoulder.R': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,-9,0),(0,-12,0),(0,14,0),(0,5,0),(0,0,0)])],
            'UpperArm.R': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(24,0,10),(32,0,14),(-48,0,-12),(-22,0,-5),(0,0,0)])],
            'Forearm.R': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(-10,0,0),(-18,0,0),(22,0,0),(8,0,0),(0,0,0)])],
            'UpperArm.L': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(-6,0,-8),(-10,0,-10),(8,0,6),(3,0,2),(0,0,0)])],
            'Head': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,6,2),(0,8,2),(0,-8,-2),(0,-3,0),(0,0,0)])],
            'Tail_Base': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,14,-3),(0,20,-5),(0,-18,4),(0,-8,2),(0,0,0)])],
            'Tail_01': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,18,-2),(0,24,-4),(0,-22,3),(0,-10,1),(0,0,0)])],
            'Tail_02': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,20,-1),(0,28,-3),(0,-25,2),(0,-11,1),(0,0,0)])],
            'Tail_03': [R([0,.1,.22,.34,.48,.62], [(0,0,0),(0,22,0),(0,30,-1),(0,-27,1),(0,-12,0),(0,0,0)])],
        },
    },
    {
        'name': 'Pyroclast_Attack_Uppercut', 'loop': False, 'duration': .7,
        'description': 'Crouch, empuje desde piernas y cadera, uppercut con extensión cervical y retroceso.' ,
        'tracks': {
            'Pelvis': [T([0,.12,.26,.38,.54,.7], [[0,1,0],[0,.86,0],[0,.84,0],[0,1.12,0],[0,1.05,0],[0,1,0]])],
            'Hip.L': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(22,0,0),(26,0,0),(-8,0,0),(-4,0,0),(0,0,0)])],
            'Hip.R': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(20,0,0),(24,0,0),(-6,0,0),(-3,0,0),(0,0,0)])],
            'Knee.L': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(26,0,0),(29,0,0),(1,0,0),(0,0,0),(0,0,0)])],
            'Knee.R': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(24,0,0),(27,0,0),(1,0,0),(0,0,0),(0,0,0)])],
            'Spine_Lower': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(8,0,0),(12,0,0),(-10,0,0),(-4,0,0),(0,0,0)])],
            'Spine_Upper': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(14,0,0),(18,0,0),(-17,0,0),(-6,0,0),(0,0,0)])],
            'Chest': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(18,0,0),(22,0,0),(-22,0,0),(-8,0,0),(0,0,0)])],
            'UpperArm.R': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(18,0,4),(28,0,6),(-58,0,-5),(-24,0,-2),(0,0,0)])],
            'Forearm.R': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(-14,0,0),(-20,0,0),(24,0,0),(8,0,0),(0,0,0)])],
            'UpperArm.L': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(-8,0,-4),(-12,0,-6),(-4,0,2),(0,0,0),(0,0,0)])],
            'Neck': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(-7,0,0),(-12,0,0),(12,0,0),(4,0,0),(0,0,0)])],
            'Head': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(-9,0,0),(-13,0,0),(13,0,0),(5,0,0),(0,0,0)])],
            'Tail_Base': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(0,-15,0),(0,-22,0),(0,14,0),(0,7,0),(0,0,0)])],
            'Tail_02': [R([0,.12,.26,.38,.54,.7], [(0,0,0),(0,-19,0),(0,-25,0),(0,18,0),(0,8,0),(0,0,0)])],
        },
    },
    {
        'name': 'Pyroclast_Attack_Tail_Sweep', 'loop': False, 'duration': .9,
        'description': 'Barrido de cola: pelvis rota primero, onda de rotación viaja hacia la punta y el pecho contrapesa.',
        'tracks': {
            'Pelvis': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,-10,0),(0,-17,0),(0,20,0),(0,15,0),(0,4,0),(0,0,0)])],
            'Spine_Lower': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,5,0),(0,8,0),(0,-8,0),(0,-6,0),(0,-1,0),(0,0,0)])],
            'Chest': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,8,0),(0,13,0),(0,-14,0),(0,-9,0),(0,-2,0),(0,0,0)])],
            'Tail_Base': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,18,0),(0,32,0),(0,-38,0),(0,-24,0),(0,-7,0),(0,0,0)])],
            'Tail_01': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,23,0),(0,39,0),(0,-48,0),(0,-31,0),(0,-8,0),(0,0,0)])],
            'Tail_02': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,27,0),(0,46,0),(0,-55,0),(0,-36,0),(0,-9,0),(0,0,0)])],
            'Tail_03': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,30,0),(0,50,0),(0,-62,0),(0,-40,0),(0,-10,0),(0,0,0)])],
            'Tail_04': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,34,0),(0,56,0),(0,-68,0),(0,-44,0),(0,-11,0),(0,0,0)])],
            'Tail_Tip': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(0,38,0),(0,62,0),(0,-74,0),(0,-48,0),(0,-12,0),(0,0,0)])],
            'UpperArm.L': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(-5,0,-8),(-8,0,-10),(10,0,8),(6,0,3),(0,0,0),(0,0,0)])],
            'UpperArm.R': [R([0,.15,.3,.43,.58,.74,.9], [(0,0,0),(-5,0,8),(-8,0,10),(10,0,-8),(6,0,-3),(0,0,0),(0,0,0)])],
        },
    },
]


def main():
    raw = SOURCE.read_bytes()
    if raw[:4] != b'glTF' or struct.unpack_from('<I', raw, 4)[0] != 2:
        raise RuntimeError('Source must be a GLB 2.0 file')
    offset = 12
    gltf = None
    binary = bytearray()
    while offset < len(raw):
        length, kind = struct.unpack_from('<II', raw, offset); offset += 8
        chunk = raw[offset:offset+length]; offset += length
        if kind == 0x4E4F534A:
            gltf = json.loads(chunk.decode('utf-8').rstrip(' \t\r\n\0'))
        elif kind == 0x004E4942:
            binary.extend(chunk)
    if gltf is None:
        raise RuntimeError('Missing GLB JSON chunk')

    nodes = {node.get('name'): i for i, node in enumerate(gltf['nodes']) if node.get('name')}
    required = ['Pelvis','Spine_Lower','Spine_Upper','Chest','Neck','Head','Jaw','UpperArm.L','UpperArm.R','Forearm.L','Forearm.R','Hip.L','Hip.R','Knee.L','Knee.R','Ankle.L','Ankle.R','Tail_Base','Tail_01','Tail_02','Tail_03','Tail_04','Tail_Tip']
    missing = [name for name in required if name not in nodes]
    if missing:
        raise RuntimeError(f'Missing semantic rig nodes: {missing}')

    animations = []
    for clip in CLIPS:
        samplers, channels = [], []
        for bone, properties in clip['tracks'].items():
            if bone not in nodes:
                raise RuntimeError(f'Animation target bone not found: {bone}')
            for path, times, values in properties:
                align4(binary)
                input_offset = len(binary)
                binary.extend(struct.pack('<' + 'f'*len(times), *times))
                input_view = len(gltf.setdefault('bufferViews', []))
                gltf['bufferViews'].append({'buffer':0,'byteOffset':input_offset,'byteLength':len(times)*4})
                input_accessor = len(gltf.setdefault('accessors', []))
                gltf['accessors'].append({'bufferView':input_view,'componentType':5126,'count':len(times),'type':'SCALAR','min':[min(times)],'max':[max(times)]})

                flat = [component for row in values for component in row]
                align4(binary)
                output_offset = len(binary)
                binary.extend(struct.pack('<' + 'f'*len(flat), *flat))
                output_view = len(gltf['bufferViews'])
                gltf['bufferViews'].append({'buffer':0,'byteOffset':output_offset,'byteLength':len(flat)*4})
                components = 4 if path == 'rotation' else 3
                output_accessor = len(gltf['accessors'])
                gltf['accessors'].append({'bufferView':output_view,'componentType':5126,'count':len(values),'type':'VEC4' if components == 4 else 'VEC3'})
                sampler_index = len(samplers)
                samplers.append({'input':input_accessor,'output':output_accessor,'interpolation':'LINEAR'})
                channels.append({'sampler':sampler_index,'target':{'node':nodes[bone],'path':path}})
        animations.append({
            'name':clip['name'],
            'samplers':samplers,
            'channels':channels,
            'extras':{'stage':'11D','loop':clip['loop'],'durationSeconds':clip['duration'],'description':clip['description']},
        })

    gltf['animations'] = animations
    gltf['buffers'][0]['byteLength'] = len(binary)
    gltf.setdefault('asset', {}).setdefault('extras', {})['stage11D'] = {
        'animationCount': len(animations),
        'clipNames': [clip['name'] for clip in CLIPS],
        'note': 'Authored clip library for the Pyroclast 11C semantic armature. Runtime playback uses the procedural 11D animator until the 11E GLB loader handoff.',
    }
    json_chunk = json.dumps(gltf, separators=(',',':'), ensure_ascii=False).encode('utf-8')
    while len(json_chunk) % 4: json_chunk += b' '
    while len(binary) % 4: binary.append(0)
    out = bytearray(b'glTF' + struct.pack('<II',2,0))
    out.extend(struct.pack('<II',len(json_chunk),0x4E4F534A)); out.extend(json_chunk)
    out.extend(struct.pack('<II',len(binary),0x004E4942)); out.extend(binary)
    struct.pack_into('<I',out,8,len(out))
    OUTPUT.write_bytes(out)
    print(f'Wrote {OUTPUT.name}: {len(animations)} clips, {sum(len(a["channels"]) for a in animations)} channels, {len(out)/1024/1024:.2f} MiB')
    for clip in animations:
        print(f' - {clip["name"]}: {len(clip["channels"])} channels')

if __name__ == '__main__':
    main()
