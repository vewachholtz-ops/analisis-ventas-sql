"""Hornea el Chile en 3D: color con sol y sombra, alturas, luces de noche y máscaras (interfaz/public/mapa/).

Se corre una sola vez; lo que produce ya está en el repo. Necesita estos archivos en una carpeta (dominio público):

- NASA Blue Marble, noviembre de 2004: world.200411.3x21600x21600.B2.jpg
- NASA Black Marble 2016: BlackMarble_2016_B2_gray.jpg
- NOAA ETOPO 2022 de 15 segundos: ETOPO_2022_v1_15s_{S15W075,S30W075,S45W075}_surface.tif
- NASA topografía de 1 minuto (alrededores): gebco_08_rev_elev_21600x10800.png
- Natural Earth 1:10m en GeoJSON: ne_10m_land, ne_10m_lakes, ne_10m_minor_islands, ne_10m_admin_0_countries y las
  profundidades ne_10m_bathymetry_*

Uso: uv run --group mapa python scripts/relieve.py CARPETA   (pide además gcc)
"""

from __future__ import annotations

import gzip
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as nd

Image.MAX_IMAGE_PIXELS = None
AQUI = Path(__file__).resolve().parent
DESTINO = AQUI.parent / "interfaz" / "public" / "mapa"
#: Oeste, este, norte, sur y píxeles por grado.
DETALLE = (-78.0, -64.5, -17.0, -56.5, 240)
ALREDEDOR = (-90.0, -30.0, 0.0, -72.0, 40)
FRANJAS = 4
#: Filas repetidas arriba y abajo de cada franja, para que no se note la unión.
BORDE = 16
#: Las capas de profundidad de Natural Earth: su letra y desde cuántos metros van.
PROFUNDIDADES = dict(zip("KJIHGFEDC", (200, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000), strict=True))
#: Color del mar según la profundidad en metros (RGB lineal).
MAR = np.array(
    [[0, 0.075, 0.270, 0.285], [120, 0.050, 0.205, 0.235], [900, 0.024, 0.122, 0.168], [2500, 0.0145, 0.082, 0.129],
     [4200, 0.0098, 0.059, 0.103], [5600, 0.0070, 0.044, 0.083], [7800, 0.0036, 0.025, 0.055]], np.float32,
)  # fmt: skip
SOL = np.array([1.0, 0.93, 0.80], np.float32) * 1.92
CIELO = np.array([0.62, 0.76, 1.0], np.float32) * 0.62


def tamano(region) -> tuple[int, int]:
    o, e, n, s, ppg = region
    return round((e - o) * ppg), round((n - s) * ppg)


def recorte(ruta: Path, region, lon0: float, lat0: float, ppg0: int, modo: str) -> np.ndarray:
    """El pedazo de una imagen equirrectangular que cubre la región, a la resolución de la región."""
    o, e, n, s, _ = region
    with Image.open(ruta) as im:
        caja = tuple(round(v) for v in ((o - lon0) * ppg0, (lat0 - n) * ppg0, (e - lon0) * ppg0, (lat0 - s) * ppg0))
        a = np.asarray(im.crop(caja).convert(modo))
    w, h = tamano(region)
    if a.shape[1] != w:
        a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if a.shape[1] > w else cv2.INTER_CUBIC)
    return a


def dibujar(geojson: Path, region, filtro=None) -> np.ndarray:
    """Los polígonos del archivo como máscara de 0 a 255 con bordes suaves."""
    o, _, n, _, ppg = region
    w, h = tamano(region)
    m = np.zeros((h, w), np.uint8)
    for f in json.loads(geojson.read_text(encoding="utf-8"))["features"]:
        if filtro and not filtro(f["properties"]):
            continue
        g = f["geometry"]
        if not g:
            continue
        for poligono in [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]:
            anillos = [(np.asarray(a)[:, :2] - (o, n)) * (ppg, -ppg) for a in poligono]
            x, y = anillos[0][:, 0], anillos[0][:, 1]
            if x.max() < 0 or y.max() < 0 or x.min() > w or y.min() > h:
                continue
            cv2.fillPoly(m, [np.round((a - 0.5) * 16).astype(np.int32) for a in anillos], 255, cv2.LINE_AA, 4)
    return m


