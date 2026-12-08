#!/usr/bin/env python3
"""Build the XPI from the pinned Zotero commit or a local Zotero checkout."""

import argparse
import hashlib
import json
import re
import subprocess
import zipfile
from pathlib import Path
from tempfile import TemporaryDirectory


UPSTREAM_REPOSITORY = 'https://github.com/zotero/zotero'
# Zotero 11.0-beta.4 includes the field-qualified Quick Search parser.
DEFAULT_COMMIT = '045d5204410f1abfd80910e1cd0aa92dceec741b'
ROOT = Path(__file__).resolve().parent


def build(upstream, ref):
    git = ['git', '-C', str(upstream)]
    commit = subprocess.check_output(
        [*git, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}'],
        text=True,
    ).strip()

    def read(path):
        return subprocess.check_output([*git, 'show', f'{commit}:{path}'])

    parser_source = read('chrome/content/zotero/xpcom/searchQuery.js')
    if (b'GNU Affero General Public License' not in parser_source
            or b'Zotero.SearchQuery =' not in parser_source):
        raise SystemExit('Unexpected parser source; review before building.')

    locale = read('chrome/locale/en-US/zotero/zotero.ftl').decode('utf-8')
    words = dict(re.findall(r'^(search-query-keyword-[\w-]+)\s*=\s*([^\r\n]+)$', locale, re.M))
    if not words:
        raise SystemExit('Missing upstream query localization entries')

    for path in ('COPYING', 'COPYING.txt', 'LICENSE', 'LICENSE.txt'):
        try:
            license_text = read(path)
        except subprocess.CalledProcessError:
            continue
        if b'AFFERO GENERAL PUBLIC LICENSE' in license_text.upper():
            break
    else:
        raise SystemExit('Could not locate upstream AGPL license file; review checkout.')

    provenance = {
        'repository': UPSTREAM_REPOSITORY,
        'commit': commit,
        'parser_sha256': hashlib.sha256(parser_source).hexdigest(),
    }
    output = ROOT / 'dist' / 'zotero-query-backport.xpi'
    output.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(prefix='.build-', dir=output.parent) as staging:
        staged_output = Path(staging) / output.name
        with zipfile.ZipFile(staged_output, 'w', zipfile.ZIP_DEFLATED) as archive:
            for file in (ROOT / 'addon').glob('*'):
                archive.write(file, file.name)
            archive.writestr('searchQuery.js', parser_source)
            archive.writestr('query-locale.js', 'Object.assign(words, ' + json.dumps(words) + ');\n')
            archive.writestr('COPYING', license_text)
            archive.writestr('UPSTREAM.json', json.dumps(provenance, indent=2))
            for path in ('README.md', 'build.py', 'tests/integration.test.cjs'):
                archive.write(ROOT / path, path)
        staged_output.replace(output)

    print(output)
    print('Upstream commit:', commit)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('upstream', nargs='?', type=Path, help='Existing local Zotero checkout')
    parser.add_argument('--ref', help='Local Git ref (default: HEAD), or full commit SHA when fetching')
    args = parser.parse_args()

    try:
        if args.upstream is not None:
            build(args.upstream, args.ref or 'HEAD')
            return

        commit = DEFAULT_COMMIT if args.ref is None else args.ref
        if not re.fullmatch(r'[0-9a-fA-F]{40}', commit):
            parser.error('--ref requires a full 40-character commit SHA when fetching')
        commit = commit.lower()

        with TemporaryDirectory(prefix='zotero-upstream-') as upstream:
            git = ['git', '-C', upstream]
            subprocess.run([*git, 'init', '--quiet'], check=True)
            subprocess.run([*git, 'fetch', '--depth=1', UPSTREAM_REPOSITORY + '.git', commit], check=True)
            build(upstream, commit)
    except OSError as error:
        parser.exit(1, f'Build failed: {error}\n')
    except subprocess.CalledProcessError as error:
        parser.exit(1, f'Git exited with status {error.returncode}.\n')


if __name__ == '__main__':
    main()
