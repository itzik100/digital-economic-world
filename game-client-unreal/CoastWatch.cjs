#!/usr/bin/env node
'use strict';
// Opt-in user LaunchAgent. It polls a private allowlist queue and has no inbound listener.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawnSync}=require('node:child_process');
const bridge=require('./CoastBridge.cjs'),jobs=require('./CoastJobs.cjs');
const work=require('./CoastWork.cjs'),client=require('./CoastCodex.cjs');
process.umask(0o077);
for(const key of ['OPENAI_API_KEY','CODEX_API_KEY','GH_TOKEN','GITHUB_TOKEN','GH_DEBUG','CODEX_HOME'])delete process.env[key];
const home=os.homedir(),control=path.join(home,'Library','Application Support','GenesisCoast','Watch');
const records=path.join(home,'Library','Logs','GenesisCoast');
const app=path.join(control,'runtime'),foundation=path.join(control,'foundation'),runs=path.join(control,'jobs');
const cfgFile=path.join(control,'connection.json'),ledger=path.join(control,'progress.json'),paused=path.join(control,'pause');
const label='com.genesiscoast.development',domain='gui/'+process.getuid(),target=domain+'/'+label;
const plist=path.join(home,'Library','LaunchAgents',label+'.plist');
const files=['CoastWatch.cjs','CoastJobs.cjs','CoastCodex.cjs','CoastBridge.cjs','CoastWork.cjs'];
const empty=()=>({lastId:0,history:[],active:null,next:0,saved:0,build:0});
const read=(f,fallback)=>fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')):fallback;
function save(f,obj){
  const tmp=f+'.'+process.pid+'.tmp';
  fs.writeFileSync(tmp,JSON.stringify(obj,null,2)+'\n',{mode:0o600});
  fs.renameSync(tmp,f);
}
function firstRun(dir=records){
  const key=work.tail(path.join(dir,'latest')).trim();
  const busy=fs.existsSync(path.join(dir,'active'));
  if(!/^run-[\w-]{1,40}$/.test(key))return {busy,stage:'unknown',ue:'unverified'};
  const at=path.join(dir,key);
  const line=work.tail(path.join(at,'status')).trim();
  const stage=['STARTING','BUILDING UE 5.8','CODEX WORKING','REPORT READY','STOPPED','TIME LIMIT','CODEX FAILED','FAILED'].find(k=>line.startsWith(k))||'unknown';
  return {busy,stage,ue:work.ue(path.join(at,'build.log'))};
}
function summary(state,phase,first,now=Date.now()){
  return {version:1,heartbeat:new Date(now).toISOString(),phase,firstRun:first,active:state.active,
    lastId:state.lastId,latestCheckpoint:state.saved,nextEligible:new Date(state.next||now).toISOString(),
    recent:state.history.slice(-10)};
}
function publish(ch,state,phase,first,force=false){
  const msg=summary(state,phase,first);
  const sig=JSON.stringify([phase,state.lastId,state.active,first]);
  if(!force && state.sent===sig && Date.now()-state.lastSent<25*60000)return;
  const previous=ch.read('status',true);
  if(previous?.data?.lastId>state.lastId)throw Error('A newer worker reported. Refusing to overwrite.');
  ch.put('status',msg,previous?.sha);
  state.lastSent=Date.now();state.sent=sig;
  save(ledger,state);
}
function finish(state,res,now=Date.now()){
  state.history=state.history.slice(-9).concat({...res,finished:new Date(now).toISOString()});
  if(res.outcome==='checkpoint'||res.outcome==='unchanged')state.saved=res.id;
  if(res.ue && res.ue!=='not-run')state.build=res.id;
  state.active=null;
  if(res.code==='quota'||res.code==='login') state.next=Math.max(state.next,now+4*3600000);
}
function machine(){
  const source=execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8',env:{...process.env,LC_ALL:'C'}});
  const disk=fs.statfsSync(control);
  return {mains:source.split('\n')[0].includes('AC Power'),space:disk.bavail*disk.bsize>12*1024**3};
}
let interrupted=false;
function stopping(){return interrupted || fs.existsSync(paused);}
function launch(args){
  return spawnSync('/bin/launchctl',args,{encoding:'utf8',timeout:30000});
}
const loaded=()=>launch(['print',target]).status===0;
const jobRoot=id=>path.join(runs,String(id));
function access(config){
  const ch=bridge.channel(bridge.transport(config.gh,control).request);
  ch.check(false,config.id);
  return ch;
}
async function tick(){
  const lock=path.join(control,'worker.pid');
  if(fs.existsSync(lock)){
    const pid=Number(fs.readFileSync(lock,'utf8'));
    if(Number.isInteger(pid) && pid>1) {
      try { process.kill(pid,0);return; } catch(e){ if(e.code!=='ESRCH')throw e; }
    }
    fs.unlinkSync(lock);
  }
  fs.writeFileSync(lock,String(process.pid),{flag:'wx',mode:0o600});
  try { await cycle(); }
  finally { fs.rmSync(lock,{force:true}); }
}
async function cycle(){
  const config=read(cfgFile);
  const state=read(ledger,empty());
  // launchd runs this label serially. Recover an interrupted pass once, never replay it.
  if(state.active){
    finish(state,{...state.active,outcome:'interrupted',tests:'unverified',ue:'not-run',changes:[]});
    save(ledger,state);
  }
  const ch=access(config),first=firstRun();
  const queue=()=>jobs.validQueue(ch.read('queue').data);
  const q=queue(), power=machine();
  const job=stopping()?'paused':!power.space?'disk':jobs.decide(q,state,first.busy,power.mains,Date.now());
  if(typeof job==='string')return publish(ch,state,job,first);
  if(client.cli()==='codex')return publish(ch,state,'cli-missing',first);
  const root=jobRoot(job.id),prior=state.saved?path.join(jobRoot(state.saved),'saved'):config.source;
  fs.mkdirSync(root,{recursive:false,mode:0o700});
  state.active={id:job.id,task:job.task};
  state.lastId=job.id;
  state.next=Date.now()+3600000;
  save(ledger,state);
  publish(ch,state,'working',first,true);
  const lastKey=work.tail(path.join(records,'latest')).trim();
  const buildLog=state.build ? path.join(jobRoot(state.build),'build.log'):
    path.join(records,/^run-[\w-]{1,40}$/.test(lastKey)?lastKey:'none','build.log');
  let phase='working',offline=0;
  const update=stage=>{phase=stage;try{publish(ch,state,stage,first);}catch{console.error('Report pending.');}};
  const poll=setInterval(()=>{
    try{
      if(!machine().mains || queue().paused)interrupted=true;
      publish(ch,state,phase,first);
      offline=0;
    }catch{if(++offline>=3)interrupted=true;}
  },180000);
  let result;
  try{
    result=await work.run({job,root,prior,foundation,buildLog,stop:stopping,model:config.model,phase:update});
  }catch(e){
    console.error('Local job error:',e.message);
    result={id:job.id,task:job.task,outcome:'blocked',tests:'unverified',ue:'not-run',changes:[],code:'local'};
  }finally{clearInterval(poll);}
  finish(state,result);
  save(ledger,state);
  // Discard only disposable subdirectories that this pass created. Preserve all checkpoints and reports.
  for(const sub of ['workspace','candidate'])fs.rmSync(path.join(root,sub),{recursive:true,force:true,maxRetries:2});
  publish(ch,state,stopping()?'paused':'finished',first,true);
}
function xml(v){
  return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function agentXml(node,script,logs){
  return '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>\n'+
    '<key>Label</key><string>'+label+'</string>\n'+
    '<key>ProgramArguments</key><array><string>'+xml(node)+'</string><string>'+xml(script)+'</string><string>tick</string></array>\n'+
    '<key>EnvironmentVariables</key><dict><key>PATH</key><string>'+xml(path.dirname(node))+':/usr/bin:/bin:/usr/sbin:/sbin</string></dict>\n'+
    '<key>StartInterval</key><integer>180</integer><key>RunAtLoad</key><true/>\n'+
    '<key>StandardErrorPath</key><string>'+xml(path.join(logs,'watch-errors.log'))+'</string>\n'+
    '<key>StandardOutPath</key><string>'+xml(path.join(logs,'watch.log'))+'</string></dict></plist>\n';
}
function install(){
  if(loaded()){
    console.log('Already installed.');return show();
  }
  if(client.cli()==='codex')throw Error('Run the one-pass Genesis setup first.');
  const checkout=path.resolve(__dirname,'..');
  for(const dir of [control,records,runs,app,path.dirname(plist)])fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const original=read(cfgFile,null);
  if(original && original.source!==checkout)throw Error('This Mac is paired to a different checkout.');
  if(fs.existsSync(plist)&&!original)throw Error('An existing LaunchAgent uses this label.');
  const dirty=execFileSync('/usr/bin/git',['status','--porcelain','--',...files.map(f=>'game-client-unreal/'+f)],{cwd:checkout,encoding:'utf8'});
  if(dirty)throw Error('The local supervisor differs from Git. No background service installed.');
  const bin=bridge.installGh(control);
  const transport=bridge.transport(bin,control);
  transport.login();
  const ch=bridge.channel(transport.request);
  const id=ch.check(!original,original?.id??null);
  const q=ch.read('queue',true);
  if(!q){
    if(original)throw Error('Queue missing. Will not replace it.');
    ch.put('queue',jobs.seed);
  }
  jobs.validQueue(ch.read('queue').data);
  const state=read(ledger,empty());
  const remote=ch.read('status',true);
  if(remote && (!original || remote.data.lastId>state.lastId))throw Error('Another Genesis worker has reported here. Stopping to avoid duplicate work.');
  const backup=fs.mkdtempSync(path.join(control,'pin-'));
  const base=work.freeze(checkout,backup);
  if(!fs.existsSync(foundation)) fs.renameSync(backup,foundation);
  else fs.rmSync(backup,{recursive:true,force:true});
  for(const file of files)fs.copyFileSync(path.join(__dirname,file),path.join(app,file));
  save(cfgFile,{source:checkout,id,gh:bin,base:original?.base||base,model:'gpt-6.2-sol'});
  fs.rmSync(paused,{force:true});
  const content=agentXml(process.execPath,path.join(app,'CoastWatch.cjs'),records);
  const pending=path.join(control,'definition.plist');
  fs.writeFileSync(pending,content,{mode:0o600});
  execFileSync('/usr/bin/plutil',['-lint',pending]);
  fs.renameSync(pending,plist);
  publish(ch,state,'connecting',firstRun(),true);
  const boot=launch(['bootstrap',domain,plist]);
  if(boot.status!==0||!loaded()) throw Error('Cannot start the Genesis login item. Check System Settings > General > Login Items. '+(boot.stderr||''));
  console.log('GENESIS WATCH INSTALLED | '+bridge.repo+' (private)');
  console.log('The current game checkout is preserved. Stop with: node game-client-unreal/CoastWatch.cjs off');
  const start=Date.now();
  while(Date.now()-start<55000){
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,1200);
    const updated=read(ledger,{});
    if(updated.lastSent>state.lastSent){
      const live=ch.read('status').data;
      if(live.phase!=='connecting'&&Date.parse(live.heartbeat)>=state.lastSent-5000){
        console.log('GENESIS CONNECTED | '+live.phase+' | '+live.heartbeat);
        return;
      }
    }
  }
  console.log('Waiting for first GitHub heartbeat. The login item retries every 3 minutes.');
}
function show(){
  const s=read(ledger,empty());
  console.log('Login item: '+(loaded()?'loaded':'off')+' | paused: '+stopping());
  if(s.active)console.log('Current job: '+s.active.id+' '+s.active.task);
  if(s.lastSent)console.log('Last private report: '+new Date(s.lastSent).toISOString());
  if(s.saved)console.log('Local checkpoint: '+path.join(jobRoot(s.saved),'saved'));
  if(s.history.length)console.log(JSON.stringify(s.history.at(-1)));
}
function off(){
  if(!fs.existsSync(cfgFile))return console.log('No watch installed.');
  save(paused,true);
  if(loaded()){
    const res=launch(['bootout',target]);
    if(res.status!==0 && loaded())throw Error('Still registered but paused. '+(res.stderr||''));
  }
  fs.rmSync(plist,{force:true});
  console.log('GENESIS WATCH OFF. Work and history retained.');
  try{publish(access(read(cfgFile)),read(ledger,empty()),'off',firstRun(),true);}catch{console.log('Last GitHub heartbeat could not be updated.');}
}
async function main(){
  if(process.platform!=='darwin'||process.getuid()===0)throw Error('Run this as your normal Mac user.');
  switch(process.argv[2]){
    case 'on':return install();
    case 'status':return show();
    case 'pause':save(paused,true);return console.log('Paused locally.');
    case 'resume':{
      const st=read(ledger);
      if(!st.active && st.history.length>=3 && jobs.decide(jobs.seed,st,false,true,Date.now())==='needs-review'){
        st.history=st.history.slice(-2);save(ledger,st);
      }
      fs.rmSync(paused,{force:true});return console.log('Resuming at the next check if the private queue is enabled.');
    }
    case 'off':return off();
    case 'tick':
      if(fs.realpathSync(__dirname)!==fs.realpathSync(app) || !loaded())throw Error('Only the installed login item can start a pass.');
      process.on('SIGTERM',()=>{interrupted=true;});
      process.on('SIGINT',()=>{interrupted=true;});
      return tick();
    default:throw Error('Use on, status, pause, resume or off.');
  }
}
if(require.main===module)main().catch(e=>{console.error('GENESIS WATCH: '+e.message);process.exitCode=1;});
module.exports={summary,finish,agentXml,firstRun,empty,publish};
