'use strict';
// Explicit local commands only. No power setting is changed by a Codex run.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync, spawnSync} = require('node:child_process');
const pm = '/usr/bin/pmset';
const ac = text => {
  let mains=false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*[^:]+:\s*$/.test(line)) mains = /^\s*AC Power:\s*$/i.test(line);
    const m = mains && line.match(/^\s*sleep\s+([0-9]{1,8})\s*$/);
    if (m) return Number(m[1]);
  }
  throw Error('Cannot read the AC sleep timer. Check pmset -g custom. No further changes made.');
};

const system = {
  custom: () => execFileSync(pm, ['-g','custom'], {encoding:'utf8',env:{...process.env,LC_ALL:'C'}}),
  mains: () => execFileSync(pm, ['-g','batt'], {encoding:'utf8',env:{...process.env,LC_ALL:'C'}}).split('\n')[0].includes('AC Power'),
  apply(value) {
    if (!process.stdin.isTTY) throw Error('Run this command in Terminal on your Mac.');
    if (!Number.isInteger(value) || value<0 || value>99999999) throw Error('Invalid timer.');
    console.log('Mac administrator approval for: /usr/bin/pmset -c sleep '+value);
    // Keep Node and the game unprivileged. Never read, log or cache the password here.
    const set = spawnSync('/usr/bin/sudo',['-k','--',pm,'-c','sleep',String(value)],{stdio:'inherit'});
    if (set.status!==0) throw Error('macOS did not confirm the change. Check Battery > Options.');
  }
};

function power(mode, io=system, folder=path.join(os.homedir(),'Library','Application Support','GenesisCoast')) {
  if (io===system && process.platform!=='darwin') throw Error('Requires macOS.');
  const backup = path.join(folder,'ac-sleep-before.txt');
  const initial = ac(io.custom());
  const saved = () => {
    const s=fs.readFileSync(backup,'utf8').trim();
    if (!/^[1-9][0-9]{0,7}$/.test(s)) throw Error('Invalid saved timer. No changes made.');
    return Number(s);
  };
  if (mode==='power-on' && initial!==0) {
    fs.mkdirSync(folder,{recursive:true,mode:0o700});
    if (fs.existsSync(backup)) {
      if (saved()!==initial) throw Error('AC sleep changed outside Genesis. Review the saved timer before overriding it.');
    } else fs.writeFileSync(backup,initial+'\n',{flag:'wx',mode:0o600});
    io.apply(0);
    if (ac(io.custom())!==0) throw Error('Could not verify AC sleep. The original timer is saved.');
  } else if (mode==='power-off') {
    if (!fs.existsSync(backup)) return 'No Genesis change to undo. Current AC sleep timer: '+initial+' min (0 = never).';
    const before=saved();
    if (initial!==0 && initial!==before) throw Error('AC sleep changed outside Genesis. Keeping the newer setting.');
    if (initial===0) io.apply(before);
    if (ac(io.custom())!==before) throw Error('Restore not verified. Backup retained.');
    fs.unlinkSync(backup);
    return 'AC SLEEP RESTORED | '+before+' min';
  }
  const value=ac(io.custom());
  const source=io.mains() ? 'AC POWER' : 'ON BATTERY | connect power';
  return (value===0?'AC IDLE SLEEP OFF':'AC IDLE SLEEP: '+value+' min')+' | '+source;
}

// Show only allowlisted facts. Never echo source lines, prompts, paths or account data.
function tail(file) {
  if (!fs.existsSync(file)) return '';
  const fd=fs.openSync(file,'r');
  try {
    const len=fs.fstatSync(fd).size;
    const b=Buffer.alloc(Math.min(len,128*1024));
    return b.toString('utf8',0,fs.readSync(fd,b,0,b.length,len-b.length));
  } finally { fs.closeSync(fd); }
}
function diagnosis(dir) {
  const build=tail(path.join(dir,'build.log'));
  const log=tail(path.join(dir,'agent.log')).replace(/\x1b\[[0-9;]*m/g,'');
  const status=tail(path.join(dir,'status')).trim();
  const buildEvidence = [
    [/^COAST BUILD OK \(UE 5\.8\)/m,'BUILD OK'],
    [/^COAST STOP: .*lacks the .* slice/m,'EDITOR ARCHITECTURE MISMATCH'],
    [/^COAST STOP: Missing editor/m,'MISSING EDITOR'],
    [/^COAST STOP: Metal/m,'METAL PROBE FAILED'],
    [/^COAST STOP: .*compiler failed/m,'COMPILER PROBE FAILED'],
    [/Platform Mac is not a valid platform/i,'MAC PLATFORM REJECTED'],
    [/^COAST STOP:/m,'STOPPED']
  ];
  const match = (rules,s) => rules.find(([test])=>test.test(s))?.[1];
  const lines=['UE 5.8 | '+(match(buildEvidence,build)||'NO FINAL MARKER')];
  const failed=status.match(/^CODEX FAILED \| exit: ([0-9]+|SIG[A-Z]+|interrupted) \|/);
  if (!failed) return lines.concat('Codex | see status').join('\n');
  if (/unknown variant .max./i.test(log)) lines.push('Codex | MODEL CATALOG INCOMPATIBLE');
  const hints = [
    [/model_not_in_accessible_catalog|model_not_found/i,'MODEL AVAILABILITY'],
    [/usage limit|quota exceeded|insufficient_quota|out of credits|limit reached/i,'USAGE LIMIT'],
    [/not inside a trusted directory|project is not trusted|untrusted project/i,'PROJECT TRUST'],
    [/unexpected argument|unrecognized option|unknown option|cannot be used with/i,'CLI ARGUMENTS'],
    [/refresh.token|failed to refresh|invalid.token|unauthorized|not authenticated|401 Unauthorized|please (?:log|sign) in/i,'AUTHENTICATION'],
    [/forbidden|403 Forbidden/i,'ACCESS DENIED'],
    [/model .*not supported|unsupported model|model .*does not exist|invalid model/i,'MODEL AVAILABILITY'],
    [/error loading config|invalid configuration|failed to load configuration|error parsing configuration/i,'CONFIGURATION'],
    [/too many requests|\b429\b/i,'RATE LIMIT'],
    [/stream disconnected|connection reset|failed to connect|timed out|error sending request|dns error|connection refused/i,'CONNECTION'],
    [/permission denied|operation not permitted/i,'LOCAL PERMISSION'],
    [/no space left on device/i,'DISK FULL']
  ];
  const signal = log.split(/\r?\n/).reverse().find(l=>match(hints,l));
  lines.push('Codex | exit '+failed[1]+' | log hint: '+(signal?match(hints,signal):'UNCLASSIFIED'));
  return lines.join('\n');
}
module.exports={power,diagnosis};
