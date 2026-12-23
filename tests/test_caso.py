"""El caso de Casa Coigüe: los datos, el modelo de la red, la simulación que lo comprueba, la base DEMO y las ocho
consultas del diagnóstico."""

import json
import math
from datetime import date
from itertools import pairwise
from pathlib import Path

import numpy as np
import pytest

from mostrador import base, diagnostico, referencia
from mostrador.modelo import (
    cargar_caso,
    cargar_supuestos,
    comparar_redes,
    evaluar,
    perdida_normal,
    tir,
    van,
    z_para,
)
from mostrador.simulacion import Cierre, simular

RAIZ = Path(__file__).resolve().parents[1]
CASO = cargar_caso()
SUPUESTOS = cargar_supuestos()


# ---------------------------------------------------------------- los datos


def test_los_supuestos_estan_dentro_de_su_rango_y_no_se_repiten():
    datos = json.loads((RAIZ / "caso" / "supuestos.json").read_text(encoding="utf-8"))
    todos = [s for g in datos["grupos"] for s in g["supuestos"]]
    assert len({s["id"] for s in todos}) == len(todos)
    for s in todos:
        assert s["min"] <= s["valor"] <= s["max"], s["id"]
        assert ("url" in s) <= ("fuente" in s), f"{s['id']}: un enlace sin decir qué es"


def test_las_distancias_se_parecen_a_las_de_verdad():
    # km desde Santiago por la ruta más corta, según Vialidad; el centro está en Quilicura, al norte de la ciudad
    reales = {"ARI": 2062, "ANF": 1361, "CPO": 804, "LSC": 471, "TAL": 257, "CCP": 515, "ZCO": 677, "PMC": 1032}
    for tienda, km in reales.items():
        assert CASO.km["SCL"][tienda] == pytest.approx(km, rel=0.06), tienda


def test_el_camino_nunca_es_mas_corto_que_la_linea_recta():
    red = json.loads((RAIZ / "caso" / "red.json").read_text(encoding="utf-8"))
    for c in red["centros"]:
        for t, km in zip(red["tiendas"], c["km"], strict=True):
            if t.get("barcaza_dias", 0) > 1:
                continue  # el tramo en barcaza no cuenta como kilómetros de camión
            a, b = math.radians(c["lat"]), math.radians(t["lat"])
            dx = math.radians(c["lon"] - t["lon"])
            recta = 6371 * math.acos(min(1, math.sin(a) * math.sin(b) + math.cos(a) * math.cos(b) * math.cos(dx)))
            assert km >= recta * 0.98 - 1, (c["id"], t["id"])


# ---------------------------------------------------------------- el modelo


def test_la_funcion_de_perdida_y_su_inversa():
    assert perdida_normal(0) == pytest.approx(1 / math.sqrt(2 * math.pi))
    for z in (-1.0, 0.0, 0.7, 2.0, 3.2):
        assert z_para(perdida_normal(z)) == pytest.approx(z, abs=1e-8)


def test_el_van_en_la_tir_es_cero():
    flujo = [-1000.0, 250, 300, 350, 400]
    tasa = tir(flujo)
    assert tasa is not None
    assert van(flujo, tasa) == pytest.approx(0, abs=1e-6)
    assert tir([-1000.0, 100, 100]) is None


def test_abrir_un_centro_mueve_cada_cosa_en_su_direccion():
    hoy = evaluar(CASO, SUPUESTOS, ["SCL"], seguridad_por_distancia=True)
    nueva = evaluar(CASO, SUPUESTOS, ["SCL", "CCP"], seguridad_por_distancia=True, m2_hoy=hoy.m2["SCL"])
    assert nueva.transporte < hoy.transporte
    assert nueva.arriendo > hoy.arriendo
    assert nueva.inventario > hoy.inventario
    # la mercadería es la misma: solo cambia por dónde pasa
    assert sum(nueva.volumen.values()) == pytest.approx(sum(hoy.volumen.values()))
    assert {t.centro for t in nueva.tiendas} == {"SCL", "CCP"}
    # cada tienda queda con el centro que la abastece más barato, no siempre el más cercano
    assert all(t.centro == "SCL" for t in nueva.tiendas if CASO.km["SCL"][t.id] < 100)


def test_repartir_el_stock_por_distancia_vende_mas():
    parejo = evaluar(CASO, SUPUESTOS, ["SCL"])
    repartido = evaluar(CASO, SUPUESTOS, ["SCL"], seguridad_por_distancia=True)
    assert repartido.venta_perdida < 0.8 * parejo.venta_perdida
    # todas quedan igual de abastecidas: antes, la más lejana era la peor
    disponible = [t.disponibilidad for t in repartido.tiendas]
    assert max(disponible) - min(disponible) < 1e-9
    assert min(parejo.tiendas, key=lambda t: t.disponibilidad).id == "PUQ"


def test_de_las_512_redes_gana_concepcion():
    opciones = comparar_redes(CASO, SUPUESTOS)
    assert len(opciones) == 512
    assert opciones[0].red == ("SCL", "CCP")
    assert all(a.evaluacion.van >= b.evaluacion.van for a, b in pairwise(opciones))
    e = opciones[0].evaluacion
    assert e.van == pytest.approx(van(e.flujo, SUPUESTOS["tasa"]))
    assert e.recuperacion is not None and 4 < e.recuperacion < 6


