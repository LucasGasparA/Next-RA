"""Gera as fixtures golden a partir do Python (oráculo de paridade do porte TS).

Uso: python scripts/golden/make_golden.py   (saída em back/test/golden/)
"""
import copy
import json
import re
import sys
from datetime import datetime as _real_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
import main  # noqa: E402


def _sorted_tiebreak(iterable, *, key=None, reverse=False):
    """main.py ordena origens por contagem iterando um set de str (ordem de
    empate dependente do hash). Regra explícita da fixture: empates por nome
    ascendente (codepoint). Só age em listas de str com key; resto = builtin."""
    items = list(iterable)
    if key is not None and not reverse and all(isinstance(i, str) for i in items):
        items = sorted(items)  # builtin: nome ascendente antes do sort estável
    return sorted(items, key=key, reverse=reverse)


main.sorted = _sorted_tiebreak

OUT = ROOT / "back" / "test" / "golden"
OUT.mkdir(parents=True, exist_ok=True)

NOWS = {"sep": "2026-09-20T12:00:00", "dec": "2026-12-11T09:00:00"}


def freeze(iso: str):
    fixed = _real_datetime.fromisoformat(iso)

    class FrozenDatetime(_real_datetime):
        @classmethod
        def now(cls, tz=None):
            return fixed

    main.datetime = FrozenDatetime
    return fixed


class _Counter:
    n = 0


def _det_uuid():
    _Counter.n += 1

    class U:
        hex = f"{_Counter.n:012x}"

    return U()


main.uuid.uuid4 = _det_uuid


def write_text(name: str, text: str) -> None:
    (OUT / name).write_bytes(text.encode("utf-8"))


def write_json(name: str, obj) -> None:
    def default(o):
        if isinstance(o, _real_datetime):
            return o.isoformat()
        raise TypeError(type(o))

    write_text(name, json.dumps(obj, ensure_ascii=False, indent=2, default=default))


def empty_db() -> dict:
    return {
        "tags": list(main.DEFAULT_TAGS),
        "categorias": list(main.DEFAULT_CATEGORIES),
        "responsaveis": [],
        "custom_statuses": [{"name": n, "color": c} for n, c in main.DEFAULT_CUSTOM_STATUSES],
        "complaints": {},
        "monthly_overrides": {},
    }


def build_db() -> dict:
    freeze(NOWS["sep"])
    data = json.loads((ROOT / "sample_response.json").read_text(encoding="utf-8"))["data"]
    db = main.merge_complaints(empty_db(), data, complete=True)

    known = set(main.STATUS_LABELS) | {s["name"] for s in db["custom_statuses"]}
    m1 = main.build_manual_complaint(
        {"title": "Reclamação manual com nota", "status": "FINISHED", "created": "2026-08-14",
         "score": 7.5, "solved": True, "origins": ["CSM", "Aluno"]}, known)
    m2 = main.build_manual_complaint(
        {"title": "Reclamação manual moderada", "status": "Moderada", "created": "2026-08-20"}, known)
    for m in (m1, m2):
        db["complaints"][m["id"]] = m

    ids = [c["id"] for c in data]
    db["complaints"][ids[-1]]["deactivated_at"] = "2026-09-19T08:00:00"

    tags = ["Suporte Técnico", "CSM", "Aluno", "Comercial", "Produto"]
    cats = ["Cobrança", "Suporte", "Acesso", "Produto", "Atendimento"]
    resp = ["Ana", "Bruno", "Carla", "Diego", "Eva"]
    db["categorias"] = list(cats)
    db["responsaveis"] = list(resp)
    for i, cid in enumerate(ids[:5]):
        rec = db["complaints"][cid]
        rec["tag_origem"] = [tags[i]] if i % 2 == 0 else [tags[i], tags[(i + 1) % 5]]
        rec["categoria"] = cats[i]
        rec["responsavel"] = resp[i]

    db["monthly_overrides"]["2026-08"] = {"sla": "8 dias e 5 horas"}
    return db


def assert_origin_order(md: str) -> None:
    m = re.search(r"\*\*Origem da reclamação.*?\*\*\n\n((?:- .*\n)+)", md)
    if not m:
        assert "_(nenhuma origem marcada)_" in md, "bloco de origens não encontrado"
        return
    got = []
    for ln in m.group(1).splitlines():
        mm = re.match(r"- (.*): (\d+) → (\d+)$", ln)
        got.append((-(int(mm.group(2)) + int(mm.group(3))), mm.group(1)))
    assert got == sorted(got), f"ordem de origens inválida: {got}"


def main_():
    db = build_db()
    write_json("db.json", db)
    for case, iso in NOWS.items():
        now = freeze(iso)
        d = copy.deepcopy(db)
        write_json(f"dashboard_{case}.json", main.build_dashboard_data(d, now))
        report = main.generate_coordinator_report_markdown(d, now)
        assert_origin_order(report)
        write_text(f"report_{case}.md", report)
        rows = main.filter_complaints_for_export(d, "2026-04-01", None, None, None, None)
        labels = main.combined_status_labels(d["custom_statuses"])
        write_text(f"export_{case}.csv", main.generate_complaints_csv(rows, labels))

    vals = [None, 0, 2.5, 5, 7.25, 10]
    write_json("misc.json", {
        "score_color": [{"input": v, "output": main.score_color(v)} for v in vals],
        "pct_color": [{"input": v, "output": main.pct_color(v)} for v in vals],
        "round": [{"input": v, "digits": 2, "output": round(v, 2)} for v in [3.125, 2.675, 0.5, 1.5, 12.345]],
    })


if __name__ == "__main__":
    main_()
