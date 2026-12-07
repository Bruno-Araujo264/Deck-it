"""
Bronze do Yu-Gi-Oh: duas tabelas.

  bronze.ygoprodeck_cards   a carta como vem da API, SEM os campos de preco
  bronze.ygoprodeck_prices  so os precos (uma linha por carta por carga)

Por que separar: o preco muda todo dia. Se ele ficasse dentro do JSON da carta, o hash mudaria
todo dia e todas as cartas voltariam para a bronze a cada carga. Assim, so entram na bronze as
cartas que mudaram de verdade; o preco do dia vai sempre na tabela de precos.
(A raw continua com o arquivo original completo.)
"""
import gzip
import hashlib
import json

import ijson

from common.bronze_loader import reload_batches

CARDS_TABLE = "bronze.ygoprodeck_cards"
PRICES_TABLE = "bronze.ygoprodeck_prices"

# coluna da bronze -> campo da API
SCALARS = {
    "id": "id",
    "name": "name",
    "type": "type",
    "human_readable_card_type": "humanReadableCardType",
    "frame_type": "frameType",
    "description": "desc",
    "pend_desc": "pend_desc",
    "monster_desc": "monster_desc",
    "race": "race",
    "attribute": "attribute",
    "archetype": "archetype",
    "atk": "atk",
    "def": "def",
    "level": "level",
    "scale": "scale",
    "linkval": "linkval",
    "ygoprodeck_url": "ygoprodeck_url",
}
JSONS = ["typeline", "linkmarkers", "card_sets", "card_images", "banlist_info"]
CARD_COLUMNS = ["_load_id", "_source_file", "_row_hash"] + list(SCALARS) + JSONS + ["payload"]
PRICE_COLUMNS = ["_load_id", "_source_file", "id", "card_prices", "set_prices"]


def _dump(v):
    return None if v is None else json.dumps(v, ensure_ascii=False)


def _cards(path):
    with gzip.open(path, "rb") as f:
        yield from ijson.items(f, "data.item", use_float=True)


def _split(card: dict):
    """Separa a parte estavel da carta (vai para o hash) dos precos (que mudam todo dia).
    Os precos sao card_prices (por carta) e set_price (dentro de cada impressao em card_sets)."""
    sets = card.get("card_sets") or []
    stable = {k: v for k, v in card.items() if k != "card_prices"}
    if card.get("card_sets") is not None:
        stable["card_sets"] = [{k: v for k, v in s.items() if k != "set_price"} for s in sets]
    prices = {
        "card_prices": card.get("card_prices"),
        "set_prices": [
            {"set_code": s.get("set_code"), "set_rarity": s.get("set_rarity"), "set_price": s.get("set_price")}
            for s in sets
        ] or None,
    }
    return stable, prices


def _existing(conn, load_id: str) -> set:
    """Versoes ja gravadas em OUTRAS cargas. Exclui a propria carga: numa retomada, as linhas dela
    serao apagadas e regravadas, entao nao podem contar como 'ja existentes'."""
    with conn.cursor() as cur:
        cur.execute(f"SELECT id, _row_hash FROM {CARDS_TABLE} WHERE _load_id <> %s", (load_id,))
        return {(r["id"], r["_row_hash"]) for r in cur.fetchall()}


def _card_rows(path, load_id, skip: set):
    for card in _cards(path):
        stable, _ = _split(card)
        payload = json.dumps(stable, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
        h = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        if (card["id"], h) in skip:
            continue  # incremental: carta identica a uma versao ja existente na bronze
        yield (
            [load_id, path, h]
            + [stable.get(api_field) for api_field in SCALARS.values()]
            + [_dump(stable.get(c)) for c in JSONS]
            + [payload]
        )


def _price_rows(path, load_id):
    for card in _cards(path):
        _, prices = _split(card)
        yield [load_id, path, card["id"], _dump(prices["card_prices"]), _dump(prices["set_prices"])]


def load_bronze(conn, load_id: str, load_type: str, raw_path: str) -> int:
    skip = _existing(conn, load_id) if load_type == "incremental" else set()
    n = reload_batches(conn, CARDS_TABLE, CARD_COLUMNS, _card_rows(raw_path, load_id, skip), load_id)
    reload_batches(conn, PRICES_TABLE, PRICE_COLUMNS, _price_rows(raw_path, load_id), load_id)
    return n  # cartas novas/alteradas; os precos sao sempre todos
