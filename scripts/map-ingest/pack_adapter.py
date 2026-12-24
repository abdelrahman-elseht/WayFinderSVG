"""Copy a hash-verified evidence pack, preserving its vectors and coordinates.

The adapter has no two-sheet assumption: seamX can be null and its source list
comes from alignment.json. Packs and full output are private (docs/PRIVATE_DRAWINGS.md);
only master.svg and the evidence counts return to the repository.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from floor_context import ROOT, drawings_root, publish_map, read_json, write_json


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_pack(cfg):
    pack = drawings_root() / cfg['sourcePack']
    if cfg['floorId'] == '02':
        pack = Path(os.environ.get('B03_SECOND_FLOOR_PACK', pack))
    manifest = read_json(pack / 'manifest.json')
    for name, expected in manifest['files'].items():
        if cfg['floorId'] == '02':
            if name == 'master-upright.svg' and not (pack / name).exists():
                continue  # Absent alternate orientation, never a runtime input.
            if Path(name).suffix in ('.md', '.json', '.svg', '.py'):
                assert hashlib.sha256((pack / name).read_bytes().replace(b'\r\n', b'\n')).hexdigest() == expected, name
                continue
        assert digest(pack / name) == expected, f'Accepted pack drift: {name}'
    align = read_json(pack / 'alignment.json')
    if cfg['floorId'] == '02':
        assert align['sourceCount'] == 1 and not align['mergePerformed']
        align.update(viewBox=align['masterViewBox'], calibration=align['metricCalibration'],
                     sourceHashes={align['sheetId']: align['sourceSha256']},
                     sources=[dict(id=align['sheetId'], file=align['sourceFile'],
                                   planCrop=align['sourcePlanCrop'], displayToMaster=align['displayToMaster'])])
    assert align['buildingId'] == cfg['buildingId'] and align['floorId'] == cfg['floorId']
    assert align['viewBox'] == cfg['viewBox'] and align.get('seamX') == cfg.get('seamX')
    assert align['sourceHashes'] == cfg['sourceHashes']
    for source in align['sources']:
        assert digest(pack / 'source/pdfs' / source['file']) == cfg['sourceHashes'][source['id']]
    assert align['calibration']['metersPerUnit'] is None
    schedule = read_json(pack / 'source/room-schedule.json')['rows']
    assert [r['code'] for r in schedule] == [f"{cfg['schedulePrefix']}-{n:02}" for n in range(1, cfg['scheduleCount'] + 1)]
    svg = ET.parse(pack / 'master.svg')
    assert [float(v) for v in svg.getroot().attrib['viewBox'].split()] == cfg['viewBox']
    assert len(svg.findall('.//{http://www.w3.org/2000/svg}path')) == cfg['vectorPathCount']
    assert not svg.findall('.//{http://www.w3.org/2000/svg}image')
    return pack, align, manifest


def ingest(floor_id):
    cfg = read_json(f'scripts/map-ingest/floors/{floor_id}.json')
    pack, align, accepted = check_pack(cfg)
    if floor_id == '02':
        align['viewBox'] = cfg['displayViewBox']
        align['displayOutline'] = cfg['displayOutline']
    out = drawings_root() / cfg['output']
    names = ['master.svg', 'alignment.json', 'validation.json', 'source/room-schedule.json']
    names += [f"source/{s['id']}.json" for s in align['sources']]
    names += [p.relative_to(pack).as_posix() for p in sorted((pack / 'inspection').glob('*.png'))]
    for name in names:
        destination = out / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        if floor_id == '02' and name == 'alignment.json':
            write_json(destination, align)
        elif floor_id == '02' and name == 'master.svg':
            svg = (pack / name).read_text(encoding='utf-8')
            bounds = ' '.join(map(str, align['viewBox']))
            points = ' '.join(','.join(map(str, p)) for p in align['displayOutline'])
            svg = svg.replace('viewBox="0 0 2100 1840"', f'viewBox="{bounds}"', 1)
            anchor = '<g transform="matrix('
            svg = svg.replace(anchor, f'<defs><clipPath id="floorOutline"><polygon points="{points}"/></clipPath></defs>\n'
                              f'<g clip-path="url(#floorOutline)">{anchor}', 1)
            destination.write_bytes(svg.replace('</svg>', '</g></svg>', 1).encode('utf-8'))
        elif floor_id == '02' and name == 'inspection/master.png':
            image = Image.open(pack / name).convert('RGB')
            sx, sy = image.width / cfg['viewBox'][2], image.height / cfg['viewBox'][3]
            mask = Image.new('L', image.size)
            ImageDraw.Draw(mask).polygon([(x*sx, y*sy) for x,y in align['displayOutline']], fill=255)
            x, y, width, height = align['viewBox']
            Image.composite(image, Image.new('RGB', image.size, 'white'), mask).crop(
                (round(x*sx), round(y*sy), round((x+width)*sx), round((y+height)*sy))).save(destination)
        elif floor_id == '02' and destination.suffix in ('.json', '.svg'):
            destination.write_bytes((pack / name).read_bytes().replace(b'\r\n', b'\n'))
        else:
            shutil.copyfile(pack / name, destination)
    write_json(out / 'manifest.json', dict(schemaVersion=1, buildingId=cfg['buildingId'], floorId=floor_id,
        generator='scripts/map-ingest/pack_adapter.py', sourcePack=cfg['sourcePack'],
        acceptedPackManifestSha256=digest(pack / 'manifest.json'),
        sourceFiles={s['id']: f"{cfg['sourcePack']}/source/pdfs/{s['file']}" for s in align['sources']},
        files={name: digest(out / name) for name in names}))
    publish_map(floor_id)
    print(f'INGESTED {cfg["buildingId"]}/{floor_id}: {len(names)} exact accepted-pack artifacts')


def verify(floor_id):
    cfg = read_json(f'scripts/map-ingest/floors/{floor_id}.json')
    pack, _, accepted = check_pack(cfg)
    # A rebuild runs in the pack's own frame. Compare every manifest entry,
    # including inspection PNGs and unchanged originals, on both runs.
    local = ROOT / '.venv-source-01' / ('Scripts/python.exe' if sys.platform == 'win32' else 'bin/python')
    command = json.loads(os.environ.get('SOURCE_PACK_REBUILD_COMMAND', 'null')) or [str(local) if local.exists() else sys.executable]
    assert isinstance(command, list) and command and all(isinstance(arg, str) and arg for arg in command)
    for _ in range(2 if 'rebuildScript' in cfg else 0):
        with tempfile.TemporaryDirectory(prefix='b03-01-source-') as temporary:
            rebuilt = Path(temporary) / pack.name
            shutil.copytree(pack, rebuilt)
            subprocess.run([*command, '-X', 'utf8', 'scripts/map-ingest/rebuild_pack.py', cfg['rebuildScript'], str(rebuilt)], cwd=ROOT, check=True)
            assert read_json(rebuilt / 'manifest.json') == accepted, 'Source rebuild differs from accepted inventory'
            for name, expected in accepted['files'].items():
                assert digest(rebuilt / name) == expected, f'Source rebuild drift: {name}'
        check_pack(cfg)
    ingest(floor_id)
    first = read_json(cfg['output'] + '/manifest.json')
    ingest(floor_id)
    assert first == read_json(cfg['output'] + '/manifest.json'), 'Runtime source adapter is not deterministic'
    print(f'VERIFIED {cfg["buildingId"]}/{floor_id}: accepted pack hashes and two identical adapters')
