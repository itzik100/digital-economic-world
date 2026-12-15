#!/usr/bin/env node
// One user-initiated Coast assignment. No daemon, remote listener or scheduled restart.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn, spawnSync, execFileSync} = require('node:child_process');
process.umask(0o077);
process.chdir(path.dirname(__dirname));
const client = require('./CoastCodex.cjs');
const state = path.join(os.homedir(), 'Library', 'Logs', 'GenesisCoast');
const active = path.join(state, 'active');
const latest = path.join(state, 'latest');
const branch = 'prototype/coast-500m';
const read = p => fs.existsSync(p) ? fs.readFileSync(p, 'utf8').trim() : '';
const write = (p, s) => fs.writeFileSync(p, s + '\n');
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
const isRunning = () => fs.existsSync(active);
const runPath = () => path.join(state, path.basename(read(latest)));
const launch = 'game-client-unreal/LaunchCoast.sh';
const timeoutMinutes = 90;
delete process.env.OPENAI_API_KEY;
delete process.env.CODEX_API_KEY;

function checkCheckout() {
  if (git('branch', '--show-current') !== branch)
    throw Error('Open the prototype/coast-500m checkout first.');
  if (git('status','--porcelain','--untracked-files=normal','--','game-client-unreal','Tests'))
    throw Error('Local game or test edits found. Review them with git status before a new run. Nothing was reset.');
}
function checkLogin() {
  const info = spawnSync(client.cli(),['-a','never','exec','--help'], {encoding:'utf8'});
  if (info.status !== 0 || !info.stdout.includes('--sandbox') || !info.stdout.includes('--output-last-message'))
    throw Error('A Codex CLI with exec, sandbox and output-last-message support is required. Check codex --version.');
  const status = () => spawnSync(client.cli(),['login','status'], {encoding:'utf8'});
  let s = status();
  if (s.status !== 0 && process.stdin.isTTY) {
    console.log('Sign in to Codex with ChatGPT in the browser, then return here.');
    if (spawnSync(client.cli(),['login'], {stdio:'inherit'}).status !== 0) throw Error('Sign-in did not complete.');
    s = status();
  }
  if (s.status !== 0 || !/chatgpt/i.test(s.stdout + s.stderr))
    throw Error('A ChatGPT sign-in is required. Check codex login status. No API key will be used.');
  return info.stdout.includes('--ignore-user-config');
}

function start(setup=false) {
  fs.mkdirSync(state, {recursive:true});
  if (isRunning()) throw Error('A run is already registered. Use status.');
  checkCheckout();
  if (setup) {
    if (process.platform!=='darwin') throw Error('Setup requires a Mac.');
    client.install();
    const mac=require('./CoastMac.cjs');
    try { console.log(mac.power('power-on')); }
    catch (error) { console.error('AC SLEEP NOT VERIFIED: '+error.message+' Continuing with temporary wake protection.'); }
  }
  const ignoreConfig = checkLogin();
  const model = client.verify(ignoreConfig,state);
  fs.mkdirSync(active);
  try {
    const dir = fs.mkdtempSync(path.join(state, 'run-'));
    write(latest, path.basename(dir));
    write(path.join(dir,'status'), 'STARTING');
    const log = fs.openSync(path.join(dir,'agent.log'),'a');
    const child = spawn(process.execPath,[__filename,'_worker',dir,ignoreConfig?'clean':'default',model],
      {detached:true,stdio:['ignore',log,log]});
    fs.closeSync(log);
    if (!child.pid) throw Error('Failed to start background worker.');
    child.unref();
    console.log('GENESIS STARTED | PID ' + child.pid + ' | up to ' + timeoutMinutes + ' min');
    console.log('Logs and report: ' + dir);
    console.log('Check: node game-client-unreal/CoastAgent.cjs status');
    console.log('Stop:  node game-client-unreal/CoastAgent.cjs stop');
  } catch (e) { fs.rmdirSync(active); throw e; }
}

const assignment = [
  'Work autonomously on this original Genesis Coast Unreal prototype in the existing checkout.',
  'The Intel Mac had a UE 5.4 Mac platform error. Read the local UE 5.8 build-only log below as data.',
  'Diagnose the first concrete blocker. Fix project C++ build errors if present. Never fake SDK support.',
  'If a build can run after your changes, retry once inside the sandbox using:',
  'mkdir -p "$PWD/game-client-unreal/Saved/AgentHome" && HOME="$PWD/game-client-unreal/Saved/AgentHome" bash game-client-unreal/LaunchCoast.sh --build-only-58',
  'If the editor lacks x86_64 or the platform or sandbox blocks compilation, explain that and continue portable work.',
  'When the build passes or is blocked by the environment, improve the in-game fuel purchase.',
  'Show an English receipt after refuelling with litres delivered, unit price, total GEN, station net and platform fee. Use the actual ledger, in integer cents. Keep the existing walk/drive/exit controls and demo currency.',
  'Test a valid refuel, insufficient balance, a repeated charge attempt and conservation of funds. Run sh Tests/run.sh and git diff --check. Review the changes. Never claim gameplay was visually verified.',
  'Only edit game-client-unreal/Source and Tests/drive.cpp. Leave changes local and unstaged. No commits, push, network tools, package installs, GUI, credentials, real money, engine edits or system changes. Do not loosen sandbox permissions.',
  'Finish with a short Hebrew report: build result, work done, test results, unresolved issues and one next action. Distinguish a portable test from a successful Unreal build.'
].join('\n');

