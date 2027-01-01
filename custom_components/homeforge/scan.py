"""Wandelt den ZIP-Export einer Scan-App (RoomPlan, data/scan.json) in ein GLB um.

Es werden nur Wände, Boden, Türen, Fenster und Möbel gelesen. Standortangaben
aus dem Export werden weder gelesen noch gespeichert.
"""

import json
import math
import struct
import zipfile

MAX_JSON = 30_000_000

COLORS = {
    "floor": (0.76, 0.62, 0.45, 1),
    "wall": (0.92, 0.92, 0.90, 1),
    "door": (0.45, 0.30, 0.18, 1),
    "glass": (0.45, 0.70, 0.95, 0.45),
    "soft": (0.32, 0.42, 0.55, 1),
    "wood": (0.62, 0.45, 0.28, 1),
    "appl": (0.75, 0.77, 0.80, 1),
    "white": (0.97, 0.97, 0.97, 1),
    "dark": (0.15, 0.16, 0.18, 1),
    "misc": (0.60, 0.62, 0.66, 1),
}
OBJECTS = {
    "storage": "wood", "television": "dark", "toilet": "white", "bathtub": "white",
    "sink": "white", "washerDryer": "white", "refrigerator": "appl", "oven": "appl",
    "dishwasher": "appl", "stove": "dark", "fireplace": "dark",
}
FACES = ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))


def _point(t, p):
    """Punkt mit der spaltenweise gespeicherten 4x4-Matrix verschieben und drehen."""
    return tuple(t[i] * p[0] + t[4 + i] * p[1] + t[8 + i] * p[2] + t[12 + i] for i in range(3))


def _local(t, p):
    """Umkehrung von _point (die Matrizen enthalten nur Drehung und Verschiebung)."""
    d = [p[i] - t[12 + i] for i in range(3)]
    return tuple(sum(t[4 * a + i] * d[i] for i in range(3)) for a in range(3))


def _cross(o, a, b):
    return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])


def _triangles(points):
    """Zerlegt den Bodenumriss in Dreiecke (Ohren abschneiden)."""
    flat = [(p[0], p[2]) for p in points]
    idx = list(range(len(flat)))
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(flat, flat[1:] + flat[:1]))
    if area < 0:
        idx.reverse()
    result = []
    while len(idx) > 3:
        for i in range(len(idx)):
            a, b, c = idx[i - 1], idx[i], idx[(i + 1) % len(idx)]
            if _cross(flat[a], flat[b], flat[c]) <= 0:
                continue
            if any(
                min(
                    _cross(flat[a], flat[b], flat[p]),
                    _cross(flat[b], flat[c], flat[p]),
                    _cross(flat[c], flat[a], flat[p]),
                ) >= 0
                for p in idx
                if p not in (a, b, c)
            ):
                continue
            result.append((a, b, c))
            del idx[i]
            break
        else:
            del idx[0]
    if len(idx) == 3:
        result.append(tuple(idx))
    return result


