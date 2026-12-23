-- How people take their code, per day (UTC): copy, link, share, send on the setup page; open, phone-copy on the
-- code page. "send" then "open" shows the QR code and phone link being used.
SELECT substr(at, 1, 10) AS day, action, COUNT(*) AS events, COUNT(DISTINCT code) AS setups
FROM events
GROUP BY day, action
ORDER BY day DESC, events DESC;
