export function normalizeSentence(raw){return raw.normalize('NFC').replace(/\s+/gu,' ').replace(/\s+,/gu,',').trim();}
export function validateBanks(value){
  if(!Array.isArray(value)||!value.length||value.length>60)return 'Нужно от 1 до 60 банков.';
  const ids=new Set(),names=new Set();let total=0;
  for(const b of value){
    if(!b||typeof b.id!=='string'||!/^[a-z0-9-]{1,60}$/.test(b.id)||b.id==='mix'||ids.has(b.id))return 'Некорректный идентификатор банка.';
    ids.add(b.id);
    if(typeof b.name!=='string'||!b.name.trim()||b.name.length>100||names.has(b.name.trim().toLocaleLowerCase('ru')))return 'Названия банков должны быть уникальными (до 100 символов).';
    names.add(b.name.trim().toLocaleLowerCase('ru'));
    if(!Array.isArray(b.sentences)||!b.sentences.length)return 'В каждом банке нужно хотя бы одно предложение.';
    total+=b.sentences.length;if(total>4000)return 'Не более 4000 предложений.';
    const seen=new Set();
    for(const entry of b.sentences){
      if(typeof entry!=='string'||entry.length>1000||normalizeSentence(entry)!==entry||entry.split(' ').length<2||!parseSentence(entry)?.slots.length)return 'Некорректное предложение в банке «'+b.name+'». Нужны две и более части, до 1000 символов, одна строка.';
      if(seen.has(entry))return 'Повтор в банке «'+b.name+'»: '+entry.slice(0,100);
      seen.add(entry);
    }
  }
  return '';
}

export function parseSentence(raw){
  const text = normalizeSentence(raw);
  if (!text) return null;
  const tokens = [];
  const re = /([^\s,]+)(,)?/g;
  let m;
  while ((m = re.exec(text)) !== null){
    if (m[1].trim() === '') continue;
    tokens.push({ word: m[1], comma: !!m[2] });
  }
  if (tokens.length < 2) return null;
  const words = tokens.map(t => t.word);
  const slots = [];
  for (let i = 0; i < tokens.length - 1; i++) slots.push({ correct: tokens[i].comma });
  return { words, slots };
}


export function splitEntries(input){return input.split(/\r?\n/u).map(normalizeSentence).filter(Boolean);}
