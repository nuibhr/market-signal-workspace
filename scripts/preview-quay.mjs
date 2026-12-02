// Local playtest with two temporary residents. Pass a LAN address to use a phone on the same network.
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';

const host=process.argv[2]||'127.0.0.1';
const port=Number(process.argv[3]||3142);
if(!/^(127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/.test(host)||
  !Number.isInteger(port)||port<1024||port>65535) throw Error('Supply a loopback or private IPv4 address and an unprivileged port.');

const origin='http://'+host+':'+port;
const key=randomBytes(20).toString('hex');
const suffix=randomBytes(9).toString('hex');
const env={
  PATH:process.env.PATH,
  LANG:process.env.LANG||'en_US.UTF-8',
  NODE_ENV:'production',
  NEXT_TELEMETRY_DISABLED:'1',
  STORAGE_PROVIDER:'sqlite',
  DATABASE_PATH:join('/tmp','nugaom-quay-playtest-'+suffix+'.sqlite'),
  APP_ORIGIN:origin,
  SESSION_SECRET:randomBytes(40).toString('hex'),
  QUAY_PLAYTEST_KEY:key,
};
const local=createServer();
local.listen(0,'127.0.0.1');
await once(local,'listening');
const backendPort=local.address().port;
await new Promise((resolve,reject)=>local.close(error=>error?reject(error):resolve()));
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',String(backendPort)],{env,stdio:'inherit'});

// Next's proxy middleware runs on loopback. Forward only to this isolated Next process.
const publicPreview=createServer((incoming,response)=>{
  const proxy=request({host:'127.0.0.1',port:backendPort,path:incoming.url,method:incoming.method,
    headers:{...incoming.headers,host:host+':'+port,'x-forwarded-host':host+':'+port,'x-forwarded-proto':'http'}},upstream=>{
    response.writeHead(upstream.statusCode,upstream.headers);
    upstream.pipe(response);
  });
  proxy.on('error',()=>{if(!response.headersSent){response.writeHead(503);response.end('Preview is starting');}else response.destroy();});
  incoming.on('aborted',()=>proxy.destroy());
  incoming.pipe(proxy);
});
publicPreview.listen(port,host);
const stop=()=>{publicPreview.close();child.kill('SIGTERM');};
publicPreview.on('error',error=>{console.error(error.message);stop();});
process.once('SIGINT',stop);
process.once('SIGTERM',stop);
const exited=once(child,'exit');
for(let attempt=0;attempt<50&&child.exitCode===null;attempt++){
  try{
    const check=await fetch(origin+'/api/health',{signal:AbortSignal.timeout(750)});
    if(check.ok && (await check.json()).status==='ok'){
      console.log('Guest '+origin+'/community');
      for(const player of ['a','b']) console.log('Player '+player.toUpperCase()+' '+origin+'/api/community/quay/preview?player='+player+'&key='+key);
      break;
    }
  }catch{}
  await delay(300);
}
const [status]=await exited;
publicPreview.close();
process.exitCode=status??0;
