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
        if not any(key in raw for key in (b'spdxVersion', b'bomFormat', b'@graph')):
            continue
        try:
            data = json.loads(raw)
        except (ValueError, UnicodeError):
            continue
        if not isinstance(data, dict):
            continue
        if str(data.get('spdxVersion', '')).startswith('SPDX-') and isinstance(data.get('packages'), list):
            fmt, count = 'SPDX', len(data['packages'])
        elif str(data.get('@context', '')).startswith('https://spdx.org/rdf/3.') and isinstance(data.get('@graph'), list):
            components = []
            for pkg in data['@graph']:
                if pkg.get('type') != 'software_Package' or not pkg.get('name'):
                    continue
                component = {'type': 'library', 'name': pkg['name'],
                             'version': pkg.get('software_packageVersion', '')}
                for ref in pkg.get('externalIdentifier', []):
                    if ref.get('externalIdentifierType') == 'packageUrl':
                        component['purl'] = ref['identifier']
                        break
                components.append(component)
            fmt, count = 'SPDX 3 (normalized)', len(components)
            raw = json.dumps({'bomFormat': 'CycloneDX', 'specVersion': '1.5',
                              'version': 1, 'components': components}).encode()
        elif data.get('bomFormat') == 'CycloneDX' and isinstance(data.get('components'), list):
            fmt, count = 'CycloneDX', len(data['components'])
        else:
            continue
        index = len(docs)
        (out / f'bom-{index}.json').write_bytes(raw)
        docs.append(dict(path=item.name, format=fmt, entries=count))
while sys.stdin.buffer.read(1024**2):
    pass
(out / 'embedded.json').write_text(json.dumps(docs))
print('Embedded inventories:', len(docs))

