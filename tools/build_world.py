#!/usr/bin/env python3
"""OpenStreetMap(Overpass) JSON을 산책 게임용 assets/data/moran-world.json으로 바꾼다.

사용법: python3 tools/build_world.py <overpass.json> [-o assets/data/moran-world.json]

네트워크를 쓰지 않는다. 같은 입력이면 항상 같은 파일이 나온다.
좌표는 docs/game/DEV_PLAN.md를 따른다. 원점은 범위 중앙, 1단위 = 1m, x는 동쪽, z는 남쪽.
"""
import argparse
import json
import math
import zlib
from pathlib import Path

# https://overpass-api.de/api/interpreter 에 보낸 질의. bbox는 게임 범위보다 약간 넓다.
OVERPASS_QUERY = (
    '[out:json][timeout:40][bbox:37.4260,127.1235,37.4350,127.1365];'
    '(way["highway"];way["building"];relation["building"];way["railway"];way["waterway"];'
    'way["natural"="water"];relation["natural"="water"];way["leisure"];way["landuse"];way["amenity"];'
    'node["railway"];node["public_transport"="station"];'
    'node["amenity"~"marketplace|townhall|police|hospital|bus_station|post_office"];'
    'way["shop"];node["shop"~"mall|supermarket|department_store"];);out tags geom;'
)

SOUTH, NORTH, WEST, EAST = 37.4274, 37.4344, 127.1243, 127.1360
WIDTH, DEPTH = 1034, 777  # 범위의 동서, 남북 길이(m)
MARGIN = 30  # 가장자리에서 도로와 공터가 끊겨 보이지 않게 더 남기는 폭(m)

LEVEL_HEIGHT = 3.2
WATER_WIDTH = 8

# 도로 폭(m)은 OSM에 거의 없어 종류별로 정한 값이다.
ROAD_WIDTH = {
    "motorway": 14, "motorway_link": 6, "trunk_link": 6,
    "primary": 18, "primary_link": 6, "secondary": 11, "secondary_link": 6, "tertiary": 8,
    "residential": 6, "service": 4, "track": 3, "footway": 2.5, "cycleway": 2.5, "steps": 2.5,
}
ONEWAY_WIDTH = {"primary": 13, "tertiary": 6}

# 배경 건물
FRONT_ROADS = {"primary", "secondary", "tertiary", "residential"}
SETBACKS = (2.0, 5.0, 8.0)  # 도로 끝에서 물러나는 거리. 앞에서부터 시도한다.
ROAD_CLEARANCE = 1.6  # 캐릭터(반지름 0.4m)가 도로와 건물 사이로 여유 있게 지나가는 폭
FILLER_GAP = 0.4  # 배경 건물 사이. 캐릭터가 끼지 않도록 지나갈 수 없는 폭으로 둔다.
BUILDING_CLEARANCE = 2.0
WATER_CLEARANCE = 1.0
EXIT_CLEARANCE = 5.0
EMPTY_RADIUS = 40  # 이 반경에서
EMPTY_COVERAGE = 0.08  # 실제 건물이 차지하는 비율이 이보다 낮아야 비어 있는 블록으로 본다.


def noise(*key):
    """키마다 고정된 0 이상 1 미만의 값. 실행할 때마다 같다."""
    return zlib.crc32(":".join(map(str, key)).encode()) / 2**32


def project(point):
    return (
        ((point["lon"] - WEST) / (EAST - WEST) - 0.5) * WIDTH,
        ((NORTH - point["lat"]) / (NORTH - SOUTH) - 0.5) * DEPTH,
    )


def rounded(points):
    result = []
    for x, z in points:
        point = [round(x, 2) + 0.0, round(z, 2) + 0.0]
        if not result or result[-1] != point:
            result.append(point)
    return result


# ---- 기하 ----

def segment_distance(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dz * dz
    t = 0 if length2 == 0 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length2))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz)


