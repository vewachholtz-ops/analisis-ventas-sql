-- ¿Qué se deja de vender por no tenerlo? Lo que cada producto vende en un día normal en esa tienda, por los días que no
-- estuvo. De cada diez clientes que no lo encuentran, cuatro se van a otra parte o no compran (Gruen y otros, 2002); los
-- demás llevan algo parecido.
WITH por_tienda AS (
    SELECT
        sku,
        tienda_id,
        sum(unidades * precio) AS venta,
        sum(unidades * precio) / nullif(sum(7 - dias_sin_stock), 0) AS venta_dia,
        sum(dias_sin_stock) AS dias_vacios,
        7 * count(*) AS dias
    FROM ventas
    WHERE semana >= DATE '2025-12-22'
    GROUP BY sku, tienda_id
),
familias AS (
    SELECT
        p.familia,
        p.origen,
        count(DISTINCT p.sku) AS productos,
        sum(x.venta) / 1e6 AS venta,
        0.4 * sum(x.venta_dia * x.dias_vacios) / 1e6 AS perdida,
        100.0 * sum(x.dias_vacios) / sum(x.dias) AS pct_sin_stock
    FROM por_tienda x
    JOIN productos p USING (sku)
    GROUP BY p.familia, p.origen
)
SELECT
    familia,
    origen,
    productos,
    round(venta, 1) AS venta,
    round(perdida, 1) AS perdida,
    round(pct_sin_stock, 1) AS pct_sin_stock,
    round(100 * perdida / sum(perdida) OVER (), 1) AS pct_de_la_perdida,
    round(sum(perdida) OVER (PARTITION BY familia), 1) AS perdida_familia
FROM familias
ORDER BY perdida_familia DESC, origen;
