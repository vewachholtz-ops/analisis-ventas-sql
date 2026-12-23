"""Inventa dos años de la empresa (DEMO) y los deja como tablas, para hacerles preguntas con SQL.

La historia sale de simular la red de hoy, con todo abastecido desde Santiago, entre el 23 de diciembre de 2024 y el 20
de diciembre de 2026: dos años de 52 semanas. En ese tiempo pasan las cosas que el diagnóstico tiene que encontrar: seis
tiendas nuevas lejos de Santiago, el diésel que sube en 2026 y nueve días de bloqueo en San Antonio.

Uso: uv run python -m mostrador.base
"""

from __future__ import annotations

import gzip
import io
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.ipc as ipc

from mostrador.modelo import Caso, cargar_caso, cargar_supuestos, evaluar, leer_csv, tarifa_km
from mostrador.simulacion import Cierre, cargar_productos, simular

DESTINO = Path(__file__).resolve().parents[2] / "interfaz" / "public" / "datos" / "caso.arrow.gz"
INICIO = date(2024, 12, 23)
SEMANAS = 104
#: Precio del litro de diésel sin IVA, por mes. Sigue a grandes rasgos lo que pasó: estable en 2025 y un salto en 2026.
DIESEL = {
    2024: [780] * 12,
    2025: [785, 790, 795, 790, 780, 775, 780, 785, 785, 780, 780, 785],
    2026: [785, 785, 870, 1230, 1190, 1150, 1120, 1110, 1130, 1270, 1270, 1200],
}
#: El bloqueo de los depósitos de contenedores de San Antonio: del 28 de octubre al 6 de noviembre de 2026.
BLOQUEO = (date(2026, 10, 28), date(2026, 11, 7))
#: Los precios de 2025 son los de hoy sin el alza de un año.
ALZA_PRECIOS = 0.035
CRECIMIENTO = -0.015

CUENTAS = (
    "Ventas", "Costo de ventas", "Transporte a tiendas", "Importación y puerto", "Centro de distribución", "Tiendas",
    "Marketing y administración",
)  # fmt: skip


def apertura(texto: str) -> date:
    """«2025-03» → 1 de marzo de 2025; las que solo tienen el año ya estaban abiertas."""
    return date(int(texto[:4]), int(texto[5:7]), 1) if "-" in texto else date(int(texto), 1, 1)


def supuestos_del_dia(s: dict[str, float], d: date) -> dict[str, float]:
    """Los costos de ese momento: el diésel del mes y, en 2025, el resto un poco más barato."""
    antes = 1 + (ALZA_PRECIOS if d < INICIO + timedelta(weeks=52) else 0.0)
    return {
        **s,
        "diesel": DIESEL[d.year][d.month - 1],
        "camion_km": s["camion_km"] / antes,
        "carga": s["carga"] / antes,
    }


