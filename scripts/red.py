"""Arma la red del caso: las distancias por carretera, la mezcla de cada tienda (caso/red.json) y los caminos que dibuja
el mapa (interfaz/public/mapa/caminos.json).

Parte de los CSV de caso/ y de los caminos de Natural Earth 1:10m. Lo que produce ya está en el repo: solo hay que
correrlo de nuevo si cambian las tiendas, los centros o los puertos.

Uso: uv run --group mapa python scripts/red.py CARPETA   (con ne_10m_roads.geojson y
ne_10m_admin_0_countries.geojson, de Natural Earth)
"""

from __future__ import annotations

import csv
import heapq
import json
import math
import random
import sys
from itertools import pairwise
from pathlib import Path

import networkx as nx
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, shape
from shapely.prepared import prep

RAIZ = Path(__file__).resolve().parent.parent
CASO = RAIZ / "caso"
MAPA = RAIZ / "interfaz" / "public" / "mapa"
Punto = tuple[float, float]

#: Uniones que a Natural Earth le faltan: la entrada a Osorno desde la Ruta 5.
UNIONES: list[tuple[Punto, Punto]] = [((-73.133, -40.574), (-73.083, -40.60))]
#: La Ruta 68, de Santiago a Viña del Mar, tampoco está.
TRAZADOS: list[list[Punto]] = [
    [(-70.757, -33.452), (-70.862, -33.448), (-70.955, -33.452), (-71.045, -33.425), (-71.135, -33.405),
     (-71.215, -33.388), (-71.262, -33.362), (-71.345, -33.335), (-71.412, -33.322), (-71.462, -33.262),
     (-71.512, -33.185), (-71.545, -33.115), (-71.548, -33.045)],
]  # fmt: skip
#: Los caminos de Natural Earth son más rectos que los de verdad: cuánto hay que alargarlos, por latitud, para que las
#: distancias a Santiago calcen con las de Vialidad.
ALARGA = [(-23.6, 1.04), (-27.4, 1.135), (-29.9, 1.07), (-33.4, 1.026), (-35.5, 0.995), (-38.7, 1.015), (-90, 1.03)]
#: Tiendas a las que se llega en barcaza desde Puerto Montt: dónde desembarca, km por tierra desde ahí, costo del viaje
#: de ida y vuelta en $ y días que agrega, contando la espera del zarpe. Llevar un tráiler a Puerto Natales costaba casi
#: $3 millones en abril de 2022 (CNTC, en MundoMarítimo): por la UF son $3,9 millones de hoy, y la vuelta suma un
#: tercio. El de Coyhaique es una estimación.
BARCAZAS = {
    "GXQ": ((-72.82, -45.465), 82, 2_300_000, 2.6),
    "PUQ": ((-72.51, -51.735), 247, 5_200_000, 4.5),
}
#: A Castro se cruza el canal de Chacao: $24.500 por cada vehículo de más de 6.000 kilos (Cruz del Sur, octubre de
#: 2026), tracto y semirremolque, ida y vuelta.
CHACAO = (4 * 24_500, 0.3)
PUERTO_MONTT = (-72.95, -41.48)

#: Qué parte de la venta es de cada familia, y cuánto se aparta cada zona: más herramientas y electrónica en el norte
#: minero, menos jardín en el desierto, más línea blanca y pisos en el sur.
MEZCLA = {
    "Línea blanca": 0.14, "Muebles": 0.15, "Electrónica": 0.09, "Herramientas": 0.12, "Jardín y terraza": 0.12,
    "Pisos y pinturas": 0.15, "Baño y cocina": 0.11, "Menaje y textil": 0.12,
}  # fmt: skip
ZONAS = {
    "Norte grande": [1.15, 1.0, 1.1, 1.25, 0.7, 0.9, 1.0, 1.0],
    "Norte chico": [1.0, 1.0, 1.0, 1.1, 1.0, 1.0, 1.0, 1.0],
    "Valparaíso": [0.95, 1.05, 1.0, 0.95, 1.05, 1.0, 1.0, 1.1],
    "Santiago": [0.95, 1.1, 1.15, 0.9, 1.05, 0.9, 1.0, 1.1],
    "Centro sur": [1.0, 0.95, 0.9, 1.1, 1.1, 1.05, 1.0, 0.95],
    "Biobío y Ñuble": [1.05, 0.95, 0.9, 1.05, 0.95, 1.1, 1.0, 0.95],
    "Sur": [1.2, 0.9, 0.85, 1.05, 0.8, 1.25, 1.0, 0.9],
    "Austral": [1.3, 0.95, 0.95, 1.0, 0.5, 1.15, 1.05, 1.0],
}


