"""El Excel que baja la app tiene las fórmulas del modelo: LibreOffice lo recalcula desde cero y tiene que dar los
mismos números que la app. Se salta si no están Node o LibreOffice."""

import os
import re
import shutil
import subprocess
import zipfile
from pathlib import Path

import pytest

INTERFAZ = Path(__file__).resolve().parent.parent / "interfaz"
CELDA = re.compile(r'<c r="([A-Z]+\d+)"[^>]*?(?:/>|>(.*?)</c>)', re.S)

pytestmark = pytest.mark.skipif(
    not (shutil.which("npx") and shutil.which("soffice") and (INTERFAZ / "node_modules").exists()),
    reason="necesita Node, las dependencias de la interfaz y LibreOffice",
)


def hojas(ruta: Path) -> dict[str, dict[str, tuple[str | None, str | None]]]:
    """Por hoja y celda: la fórmula y el valor."""
    with zipfile.ZipFile(ruta) as z:
        nombres = re.findall(r'<sheet name="([^"]+)"', z.read("xl/workbook.xml").decode())
        textos = []
        if "xl/sharedStrings.xml" in z.namelist():
            crudo = z.read("xl/sharedStrings.xml").decode()
            textos = [
                "".join(re.findall(r"<t[^>]*>([^<]*)</t>", si)) for si in re.findall(r"<si>(.*?)</si>", crudo, re.S)
            ]
        salida = {}
        for i, nombre in enumerate(nombres, 1):
            celdas = {}
            for m in CELDA.finditer(z.read(f"xl/worksheets/sheet{i}.xml").decode()):
                cuerpo = m[2] or ""
                f = re.search(r"<f[^>]*>(.*?)</f>", cuerpo, re.S)
                v = re.search(r"<v>([^<]*)</v>", cuerpo)
                valor = v[1] if v else None
                if valor is not None and 't="s"' in m[0][: m[0].index(">")]:
                    valor = textos[int(valor)]
                celdas[m[1]] = (f[1] if f else None, valor)
            salida[nombre] = celdas
        return salida


def sin_valores(origen: Path, destino: Path) -> int:
    """Copia el libro borrando los valores guardados, para que LibreOffice no tenga de dónde copiar."""
    borrados = 0
    with zipfile.ZipFile(origen) as a, zipfile.ZipFile(destino, "w", zipfile.ZIP_DEFLATED) as b:
        for n in a.namelist():
            datos = a.read(n)
            if "worksheets" in n:
                texto, k = re.subn(r"</f><v>[^<]*</v>", "</f>", datos.decode())
                borrados += k
                datos = texto.encode()
            b.writestr(n, datos)
    return borrados


@pytest.fixture(scope="module")
def libros(tmp_path_factory) -> Path:
    carpeta = tmp_path_factory.mktemp("libros")
    subprocess.run(
        ["npx", "vitest", "run", "src/caso/excel.test.ts"],
        cwd=INTERFAZ, env={**os.environ, "MOSTRADOR_XLSX": str(carpeta)}, check=True, capture_output=True,
    )  # fmt: skip
    return carpeta


@pytest.mark.parametrize("libro", ["concepcion", "varios"])
def test_libreoffice_da_los_mismos_numeros(libros: Path, libro: str) -> None:
    origen = libros / f"{libro}.xlsx"
    vacio = libros / f"{libro}_vacio.xlsx"
    borrados = sin_valores(origen, vacio)
    assert borrados > 4000
    salida = libros / "recalculado"
    subprocess.run(
        ["soffice", "--headless", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", str(salida), str(vacio)],
        check=True, capture_output=True, timeout=180,
    )  # fmt: skip
    esperado, dado = hojas(origen), hojas(salida / vacio.name)
    revisadas = 0
    for hoja, celdas in esperado.items():
        for lugar, (formula, valor) in celdas.items():
            if formula is None:
                continue
            otro = dado[hoja][lugar][1]
            revisadas += 1
            try:
                a, b = float(valor), float(otro)
            except (TypeError, ValueError):
                assert valor == otro, f"{hoja}!{lugar}: {valor!r} y {otro!r}, ={formula}"
            else:
                assert abs(a - b) <= 1e-7 * max(1, abs(a)), (
                    f"{hoja}!{lugar}: la app da {a} y LibreOffice {b}, ={formula}"
                )
    assert revisadas == borrados
