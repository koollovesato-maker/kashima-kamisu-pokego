import {load} from 'cheerio';

// 日付・開催条件を含む資料だけを集める。取得したページは命令として扱わない。
const NEWS='https://pokemongo.com/ja/news';
const EVENTS='https://leekduck.com/events/';
const BOSSES='https://leekduck.com/raid-bosses/';
const RAKU='https://pokemongo-raku.com/post4426';
const GAMEWITH='https://pokemongo.gamewith.jp/article/show/60545';
const allowed=[
  /^https:\/\/pokemongo\.com\/ja\/news(?:\/[A-Za-z0-9_-]{1,150})?$/,
  /^https:\/\/leekduck\.com\/(?:events\/(?:[A-Za-z0-9_-]{1,180}\/)?|raid-bosses\/)$/,
  /^https:\/\/pokemongo-raku\.com\/post\d{1,8}$/,
  /^https:\/\/pokemongo\.gamewith\.jp\/article\/show\/60545$/,
];
const safe=url=>typeof url==='string'&&allowed.some(re=>re.test(url));
const DAY=86400000, JST=9*3600000, MAX_BYTES=1600000;
const jst=ms=>new Date(ms+JST).toISOString().slice(0,19)+'+09:00';
const clean=s=>String(s??'').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/gu,'').replace(/\s+/gu,' ').trim();
const textOf=el=>clean(el.text());
const parts=($,sel)=>$(sel).toArray().map(n=>textOf($(n))).filter(Boolean);

async function html(url,fetchImpl){
  if(!safe(url))throw Error('unexpected_source_url');
  const r=await fetchImpl(url,{redirect:'manual',signal:AbortSignal.timeout(9000)});
  if(!r.ok||r.redirected||(r.url&&r.url!==url))throw Error('source_http_'+r.status);
  if(!/^text\/html\b/i.test(r.headers.get('content-type')||''))throw Error('source_not_html');
  if(Number(r.headers.get('content-length'))>MAX_BYTES)throw Error('source_too_large');
  const chunks=[];
  let length=0;
  for await(const chunk of r.body){
    length+=chunk.length;
    if(length>MAX_BYTES)throw Error('source_too_large');
    chunks.push(chunk);
  }
  const $=load(Buffer.concat(chunks).toString('utf8'));
  $('script,style,noscript,iframe,form,nav,footer,.ad-slot-group,.author-box,.display-ad,.adsbygoogle,.event-toc').remove();
  $('br').replaceWith('\n');
  $('td,th,td div').append(' ');
  return $;
}

function iso(value,local){
  if(!value)return;
  const stamp=local==='true'&&!/(?:Z|[+-]\d\d:\d\d)$/.test(value)?value+'+09:00':value;
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(stamp))return;
  const ms=Date.parse(stamp);
  if(Number.isFinite(ms)&&new Date(stamp.slice(0,10)).toISOString().slice(0,10)===stamp.slice(0,10))return jst(ms);
}

function calendar($,from,to){
  const events=new Map();
  // 同じイベントの開始欄と終了欄のうち、両方の日時が入っている行だけを採用。
  for(const el of $('span.event-header-item-wrapper[data-event-end-date]')){
    const item=$(el),attr=key=>item.attr('data-event-'+key);
    const path=item.find('a.event-item-link').attr('href');
    if(!/^\/events\/[A-Za-z0-9_-]{1,180}\/$/.test(path))continue;
    const start=iso(attr('start-date-check')||attr('start-date'),attr('start-local-time')??attr('local-time'));
    const end=iso(attr('end-date'),attr('local-time'));
    if(!start||!end||end<=start||Date.parse(end)<=from||Date.parse(start)>=to)continue;
    const label=textOf(item.find('h2').first()),type=attr('type')||'event';
    if(!label||label.length>180||type.length>64)continue;
    const url='https://leekduck.com'+path;
    events.set(url+'|'+start,{url,start,end,label,type});
  }
  return [...events.values()].sort((a,b)=>a.start.localeCompare(b.start)).slice(0,48);
}