def test_la_referencia_que_usa_la_app_esta_al_dia():
    """interfaz/src/caso/modelo.test.ts compara la app con este archivo: tiene que ser lo que hoy da Python."""
    guardada = json.loads(referencia.DESTINO.read_text(encoding="utf-8"))
    hoy = json.loads(json.dumps(referencia._redondo(referencia.redes_de_prueba(CASO))))

    def iguales(a, b, donde):
        if isinstance(a, dict):
            assert a.keys() == b.keys(), donde
            for k in a:
                iguales(a[k], b[k], f"{donde}.{k}")
        elif isinstance(a, list):
            assert len(a) == len(b), donde
            for i, (x, y) in enumerate(zip(a, b, strict=True)):
                iguales(x, y, f"{donde}[{i}]")
        elif isinstance(a, float):
            assert a == pytest.approx(b, rel=1e-9, abs=1e-9), donde
        else:
            assert a == b, donde

    iguales(guardada["redes"], hoy, "redes")


# ---------------------------------------------------------------- la simulación


@pytest.mark.parametrize(
    ("red", "por_distancia"), [(["SCL"], False), (["SCL"], True), (["SCL", "CCP"], True)]
)  # fmt: skip
def test_un_anio_simulado_dia_por_dia_confirma_las_formulas(red, por_distancia):
    r = evaluar(CASO, SUPUESTOS, red, seguridad_por_distancia=por_distancia)
    sim = simular(CASO, SUPUESTOS, r, inicio=date(2025, 1, 1), dias=364)
    assert sim.venta.sum() == pytest.approx(r.ventas, rel=0.01)
    assert sim.camiones.sum() / 52 == pytest.approx(sum(t.viajes_semana for t in r.tiendas), rel=0.05)
    peso = np.array([t.venta for t in r.tiendas])
    simulada = (sim.disponible.mean(axis=0) * peso).sum() / peso.sum()
    # las fórmulas son algo pesimistas: dan entre 1 y 3 puntos menos de productos disponibles
    assert 0 < simulada - r.promedio("disponibilidad") < 0.03


def test_detener_san_antonio_hace_perder_ventas_y_menos_si_hay_otro_puerto():
    def perdida(red, por_distancia):
        r = evaluar(CASO, SUPUESTOS, red, seguridad_por_distancia=por_distancia)
        con, sin = (
            simular(CASO, SUPUESTOS, r, inicio=date(2026, 10, 5), dias=100, cierres=c)
            for c in ((Cierre("SAI", 23, 37),), ())
        )
        san_antonio = list(CASO.puertos).index("SAI")
        assert con.salen[23:37, san_antonio].sum() == 0 < sin.salen[23:37, san_antonio].sum()
        return con.perdida.sum() - sin.perdida.sum()

    hoy, nueva = perdida(["SCL"], False), perdida(["SCL", "CCP"], True)
    assert hoy > 100
    assert nueva < 0.75 * hoy


# ---------------------------------------------------------------- la base DEMO y su diagnóstico


@pytest.fixture(scope="module")
def publicada():
    return base.leer()


def test_la_base_se_vuelve_a_inventar_igual(publicada):
    nuevas = base.tablas()
    assert nuevas.keys() == publicada.keys()
    for nombre, t in nuevas.items():
        p = publicada[nombre]
        assert t.schema.equals(p.schema), nombre
        assert t.num_rows == p.num_rows, nombre
        for c in t.column_names:
            a, b = t[c].to_numpy(zero_copy_only=False), p[c].to_numpy(zero_copy_only=False)
            if np.issubdtype(a.dtype, np.number):
                # otro procesador puede redondear distinto una unidad de vez en cuando
                assert np.mean(~np.isclose(a.astype(float), b.astype(float), rtol=1e-6)) < 1e-3, f"{nombre}.{c}"
            else:
                assert np.array_equal(a, b), f"{nombre}.{c}"


def test_la_base_cuadra_con_su_estado_de_resultados(publicada):
    con = diagnostico.conectar(publicada)
    ventas, transporte = con.execute(
        "SELECT (SELECT sum(unidades::BIGINT * precio) / 1e6 FROM ventas), (SELECT -sum(costo) / 1e6 FROM despachos)"
    ).fetchone()
    libro = dict(con.execute("SELECT cuenta, sum(monto) FROM resultados GROUP BY 1").fetchall())
    assert ventas == pytest.approx(libro["Ventas"], rel=1e-5)
    assert transporte == pytest.approx(libro["Transporte a tiendas"], rel=1e-5)


def test_las_ocho_consultas_dan_lo_publicado(publicada, tmp_path):
    con = diagnostico.conectar(publicada)
    consultas = diagnostico.consultas()
    assert len(consultas) == 8
    for ruta in consultas:
        salida = tmp_path / f"{ruta.stem}.csv"
        con.sql(ruta.read_text(encoding="utf-8")).write_csv(str(salida))
        publicado = diagnostico.RESULTADOS / salida.name
        assert salida.read_text(encoding="utf-8") == publicado.read_text(encoding="utf-8"), ruta.name
