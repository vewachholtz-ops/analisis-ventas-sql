"""El caso de Casa Coigüe en un navegador de verdad: el mapa en 3D, el viaje, el puerto detenido, el diagnóstico con
SQL, las opciones, el Excel, los supuestos, la recomendación y el teléfono. Cómo prepararlas: tests/conftest.py."""

import re

import openpyxl
import pytest


def al_mapa(pg, url, ruta="#mapa"):
    pg.goto(url + ruta)
    pg.wait_for_function("window.mapa3d && window.mapa3d.tiendas", timeout=120_000)
    pg.get_by_role("status").filter(has_text="Levantando la cordillera").wait_for(state="hidden")


def test_probar_la_mejor_red_cambia_el_mapa_la_frase_y_la_direccion(pagina, url):
    al_mapa(pagina, url, "")
    titulo = pagina.get_by_role("heading", level=1)
    assert titulo.inner_text() == "Hoy todo sale de Santiago"
    assert pagina.evaluate("mapa3d.trafico.enRuta") > 40
    # Chile quedó dibujado: hay colores de tierra, de mar y de cielo
    colores = pagina.evaluate(
        """() => { mapa3d.render.render(mapa3d.escena, mapa3d.camara.camara)
          const c = document.createElement('canvas'); c.width = 64; c.height = 40
          const x = c.getContext('2d'); x.drawImage(mapa3d.render.domElement, 0, 0, 64, 40)
          const d = x.getImageData(0, 0, 64, 40).data, s = new Set()
          for (let i = 0; i < d.length; i += 4) s.add([d[i] >> 4, d[i + 1] >> 4, d[i + 2] >> 4].join())
          return s.size }"""
    )
    assert colores > 60

    pagina.get_by_role("button", name="Probar la mejor red").click()
    assert re.search(r"Un segundo centro en Concepción\s+crea \$4\.105\smillones de valor", titulo.inner_text())
    assert "red=CCP" in pagina.url and "stock=1" in pagina.url
    centro = pagina.get_by_label("Centros y tiendas").get_by_role("button", name="Concepción", exact=True)
    assert centro.get_attribute("aria-pressed") == "true"
    assert "Ver el caso de negocio" in pagina.get_by_label("Cifras de la red").inner_text()

    # la misma dirección en otra pestaña muestra la misma red
    otra = pagina.context.new_page()
    al_mapa(otra, "", pagina.url)
    assert "Concepción" in otra.get_by_role("heading", level=1).inner_text()


def test_sin_webgl_los_numeros_siguen(navegador, url):
    contexto = navegador.new_context(viewport={"width": 1366, "height": 768}, reduced_motion="reduce")
    contexto.add_init_script(
        """const real = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function (tipo, ...resto) {
          return tipo.startsWith('webgl') ? null : real.call(this, tipo, ...resto)
        }"""
    )
    pg = contexto.new_page()
    pg.goto(url)
    assert "WebGL está apagado" in pg.get_by_role("alert").inner_text()
    pg.get_by_role("button", name="Probar la mejor red").click()
    assert "Un segundo centro en Concepción" in pg.get_by_role("heading", level=1).inner_text()
    contexto.close()


def test_abrir_y_cerrar_centros_desde_la_regla(pagina, url):
    al_mapa(pagina, url)
    regla = pagina.get_by_label("Centros y tiendas")
    regla.get_by_role("button", name="Antofagasta", exact=True).click()
    assert "red=ANF" in pagina.url
    regla.get_by_role("button", name="Puerto Montt", exact=True).click()
    assert "red=ANF,PMC" in pagina.url.replace("%2C", ",")
    assert pagina.evaluate("mapa3d.centros.abiertos.size") == 3
    regla.get_by_role("button", name="Antofagasta", exact=True).click()
    pagina.get_by_role("button", name="Volver a hoy").click()
    assert pagina.get_by_role("heading", level=1).inner_text() == "Hoy todo sale de Santiago"


def test_el_viaje_de_un_contenedor(pagina, url):
    al_mapa(pagina, url)
    pagina.get_by_role("button", name="El viaje de un contenedor").click()
    viaje = pagina.get_by_label("El viaje de un contenedor")
    paradas = [viaje.get_by_role("heading").inner_text()]
    for _ in range(5):
        viaje.get_by_role("button", name="Seguir").click()
        paradas.append(viaje.get_by_role("heading").inner_text())
    assert paradas[0].startswith("Un contenedor viene de Asia")
    assert paradas[-1] == "Y llega al mostrador en Punta Arenas"
    assert len(set(paradas)) == 6
    # la cámara llegó a Magallanes
    assert pagina.evaluate("mapa3d.camara.vista.lat") < -52
    pagina.keyboard.press("Escape")
    assert pagina.get_by_role("heading", level=1).inner_text() == "Hoy todo sale de Santiago"


def test_detener_san_antonio(pagina, url):
    al_mapa(pagina, url, "#mapa?red=CCP&stock=1")
    pagina.get_by_role("button", name="¿Y si se detiene San Antonio?").click()
    panel = pagina.get_by_label("Cifras de la red")
    panel.get_by_text("Hoy se dejan de vender").wait_for(timeout=60_000)
    hoy, nueva = (int(x.replace(".", "")) for x in re.findall(r"\$([\d.]+)\smillones", panel.inner_text())[:2])
    assert 0 < nueva < hoy
    assert pagina.evaluate("mapa3d.trafico.cerrados.size") == 1