def _meshes(data):
    # Jede Wand, Tür, jedes Möbelstück und jeder Raumboden bekommt ein eigenes
    # Material ("wall:3"), damit man es später einzeln einfärben kann
    mesh = {}
    part = 0

    def points_of(kind):
        return mesh.setdefault(f"{kind}:{part}", [])

    def box(name, t, x0, x1, y0, y1, z0, z1):
        if x1 - x0 < 0.005 or y1 - y0 < 0.005 or z1 - z0 < 0.002:
            return
        v = [_point(t, (x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        for a, b, c, d in FACES:
            points_of(name).extend((v[a], v[b], v[c], v[a], v[c], v[d]))

    def ground(floor, lift):
        corners = [_point(floor["transform"], p) for p in floor.get("polygonCorners") or []]
        if len(corners) < 3:
            return False
        corners = [(x, y + lift, z) for x, y, z in corners]
        for a, b, c in _triangles(corners):
            points_of("floor").extend((corners[a], corners[c], corners[b]))
        return True

    for floor in data["floors"]:
        if not ground(floor, 0):
            w, h = (v / 2 for v in floor["dimensions"][:2])
            box("floor", floor["transform"], -w, w, -h, h, -0.02, 0)

    # Einzelne Räume knapp über dem Gesamtboden
    for room in data.get("rooms") or []:
        for floor in room.get("floors") or []:
            part += 1
            ground(floor, 0.004)

    for wall in data["walls"]:
        part += 1
        t = wall["transform"]
        w, h = (v / 2 for v in wall["dimensions"][:2])
        top = h  # volle Wandhöhe
        holes = []
        for kind in ("doors", "windows", "openings"):
            for item in data.get(kind, []):
                if item.get("parentIdentifier") != wall["identifier"]:
                    continue
                c = _local(t, item["transform"][12:15])
                iw, ih = (v / 2 for v in item["dimensions"][:2])
                holes.append((max(-w, c[0] - iw), min(w, c[0] + iw), c[1] - ih, c[1] + ih, kind))
        x = -w
        for a, b, y0, y1, kind in sorted(holes):
            box("wall", t, x, a, -h, top, -0.05, 0.05)
            box("wall", t, a, b, -h, min(y0, top), -0.05, 0.05)
            box("wall", t, a, b, max(y1, -h), top, -0.05, 0.05)
            if kind == "doors":
                box("door", t, a + 0.03, b - 0.03, max(y0, -h), min(y1, top), -0.02, 0.02)
            if kind == "windows":
                box("glass", t, a, b, max(y0, -h), min(y1, top), -0.01, 0.01)
            x = max(x, b)
        box("wall", t, x, w, -h, top, -0.05, 0.05)

    for item in data.get("objects", []):
        part += 1
        t = item["transform"]
        w, h, z = (v / 2 for v in item["dimensions"])
        kind = next(iter(item.get("category") or {}), "")
        if kind in ("sofa", "bed"):
            box("soft", t, -w, w, -h, 0 if kind == "sofa" else h * 0.6, -z, z)
            if kind == "sofa":
                box("soft", t, -w, w, 0, h, -z, -z * 0.55)
            else:
                box("white", t, -w * 0.8, w * 0.8, h * 0.6, h, -z * 0.9, -z * 0.55)
        elif kind in ("table", "chair"):
            seat = h - 0.06 if kind == "table" else 0
            box("wood", t, -w, w, seat, seat + 0.06, -z, z)
            for x0 in (-w, w - 0.04):
                for z0 in (-z, z - 0.04):
                    box("dark", t, x0, x0 + 0.04, -h, seat, z0, z0 + 0.04)
            if kind == "chair":
                box("wood", t, -w, w, 0, h, -z, -z + 0.06)
        else:
            box(OBJECTS.get(kind, "misc"), t, -w, w, -h, h, -z, z)
    return {name: points for name, points in mesh.items() if points}


def _normals(points):
    result = []
    for a, b, c in zip(points[::3], points[1::3], points[2::3]):
        u = [b[i] - a[i] for i in range(3)]
        v = [c[i] - a[i] for i in range(3)]
        n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        length = math.hypot(*n) or 1
        result += [tuple(x / length for x in n)] * 3
    return result


def _uvs(points, normals):
    """Texturkoordinaten in Metern, passend zur Ausrichtung der Fläche."""
    result = []
    for p, n in zip(points, normals):
        x, y, z = (abs(v) for v in n)
        result.append((p[0], p[2]) if y >= x and y >= z else (p[2], -p[1]) if x >= z else (p[0], -p[1]))
    return result


def _glb(mesh):
    everything = [p for points in mesh.values() for p in points]
    low = [min(p[i] for p in everything) for i in range(3)]
    high = [max(p[i] for p in everything) for i in range(3)]
    offset = ((low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2)
    doc = {
        "asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}], "meshes": [{"primitives": []}], "materials": [],
        "buffers": [{}], "bufferViews": [], "accessors": [],
    }
    binary = bytearray()

    def add(points, limits, size=3):
        doc["bufferViews"].append(
            {"buffer": 0, "byteOffset": len(binary), "byteLength": len(points) * size * 4, "target": 34962}
        )
        for p in points:
            binary.extend(struct.pack(f"<{size}f", *p))
        accessor = {
            "bufferView": len(doc["bufferViews"]) - 1,
            "componentType": 5126, "count": len(points), "type": f"VEC{size}",
        }
        if limits:
            accessor["min"] = [min(p[i] for p in points) for i in range(3)]
            accessor["max"] = [max(p[i] for p in points) for i in range(3)]
        doc["accessors"].append(accessor)
        return len(doc["accessors"]) - 1

    for name, points in mesh.items():
        moved = [tuple(p[i] - offset[i] for i in range(3)) for p in points]
        color = COLORS[name.split(":")[0]]
        material = {
            "name": name, "doubleSided": True,
            "pbrMetallicRoughness": {
                "baseColorFactor": list(color), "metallicFactor": 0, "roughnessFactor": 0.85,
            },
        }
        if color[3] < 1:
            material["alphaMode"] = "BLEND"
        normals = _normals(moved)
        doc["materials"].append(material)
        doc["meshes"][0]["primitives"].append(
            {
                "attributes": {"POSITION": add(moved, True), "NORMAL": add(normals, False), "TEXCOORD_0": add(_uvs(moved, normals), False, 2)},
                "material": len(doc["materials"]) - 1,
            }
        )
    doc["buffers"][0]["byteLength"] = len(binary)
    text = json.dumps(doc).encode()
    text += b" " * (-len(text) % 4)
    return (
        struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(binary))
        + struct.pack("<II", len(text), 0x4E4F534A) + text
        + struct.pack("<II", len(binary), 0x004E4942) + bytes(binary)
    )


def zip_to_glb(path) -> bytes | None:
    """Gibt das GLB zurück oder None, wenn die ZIP kein lesbarer Scan ist."""
    try:
        with zipfile.ZipFile(path) as archive:
            info = next(
                (i for i in archive.infolist() if i.filename.endswith("data/scan.json")), None
            )
            if info is None or info.file_size > MAX_JSON:
                return None
            data = json.loads(archive.read(info))
        mesh = _meshes(data.get("structure") or data)
        return _glb(mesh) if mesh else None
    except (OSError, ValueError, KeyError, TypeError, IndexError, zipfile.BadZipFile):
        return None
