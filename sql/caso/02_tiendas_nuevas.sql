-- ¿De dónde viene el crecimiento? Las tiendas que ya estaban contra las seis que abrieron en 2025 y 2026.
WITH venta AS (
    SELECT
        tienda_id,
        sum(unidades * precio) FILTER (semana < DATE '2025-12-22') / 1e6 AS anterior,
        sum(unidades * precio) FILTER (semana >= DATE '2025-12-22') / 1e6 AS actual
    FROM ventas
    GROUP BY tienda_id
),
transporte AS (
    SELECT
        tienda_id,
        sum(costo) FILTER (fecha < DATE '2025-12-22') / 1e6 AS anterior,
        sum(costo) FILTER (fecha >= DATE '2025-12-22') / 1e6 AS actual
    FROM despachos
    GROUP BY tienda_id
)
SELECT
    CASE WHEN t.apertura >= DATE '2025-01-01' THEN 'Abiertas en 2025 y 2026' ELSE 'Las de siempre' END AS grupo,
    count(*) AS tiendas,
    round(sum(v.actual * t.km) / sum(v.actual)) AS km_promedio,
    round(sum(coalesce(v.anterior, 0)), 1) AS venta_anterior,
    round(sum(v.actual), 1) AS venta_actual,
    round(sum(v.actual) - sum(coalesce(v.anterior, 0)), 1) AS cambio_venta,
    round(100.0 * (sum(v.actual) - sum(coalesce(v.anterior, 0)))
        / sum(sum(v.actual) - sum(coalesce(v.anterior, 0))) OVER (), 1) AS pct_del_crecimiento,
    round(sum(f.actual) - sum(coalesce(f.anterior, 0)), 1) AS cambio_transporte,
    round(100 * sum(f.actual) / sum(v.actual), 2) AS transporte_pct_venta
FROM tiendas t
JOIN venta v USING (tienda_id)
JOIN transporte f USING (tienda_id)
GROUP BY grupo
ORDER BY venta_actual DESC;