def test_las_ocho_laminas_dan_lo_mismo_en_el_navegador(pagina, url):
    pagina.goto(f"{url}#diagnostico")
    pagina.get_by_role("button", name="Correr las ocho en tu navegador").click()
    pagina.get_by_role("button", name="Volver a correr las ocho").wait_for(timeout=180_000)
    estados = pagina.locator("li[id^=lamina-] [role=status]").all_inner_texts()
    assert len(estados) == 8
    assert all("da lo mismo" in e for e in estados), estados
    # el SQL se puede abrir en la consola y correr ahí
    lamina = pagina.locator("#lamina-4")
    lamina.get_by_role("tab", name="SQL").click()
    lamina.get_by_role("link", name="Editarla en la consola").click()
    pagina.get_by_role("button", name="Correr", exact=True).click()
    resultado = pagina.locator("section[aria-label=Resultado]")
    resultado.get_by_role("status").wait_for(timeout=60_000)
    assert "Punta Arenas" in resultado.locator("tbody tr").first.inner_text()


def test_las_opciones_llevan_al_mapa(pagina, url):
    pagina.goto(f"{url}#opciones")
    assert "solo 4 valen más que la de hoy" in pagina.get_by_role("heading", level=1).inner_text()
    filas = pagina.get_by_label("Las diez mejores redes").locator("tbody tr")
    assert filas.count() == 10
    assert filas.first.inner_text().startswith("Concepción")
    filas.nth(1).get_by_role("button").click()
    pagina.wait_for_function("window.mapa3d && window.mapa3d.tiendas", timeout=120_000)
    assert "red=YAI" in pagina.url
    assert "Chillán" in pagina.get_by_role("heading", level=1).inner_text()


def test_el_excel_trae_el_modelo_con_formulas(pagina, url, tmp_path):
    pagina.goto(f"{url}#negocio?red=CCP&stock=1")
    with pagina.expect_download() as bajada:
        pagina.get_by_role("button", name="Bajar el modelo en Excel").click()
    archivo = tmp_path / bajada.value.suggested_filename
    bajada.value.save_as(archivo)
    assert archivo.name == "mostrador-ccp.xlsx"
    libro, valores = openpyxl.load_workbook(archivo), openpyxl.load_workbook(archivo, data_only=True)
    assert len(libro.sheetnames) == 11
    formulas = sum(
        1 for h in libro for fila in h.iter_rows() for c in fila if isinstance(c.value, str) and c.value.startswith("=")
    )
    assert formulas > 4000
    cifras = [c.value for fila in valores["Resumen"].iter_rows() for c in fila if isinstance(c.value, int | float)]
    assert any(c == pytest.approx(4105, abs=1) for c in cifras)


def test_mover_un_supuesto_cambia_la_decision(pagina, url):
    pagina.goto(f"{url}#negocio?red=CCP&stock=1")
    titulo = pagina.get_by_role("heading", level=1)
    assert "rinde 20,6" in titulo.inner_text()
    pagina.get_by_text(re.compile(r"^En \d+ de cada 100 futuros crea valor$")).wait_for(timeout=60_000)
    # el camión que vuelve vacío es lo que más pesa: si se paga menos, la distancia importa menos
    vuelta = pagina.get_by_role("slider", name="Vuelta que se paga vacía")
    vuelta.focus()
    for _ in range(100):
        vuelta.press("ArrowLeft")
    assert "retorno:0.3" in pagina.url
    assert "rinde 20,6" not in titulo.inner_text()
    # la recomendación se vuelve a escribir con ese supuesto
    pagina.get_by_role("link", name="Recomendación", exact=True).click()
    pagina.get_by_text("Escrita con 1 supuesto cambiado").wait_for()
    pagina.go_back()
    pagina.get_by_role("button", name="Volver a los de partida").click()
    assert "rinde 20,6" in titulo.inner_text()


def test_la_recomendacion_cabe_en_una_pagina(pagina, url):
    pagina.goto(f"{url}#recomendacion")
    memo = pagina.locator("article")
    memo.get_by_text(re.compile(r"Aguanta en \d+ de cada 100 futuros")).wait_for(timeout=60_000)
    memo.get_by_text("si San Antonio se detiene dos semanas").wait_for(timeout=60_000)
    assert "Caso DEMO, empresa inventada" in memo.inner_text()
    pdf = pagina.pdf(prefer_css_page_size=True)
    assert len(re.findall(rb"/Type\s*/Page\b", pdf)) == 1


@pytest.mark.parametrize(
    "ruta", ["#mapa", "#diagnostico", "#opciones", "#negocio", "#recomendacion", "#consola", "#mis-ventas", "#caso-uci"]
)
def test_en_el_telefono_nada_se_sale_de_lado(abrir, url, ruta):
    pg = abrir(390, 844, is_mobile=True, has_touch=True)
    pg.goto(url + ruta)
    pg.locator("h1").first.wait_for(timeout=60_000)
    pg.wait_for_timeout(1500)
    assert pg.evaluate("document.documentElement.scrollWidth") == 390


def test_el_tema_oscuro_prende_las_luces(abrir, url):
    pg = abrir(color_scheme="dark")
    al_mapa(pg, url)
    assert pg.evaluate("mapa3d.compartido.uNoche.value") == 1
    pg.get_by_role("button", name="Cambiar a tema claro").click()
    pg.wait_for_function("mapa3d.compartido.uNoche.value === 0")