def crosses(a, b, c, d):
    def side(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0


def segments_distance(a, b, c, d):
    if crosses(a, b, c, d):
        return 0
    return min(segment_distance(a, c, d), segment_distance(b, c, d),
               segment_distance(c, a, b), segment_distance(d, a, b))


def contains(polygon, p):
    inside = False
    for a, b in zip(polygon, polygon[1:] + polygon[:1]):
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
            inside = not inside
    return inside


def edges(polygon):
    return list(zip(polygon, polygon[1:] + polygon[:1]))


def polygon_distance(p, q):
    if contains(p, q[0]) or contains(q, p[0]):
        return 0
    return min(segments_distance(a, b, c, d) for a, b in edges(p) for c, d in edges(q))


def line_distance(polygon, line):
    if contains(polygon, line[0]):
        return 0
    return min(segments_distance(a, b, c, d) for a, b in edges(polygon) for c, d in zip(line, line[1:]))


def signed_area(polygon):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in edges(polygon)) / 2


def bounds(points):
    xs, zs = [p[0] for p in points], [p[1] for p in points]
    return min(xs), min(zs), max(xs), max(zs)


def near(a, b, distance):
    return (a[0] - distance <= b[2] and b[0] - distance <= a[2]
            and a[1] - distance <= b[3] and b[1] - distance <= a[3])


LIMIT_X, LIMIT_Z = WIDTH / 2 + MARGIN, DEPTH / 2 + MARGIN


