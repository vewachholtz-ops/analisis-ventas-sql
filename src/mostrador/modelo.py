"""El modelo de la red: cuánto cuesta abastecer las tiendas desde un conjunto de centros de distribución, qué tan bien
quedan atendidas y cuánto vale el cambio.

Es un modelo de fórmulas, sin azar, para poder probar las 512 redes posibles en un instante. La simulación día por día
(simulacion.py) sirve para comprobarlo. La app usa el mismo modelo escrito en TypeScript (interfaz/src/caso/modelo.ts) y
las pruebas exigen que los dos den lo mismo.

Unidades: plata en millones de pesos (MM$) sin IVA, volumen en m³ equivalentes, tiempo en días.
"""

from __future__ import annotations

import csv
import json
import math
from dataclasses import dataclass, field
from pathlib import Path

CASO = Path(__file__).resolve().parents[2] / "caso"
DIAS = 365
SEMANAS = 52


def leer_csv(nombre: str) -> list[dict[str, str]]:
    with (CASO / nombre).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


# ---------------------------------------------------------------- los datos del caso


@dataclass(frozen=True)
class Tienda:
    id: str
    nombre: str
    zona: str
    #: Lo que vendería en un año si nunca le faltara nada, en MM$.
    demanda: float
    #: m³ al año, qué parte es importada y su margen bruto: salen de la mezcla de familias que vende.
    volumen: float
    importado: float
    margen: float
    #: Qué parte de su demanda es de cada familia.
    mezcla: tuple[float, ...]
    #: Costo en $ por viaje y días que agrega la barcaza, si no se llega por tierra.
    barcaza: float = 0.0
    barcaza_dias: float = 0.0


@dataclass(frozen=True)
class Caso:
    familias: tuple[str, ...]
    #: m³ por MM$ de venta, margen bruto y parte importada (del volumen) de cada familia.
    m3_familia: tuple[float, ...]
    margen_familia: tuple[float, ...]
    importado_familia: tuple[float, ...]
    tiendas: tuple[Tienda, ...]
    #: Centros posibles: id → arriendo en UF por m² al mes. El primero es el que existe hoy.
    centros: dict[str, float]
    #: Puertos: id → recargo del flete marítimo sobre San Antonio, en USD por contenedor de 40 pies.
    puertos: dict[str, float]
    #: km por carretera de cada centro a cada tienda y a cada puerto, y a los proveedores nacionales.
    km: dict[str, dict[str, float]]
    km_puerto: dict[str, dict[str, float]]
    km_nacional: dict[str, float]

    @property
    def base(self) -> str:
        return next(iter(self.centros))

    @property
    def candidatos(self) -> list[str]:
        return list(self.centros)[1:]


def cargar_supuestos() -> dict[str, float]:
    """Los supuestos del caso, con su valor de partida."""
    datos = json.loads((CASO / "supuestos.json").read_text(encoding="utf-8"))
    return {s["id"]: float(s["valor"]) for g in datos["grupos"] for s in g["supuestos"]}


def cargar_caso() -> Caso:
    red = json.loads((CASO / "red.json").read_text(encoding="utf-8"))
    familias = red["familias"]
    tiendas = []
    for t in red["tiendas"]:
        d = t["demanda"]
        total = sum(d)
        volumen = sum(x * f["m3"] for x, f in zip(d, familias, strict=True))
        tiendas.append(
            Tienda(
                id=t["id"],
                nombre=t["nombre"],
                zona=t["zona"],
                demanda=total,
                volumen=volumen,
                importado=sum(x * f["m3"] * f["importado"] for x, f in zip(d, familias, strict=True)) / volumen,
                margen=sum(x * f["margen"] for x, f in zip(d, familias, strict=True)) / total,
                mezcla=tuple(x / total for x in d),
                barcaza=t.get("barcaza", 0.0),
                barcaza_dias=t.get("barcaza_dias", 0.0),
            )
        )
    return Caso(
        familias=tuple(f["nombre"] for f in familias),
        m3_familia=tuple(f["m3"] for f in familias),
        margen_familia=tuple(f["margen"] for f in familias),
        importado_familia=tuple(f["importado"] for f in familias),
        tiendas=tuple(tiendas),
        centros={c["id"]: c["arriendo_uf_m2"] for c in red["centros"]},
        puertos={p["id"]: p["recargo_usd"] for p in red["puertos"]},
        km={c["id"]: dict(zip([t["id"] for t in red["tiendas"]], c["km"], strict=True)) for c in red["centros"]},
        km_puerto={
            c["id"]: dict(zip([p["id"] for p in red["puertos"]], c["km_puerto"], strict=True)) for c in red["centros"]
        },
        km_nacional={c["id"]: c["km_nacional"] for c in red["centros"]},
    )


