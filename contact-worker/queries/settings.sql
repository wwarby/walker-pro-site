-- Other choices in the setups people take: progress bars, rings, the graph, units, and what each place shows beside
-- its value. Progress, ring and graph are catalogue ids (assets/data/catalogue.json: progress, graphs); units 0 auto,
-- 1 metric, 2 imperial. labels holds 2 bits per place s1, s2, ... (s1 lowest; catalogue "show": 0 auto, 1 icon,
-- 2 label, 3 both), so 0 means every place on auto; the second query splits it per place shown.
SELECT
  json_extract(settings, '$.progress') AS progress,
  json_extract(settings, '$.ring') AS ring,
  json_extract(settings, '$.graph') AS graph,
  json_extract(settings, '$.units') AS units,
  COALESCE(json_extract(settings, '$.labels'), 0) AS labels,
  COUNT(DISTINCT code) AS setups
FROM events
WHERE action IN ('copy', 'link', 'share', 'phone-copy')
GROUP BY 1, 2, 3, 4, 5
ORDER BY setups DESC
LIMIT 50;

-- What each place shows beside its value, across setups: only places the setup's layout shows on its watch, each
-- setup once (a small place counts when either of its two fields is set). A code from before the labels setting has
-- none, which the watch reads as every place on auto.
WITH shown AS (
  SELECT DISTINCT e.code, CAST(substr(f.key, 2) AS INTEGER) AS n,
    COALESCE(json_extract(e.settings, '$.labels'), 0) AS labels
  FROM events e, json_each(e.fields) f
  WHERE e.action IN ('copy', 'link', 'share', 'phone-copy') AND f.key GLOB '[st][0-9]*'
)
SELECT 's' || n AS place,
  CASE (labels >> (2 * (n - 1))) & 3 WHEN 0 THEN 'auto' WHEN 1 THEN 'icon' WHEN 2 THEN 'label' ELSE 'both' END AS shows,
  COUNT(*) AS setups
FROM shown
GROUP BY n, shows
ORDER BY n, setups DESC;
