"""Shared strict selection for source and semantic command entry points."""
import argparse
import json
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def selection():
    parser = argparse.ArgumentParser(add_help=False)
    parser.add_argument('--building', default='B03')
    parser.add_argument('--floor', default='GF')
    parser.add_argument('--regenerate', action='store_true')
    parser.add_argument('--metadata-only', action='store_true')
    args = parser.parse_args()
    if args.building != 'B03' or args.floor not in ('GF', '01', '02'):
        parser.error(f'Unsupported source/semantic selection: {args.building}/{args.floor}')
    return args


def drawings_root():
    """The client's drawings and everything extracted from them live outside this repository (docs/PRIVATE_DRAWINGS.md)."""
    configured = os.environ.get('WAYFINDING_DRAWINGS_DIR')
    if not configured:
        raise SystemExit('This step needs the client drawings, which are not in this repository. Set WAYFINDING_DRAWINGS_DIR '
                         'to the private folder that holds them. See docs/PRIVATE_DRAWINGS.md.')
    root = Path(configured).resolve()
    if not root.is_dir():
        raise SystemExit(f'WAYFINDING_DRAWINGS_DIR is not a folder: {root}. See docs/PRIVATE_DRAWINGS.md.')
    if root == ROOT or ROOT in root.parents:
        raise SystemExit(f'WAYFINDING_DRAWINGS_DIR must be outside this repository: {root}. See docs/PRIVATE_DRAWINGS.md.')
    return root


def source_file(path):
    """A file of this repository, or the private file with the same relative name."""
    local = ROOT / path
    if local.exists():
        return local
    private = drawings_root() / path
    if not private.exists():
        raise SystemExit(f'Client drawing file not found: {private}. See docs/PRIVATE_DRAWINGS.md.')
    return private


def publish_map(floor_id):
    """Copy the one derived file the app needs back into the repository, and count the evidence ids.

    The counts keep the paths editor's list of evidence references complete without the drawing.
    """
    private = drawings_root() / f'maps/B03/{floor_id}'
    public = ROOT / f'maps/B03/{floor_id}'
    public.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(private / 'master.svg', public / 'master.svg')
    counts = {}
    for path in sorted((private / 'source').glob('[0-9]*.json')):
        source = json.loads(path.read_text(encoding='utf8'))
        for kind, width in (('path', 5), ('text', 4)):
            ids = [item['id'] for item in source[kind + 's']]
            assert ids == [f"{source['sourceId']}-{kind}-{n:0{width}}" for n in range(len(ids))], f'Evidence ids are not a plain sequence: {path}'
        counts[source['sourceId']] = {'paths': len(source['paths']), 'texts': len(source['texts'])}
    write_json(public / 'evidence-index.json', {'schemaVersion': 1, 'sources': counts})


def read_json(path):
    return json.loads(source_file(path).read_text(encoding='utf8'))


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf8', newline='\n')
