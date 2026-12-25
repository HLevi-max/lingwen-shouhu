"""Local handoff. No publishing, no binaries or per-machine configuration."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

project = Path(__file__).resolve().parents[1]
base = project.parent
evidence = project / 'artifacts'
dist = project / 'dist'
files = {}


def add(path):
    assert path.is_file(), path
    files[path.relative_to(base).as_posix()] = path


for entry in ('启动灵纹守护战.cmd', '灵纹守护战-快速上手.txt', '打开展厅.py', 'offline.py'):
    add(base / entry)
for file in project.iterdir():
    if file.is_file() and file.suffix.lower() in {'.js', '.md', '.json', '.txt', '.css', '.html', '.png', '.ttf', '.svg'}:
        add(file)
add(project / '.gitignore')
for directory in ['dist', 'assets', 'src', 'vendor', 'target-src', 'scripts', 'art', 'yaji']:
    for file in (project / directory).rglob('*'):
        if file.is_file() and '__pycache__' not in file.parts:
            add(file)
for path in dist.rglob('*'):
    if path.is_file():
        assert path.read_bytes() == (project / path.relative_to(dist)).read_bytes(), path
assert (dist / 'index.html').read_bytes() == (dist / 'ar.html').read_bytes()
for name in ['spirits', 'spirits-dist']:
    folder = evidence / name
    result = folder / 'report.json'
    report = json.loads(result.read_text(encoding='utf8'))
    assert report.get('success') and not report['errors'] and report['newTabs'] == 0, result
    assert report['formalFinish']['stats']['wins'] == 6
    assert len(report['formalFinish']['medals']) == 8
    assert report['mainFlow']['cameraCount'] == 1
    assert not report['mainFlow']['navigation'] and not report['mainFlow']['openCount']
    add(result)
    for shot in report['shots']:
        add(folder / (shot + '.png'))
    add(folder / 'collection-card.png')
for name in ['desktop-camera.json', '验收总览.png']:
    add(evidence / name)
for name in ('unit balance balance-dist build spirits spirits-dist immersive test-dist reg reg-dist hotspots hotspots-dist '
             'browser narration narration-dist awakening launch links links-dist').split():
    log = evidence / (name + '.log')
    assert log.stat().st_size > 0 and 'AssertionError' not in log.read_text(encoding='utf8')
    add(log)
products = json.loads((project / 'assets/products.json').read_text(encoding='utf8'))
cards = base / '灵纹守护战-五张唤醒卡.zip'
with ZipFile(cards, 'w', compression=ZIP_DEFLATED, compresslevel=3) as out:
    for p in products[1:6]:
        out.write(project / 'target-src' / (p['id'] + '.png'), p['id'] + '-' + p['name'] + '.png')
with ZipFile(cards) as archive:
    assert len(archive.namelist()) == 5 and archive.testzip() is None
add(cards)
manifest = base / '灵纹守护战-文件清单.txt'
manifest.write_text('赣博寻珍 · 灵纹守护战\n解压后双击 启动灵纹守护战.cmd\n阅读 gan-ar/HANDOFF-README.md 可查阅映射、公式、存档与实测结果。\n'
                    '以下为包内随附文件和字节数，清单自身除外。\n\n' +
                    ''.join(f'{file.stat().st_size:>10}    {name}\n' for name, file in sorted(files.items())), encoding='utf-8-sig')
add(manifest)
bundle = base / '灵纹守护战-完整源码与验收.zip'
with ZipFile(bundle, 'w', compression=ZIP_DEFLATED, compresslevel=5) as out:
    for name, file in sorted(files.items()):
        out.write(file, name)
with ZipFile(bundle) as archive:
    assert set(archive.namelist()) == set(files)
    assert archive.testzip() is None
    for name in ['gan-ar/index.html','gan-ar/ar.html','gan-ar/dist/index.html','gan-ar/dist/ar.html']:
        assert archive.read(name) == (project / 'ar.html').read_bytes()
    print('Verified', bundle.name, len(files), 'files,', bundle.stat().st_size, 'bytes')
    print('Verified', cards.name, '5 images,', cards.stat().st_size, 'bytes')
