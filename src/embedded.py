"""Read regular JSON documents from docker export without extracting image paths."""
import json
import pathlib
import sys
import tarfile

out = pathlib.Path('result')
docs = []
with tarfile.open(fileobj=sys.stdin.buffer, mode='r|*') as archive:
    for item in archive:
        if not item.isfile() or not item.name.lower().endswith(('.json', '.spdx', '.cdx', '.sbom')):
            continue
        if item.size > 64 * 1024**2:
            raise ValueError('JSON exceeds inventory limit')
        raw = archive.extractfile(item).read()
        if b'spdxVersion' not in raw and b'bomFormat' not in raw:
            continue
        try:
            data = json.loads(raw)
        except (ValueError, UnicodeError):
            continue
        if not isinstance(data, dict):
            continue
        if str(data.get('spdxVersion', '')).startswith('SPDX-') and isinstance(data.get('packages'), list):
            fmt, count = 'SPDX', len(data['packages'])
        elif data.get('bomFormat') == 'CycloneDX' and isinstance(data.get('components'), list):
            fmt, count = 'CycloneDX', len(data['components'])
        else:
            continue
        index = len(docs)
        (out / f'bom-{index}.json').write_bytes(raw)
        docs.append(dict(path=item.name, format=fmt, entries=count))
sys.stdin.buffer.read(1)
while sys.stdin.buffer.read(1024**2):
    pass
(out / 'embedded.json').write_text(json.dumps(docs))
print('Embedded inventories:', len(docs))
