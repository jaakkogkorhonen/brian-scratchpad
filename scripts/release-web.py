"""Build and optionally publish one verified Scratchpad browser prerelease."""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
import tempfile
import zipfile


def run(*cmd, cwd=None, env=None):
    sp.run(cmd, check=True, cwd=cwd, env=env)


def git(*args):
    return sp.check_output(['git', *args], text=True).strip()


def build(src, target, version, revision, env):
    target.mkdir()
    run('node', 'scripts/build-web.mjs', target/'app', cwd=src, env=env)
    for name in ('serve-web.mjs', 'serve-chromeos.mjs'):
        shutil.copyfile(src/'scripts'/name, target/name)
    shutil.copyfile(src/'docs/polut/julkaisu.md', target/'README.md')
    shutil.copyfile(src/'CHANGELOG.md', target/'CHANGELOG.md')
    (target/'VERSION').write_text(f'{version}\n{revision}\n')
    package = target.with_suffix('.zip')
    with zipfile.ZipFile(package, 'w') as archive:
        for path in sorted(target.rglob('*')):
            if path.is_symlink():
                raise ValueError(path)
            if path.is_file():
                info = zipfile.ZipInfo(path.relative_to(target).as_posix())
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                archive.writestr(info, path.read_bytes())
    return package


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('version')
    parser.add_argument('output', type=Path)
    parser.add_argument('--publish', action='store_true')
    args = parser.parse_args()
    version = args.version
    if not re.fullmatch(r'v\d+\.\d+\.\d+-rc\.\d+', version):
        parser.error('Expected vX.Y.Z-rc.N')
    root = Path(__file__).resolve().parents[1]
    out = args.output.resolve()
    os.chdir(root)
    if root in out.parents or root == out or out.exists() or git('status','--porcelain'):
        parser.error('Use a clean checkout and a new output directory outside it')
    revision = git('rev-parse','HEAD')
    env = {k:v for k,v in os.environ.items() if not k.startswith(('SCRATCHPAD_', 'TEST_BRAIN_'))}
    env['SCRATCHPAD_RELEASE_VERSION'] = version
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        src = base/'source'
        run('git','archive','--format=zip','-o',base/'source.zip',revision)
        with zipfile.ZipFile(base/'source.zip') as archive:
            archive.extractall(src)
            for info in archive.infolist():
                if not info.is_dir() and info.external_attr >> 16 & 0o111:
                    (src/info.filename).chmod(0o755)
        if not (src/'CHANGELOG.md').read_text().startswith('# '+version+'\n'):
            parser.error('First changelog entry must match version')
        for command in [['go','test','-count=1','./...'],['go','vet','./...'],['node','--test'],
                        [sys.executable,'-B','-m','unittest','discover','-s','tests']]:
            run(*command,cwd=src,env=env)
        first = build(src,base/'first',version,revision,env)
        second = build(src,base/'second',version,revision,env)
        if first.read_bytes()!=second.read_bytes():
            raise RuntimeError('Builds differ')
        out.mkdir()
        name = f'Scratchpad-web-{version}.zip'
        shutil.copyfile(first,out/name)
        for file in ['README.md','CHANGELOG.md','VERSION']:
            shutil.copyfile(base/'first'/file,out/file)
        sums = ''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name+'\n' for p in sorted(out.iterdir()))
        (out/'SHA256SUMS').write_text(sums)
        print(sums)
        if args.publish:
            if git('ls-remote','origin','refs/heads/main').split()[0]!=revision:
                parser.error('Push this revision to main first')
            run('gh','release','create',version,'--target',revision,'--prerelease',
                '--title','Scratchpad Web '+version,'--notes-file',out/'CHANGELOG.md',*sorted(out.iterdir()))


if __name__ == '__main__':
    main()
