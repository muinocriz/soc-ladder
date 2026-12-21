#!/usr/bin/env python3
"""Split monolithic SoC-Ranking.html + supplement.json into Git-friendly per-chip JSON files."""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC = Path('/home/antigravity/upload/0f8312bb-f70d-4e80-a507-dc195533a305/SoC-Ranking.html')

SLUG_MAP = {
    '骁龙': 'snapdragon',
    '天玑': 'dimensity',
    '麒麟': 'kirin',
    '玄戒': 'xring',
}


def make_slug(name: str, name_en: str = '') -> str:
    base = (name_en or name).strip()
    for zh, en in SLUG_MAP.items():
        base = base.replace(zh, en)
    base = base.replace('+', '-plus')
    slug = re.sub(r'[^a-zA-Z0-9]+', '-', base).strip('-').lower()
    return slug or 'chip'


def dump_pretty_compact_points(obj) -> str:
    """Pretty-print JSON with indent=2, keeping [x, y] numeric pairs on single lines for clean git diffs."""
    raw = json.dumps(obj, ensure_ascii=False, indent=2)
    return re.sub(
        r'\[\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?),\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\s*\]',
        r'[\1, \2]',
        raw,
    ) + '\n'


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_SRC
    supp_src = Path(sys.argv[2]) if len(sys.argv) > 2 else (ROOT / 'supplement.json')

    html = src.read_text(encoding='utf-8')
    raw_curves, _ = json.JSONDecoder().raw_decode(html[html.index('const data=') + 11:])
    versions, _ = json.JSONDecoder().raw_decode(html[html.index('const versions=') + 15:])
    supplement = json.loads(supp_src.read_text(encoding='utf-8'))

    raw_dir = ROOT / 'data' / 'raw' / 'chips'
    supp_dir = ROOT / 'data' / 'supplement' / 'chips'
    raw_dir.mkdir(parents=True, exist_ok=True)
    supp_dir.mkdir(parents=True, exist_ok=True)

    # 1. Write versions.json
    (ROOT / 'data' / 'versions.json').write_text(
        json.dumps(versions, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )

    # 2. Group raw curves by chip
    by_chip = defaultdict(list)
    chip_order = []
    for item in raw_curves:
        n = item['name']
        if n not in by_chip:
            chip_order.append(n)
        by_chip[n].append(item)

    slug_of = {}
    used_slugs = set()
    manifest_chips = []

    for n in chip_order:
        items = by_chip[n]
        first = items[0]
        slug = make_slug(n, first.get('name_en', ''))
        if slug in used_slugs:
            idx = 2
            while f'{slug}-{idx}' in used_slugs:
                idx += 1
            slug = f'{slug}-{idx}'
        used_slugs.add(slug)
        slug_of[n] = slug

        chip_doc = {
            'slug': slug,
            'name': n,
            'name_en': first.get('name_en', ''),
            'group': first['group'],
            'color': first.get('color', '#888888'),
            'curves': [
                {
                    'id': c['id'],
                    'test': c['test'],
                    'meta': c['meta'],
                    'points': c['points'],
                }
                for c in items
            ],
        }
        out_path = raw_dir / f'{slug}.json'
        out_path.write_text(dump_pretty_compact_points(chip_doc), encoding='utf-8')

        raw_tests = sorted({c['test'] for c in items})
        has_supp = n in supplement.get('meta', {})
        supp_curves_for_chip = [c for c in supplement.get('curves', []) if c['name'] == n]
        supp_tests = sorted({c['test'] for c in supp_curves_for_chip})

        manifest_chips.append({
            'slug': slug,
            'name': n,
            'name_en': first.get('name_en', ''),
            'group': first['group'],
            'color': first.get('color', '#888888'),
            'rawTests': raw_tests,
            'supplementTests': supp_tests,
            'rawFile': f'data/raw/chips/{slug}.json',
            'supplementFile': f'data/supplement/chips/{slug}.json' if has_supp else None,
        })

    # 3. Write per-chip supplement files
    for n, meta in supplement.get('meta', {}).items():
        slug = slug_of.get(n, make_slug(n))
        curves = [
            {
                'id': c.get('id') or f"supp-{slug}-{c['test'].lower()}-{idx}",
                'test': c['test'],
                'meta': c['meta'],
                'points': c['points'],
            }
            for idx, c in enumerate(
                c for c in supplement.get('curves', []) if c['name'] == n
            )
        ]
        supp_doc = {
            'slug': slug,
            'name': n,
            'provenance': meta,
            'curves': curves,
        }
        (supp_dir / f'{slug}.json').write_text(
            dump_pretty_compact_points(supp_doc), encoding='utf-8'
        )

    # 4. Write manifest.json
    manifest = {
        'schemaVersion': 1,
        'referenceChip': '骁龙 8 Gen2',
        'chipCount': len(manifest_chips),
        'rawCurveCount': len(raw_curves),
        'supplementChipCount': len(supplement.get('meta', {})),
        'supplementCurveCount': len(supplement.get('curves', [])),
        'chips': manifest_chips,
    }
    (ROOT / 'data' / 'manifest.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    print(
        f'Split complete: {len(manifest_chips)} raw chip files, '
        f'{len(supplement.get("meta", {}))} supplement chip files.'
    )


if __name__ == '__main__':
    main()
