-- Most-picked fields: how many different setups show each field (any place on the screen).
-- COUNT(DISTINCT code) counts each setup once, however often it was copied or sent.
SELECT f.value AS field, COUNT(DISTINCT e.code) AS setups, COUNT(DISTINCT e.id) AS events
FROM events e, json_each(e.fields) f
WHERE e.action IN ('copy', 'link', 'share', 'phone-copy')
GROUP BY f.value
ORDER BY setups DESC;
