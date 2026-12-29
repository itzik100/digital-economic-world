"""Offline source contracts only. No SDK, secret or service required."""
from pathlib import Path
import json, math, unittest
root = Path(__file__).resolve().parent
cpp = (root/'Source/MyProject/GenesisStreet.cpp').read_text()
launch = (root/'LaunchStreet.ps1').read_text()

class Street(unittest.TestCase):
    def test_module(self):
        project = json.loads((root/'MyProject.uproject').read_text())
        self.assertEqual(project['EngineAssociation'], '5.4')
        self.assertIn('CesiumForUnreal', [p['Name'] for p in project['Plugins'] if p['Enabled']])
        self.assertEqual(project['Modules'][0]['Name'], 'MyProject')
        self.assertIn('CesiumRuntime', (root/'Source/MyProject/MyProject.Build.cs').read_text())
        self.assertIn('?game=/Script/MyProject.GenesisStreet', launch)
        self.assertIn('AGenesisStreet::StartPlay', cpp)
    def test_local_key(self):
        self.assertIn('game-client-unreal/Saved/', (root.parent/'.gitignore').read_text())
        self.assertIn('Saved/Private/GoogleTiles.key', (root/'StreetPreflight.py').read_text())
        self.assertLess(launch.index('StreetPreflight.py'), launch.index('& $build'))
        self.assertLess(cpp.index('if (!bValid)'),cpp.index('SpawnActorDeferred'))
        self.assertIn('?key=") + Key', cpp)
        self.assertNotIn('key=', launch)
        self.assertNotIn('GoogleTiles.key',launch.split('& $editor')[-1])
    def test_capture(self):
        self.assertIn('ShowCreditsOnScreen = true',cpp)
        self.assertIn('Z + 240.0',cpp)
        self.assertIn('FVector(0,0,25000), FRotator(-90,0,0), 90.0',cpp)
        self.assertAlmostEqual(2*250*math.tan(math.radians(45)),500)
        self.assertLess(cpp.index('LineTraceSingleByChannel'),cpp.index('RequestScreenshot('))
        self.assertIn('Street500.png"), true, false',cpp)

if __name__ == '__main__':
    unittest.main()
