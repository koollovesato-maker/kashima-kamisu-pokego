// 出典の表にある「捕まえたときの最大CP」の2つの値を行単位で照合する。
// 別の姿、別のボス、強化後の最大CP、必要人数は候補にしない。
const gameWith=/^https:\/\/pokemongo\.gamewith\.jp\/article\/show\/\d+\/?$/;
const raku=/^https:\/\/pokemongo-raku\.com\/post\d+\/?$/;
const weather=/^(?:(?:ときどき曇り|時々曇り|晴れ|晴天|雨|曇り|強風|雪|霧)(?:[\/・](?:ときどき曇り|時々曇り|晴れ|晴天|雨|曇り|強風|雪|霧))?)?$/;
const types=/^(?:(?:ノーマル|ほのお|みず|でんき|くさ|こおり|かくとう|どく|じめん|ひこう|エスパー|むし|いわ|ゴースト|ドラゴン|あく|はがね|フェアリー)[\/]?){0,2}(?:\d{1,2}時[-〜~]\d{1,2}時(?:除く)?)?$/;
const norm=s=>s.normalize('NFKC').replace(/\s+/gu,'');

function names(name){
  const value=norm(name);
  if(!value||value.length>64||!/[ァ-ヶ]/u.test(value)||/[\/、,!?？〜~]|\(\)/u.test(value))return [];
  // 地域名の書き方だけを揃え、姿の名前を削って通常の個体に合わせることはしない。
  const variant=value.match(/^(.+)\((アローラ|ヒスイ|ガラル|パルデア)のすがた\)$/u);
  return variant?[value,variant[2]+variant[1]]:[value];
}

function gamePair(line,aliases){
  const row=line.match(/^(.+?)通常最大(?:CP)?:?(\d{2,4})(?:天候)?ブースト(?:時)?(?:CP)?:?(\d{2,4})$/u);
  if(!row||!aliases.some(a=>row[1].startsWith(a)&&weather.test(row[1].slice(a.length))))return;
  return row.slice(2);
}

function rakuPair(line,aliases,label){
  const row=line.match(/^(?:#\d{3,4})?(.+?)個体値100%(?:CP)?:?(\d{2,4})天候ブースト(?:時)?(?:CP)?:?(\d{2,4})(?:対策ポケモン)?(?:最低\d+人)?$/u);
  if(!row||!aliases.some(a=>row[1].startsWith(a)&&types.test(row[1].slice(a.length))))return;
  // 一部の特別な姿の個別ページでは、表だけが通常の名前で掲載される。
  const title=label.replace(/^ポケらく[｜|]/u,'');
  for(const a of aliases){
    const offset=title.indexOf(a);
    if(offset<0)continue;
    if(/(?:シャドウ|メガ|コピー|アーマード|アローラ|ヒスイ|ガラル|パルデア|ゲンシ|ダイマックス|キョダイマックス)$/.test(title.slice(0,offset)))return;
    if(title[offset+a.length]==='(')return;
  }
  return row.slice(2);
}

export function verifiedCP(name,sources){
  if(typeof name!=='string'||!Array.isArray(sources))return '';
  const aliases=names(name);
  if(!aliases.length)return '';
  const sites=new Set();
  let agreed='';
  for(const s of sources){
    if(!s||typeof s.url!=='string'||typeof s.text!=='string')continue;
    const parse=gameWith.test(s.url)?gamePair:raku.test(s.url)?rakuPair:null;
    if(!parse)continue;
    const label=typeof s.label==='string'?norm(s.label):'';
    for(const raw of s.text.split(/\r?\n/)){
      const pair=parse(norm(raw),aliases,label);
      if(!pair)continue;
      const [normal,boosted]=pair;
      if(/^0/.test(normal)||/^0/.test(boosted)||+normal>=+boosted)return '';
      const result=`通常 ${normal} ／ 天気の影響あり ${boosted}`;
      if(agreed&&agreed!==result)return '';
      agreed=result;
      sites.add(new URL(s.url).hostname);
    }
  }
  return sites.size>=2?agreed:'';
}