def leer(nombre: str) -> list[dict[str, str]]:
    with (CASO / nombre).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def distancia(a: Punto, b: Punto) -> float:
    la, lb = math.radians(a[1]), math.radians(b[1])
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin(math.radians(b[0] - a[0]) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def esfera(p: Punto) -> tuple[float, float, float]:
    """El punto en el espacio, en km: así «cerca» se mide igual en todas las latitudes."""
    lon, lat = math.radians(p[0]), math.radians(p[1])
    return 6371 * math.cos(lat) * math.cos(lon), 6371 * math.cos(lat) * math.sin(lon), 6371 * math.sin(lat)


# ---------------------------------------------------------------- el grafo de caminos


def grafo(carpeta: Path) -> nx.Graph:
    """Los caminos de Chile como un grafo, con los km de cada tramo ya corregidos. Aysén y Magallanes quedan aparte: por
    tierra solo se llega a ellos desde Argentina."""
    paises = json.loads((carpeta / "ne_10m_admin_0_countries.geojson").read_text(encoding="utf-8"))
    chile = next(shape(f["geometry"]) for f in paises["features"] if f["properties"].get("ADM0_A3") == "CHL")
    cerca = prep(chile.buffer(0.07))
    g = nx.Graph()
    caminos = json.loads((carpeta / "ne_10m_roads.geojson").read_text(encoding="utf-8"))["features"]
    for f in caminos:
        if not f["geometry"] or f["properties"]["type"] == "Ferry Route":
            continue
        c = f["geometry"]["coordinates"]
        for linea in [c] if f["geometry"]["type"] == "LineString" else c:
            if not any(-76 < p[0] < -66 and -56 < p[1] < -17 for p in linea):
                continue
            agregar(g, linea, lambda p: cerca.contains(Point(p)))
    unir_cruces(g, 1.3, 12)
    unir_extremos(g, 9)
    unir_partes(g, 30)
    unir_cruces(g, 2.4, 14)
    unir_cruces(g, 6.5, 60, (-73.35, -37.15, -72.9, -36.6))  # los puentes del Biobío
    for a, b in UNIONES:
        p, q = cercano(g, a), cercano(g, b)
        g.add_edge(p, q, km=distancia(p, q))
    for trazado in TRAZADOS:
        puntas = cercano(g, trazado[0]), cercano(g, trazado[-1])
        agregar(g, [puntas[0], *trazado, puntas[1]])
    for a, b, e in g.edges(data=True):
        lat = (a[1] + b[1]) / 2
        e["km"] *= next(f for tope, f in ALARGA if lat >= tope)
    return g


def agregar(g: nx.Graph, linea: list[Punto], sirve=lambda _: True) -> None:
    """Suma una línea al grafo en pasos de no más de 2 km."""
    for a, b in pairwise(linea):
        n = max(1, math.ceil(distancia(a, b) / 2))
        pts = [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n + 1)]
        for p, q in pairwise(pts):
            if sirve(((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)):
                p, q = (round(p[0], 4), round(p[1], 4)), (round(q[0], 4), round(q[1], 4))
                if p != q:
                    g.add_edge(p, q, km=distancia(p, q))


def cercano(g: nx.Graph | list[Punto], p: Punto) -> Punto:
    return min(g, key=lambda x: distancia(x, p))


def largo(g: nx.Graph, a: Punto, b: Punto) -> float:
    try:
        return nx.dijkstra_path_length(g, a, b, weight="km")
    except nx.NetworkXNoPath:
        return math.inf


def unir_cruces(g: nx.Graph, radio: float, vuelta: float, caja: tuple[float, ...] | None = None) -> None:
    """Une puntos a menos de `radio` km si por los caminos quedan mucho más lejos."""
    nodos = [n for n in g if caja is None or (caja[0] <= n[0] <= caja[2] and caja[1] <= n[1] <= caja[3])]
    pares = cKDTree([esfera(p) for p in nodos]).query_pairs(radio)
    for i, j in sorted(pares, key=lambda x: distancia(nodos[x[0]], nodos[x[1]])):
        a, b = nodos[i], nodos[j]
        d = distancia(a, b)
        if not g.has_edge(a, b) and largo(g, a, b) > max(vuelta, 6 * d):
            g.add_edge(a, b, km=d)


def unir_extremos(g: nx.Graph, radio: float) -> None:
    nodos = list(g)
    arbol = cKDTree([esfera(p) for p in nodos])
    for p in [x for x in nodos if g.degree(x) == 1]:
        for j in sorted(arbol.query_ball_point(esfera(p), radio), key=lambda j: distancia(p, nodos[j])):
            q = nodos[j]
            d = distancia(p, q)
            if q != p and not g.has_edge(p, q) and largo(g, p, q) > max(20, 5 * d):
                g.add_edge(p, q, km=d)
                break


def unir_partes(g: nx.Graph, tope: float) -> None:
    while True:
        partes = sorted(nx.connected_components(g), key=len, reverse=True)
        principal = list(partes[0])
        arbol = cKDTree([esfera(p) for p in principal])
        mejor = None
        for parte in partes[1:]:
            for q in parte:
                d, j = arbol.query(esfera(q))
                if mejor is None or d < mejor[0]:
                    mejor = (d, principal[j], q)
        if mejor is None or distancia(mejor[1], mejor[2]) > tope:
            return
        g.add_edge(mejor[1], mejor[2], km=distancia(mejor[1], mejor[2]))


# ---------------------------------------------------------------- las barcazas


def ruta_mar(desde: Punto, hasta: Punto) -> list[Punto]:
    """El camino más corto por el agua entre dos puntos, por los canales, sobre la máscara de agua del mapa."""
    o, n, paso = -78.0, -17.0, 1 / 120
    agua = np.asarray(Image.open(MAPA / "mascara.webp"))[..., 0] > 110
    # lejos de la orilla cuesta menos
    orilla = Image.fromarray((agua * 255).astype(np.uint8)).resize((agua.shape[1] // 3, agua.shape[0] // 3), Image.BOX)
    a = np.asarray(orilla).astype(float) / 255
    costo = np.where(a > 0.99, 1.0, np.where(a > 0.3, 3.0, 60.0))
    paso *= 3
    celda = lambda p: (int((n - p[1]) / paso), int((p[0] - o) / paso))  # noqa: E731
    ini, fin = celda(desde), celda(hasta)
    mejor = {ini: 0.0}
    antes: dict[tuple[int, int], tuple[int, int]] = {}
    cola = [(0.0, ini)]
    while cola:
        c, x = heapq.heappop(cola)
        if x == fin:
            break
        if c > mejor[x]:
            continue
        cos = math.cos(math.radians(n - x[0] * paso))
        for i, j in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            y = (x[0] + i, x[1] + j)
            if 0 <= y[0] < a.shape[0] and 0 <= y[1] < a.shape[1]:
                k = c + math.hypot(i, j * cos) * costo[y]
                if k < mejor.get(y, math.inf):
                    mejor[y] = k
                    antes[y] = x
                    heapq.heappush(cola, (k, y))
    camino = [fin]
    while camino[-1] != ini:
        camino.append(antes[camino[-1]])
    pts = [(o + (j + 0.5) * paso, n - (i + 0.5) * paso) for i, j in reversed(camino)]
    linea = LineString([desde, *pts[1:-1], hasta]).simplify(0.03)
    return suavizar([(x, y) for x, y in linea.coords])


def suavizar(p: list[Punto]) -> list[Punto]:
    """Dos pasadas de Chaikin: corta las esquinas."""
    for _ in range(2):
        q = [p[0]]
        for a, b in pairwise(p):
            q += [
                (0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]),
                (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]),
            ]
        p = [*q, p[-1]]
    return p


# ---------------------------------------------------------------- lo que se escribe


def main() -> None:
    carpeta = Path(sys.argv[1])
    g = grafo(carpeta)
    continente = list(max(nx.connected_components(g), key=len))
    austral = [p for p in g if p[1] < -44]
    tiendas, centros, puertos = leer("tiendas.csv"), leer("centros.csv"), leer("puertos.csv")

    def acercar(p: Punto) -> tuple[Punto, float]:
        """El punto de los caminos más cercano, y a cuántos km está."""
        q = cercano(austral if p[1] < -44 else continente, p)
        return q, distancia(p, q)

    lugar = {t["id"]: acercar((float(t["lon"]), float(t["lat"]))) for t in tiendas}
    lugar |= {f"C:{c['id']}": acercar((float(c["lon"]), float(c["lat"]))) for c in centros}
    lugar |= {f"P:{p['id']}": acercar((float(p["lon"]), float(p["lat"]))) for p in puertos}
    lugar |= {f"B:{t}": acercar(p) for t, (p, *_) in BARCAZAS.items()}
    lugar["B:PMC"] = acercar(PUERTO_MONTT)

    km: dict[str, dict[str, int]] = {}
    usados: set[tuple[Punto, Punto]] = set()
    usa = lambda c: usados.update((min(a, b), max(a, b)) for a, b in pairwise(c))  # noqa: E731
    for c in centros:
        nodo, lejos = lugar[f"C:{c['id']}"]
        largos, caminos = nx.single_source_dijkstra(g, nodo, weight="km")
        fila = {}
        for x in [t["id"] for t in tiendas] + [f"P:{p['id']}" for p in puertos]:
            if x in BARCAZAS:
                pm, _ = lugar["B:PMC"]
                fila[x] = round(largos[pm] + lejos * 1.3 + BARCAZAS[x][1])
                usa(caminos[pm])
            else:
                destino, otro = lugar[x]
                fila[x] = round(max(10 if x[:2] == "P:" else 8, largos[destino] + (lejos + otro) * 1.3))
                usa(caminos[destino])
        km[c["id"]] = fila
    for t in BARCAZAS:
        usa(nx.dijkstra_path(g, lugar[f"B:{t}"][0], lugar[t][0], weight="km"))

    escribir_red(tiendas, centros, puertos, km)
    escribir_caminos(g, usados, lugar)


def escribir_red(tiendas, centros, puertos, km) -> None:
    productos = leer("productos.csv")
    familias = []
    for f in MEZCLA:
        suyos = [p for p in productos if p["familia"] == f]
        peso = sum(float(p["peso"]) for p in suyos)
        # unidades por MM$ de venta de la familia, por su volumen
        m3 = [float(p["peso"]) / peso / float(p["precio"]) * float(p["volumen_m3"]) * 1e6 for p in suyos]
        importado = sum(v for v, p in zip(m3, suyos, strict=True) if p["origen"] == "importado")
        familias.append(
            {
                "nombre": f,
                "m3": round(sum(m3), 5),
                "margen": round(sum(float(p["peso"]) / peso * float(p["margen_pct"]) for p in suyos) / 100, 5),
                "importado": round(importado / sum(m3), 5),
            }
        )
    al_azar = random.Random(7)
    filas = []
    for t in tiendas:
        m = [b * z * al_azar.uniform(0.94, 1.06) for b, z in zip(MEZCLA.values(), ZONAS[t["zona"]], strict=True)]
        fila = {
            "id": t["id"], "nombre": t["nombre"], "zona": t["zona"], "lat": float(t["lat"]), "lon": float(t["lon"]),
            "m2": int(t["m2"]), "apertura": t["apertura"],
            "demanda": [round(float(t["venta_mm"]) * x / sum(m), 2) for x in m],
        }  # fmt: skip
        extra = CHACAO if t["id"] == "WCA" else BARCAZAS[t["id"]][2:] if t["id"] in BARCAZAS else None
        if extra:
            fila["barcaza"], fila["barcaza_dias"] = extra
        filas.append(fila)
    red = {
        "familias": familias,
        "tiendas": filas,
        "centros": [
            {
                "id": c["id"], "nombre": c["nombre"], "lugar": c["lugar"],
                "lat": float(c["lat"]), "lon": float(c["lon"]),
                "arriendo_uf_m2": float(c["arriendo_uf_m2"]),
                "km": [km[c["id"]][t["id"]] for t in tiendas],
                "km_puerto": [km[c["id"]][f"P:{p['id']}"] for p in puertos],
                # dos de cada tres proveedores nacionales despachan desde Santiago; el resto, desde el Biobío
                "km_nacional": round(0.65 * km[c["id"]]["QUI"] + 0.35 * km[c["id"]]["CCP"]),
            }
            for c in centros
        ],
        "puertos": [
            {"id": p["id"], "nombre": p["nombre"], "lat": float(p["lat"]), "lon": float(p["lon"]),
             "recargo_usd": float(p["recargo_usd"])}
            for p in puertos
        ],
    }  # fmt: skip
    (CASO / "red.json").write_text(json.dumps(red, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def escribir_caminos(g: nx.Graph, usados: set[tuple[Punto, Punto]], lugar: dict[str, tuple[Punto, float]]) -> None:
    """Los caminos que usa alguna red, con los tramos sin cruces fundidos en uno."""
    h = nx.Graph()
    for a, b in usados:
        h.add_edge(a, b, km=g.edges[a, b]["km"])
    fijos = {p for p, _ in lugar.values()} | {n for n in h if h.degree(n) != 2}
    indice = {p: i for i, p in enumerate(sorted(fijos & set(h), key=lambda p: -p[1]))}
    tramos, vistos = [], set()
    for a in indice:
        for b in h[a]:
            if (a, b) in vistos:
                continue
            linea, total = [a, b], h.edges[a, b]["km"]
            while linea[-1] not in indice:
                sigue = next(x for x in h[linea[-1]] if x != linea[-2])
                total += h.edges[linea[-1], sigue]["km"]
                linea.append(sigue)
            vistos |= {(a, b), (linea[-1], linea[-2])}
            simple = list(LineString(linea).simplify(0.004).coords)
            tramos.append([indice[a], indice[linea[-1]], round(total, 1), codificar(simple)])
    mar = {t: codificar(ruta_mar(PUERTO_MONTT, p)) for t, (p, *_) in BARCAZAS.items()}
    datos = {
        "nodos": len(indice),
        "tramos": tramos,
        "lugares": {k: indice[p] for k, (p, _) in lugar.items() if p in indice},
        "mar": mar,
    }
    ruta = MAPA / "caminos.json"
    ruta.write_text(json.dumps(datos, separators=(",", ":")), encoding="utf-8")
    print(f"caminos.json: {len(indice)} nodos, {len(tramos)} tramos, {ruta.stat().st_size / 1e3:.0f} KB")


def codificar(linea: list[Punto]) -> list[int]:
    """Coordenadas en milésimas de grado: la primera completa y las demás como diferencia con la anterior."""
    q = [(round(x * 1000), round(y * 1000)) for x, y in linea]
    salida = [*q[0]]
    for a, b in pairwise(q):
        salida += [b[0] - a[0], b[1] - a[1]]
    return salida


if __name__ == "__main__":
    main()
