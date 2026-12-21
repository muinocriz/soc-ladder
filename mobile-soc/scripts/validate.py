#!/usr/bin/env python3
"""Validate per-chip raw/supplement JSON files, provenance rules, and bundle consistency."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VALID_TESTS = {'INT', 'FP', 'GB6', 'GB7', 'SNL'}
REQ_PROVENANCE = {'year', 'devices', 'missing', 'source', 'url', 'evidence', 'method'}


def fail(msg: str):
    print(f'[ERROR] {msg}', file=sys.stderr)
    sys.exit(1)


def check_points(points, ctx: str):
    if not isinstance(points, list) or not points:
        fail(f'{ctx}: points must be a non-empty list')
    for i, pt in enumerate(points):
        if not isinstance(pt, list) or len(pt) != 2:
            fail(f'{ctx}: point[{i}] must be [power_W, score]')
        p, s = pt
        if not (isinstance(p, (int, float)) and isinstance(s, (int, float))):
            fail(f'{ctx}: point[{i}] values must be numeric')
        if p <= 0 or s <= 0:
            fail(f'{ctx}: point[{i}] must have positive power and score, got {pt}')


def main():
    manifest = json.loads((ROOT / 'data' / 'manifest.json').read_text(encoding='utf-8'))
    versions = json.loads((ROOT / 'data' / 'versions.json').read_text(encoding='utf-8'))
    if not versions:
        fail('data/versions.json is empty')

    raw_dir = ROOT / 'data' / 'raw' / 'chips'
    supp_dir = ROOT / 'data' / 'supplement' / 'chips'
    raw_files = sorted(raw_dir.glob('*.json'))
    supp_files = sorted(supp_dir.glob('*.json'))

    if len(raw_files) != manifest['chipCount']:
        fail(f'manifest chipCount={manifest["chipCount"]} != raw file count={len(raw_files)}')

    raw_curve_total = 0
    raw_tests_by_chip = {}
    for fp in raw_files:
        doc = json.loads(fp.read_text(encoding='utf-8'))
        for key in ('slug', 'name', 'group', 'curves'):
            if key not in doc:
                fail(f'{fp.name}: missing required key {key}')
        if doc['slug'] != fp.stem:
            fail(f'{fp.name}: slug "{doc["slug"]}" != filename stem "{fp.stem}"')
        tests = set()
        for c in doc['curves']:
            if c['test'] not in VALID_TESTS:
                fail(f'{fp.name}: invalid test "{c["test"]}"')
            if c.get('meta', {}).get('thirdParty'):
                fail(f'{fp.name}: raw chip file must NEVER contain thirdParty=true curves')
            check_points(c['points'], f'{fp.name}:{c["test"]}')
            tests.add(c['test'])
            raw_curve_total += 1
        raw_tests_by_chip[doc['name']] = tests

    supp_curve_total = 0
    for fp in supp_files:
        doc = json.loads(fp.read_text(encoding='utf-8'))
        for key in ('slug', 'name', 'provenance', 'curves'):
            if key not in doc:
                fail(f'supplement/{fp.name}: missing required key {key}')
        if doc['slug'] != fp.stem:
            fail(f'supplement/{fp.name}: slug "{doc["slug"]}" != filename stem "{fp.stem}"')
        prov = doc['provenance']
        missing_prov = REQ_PROVENANCE - set(prov.keys())
        if missing_prov:
            fail(f'supplement/{fp.name}: missing provenance keys {sorted(missing_prov)}')
        if not prov['url'].startswith('https://'):
            fail(f'supplement/{fp.name}: provenance url must start with https://')
        existing_raw = raw_tests_by_chip.get(doc['name'], set())
        for c in doc['curves']:
            if c['test'] not in VALID_TESTS:
                fail(f'supplement/{fp.name}: invalid test "{c["test"]}"')
            if c['test'] in existing_raw:
                fail(f'supplement/{fp.name}: curve "{c["test"]}" duplicates existing raw measured test')
            if not c.get('meta', {}).get('thirdParty'):
                fail(f'supplement/{fp.name}: supplement curve must set meta.thirdParty=true')
            check_points(c['points'], f'supplement/{fp.name}:{c["test"]}')
            supp_curve_total += 1

    # Verify compiled bundles match source files
    raw_bundle = json.loads((ROOT / 'data' / 'bundle' / 'raw-curves.json').read_text(encoding='utf-8'))
    supp_bundle = json.loads((ROOT / 'data' / 'bundle' / 'supplement.json').read_text(encoding='utf-8'))
    if len(raw_bundle) != raw_curve_total:
        fail(f'bundle raw-curves.json count ({len(raw_bundle)}) != source ({raw_curve_total}); run scripts/build_bundle.py')
    if len(supp_bundle['curves']) != supp_curve_total:
        fail(f'bundle supplement.json count ({len(supp_bundle["curves"])}) != source ({supp_curve_total}); run scripts/build_bundle.py')
    if len(supp_bundle['meta']) != len(supp_files):
        fail(f'bundle supplement meta count ({len(supp_bundle["meta"])}) != supplement files ({len(supp_files)})')

    print(
        f'OK: {len(raw_files)} raw chips ({raw_curve_total} curves), '
        f'{len(supp_files)} supplement chips ({supp_curve_total} curves), '
        f'all schemas & bundles verified.'
    )


if __name__ == '__main__':
    main()
