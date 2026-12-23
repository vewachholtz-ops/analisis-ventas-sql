-- ¿Cuánto cuesta llegar a cada tienda? El último año, por cada $100 de venta: lo que se va en camiones y lo que queda del
-- margen bruto después de pagarlos.
WITH venta AS (
    SELECT
        v.tienda_id,
        sum(v.unidades * v.precio) AS venta,
        sum(v.unidades * (v.precio - p.costo)) AS margen
    FROM ventas v
    JOIN productos p USING (sku)
    WHERE v.semana >= DATE '2025-12-22'
    GROUP BY v.tienda_id
),
transporte AS (
    SELECT tienda_id, sum(costo) AS costo, sum(camiones) AS camiones
    FROM despachos
    WHERE fecha >= DATE '2025-12-22'
    GROUP BY tienda_id
)
SELECT
    t.tienda,
    t.zona,
    t.km,
    t.apertura >= DATE '2025-01-01' AS nueva,
    round(v.venta / 1e6, 1) AS venta,
    f.camiones,
    round(100 * f.costo / v.venta, 2) AS transporte_por_100,
    round(100 * v.margen / v.venta, 2) AS margen_por_100,
    round(100 * (v.margen - f.costo) / v.venta, 2) AS queda_por_100,
    rank() OVER (ORDER BY f.costo / v.venta DESC) AS lugar
FROM tiendas t
JOIN venta v USING (tienda_id)
JOIN transporte f USING (tienda_id)
ORDER BY transporte_por_100 DESC;