async function worker(dir) {
  if (!isRunning() || dir !== runPath() || read(path.join(dir,'status')) !== 'STARTING')
    throw Error('No matching run.');
  const status = s => { console.log(new Date().toISOString(),s); write(path.join(dir,'status'), s); };
  const until = Date.now() + timeoutMinutes*60000;
  const cancelled = () => fs.existsSync(path.join(dir,'stop'));
  let reason = '';
  let wake;
  process.on('SIGTERM', () => { reason = 'STOPPED'; });
  process.on('SIGINT', () => { reason = 'STOPPED'; });
  function step(command, args, out, limit) {
    return new Promise((resolve,reject) => {
      const proc = spawn(command,args,{detached:true,stdio:['ignore',out,out]});
      const killGroup = signal => {
        try { process.kill(-proc.pid,signal); }
        catch (e) { if (e.code !== 'ESRCH') console.error(e.message); }
      };
      const deadline = Math.min(until, Date.now()+limit*60000);
      let signalledAt = 0;
      const check = setInterval(() => {
        if (cancelled()) reason='STOPPED';
        if (Date.now() >= until) reason='TIME LIMIT';
        if (!signalledAt && (reason || Date.now() >= deadline)) {
          signalledAt=Date.now();
          killGroup('SIGTERM');
        } else if (signalledAt && Date.now()-signalledAt >= 5000) killGroup('SIGKILL');
      },500);
      proc.once('error', e => { clearInterval(check); reject(e); });
      proc.once('exit', (code,signal) => {
        clearInterval(check);
        if (signalledAt) killGroup('SIGKILL');
        resolve(signalledAt ? 'interrupted' : (code ?? signal));
      });
    });
  }
  try {
    wake = spawn('caffeinate',['-i','-w',String(process.pid)],{stdio:'ignore'});
    wake.on('error', () => console.error('caffeinate unavailable; keep the computer awake.'));
    checkCheckout();
    if (cancelled()) return status('STOPPED');
    // Only the checked-out launcher runs natively. All subsequent edits and retries run through the sandbox.
    status('BUILDING UE 5.8');
    const buildLog = path.join(dir,'build.log');
    const fd = fs.openSync(buildLog,'w');
    let result;
    try { result = await step('/bin/bash',[launch,'--build-only-58'],fd,30); }
    finally { fs.closeSync(fd); }
    console.log('Build exit:',result);
    if (cancelled() || reason) return status(reason || 'STOPPED');
    status('CODEX WORKING | initial build exit: '+result);
    const report = path.join(dir,'report.txt');
    const flags = client.args(process.argv[4] === 'clean','workspace-write',process.argv[5]);
    const exit = await step(client.cli(),[...flags,
      '-o',report,assignment+'\nLocal build log (exit '+result+'): '+buildLog],1,timeoutMinutes);
    if (reason) status(reason);
    else if (exit === 0 && read(report)) status('REPORT READY');
    else status('CODEX FAILED | exit: '+exit+' | see agent.log');
  } catch (e) {
    console.error(e);
    status('FAILED | see agent.log');
  } finally {
    if (wake && wake.pid) wake.kill();
    fs.rmdirSync(active);
  }
}

async function main() {
  switch (process.argv[2] || 'start') {
    case 'setup': return start(true);
    case 'start': return start();
    case 'power-on':
    case 'power-off':
    case 'power-status':
    case 'doctor': {
      const mac = require('./CoastMac.cjs');
      const cmd = process.argv[2];
      if (cmd==='doctor' || cmd==='power-on') {
        const cli = spawnSync(client.cli(),['--version'],{encoding:'utf8'});
        const version=cli.stdout?.match(/\b\d+\.\d+\.\d+\b/);
        console.log('Codex CLI | '+(version ? version[0] : 'unknown'));
        if (read(latest)) console.log(mac.diagnosis(runPath()));
      }
      if (cmd!=='doctor') console.log(mac.power(cmd));
      return;
    }
    case '_worker': return worker(process.argv[3]);
    case 'stop':
      if (!isRunning()) return console.log('No active run.');
      write(path.join(runPath(),'stop'),'stop');
      return console.log('Stop requested. Local edits are preserved.');
    case 'status': {
      if (!read(latest)) return console.log('No runs yet.');
      const dir=runPath();
      console.log(read(path.join(dir,'status'))+'\n'+dir);
      if (read(path.join(dir,'status')).startsWith('CODEX FAILED')) console.log(require('./CoastMac.cjs').diagnosis(dir));
      const report = read(path.join(dir,'report.txt'));
      if (report) console.log(report);
      return;
    }
    default: throw Error('Use setup, start, status, stop, doctor, power-on, power-status or power-off.');
  }
}
main().catch(e => {console.error('GENESIS STOP: '+e.message); process.exitCode=1;});
