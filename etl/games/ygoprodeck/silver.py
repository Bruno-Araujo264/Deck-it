"""
Silver do Yu-Gi-Oh.

No Yu-Gi-Oh a API devolve a CARTA, e cada carta tem varias IMPRESSOES (card_sets: set, codigo,
raridade). No Magic e no Pokemon uma linha da silver e uma impressao; para ficar igual, cada
impressao do Yu-Gi-Oh vira uma linha:

    external_id = <id da carta>_<codigo impresso>_<raridade>     ex.: 89631139_LOB-EN001_ultra-rare

Carta sem nenhuma impressao (ex.: so OCG) vira uma linha com external_id = id da carta.

Diferente do Pokemon, a silver le a ultima versao de CADA carta (todas as cargas) e nao so a da
carga atual: a bronze so guarda cartas que mudaram, e o upsert com hash garante que so reescreve
o que mudou de verdade.
"""
import time

from common.log import log
from common.upsert import build_upsert

G = "ygo"

# Mesma expressao nas duas pontas (silver.card e silver.card_price) para os external_id baterem
_EXT = ("CONCAT({id}, '_', {code}, '_', "
        "REGEXP_REPLACE(LOWER(IFNULL({rarity}, '')), '[^a-z0-9]+', '-'))")

# 1) Ultima versao de cada carta, entre todas as cargas
STG = """
CREATE TEMPORARY TABLE stg_card AS
SELECT b.id, b.name, b.`type`, b.frame_type, b.description, b.race, b.`attribute`, b.archetype,
       b.atk, b.`def`, b.`level`, b.scale, b.linkval, b.linkmarkers, b.typeline, b.banlist_info,
       b.ygoprodeck_url, b.card_sets, b.card_images
FROM bronze.ygoprodeck_cards b
JOIN (SELECT id, MAX(_row_id) AS _row_id
      FROM bronze.ygoprodeck_cards
      GROUP BY id) m ON m._row_id = b._row_id
"""

# 2) Uma linha por impressao, no modelo unificado. Especifico do Yu-Gi-Oh vai em attributes (JSON).
#    - set_code: prefixo do codigo impresso, em minusculas (LOB-EN001 -> lob)
#    - collector_number: o resto do codigo (LOB-EN001 -> EN001)
#    - imagens: a primeira de card_images e a arte padrao
#    - released_at fica vazio: a data do set esta em outro endpoint (cardsets.php)
STG_OUT = f"""
CREATE TEMPORARY TABLE stg_out AS
SELECT IF(cs.set_code IS NULL, CAST(c.id AS CHAR),
          {_EXT.format(id='c.id', code='cs.set_code', rarity='cs.set_rarity')}) AS external_id,
       c.name, 'en' AS lang,
       CAST(NULL AS DATE) AS released_at,
       NULLIF(cs.set_rarity, '') AS rarity,
       LOWER(SUBSTRING_INDEX(cs.set_code, '-', 1)) AS set_code,
       cs.set_name,
       SUBSTRING_INDEX(cs.set_code, '-', -1) AS collector_number,
       c.`type` AS card_type,
       NULLIF(c.description, '') AS card_text,
       JSON_UNQUOTE(JSON_EXTRACT(c.card_images, '$[0].image_url_small')) AS image_small,
       JSON_UNQUOTE(JSON_EXTRACT(c.card_images, '$[0].image_url'))       AS image_normal,
       JSON_UNQUOTE(JSON_EXTRACT(c.card_images, '$[0].image_url'))       AS image_large,
       CAST(NULL AS JSON) AS faces,
       JSON_OBJECT('card_id', c.id,
                   'type', c.`type`,
                   'frame_type', c.frame_type,
                   'race', c.race,
                   'attribute', c.`attribute`,
                   'archetype', c.archetype,
                   'atk', IF(c.atk REGEXP '^-?[0-9]+$', CAST(c.atk AS SIGNED), NULL),
                   'def', IF(c.`def` REGEXP '^-?[0-9]+$', CAST(c.`def` AS SIGNED), NULL),
                   'level', c.`level`,
                   'scale', c.scale,
                   'linkval', c.linkval,
                   'linkmarkers', c.linkmarkers,
                   'typeline', c.typeline,
                   'banlist', c.banlist_info,
                   'ygoprodeck_url', c.ygoprodeck_url,
                   'printed_code', cs.set_code,
                   'rarity_code', cs.set_rarity_code) AS attributes
FROM stg_card c
LEFT JOIN JSON_TABLE(c.card_sets, '$[*]' COLUMNS (
        set_code        VARCHAR(40)  PATH '$.set_code',
        set_name        VARCHAR(255) PATH '$.set_name',
        set_rarity      VARCHAR(100) PATH '$.set_rarity',
        set_rarity_code VARCHAR(20)  PATH '$.set_rarity_code')) cs ON TRUE
"""

