-- ¿Las tiendas lejanas pasan más tiempo con la góndola vacía? Días sin stock de cada tienda en el último año contra lo que
-- demora reponerla, y la recta que mejor los une.
WITH quiebre AS (
    SELECT
        tienda_id,
        100.0 * sum(dias_sin_stock) / (7 * count(*)) AS pct_sin_stock
    FROM ventas
    WHERE semana >= DATE '2025-12-22'
    GROUP BY tienda_id
)
SELECT
    t.tienda,
    t.zona,
    t.dias_entrega,
    round(q.pct_sin_stock, 2) AS pct_sin_stock,
    round(regr_slope(q.pct_sin_stock, t.dias_entrega) OVER (), 3) AS puntos_por_dia,
    round(regr_intercept(q.pct_sin_stock, t.dias_entrega) OVER (), 3) AS punto_de_partida,
    round(regr_r2(q.pct_sin_stock, t.dias_entrega) OVER (), 3) AS r2
FROM tiendas t
JOIN quiebre q USING (tienda_id)
ORDER BY t.dias_entrega DESC, t.tienda;
