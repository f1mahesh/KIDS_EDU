"""Run with Blender in background mode to rebuild the original safari assets."""
from math import cos, pi, sin, sqrt
from pathlib import Path
from random import Random
import argparse
import sys

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--output", type=Path, default=Path(__file__).resolve().parents[1] / "artifacts" / "jungle-source")
OUT = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []).output.resolve()
OUT.mkdir(parents=True, exist_ok=True)


def material(name, color):
    existing = bpy.data.materials.get(name)
    if existing:
        return existing
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    return mat


def finish(obj, name, mat, parent=None, smooth=True):
    obj.name = name
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    for face in obj.data.polygons:
        face.use_smooth = smooth
    return obj


def oval(name, position, radii, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=position)
    obj = finish(bpy.context.object, name, mat, parent)
    obj.scale = radii
    return obj


def segment(name, start, end, a, b, mat, parent=None):
    start, end = Vector(start), Vector(end)
    axis = end - start
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=a, radius2=b,
                                    depth=axis.length, location=(start + end) / 2)
    obj = finish(bpy.context.object, name, mat, parent)
    obj.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler()
    return obj


def pivot(name, location=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.parent = parent
    return obj


def sway(obj, axis, angle):
    for frame, rotation in [(1, 0), (24, angle), (48, -angle / 2), (72, 0)]:
        obj.rotation_euler[axis] = rotation
        obj.keyframe_insert(data_path="rotation_euler", frame=frame)


def eye(x, y, z, parent):
    oval("Eye", (x, y, z), (.028, .033, .033), BLACK, parent)
    oval("Eye glint", (x + .02, y, z + .011), (.009, .009, .009), CREAM, parent)


def bird():
    red = material("Scarlet plumage", (.66, .025, .013))
    indigo = material("Blue flight feathers", (.025, .14, .53))
    gold = material("Yellow wing coverts", (.92, .55, .025))
    ivory = material("Upper bill", (.79, .69, .50))
    oval("Body", (0, 0, .43), (.20, .16, .32), red).rotation_euler.y = -.37
    head = pivot("Head turn", (.13, 0, .72))
    oval("Head", (0, 0, 0), (.17, .14, .16), red, head)
    oval("Upper bill", (.16, 0, -.031), (.103, .087, .092), ivory, head)
    oval("Hook", (.22, 0, -.094), (.045, .060, .075), BLACK, head)
    for side in [-1, 1]:
        oval("Bare cheek", (.045, side * .113, -.005), (.103, .038, .095), CREAM, head)
        eye(.057, side * .144, .032, head)
        wing = pivot("Wing stretch", (.02, side * .132, .55))
        for i in range(7):
            feather = oval("Layered primary", (-.17 - i * .034, side * (.01 + i * .008), -.09 + i * .032),
                           (.22, .037, .051), indigo, wing)
            feather.rotation_euler.y = -.55
        oval("Yellow band", (-.07, side * .036, -.025), (.20, .075, .091), gold, wing).rotation_euler.y = -.55
        oval("Shoulder", (.032, side * .044, .055), (.15, .068, .097), red, wing)
        segment("Foot", (.06, side * .08, .26), (.10, side * .08, .13), .027, .021, BLACK)
        for i in [-1, 0, 1]:
            segment("Toe", (.10, side * .08, .13), (.197, side * .08 + .024 * i, .105), .013, .008, BLACK)
        sway(wing, 0, side * .29)
    for i in range(-2, 3):
        oval("Tail feather", (-.33, .035 * i, .18), (.37, .038, .036), red if i == 0 else indigo).rotation_euler.y = -.45
    sway(head, 2, .23)


def howler():
    russet = material("Russet guard hair", (.32, .095, .032))
    copper = material("Back fur", (.48, .154, .046))
    face = material("Bare muzzle", (.12, .055, .034))
    oval("Back and ribs", (-.12, 0, .48), (.37, .20, .25), copper)
    head = pivot("Calling head", (.26, 0, .65))
    oval("Mantle", (0, 0, 0), (.185, .17, .16), russet, head)
    oval("Face", (.12, 0, -.005), (.102, .11, .099), face, head)
    jaw = pivot("Calling jaw", (.108, 0, -.048), head)
    oval("Throat", (.024, 0, -.051), (.091, .103, .091), russet, jaw)
    for s in [-1, 1]:
        eye(.15, s * .078, .037, head)
        oval("Ear", (-.02, s * .145, .02), (.037, .037, .05), face, head)
        for x, bend in [(.20, -.035), (-.32, .075)]:
            segment("Upper limb", (x, s * .145, .49), (x + bend, s * .225, .25), .079, .056, russet)
            segment("Lower limb", (x + bend, s * .225, .25), (x + .09, s * .23, .09), .056, .031, russet)
            oval("Gripping hand", (x + .105, s * .23, .083), (.065, .046, .026), face)
    tail = pivot("Prehensile tail", (-.43, 0, .49))
    points = [(0, 0, 0), (-.25, .045, .055), (-.46, .07, -.07), (-.57, .09, -.27),
              (-.52, .085, -.45), (-.36, .07, -.48), (-.29, .04, -.36)]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        r = .049 - i * .004
        segment("Tail section", a, b, r, r - .004, russet, tail)
        oval("Tail joint", b, (r, r, r), russet, tail)
    sway(jaw, 1, .42)
    sway(tail, 2, .18)


def quadruped(species):
    colors = {
        "capybara": ((.34, .19, .081), (.23, .126, .056), (.43, .27, .13)),
        "tapir": ((.155, .106, .076), (.098, .070, .061), (.30, .218, .165)),
        "jaguar": ((.71, .36, .08), (.49, .21, .047), (.87, .72, .49))
    }
    coat, shade, accent = [material(f"{species} {i}", value) for i, value in enumerate(colors[species])]
    jaguar = species == "jaguar"
    capy = species == "capybara"
    z = .55 if capy else .73
    body = (.61, .27, .35) if capy else (.69, .24 if jaguar else .31, .28 if jaguar else .38)
    oval("Torso", (-.06, 0, z), body, coat)
    oval("Shoulders", (.36, 0, z + .035), (.28, body[1] * .96, body[2] * .88), coat)
    oval("Underbelly", (-.04, 0, z - .19), (.51, body[1] * .78, .14), accent if jaguar else shade)
    head = pivot("Head", (.50, 0, z + .135))
    oval("Skull", (.11, 0, .005), (.255, .186 if jaguar else .157, .166 if jaguar else .195), coat, head)
    oval("Muzzle", (.29, 0, -.073), (.172, .145 if capy else .124, .121), accent, head)
    if species == "tapir":
        oval("Flexible snout", (.398, 0, -.149), (.13, .09, .161), shade, head).rotation_euler.y = -.46
        segment("Low mane", (-.095, 0, .19), (.125, 0, .19), .086, .032, shade, head)
    else:
        oval("Nose", (.423, 0, -.070), (.053, .074, .046), BLACK, head)
    for side in [-1, 1]:
        sy = side * body[1] * .73
        for x in [-.46, .32]:
            oval("Haunch", (x, sy, z - .12), (.17 if jaguar else .19, .105, .23), coat)
            segment("Lower leg", (x, sy, z - .16), (x + .033, sy, .083), .084, .051, shade if not jaguar else coat)
            oval("Paw" if jaguar else "Foot", (x + .061, sy, .080), (.103, .068, .052), shade)
        ear_height = .106 if species == "tapir" else .061
        oval("Ear", (.039, side * .118, .153), (.061, .041, ear_height), shade, head)
        oval("Ear rim", (.061, side * .121, .17), (.033, .033, ear_height * .73), accent, head)
        eye(.227 if jaguar else .184, side * .148, .041, head)
        if jaguar:
            oval("Whisker pad", (.30, side * .092, -.071), (.113, .069, .059), CREAM, head)
    sway(head, 1, .20 if capy else .095)
    if not jaguar:
        return
    tail = pivot("Tail flick", (-.63, 0, .79))
    previous = (0, 0, 0)
    for i in range(1, 12):
        point = (-i * .072, .13 * sin(i * .27), -.23 * sin(i * .23))
        radius = .061 - i * .003
        ink = BLACK if i % 3 == 2 else coat
        segment("Tail", previous, point, radius + .003, radius, ink, tail)
        oval("Rounded tail", point, (radius, radius, radius), ink, tail)
        previous = point
    sway(tail, 2, .24)
    rng = Random(17)
    for side in [-1, 1]:
        for row in range(5):
            for col in range(10):
                x = -.60 + col * .113 + rng.uniform(-.04, .04)
                angle = -.92 + row * .46 + rng.uniform(-.13, .13)
                belly = sqrt(max(.04, 1 - ((x + .06) / body[0]) ** 2))
                y = side * (body[1] * belly * cos(angle) + .006)
                zz = z + body[2] * belly * sin(angle)
                oval("Rosette outer ring", (x, y, zz), (.049, .014, .043), BLACK)
                oval("Rosette center", (x, y + side * .010, zz), (.029, .009, .022), shade)


def landscape():
    soil = material("Trail clay", (.25, .167, .081))
    forest = material("Forest floor", (.10, .15, .055))
    water = material("River", (.028, .24, .22))
    for name, x, width, mat, z in [("Forest floor", 0, 32, forest, -.12),
                                   ("Trail", 0, 2.15, soil, -.06),
                                   ("River channel", -7.1, 4.8, water, -.042)]:
        bpy.ops.mesh.primitive_plane_add(size=2, location=(x, 31, z))
        obj = finish(bpy.context.object, name, mat, smooth=False)
        obj.scale = (width / 2, 35, 1)
    bark = material("Wet bark", (.106, .067, .035))
    cut = material("Weathered heartwood", (.29, .199, .103))
    for a, b, width in [((-3, 14.7, 2.63), (-6.1, 15.7, 3), .13),
                         ((3, 26.7, 2.4), (6.0, 27.5, 2.73), .14),
                         ((-3.6, 62.7, .17), (-6.1, 64.1, .7), .28)]:
        segment("Perch or deadfall", a, b, width, width * .72, bark)
        oval("Exposed wood", a, (width * .48, width * .67, width * .65), cut)


def merge_stationary_meshes():
    groups = {}
    for obj in bpy.context.scene.objects:
        if obj.type == 'MESH':
            groups.setdefault(obj.parent, []).append(obj)
    for members in groups.values():
        if len(members) < 2:
            continue
        bpy.ops.object.select_all(action='DESELECT')
        for obj in members:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = members[0]
        bpy.ops.object.join()


def export(name, build):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    build()
    merge_stationary_meshes()
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 72
    bpy.context.scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f"{name}.glb"), export_format="GLB",
                              export_animation_mode="SCENE", export_tangents=True)


BLACK = material("Charcoal", (.023, .012, .008))
CREAM = material("Pale markings", (.81, .74, .59))

export("trail", landscape)
export("macaw", bird)
export("howler", howler)
for animal in ["capybara", "tapir", "jaguar"]:
    export(animal, lambda: quadruped(animal))
