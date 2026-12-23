-- Layouts, as the watch draws them, by how many different setups use each
SELECT layout, COUNT(DISTINCT code) AS setups, COUNT(*) AS events
FROM events
WHERE action IN ('copy', 'link', 'share', 'phone-copy')
GROUP BY layout
ORDER BY setups DESC;