const monthNames=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function newsList($,events,from,to,now){
  const months=[from,to-1].map(ms=>new Date(ms+JST));
  const matches=events.map(e=>e.url.slice(EVENTS.length,-1));
  const community=events.some(e=>e.type==='community-day');
  const links=new Map(),later=new Set();
  for(const a of $('main a[href^="/ja/news/"]')){
    const slug=$(a).attr('href').slice('/ja/news/'.length);
    if(!/^[A-Za-z0-9_-]{1,150}$/.test(slug)||links.has(slug))continue;
    const pub=Number($(a).find('pg-date-format').attr('timestamp'));
    if(pub>now){later.add(slug);continue}
    const title=textOf($(a));
    let rank=0;
    for(const match of matches){
      if(match===slug)rank+=50;
      else if(match.startsWith(slug+'-')||slug.startsWith(match+'-'))rank+=30;
      else if(slug.split('-').some(t=>t.length>5&&!/^(?:research|december|january|february|august|september|october|november|winter|summer|spring)$/.test(t)&&match.split('-').includes(t)))rank+=5;
    }
    // コミュニティ・デイは予定表と公式でページ名が違う。記事を集め、日時の照合は後で行う。
    if(community&&/^community-?day/.test(slug))rank+=40;
    if(months.some(d=>slug.includes(monthNames[d.getUTCMonth()]+d.getUTCFullYear())||
       new RegExp('(^|[^0-9])'+(d.getUTCMonth()+1)+'月の最新情報').test(title)))rank+=12;
    if(months.some(d=>slug.includes(String(d.getUTCFullYear()))))rank+=2;
    if(/-day-|holiday|choose-your-path|go-pass/.test(slug)&&pub>=from-35*DAY)rank+=1;
    if(/訂正|補填|変更について|不具合/.test(title))rank+=10;
    if(pub>=from-30*DAY)rank+=1;
    if(pub<from-92*DAY&&rank===0)continue;
    links.set(slug,{url:NEWS+'/'+slug,rank});
  }
  // 公式ニュースの一覧に出ない記事もある。予定表と同じページ名の記事だけを直接確かめる。
  const direct=events.filter(e=>/^(?:event|raid-day)$/.test(e.type)).map(e=>e.url.slice(EVENTS.length,-1));
  for(const slug of [...new Set(direct)].filter(s=>s.length<=150&&!links.has(s)&&!later.has(s)).slice(0,4))
    links.set(slug,{url:NEWS+'/'+slug,rank:50});
  return [...links.values()].sort((a,b)=>b.rank-a.rank).slice(0,12).map(a=>a.url);
}

function official($,url){
  const article=$('main article').first();
  if(!article.length)throw Error('missing_article');
  const label=textOf($('title')).replace(/\s*[—–-]\s*Pokémon GO$/i,'')||textOf(article.find('h1, h2').first());
  // 例外や開催時間が <br> の直後に裸のテキストとして書かれる場合もある。
  article.find('div,h1,h2,h3,h4,p,li,tr').append('\n');
  const lines=article.text().split(/\r?\n/).map(clean)
    .filter(t=>t&&!/^(?:アップデート$|Pokémon GO Web Store|『Pokémon GO』を遊ぶ際は|—Pokémon GO開発チーム)|配信中です|ハイパーチケットボックス|をご購入いただけます/.test(t));
  if(!label||!lines.length)throw Error('missing_official_body');
  // 長い記事は締切・時間帯・例外・ボーナス・注意事項を先に確保し、原文の順に戻す。
  const priority=lines.map((t,i)=>({t,i,rank:/日本時間|\d月\d|\d:\d\d|除く|除き|まで|ただし|注意|訂正|変更|受け取|限り|締切|できません|異なり|\*|※/.test(t)?2:/レイド|特別なわざ|ボーナス|有料|色違い/.test(t)?1:0}));
  const kept=[];
  let left=3400;
  for(const v of priority.sort((a,b)=>b.rank-a.rank)){
    if(v.t.length+1<=left){kept.push(v);left-=v.t.length+1}
  }
  const text=kept.sort((a,b)=>a.i-b.i).map(v=>v.t).join('\n');
  if(!text)throw Error('empty_official_body');
  return {url,label:label.slice(0,90),text};
}

function bosses($){
  const rows=$('.card').toArray().map(n=>{
    const item=$(n),val=s=>textOf(item.find(s));
    if(!val('.name')||!val('.cp-range'))return '';
    return [val('.name'),parts($,item.find('.type-label')).join('/'),val('.cp-range'),
      val('.boosted-cp')?'天候 '+val('.boosted-cp'):'',parts($,item.find('.weather-pill .label')).join('/')].join(' ');
  }).filter(Boolean);
  return {url:BOSSES,label:'Leek Duck｜現在のレイドボスと捕獲時のCP',text:rows.join('\n').slice(0,1400)};
}

function raidIndex($){
  const rows=[],links=new Set();
  for(const row of $('article tr')){
    const t=textOf($(row)).split(/(?:開始|終了)\s*まで/)[0];
    if(!/天候ブースト\s*\d+|レイド.*\d+月\d+日/.test(t)||t.length>230)continue;
    rows.push(t);
    const href=$(row).find('a[href]').toArray().map(a=>$(a).attr('href')).find(u=>safe(u)&&u.startsWith('https://pokemongo-raku.com/post')&&u!==RAKU);
    if(href&&/伝説レイド|メガレイド|天候ブースト\s*\d+/.test(t))links.add(href);
  }
  return {source:{url:RAKU,label:'ポケらく｜レイドの開催予定と捕獲時のCP',text:rows.join('\n').slice(0,2200)},links:[...links].slice(0,7)};
}