def tablas(caso: Caso | None = None, s: dict[str, float] | None = None) -> dict[str, pa.Table]:
    """Todas las tablas de la base."""
    caso = caso or cargar_caso()
    s = s or cargar_supuestos()
    productos = cargar_productos(caso)
    fichas = leer_csv("tiendas.csv")
    abre = [apertura(f["apertura"]) for f in fichas]
    red = evaluar(caso, s, [caso.base])
    dias = SEMANAS * 7
    sim = simular(
        caso, s, red, inicio=INICIO, dias=dias, detalle=True, productos=productos, abre=abre, crecimiento=CRECIMIENTO,
        cierres=(Cierre("SAI", (BLOQUEO[0] - INICIO).days, (BLOQUEO[1] - INICIO).days),),
    )  # fmt: skip
    assert sim.unidades is not None and sim.sin_stock is not None and sim.stock is not None
    lunes = [INICIO + timedelta(weeks=w) for w in range(SEMANAS)]
    anio = [2025 if w < 52 else 2026 for w in range(SEMANAS)]
    nt, np_ = len(caso.tiendas), len(productos)
    precios = np.array(
        [[round(p.precio / (1 + ALZA_PRECIOS) / 10) * 10 for p in productos], [p.precio for p in productos]]
    )  # fmt: skip

    # ---- ventas: una fila por semana, tienda y producto
    sku, tienda, semana = np.meshgrid(np.arange(np_), np.arange(nt), np.arange(SEMANAS), indexing="ij")
    abierta = np.array([[lunes[w] + timedelta(days=6) >= abre[t] for w in range(SEMANAS)] for t in range(nt)])
    ok = abierta[tienda, semana].ravel()
    k, t, w = sku.ravel()[ok], tienda.ravel()[ok], semana.ravel()[ok]
    unidades = sim.unidades[w, t, k]
    precio = precios[(w >= 52).astype(int), k].astype(np.int32)
    ids = pa.array([x.id for x in caso.tiendas])
    claves = pa.array([p.sku for p in productos])
    ventas = pa.table(
        {
            "semana": pa.array([lunes[x] for x in range(SEMANAS)]).take(pa.array(w)),
            "tienda_id": pa.DictionaryArray.from_arrays(pa.array(t.astype(np.int8)), ids),
            "sku": pa.DictionaryArray.from_arrays(pa.array(k.astype(np.int16)), claves),
            "unidades": pa.array(unidades.astype(np.int32)),
            "precio": pa.array(precio),
            "dias_sin_stock": pa.array(sim.sin_stock[w, t, k].astype(np.int8)),
            "stock": pa.array(sim.stock[w, t, k].astype(np.int32)),
        }
    )

    # ---- despachos: los camiones que salieron cada día a cada tienda
    d, i = np.nonzero(sim.camiones)
    fecha = [INICIO + timedelta(days=int(x)) for x in d]
    km = np.array([f.km for f in red.tiendas])
    del_dia = {f: supuestos_del_dia(s, f) for f in set(fecha)}
    costo = [
        round(
            sim.camiones[x, y]
            * (
                del_dia[f]["carga"]
                + tarifa_km(del_dia[f]) * (1 + s["retorno"]) * km[y]
                + caso.tiendas[y].barcaza / (1 if f.year == 2026 else 1 + ALZA_PRECIOS)
            )
        )
        for x, y, f in zip(d, i, fecha, strict=True)
    ]
    despachos = pa.table(
        {
            "fecha": pa.array(fecha),
            "tienda_id": pa.DictionaryArray.from_arrays(pa.array(i.astype(np.int8)), ids),
            "camiones": pa.array(sim.camiones[d, i].astype(np.int8)),
            "m3": pa.array(np.round(sim.m3[d, i], 1).astype(np.float32)),
            "km": pa.array(km[i].astype(np.int32)),
            "costo": pa.array(np.array(costo, dtype=np.int64)),
        }
    )

    # ---- contenedores: lo que salió del puerto cada día, por familia
    filas = sorted(sim.contenedores)
    km_puerto = caso.km_puerto[caso.base]
    costo_cont = []
    for x, _, puerto, n, _ in filas:
        sd = supuestos_del_dia(s, INICIO + timedelta(days=x))
        costo_cont.append(round(n * (s["contenedor_fijo"] + tarifa_km(sd) * 2 * km_puerto[puerto])))
    contenedores = pa.table(
        {
            "fecha": pa.array([INICIO + timedelta(days=x) for x, *_ in filas]),
            "puerto": pa.array([p for _, _, p, _, _ in filas]).dictionary_encode(),
            "familia": pa.array([caso.familias[f] for _, f, *_ in filas]).dictionary_encode(),
            "contenedores": pa.array(np.round([n for *_, n, _ in filas], 1).astype(np.float32)),
            "dias_en_puerto": pa.array([e for *_, e in filas], type=pa.int16()),
            "costo": pa.array(costo_cont, type=pa.int64()),
        }
    )

    # ---- resultados: el estado de resultados por semana, en MM$
    margen = np.array([p.margen for p in productos])
    monto = np.array([(sim.unidades[x] * precios[int(x >= 52)][None, :]).sum() for x in range(SEMANAS)]) / 1e6
    directo = np.array(
        [(sim.unidades[x] * precios[int(x >= 52)][None, :] * (1 - margen)[None, :]).sum() for x in range(SEMANAS)]
    ) / 1e6  # fmt: skip
    sem_despacho = np.array([(f - INICIO).days // 7 for f in fecha])
    sem_cont = np.array([x // 7 for x, *_ in filas])
    m3_sem = np.array([sim.m3[7 * x : 7 * x + 7].sum() for x in range(SEMANAS)])
    transporte = np.bincount(sem_despacho, weights=costo, minlength=SEMANAS) / 1e6
    importacion = np.bincount(sem_cont, weights=costo_cont, minlength=SEMANAS) / 1e6
    # los nacionales también llegan en camión al centro
    nac = np.array([_entrada_nacional(caso, supuestos_del_dia(s, x)) for x in lunes]) * m3_sem * 0.47 / 1e6
    m2 = np.array([float(f["m2"]) for f in fichas])
    filas_r = []
    for x in range(SEMANAS):
        sube = 1.0 if anio[x] == 2026 else 1 / (1 + ALZA_PRECIOS)
        activos = sum(m2[y] for y in range(nt) if abre[y] <= lunes[x] + timedelta(days=6))
        centro = (red.arriendo + red.fijo) / 52 * sube + m3_sem[x] * s["manejo_m3"] * sube / 1e6
        tiendas = activos * 0.186 / 52 * sube + monto[x] * s["tienda_variable"]
        central = 12_900 / 52 * sube
        valores = (monto[x], -directo[x], -transporte[x], -importacion[x] - nac[x], -centro, -tiendas, -central)
        filas_r += [(lunes[x], c, round(v, 3)) for c, v in zip(CUENTAS, valores, strict=True)]
    resultados = pa.table(
        {
            "semana": pa.array([f[0] for f in filas_r]),
            "cuenta": pa.array([f[1] for f in filas_r]).dictionary_encode(),
            "monto": pa.array([f[2] for f in filas_r], type=pa.float64()),
        }
    )

    return {
        "tiendas": pa.table(
            {
                "tienda_id": ids,
                "tienda": pa.array([x.nombre for x in caso.tiendas]),
                "zona": pa.array([x.zona for x in caso.tiendas]),
                "m2": pa.array(m2.astype(np.int32)),
                "apertura": pa.array(abre),
                "km": pa.array(km.astype(np.int32)),
                "dias_entrega": pa.array(np.round([f.dias_entrega for f in red.tiendas], 1)),
            }
        ),
        "productos": pa.table(
            {
                "sku": claves,
                "producto": pa.array([p.nombre for p in productos]),
                "familia": pa.array([caso.familias[p.familia] for p in productos]),
                "origen": pa.array(["importado" if p.importado else "nacional" for p in productos]),
                "costo": pa.array([round(p.precio * (1 - p.margen)) for p in productos], type=pa.int32()),
                "m3": pa.array([p.volumen for p in productos]),
            }
        ),
        "ventas": ventas,
        "despachos": despachos,
        "contenedores": contenedores,
        "resultados": resultados,
    }


def _entrada_nacional(caso: Caso, s: dict[str, float]) -> float:
    from mostrador.modelo import entrada_m3

    return entrada_m3(caso, caso.base, s)[1]


# ---------------------------------------------------------------- el archivo que baja la app


def empaquetar(t: dict[str, pa.Table]) -> bytes:
    """Todas las tablas en un solo archivo: por cada una, su nombre y su largo, y después la tabla en formato Arrow."""
    salida = io.BytesIO()
    for nombre, tabla in t.items():
        buffer = io.BytesIO()
        with ipc.new_stream(buffer, tabla.schema) as escritor:
            escritor.write_table(tabla.combine_chunks(), max_chunksize=1 << 20)
        datos = buffer.getvalue()
        salida.write(len(nombre).to_bytes(4, "little") + nombre.encode() + len(datos).to_bytes(4, "little") + datos)
    return gzip.compress(salida.getvalue(), compresslevel=9, mtime=0)


def desempaquetar(datos: bytes) -> dict[str, pa.Table]:
    crudo = gzip.decompress(datos)
    t: dict[str, pa.Table] = {}
    i = 0
    while i < len(crudo):
        n = int.from_bytes(crudo[i : i + 4], "little")
        nombre = crudo[i + 4 : i + 4 + n].decode()
        i += 4 + n
        largo = int.from_bytes(crudo[i : i + 4], "little")
        t[nombre] = ipc.open_stream(crudo[i + 4 : i + 4 + largo]).read_all()
        i += 4 + largo
    return t


def leer(ruta: Path = DESTINO) -> dict[str, pa.Table]:
    return desempaquetar(ruta.read_bytes())


def main() -> None:
    t = tablas()
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_bytes(empaquetar(t))
    for nombre, tabla in t.items():
        print(f"{nombre:14s} {tabla.num_rows:>8,} filas".replace(",", "."))
    print(f"{DESTINO.name}: {DESTINO.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
