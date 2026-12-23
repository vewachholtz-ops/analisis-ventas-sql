-- ¿Por qué subió tanto el transporte? El cambio separado en tres: más camiones, viajes más largos y tarifas más caras.
-- Primero cambia la cantidad de viajes, después el largo y al final el precio; los tres suman el cambio completo.
WITH anual AS (
    SELECT
        CASE WHEN fecha < DATE '2025-12-22' THEN 'anterior' ELSE 'actual' END AS anio,
        sum(camiones) AS viajes,
        sum(camiones * km) AS km,
        sum(costo) / 1e6 AS costo
    FROM despachos
    GROUP BY anio
),
lado AS (
    SELECT
        any_value(viajes) FILTER (anio = 'anterior') AS viajes_0,
        any_value(viajes) FILTER (anio = 'actual') AS viajes_1,
        any_value(km) FILTER (anio = 'anterior') AS km_0,
        any_value(km) FILTER (anio = 'actual') AS km_1,
        any_value(costo) FILTER (anio = 'anterior') AS costo_0,
        any_value(costo) FILTER (anio = 'actual') AS costo_1
    FROM anual
)
SELECT 'Más camiones' AS causa, round(viajes_0) AS antes, round(viajes_1) AS ahora, 'viajes al año' AS unidad,
    round(costo_0 * (viajes_1 / viajes_0 - 1), 1) AS efecto
FROM lado
UNION ALL
SELECT 'Viajes más largos', round(km_0 / viajes_0), round(km_1 / viajes_1), 'km por viaje',
    round(costo_0 * (viajes_1 / viajes_0) * ((km_1 / viajes_1) / (km_0 / viajes_0) - 1), 1)
FROM lado
UNION ALL
SELECT 'Kilómetro más caro', round(1e6 * costo_0 / km_0), round(1e6 * costo_1 / km_1), '$ por km',
    round(costo_1 - costo_0 * km_1 / km_0, 1)
FROM lado;