# ---------------------------------------------------------------- la distribución normal


def densidad(z: float) -> float:
    return math.exp(-z * z / 2) / math.sqrt(2 * math.pi)


def acumulada(z: float) -> float:
    return 0.5 * math.erfc(-z / math.sqrt(2))


def perdida_normal(z: float) -> float:
    """La función de pérdida de la normal: cuántas desviaciones faltan en promedio si se cubren z desviaciones."""
    return densidad(z) - z * (1 - acumulada(z))


def z_para(perdida: float) -> float:
    """El z que deja esa pérdida (bisección: la función siempre baja)."""
    abajo, arriba = -4.0, 6.0
    for _ in range(60):
        medio = (abajo + arriba) / 2
        if perdida_normal(medio) > perdida:
            abajo = medio
        else:
            arriba = medio
    return (abajo + arriba) / 2


# ---------------------------------------------------------------- una red


@dataclass
class FilaTienda:
    """Cómo queda atendida una tienda."""

    id: str
    centro: str
    km: float
    viajes_semana: float
    dias_entrega: float
    dias_pedido: float
    dias_seguridad: float
    disponibilidad: float
    venta: float
    venta_perdida: float
    margen: float
    transporte: float
    entrada: float
    inventario: float


@dataclass
class Resultado:
    """La red completa en un año, en MM$."""

    centros: tuple[str, ...]
    ventas: float = 0.0
    contribucion: float = 0.0
    transporte: float = 0.0
    entrada: float = 0.0
    arriendo: float = 0.0
    fijo: float = 0.0
    manejo: float = 0.0
    mantener: float = 0.0
    inventario: float = 0.0
    venta_perdida: float = 0.0
    km: float = 0.0
    m2: dict[str, float] = field(default_factory=dict)
    puerto: dict[str, str] = field(default_factory=dict)
    volumen: dict[str, float] = field(default_factory=dict)
    tiendas: list[FilaTienda] = field(default_factory=list)

    @property
    def logistica(self) -> float:
        return self.transporte + self.entrada + self.arriendo + self.fijo + self.manejo + self.mantener

    @property
    def resultado(self) -> float:
        """Lo que queda después de la logística: las redes se comparan por esta cifra."""
        return self.contribucion - self.logistica

    def promedio(self, que: str) -> float:
        """El promedio de las tiendas, según lo que vende cada una."""
        return sum(getattr(t, que) * t.venta for t in self.tiendas) / sum(t.venta for t in self.tiendas)


def tarifa_km(s: dict[str, float]) -> float:
    """Lo que cobra un camión por kilómetro, en $."""
    return (s["diesel"] / s["rendimiento"] + s["camion_km"]) * (1 + s["margen_transportista"])


def entrada_m3(caso: Caso, centro: str, s: dict[str, float]) -> tuple[float, float, str]:
    """Cuánto cuesta dejar un m³ importado y uno nacional en un centro, en $, y por qué puerto entra lo importado."""
    t = tarifa_km(s)
    costo, puerto = min(
        (
            (recargo * s["dolar"] + s["contenedor_fijo"] + t * 2 * caso.km_puerto[centro][p]) / s["contenedor_m3"],
            p,
        )
        for p, recargo in caso.puertos.items()
    )
    nacional = (s["carga"] + t * (1 + s["retorno"]) * caso.km_nacional[centro]) / (s["camion_m3"] * s["ocupacion"])
    return costo, nacional, puerto


def dias_seguridad_cd(importado: float, s: dict[str, float]) -> float:
    """Días de venta de seguridad que pide una familia si todo su stock está en un solo centro."""
    plazo = importado * s["plazo_importado"] + (1 - importado) * s["plazo_nacional"]
    return s["z_cd"] * s["cv_nacional"] * math.sqrt(plazo / 7) * 7


