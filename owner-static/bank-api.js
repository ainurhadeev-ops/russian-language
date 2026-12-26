import {config} from './config.js';
const origin=new URL(config.url).origin;
const kinds=new Set(['collect','insert']);
function signalFor(signal){const timeout=AbortSignal.timeout(15000);return signal?AbortSignal.any([signal,timeout]):timeout}
function checkKind(kind){if(!kinds.has(kind))throw Error('Неизвестный банк.')}
export async function readBank(kind,{fetcher=globalThis.fetch,signal}={}){
  checkKind(kind);
  const response=await fetcher(origin+'/rest/v1/buldozer_bank_publications?bank_type=eq.'+kind+'&select=banks',{
    headers:{apikey:config.key},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:signalFor(signal)
  });
  if(!response.ok)throw Error('Не удалось загрузить опубликованный банк. Повторите попытку.');
  const rows=await response.json();
  if(!Array.isArray(rows)||rows.length!==1||!Array.isArray(rows[0]?.banks))throw Error('Опубликованный банк не найден.');
  return rows[0].banks;
}
export async function writeBank(kind,banks,expected,token,{fetcher=globalThis.fetch,signal}={}){
  checkKind(kind);
  if(!token)throw Error('Войдите в кабинет автора повторно.');
  const response=await fetcher(origin+'/rest/v1/rpc/publish_buldozer_banks',{
    method:'POST',headers:{apikey:config.key,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({p_bank_type:kind,p_banks:banks,p_expected:expected}),
    cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:signalFor(signal)
  });
  if(!response.ok){
    let code;try{code=(await response.json()).code}catch{}
    if(code==='40001')throw Error('Банки уже изменены. Скачайте резервную копию черновика, загрузите актуальные банки и перенесите свои правки.');
    if(response.status===401||response.status===403||code==='42501')throw Error('Право владельца не подтверждено. Войдите в кабинет снова.');
    if(code==='22023')throw Error('База отклонила формат банка. Проверьте слова и названия.');
    throw Error('Не удалось опубликовать банк. Черновик сохранён.');
  }
  const result=await response.json();
  if(typeof result?.unchanged!=='boolean')throw Error('Сервер не подтвердил публикацию. Повторите попытку.');
  return result;
}
