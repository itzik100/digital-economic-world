'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const jobs=require('../game-client-unreal/CoastJobs.cjs');
const bridge=require('../game-client-unreal/CoastBridge.cjs');
const work=require('../game-client-unreal/CoastWork.cjs');
const watch=require('../game-client-unreal/CoastWatch.cjs');
async function main(root) {
  const q=jobs.seed;
  const st=watch.empty();
  assert.equal(q.jobs.length,20);
  assert.equal(jobs.decide(q,st,true,true,100),'first-run');
  assert.equal(jobs.decide(q,st,false,false,100),'battery');
  assert.equal(jobs.decide({...q,paused:true},st,false,true,100),'paused');
  assert.equal(jobs.decide(q,st,false,true,100).task,'ue-build');
  for(const bad of [[{id:1,task:'shell'}],[{id:1,task:'constructor'}],[{id:1,task:'audit',text:'extra'}],[q.jobs[0],q.jobs[0]]])
    assert.throws(()=>jobs.validQueue({...q,jobs:bad}));
  assert.throws(()=>jobs.prompt('toString',false));
  assert.equal(jobs.decide({...q,jobs:q.jobs.slice(1)},st,false,true,100),'queue-gap');
  const metadata={id:7,private:true,visibility:'private',permissions:{push:true},owner:{login:'itzik100'},full_name:bridge.repo};
  const contents={};
  function request(p,body) {
    assert(p.startsWith('repos/'+bridge.repo));
    if(!p.includes('contents'))return metadata;
    if(!body)return contents[p]||null;
    assert.equal(body.sha,contents[p]?.sha);
    contents[p]={type:'file',sha:'v'+Math.random(),content:body.content,encoding:'base64',size:body.content.length};
    return {content:contents[p]};
  }
  const channel=bridge.channel(request);
  assert.throws(()=>channel.read('queue'));
  assert.equal(channel.check(),7);
  channel.put('queue',q);
  assert.deepEqual(channel.read('queue').data,q);
  assert.throws(()=>channel.put('other',q));
  metadata.private=false;
  assert.throws(()=>channel.put('status',{}));
  metadata.private=true;metadata.id=8;
  assert.throws(()=>channel.check());
  metadata.id=7;
  const xml=watch.agentXml('/Users/me & co/node','/private/Test/Watch.cjs',root);
  assert.match(xml,/me &amp; co/);
  assert(!xml.includes('token'));
  if(process.platform==='darwin'){
    fs.writeFileSync(path.join(root,'test.plist'),xml);
    execFileSync('/usr/bin/plutil',['-lint',path.join(root,'test.plist')]);
  }
  const log=path.join(root,'run-demo');fs.mkdirSync(log);
  fs.writeFileSync(path.join(root,'latest'),'run-demo\n');
  fs.writeFileSync(path.join(log,'status'),'CODEX WORKING | private text');
  fs.writeFileSync(path.join(log,'build.log'),'Private machine name\nCOAST STOP: UE 5.8 build failed.');
  const first=watch.firstRun(root);
  assert.equal(first.ue,'build-failed');
  assert.equal(first.stage,'CODEX WORKING');
  assert(!JSON.stringify(watch.summary(st,'working',first)).includes('private'));
  const base=path.join(root,'starting files');
  for(const rel of work.fixed.concat(work.writable)){
    const dest=path.join(base,rel);
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,'initial');
  }
  let jobnum=0;
  async function pass(mode){
    const id=++jobnum;
    const options={job:{id,task:'ue-build'},root:path.join(root,'job-'+id),prior:base,foundation:base,buildLog:path.join(log,'build.log'),model:'gpt-6.2-sol',stop:()=>false,phase:()=>{}};
    const result=await work.run(options,async(cwd,args,output)=>{
      if(args[0]==='-a'){
        assert(args.includes('workspace-write'));
        assert(args.includes('never'));
        if(mode==='quota'){
          fs.writeFileSync(output,'usage limit reached');
          return 'error';
        }
        fs.writeFileSync(args[args.indexOf('-o')+1],'private user report');
        fs.writeFileSync(path.join(cwd,'Tests/run.sh'),'untrusted edit');
        fs.writeFileSync(path.join(cwd,'extra.txt'),'extra');
        const cpp=path.join(cwd,work.writable[3]);
        if(mode==='link'){
          fs.unlinkSync(cpp);
          fs.symlinkSync(path.join(base,work.writable[3]),cpp);
        }else if(mode!=='same') fs.writeFileSync(cpp,'new');
        return 'ok';
      }
      assert.equal(args[0],'sandbox');
      assert.equal(fs.readFileSync(path.join(cwd,'Tests/run.sh'),'utf8'),'initial');
      assert(!fs.existsSync(path.join(cwd,'extra.txt')));
      if(args.includes('Tests/run.sh'))return mode==='test-fail'?'error':'ok';
      fs.writeFileSync(output,'COAST BUILD OK (UE 5.8)\n');
      return 'ok';
    });
    assert(!JSON.stringify(result).includes('private'));
    assert.equal(fs.existsSync(path.join(options.root,'saved')),['ok','same'].includes(mode));
    return result;
  }
  assert.equal((await pass('link')).outcome,'invalid');
  assert.equal((await pass('test-fail')).outcome,'test-failed');
  assert.equal((await pass('same')).outcome,'unchanged');
  const ok=await pass('ok');
  assert.equal(ok.ue,'built');
  assert.equal(ok.tests,'passed');
  assert.deepEqual(ok.changes,['Coast.cpp']);
  watch.finish(st,ok);
  assert.equal(st.saved,4);
  const limit=await pass('quota');
  watch.finish(st,limit,100);
  assert.equal(st.saved,4);
  assert.equal(jobs.decide(q,st,false,true,101),'cooldown');
  watch.finish(st,limit);watch.finish(st,limit);
  assert.equal(jobs.decide(q,st,false,true,200),'needs-review');
  console.log('COAST WATCH TESTS OK');
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'watch tests '));
main(tmp).finally(()=>fs.rmSync(tmp,{recursive:true,force:true})).catch(e=>{console.error(e);process.exitCode=1;});
