import {verifiedCP} from '../cloud/raid-check.mjs';

const calendar='https://leekduck.com/events/';
const index='https://pokemongo-raku.com/post4426';
const official='https://pokemongo.com/ja/news/';
const game='https://pokemongo.gamewith.jp/article/show/60545';
const norm=s=>s.normalize('NFKC').replace(/\s+/gu,'');
const types='(?:ノーマル|ほのお|みず|でんき|くさ|こおり|かくとう|どく|じめん|ひこう|エスパー|むし|いわ|ゴースト|ドラゴン|あく|はがね|フェアリー)';
// 種族名だけを対照する。開催日は毎回、表とカレンダーで別々に確認する。
// https://github.com/PokeAPI/pokeapi/blob/master/data/v2/csv/pokemon_species_names.csv
const species=new Map((
  'Ho-Oh:ホウオウ Lugia:ルギア Dialga:ディアルガ Palkia:パルキア Skarmory:エアームド Glalie:オニゴーリ '+
  'Mewtwo:ミュウツー Articuno:フリーザー Zapdos:サンダー Moltres:ファイヤー Raikou:ライコウ Entei:エンテイ Suicune:スイクン '+
  'Tornadus:トルネロス Thundurus:ボルトロス Landorus:ランドロス Falinks:タイレーツ Latias:ラティアス Latios:ラティオス '+
  'Froslass:ユキメノコ Mawile:クチート Steelix:ハガネール Reshiram:レシラム Zekrom:ゼクロム Kyurem:キュレム '+
  'Regirock:レジロック Regice:レジアイス Registeel:レジスチル Regigigas:レジギガス Regieleki:レジエレキ Regidrago:レジドラゴ '+
  'Kyogre:カイオーガ Groudon:グラードン Rayquaza:レックウザ Heatran:ヒードラン Cresselia:クレセリア Darkrai:ダークライ '+
  'Cobalion:コバルオン Terrakion:テラキオン Virizion:ビリジオン Xerneas:ゼルネアス Yveltal:イベルタル Solgaleo:ソルガレオ Lunala:ルナアーラ '+
  'Gengar:ゲンガー Gyarados:ギャラドス Aerodactyl:プテラ Scizor:ハッサム Heracross:ヘラクロス Houndoom:ヘルガー Tyranitar:バンギラス '+
  'Sceptile:ジュカイン Blaziken:バシャーモ Swampert:ラグラージ Gardevoir:サーナイト Aggron:ボスゴドラ Medicham:チャーレム Manectric:ライボルト '+
  'Banette:ジュペッタ Absol:アブソル Salamence:ボーマンダ Metagross:メタグロス Lopunny:ミミロップ Garchomp:ガブリアス Lucario:ルカリオ'
).split(' ').map(p=>p.split(':')));

// 攻めるタイプごとの相性。順に「弱点」「効きにくい」「ほとんど効かない」。
const chart=Object.fromEntries((
  'ノーマル:かくとう::ゴースト ほのお:みず,じめん,いわ:ほのお,くさ,こおり,むし,はがね,フェアリー: みず:でんき,くさ:ほのお,みず,こおり,はがね: '+
  'でんき:じめん:でんき,ひこう,はがね: くさ:ほのお,こおり,どく,ひこう,むし:みず,でんき,くさ,じめん: こおり:ほのお,かくとう,いわ,はがね:こおり: '+
  'かくとう:ひこう,エスパー,フェアリー:むし,いわ,あく: どく:じめん,エスパー:くさ,かくとう,どく,むし,フェアリー: じめん:みず,くさ,こおり:どく,いわ:でんき '+
  'ひこう:でんき,こおり,いわ:くさ,かくとう,むし:じめん エスパー:むし,ゴースト,あく:かくとう,エスパー: むし:ほのお,ひこう,いわ:くさ,かくとう,じめん: '+
  'いわ:みず,くさ,かくとう,じめん,はがね:ノーマル,ほのお,どく,ひこう: ゴースト:ゴースト,あく:どく,むし:ノーマル,かくとう '+
  'ドラゴン:こおり,ドラゴン,フェアリー:ほのお,みず,でんき,くさ: あく:かくとう,むし,フェアリー:ゴースト,あく:エスパー '+
  'はがね:ほのお,かくとう,じめん:ノーマル,くさ,こおり,ひこう,エスパー,むし,いわ,ドラゴン,はがね,フェアリー:どく フェアリー:どく,はがね:かくとう,むし,あく:ドラゴン'
).split(' ').map(l=>{const [name,...rest]=l.split(':');return [name,rest.map(v=>v.split(',').filter(Boolean))]}));
// 参考にする表の「弱点タイプ」はおすすめの一部だけなので、ボスのタイプから全部の弱点を求める。
export function weaknesses(own,listed=[]){
  const score=t=>own.reduce((n,o)=>n+(chart[o][0].includes(t)?1:chart[o][1].includes(t)?-1:chart[o][2].includes(t)?-2:0),0);
  const all=Object.keys(chart).filter(t=>score(t)>0).map(t=>t+(score(t)>1?' x2':''));
  if(!listed.every(t=>all.includes(t)))return listed;
  const order=t=>(t.endsWith(' x2')?0:2)+(listed.includes(t)?0:1);
  return all.sort((a,b)=>order(a)-order(b)||listed.indexOf(a)-listed.indexOf(b));
}

