'use strict';
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const version='0.177.4';
const prefix=path.join(os.homedir(),'Library','Application Support','GenesisCoast','codex-'+version);
const bin=path.join(prefix,'node_modules','.bin','codex');
const cli=()=>fs.existsSync(bin)?bin:'codex';

function install() {
  if (!fs.existsSync(bin)) {
    console.log('Installing @openai/codex@'+version+' for Genesis only...');
    fs.mkdirSync(prefix,{recursive:true,mode:0o700});
    const r=spawnSync('npm',['install','--prefix',prefix,'--no-save','--no-package-lock',
      '--ignore-scripts','--no-audit','--no-fund','--include=optional','@openai/codex@'+version],
      {cwd:prefix,stdio:'inherit',timeout:180000});
    if (r.status!==0) throw Error('Could not install the Genesis CLI. Check npm and internet access.');
  }
  const v=spawnSync(bin,['--version'],{encoding:'utf8'});
  if (v.status!==0 || !v.stdout.includes(version)) throw Error('The installed Codex CLI could not be verified.');
  console.log('GENESIS CLI OK | '+version);
}

function args(ignoreConfig,sandbox,model) {
  return ['-a','never','exec',...(ignoreConfig?['--ignore-user-config']:[]),'--sandbox',sandbox,
    '-c','sandbox_workspace_write.network_access=false','-c','forced_login_method="chatgpt"',
    '--model',model];
}

function candidates(data) {
  const list=Array.isArray(data)?data:data?.models;
  const allowed=Array.isArray(list) ? list.filter(m=>m && typeof m.slug==='string' &&
    (!m.visibility || m.visibility==='list') && /^gpt-6(?:\.[0-9]+)?-(sol|astra|terra|luna)$/.test(m.slug))
    .map(m=>m.slug) : [];
  const preferred=['gpt-6.2-sol','gpt-6.3-astra','gpt-6.1-terra'];
  const ranked=[...new Set([...preferred.filter(s=>allowed.includes(s)), ...allowed])];
  // A missing or stale catalog never counts as authorization. Require a real read-only reply.
  return (ranked.length ? ranked : preferred).slice(0,2);
}

function verify(ignoreConfig,state) {
  const result=spawnSync(cli(),['debug','models'],{encoding:'utf8',maxBuffer:32*1024*1024,timeout:25000});
  let catalog;
  if (result.status===0) { try { catalog=JSON.parse(result.stdout); } catch {} }
  const folder=fs.mkdtempSync(path.join(state,'check-'));
  const log=path.join(folder,'model.log');
  for (const model of candidates(catalog)) {
    const output=path.join(folder,model+'.txt');
    console.log('Checking access to '+model+' in read-only mode...');
    const r=spawnSync(cli(),[...args(ignoreConfig,'read-only',model),'--ephemeral','-o',output,
      'Do not use tools or read files. Respond only with the exact text GENESIS_READY.'],
      {encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
    if (r.status===0 && fs.existsSync(output) && fs.readFileSync(output,'utf8').trim()==='GENESIS_READY') {
      console.log('GENESIS MODEL OK | '+model);
      return model;
    }
    const detail=(r.stderr||'')+'\n'+(r.stdout||'')+'\n'+(r.error?.message||'');
    fs.appendFileSync(log,detail,{mode:0o600});
    if (!/model_not_found|model_not_in_accessible_catalog|model .*not supported/i.test(detail)) {
      const why=/usage limit|quota exceeded|out of credits/i.test(detail)?'usage limit':
        /401|unauthorized|invalid.token/i.test(detail)?'sign-in':
        /unknown variant .max./i.test(detail)?'incompatible CLI':
        /ETIMEDOUT|connection|disconnected/i.test(detail)?'connection':'no verified response';
      throw Error('Model check: '+why+'. See '+log);
    }
  }
  throw Error('ChatGPT rejected the selected models. See '+log);
}
module.exports={cli,install,args,candidates,verify,version};
