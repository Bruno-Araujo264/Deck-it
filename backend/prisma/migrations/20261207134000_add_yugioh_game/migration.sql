INSERT INTO `games` (`slug`, `name`, `source_api`)
SELECT
    'ygo',
    'Yu-Gi-Oh!',
    JSON_ARRAY('https://db.ygoprodeck.com/api/v7/cardinfo.php')
WHERE NOT EXISTS (
    SELECT 1
    FROM `games`
    WHERE `slug` = 'ygo'
);
