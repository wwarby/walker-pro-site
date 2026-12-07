-- Fields by place on the screen (top, s1..s13, t6..t9, bottom), most picked first in each place
SELECT f.key AS place, f.value AS field, COUNT(DISTINCT e.code) AS setups
FROM events e, json_each(e.fields) f
WHERE e.action IN ('copy', 'link', 'share', 'phone-copy')
GROUP BY f.key, f.value
ORDER BY f.key, setups DESC;
