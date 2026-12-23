# El modelo, en fórmulas

Todo lo que usa la app para comparar redes está en [`src/mostrador/modelo.py`](../src/mostrador/modelo.py) y, escrito de
nuevo en TypeScript, en [`interfaz/src/caso/modelo.ts`](../interfaz/src/caso/modelo.ts). Los valores entre paréntesis son
los de partida; todos se pueden mover en la app.

## 1. Llevar la mercadería

Un camión cobra por kilómetro lo que gasta en diésel más chofer, peajes y mantención, y su margen:

$$\tau = \left(\frac{\text{diésel}}{\text{rendimiento}} + \text{costo por km}\right)(1 + \text{margen}) \approx \$1.236$$

Cada tienda recibe $v$ camiones por semana: los que pide su volumen con 85 m³ llenos al 85 %, y nunca menos de dos. En un
año cuesta

$$52\, v\, \big[\text{carga} + \tau\,(1 + \text{vuelta vacía})\,\text{km} + \text{barcaza}\big]$$

La mercadería antes tiene que llegar al centro. Lo importado entra por el puerto que sale más barato para cada centro,
contando el flete marítimo de más, el retiro del contenedor y el camión de ida y vuelta; lo nacional viene en camión desde
los proveedores.

**A cada tienda la abastece el centro que cuesta menos sumando las dos partes**, que no siempre es el más cercano.

## 2. Tiempo y servicio

Reponer una tienda demora $L = \text{preparación} + \text{km}/620 + \text{barcaza}$ días, y se pide cada $T$ días (una,
dos o tres veces por semana según sus camiones). La incertidumbre mientras se espera, en días de venta, es

$$\sigma = \sqrt{cv_d^2\,(L + T) + (cv_v \cdot \text{viaje})^2}$$

Con un stock de seguridad de $z\sigma$ días, lo que falta entre un pedido y el siguiente es $\sigma\,G(z)$, donde
$G(z) = \varphi(z) - z\,(1 - \Phi(z))$ es la función de pérdida de la normal. Como lo que no se vende no se acumula, la
parte de los productos que está disponible es

$$A = a_{cd}\,\frac{T}{T + \sigma\,G(z)}$$

Las dos políticas de stock que compara el caso son:

- **Hoy:** los mismos 3 días de seguridad para todas, así que $z = 3/\sigma$ y las tiendas lejanas quedan desprotegidas.
- **Según la distancia:** se busca el $z$ que deja a todas con la misma disponibilidad (97 % antes de contar los quiebres
  del centro).

De lo que falta, 40 % se pierde: el cliente compra en otra parte o no compra. La venta online sube 1,45 % por cada día
menos de espera.

## 3. Inventario y bodega

En la tienda hay $z\sigma + T/2$ días de venta, más lo que va en camino. En el centro, cada familia guarda

$$z_{cd}\; cv\; \sqrt{\text{plazo}/7}\cdot 7 \;\Big/ \sqrt{\text{su parte de la demanda}}$$

días de seguridad: repartir una familia entre dos centros obliga a guardar más en total (la ley de la raíz cuadrada). Los
metros cuadrados salen del volumen guardado y del que se mueve cada día. Al sacarle trabajo a Santiago se libera espacio,
pero solo se recupera el 80 % de su arriendo.

## 4. La plata

La mejora de un año es la diferencia, contra la red de comparación, entre el margen de lo que se vende y todo el costo
logístico: camiones, entrada, arriendo, equipo, manejo y mantener el inventario. Con ella se arma el flujo a diez años, en
pesos corrientes:

- **Año 0:** la inversión en racks, grúas y habilitación con 10 % de contingencia, la puesta en marcha y el inventario.
- **Años 1 a 10:** la mejora crece con la venta y la inflación; el primer año solo se captura el 70 %. Se paga 27 % de
  impuesto después de depreciar la inversión en línea recta.
- **Año 10:** vuelve el inventario. No se cuenta un valor residual.

El mapa cuenta esa mejora en cuatro partes: los camiones a las tiendas, las ventas, llevar la mercadería hasta el centro
nuevo y mantenerlo (arriendo, equipo, manejo e inventario). También busca por cuánto habría que multiplicar la venta de
las tiendas que atendería para que el VAN quedara en cero.

El VAN usa una tasa de 10 % nominal. **Los números de un centro ya descuentan la política de stock**: miden lo que agrega
abrir después de repartir bien el stock, para no cobrarle al centro una mejora que no necesita obras. En el mapa, en
cambio, una ciudad elegida sola se compara con la empresa de hoy: por eso ahí Concepción vale 4.899 y no 4.105.

## 5. El riesgo

Los supuestos se mueven de tres maneras: uno por uno entre su mínimo y su máximo, uno por uno hasta que cambie la
decisión, y todos a la vez en mil futuros. En los futuros se sortean 42 de los 49, cada uno con una distribución
triangular entre su mínimo, su valor de partida y su máximo; quedan fijos la UF, el impuesto, el horizonte, la inflación,
la tasa y las metas de stock. En cada futuro se vuelven a comparar las 512 redes, así que también se sabe cuántas veces
habría ganado otra.

## 6. La comprobación

[`simulacion.py`](../src/mostrador/simulacion.py) corre la misma red día por día, con 160 productos, estaciones, días de la
semana, errores de pronóstico, pedidos que se redondean, camiones que se llenan y contenedores que esperan en el puerto.
Comparada con las fórmulas en un año, la venta calza en menos de 1 % y los camiones en menos de 5 %. La disponibilidad
simulada queda entre 1 y 3 puntos sobre la de las fórmulas, y lo que gana la política de stock es casi lo mismo: 4.292
millones de venta recuperada en la simulación y 4.542 en las fórmulas.
