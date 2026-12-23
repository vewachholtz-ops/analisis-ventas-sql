-- ¿Quien está más lejos guarda más stock? Los días de venta que tiene cada zona en sus tiendas, contra los días que demora
-- reponerla.
WITH semanal AS (
    SELECT
        v.semana,
        t.zona,
        sum(v.stock * p.costo) AS stock,
        sum(v.unidades * p.costo) / 7 AS costo_dia
    FROM ventas v
    JOIN tiendas t USING (tienda_id)
    JOIN productos p USING (sku)
    WHERE v.semana >= DATE '2025-12-22'
    GROUP BY v.semana, t.zona
),
entrega AS (
    SELECT zona, avg(dias_entrega) AS dias_entrega, max(-km) AS orden, count(*) AS tiendas
    FROM tiendas
    GROUP BY zona
),
quiebre AS (
    SELECT t.zona, 100.0 * sum(v.dias_sin_stock) / (7 * count(*)) AS pct_sin_stock
    FROM ventas v
    JOIN tiendas t USING (tienda_id)
    WHERE v.semana >= DATE '2025-12-22'
    GROUP BY t.zona
)
SELECT
    s.zona,
    e.tiendas,
    round(e.dias_entrega, 1) AS dias_entrega,
    round(sum(s.stock) / sum(s.costo_dia), 1) AS dias_de_stock,
    round(sum(s.stock) / sum(s.costo_dia) - e.dias_entrega, 1) AS colchon,
    round(q.pct_sin_stock, 1) AS pct_sin_stock
FROM semanal s
JOIN entrega e USING (zona)
JOIN quiebre q USING (zona)
GROUP BY s.zona, e.tiendas, e.dias_entrega, q.pct_sin_stock
ORDER BY e.dias_entrega DESC;
