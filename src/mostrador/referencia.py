"""Guarda resultados del modelo y de la simulación para que las pruebas de la app exijan los mismos números.

Uso: uv run python -m mostrador.referencia
"""

from __future__ import annotations

import json
from dataclasses import asdict
from datetime import date
from pathlib import Path

from mostrador.modelo import Caso, cargar_caso, cargar_supuestos, comparar_redes, evaluar, valorizar
from mostrador.simulacion import Cierre, simular

DESTINO = Path(__file__).resolve().parents[2] / "resultados" / "caso" / "referencia.json"
#: Supuestos distintos de los de partida, para que la igualdad no sea casualidad.
OTROS = {"diesel": 1450, "tasa": 0.12, "seguridad_dias": 4, "recuperable": 0.5, "online": 0.28, "z_cd": 2.1}
#: La simulación que corre la prueba de la app: el puerto de San Antonio detenido nueve días.
INICIO, DIAS, PREVIOS, CIERRE = date(2026, 10, 1), 56, 60, (28, 37)


def _redondo(x):
    if isinstance(x, float):
        return float(f"{x:.12g}")
    if isinstance(x, dict):
        return {k: _redondo(v) for k, v in x.items()}
    if isinstance(x, list | tuple):
        return [_redondo(v) for v in x]
    return x


def redes_de_prueba(caso: Caso) -> list[dict]:
    casos = []
    for cambios in ({}, OTROS):
        s = {**cargar_supuestos(), **cambios}
        for por_distancia in (False, True):
            hoy = evaluar(caso, s, [caso.base], seguridad_por_distancia=por_distancia)
            for red in (["SCL"], ["SCL", "CCP"], ["SCL", "ANF", "CCP", "PMC"], list(caso.centros)):
                r = evaluar(caso, s, red, seguridad_por_distancia=por_distancia, m2_hoy=hoy.m2[caso.base])
                fila = asdict(r)
                fila["tiendas"] = [
                    [t.centro, t.dias_entrega, t.dias_seguridad, t.disponibilidad, t.venta, t.transporte, t.inventario]
                    for t in r.tiendas
                ]
                casos.append(
                    {
                        "supuestos": cambios,
                        "por_distancia": por_distancia,
                        "red": red,
                        "resultado": {**fila, "logistica": r.logistica, "resultado": r.resultado},
                        "evaluacion": asdict(valorizar(caso, s, hoy, r)),
                    }
                )
    return casos


def simulacion_de_prueba(caso: Caso) -> dict:
    s = cargar_supuestos()
    red = evaluar(caso, s, ["SCL", "CCP"], seguridad_por_distancia=True)
    sim = simular(caso, s, red, inicio=INICIO, dias=DIAS, previos=PREVIOS, cierres=(Cierre("SAI", *CIERRE),))
    return {
        "inicio": INICIO.isoformat(),
        "dias": DIAS,
        "previos": PREVIOS,
        "cierre": ["SAI", *CIERRE],
        "red": ["SCL", "CCP"],
        "venta": sim.venta.sum(axis=1).tolist(),
        "perdida": sim.perdida.sum(axis=1).tolist(),
        "disponible": sim.disponible.mean(axis=1).tolist(),
        "camiones": sim.camiones.sum(axis=0).tolist(),
        "llegan": sim.llegan.sum(axis=0).tolist(),
        "salen": sim.salen.sum(axis=0).tolist(),
        "stock_cd": sim.stock_cd[-1].tolist(),
    }


def main() -> None:
    caso = cargar_caso()
    opciones = comparar_redes(caso, cargar_supuestos())
    datos = {
        "nota": "Lo escribe src/mostrador/referencia.py; lo leen las pruebas de la app.",
        "redes": redes_de_prueba(caso),
        "mejores": [{"red": list(o.red), "van": o.evaluacion.van} for o in opciones[:20]],
        "suma_van": sum(o.evaluacion.van for o in opciones),
        "simulacion": simulacion_de_prueba(caso),
    }
    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_text(json.dumps(_redondo(datos), ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(DESTINO, DESTINO.stat().st_size // 1000, "KB")
    for o in opciones[:8]:
        e = o.evaluacion
        print(" ".join(o.red), round(e.van), e.tir and round(e.tir, 3), e.recuperacion and round(e.recuperacion, 1))


if __name__ == "__main__":
    main()
