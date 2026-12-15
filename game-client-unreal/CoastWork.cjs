'use strict';
const fs=require('node:fs'), path=require('node:path'),crypto=require('node:crypto');
const {spawn,execFileSync}=require('node:child_process');
const client=require('./CoastCodex.cjs');
const jobs=require('./CoastJobs.cjs');
const game='game-client-unreal/';
const src=game+'Source/MyProject/';
const writable=['Tests/drive.cpp',src+'Coast.h',src+'CoastModel.h',src+'Coast.cpp'];
const fixed=['Tests/run.sh',game+'MyProject.uproject',game+'LaunchCoast.sh',game+'Source/MyProject.Target.cs',
  game+'Source/MyProjectEditor.Target.cs',src+'MyProject.Build.cs',...['DefaultEditor.ini','DefaultEditorPerProjectUserSettings.ini','DefaultEngine.ini','DefaultGame.ini','DefaultInput.ini'].map(f=>game+'Config/'+f)];
const sandbox=['sandbox','-c','sandbox_mode="workspace-write"','-c','sandbox_workspace_write.network_access=false','--'];
function put(file,data){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,data,{flag:'wx',mode:0o600});
}
function source(root,rel){
  const file=path.join(root,rel);
  const st=fs.lstatSync(file);
  if(!st.isFile() || st.size>2*1024*1024 || st.size===0 || fs.realpathSync(file)!==path.join(fs.realpathSync(root),rel)) throw Error('Invalid source: '+rel);
  return fs.readFileSync(file);
}
function snapshot(foundation,prior,dest) {
  for(const rel of fixed)put(path.join(dest,rel),source(foundation,rel));
  for(const rel of writable)put(path.join(dest,rel),source(prior,rel));
}
function freeze(checkout,dir){
  const git=(...args)=>execFileSync('/usr/bin/git',args,{cwd:checkout,maxBuffer:4*1024*1024});
  const base=git('rev-parse','HEAD').toString().trim();
  if(git('branch','--show-current').toString().trim()!=='prototype/coast-500m')throw Error('Expected prototype/coast-500m.');
  for(const file of fixed)put(path.join(dir,file),git('show',base+':'+file));
  return base;
}
function tail(file){
  if(!fs.existsSync(file) || !fs.lstatSync(file).isFile())return '';
  const fd=fs.openSync(file,'r');
  try{
    const size=fs.fstatSync(fd).size, b=Buffer.alloc(Math.min(size,64000));
    return b.toString('utf8',0,fs.readSync(fd,b,0,b.length,size-b.length));
  }finally{fs.closeSync(fd);}
}
function ue(file){
  const text=tail(file);
  const rules=[[/^COAST BUILD OK \(UE 5.8\)/m,'built'],[/lacks the .* slice/,'architecture'],[/Missing editor/,'missing-editor'],
    [/not a valid platform|invalid sdk|unsupported sdk/i,'platform'],[/Metal .*failed/i,'metal'],[/No space left/i,'disk'],
    [/sandbox|operation not permitted|permission denied/i,'permission'],[/linker command failed|undefined symbols/i,'link'],
    [/coast[\w.]*\.(?:h|cpp).*error:/i,'coast-source'],[/error [A-Z]*\d+|error:/i,'compile'],[/COAST STOP:/,'build-failed']];
  return rules.find(([p])=>p.test(text))?.[1]||'unverified';
}
function fingerprint(dir){
  const hash=crypto.createHash('sha256');
  for(const rel of writable)hash.update(source(dir,rel));
  return hash.digest('hex').slice(0,16);
}
function reason(log){
  const s=tail(log);
  return [[/usage limit|quota exceeded|too many requests|out of credits/i,'quota'],[/401|not authenticated|unauthorized/i,'login'],
    [/model_not_found|model_not_in_accessible_catalog/i,'model'],[/disconnected|timed out|error sending request/i,'network'],
    [/sandbox|operation not permitted/i,'sandbox']].find(([p])=>p.test(s))?.[1]||'agent';
}
// Only launch fixed Codex commands. Terminate the process group on a local stop or timeout.
function command(cwd,args,file,deadline,stop){
  const fd=fs.openSync(file,'a',0o600);
  const env={HOME:process.env.HOME,PATH:process.env.PATH,USER:process.env.USER,LANG:'en_US.UTF-8',TMPDIR:process.env.TMPDIR||'/tmp',SHELL:'/bin/bash'};
  return new Promise((resolve,reject)=>{
    const child=spawn(client.cli(),args,{env,cwd,stdio:['ignore',fd,fd],detached:true});
    fs.closeSync(fd);
    let ended=null;
    function kill(sig){if(child.pid)try{process.kill(-child.pid,sig);}catch{}}
    const tick=setInterval(()=>{
      if(!ended && (stop()||Date.now()>deadline)){
        ended=stop()?'interrupted':'timeout';
        kill('SIGTERM');
      }else if(ended)kill('SIGKILL');
    },1500);
    const finish=()=>{clearInterval(tick);if(ended)kill('SIGKILL');};
    child.once('error',e=>{finish();reject(e);});
    child.once('exit',code=>{finish();resolve(ended||(code===0?'ok':'error'));});
  });
}
async function run(opts,invoke=command) {
  const {job,root,prior,foundation,buildLog,stop,model,phase}=opts;
  const work=path.join(root,'workspace'),ready=path.join(root,'candidate');
  const log=path.join(root,'agent.log'),answer=path.join(root,'report.txt');
  const deadline=Date.now()+90*60000;
  const result={id:job.id,task:job.task,outcome:'blocked',tests:'not-run',ue:'not-run',changes:[],code:null};
  snapshot(foundation,prior,work);
  const diagnostics=tail(buildLog);
  if(diagnostics)put(path.join(work,'local-build.txt'),diagnostics);
  execFileSync('/usr/bin/git',['init','--quiet','--template='],{cwd:work});
  const flags=client.args(true,'workspace-write',model);
  if(stop())return {...result,outcome:'interrupted'};
  const status=await invoke(work,[...flags,'--ephemeral','-o',answer,jobs.prompt(job.task,!!diagnostics)],log,deadline,stop);
  if(status!=='ok'||!tail(answer).trim())return {...result,outcome:['timeout','interrupted'].includes(status)?status:'blocked',code:reason(log)};
  if(stop())return {...result,outcome:'interrupted'};
  // Discard every unapproved path. Validate in a clean directory using the original launch and test scripts.
  try {
    snapshot(foundation,work,ready);
    result.changes=writable.filter(f=>!source(ready,f).equals(source(prior,f))).map(f=>path.basename(f));
  } catch {return {...result,outcome:'invalid',code:'file-scope'};}
  phase('tests');
  const check=await invoke(ready,[...sandbox,'/bin/sh','Tests/run.sh'],path.join(root,'tests.log'),Math.min(deadline,Date.now()+180000),stop);
  result.tests=check==='ok'?'passed':'failed';
  if(check!=='ok')return {...result,outcome:check==='error'?'test-failed':check,code:'portable'};
  if(stop())return {...result,outcome:'interrupted'};
  if(['ue-build','drive-test','regression'].includes(job.task)){
    phase('ue-build');
    const build=path.join(root,'build.log');
    const outcome=await invoke(ready,[...sandbox,'/usr/bin/env','HOME='+ready,'/bin/bash',game+'LaunchCoast.sh','--build-only-58'],
      build,Math.min(deadline,Date.now()+30*60000),stop);
    result.ue=outcome==='ok' && ue(build)==='built' ? 'built' : (ue(build)==='built'?'unverified':ue(build));
    if(outcome==='interrupted')return {...result,outcome};
  }
  // Preserve a small local checkpoint only. Untrusted extra files and all build output stay out of it.
  const saved=path.join(root,'saved');
  snapshot(foundation,work,saved);
  if(fingerprint(saved)!==fingerprint(ready))return {...result,outcome:'invalid',code:'changed-after-test'};
  result.revision=fingerprint(saved);
  result.outcome=result.changes.length?'checkpoint':'unchanged';
  return result;
}
module.exports={run,ue,freeze,writable,fixed,source,tail,sandbox};
