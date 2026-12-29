"""Local-only Windows launch gate. Python 3.9+, no third-party packages."""
from pathlib import Path
import argparse, json, re, subprocess, sys

def check(project, engine, build_only=False):
    key = project/'Saved/Private/GoogleTiles.key'
    def require(ok, reason):
        if not ok:
            raise ValueError(reason)
    if not build_only:
        require(key.is_file() and not key.is_symlink(), 'Missing or linked Saved/Private/GoogleTiles.key')
        require(re.fullmatch(rb'[A-Za-z0-9_-]+\s*', key.read_bytes()), 'Empty or malformed GoogleTiles.key')
        def git(*args):
            return subprocess.run(['git','-C',str(project),*args],capture_output=True)
        path = 'Saved/Private/GoogleTiles.key'
        require(git('rev-parse','--is-inside-work-tree').stdout.strip()==b'true', 'Git checkout required')
        require(git('ls-files','--error-unmatch','--',path).returncode==1, 'Key tracked or Git index check failed')
        require(git('check-ignore','-q','--',path).returncode==0,'Key is not ignored by Git')
        print('PASS local key format, ignored and untracked. Online access not tested.')
    else:
        print('BUILD ONLY: key checks skipped. No game launch.')
    def descriptor(path):
        return json.loads(path.read_text(encoding='utf-8-sig'))
    ue = engine/'Engine'
    version = descriptor(ue/'Build/Build.version')
    require((version['MajorVersion'],version['MinorVersion'])==(5,4),'Expected Unreal 5.4')
    plugins = list((ue/'Plugins/Marketplace').rglob('CesiumForUnreal.uplugin'))
    require(len(plugins)==1 and not list((project/'Plugins').rglob('CesiumForUnreal.uplugin')),
            'Install exactly one Cesium plugin under Engine/Plugins/Marketplace')
    require(descriptor(plugins[0])['VersionName']=='2.12.0','Expected Cesium 2.12.0')
    require((plugins[0].parent/'Binaries/Win64/UnrealEditor-CesiumRuntime.dll').is_file(),'Missing Win64 CesiumRuntime DLL')
    desc = descriptor(project/'MyProject.uproject')
    require(desc['EngineAssociation']=='5.4' and any(p['Name']=='CesiumForUnreal' and p.get('Enabled') for p in desc['Plugins']), 'Enable Cesium in UE 5.4 project')
    require(any(m['Name']=='MyProject' and m['Type']=='Runtime' for m in desc['Modules']), 'Missing runtime module')
    src = project/'Source/MyProject'
    require(re.search(r'class\s+MYPROJECT_API\s+AGenesisStreet\s*:\s*public\s+AGameModeBase',(src/'GenesisStreet.h').read_text()) and
            'AGenesisStreet::StartPlay()' in (src/'GenesisStreet.cpp').read_text() and
            '?game=/Script/MyProject.GenesisStreet' in (project/'LaunchStreet.ps1').read_text(), 'Missing GenesisStreet source or launch override')
    print('PASS UE 5.4, Cesium 2.12.0 and GenesisStreet source. Compilation still required.')
    arg = str(engine).replace("'", "''")
    cmd = f".\\game-client-unreal\\LaunchStreet.ps1 -UE '{arg}'"
    print('1.',cmd,'-BuildOnly => MyProjectEditor builds with exit code 0')
    if not build_only:
        print('2.',cmd,'=> Genesis: waiting for tiles and ground, then ready for visual inspection')
        print('3. Inspect street, press K => evidence saved: Street500.png + Street500.json')
        print('4. python game-client-unreal/ReviewStreet.py "game-client-unreal/Saved/Genesis/<capture-id>" => credits reviewed manually')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--ue',type=Path,default=Path(r'C:\Program Files\Epic Games\UE_5.4'))
    parser.add_argument('--build-only',action='store_true')
    args=parser.parse_args()
    try:
        check(Path(__file__).resolve().parent,args.ue,args.build_only)
    except (OSError,ValueError,KeyError,TypeError) as exc:
        sys.exit(f'BLOCKED before build: {exc}')
