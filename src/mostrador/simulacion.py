"""La red día por día: cada tienda vende sus 160 productos, pide a su centro, el centro pide a sus proveedores y los
barcos llegan al puerto, si está abierto.

Sirve para tres cosas: inventar la historia de la empresa (base.py), comprobar las fórmulas de modelo.py y probar qué
pasa si el puerto se detiene. La app corre esta misma simulación en el navegador (interfaz/src/caso/simulacion.ts). El
azar no viene de un generador que avanza, sino de una función de (semilla, día, tienda, producto): así las dos versiones
sortean lo mismo, y dos redes distintas enfrentan exactamente la misma demanda.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np

from mostrador.modelo import Caso, Resultado, dias_seguridad_cd, leer_csv

# cuánto se vende cada mes, según la estación del producto (enero a diciembre; el promedio es 1)
ESTACIONES = {
    "pareja": [0.95, 0.88, 1.02, 0.98, 1.00, 1.02, 0.98, 0.97, 0.98, 1.03, 1.05, 1.14],
    "invierno": [0.30, 0.35, 0.80, 1.35, 1.95, 2.05, 1.70, 1.15, 0.75, 0.55, 0.45, 0.60],
    "verano": [1.60, 1.10, 0.60, 0.35, 0.25, 0.25, 0.30, 0.45, 0.95, 1.55, 2.10, 2.50],
    "primavera": [0.85, 0.75, 0.75, 0.70, 0.55, 0.50, 0.60, 0.95, 1.60, 1.85, 1.65, 1.25],
    "regalo": [0.75, 0.75, 0.85, 0.85, 1.05, 1.10, 0.90, 0.95, 0.85, 1.10, 1.15, 1.70],
}
# lunes a domingo
DIA_SEMANA = [0.82, 0.80, 0.84, 0.90, 1.08, 1.38, 1.18]
#: Qué días de la semana recibe pedidos una familia, según cuántos por semana le tocan.
PATRONES = {1: (0,), 2: (0, 3), 3: (0, 2, 4)}
#: Cuánto varía la venta de un día a otro, además del azar de contar unidades.
DISPERSION = 0.72
#: Cuánto se aparta un producto de su pronóstico de un mes a otro: nadie lo sabe cuando pide la importación.
MODA = 0.25
#: Quién no encuentra un producto: 60 % lleva otro de la misma familia.
SUSTITUYE = 0.6
#: Un camión sale cuando va así de lleno, o cuando su carga ya esperó dos días.
LLENO = 0.8


@dataclass(frozen=True)
class Producto:
    sku: str
    nombre: str
    familia: int
    importado: bool
    precio: float
    margen: float
    volumen: float
    #: Qué parte de la venta de su familia es de este producto.
    parte: float
    estacion: str


def cargar_productos(caso: Caso) -> list[Producto]:
    filas = leer_csv("productos.csv")
    pesos: dict[str, float] = {}
    for f in filas:
        pesos[f["familia"]] = pesos.get(f["familia"], 0.0) + float(f["peso"])
    return [
        Producto(
            f["sku"],
            f["nombre"],
            caso.familias.index(f["familia"]),
            f["origen"] == "importado",
            float(f["precio"]),
            float(f["margen_pct"]) / 100,
            float(f["volumen_m3"]),
            float(f["peso"]) / pesos[f["familia"]],
            f["estacion"],
        )
        for f in filas
    ]


# ---------------------------------------------------------------- el azar


def _mezclar(h: np.ndarray) -> np.ndarray:
    h = h ^ (h >> np.uint32(16))
    h = h * np.uint32(0x85EBCA6B)
    h = h ^ (h >> np.uint32(13))
    h = h * np.uint32(0xC2B2AE35)
    return h ^ (h >> np.uint32(16))


def azar(semilla: int, canal: int, dia: int, filas: np.ndarray, columnas: np.ndarray) -> np.ndarray:
    """Un número entre 0 y 1 para cada (fila, columna), siempre el mismo para los mismos argumentos."""
    with np.errstate(over="ignore"):
        base = np.uint32((semilla * 0x9E3779B1 + canal * 0x7F4A7C15 + dia * 0x94D049BB) & 0xFFFFFFFF)
        h = _mezclar(base ^ (filas.astype(np.uint32) * np.uint32(0x27D4EB2F)))
        h = _mezclar(h ^ (columnas.astype(np.uint32) * np.uint32(0x165667B1)))
    return (h.astype(np.float64) + 0.5) / 4294967296.0


def normal(u: np.ndarray) -> np.ndarray:
    """La inversa de la normal (aproximación racional de Acklam)."""
    a = (-3.969683028665376e01, 2.209460984245205e02, -2.759285104469687e02, 1.383577518672690e02,
         -3.066479806614716e01, 2.506628277459239e00)  # fmt: skip
    b = (-5.447609879822406e01, 1.615858368580409e02, -1.556989798598866e02, 6.680131188771972e01,
         -1.328068155288572e01)  # fmt: skip
    c = (-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e00, -2.549732539343734e00,
         4.374664141464968e00, 2.938163982698783e00)  # fmt: skip
    d = (7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e00, 3.754408661907416e00)
    u = np.asarray(u, dtype=np.float64)
    q = u - 0.5
    r = q * q
    centro = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (
        ((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1
    )
    cola = np.minimum(u, 1 - u)
    t = np.sqrt(-2 * np.log(cola))
    borde = (((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / (
        (((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1
    )
    return np.where(cola >= 0.02425, centro, np.where(u < 0.5, borde, -borde))


def poisson(u: np.ndarray, media: np.ndarray) -> np.ndarray:
    """La inversa de la Poisson: la primera cantidad cuya probabilidad acumulada pasa de u. Desde 40, la normal."""
    grande = media >= 40
    n = np.where(grande, np.maximum(0.0, np.floor(media + np.sqrt(media) * normal(u) + 0.5)), 0.0)
    m = np.where(grande, 0.0, media)
    p = np.exp(-m)
    acumulada = p.copy()
    falta = ~grande & (u > acumulada)
    k = 0
    while falta.any() and k < 200:
        k += 1
        p = p * m / k
        acumulada = acumulada + p
        n = np.where(falta, k, n)
        falta = falta & (u > acumulada)
    return n


# ---------------------------------------------------------------- la simulación


@dataclass
class Cierre:
    """Un puerto detenido entre dos días (el segundo ya no cuenta)."""

    puerto: str
    desde: int
    hasta: int


@dataclass
class Simulacion:
    """Lo que pasó cada día. Las matrices van [día, tienda] salvo que se diga otra cosa."""

    inicio: date
    dias: int
    #: MM$ vendidos y perdidos.
    venta: np.ndarray
    perdida: np.ndarray
    #: Qué parte de los productos de la tienda estuvo disponible (según lo que venden).
    disponible: np.ndarray
    #: Camiones y m³ que salen hacia cada tienda.
    camiones: np.ndarray
    m3: np.ndarray
    #: Stock en los centros, en días de venta: [día, centro, 0 = importado, 1 = nacional].
    stock_cd: np.ndarray
    #: MM$ que las tiendas pidieron a su centro y lo que el centro tuvo para mandar: [día, centro].
    pedido_cd: np.ndarray
    despacho_cd: np.ndarray
    #: Contenedores que llegan al puerto y los que logran salir: [día, puerto].
    llegan: np.ndarray
    salen: np.ndarray
    #: Unidades por semana, días sin stock y stock al cierre: [semana, tienda, producto] (solo si se piden).
    unidades: np.ndarray | None = None
    sin_stock: np.ndarray | None = None
    stock: np.ndarray | None = None
    precio: np.ndarray | None = None
    #: Contenedores por semana, familia y puerto, y días que esperaron: [semana, familia].
    contenedores: list[tuple[int, int, str, float, int]] = field(default_factory=list)


def _estacion(p: list[Producto], dia: date) -> np.ndarray:
    """El factor de cada producto ese día: el mes (interpolado entre los días 15) y el día de la semana."""
    x = dia.month - 1 + (dia.day - 15) / 30.0
    i = math.floor(x)
    f = x - i
    mes = {e: v[i % 12] * (1 - f) + v[(i + 1) % 12] * f for e, v in ESTACIONES.items()}
    return np.array([mes[q.estacion] for q in p]) * DIA_SEMANA[dia.weekday()]


def simular(
    caso: Caso,
    s: dict[str, float],
    red: Resultado,
    *,
    inicio: date,
    dias: int,
    previos: int = 140,
    semilla: int = 20261220,
    cierres: tuple[Cierre, ...] = (),
    abre: list[date] | None = None,
    crecimiento: float = 0.0,
    detalle: bool = False,
    productos: list[Producto] | None = None,
) -> Simulacion:
    """Corre la red elegida (con su asignación de tiendas a centros) desde `inicio`. Antes simula `previos` días, que
    no se informan, para partir con los stocks en régimen."""
    p = productos or cargar_productos(caso)
    nt, np_, nf = len(caso.tiendas), len(p), len(caso.familias)
    centros = list(red.centros)
    puertos = list(caso.puertos)
    fam = np.array([q.familia for q in p])
    precio = np.array([q.precio for q in p])
    vol = np.array([q.volumen for q in p])
    imp = np.array([q.importado for q in p])
    parte = np.array([q.parte for q in p])
    tiendas = np.arange(nt)[:, None]
    skus = np.arange(np_)[None, :]
    de_cd = np.array([centros.index(f.centro) for f in red.tiendas])
    # la preparación y la espera por llenar el camión toman uno o dos días; el viaje, lo que diga la distancia
    viaje = np.array([math.floor(f.dias_entrega - s["preparacion"] + 0.5) for f in red.tiendas])
    por_semana = np.array([max(1, min(3, math.floor(f.viajes_semana / 2 + 0.5))) for f in red.tiendas])
    recibe = np.zeros((nt, nf, 7), dtype=bool)
    for i in range(nt):
        for k in range(nf):
            for x in PATRONES[int(por_semana[i])]:
                recibe[i, k, (x + k + i) % 7] = True
    # unidades al día de cada producto en cada tienda, sin estación
    demanda = np.array([[t.demanda * t.mezcla[k] for k in range(nf)] for t in caso.tiendas])
    media = demanda[:, fam] * parte[None, :] * 1e6 / precio[None, :] / 365
    seguridad = np.array([f.dias_seguridad for f in red.tiendas])[:, None]
    cubre = np.array([f.dias_entrega for f in red.tiendas])[:, None] + 7.0 / por_semana[:, None] + seguridad
    # cada tienda y producto tiene su sesgo de pronóstico
    sesgo = np.exp(0.10 * normal(azar(semilla, 1, 0, tiendas, skus)))
    uno = np.ones(nt)

    def activas(d: date) -> np.ndarray:
        """Cuánto vende cada tienda ese día respecto de cuando ya maduró: 0 si no ha abierto, 1 al año de abrir."""
        if abre is None:
            return uno
        return np.array([0.0 if d < a else min(1.0, 0.65 + 0.35 * (d - a).days / 365) for a in abre])

    ciclo = np.where(imp, 28, 7)
    plazo = np.where(imp, s["plazo_importado"], s["plazo_nacional"]).astype(int)
    # cada familia pide su importación en una semana distinta
    fase = np.where(imp, (fam * 7) % 28, fam % 7)
    dia0 = inicio - timedelta(days=previos)
    total = previos + dias
    margen_plazo = int(plazo.max()) + 40
    factor = np.array([_estacion(p, dia0 + timedelta(days=x)) for x in range(total + margen_plazo + 60)])
    acumulado = np.vstack([np.zeros(np_), np.cumsum(factor, axis=0)])
    en_centro = np.zeros((len(centros), nt))
    en_centro[de_cd, np.arange(nt)] = 1.0

    meses = total // 30 + 3
    moda = np.exp(
        MODA * normal(azar(semilla, 6, 0, np.arange(meses)[:, None], skus)) - MODA**2 / 2
    )  # fmt: skip

    def moda_en(x: int) -> np.ndarray:
        i, f = divmod(x / 30.0, 1.0)
        return moda[int(i)] * (1 - f) + moda[int(i) + 1] * f

    def crece(x: int) -> float:
        # la demanda del caso es la del último día
        return (1 + crecimiento) ** ((x - total) / 365)

    def media_centro(x: int) -> np.ndarray:
        # el centro sabe qué tiendas van a estar abiertas cuando llegue lo que pide
        act = activas(dia0 + timedelta(days=x))
        return (en_centro * act[None, :]) @ media

    # la seguridad del centro, en días de venta, por familia (como en modelo.py)
    ss = np.zeros((len(centros), np_))
    nacional = media.sum(axis=0) * precio
    for j in range(len(centros)):
        propia = (en_centro[j] @ media) * precio
        for k in range(nf):
            m = fam == k
            d = propia[m].sum()
            if d > 0:
                dias_k = dias_seguridad_cd(1.0, s) * imp[m] + dias_seguridad_cd(0.0, s) * ~imp[m]
                ss[j, m] = dias_k / math.sqrt(d / nacional[m].sum())

    x_tienda = np.floor(media * cubre * factor[0][None, :] + 1) * (activas(dia0) > 0)[:, None]
    x_cd = media_centro(0) * (ss + ciclo[None, :] * 0.6)
    en_camino = np.zeros((int(viaje.max()) + 4, nt, np_))
    llega_cd = np.zeros((total + margen_plazo + 80, len(centros), np_))
    por_llegar = np.zeros((len(centros), np_))
    # lo que ya venía en camino al partir: un ciclo pedido por cada ciclo del plazo
    for q in range(np_):
        x = int(fase[q])
        while x < plazo[q]:
            cant = media_centro(x)[:, q] * (acumulado[x + ciclo[q], q] - acumulado[x, q])
            llega_cd[x, :, q] += cant
            por_llegar[:, q] += cant
            x += int(ciclo[q])
    extra = np.zeros((nt, nf))
    muelle = np.zeros((nt, np_))
    desde = np.zeros(nt, dtype=int)
    espera: list[tuple[int, int, np.ndarray]] = []

    r = Simulacion(
        inicio, dias, *(np.zeros((dias, nt)) for _ in range(5)), stock_cd=np.zeros((dias, len(centros), 2)),
        pedido_cd=np.zeros((dias, len(centros))), despacho_cd=np.zeros((dias, len(centros))),
        llegan=np.zeros((dias, len(puertos))), salen=np.zeros((dias, len(puertos))),
    )  # fmt: skip
    semanas = dias // 7
    if detalle:
        r.unidades = np.zeros((semanas, nt, np_), dtype=np.int32)
        r.sin_stock = np.zeros((semanas, nt, np_), dtype=np.int8)
        r.stock = np.zeros((semanas, nt, np_), dtype=np.int32)
    puerto_de = [puertos.index(red.puerto[c]) for c in centros]
    pesa = media * precio[None, :]
    pesa = pesa / pesa.sum(axis=1, keepdims=True)

    for x in range(total):
        hoy = dia0 + timedelta(days=x)
        y = x - previos
        act = activas(hoy)
        # 1. llega mercadería a los centros; lo importado, solo si su puerto funciona
        cerrado = [
            any(c.puerto == puertos[q] and c.desde <= y < c.hasta for c in cierres) for q in range(len(puertos))
        ]  # fmt: skip
        for j in range(len(centros)):
            nac = llega_cd[x, j] * ~imp
            x_cd[j] += nac
            por_llegar[j] -= nac
            importa = llega_cd[x, j] * imp
            cont = float((importa * vol).sum() / s["contenedor_m3"])
            if y >= 0:
                r.llegan[y, puerto_de[j]] += cont
            if cont > 0:
                espera.append((x, j, importa))
        quedan = []
        cupo = [math.inf] * len(puertos)
        for x0, j, cant in espera:
            q = puerto_de[j]
            cont = float((cant * vol).sum() / s["contenedor_m3"])
            if cerrado[q] or cupo[q] <= 0:
                quedan.append((x0, j, cant))
                continue
            x_cd[j] += cant
            por_llegar[j] -= cant
            if y >= 0:
                r.salen[y, q] += cont
                for k in range(nf):
                    parte_k = float((cant * vol)[fam == k].sum() / s["contenedor_m3"])
                    if parte_k > 0:
                        r.contenedores.append((y, k, puertos[q], parte_k, x - x0))
            # al reabrir, lo atrasado sale de a poco: una importación al día por puerto
            if x > x0:
                cupo[q] = 0
        espera = quedan

        # 2. la venta del día
        esperada = media * factor[x][None, :] * moda_en(x)[None, :] * crece(x) * act[:, None]
        sustituto = extra[:, fam] * parte[None, :] / precio[None, :]
        mult = np.exp(DISPERSION * normal(azar(semilla, 2, x, tiendas, skus)) - DISPERSION**2 / 2)
        pide = poisson(azar(semilla, 3, x, tiendas, skus), esperada * mult + sustituto)
        vende = np.minimum(pide, np.maximum(0.0, np.floor(x_tienda)))
        falta = pide - vende
        x_tienda -= vende
        monto_falta = falta * precio[None, :]
        extra = np.zeros((nt, nf))
        for k in range(nf):
            extra[:, k] = SUSTITUYE * monto_falta[:, fam == k].sum(axis=1)

        hay = x_tienda >= 1

        # 3. al cierre llega lo despachado a las tiendas
        x_tienda += en_camino[0]
        en_camino = np.concatenate([en_camino[1:], np.zeros((1, nt, np_))])

        # 4. las tiendas piden, el centro prepara lo que tiene y los camiones salen cuando van llenos
        manana = min(x + 3, len(factor) - 1)
        pronostico = media * factor[manana][None, :] / DIA_SEMANA[(hoy.weekday() + 3) % 7]
        pronostico = pronostico * moda_en(max(0, x - 15))[None, :]
        nivel = np.floor(pronostico * crece(x) * act[:, None] * sesgo * cubre + 1)
        toca = recibe[:, fam, hoy.weekday()] & (act[:, None] > 0)
        pedido = np.where(toca, np.maximum(0.0, nivel - x_tienda - en_camino.sum(axis=0) - muelle), 0.0)
        for j in range(len(centros)):
            suyas = en_centro[j][:, None]
            pide_j = (pedido * suyas).sum(axis=0)
            alcanza = np.where(pide_j > 0, np.minimum(1.0, np.maximum(0.0, x_cd[j]) / np.maximum(pide_j, 1e-9)), 0.0)
            manda = np.floor(pedido * suyas * alcanza[None, :] + 1e-9)
            x_cd[j] -= manda.sum(axis=0)
            muelle += manda
            if y >= 0:
                r.pedido_cd[y, j] = float((pide_j * precio).sum()) / 1e6
                r.despacho_cd[y, j] = float((manda.sum(axis=0) * precio).sum()) / 1e6
        carga = (muelle * vol[None, :]).sum(axis=1)
        desde = np.where(carga > 0, desde + 1, 0)
        camiones = np.ceil(carga / s["camion_m3"] - 1e-9)
        ultimo = carga / s["camion_m3"] - (camiones - 1)
        sale = (carga > 0) & ((ultimo >= LLENO) | (desde > 2))
        # mientras más lejos, más atrasos
        u = azar(semilla, 4, x, tiendas, np.zeros((1, 1), dtype=int))[:, 0]
        atraso = (u < 0.05 + 0.06 * viaje).astype(int) + (u < 0.02 * viaje).astype(int)
        for i in np.nonzero(sale)[0]:
            en_camino[int(viaje[i]) + int(atraso[i]), i] += muelle[i]
            muelle[i] = 0.0
            desde[i] = 0
        if y >= 0:
            r.m3[y] += np.where(sale, carga, 0.0)
            r.camiones[y] += np.where(sale, camiones, 0.0)

        # 5. los centros piden a sus proveedores
        for q in np.nonzero((x - fase) % ciclo == 0)[0]:
            hasta = x + int(plazo[q]) + int(ciclo[q])
            m = media_centro(x + int(plazo[q]))[:, q] * crece(x + int(plazo[q]))
            meta = m * (acumulado[hasta, q] - acumulado[x, q] + ss[:, q] * factor[x + int(plazo[q]), q])
            error = np.exp(0.12 * normal(azar(semilla, 5, x, np.arange(len(centros)), np.array([q]))))
            cant = np.maximum(0.0, np.floor(meta * error - x_cd[:, q] - por_llegar[:, q]))
            llega = x + int(plazo[q])
            llega_cd[llega, :, q] += cant
            por_llegar[:, q] += cant

        if y < 0:
            continue
        r.venta[y] = (vende * precio[None, :]).sum(axis=1) / 1e6
        r.perdida[y] = (1 - SUSTITUYE) * monto_falta.sum(axis=1) / 1e6
        r.disponible[y] = np.where(act > 0, (pesa * hay).sum(axis=1), np.nan)
        for j in range(len(centros)):
            diario = media_centro(x)[j] * factor[x] / DIA_SEMANA[hoy.weekday()] * vol
            for o, m in enumerate((imp, ~imp)):
                r.stock_cd[y, j, o] = float((x_cd[j] * vol)[m].sum() / max(1e-9, diario[m].sum()))
        if detalle and y // 7 < semanas:
            w = y // 7
            r.unidades[w] += vende.astype(np.int32)
            r.sin_stock[w] += (~hay & (act[:, None] > 0)).astype(np.int8)
            if y % 7 == 6:
                r.stock[w] = np.maximum(0, x_tienda).astype(np.int32)
    return r
