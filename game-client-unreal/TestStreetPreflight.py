from pathlib import Path
import tempfile, subprocess, shutil, unittest, sys

class Gate(unittest.TestCase):
    def test_matrix(self):
        for case,expected in [('valid','PASS'),('absent','Missing or linked'),('empty','Empty'),('unignored','not ignored'),('tracked','tracked or'),('plugin','Expected Cesium'),('mode','Missing GenesisStreet'),('build','BUILD ONLY'),('dll','Missing Win64')]:
            with self.subTest(case=case),tempfile.TemporaryDirectory() as tmp:
                src=Path(__file__).resolve().parent
                root=Path(tmp)
                subprocess.run(['git','init','-q',tmp],check=True)
                for file in ['StreetPreflight.py','MyProject.uproject','LaunchStreet.ps1','Source/MyProject/GenesisStreet.h','Source/MyProject/GenesisStreet.cpp']:
                    (root/file).parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(src/file,root/file)
                if case=='mode':
                    (root/'Source/MyProject/GenesisStreet.h').write_text('')
                def write(path,content):
                    dest=root/path
                    dest.parent.mkdir(parents=True,exist_ok=True)
                    dest.write_text(content)
                write('.gitignore','!*.key' if case=='unignored' else 'Saved/')
                key='Saved/Private/GoogleTiles.key'
                if case not in ('absent','build'):
                    write(key,'  ' if case=='empty' else 'SyntheticOnly')
                if case=='tracked':
                    subprocess.run(['git','-C',tmp,'add','-f',key],check=True)
                write('Engine/Build/Build.version','{"MajorVersion":5,"MinorVersion":4}')
                plugin='Engine/Plugins/Marketplace/Cesium/'
                write(plugin+'CesiumForUnreal.uplugin','{"VersionName":"bad"}' if case=='plugin' else '{"VersionName":"2.12.0"}')
                if case!='dll':
                    write(plugin+'Binaries/Win64/UnrealEditor-CesiumRuntime.dll','fixture')
                result=subprocess.run([sys.executable,str(root/'StreetPreflight.py'),'--ue',tmp]+(['--build-only'] if case=='build' else []),capture_output=True,text=True)
                output=result.stdout+result.stderr
                self.assertIn(expected,output)
                self.assertNotIn('SyntheticOnly',output)
                self.assertEqual(result.returncode==0,case in ('valid','build'))
if __name__=='__main__':
    unittest.main()
