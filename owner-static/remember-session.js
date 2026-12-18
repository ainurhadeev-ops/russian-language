// The checkbox is opt-in. Only an MFA-verified refresh token is stored.
// The absolute browser deadline never slides when the token is rotated.
export const REMEMBER_KEY='russian-language.owner-session.v1';
export const MAX_AGE=7*24*60*60*1000;
const usableToken=v=>typeof v==='string'&&v.length>0&&v.length<=4096;
export function makeRemember(api,{storage,locks,randomId,now=Date.now}={}){
  const read=()=>{
    try{
      const raw=storage.getItem(REMEMBER_KEY);
      if(!raw)return null;
      const r=JSON.parse(raw);
      return typeof r.id==='string'&&r.id&&usableToken(r.refreshToken)&&Number.isSafeInteger(r.until)?r:null;
    }catch{return null}
  };
  const remove=()=>{try{storage.removeItem(REMEMBER_KEY)}catch{}};
  const write=r=>{storage.setItem(REMEMBER_KEY,JSON.stringify(r))};
  const available=()=>{
    if(!storage||typeof locks?.request!=='function'||typeof randomId!=='function')return false;
    try{const probe=REMEMBER_KEY+'.probe';storage.setItem(probe,'1');storage.removeItem(probe);return true}catch{return false}
  };
  const exclusive=fn=>locks.request(REMEMBER_KEY,fn);
  async function save(s,startedAt){
    if(!available()||!usableToken(s?.refresh_token))return null;
    return exclusive(async()=>{
      // Never persist an AAL1 token, even if a caller requested it.
      if(await api.status(s.access_token)!=='owner')throw Error('role');
      const until=startedAt+MAX_AGE;
      if(!Number.isSafeInteger(until)||until<=now()||until>now()+MAX_AGE)return null;
      const record={id:randomId(),until,refreshToken:s.refresh_token};
      write(record);
      return {id:record.id,until};
    });
  }
  async function resume(expectedId=null){
    if(!available())return null;
    return exclusive(async()=>{
      const record=read();
      if(!record){remove();return null}
      if(expectedId!==null&&record.id!==expectedId)return null;
      if(record.until<=now()||record.until>now()+MAX_AGE){remove();return null}
      let s;
      try{
        s=await api.refresh(record.refreshToken);
        if(!usableToken(s.refresh_token)||await api.status(s.access_token)!=='owner'||record.until<=now())throw Error('role');
        write({...record,refreshToken:s.refresh_token});
        return {session:s,id:record.id,until:record.until};
      }catch{
        remove();
        if(s?.access_token)await api.signout(s.access_token);
        return null;
      }
    });
  }
  async function end(id,accessToken){
    if(!id||!available()){if(accessToken)await api.signout(accessToken);return}
    await exclusive(async()=>{
      const current=read();
      if(current?.id!==id){if(accessToken)await api.signout(accessToken);return}
      // Revoke first using the freshest token; other tabs cannot rotate it
      // while this lock is held. Remove the local record even if offline.
      remove();
      let token=accessToken;
      try{token=(await api.refresh(current.refreshToken)).access_token}catch{}
      if(token)await api.signout(token);
    });
  }
  return {available,read,save,resume,end};
}
