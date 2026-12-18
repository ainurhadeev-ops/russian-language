const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUUID=v=>UUID.test(v||'');
export function makeAPI(config,fetcher=globalThis.fetch){
  const u=new URL(config.url);
  if(u.protocol!=='https:'||u.href!==u.origin+'/'||!config.key.startsWith('sb_publishable_'))throw Error('config');
  async function call(path,{method='GET',token,body}={}){
    const res=await fetcher(u.origin+path,{method,headers:{apikey:config.key,...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15_000)});
    if(!res.ok)throw Error('auth');
    return res.status===204?null:await res.json();
  }
  async function status(token){
    const role=await call('/rest/v1/rpc/site_owner_status',{method:'POST',token,body:{}});
    if(!['owner','owner_mfa_required','not_owner'].includes(role))throw Error('role');return role;
  }
  function validateSession(s){if(typeof s?.access_token!=='string'||!s.access_token||!Number.isFinite(Number(s.expires_in))||Number(s.expires_in)<=0)throw Error('session');return s}
  async function login(email,password){return validateSession(await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}}))}
  async function refresh(refreshToken){
    if(typeof refreshToken!=='string'||!refreshToken||refreshToken.length>4096)throw Error('session');
    const s=validateSession(await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:refreshToken}}));
    if(typeof s.refresh_token!=='string'||!s.refresh_token||s.refresh_token.length>4096)throw Error('session');return s;
  }
  async function factors(token){const person=await call('/auth/v1/user',{token});if(!person?.id||(person.factors!=null&&!Array.isArray(person.factors)))throw Error('user');return person.factors||[]}
  async function enroll(token){const f=await call('/auth/v1/factors',{method:'POST',token,body:{factor_type:'totp',friendly_name:'Русский язык — владелец'}});if(!isUUID(f?.id)||typeof f?.totp?.secret!=='string'||!f.totp.secret)throw Error('factor');return {id:f.id,secret:f.totp.secret}}
  async function verify(token,id,code){
    if(!isUUID(id)||!/^\d{6}$/.test(code))throw Error('code');
    const base='/auth/v1/factors/'+id,challenge=await call(base+'/challenge',{method:'POST',token,body:{}});
    if(!isUUID(challenge?.id))throw Error('challenge');
    return validateSession(await call(base+'/verify',{method:'POST',token,body:{challenge_id:challenge.id,code}}));
  }
  async function signout(token){try{await call('/auth/v1/logout?scope=local',{method:'POST',token})}catch{/* memory always cleared by caller */}}
  return {login,refresh,status,factors,enroll,verify,signout};
}
export function selectFactor(factors){return factors.find(f=>f.factor_type==='totp'&&f.status==='verified'&&isUUID(f.id))?.id||null}
export function hasOtherVerified(factors){return factors.some(f=>f.status==='verified'&&f.factor_type!=='totp')}