def evaluar(
    caso: Caso,
    s: dict[str, float],
    abiertos: tuple[str, ...] | list[str],
    *,
    seguridad_por_distancia: bool = False,
    m2_hoy: float | None = None,
) -> Resultado:
    """Un año de la red con esos centros abiertos."""
    centros = tuple(c for c in caso.centros if c in set(abiertos))
    r = Resultado(centros=centros)
    t_km = tarifa_km(s)
    util = s["camion_m3"] * s["ocupacion"]
    entra = {c: entrada_m3(caso, c, s) for c in centros}
    r.puerto = {c: entra[c][2] for c in centros}
    demanda = {c: [0.0] * len(caso.familias) for c in centros}

    for t in caso.tiendas:
        viajes = max(s["viajes_min"], t.volumen / SEMANAS / util)
        # el centro que la abastece más barato, contando lo que cuesta dejar la mercadería ahí
        mejor = None
        for c in centros:
            km = caso.km[c][t.id]
            salida = SEMANAS * viajes * (s["carga"] + t_km * (1 + s["retorno"]) * km + t.barcaza) / 1e6
            entrada = t.volumen * (t.importado * entra[c][0] + (1 - t.importado) * entra[c][1]) / 1e6
            if mejor is None or salida + entrada < mejor[0] - 1e-9:
                mejor = (salida + entrada, c, km, salida, entrada)
        assert mejor is not None
        _, c, km, salida, entrada = mejor

        viaje = km / s["km_dia"] + t.barcaza_dias
        entrega = s["preparacion"] + viaje
        pedido = 7 / max(1, min(3, math.floor(viajes / 2 + 0.5)))
        desviacion = math.sqrt(s["cv_diario"] ** 2 * (entrega + pedido) + (s["cv_viaje"] * viaje) ** 2)
        if seguridad_por_distancia:
            z = z_para((1 / s["meta_disponible"] - 1) * pedido / desviacion)
        else:
            z = s["seguridad_dias"] / desviacion
        # lo que falta entre un pedido y el siguiente; como la venta perdida no se acumula, se suma también abajo
        faltante = desviacion * perdida_normal(z)
        disponible = s["disponible_cd"] * pedido / (pedido + faltante)

        # venta online: cada día menos de espera la sube un poco
        hoy = caso.km[caso.base][t.id] / s["km_dia"] + t.barcaza_dias
        online = s["online"] * s["online_dia"] * (hoy - viaje)
        perdida = t.demanda * (1 - disponible) * s["venta_perdida"]
        venta = (t.demanda - perdida) * (1 + online)
        margen = venta * (t.margen - s["tienda_variable"])
        costo_dia = t.demanda * (1 - t.margen) / DIAS
        inventario = costo_dia * (z * desviacion + pedido / 2 + viaje)

        r.ventas += venta
        r.contribucion += margen
        r.transporte += salida
        r.entrada += entrada
        r.venta_perdida += perdida
        r.inventario += inventario
        r.km += SEMANAS * viajes * km * 2
        for k, parte in enumerate(t.mezcla):
            demanda[c][k] += t.demanda * parte
        r.tiendas.append(
            FilaTienda(
                t.id, c, km, viajes, entrega, pedido, z * desviacion, disponible, venta, perdida, margen, salida,
                entrada, inventario,
            )
        )  # fmt: skip

    total = [sum(demanda[c][k] for c in centros) for k in range(len(caso.familias))]
    for c in centros:
        guardado = 0.0
        flujo = 0.0
        for k, d in enumerate(demanda[c]):
            if d <= 0:
                continue
            importado = caso.importado_familia[k]
            # al repartir una familia entre centros, cada uno necesita proporcionalmente más seguridad (raíz cuadrada)
            seguridad = dias_seguridad_cd(importado, s) / math.sqrt(d / total[k])
            dias = seguridad + importado * s["ciclo_importado"] + (1 - importado) * s["ciclo_nacional"]
            r.inventario += d * (1 - caso.margen_familia[k]) / DIAS * dias
            guardado += d * caso.m3_familia[k] / DIAS * dias
            flujo += d * caso.m3_familia[k]
        r.volumen[c] = flujo
        r.m2[c] = s["m2_base"] + guardado / s["m3_por_m2"] + flujo / DIAS * s["m2_por_flujo"]
        r.manejo += flujo * s["manejo_m3"] / 1e6

    for c in centros:
        paga = r.m2[c]
        if c == caso.base and m2_hoy is not None:
            # el espacio que sobra en el centro de hoy no se devuelve entero
            paga += (1 - s["recuperable"]) * max(0.0, m2_hoy - paga)
        r.arriendo += paga * (caso.centros[c] + s["gasto_comun"]) * s["uf"] * 12 / 1e6
        r.fijo += s["fijo_cd"] * (s["fijo_cd_base"] if c == caso.base else 1.0)
    r.mantener = s["mantener"] * r.inventario
    return r


