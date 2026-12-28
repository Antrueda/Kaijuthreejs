"""Rocas, trozos de hormigón, cristales y semilla de los efectos, en un GLB con un solo atlas.

Uso: python3 construir_efectos.py <rocas de Poly Haven> <texturas de hormigón> <salida.glb> [vista.png]
Todas las piezas miden 1 en su lado mayor y están centradas; el juego las escala.
"""
import math, os, random, sys
import bpy, bmesh
import numpy as np
from mathutils import Vector, noise

ROCAS, HORMIGON, SALIDA = sys.argv[1:4]
VISTA = sys.argv[4] if len(sys.argv) > 4 else None
ATLAS = 1024
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.device = 'CPU'

# nombre en el juego: (modelo de Poly Haven, triángulos)
ESCANEADAS = {
    'roca_0': ('boulder_01', 320),
    'roca_1': ('rock_09', 260),
    'roca_2': ('stone_01', 260),
    'penasco': ('namaqualand_boulder_04', 1100),
}


def solo(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def normalizar(obj):
    solo(obj)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    lo = Vector(min(v.co[i] for v in obj.data.vertices) for i in range(3))
    hi = Vector(max(v.co[i] for v in obj.data.vertices) for i in range(3))
    s = 1 / max(hi - lo)
    for v in obj.data.vertices:
        v.co = (v.co - (lo + hi) / 2) * s


def imagen(ruta, color=True):
    im = bpy.data.images.load(ruta, check_existing=True)
    if not color:
        im.colorspace_settings.name = 'Non-Color'
    return im


def gris_parejo(im):
    """Casi sin color y con brillo parecido, para que el juego tiña cada roca según el escenario."""
    px = np.empty(len(im.pixels), np.float32)
    im.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    luz = px[:, :3] @ np.float32((.2126, .7152, .0722))
    media = luz[luz > .02].mean()
    px[:, :3] = np.clip(luz[:, None] * (.62 / media) + (px[:, :3] - luz[:, None]) * .3, 0, 1)
    im.pixels.foreach_set(px.ravel())
    im.update()


def importar(nombre):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{ROCAS}/{nombre}/{nombre}_1k.gltf')
    nuevos = [o for o in bpy.data.objects if o not in antes]
    mallas = [o for o in nuevos if o.type == 'MESH']
    print('PIEZAS', nombre, [(o.name, len(o.data.polygons), tuple(round(d, 2) for d in o.dimensions)) for o in mallas])
    # Los conjuntos traen varias piedras: basta la mayor.
    mayor = max(mallas, key=lambda o: o.dimensions.length)
    for nodo in mayor.data.materials[0].node_tree.nodes:
        if nodo.type == 'TEX_IMAGE' and '_diff' in nodo.image.name:
            gris_parejo(nodo.image)
    solo(mayor)
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    for o in nuevos:
        if o is not mayor:
            bpy.data.objects.remove(o)
    return mayor


def material_hormigon(nombre, base, escala):
    m = bpy.data.materials.new(nombre)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    coord, mapa = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeMapping')
    mapa.inputs['Scale'].default_value = (escala,) * 3
    l.new(coord.outputs['Object'], mapa.inputs['Vector'])
    color = n.new('ShaderNodeTexImage')
    color.image, color.projection, color.projection_blend = imagen(f'{HORMIGON}/{base}_Diffuse.jpg'), 'BOX', 0.2
    l.new(mapa.outputs['Vector'], color.inputs['Vector'])
    l.new(color.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    return m


def trozo_hormigon(nombre, dims, cortes, varillas, exterior, rotura, hierro):
    """Bloque partido por planos al azar; las caras de corte son ásperas y muestran el árido."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=dims, verts=bm.verts)
    for _ in range(cortes):
        normal = Vector((random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(-.35, .35))).normalized()
        alcance = max(abs(v.co.dot(normal)) for v in bm.verts)
        r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                                   plane_co=normal * alcance * random.uniform(.38, .62), plane_no=normal, clear_outer=True)
        bordes = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        for f in bmesh.ops.contextual_create(bm, geom=bordes)['faces']:
            f.material_index = 1
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(5):
        largas = [e for e in bm.edges if e.calc_length() > .06]
        bmesh.ops.subdivide_edges(bm, edges=largas, cuts=1)
        bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.normal_update()
    semilla = Vector((random.uniform(0, 50),) * 3)
    corridas = {}
    for v in bm.verts:
        aspera = sum(f.material_index for f in v.link_faces) / len(v.link_faces)
        ruido = noise.fractal(v.co * 5 + semilla, .8, 2.1, 4) * .045 * (.15 + aspera)
        esquina = -.02 if len({f.material_index for f in v.link_faces}) > 1 else 0
        corridas[v] = v.normal * (ruido + esquina)
    for v, d in corridas.items():
        v.co += d
    malla = bpy.data.meshes.new(nombre)
    bm.to_mesh(malla)
    bm.free()
    malla.materials.append(exterior)
    malla.materials.append(rotura)
    malla.shade_smooth()
    obj = bpy.data.objects.new(nombre, malla)
    scene.collection.objects.link(obj)
    for i in range(varillas):
        curva = bpy.data.curves.new('varilla', 'CURVE')
        curva.dimensions, curva.bevel_depth, curva.bevel_resolution = '3D', .022, 0
        s = curva.splines.new('POLY')
        s.points.add(3)
        y = (i - (varillas - 1) / 2) * dims[1] * .4
        for k, (x, dobla) in enumerate([(-.1, 0), (dims[0] * .45, 0), (dims[0] * .62, .05), (dims[0] * .78, .16 + .1 * i)]):
            s.points[k].co = (x, y + dobla * .4, dobla, 1)
        v = bpy.data.objects.new('varilla', curva)
        scene.collection.objects.link(v)
        solo(v)
        bpy.ops.object.convert(target='MESH')
        v = bpy.context.object
        v.data.materials.clear()
        v.data.materials.append(hierro)
        solo(obj)
        v.select_set(True)
        bpy.ops.object.join()
    return obj


def reducir(alto, triangulos):
    bajo = alto.copy()
    bajo.data = alto.data.copy()
    scene.collection.objects.link(bajo)
    solo(bajo)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.0005)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod = bajo.modifiers.new('reducir', 'DECIMATE')
    bajo.data.calc_loop_triangles()
    mod.ratio = min(1, triangulos / len(bajo.data.loop_triangles))
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.ops.object.shade_smooth()
    bajo.data.materials.clear()
    while bajo.data.color_attributes:
        bajo.data.color_attributes.remove(bajo.data.color_attributes[0])
    return bajo


pares = []
for nombre, (origen, tris) in ESCANEADAS.items():
    alto = importar(origen)
    normalizar(alto)
    pares.append((nombre, alto, tris))

exterior = material_hormigon('Exterior', 'concrete_wall_008', 1.1)
rotura = material_hormigon('Rotura', 'concrete_debris', 1.6)
hierro = bpy.data.materials.new('Hierro')
hierro.use_nodes = True
hierro.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.16, .07, .035, 1)
for i, (dims, cortes, varillas) in enumerate([((1, .8, .42), 4, 2), ((.9, .9, .6), 6, 0), ((1, .5, .4), 3, 1), ((.8, .7, .5), 5, 0)]):
    alto = trozo_hormigon(f'h{i}', dims, cortes, varillas, exterior, rotura, hierro)
    normalizar(alto)
    pares.append((f'hormigon_{i}', alto, 420 if varillas else 260))

bajos = []
for nombre, alto, tris in pares:
    bajo = reducir(alto, tris)
    alto.name, bajo.name, bajo.data.name = nombre + '_alto', nombre, nombre
    bajos.append(bajo)

# Un solo atlas para todas: las piezas pequeñas ocupan menos.
bpy.ops.object.select_all(action='DESELECT')
for b in bajos:
    while b.data.uv_layers:
        b.data.uv_layers.remove(b.data.uv_layers[0])
    b.data.uv_layers.new(name='UVMap')
    b.select_set(True)
bpy.context.view_layer.objects.active = bajos[0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.004)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=.006)
bpy.ops.object.mode_set(mode='OBJECT')

atlas = bpy.data.materials.new('Escombro')
atlas.use_nodes = True
nodos, enlaces = atlas.node_tree.nodes, atlas.node_tree.links
bsdf = nodos['Principled BSDF']
bsdf.inputs['Roughness'].default_value = .92
im_color = bpy.data.images.new('escombro_color', ATLAS, ATLAS)
im_normal = bpy.data.images.new('escombro_normal', ATLAS, ATLAS)
im_normal.colorspace_settings.name = 'Non-Color'
nc, nn = nodos.new('ShaderNodeTexImage'), nodos.new('ShaderNodeTexImage')
nc.image, nn.image = im_color, im_normal
for b in bajos:
    b.data.materials.append(atlas)

scene.render.bake.use_selected_to_active = True
scene.render.bake.use_clear = False
scene.render.bake.margin = 6
scene.render.bake.cage_extrusion = .06
scene.render.bake.max_ray_distance = .15
scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = False
for nombre, alto, _ in pares:
    bajo = bpy.data.objects[nombre]
    for o in bpy.data.objects:
        o.hide_render = o not in (alto, bajo)
    solo(bajo)
    alto.select_set(True)
    for nodo, tipo in ((nc, 'DIFFUSE'), (nn, 'NORMAL')):
        nodos.active = nodo
        bpy.ops.object.bake(type=tipo)

enlaces.new(nc.outputs['Color'], bsdf.inputs['Base Color'])
nm = nodos.new('ShaderNodeNormalMap')
enlaces.new(nn.outputs['Color'], nm.inputs['Color'])
enlaces.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
for _, alto, _ in pares:
    bpy.data.objects.remove(alto)


def pieza(nombre, bm, suave=False):
    malla = bpy.data.meshes.new(nombre)
    bm.to_mesh(malla)
    bm.free()
    obj = bpy.data.objects.new(nombre, malla)
    scene.collection.objects.link(obj)
    normalizar(obj)
    for p in malla.polygons:
        p.use_smooth = suave
    m = bpy.data.materials.get('Liso') or bpy.data.materials.new('Liso')
    malla.materials.append(m)
    bajos.append(obj)
    return obj


def cristal(bm, base, eje, largo, radio, lados=6):
    """Prisma de hielo irregular con punta larga delante y corta detrás."""
    eje = eje.normalized()
    u = eje.orthogonal().normalized()
    w = eje.cross(u)
    anillos = []
    for t, r in ((-.32, .55), (-.05, 1), (.3, .72)):
        anillo = []
        for k in range(lados):
            a = (k + random.uniform(-.18, .18)) / lados * math.tau
            anillo.append(bm.verts.new(base + eje * largo * (t + random.uniform(-.05, .05)) + (u * math.cos(a) + w * math.sin(a)) * radio * r))
        anillos.append(anillo)
    cola, punta = bm.verts.new(base - eje * largo * .45), bm.verts.new(base + eje * largo * .55)
    for k in range(lados):
        j = (k + 1) % lados
        bm.faces.new((cola, anillos[0][j], anillos[0][k]))
        for a, b in zip(anillos, anillos[1:]):
            bm.faces.new((a[k], a[j], b[j], b[k]))
        bm.faces.new((anillos[-1][k], anillos[-1][j], punta))


# Lanza de hielo: apunta a -Y en Blender, que es +Z en el juego (el frente de los kaijus).
bm = bmesh.new()
cristal(bm, Vector((0, 0, 0)), Vector((0, -1, 0)), 1, .115)
for i in range(5):
    a = i / 5 * math.tau
    lado = Vector((math.cos(a), 0, math.sin(a)))
    cristal(bm, Vector((0, .2, 0)) + lado * .08, Vector((0, -1, 0)) + lado * random.uniform(.35, .6), random.uniform(.36, .52), .045, 5)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
pieza('lanza_hielo', bm)
for i in range(2):
    bm = bmesh.new()
    cristal(bm, Vector(), Vector((0, 0, 1)), 1, .24 + .1 * i, 5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    pieza(f'hielo_{i}', bm)

# Semilla de Bramble: vaina con gajos y espinas curvas.
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=3, radius=.34)
for v in bm.verts:
    a = math.atan2(v.co.y, v.co.x)
    v.co *= 1 + .1 * math.cos(a * 6) * (1 - abs(v.co.z) / .36)
capa = bm.verts.layers.float_color.new('Color')
for v in bm.verts:
    surco = .5 + .5 * math.cos(math.atan2(v.co.y, v.co.x) * 6)
    # Rojo: cuánto brilla. Los surcos dejan ver el veneno de dentro.
    v[capa] = ((1 - surco) ** 2, 0, 0, 1)
for i in range(16):
    y = 1 - 2 * (i + .5) / 16
    r, a = math.sqrt(1 - y * y), i * 2.39996
    d = Vector((r * math.cos(a), r * math.sin(a), y))
    u = d.orthogonal().normalized()
    w = d.cross(u)
    base = [bm.verts.new(d * .32 + (u * math.cos(k * math.tau / 4) + w * math.sin(k * math.tau / 4)) * .05) for k in range(4)]
    punta = bm.verts.new(d * .56 + u * .05)
    for v in base:
        v[capa] = (0, 0, 0, 1)
    punta[capa] = (.25, 0, 0, 1)
    for k in range(4):
        bm.faces.new((base[k], base[(k + 1) % 4], punta))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
semilla = pieza('semilla', bm, True).data.color_attributes
semilla.active_color_index = semilla.render_color_index = 0

bpy.ops.object.select_all(action='DESELECT')
for o in bajos:
    o.hide_render = False
    o.select_set(True)
    print('SALE', o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'triángulos')
bpy.ops.export_scene.gltf(filepath=SALIDA, use_selection=True, export_apply=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)

if VISTA:
    for i, o in enumerate(bajos):
        o.location = ((i % 5) * 1.25, 0, -(i // 5) * 1.25)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type, cam.data.ortho_scale = 'ORTHO', 6.6
    cam.location, cam.rotation_euler = (2.5, -6, .4), (math.radians(80), 0, 0)
    sol = bpy.data.objects.new('sol', bpy.data.lights.new('sol', 'SUN'))
    sol.data.energy, sol.rotation_euler = 4, (math.radians(50), math.radians(-30), 0)
    mundo = bpy.data.worlds.new('w')
    mundo.use_nodes = True
    mundo.node_tree.nodes['Background'].inputs[0].default_value = (.35, .4, .5, 1)
    scene.world, scene.camera = mundo, cam
    scene.collection.objects.link(cam)
    scene.collection.objects.link(sol)
    scene.cycles.samples = 32
    scene.render.resolution_x, scene.render.resolution_y, scene.render.filepath = 1500, 900, VISTA
    bpy.ops.render.render(write_still=True)