def profundidad(carpeta: Path, region) -> np.ndarray:
    """La profundidad del mar en metros, suavizando los escalones de Natural Earth."""
    o, e, n, s, ppg = region
    chica = (o, e, n, s, ppg // 4 if ppg >= 160 else ppg)
    w, h = tamano(chica)
    p = np.zeros((h, w), np.float32)
    for letra, d in PROFUNDIDADES.items():
        p = np.where(dibujar(carpeta / f"ne_10m_bathymetry_{letra}_{d}.geojson", chica) > 127, d, p)
    a = chica[4] / 60
    p = nd.gaussian_filter(p, 5 * a) * 0.6 + nd.gaussian_filter(p, 14 * a) * 0.4
    return cv2.resize(p, tamano(region), interpolation=cv2.INTER_LINEAR)


def etopo(carpeta: Path, region) -> tuple[np.ndarray, np.ndarray]:
    """Alturas y profundidades de ETOPO, y cuánto fiarse de ellas: las hojas empiezan en 75° O."""
    import rasterio

    o, e, n, _, ppg = region
    w, h = tamano(region)
    m = np.zeros((h, w), np.float32)
    for ruta in sorted(carpeta.glob("ETOPO_2022_v1_15s_*_surface.tif")):
        with rasterio.open(ruta) as hoja:
            # las hojas tienen la misma resolución que el mapa: basta ponerlas en su lugar
            i, j = round((n - hoja.bounds.top) * ppg), round((hoja.bounds.left - o) * ppg)
            a = hoja.read(1)
            arriba, izquierda = max(0, -i), max(0, -j)
            trozo = a[arriba : arriba + h - max(0, i), izquierda : izquierda + w - max(0, j)]
            m[max(0, i) : max(0, i) + trozo.shape[0], max(0, j) : max(0, j) + trozo.shape[1]] = trozo
    # hacia el este se funde con el relieve de los alrededores, para que no se note el borde
    lon = np.linspace(o, e, w, dtype=np.float32)
    cree = np.clip(np.minimum((lon + 74.95) / 0.45, (e - lon) / 0.9), 0, 1)
    return m, (cree * cree * (3 - 2 * cree))[None, :]


def minuto(carpeta: Path, region) -> np.ndarray:
    a = recorte(carpeta / "gebco_08_rev_elev_21600x10800.png", region, -180, 90, 60, "L").astype(np.float32)
    return a * (6400 / 255)


def iluminar(alturas: np.ndarray, region, exagera: float) -> tuple[np.ndarray, np.ndarray]:
    """Sol del noroeste con sombra suave, y cuánto cielo ve cada punto (relieve_luz.c)."""
    _, _, n, s, ppg = region
    h, w = alturas.shape
    with tempfile.TemporaryDirectory() as t:
        d = Path(t)
        subprocess.run(
            ["gcc", "-O3", "-march=native", "-ffast-math", "-o", d / "luz", AQUI / "relieve_luz.c", "-lm", "-lpthread"],
            check=True,
        )
        (alturas - alturas.min()).astype(np.float32).tofile(d / "h")
        lat = np.linspace(n, s, h)
        (np.cos(np.radians(lat)) * 111320 / ppg).astype(np.float32).tofile(d / "mx")
        subprocess.run(
            [str(x) for x in (d / "luz", d / "h", w, h, d / "mx", 110574 / ppg, 312, 36, exagera, d / "o")], check=True
        )
        o = np.fromfile(d / "o", np.float32).reshape(h, w, 2)
    return o[..., 0].copy(), o[..., 1].copy()


def lineal(c: np.ndarray) -> np.ndarray:
    c = c / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0, 1)
    return (np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255 + 0.5).astype(np.uint8)


def pintar(foto: np.ndarray, sol: np.ndarray, cielo: np.ndarray, prof: np.ndarray, agua: np.ndarray) -> np.ndarray:
    """La foto con su relieve iluminado; el agua, según su profundidad. Va por franjas para no llenar la memoria."""
    salida = np.empty_like(foto)
    for a in range(0, len(foto), 600):
        z = slice(a, a + 600)
        base = lineal(foto[z].astype(np.float32)) * 3.0
        gris = base.mean(axis=2, keepdims=True)
        base = gris + (base - gris) * 1.08
        base = base / (1 + base * 0.42)  # hombro suave para la nieve y los salares
        tierra = base * (sol[z][..., None] * SOL + cielo[z][..., None] ** 1.6 * CIELO)
        mar = np.stack([np.interp(prof[z], MAR[:, 0], MAR[:, k]) for k in (1, 2, 3)], -1).astype(np.float32)
        mar *= 0.55 + 0.5 * sol[z][..., None] / math.sin(math.radians(36)) + 0.12 * cielo[z][..., None]
        w = agua[z][..., None].astype(np.float32) / 255
        salida[z] = srgb(tierra * (1 - w) + mar * w)
    return salida


