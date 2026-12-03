const secret=process.env.RPG_ARENA_CRON_SECRET?.trim();
if(!secret||secret.length<32)throw Error('RPG_ARENA_CRON_SECRET_REQUIRED');
const port=Number(process.env.PORT||3000);
const response=await fetch('http://127.0.0.1:'+port+'/api/community/quay/rpg/settle',{
  method:'POST',headers:{authorization:'Bearer '+secret},signal:AbortSignal.timeout(30000),
});
if(!response.ok)throw Error('RPG_ARENA_SETTLEMENT_HTTP_'+response.status);
console.log(new Date().toISOString(),JSON.stringify(await response.json()));
