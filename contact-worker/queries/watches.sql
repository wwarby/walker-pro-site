-- Watches people make setups for ('' = the code page opened with no watch in the link)
SELECT device AS watch, COUNT(DISTINCT code) AS setups, COUNT(*) AS events
FROM events
GROUP BY device
ORDER BY setups DESC;
