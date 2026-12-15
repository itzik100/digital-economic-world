'use strict';
// No system settings, admin prompts or CLI network requests in this test.
const {strict:assert} = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {power,diagnosis} = require('../game-client-unreal/CoastMac.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'Coast power '));
try {
  let value=12, plugged=true;
  const writes=[];
  const io={
    custom:()=> 'Battery Power:\n displaysleep 3\n sleep 1\nAC Power:\n Sleep On Power Button 1\n disksleep 10\n sleep    '+value+'\n displaysleep 5\n',
    mains:()=>plugged,
    apply:v=>{writes.push(v);value=v;}
  };
  const run=action=>power(action,io,root);
  assert.match(run('power-status'),/12 min/);
  assert.match(run('power-on'),/AC IDLE SLEEP OFF \| AC POWER/);
  plugged=false;
  assert.match(run('power-on'),/ON BATTERY/);
  assert.deepEqual(writes,[0]);
  value=9;
  assert.throws(()=>run('power-off'),/outside Genesis/);
  assert.equal(value,9);
  value=0;
  assert.match(run('power-off'),/RESTORED.*12 min/);
  assert.deepEqual(writes,[0,12]);
  value=0;
  run('power-on');
  assert.match(run('power-off'),/No Genesis change/);
  assert.deepEqual(writes,[0,12]);
  assert.throws(()=>power('power-on',{custom:()=> 'Battery Power:\n sleep 1\n'},root),/Cannot read/);
  value=17;
  assert.throws(()=>power('power-on',{...io,apply:()=>{}},root),/Could not verify/);
  assert.match(run('power-on'),/AC IDLE SLEEP OFF/);
  assert.match(run('power-off'),/17 min/);
  const write=(file,s)=>fs.writeFileSync(path.join(root,file),s);
  write('status','CODEX FAILED | exit: 1 | see agent.log\n');
  write('agent.log','private: details\nERROR: 401 Unauthorized secret sample');
  write('build.log','COAST STOP: UE 5.8 editor lacks the x86_64 slice.\n');
  assert.equal(diagnosis(root),'UE 5.8 | EDITOR ARCHITECTURE MISMATCH\nCodex | exit 1 | log hint: AUTHENTICATION');
  write('agent.log','Error: You hit your usage limit. More private text.');
  write('build.log','COAST BUILD OK (UE 5.8)\n');
  assert.equal(diagnosis(root),'UE 5.8 | BUILD OK\nCodex | exit 1 | log hint: USAGE LIMIT');
  write('agent.log','unknown variant `max`\nERROR: model_not_in_accessible_catalog');
  assert.match(diagnosis(root),/MODEL CATALOG INCOMPATIBLE.*MODEL AVAILABILITY/s);
  write('agent.log','x'.repeat(135000)+'\nUnknown private failure');
  assert.match(diagnosis(root),/UNCLASSIFIED$/);
  assert(!diagnosis(root).includes('private'));
  console.log('COAST POWER AND DIAGNOSTICS TESTS OK');
} finally {
  fs.rmSync(root,{recursive:true,force:true});
}