def region_completa(carpeta: Path, region, exagera: float, detalle: bool):
    """Color, alturas (m, el agua en 0) y máscara de agua de una región. Con `detalle`, el relieve es el de ETOPO."""
    foto = recorte(carpeta / "world.200411.3x21600x21600.B2.jpg", region, -90, 0, 240, "RGB")
    r, g, b = (foto[..., i].astype(np.int16) for i in range(3))
    oscuro = ((b > r + 2) & (b * 100 > g * 85) & (r < 34)).astype(np.uint8) * 255
    if region[4] >= 160:
        oscuro = cv2.morphologyEx(oscuro, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
        oscuro = cv2.dilate(oscuro, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    tierra = np.maximum(
        dibujar(carpeta / "ne_10m_land.geojson", region), dibujar(carpeta / "ne_10m_minor_islands.geojson", region)
    )
    agua = np.maximum(255 - tierra, dibujar(carpeta / "ne_10m_lakes.geojson", region))
    agua = cv2.GaussianBlur(np.maximum(agua, oscuro), (0, 0), 0.6)
    del r, g, b, oscuro, tierra
    prof = profundidad(carpeta, region)
    alturas = minuto(carpeta, region)
    if detalle:
        fino, w = etopo(carpeta, region)
        fondo = cv2.GaussianBlur(np.maximum(-fino, 0), (0, 0), 2.5)
        prof = prof * (1 - w) + fondo * w
        alturas = alturas * (1 - w) + np.maximum(fino, 0) * w
        del fino, fondo
    es_agua = agua > 127
    relieve = np.where(es_agua, -prof * 0.55, np.clip(alturas, 2, 6900)).astype(np.float32)
    relieve = cv2.GaussianBlur(relieve, (0, 0), 0.6)
    sol, cielo = iluminar(relieve, region, exagera)
    color = pintar(foto, sol, cielo, prof, agua)
    suelo = np.where(es_agua, 0, np.maximum(relieve, 0)).astype(np.float32)
    return color, suelo, agua


def reducir(a: np.ndarray, ancho: int, alto: int) -> np.ndarray:
    return cv2.resize(a, (ancho, alto), interpolation=cv2.INTER_AREA)


def guardar(a: np.ndarray, nombre: str, calidad: int | None = 78) -> None:
    ruta = DESTINO / nombre
    im = Image.fromarray(a)
    im.save(ruta, quality=calidad, method=6) if calidad else im.save(ruta, lossless=True, method=6)
    print(f"{nombre:18s} {im.width} x {im.height}  {ruta.stat().st_size / 1e3:8.0f} KB")


def franjas(a: np.ndarray, nombre: str, calidad: int, borde: int) -> None:
    alto = len(a) // FRANJAS
    con = cv2.copyMakeBorder(a, borde, borde, 0, 0, cv2.BORDER_REPLICATE)
    for i in range(FRANJAS):
        guardar(con[i * alto : (i + 1) * alto + 2 * borde], nombre.format(i), calidad)


def main() -> None:
    carpeta = Path(sys.argv[1])
    DESTINO.mkdir(parents=True, exist_ok=True)
    w, h = tamano(DETALLE)
    color, suelo, agua = region_completa(carpeta, DETALLE, 4.6, True)
    franjas(color, "dia-{}.webp", 78, BORDE)
    franjas(reducir(color, w // 2, h // 2), "dia-{}-m.webp", 78, BORDE // 2)
    guardar(reducir(color, w // 6, h // 6), "dia-s.webp", 70)
    del color
    luces = recorte(carpeta / "BlackMarble_2016_B2_gray.jpg", DETALLE, -90, 0, 240, "L")
    guardar(reducir(luces, w // 2, h // 2), "luces.webp", 80)
    chile = dibujar(carpeta / "ne_10m_admin_0_countries.geojson", DETALLE, lambda p: p.get("ADM0_A3") == "CHL")
    m = np.zeros((h // 2, w // 2, 3), np.uint8)
    m[..., 0], m[..., 1] = reducir(agua, w // 2, h // 2), reducir(chile, w // 2, h // 2)
    guardar(m, "mascara.webp", None)

    # alturas cada 0,02° (Chile) y cada 0,2° (alrededores), como diferencias entre vecinos para que se compriman
    fino = reducir(suelo, 675, 1975)
    color, lejos, _ = region_completa(carpeta, ALREDEDOR, 7.0, False)
    guardar(color, "fondo.webp", 76)
    grueso = reducir(lejos, 300, 360)
    partes = []
    for a in (fino, grueso):
        q = np.round(a / 2).astype(np.int16)
        partes.append(np.diff(q, axis=1, prepend=np.int16(0)).astype("<i2").tobytes())
    (DESTINO / "alturas.bin.gz").write_bytes(gzip.compress(b"".join(partes), 9, mtime=0))
    print("alturas.bin.gz", (DESTINO / "alturas.bin.gz").stat().st_size // 1000, "KB")
    print("total", sum(p.stat().st_size for p in DESTINO.iterdir()) // 1000, "KB")


if __name__ == "__main__":
    main()
