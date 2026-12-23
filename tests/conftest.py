"""Lo que comparten las pruebas de navegador: la app construida, servida en este computador, y un Chromium.

Necesitan la app con DuckDB incluido (sin internet) y Chromium para Playwright:

    cd interfaz && npm ci && VITE_DUCKDB=local npm run build && cd ..
    uv run playwright install chromium
    uv run pytest

Si falta alguno de los dos, se saltan. Con otro Chromium ya instalado: CHROMIUM=/ruta/al/chrome uv run pytest
"""

import functools
import http.server
import os
import threading
from pathlib import Path
from typing import ClassVar

import pytest

DIST = Path(__file__).resolve().parents[1] / "interfaz" / "dist"
#: El mapa necesita WebGL; en un computador sin tarjeta gráfica lo dibuja SwiftShader.
OPCIONES = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]


class _Servidor(http.server.SimpleHTTPRequestHandler):
    extensions_map: ClassVar[dict[str, str]] = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".wasm": "application/wasm",
    }

    def log_message(self, *args):
        pass


@pytest.fixture(scope="session")
def url():
    if not (DIST / "index.html").exists() or not any(DIST.glob("assets/duckdb-eh*.wasm")):
        pytest.skip("falta construir la app con VITE_DUCKDB=local")
    servidor = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Servidor, directory=str(DIST)))
    threading.Thread(target=servidor.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{servidor.server_address[1]}/"
    servidor.shutdown()


@pytest.fixture(scope="session")
def navegador(url):
    playwright = pytest.importorskip("playwright.sync_api")
    with playwright.sync_playwright() as p:
        try:
            b = p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None, args=OPCIONES)
        except Exception as e:  # sin Chromium instalado
            pytest.skip(f"no hay Chromium para Playwright: {e}")
        yield b
        b.close()


@pytest.fixture
def abrir(navegador):
    """Abre páginas con el tamaño que se pida; al terminar exige que ninguna haya tenido errores."""
    contextos, errores = [], []

    def nueva(ancho=1366, alto=768, **opciones):
        c = navegador.new_context(viewport={"width": ancho, "height": alto}, reduced_motion="reduce", **opciones)
        contextos.append(c)
        pg = c.new_page()
        pg.on("pageerror", lambda e: errores.append(str(e)))
        pg.on("console", lambda m: errores.append(m.text) if m.type == "error" else None)
        return pg

    yield nueva
    for c in contextos:
        c.close()
    assert not errores


@pytest.fixture
def pagina(abrir):
    return abrir()
