'use strict';
// GitHub transport for a single private repository. No local scripts, logs, paths or credentials in requests.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync,spawnSync}=require('node:child_process');
const account='itzik100', name='genesis-coast-ops', repo=account+'/'+name;
const apiPath='repos/'+repo;
const ghVersion='2.107.0';
const releases={
  x64:['amd64','fdaeb8bc75e2af94ef5beb57723c9d7521e546070479dffa370f98de95f006be'],
  arm64:['arm64','91e143fc21df77ec3130b7e68711f71075dd6aae330296f25fc8819a2f574fbe']
};
function installGh(root) {
  if(process.platform!=='darwin'||!releases[process.arch]) throw Error('macOS required');
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const [arch,digest]=releases[process.arch];
  const file='gh_'+ghVersion+'_macOS_'+arch;
  const exe=path.join(root,file,'bin','gh');
  if(fs.existsSync(exe)) return exe;
  const tmp=fs.mkdtempSync(path.join(root,'download-'));
  try {
    const archive=path.join(tmp,'gh.zip');
    const url='https://github.com/cli/cli/releases/download/v'+ghVersion+'/'+file+'.zip';
    console.log('Getting official GitHub CLI '+ghVersion+' for Genesis...');
    execFileSync('/usr/bin/curl',['-q','--fail','--location','--silent','--show-error','--proto','=https','--proto-redir','=https','--retry','2','--max-time','150','--output',archive,url]);
    if(crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!==digest) throw Error('GitHub CLI archive checksum mismatch.');
    execFileSync('/usr/bin/ditto',['-x','-k',archive,tmp]);
    const unpacked=path.join(tmp,file);
    fs.accessSync(path.join(unpacked,'bin','gh'),fs.constants.X_OK);
    fs.renameSync(unpacked,path.join(root,file));
    return exe;
  } finally { fs.rmSync(tmp,{force:true,recursive:true}); }
}
function transport(bin,dir) {
  const env={...process.env,GH_HOST:'github.com',GH_NO_UPDATE_NOTIFIER:'1',GH_PAGER:'cat',GH_PROMPT_DISABLED:'1'};
  for(const k of ['GITHUB_TOKEN','GH_TOKEN','GH_ENTERPRISE_TOKEN','GITHUB_ENTERPRISE_TOKEN','GH_REPO','GH_DEBUG','GH_CONFIG_DIR']) delete env[k];
  function request(endpoint,body,optional=false) {
    const args=['api','--hostname','github.com',endpoint];
    if(body)args.push('--method',endpoint==='user/repos'?'POST':'PUT','--input','-');
    const r=spawnSync(bin,args,{cwd:dir,env,encoding:'utf8',timeout:22000,input:body?JSON.stringify(body):undefined,maxBuffer:1024*1024});
    if (r.status!==0) {
      if(optional && /HTTP 404/.test(r.stderr||'')) return null;
      throw Error('GitHub '+endpoint+' failed ('+((r.stderr||'').match(/HTTP \d{3}/)?.[0]||'check connection or login')+').');
    }
    return JSON.parse(r.stdout);
  }
  function login() {
    const logged=spawnSync(bin,['auth','status','--hostname','github.com'],{cwd:dir,env,stdio:'ignore',timeout:25000});
    if(logged.status!==0){
      const interactive={...env};
      delete interactive.GH_PROMPT_DISABLED;
      console.log('Sign in to github.com as '+account+' in your browser. Keep the temporary login code private.');
      const res=spawnSync(bin,['auth','login','--hostname','github.com','--git-protocol','https','--web'],{cwd:dir,env:interactive,stdio:'inherit'});
      if (res.status!==0) throw Error('GitHub sign-in did not finish.');
    }
    if(request('user').login!==account) throw Error('Wrong GitHub account. Expected '+account+'.');
  }
  return {login,request};
}
function channel(request) {
  let id=null;
  function check(allowCreate=false,pinnedId=null) {
    let meta=request(apiPath,null,allowCreate);
    if(!meta && allowCreate){
      request('user/repos',{name,private:true,auto_init:true,has_issues:false,has_wiki:false,description:'Private Genesis Coast task queue and build health'});
      meta=request(apiPath);
    }
    if(!meta || meta.full_name!==repo || meta.private!==true || meta.visibility!=='private' ||
       meta.owner?.login!==account || !meta.permissions?.push || meta.archived || !Number.isSafeInteger(meta.id) ||
       (pinnedId!==null && pinnedId!==meta.id) || (id!==null && meta.id!==id)) throw Error('Expected the original private '+repo+' with write access. Stopping.');
    return id=meta.id;
  }
  function target(key){
    if(!id || !['queue','status'].includes(key)) throw Error('Private channel not verified.');
    return apiPath+'/contents/'+key+'.json';
  }
  function read(key,optional=false) {
    const file=request(target(key),null,optional);
    if(!file)return null;
    if(file.type!=='file'||file.encoding!=='base64'||!file.sha||file.size>65536) throw Error('Invalid channel file.');
    return {sha:file.sha,data:JSON.parse(Buffer.from(file.content,'base64').toString('utf8'))};
  }
  function put(key,data,sha) {
    check();
    const content=Buffer.from(JSON.stringify(data,null,2)+'\n').toString('base64');
    if(content.length>80000)throw Error('Oversize channel file.');
    const response=request(target(key),{message:'Genesis Coast '+key,content,...(sha?{sha}:{})});
    if(!response.content?.sha) throw Error('GitHub write was not confirmed.');
    return response.content.sha;
  }
  return {check,read,put};
}
module.exports={installGh,transport,channel,repo};
