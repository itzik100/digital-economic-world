'use strict';
// Exercise the exact pinned CLI and flags without sending prompts or using a ChatGPT account.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const client=require('../game-client-unreal/CoastCodex.cjs');
assert.deepEqual(client.candidates({models:[{slug:'gpt-5.5'}, {slug:'gpt-6.2-sol',visibility:'hide'}, {slug:'gpt-6.3-astra',visibility:'list'}]}),['gpt-6.3-astra']);
assert.deepEqual(client.candidates([]),['gpt-6.2-sol','gpt-6.3-astra']);
if (process.env.COAST_CLI_SMOKE==='1') {
  client.install();
  const run=args=>execFileSync(client.cli(),args,{encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000});
  const help=run(['-a','never','exec','--help']);
  assert(help.includes('--sandbox') && help.includes('--output-last-message'));
  for(const mode of ['read-only','workspace-write']) {
    const flags=client.args(help.includes('--ignore-user-config'),mode,'gpt-6.2-sol');
    assert.match(run([...flags,'--ephemeral','--help']),/Usage/i);
  }
  const raw=JSON.parse(run(['debug','models','--bundled']));
  assert(Array.isArray(raw.models || raw));
  if (process.platform==='darwin') {
    const bridge=require('../game-client-unreal/CoastBridge.cjs');
    const gh=bridge.installGh(process.env.HOME);
    assert.match(execFileSync(gh,['--version'],{encoding:'utf8'}), /gh version 2\.107\.0/);
    console.log(run(['sandbox','--help']).slice(0,1500));
    const out=run(['sandbox','-c','sandbox_mode="workspace-write"','-c','sandbox_workspace_write.network_access=false','--','/bin/sh','Tests/run.sh']);
    assert.match(out,/120 Hz/);
    console.log('GENESIS MAC SANDBOX AND GH OK');
  }
  console.log('COAST CODEX CLI SMOKE OK');
}
