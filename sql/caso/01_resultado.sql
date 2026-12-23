-- ¿Por qué cayó el margen si se vendió más? El puente del EBITDA de un año al otro, cuenta por cuenta.
-- Los costos vienen con signo negativo: la suma de todas las cuentas (la fila que agrega ROLLUP) es el EBITDA.
WITH anual AS (
    SELECT
        coalesce(cuenta, 'EBITDA') AS cuenta,
        sum(monto) FILTER (semana < DATE '2025-12-22') AS anterior,
        sum(monto) FILTER (semana >= DATE '2025-12-22') AS actual
    FROM resultados
    GROUP BY ROLLUP (cuenta)
)
SELECT
    cuenta,
    round(anterior, 1) AS anterior,
    round(actual, 1) AS actual,
    round(actual - anterior, 1) AS cambio,
    -- la venta es la cuenta más grande
    round(100 * anterior / max(anterior) OVER (), 2) AS pct_venta_anterior,
    round(100 * actual / max(actual) OVER (), 2) AS pct_venta_actual
FROM anual
ORDER BY list_position(
    ['Ventas', 'Costo de ventas', 'Transporte a tiendas', 'Importación y puerto', 'Centro de distribución', 'Tiendas',
     'Marketing y administración', 'EBITDA'],
    cuenta
);
