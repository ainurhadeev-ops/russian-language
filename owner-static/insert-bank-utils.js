const INSERT_WORD=/^[а-яёА-ЯЁ]{2,18}$/u;
function parseGap(value){
    if(typeof value!=='string'||!INSERT_WORD.test(value))return null;
    const marks=[...value.matchAll(/[А-ЯЁ]/gu)];
    if(marks.length!==1)return null;
    const index=marks[0].index;
    const word=value.toUpperCase();
    return {entry:value,word,index,letter:word[index],mask:word.slice(0,index)+'_'+word.slice(index+1)};
}
function bankValidation(list){
    if(!Array.isArray(list)||list.length<1||list.length>60)return 'Нужен список из 1–60 банков.';
    const ids=new Set(),names=new Set(),masks=new Map();let total=0;
    for(const bank of list){
        if(!bank||typeof bank.id!=='string'||!/^[a-z0-9-]{1,60}$/.test(bank.id)||bank.id==='mix'||ids.has(bank.id))return 'Некорректный или повторяющийся идентификатор банка.';
        ids.add(bank.id);
        if(typeof bank.name!=='string'||!bank.name.trim()||bank.name.length>100||names.has(bank.name.trim().toLocaleLowerCase('ru')))return 'Название банка должно быть уникальным (до 100 символов).';
        names.add(bank.name.trim().toLocaleLowerCase('ru'));
        if(!Array.isArray(bank.words)||!bank.words.length)return 'В каждом банке должно быть хотя бы одно слово.';
        total+=bank.words.length;if(total>4000)return 'Максимум 4000 слов во всех банках.';
        const seen=new Set();
        for(const entry of bank.words){
            const gap=parseGap(entry);
            if(!gap)return 'Некорректное слово: '+String(entry).slice(0,40)+'. Нужна ровно одна заглавная буква, остальные строчные (2–18 букв).';
            if(seen.has(entry))return 'Повтор в банке: '+entry+'.';
            seen.add(entry);
            if(masks.has(gap.mask)&&masks.get(gap.mask)!==gap.letter)return 'У пропуска '+gap.mask+' несколько ответов. Оставьте однозначный вариант.';
            masks.set(gap.mask,gap.letter);
        }
    }
    return '';
}

export {parseGap,bankValidation};
