-- Page languages and visitor countries of the setups people take
SELECT lang, country, COUNT(DISTINCT code) AS setups
FROM events
GROUP BY lang, country
ORDER BY setups DESC;