function bossName(en){
  const m=en.match(/^(Shadow |Mega )?(Therian Forme |Incarnate Forme )?([A-Za-z-]+)$/);
  if(!m||!species.has(m[3]))return '';
  const form=m[2]==='Therian Forme '?'(れいじゅう)':m[2]?'(けしん)':'';
  if(form&&!/^(Tornadus|Landorus|Thundurus)$/.test(m[3]))return '';
  return (m[1]==='Shadow '?'シャドウ':m[1]?'メガ':'')+species.get(m[3])+form;
}
// 「A, B, and C (Therian Formes)」のように、同じ期間の複数のボスが一つの予定にまとまることがある。
function bossNames(label){
  const all=label.match(/ \((Therian|Incarnate) Formes\)$/);
  const list=(all?label.slice(0,all.index):label).split(/, and |, | and /).map(p=>{
    const m=p.match(/^(.+?) \((Therian|Incarnate) Forme\)$/),form=all?.[1]||m?.[2];
    return bossName((form?form+' Forme ':'')+(m?m[1]:p));
  });
  return list.every(Boolean)?list:[];
}
function hourTitle(names){
  if(names.length===1)return 'レイドアワー '+names[0];
  const form=names[0].match(/\((.+)\)$/)?.[1];
  return 'レイドアワー '+names.map(n=>n.replace(/\(.+\)$/,'')).join('・')+(form?'('+form+'フォルム)':'');
}
const md=d=>Number(d.slice(5,7))+'月'+Number(d.slice(8,10))+'日';
const weekday=d=>md(d)+'('+'日月火水木金土'[new Date(d).getUTCDay()]+')';
const hm=d=>d.slice(11,16).replace(/^0/,'');
const when=/^(.+?) (\d+月\d+日\([日月火水木金土]\)) (\d{1,2}:\d\d) [〜~] (\d+月\d+日\([日月火水木金土]\)) (\d{1,2}:\d\d)(?: 終了)?$/u;
function agrees(rows,title,e,exact=false){
  return rows.some(r=>r[1]===title&&r[2]===weekday(e.start.slice(0,10))&&r[4]===weekday(e.end.slice(0,10))&&
    (!exact||(r[3].padStart(5,'0')===e.start.slice(11,16)&&r[5].padStart(5,'0')===e.end.slice(11,16))));
}
// イベントの期間と各ジムの開催時刻は別。公式一覧の衣装・飾りまで読めたものに限る。
function eventRaids(e,sources,add){
  const s=sources.find(s=>s.url.startsWith(official)&&e.url===calendar+s.url.slice(official.length)+'/');
  if(!s)return;
  const stamp=t=>t.slice(0,4)+'年'+md(t)+hm(t);
  const dates=s.text.split('\n').slice(0,5).map(l=>l.replace(/日0(?=\d:)/g,'日'));
  if(!dates.includes('日本時間'+stamp(e.start)+'から'+stamp(e.end)+'まで'))return;
  if(/(?:限定開催|地域限定|一部の地域|一部の都市|日本を除|現地会場)/.test(s.text))return;
  const body=s.text.split(/\nレイドバトル\n以下のポケモンが「?レイドバトル」?に登場します。\n/);
  if(body.length!==2||/(?:時間帯|除き|除く|休止|中止|開催されません)/.test(body[1].slice(0,400)))return;
  let stars='';
  for(const l of body[1].split('\n')){
    if(/^[13]つ星レイド$/.test(l)){stars=l;continue}
    const m=l.match(/^(?:([ァ-ヶー]+(?:衣装|飾り))をつけた)?「([ァ-ヶー・]{2,20})」\*?$/u);
    if(!stars||!m)break;
    const name=m[1]?m[2]+'（'+m[1]+'）':m[2];
    add(name,stars+'。イベントは'+md(e.start)+hm(e.start)+'〜'+md(e.end)+hm(e.end)+'です。各ジムの時間を確認してください。',s.url);
  }
}
function content(name,sources,urls){
  const cp=verifiedCP(name,sources);
  if(cp)urls.add(game);
  const out={weak:'',party:'',counters:[],tip:'',cp};
  const afterName=new RegExp('^('+types+'{1,2})(?:\\d+時-\\d+時(?:除く)?)?個体値100%');
  const ownTypes=text=>{
    for(const l of text.split('\n')){
      const row=norm(l).replace(/^#\d{3,4}/,'');
      const m=row.startsWith(name)&&row.slice(name.length).match(afterName);
      if(m)return m[1].match(new RegExp(types,'g'));
    }
  };
  const setWeak=list=>{
    if(!list.length)return;
    out.weak=list.map(t=>t.replace(' x2','（特に効果があります）')).join('、');
    out.tip=list[0].split(' ')[0]+'タイプの技を覚えたポケモンを、バトルの前に選んでおきましょう。';
  };
  const s=sources.find(s=>{
    if(!/^https:\/\/pokemongo-raku\.com\/post\d+$/.test(s.url)||s.url===index)return false;
    const title=norm(s.label||'').replace(/^ポケらく\|/,'');
    if(!title.startsWith(name)||!/^(?:レイド)?対策ポケモン/.test(title.slice(name.length)))return false;
    return Boolean(ownTypes(s.text));
  });
  if(!s){
    // 攻略の記事がまだないボスも、一覧表に同じ名前とタイプがあれば弱点は案内できる。
    const own=ownTypes(sources.find(s=>s.url===index)?.text||'');
    if(own)setWeak(weaknesses(own));
    return out;
  }
  urls.add(s.url);
  const weak=s.text.match(/^弱点タイプ (.+)$/m)?.[1];
  if(weak&&new RegExp('^'+types+'(?: x2)?(?: '+types+'(?: x2)?){0,3}$').test(weak)){
    setWeak(weaknesses(ownTypes(s.text),weak.match(new RegExp(types+'(?: x2)?','g'))));
  }
  const standard=s.text.split('\n').filter(l=>!s.text.includes('スーパーメガ')||(!l.includes('スーパーメガ')&&l.includes('通常の')));
  const n=standard.join('。').split('。').find(l=>/(?:わからない|分からない|様々な|いろいろな)/.test(l)&&/\d+人以上.*おすすめ/.test(l))?.match(/(\d{1,2})人以上/);
  if(n)out.party='初めて会う人と組むなら、'+n[1]+'人以上が目安です。';
  // 覚え方に条件がある技や別の姿の注記を消してしまわないよう、単純な行だけを使う。
  const moves=/^\d+ ([ァ-ヶー・]+) ([ぁ-んァ-ヶー・]+) ([ぁ-んァ-ヶー・]+) \d+(?:\.\d+)?$/gmu;
  // 同じポケモンが技違いで並ぶときは、順位の高いほうだけを使う。
  const best=new Map();
  for(const m of s.text.matchAll(moves))if(!best.has(m[1]))best.set(m[1],m[1]+'（'+m[2]+'、'+m[3]+'）');
  out.counters=[...best.values()].slice(0,3);
  // 記事が「代用おすすめ」に挙げたポケモン。上の3体と重なるものは除き、特別な覚え方の技（*1）には「＊」を付ける。
  const shown=[...best.keys()].slice(0,3);
  const spare=(s.text.match(/^代用おすすめ (.+)$/m)?.[1].split(' ')||[]).filter(n=>/^[ァ-ヶー]{2,12}$/u.test(n)&&!shown.includes(n));
  if(shown.length&&spare.length)out.substitutes=[...new Set(spare)].slice(0,3).map(n=>{
    const rows=[...s.text.matchAll(new RegExp('^\\d+ '+n+' ([ぁ-んァ-ヶー・]+)( \\*1)? ([ぁ-んァ-ヶー・]+)( \\*1)? \\d+(?:\\.\\d+)?$','gmu'))];
    const m=rows.find(m=>!m[2]&&!m[4])||rows[0];
    return m?n+'（'+m[1]+(m[2]?'＊':'')+'、'+m[3]+(m[4]?'＊':'')+'）':n;
  });
  return out;
}

export function raidsFor(date,{sources,events}){
  const result={raids:[],urls:[]}, urls=new Set();
  if(!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return result;
  const start=date+'T00:00:00+09:00', end=date+'T23:59:59+09:00';
  const active=events.filter(e=>e.url.startsWith(calendar)&&[e.start,e.end].every(t=>t.endsWith('+09:00')&&Number.isFinite(Date.parse(t)))&&e.start<e.end&&e.start<=end&&e.end>start);
  const lines=(sources.find(s=>s.url===index)?.text||'').split('\n').map(l=>l.normalize('NFKC').trim());
  const rows=lines.map(l=>l.match(when)).filter(Boolean);
  function add(name,window,source){
    if(!name||result.raids.length>=18||result.raids.some(r=>r.name===name))return;
    if(source)urls.add(source);
    urls.add(calendar);
    result.raids.push({name,window,...content(name,sources,urls)});
  }
  const special=active.filter(e=>e.type==='raid-day');
  const jp=Number(date.slice(0,4))+'年'+md(date);
  const clone=rows.find(r=>r[1]==='コピースペシャルレイドデイ'&&r[2]===weekday(date)&&r[4]===weekday(date));
  const notice=sources.find(s=>s.url.startsWith(official)&&s.text.includes(jp+'（全日）')&&/シーズン[^\n]+開催されません/.test(s.text));
  if(special.length||clone||notice){
    // 特別な日は通常の予定が止まり得る。例外を確認できない場合も通常分は表示しない。
    const e=special.find(e=>notice&&e.url===calendar+notice.url.slice(official.length)+'/'&&agrees(rows,'コピースペシャルレイドデイ',e,true));
    if(!e||!clone||!notice.text.includes('コピースペシャルレイドデイ'))return result;
    const split=notice.text.match(new RegExp('日本時間'+jp+'の(\\d\\d:\\d\\d)頃から(\\d\\d:\\d\\d)頃で、日本時間(\\d\\d:00)から(\\d\\d:00)までの時間は除きます。\\n([\\s\\S]+?)\\n日本時間'+jp+'\\3から\\4まで、以下のポケモンが「レイドバトル」に登場します。\\n伝説レイドバトル\\n「アーマードミュウツー」'));
    if(!split||!(split[1]<split[3]&&split[3]<split[4]&&split[4]<split[2]&&split[2]<='23:59'))return result;
    const [,first,last,a,b,block]=split;
    const featured={start:date+'T'+a+':00+09:00',end:date+'T'+b+':00+09:00'};
    if(agrees(rows,'アーマードミュウツー 伝説レイド',featured,true))add('アーマードミュウツー',a+'〜'+b,notice.url);
    for(const [,name] of block.matchAll(/^「(コピー[ァ-ヶー]+)」$/gmu)){
      const except=Number(a.slice(0,2))+'時-'+Number(b.slice(0,2))+'時除く個体値100%';
      if(lines.some(l=>new RegExp('^#\\d{3,4}'+name+types+'{1,2}'+except).test(norm(l))))
        add(name,first+'ごろ〜'+a+'、'+b+'〜'+last+'ごろ',notice.url);
    }
  }else for(const e of active){
    if(e.type!=='raid-battles')continue;
    const match=e.label.match(/^(.+?) in (5-star Raid Battles|Mega Raids|Shadow Raids)$/i);
    if(!match)continue;
    const names=bossNames(match[1]),kind=match[2].toLowerCase();
    if(!names.length||names.some(name=>(kind==='mega raids')!==name.startsWith('メガ')||(kind==='shadow raids')!==name.startsWith('シャドウ')))continue;
    const hour=active.find(h=>h.type==='raid-hour'&&h.label.endsWith(' Raid Hour')&&bossNames(h.label.slice(0,-10)).join()===names.join()&&
      h.start>=e.start&&h.end<=e.end&&h.start.slice(0,10)===date&&h.end.slice(0,10)===date&&agrees(rows,hourTitle(names),h,true));
    for(const name of names){
      const titles=name.startsWith('シャドウ')?[name.slice(4)+' シャドウ伝説レイド']:name.startsWith('メガ')?[name+' メガレイド',name+' 伝説メガレイド']:[name+' 伝説レイド'];
      if(!titles.some(title=>agrees(rows,title,e)))continue;
      // 表とカレンダーで終了時刻が異なる日は、推測で終了時刻を載せない。
      let window=md(e.start)+'〜'+md(e.end)+'。時間はジムごとに確認してください。';
      if(hour)window=md(e.start)+'〜'+md(e.end)+'。今日は'+hm(hour.start)+'〜'+hm(hour.end)+'にレイドアワーがあります。';
      add(name,window,index);
    }
  }
  if(result.raids.length)urls.add(index);
  if(!special.length&&!clone&&!notice)for(const e of active)if(e.type==='event')eventRaids(e,sources,add);
  result.urls=[...urls];
  return result;
}
