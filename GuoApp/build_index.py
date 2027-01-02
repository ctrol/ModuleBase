import argparse
import hashlib
import json
import re
import subprocess
import urllib.request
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


def resolve_ref(explicit):
    """解析用于固定模块文件地址的提交 SHA，避免 CDN 分支缓存导致校验失败。"""
    if explicit:
        return explicit
    try:
        raw = subprocess.check_output(['git', 'rev-parse', 'HEAD'], stderr=subprocess.DEVNULL)
        return raw.decode().strip()
    except Exception:
        pass
    try:
        with urllib.request.urlopen(f'https://api.github.com/repos/{REPOSITORY}/commits/{BRANCH}', timeout=15) as response:
            return json.load(response).get('sha', '')
    except Exception:
        return ''


def collect(ref):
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
            **({'ref': ref} if ref else {}),
            'sha256': {name: sha256(files[name]) for name in MODULE_FILES},
        })
    return entries


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--ref', default='', help='固定模块文件引用的提交 SHA（默认取当前 HEAD）')
    args = parser.parse_args()
    ref = resolve_ref(args.ref.strip())
    if ref:
        print(f'索引固定引用：{ref[:12]}')
    entries = collect(ref)
    payload = json.dumps({'format': 1, 'modules': entries}, ensure_ascii=False, indent=2) + '\n'
    INDEX.write_text(payload, encoding='utf-8')
    print(f'已生成索引：{len(entries)} 个模块')


if __name__ == '__main__':
    main()
