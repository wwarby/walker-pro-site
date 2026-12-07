-- Other choices in the setups people take: progress bars, rings, the graph, units, icons. The numbers are catalogue
-- ids (assets/data/catalogue.json: progress, graphs; units 0 auto, 1 metric, 2 imperial; icons see "show").
SELECT
  json_extract(settings, '$.progress') AS progress,
  json_extract(settings, '$.ring') AS ring,
  json_extract(settings, '$.graph') AS graph,
  json_extract(settings, '$.units') AS units,
  json_extract(settings, '$.icons') AS icons,
  COUNT(DISTINCT code) AS setups
FROM events
WHERE action IN ('copy', 'link', 'share', 'phone-copy')
GROUP BY 1, 2, 3, 4, 5
ORDER BY setups DESC
LIMIT 50;
