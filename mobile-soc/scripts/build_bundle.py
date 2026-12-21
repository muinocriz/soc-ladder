#!/usr/bin/env python3
"""Compile Git-friendly per-chip JSON files into fast static runtime bundles.

Outputs:
  - data/bundle/raw-curves.json  (flat array of raw Geekerwan curves)
  - data/bundle/supplement.json  ({ meta, curves } for third-party calibrated data)
  - data/manifest.json           (refreshed chip index)
"""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def build_bundles() -> tuple[list, dict, dict]:
    manifest_path = ROOT / 'data' / 'manifest.json'
    raw_dir = ROOT / 'data' / 'raw' / 'chips'
    supp_dir = ROOT / 'data' / 'supplement' / 'chips'
    bundle_dir = ROOT / 'data' / 'bundle'
    bundle_dir.mkdir(parents=True, exist_ok=True)

    # Preserve existing chip display order from manifest.json when available, then append any new files
    ordered_slugs = []
    if manifest_path.exists():
        prev = json.loads(manifest_path.read_text(encoding='utf-8'))
        for item in prev.get('chips', []):
            if (raw_dir / f"{item['slug']}.json").exists():
                ordered_slugs.append(item['slug'])
    for p in sorted(raw_dir.glob('*.json')):
        if p.stem not in ordered_slugs:
            ordered_slugs.append(p.stem)

    raw_curves = []
    manifest_chips = []
    supp_files_by_slug = {p.stem: p for p in sorted(supp_dir.glob('*.json'))}

    supp_meta = {}
    supp_curves = []

    for slug in ordered_slugs:
        chip = json.loads((raw_dir / f'{slug}.json').read_text(encoding='utf-8'))
        for c in chip['curves']:
            raw_curves.append({
                'id': c['id'],
                'name': chip['name'],
                'name_en': chip.get('name_en', ''),
                'group': chip['group'],
                'color': chip.get('color', '#888888'),
                'meta': c['meta'],
                'points': c['points'],
                'test': c['test'],
            })

        supp_tests = []
        supp_file = None
        if slug in supp_files_by_slug:
            sdoc = json.loads(supp_files_by_slug[slug].read_text(encoding='utf-8'))
            supp_meta[sdoc['name']] = sdoc['provenance']
            supp_tests = sorted({c['test'] for c in sdoc['curves']})
            supp_file = f'data/supplement/chips/{slug}.json'
            for c in sdoc['curves']:
                supp_curves.append({
                    'id': c['id'],
                    'name': sdoc['name'],
                    'test': c['test'],
                    'meta': c['meta'],
                    'points': c['points'],
                })

        manifest_chips.append({
            'slug': slug,
            'name': chip['name'],
            'name_en': chip.get('name_en', ''),
            'group': chip['group'],
            'color': chip.get('color', '#888888'),
            'rawTests': sorted({c['test'] for c in chip['curves']}),
            'supplementTests': supp_tests,
            'rawFile': f'data/raw/chips/{slug}.json',
            'supplementFile': supp_file,
        })

    supplement_bundle = {'meta': supp_meta, 'curves': supp_curves}
    manifest = {
        'schemaVersion': 1,
        'referenceChip': '骁龙 8 Gen2',
        'chipCount': len(manifest_chips),
        'rawCurveCount': len(raw_curves),
        'supplementChipCount': len(supp_meta),
        'supplementCurveCount': len(supp_curves),
        'chips': manifest_chips,
    }

    (bundle_dir / 'raw-curves.json').write_text(
        json.dumps(raw_curves, ensure_ascii=False, separators=(',', ':')),
        encoding='utf-8',
    )
    (bundle_dir / 'supplement.json').write_text(
        json.dumps(supplement_bundle, ensure_ascii=False, separators=(',', ':')),
        encoding='utf-8',
    )
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
    print(
        f'Bundled {len(manifest_chips)} chips: '
        f'{len(raw_curves)} raw curves -> data/bundle/raw-curves.json, '
        f'{len(supp_curves)} supplement curves ({len(supp_meta)} chips) -> data/bundle/supplement.json'
    )
    return raw_curves, supplement_bundle, manifest


def main():
    parser = argparse.ArgumentParser(description='Build static JSON bundles for GitHub Pages.')
    parser.parse_args()
    build_bundles()


if __name__ == '__main__':
    main()