# ---------------------------------------------------------------- la plata


@dataclass
class Evaluacion:
    """El proyecto: la red nueva contra la de hoy."""

    inversion: float
    puesta_en_marcha: float
    capital_trabajo: float
    mejora_anual: float
    flujo: list[float]
    van: float
    tir: float | None
    recuperacion: float | None


def van(flujo: list[float], tasa: float) -> float:
    return sum(x / (1 + tasa) ** i for i, x in enumerate(flujo))


def tir(flujo: list[float]) -> float | None:
    """La tasa que deja el VAN en cero; None si no hay (nunca se paga, o no hay inversión)."""
    if flujo[0] >= 0 or sum(flujo) <= 0:
        return None
    abajo, arriba = 0.0, 10.0
    for _ in range(80):
        medio = (abajo + arriba) / 2
        if van(flujo, medio) > 0:
            abajo = medio
        else:
            arriba = medio
    return (abajo + arriba) / 2


def recuperacion(flujo: list[float]) -> float | None:
    """En cuántos años se recupera la inversión (sin descontar)."""
    acumulado = 0.0
    for i, x in enumerate(flujo):
        if i and acumulado < 0 <= acumulado + x:
            return i - 1 + -acumulado / x
        acumulado += x
    return None


def valorizar(caso: Caso, s: dict[str, float], hoy: Resultado, nueva: Resultado) -> Evaluacion:
    """Flujo de caja del cambio, en pesos corrientes, a `horizonte` años."""
    nuevos = [c for c in nueva.centros if c != caso.base]
    uf = s["uf"] / 1e6
    inversion = sum(
        (s["capex_fijo"] + s["capex_m2"] * nueva.m2[c]) * uf * (1 + s["contingencia"]) for c in nuevos
    )  # fmt: skip
    puesta = s["puesta_en_marcha"] * len(nuevos)
    capital = nueva.inventario - hoy.inventario
    mejora = nueva.resultado - hoy.resultado
    n = round(s["horizonte"])
    impuesto = s["impuesto"]
    flujo = [-inversion - puesta * (1 - impuesto) - capital]
    for i in range(1, n + 1):
        crece = ((1 + s["crecimiento"]) * (1 + s["inflacion"])) ** i
        operacion = mejora * crece * (s["rampa"] if i == 1 and nuevos else 1.0)
        depreciacion = inversion / n
        x = (operacion - depreciacion) * (1 - impuesto) + depreciacion
        flujo.append(x + (capital if i == n else 0.0))
    return Evaluacion(inversion, puesta, capital, mejora, flujo, van(flujo, s["tasa"]), tir(flujo), recuperacion(flujo))


# ---------------------------------------------------------------- todas las redes


def redes(caso: Caso) -> list[tuple[str, ...]]:
    """Todas las combinaciones de centros nuevos, con el de hoy siempre abierto."""
    c = caso.candidatos
    return [
        (caso.base, *(x for i, x in enumerate(c) if mascara >> i & 1)) for mascara in range(1 << len(c))
    ]  # fmt: skip


@dataclass
class Opcion:
    red: tuple[str, ...]
    resultado: Resultado
    evaluacion: Evaluacion


def comparar_redes(caso: Caso, s: dict[str, float], *, seguridad_por_distancia: bool = True) -> list[Opcion]:
    """Las 512 redes, de la que más vale a la que menos."""
    hoy = evaluar(caso, s, [caso.base], seguridad_por_distancia=seguridad_por_distancia)
    m2 = hoy.m2[caso.base]
    opciones = []
    for red in redes(caso):
        r = evaluar(caso, s, red, seguridad_por_distancia=seguridad_por_distancia, m2_hoy=m2)
        opciones.append(Opcion(red, r, valorizar(caso, s, hoy, r)))
    return sorted(opciones, key=lambda o: (-o.evaluacion.van, len(o.red)))