def clip_line(points):
    """범위 밖을 잘라낸다. 범위를 드나드는 선은 여러 조각이 된다."""
    parts, current = [], []
    for a, b in zip(points, points[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        t0, t1 = 0.0, 1.0
        for p, q in ((-dx, a[0] + LIMIT_X), (dx, LIMIT_X - a[0]), (-dz, a[1] + LIMIT_Z), (dz, LIMIT_Z - a[1])):
            if p == 0:
                if q < 0:
                    t0, t1 = 1.0, 0.0
            elif p < 0:
                t0 = max(t0, q / p)
            else:
                t1 = min(t1, q / p)
        if t0 >= t1:
            if len(current) > 1:
                parts.append(current)
            current = []
            continue
        if t0 > 0 or not current:
            if len(current) > 1:
                parts.append(current)
            current = [(a[0] + t0 * dx, a[1] + t0 * dz)]
        current.append((a[0] + t1 * dx, a[1] + t1 * dz))
        if t1 < 1:
            parts.append(current)
            current = []
    if len(current) > 1:
        parts.append(current)
    return parts


def clip_polygon(points):
    for axis, limit, sign in ((0, LIMIT_X, 1), (0, LIMIT_X, -1), (1, LIMIT_Z, 1), (1, LIMIT_Z, -1)):
        result = []
        for a, b in edges(points):
            inside_a, inside_b = sign * a[axis] <= limit, sign * b[axis] <= limit
            if inside_a:
                result.append(a)
            if inside_a != inside_b:
                t = (sign * limit - a[axis]) / (b[axis] - a[axis])
                result.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        points = result
        if len(points) < 3:
            return []
    return points


# ---- OSM 요소 읽기 ----

def area_kind(tags):
    if tags.get("amenity") == "marketplace":
        return "market"
    if tags.get("amenity") in ("school", "parking", "fire_station"):
        return tags["amenity"]
    if tags.get("leisure") in ("park", "pitch"):
        return tags["leisure"]
    if tags.get("landuse") in ("grass", "farmland"):
        return "grass"
    if tags.get("landuse") == "residential":
        return "residential"
    return None


def ring(points):
    """닫는 점을 빼고 방향을 하나로 맞춘다."""
    points = rounded(points)
    if len(points) > 1 and points[0] == points[-1]:
        points.pop()
    return points[::-1] if signed_area(points) < 0 else points


def read_elements(elements):
    roads, buildings, water, areas, exits = [], [], [], [], []
    for element in sorted(elements, key=lambda e: (e["type"], e["id"])):
        tags = element.get("tags", {})
        if element["type"] == "node":
            if tags.get("railway") == "subway_entrance" and tags.get("ref"):
                x, z = rounded([project(element)])[0]
                if abs(x) <= WIDTH / 2 and abs(z) <= DEPTH / 2:
                    exits.append({"ref": tags["ref"], "x": x, "z": z})
            continue
        if element["type"] != "way" or not element.get("geometry"):
            # 건물 관계(relation)는 현재 자료에 없다. 생기면 조용히 빠지지 않게 알린다.
            print(f"건너뜀: {element['type']} {element['id']}")
            continue
        points = [project(p) for p in element["geometry"]]

        if "building" in tags:
            polygon = ring(points)
            box = bounds(polygon) if polygon else None
            if len(polygon) < 3 or box[0] > WIDTH / 2 or box[2] < -WIDTH / 2 or box[1] > DEPTH / 2 or box[3] < -DEPTH / 2:
                continue
            try:
                levels = float(tags["building:levels"])
            except (KeyError, ValueError):
                levels = 2 + int(noise(element["id"], "levels") * 4)
            building = {"id": element["id"], "h": round(levels * LEVEL_HEIGHT, 1), "points": polygon}
            if tags.get("name"):
                building["name"] = tags["name"]
            buildings.append(building)
        elif tags.get("highway") in ROAD_WIDTH and tags.get("area") != "yes":
            kind = tags["highway"]
            width = ONEWAY_WIDTH.get(kind) if tags.get("oneway") == "yes" else None
            for part in clip_line(points):
                road = {"id": element["id"], "kind": kind, "width": width or ROAD_WIDTH[kind], "points": rounded(part)}
                if tags.get("name"):
                    road["name"] = tags["name"]
                if len(road["points"]) > 1:
                    roads.append(road)
        elif "tunnel" in tags and "waterway" in tags:
            continue  # 대원천처럼 땅속으로 흐르는 물길은 거리에서 보이지 않는다.
        elif "waterway" in tags:
            for part in clip_line(points):
                item = {"id": element["id"], "width": WATER_WIDTH, "points": rounded(part)}
                if tags.get("name"):
                    item["name"] = tags["name"]
                water.append(item)
        else:
            kind = area_kind(tags)
            polygon = ring(clip_polygon(points[:-1])) if kind and points[0] == points[-1] else []
            if len(polygon) >= 3:
                area = {"id": element["id"], "kind": kind, "points": polygon}
                if tags.get("name"):
                    area["name"] = tags["name"]
                areas.append(area)
    exits.sort(key=lambda item: int(item["ref"]))
    return roads, buildings, water, areas, exits


# ---- 배경 건물 ----

def make_fillers(roads, buildings, water, areas, exits):
    """건물 자료가 비어 있는 블록의 도로변에 배경 건물을 세운다.

    가게 출입 지점은 도로변에 생기므로(logic.js) 모든 도로에서 ROAD_CLEARANCE만큼 비우면 막히지 않는다.
    """
    def boxed(items):
        return [(bounds(item["points"]), item) for item in items]

    road_boxes, building_boxes, water_boxes, area_boxes = map(boxed, (roads, buildings, water, areas))
    footprints = []
    for building in buildings:
        points = building["points"]
        center = (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
        footprints.append((center, abs(signed_area(points))))
    fillers = []

    def is_empty_block(center):
        covered = sum(size for c, size in footprints if math.dist(c, center) < EMPTY_RADIUS)
        return covered < EMPTY_COVERAGE * math.pi * EMPTY_RADIUS**2

    def is_free(polygon):
        box = bounds(polygon)
        if box[0] < -WIDTH / 2 or box[2] > WIDTH / 2 or box[1] < -DEPTH / 2 or box[3] > DEPTH / 2:
            return False
        for other, item in filler_boxes:
            if near(box, other, FILLER_GAP) and polygon_distance(polygon, item["points"]) < FILLER_GAP - 0.02:
                return False
        for other, item in building_boxes:
            if near(box, other, BUILDING_CLEARANCE) and polygon_distance(polygon, item["points"]) < BUILDING_CLEARANCE:
                return False
        for other, item in area_boxes:
            if near(box, other, 0) and polygon_distance(polygon, item["points"]) <= 0:
                return False
        for boxes, clearance in ((road_boxes, ROAD_CLEARANCE), (water_boxes, WATER_CLEARANCE)):
            for other, item in boxes:
                gap = item["width"] / 2 + clearance
                if near(box, other, gap) and line_distance(polygon, item["points"]) < gap:
                    return False
        return all(
            not contains(polygon, (e["x"], e["z"]))
            and min(segment_distance((e["x"], e["z"]), a, b) for a, b in edges(polygon)) >= EXIT_CLEARANCE
            for e in exits
        )

    filler_boxes = []
    for road_index, road in enumerate(roads):
        if road["kind"] not in FRONT_ROADS:
            continue
        for segment_index, (a, b) in enumerate(zip(road["points"], road["points"][1:])):
            length = math.dist(a, b)
            ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
            for side in (-1, 1):
                nx, nz = -uz * side, ux * side
                position, step = 0.0, 0
                while position < length:
                    key = (road["id"], road_index, segment_index, side, step)
                    step += 1
                    front = 7 + noise(*key, "front") * 6
                    deep = 8 + noise(*key, "deep") * 4
                    placed = False
                    # 자리가 좁으면 작은 건물로 한 번 더 시도한다.
                    for front, deep in ((front, deep), (6.0, 7.0)):
                        if position + front > length + 3:
                            continue
                        for setback in SETBACKS:
                            near_side = road["width"] / 2 + setback
                            corners = [
                                (a[0] + ux * along + nx * away, a[1] + uz * along + nz * away)
                                for along, away in (
                                    (position, near_side), (position + front, near_side),
                                    (position + front, near_side + deep), (position, near_side + deep))
                            ]
                            polygon = ring(corners)
                            center = (sum(p[0] for p in polygon) / 4, sum(p[1] for p in polygon) / 4)
                            if is_empty_block(center) and is_free(polygon):
                                levels = 2 + int(noise(*key, "levels") * 4)
                                filler = {
                                    "id": f"f{len(fillers) + 1}", "filler": True,
                                    "h": round(levels * LEVEL_HEIGHT, 1), "points": polygon,
                                }
                                fillers.append(filler)
                                filler_boxes.append((bounds(polygon), filler))
                                placed = True
                                break
                        if placed:
                            break
                    position += front + FILLER_GAP if placed else 2.0
    return fillers


def build(source):
    roads, buildings, water, areas, exits = read_elements(source["elements"])
    fillers = make_fillers(roads, buildings, water, areas, exits)
    return {
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL 1.0",
        "osmBase": source["osm3s"]["timestamp_osm_base"],
        "size": [WIDTH, DEPTH],
        "exits": exits,
        "roads": roads,
        "water": water,
        "areas": areas,
        "buildings": buildings + fillers,
    }


def write(world, path):
    """항목마다 한 줄씩 적어 변경된 곳을 비교하기 쉽게 한다."""
    def dump(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":"))

    lines = []
    for key, value in world.items():
        if key != "size" and isinstance(value, list):
            lines.append(f'{dump(key)}:[\n' + ",\n".join(map(dump, value)) + "\n]")
        else:
            lines.append(f"{dump(key)}:{dump(value)}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("source", type=Path, help="Overpass API 응답 JSON")
    parser.add_argument("-o", "--output", type=Path,
                        default=Path(__file__).resolve().parent.parent / "assets/data/moran-world.json")
    args = parser.parse_args()
    world = build(json.loads(args.source.read_text(encoding="utf-8")))
    write(world, args.output)
    filler_count = sum(1 for b in world["buildings"] if b.get("filler"))
    print(f"{args.output}: 도로 {len(world['roads'])}, 실제 건물 {len(world['buildings']) - filler_count}, "
          f"배경 건물 {filler_count}, 출구 {len(world['exits'])}, {args.output.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()