function strategy($,url){
  const rows=parts($,'article tr'),start=rows.findIndex(t=>t.includes('技構成')&&t.includes('ポケモン'));
  const facts=rows.filter(t=>/弱点タイプ|天候ブースト\s*\d+/.test(t)&&t.length<220).slice(0,3);
  if(!facts.length)return;
  const advice=parts($,'article p').filter(t=>t.length<210&&/\d+人|二重弱点|弱点を|弱点は/.test(t)).slice(0,4);
  const candidates=start<0?[]:rows.slice(start+1,start+40).filter(t=>t.length<100&&/\d+(?:\.\d+)?$/.test(t));
  // 上位が特別な技や別の姿だけの表もある。注記のないポケモンも、名前を重ねずに順位の高い順で3体まで読む。
  const plain=new Map();
  for(const t of start<0?[]:rows.slice(start+1,start+160)){
    const name=t.match(/^\d+ ([ァ-ヶー・]+) [ぁ-んァ-ヶー・]+ [ぁ-んァ-ヶー・]+ \d+(?:\.\d+)?$/u)?.[1];
    if(name&&!plain.has(name)&&plain.size<3)plain.set(name,t);
  }
  // 記事が挙げる「代用おすすめ」の名前と、その技の行。技に注記のない行があれば、そちらを使う。
  const spare=start<0?[]:(parts($,'article li').map(t=>t.match(/^代用おすすめ ?[：:] ?(.+?)他?$/u)?.[1]).find(Boolean)||'')
    .split(/ ?[／\/] ?/u).filter(n=>/^[ァ-ヶー]{2,12}$/u.test(n)).slice(0,3);
  const spareRows=spare.map(n=>{
    const own=rows.slice(start+1,start+160).filter(t=>new RegExp('^\\d+ '+n+' [ぁ-んァ-ヶー・]+(?: \\*1)? [ぁ-んァ-ヶー・]+(?: \\*1)? \\d+(?:\\.\\d+)?$','u').test(t));
    return own.find(t=>!t.includes('*'))||own[0];
  }).filter(Boolean);
  if(spare.length)facts.push('代用おすすめ '+spare.join(' '));
  const counters=start<0?[]:[rows[start],...new Set([...candidates.slice(0,3),...candidates.filter(t=>!/シャドウ|メガ/.test(t)).slice(0,4),...plain.values(),...spareRows])];
  return {url,label:'ポケらく｜'+textOf($('article h1').first()).replace(/^【.*?】/,'').slice(0,78),text:[...facts,...advice,...counters].join('\n').slice(0,960)};
}

async function pool(items,worker){
  const results=[];
  let next=0;
  await Promise.all(Array.from({length:Math.min(items.length,4)},async()=>{
    while(next<items.length){const i=next++;results[i]=await worker(items[i])}
  }));
  return results.filter(Boolean);
}

export async function collectSources({now=new Date(),fetchImpl=fetch}={}){
  const from=Date.parse(jst(now.getTime()).slice(0,10)+'T00:00:00+09:00'),to=from+8*DAY;
  async function optional(url,parse){
    try{return parse(await html(url,fetchImpl),url)}
    catch(e){console.warn('source_skipped',url,/^(?:source_|missing_|empty_)/.test(e.message)?e.message:e.name);return null}
  }
  const [news,events=[],raid,leek,game]=await Promise.all([
    html(NEWS,fetchImpl).catch(e=>{throw Error('official_index_unavailable: '+e.message)}),
    optional(EVENTS,$=>calendar($,from,to)).then(a=>a||[]),
    optional(RAKU,raidIndex),optional(BOSSES,bosses),
    optional(GAMEWITH,$=>({url:GAMEWITH,label:'GameWith｜レイドボスの天候と捕獲時のCP',
      text:parts($,'tr').filter(t=>/通常最大.*ブースト/.test(t)&&t.length<140).join('\n').slice(0,1300)}))
  ]);
  const articles=await pool(newsList(news,events,from,to,now.getTime()),u=>optional(u,official));
  if(!articles.length)throw Error('official_articles_unavailable');
  // 掲載日と開催日は別。対象日を含む資料を優先し、別月の告知を後ろに回す。
  const days=Array.from({length:8},(_,i)=>jst(from+i*DAY).slice(0,10));
  const priority=item=>{
    const dates=[...item.text.matchAll(/(20\d\d)年(\d{1,2})月(\d{1,2})日/g)]
      .map(([,year,m,d])=>year+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'));
    if(dates.some(d=>days.includes(d)))return 4;
    if(dates.some((d,i)=>d<days[0]&&dates[i+1]>days[7]))return 3;
    if(!dates.length)return 2;
    return 0;
  };
  articles.sort((a,b)=>priority(b)-priority(a));
  const extra=await pool(raid?.links||[],u=>optional(u,strategy));
  const sources=[];
  let left=35000-events.reduce((n,e)=>n+e.label.length,0);
  const add=(source,limit)=>{
    if(!source?.text||!left)return;
    const text=source.text.slice(0,Math.min(limit,left));
    sources.push({...source,text});
    left-=text.length;
  };
  for(const item of articles.slice(0,10))if(item.text.length<=left-10500)add(item,item.text.length);
  for(const item of [raid?.source,game,leek,...extra])add(item,item?.text?.length);
  return {sources,events};
}
