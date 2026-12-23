#!/usr/bin/env python3
"""Validate per-chip raw/supplement JSON files, provenance rules, and bundle consistency."""
import json
import math
from calibration import calibrate_points, describe_method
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
    raw_by_id = {}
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
            if c['id'] in raw_by_id:
                fail(f'{fp.name}: duplicate raw curve ID {c["id"]}')
            raw_by_id[c['id']] = (doc['name'], c)
            tests.add(c['test'])
            raw_curve_total += 1
        raw_tests_by_chip[doc['name']] = tests

    supp_curve_total = 0
    expected_supp_curves = {}
    expected_supp_meta = {}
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
        expected_supp_meta[doc['name']] = prov
        for c in doc['curves']:
            if c['test'] not in VALID_TESTS:
                fail(f'supplement/{fp.name}: invalid test "{c["test"]}"')
            if c['test'] in existing_raw:
                fail(f'supplement/{fp.name}: curve "{c["test"]}" duplicates existing raw measured test')
            if not c.get('meta', {}).get('thirdParty'):
                fail(f'supplement/{fp.name}: supplement curve must set meta.thirdParty=true')
            check_points(c['points'], f'supplement/{fp.name}:{c["test"]}')
            meta = c['meta']
            cal = meta.get('calibration')
            ctx = f'supplement/{fp.name}:{c["id"]}'
            if meta.get('estimated') is not True or not isinstance(cal, dict):
                fail(f'{ctx}: missing explicit estimate/calibration metadata')
            donor = raw_by_id.get(cal.get('donorCurveId'))
            if not donor or donor[0] != cal.get('donor') or donor[1]['test'] != cal.get('donorTest'):
                fail(f'{ctx}: donor curve provenance mismatch')
            for key in ('powerScale', 'scoreScale', 'powerClip'):
                val = cal.get(key)
                if type(val) not in (int, float) or not math.isfinite(val) or val <= 0:
                    fail(f'{ctx}: invalid calibration {key}')
            if cal['powerClip'] > 1:
                fail(f'{ctx}: powerClip exceeds donor range')
            expected = calibrate_points(donor[1]['points'], cal['powerScale'], cal['scoreScale'], cal['powerClip'])
            if c['points'] != expected:
                fail(f'{ctx}: points do not match donor and calibration coefficients')
            if c['id'] in expected_supp_curves:
                fail(f'{ctx}: duplicate estimated curve ID')
            expected_supp_curves[c['id']] = {**c, 'name': doc['name']}
            supp_curve_total += 1
        if prov['method'] != describe_method(doc['curves']):
            fail(f'supplement/{fp.name}: displayed method does not match calibration coefficients')

    # Verify compiled bundles match source files
    raw_bundle = json.loads((ROOT / 'data' / 'bundle' / 'raw-curves.json').read_text(encoding='utf-8'))
    supp_bundle = json.loads((ROOT / 'data' / 'bundle' / 'supplement.json').read_text(encoding='utf-8'))
    if len(raw_bundle) != raw_curve_total:
        fail(f'bundle raw-curves.json count ({len(raw_bundle)}) != source ({raw_curve_total}); run scripts/build_bundle.py')
    if len(supp_bundle['curves']) != supp_curve_total:
        fail(f'bundle supplement.json count ({len(supp_bundle["curves"])}) != source ({supp_curve_total}); run scripts/build_bundle.py')
    if len(supp_bundle['meta']) != len(supp_files):
        fail(f'bundle supplement meta count ({len(supp_bundle["meta"])}) != supplement files ({len(supp_files)})')

    if supp_bundle['meta'] != expected_supp_meta or {c['id']: c for c in supp_bundle['curves']} != expected_supp_curves:
        fail('supplement bundle content differs from source; run scripts/build_bundle.py')

    print(
        f'OK: {len(raw_files)} raw chips ({raw_curve_total} curves), '
        f'{len(supp_files)} supplement chips ({supp_curve_total} curves), '
        f'provenance, calibration points and bundle consistency verified (not independent accuracy).'
    )


if __name__ == '__main__':
    main()
