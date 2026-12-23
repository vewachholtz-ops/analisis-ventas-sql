-- ¿Qué pasó cuando se detuvo San Antonio? Semana a semana, los días sin stock de lo importado y de lo nacional, y los
-- contenedores que salieron del puerto. El bloqueo fue del 28 de octubre al 6 de noviembre de 2026.
WITH quiebre AS (
    SELECT
        v.semana,
        100.0 * sum(v.dias_sin_stock) FILTER (p.origen = 'importado') / (7 * count(*) FILTER (p.origen = 'importado')) AS importado,
        100.0 * sum(v.dias_sin_stock) FILTER (p.origen = 'nacional') / (7 * count(*) FILTER (p.origen = 'nacional')) AS nacional
    FROM ventas v
    JOIN productos p USING (sku)
    GROUP BY v.semana
),
puerto AS (
    SELECT
        date_trunc('week', fecha)::DATE AS semana,
        sum(contenedores) AS contenedores,
        max(dias_en_puerto) AS dias_en_puerto
    FROM contenedores
    GROUP BY 1
)
SELECT
    q.semana,
    round(q.importado, 2) AS sin_stock_importado,
    round(q.nacional, 2) AS sin_stock_nacional,
    round(coalesce(p.contenedores, 0), 1) AS contenedores,
    coalesce(p.dias_en_puerto, 0) AS dias_en_puerto,
    q.semana + 6 >= DATE '2026-10-28' AND q.semana <= DATE '2026-11-06' AS bloqueo
FROM quiebre q
LEFT JOIN puerto p USING (semana)
WHERE q.semana BETWEEN DATE '2026-08-31' AND DATE '2026-12-14'
ORDER BY q.semana;
