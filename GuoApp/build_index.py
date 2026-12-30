import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / 'source'
INDEX = ROOT / 'index.json'
REPOSITORY = 'ctrol/ModuleBase'
BRANCH = 'main'
PATH_PREFIX = 'GuoApp/source'
MODULE_FILES = ('manifest.json', 'main.js')
ID_PATTERN = re.compile(r'^[a-z0-9][a-z0-9_-]{0,31}$')
VERSION_PATTERN = re.compile(r'^\d+\.\d+\.\d+$')


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def collect():
    entries = []
    for directory in sorted(SOURCE.iterdir()):
        if not directory.is_dir():
            continue
        module_id = directory.name
        if not ID_PATTERN.match(module_id):
            raise SystemExit(f'模块标识无效：{directory}')
        files = {}
        for name in MODULE_FILES:
            path = directory / name
            if not path.is_file():
                raise SystemExit(f'模块 {module_id} 缺少 {name}')
            files[name] = path.read_bytes()
        manifest = json.loads(files['manifest.json'].decode('utf-8'))
        if manifest.get('id') != module_id:
            raise SystemExit(f'模块 {module_id} 的清单 ID 不一致')
        version = str(manifest.get('version', ''))
        if not VERSION_PATTERN.match(version):
            raise SystemExit(f'模块 {module_id} 版本号无效：{version}')
        api = int(manifest.get('api', 1))
        if api < 1:
            raise SystemExit(f'模块 {module_id} 接口版本无效')
        entries.append({
            'id': module_id,
            'name': manifest.get('name', module_id),
            'version': version,
            'description': manifest.get('description', ''),
            'api': api,
            'adult': bool(manifest.get('adult', False)),
            'repo': REPOSITORY,
            'tag': BRANCH,
            'path': f'{PATH_PREFIX}/{module_id}',
            'sha256': {name: sha256(files[name]) for name in MODULE_FILES},
        })
    return entries


def main():
    entries = collect()
    payload = json.dumps({'format': 1, 'modules': entries}, ensure_ascii=False, indent=2) + '\n'
    INDEX.write_text(payload, encoding='utf-8')
    print(f'已生成索引：{len(entries)} 个模块')


if __name__ == '__main__':
    main()
