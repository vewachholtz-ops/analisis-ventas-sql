"""Corre las consultas de sql/caso/ sobre la base DEMO y guarda sus resultados en resultados/caso/, que es lo que
muestra la app. Uso: uv run python -m mostrador.diagnostico
"""

from __future__ import annotations

from pathlib import Path

import duckdb
import pyarrow as pa

from mostrador.base import leer

RAIZ = Path(__file__).resolve().parents[2]
CONSULTAS = RAIZ / "sql" / "caso"
RESULTADOS = RAIZ / "resultados" / "caso"


def conectar(tablas: dict[str, pa.Table] | None = None) -> duckdb.DuckDBPyConnection:
    """Una base en memoria con las seis tablas del caso."""
    con = duckdb.connect()
    for nombre, tabla in (tablas or leer()).items():
        con.register("_llega", tabla)
        con.execute(f"CREATE TABLE {nombre} AS SELECT * FROM _llega")
        con.unregister("_llega")
    return con


def consultas() -> list[Path]:
    return sorted(CONSULTAS.glob("*.sql"))


def main() -> None:
    con = conectar()
    RESULTADOS.mkdir(parents=True, exist_ok=True)
    for ruta in consultas():
        destino = RESULTADOS / f"{ruta.stem}.csv"
        con.sql(ruta.read_text(encoding="utf-8")).write_csv(str(destino))
        print(destino.relative_to(RAIZ))


if __name__ == "__main__":
    main()
