"""
Extracao do Yu-Gi-Oh via YGOPRODeck (https://ygoprodeck.com/api-guide/) - API aberta, sem chave.

O cardinfo.php sem filtros devolve TODAS as cartas numa chamada so (nao tem paginacao).
Regras da API:
  - 20 requisicoes por segundo; acima disso o IP fica bloqueado por 1 hora.
  - NAO fazer hotlink de imagens: baixar e hospedar por conta propria (senao o IP e bloqueado).
"""
import gzip
from datetime import datetime, timezone

import ijson

from common.http import download_gz, get_json
from common.log import log
from common.raw_writer import raw_dir, write_manifest

API = "https://db.ygoprodeck.com/api/v7"
GAME = "ygo"
MIN_CARDS = 1000  # abaixo disso a resposta esta incompleta ou e uma pagina de erro


def get_remote_version():
    """checkDBVer.php devolve a versao do banco deles. A versao da carga e 'data + versao do banco':
    1) a data (UTC) vem primeiro porque o run.py usa os 10 primeiros caracteres como data do preco;
    2) no maximo uma carga por dia se nada mudou, mas uma nova se o banco deles mudar no mesmo dia."""
    info = get_json(f"{API}/checkDBVer.php")
    if isinstance(info, list):  # a API devolve uma lista com um objeto
        info = info[0]
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    version = f"{today} v{info['database_version']}"
    return version, {
        "version": version,
        "database_version": info["database_version"],
        "last_update": info.get("last_update"),
    }


def extract(load_id: str, load_type: str, meta: dict) -> str:
    """Salva a resposta da API como veio (.json.gz) + manifest. Retorna o caminho do arquivo raw."""
    out_dir = raw_dir(GAME, load_type, load_id)
    dest = out_dir / "cardinfo.json.gz"
    download_gz(f"{API}/cardinfo.php", dest)

    # Valida aqui: se a API devolveu erro, a carga falha na extracao e nao la na bronze
    with gzip.open(dest, "rb") as f:
        total = sum(1 for _ in ijson.items(f, "data.item"))
    if total < MIN_CARDS:
        raise RuntimeError(f"ygoprodeck: so {total} cartas na resposta (esperado >= {MIN_CARDS})")
    log.info("ygoprodeck: %s cartas no arquivo", f"{total:,}")

    write_manifest(
        out_dir,
        load_id=load_id,
        game=GAME,
        load_type=load_type,
        source_url=f"{API}/cardinfo.php",
        source_version=meta["version"],
        database_version=meta["database_version"],
        database_last_update=meta["last_update"],
        cards=total,
    )
    return str(dest)