CARD_COLS = ["name", "lang", "released_at", "rarity", "set_code", "set_name", "collector_number",
             "card_type", "card_text", "image_small", "image_normal", "image_large", "faces", "attributes"]

UPSERT_CARD = build_upsert(
    "silver.card",
    ["game", "external_id"] + CARD_COLS + ["row_hash", "_load_id"],
    """SELECT %s, external_id, name, lang, CAST(released_at AS DATE), rarity, set_code, set_name,
       collector_number, card_type, card_text, image_small, image_normal, image_large, faces, attributes,
       SHA2(CONCAT_WS('|', name, lang, released_at, rarity, set_code, set_name, collector_number,
                      card_type, card_text, image_small, image_normal, image_large,
                      CAST(faces AS CHAR), CAST(attributes AS CHAR)), 256),
       %s
FROM stg_out""",
    CARD_COLS + ["_load_id"],
    hash_col="row_hash",
)

# Preco por impressao (set_price, em USD), vindo da tabela de precos da carga.
# Historico: nunca atualiza (update no-op = DO NOTHING). Preco zerado = sem preco, nao entra.
INSERT_PRICE = f"""
INSERT INTO silver.card_price (game, external_id, price_date, price_type, price, _load_id)
SELECT %s,
       {_EXT.format(id='p.id', code='sp.set_code', rarity='sp.set_rarity')},
       %s, 'usd', CAST(sp.set_price AS DECIMAL(10,2)), %s
FROM bronze.ygoprodeck_prices p
JOIN JSON_TABLE(p.set_prices, '$[*]' COLUMNS (
        set_code   VARCHAR(40)  PATH '$.set_code',
        set_rarity VARCHAR(100) PATH '$.set_rarity',
        set_price  VARCHAR(20)  PATH '$.set_price')) sp
WHERE p._load_id = %s
  AND sp.set_code IS NOT NULL
  AND sp.set_price REGEXP '^[0-9]+([.][0-9]+)?$'
  AND CAST(sp.set_price AS DECIMAL(10,2)) > 0
ON DUPLICATE KEY UPDATE price = price
"""


def transform_silver(conn, load_id: str, price_date: str) -> None:
    """Bronze -> silver. NAO faz commit: quem chama commita junto com o sync_log."""
    with conn.cursor() as cur:
        cur.execute("USE silver")  # tabela temporaria precisa de um banco padrao
        cur.execute("DROP TEMPORARY TABLE IF EXISTS stg_card")
        cur.execute("DROP TEMPORARY TABLE IF EXISTS stg_out")

        t0 = time.time()
        cur.execute(STG)
        log.info("silver: staging com %s cartas (%.0fs)", f"{cur.rowcount:,}", time.time() - t0)

        t0 = time.time()
        cur.execute(STG_OUT)
        log.info("silver: %s impressoes geradas (%.0fs)", f"{cur.rowcount:,}", time.time() - t0)

        for name, sql, params in [
            ("card", UPSERT_CARD, (G, load_id)),
            ("card_price", INSERT_PRICE, (G, price_date, load_id, load_id)),
        ]:
            t0 = time.time()
            cur.execute(sql, params)
            log.info("silver: %-12s %s linhas afetadas (%.1fs)", name, f"{cur.rowcount:,}", time.time() - t0)

        cur.execute("DROP TEMPORARY TABLE IF EXISTS stg_card")
        cur.execute("DROP TEMPORARY TABLE IF EXISTS stg_out")
