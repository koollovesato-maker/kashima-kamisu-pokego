import {raidsFor} from './raids.mjs';
import {dateJST,validateGuide} from '../cloud/rules.cjs';
const official='https://pokemongo.com/ja/news/';
const calendar='https://leekduck.com/events/';
const md=t=>Number(t.slice(5,7))+'月'+Number(t.slice(8,10))+'日';
const hm=t=>t.slice(11,16);
const active=(e,d)=>e.start<d+'T23:59:59+09:00'&&e.end>d+'T00:00:00+09:00';
const titleOf=s=>s.label.replace(/【[^】]*】/g,'').replace(/ポケGO/gi,'ポケモンGO')
  .replace(/100[%％]CP/ig,'捕まえるときのCP').replace(/討伐人数/g,'参加人数の目安')
  .replace(/立ち回り/g,'遊び方').slice(0,84).trim();

function matchNews(e,articles){
  const slug=e.url.slice(calendar.length,-1);
  const stamp=t=>t.slice(0,4)+'年'+md(t)+hm(t);
  return articles.find(a=>{
    const code=a.url.slice(official.length);
    // コミュニティ・デイだけはページ名が違うため、公式の見出しと開催日時の一文で照合する。
    const community=e.type==='community-day'&&/^community-?day/.test(code)&&/「コミュニティ・デイ/.test(a.label);
    const same=code===slug||(code.startsWith('choose-your-path-')&&slug.startsWith(code+'-'));
    if(!same&&!community)return false;
    const clean=a.text.replace(/\s+/g,'').replace(/[(（][月火水木金土日][)）]/g,'');
    if(e.type==='raid-day'&&a.text.includes(e.start.slice(0,4)+'年'+md(e.start)+'（全日）'))return true;
    const start=stamp(e.start),end=stamp(e.end);
    if(e.start.slice(0,10)===e.end.slice(0,10)&&clean.includes('日本時間'+start+'から'+hm(e.end)+'まで'))return true;
    return !community&&clean.includes(start)&&clean.includes(end);
  });
}
function describe(e,article,date){
  const {text}=article;
  const sameDay=e.start.slice(0,10)===e.end.slice(0,10);
  const first=e.start.startsWith(date),last=e.end.startsWith(date);
  const time=sameDay?hm(e.start)+'〜'+hm(e.end):first?hm(e.start)+'から':last?hm(e.end)+'まで':'開催中';
  let title=text.split('\n').slice(1,4).find(t=>t.length>=3&&t.length<=29&&/イベント$|デイ$|ウィーク$|フェスティバル$/.test(t));
  if(e.type==='go-pass')title=text.match(/「(GOパス[：:]\d+月)」/)?.[1];
  if(!title&&e.type==='choose-your-path'&&text.includes('選べるタイムチャレンジ'))title='選べるタイムチャレンジ';
  const day=article.label.match(/「(コミュニティ・デイ(?:（復刻）)?)」：「([ァ-ヶー・]{2,15})」$/);
  if(e.type==='community-day'){
    if(!day)return;
    title=day[1]+'：'+day[2];
  }
  if(!title){
    // 公式の記事では、開催日時のすぐ上の行にイベント名が書かれる。
    const lines=text.split('\n').slice(0,6),at=lines.findIndex(l=>l.replace(/\s+/g,'').startsWith('日本時間'+e.start.slice(0,4)+'年'+md(e.start)+hm(e.start)));
    const name=at>1?lines[at-1].replace(/^「([^「」]+)」$/,'$1').replace(/^「([ァ-ヶー・]+)」の「([^「」]+デイ)」$/,'$1の$2'):'';
    if(name.length>=3&&name.length<=29&&!/[。！？!?「」]/.test(name))title=name;
  }
  if(!title)title=article.label.match(/「([^」]{2,26})」(?:を開催|が開催|で、|が登場|開催)/)?.[1];
  if(!title)return;
  const period=md(e.end)+hm(e.end)+'まで';
  let detail='公式のお知らせで対象ポケモンと遊べる時間を確認しましょう。';
  let shiny='',budget='';
  if(title==='選べるタイムチャレンジ'&&text.includes('「探索」、「ポケモンをつかまえる」、「バトル」')){
    detail='探索、ポケモンをつかまえる、バトルの中から自分に合うコースを選びます。受け取った場所によって期限が変わるので、ゲーム画面で確認しましょう。';
  }
  if(e.type==='go-pass')detail='達成したランクの報酬を確認しましょう。ポイントを集める期限と報酬を受け取る期限は別に確認してください。';
  if(text.includes('無料の「GOパス」')&&text.includes('「GOパスデラックス」')&&/米ドル|有料版/.test(text))
    budget='「'+title+'」のGOパスは無料で進められます。追加の特典が付く「GOパスデラックス」は有料です。';
  const debut=text.match(/初登場となる色違いの「([ァ-ヶー・]{2,15})」と出会える/);
  if(debut)shiny='「'+title+'」では、運が良ければ色違いの'+debut[1]+'に出会えます。見つけたらタップして色を確認しましょう。';
  if(title==='ウィンターイベント'&&text.includes('ホリデー衣装をつけた「モンジャラ」')&&text.includes('ホリデー衣装をつけた「ウパー（パルデアのすがた）」'))
    detail='ホリデー衣装を着たモンジャラやウパー（パルデアのすがた）が登場します。いつもと姿が違うので、送る前に衣装を確認しましょう。';
  const hatch=text.match(/「([ァ-ヶー・]{2,15})」が(\d{1,2}km)タマゴからたくさんかえりやすくなります/);
  if(hatch){
    detail=hatch[2]+'タマゴから'+hatch[1]+'がかえりやすくなります。'+
      (/^タマゴがかえる距離が1\/2に\*?$/m.test(text)?'かえるまでに歩く距離は、いつもの半分です。':'')+'タマゴを「ふかそうち」に入れてから歩きましょう。';
    if(text.includes('色違いの「'+hatch[1]+'」がタマゴからかえりやすくなる'))
      shiny='「'+title+'」では、色違いの'+hatch[1]+'がタマゴからかえりやすくなります。';
    if(/「タイムチャレンジ」が無料で登場/.test(text)&&text.includes('有料の「タイムチャレンジ」'))
      budget='「'+title+'」には無料のタイムチャレンジがあります。追加の特典が付くタイムチャレンジは有料です。';
  }
  if(e.type==='community-day'){
    const name=day[2];
    detail=text.includes('「'+name+'」が野生でいつもより多く出現します')?name+'がたくさん登場します。':'公式のお知らせで登場するポケモンを確認しましょう。';
    const move=text.match(/日本時間(\d{4}年\d{1,2}月\d{1,2}日)(\d\d:\d\d)までに「([ァ-ヶー・]+)」(?:（[^）]*）)?を「([ァ-ヶー・]+)」に進化させると、特別な(?:スペシャル|ノーマル)アタック「([ァ-ヶー・]+)」を覚えます/);
    if(move&&move[1]===e.end.slice(0,4)+'年'+md(e.end))
      detail+=move[2]+'までに'+move[3]+'を'+move[4]+'に進化させると、特別なわざ「'+move[5]+'」を覚えます。';
    if(text.includes('色違いの「'+name+'」と出会いやすく'))
      shiny='「'+title+'」では、運が良ければ色違いの'+name+'に出会えます。見つけたらタップして色を確認しましょう。';
    if(/「スペシャルリサーチ」を体験できるチケットを[\d.]+米ドル/.test(text))
      budget='「スペシャルリサーチ」のチケットは有料です。買わなくても、登場する'+name+'をつかまえて楽しめます。';
  }
  if(e.type==='raid-day'){
    const count=text.match(/無料の「レイドパス」が最大(\d+)個もらえます/);
    if(count)budget='ジムのフォトディスクを回すと、無料のレイドパスをこの日最大'+count[1]+'個受け取れます。';
    if(!text.includes('コピースペシャルレイドデイ'))
      return {title,time,detail:'ゲーム内のお知らせで、登場するボスと参加方法を確認しましょう。一緒に挑む人とは、ジムの名前と始める時刻を先に決めておくと安心です。',shiny,budget,article,rank:100};
    if(text.includes('色違いの「アーマードミュウツー」や色違いの「コピーポケモン」は登場しません'))
      shiny='このイベントでは、アーマードミュウツーとコピーポケモンの色違いは登場しません。';
    return {title,time:'時間帯に注意',detail:'時間帯で登場するボスが替わります。ジムに表示されるボスと終了時刻を確かめてから参加しましょう。',shiny,budget,article,rank:100};
  }
  return {title,time,detail:(last||sameDay?'':period+'。')+detail,shiny,budget,article,rank:(sameDay?80:last?65:first?55:25)-(e.type==='go-pass'?20:0)};
}
function addCalendarItems(date,events,steps){
  const labels={'raid-hour':'レイドアワー','pokémon-spotlight-hour':'スポットライトアワー','max-mondays':'マックスマンデー'};
  for(const e of events){
    if(!labels[e.type]||!e.start.startsWith(date)||!e.end.startsWith(date))continue;
    const time=hm(e.start)+'〜'+hm(e.end);
    const title=labels[e.type];
    const detail=e.type==='max-mondays'?'パワースポットで、登場するポケモンと参加に必要なマックス粒子を確認しておきましょう。':
      e.type==='raid-hour'?'レイドが始まる前に、参加するジムと集合時間を決めましょう。':'ボールとポケモンボックスの空きを用意し、ゲーム内で対象のポケモンを確認しましょう。';
    steps.push({title,time,detail});
  }
}
export function makePlans(collected,now){
  const {sources,events}=collected;
  const news=sources.filter(s=>s.url.startsWith(official));
  if(!news.length||!events.length)throw Error('公式記事または日程を取得できません');
  const refs=new Map([...sources.map(s=>[s.url,{url:s.url,label:titleOf(s)}]),[calendar,{url:calendar,label:'Leek Duck｜開催予定'}]]);
  return Array.from({length:8},(_,i)=>{
    const date=dateJST(now,i);
    const ev=events.filter(e=>active(e,date));
    const matches=ev.flatMap(e=>{
      const article=matchNews(e,news);
      return article?[describe(e,article,date)].filter(Boolean):[];
    }).sort((a,b)=>b.rank-a.rank);
    const {raids,urls}=raidsFor(date,collected);
    const monthly=news.find(a=>a.text.startsWith(Number(date.slice(5,7))+'月の最新情報')&&a.url.endsWith(date.slice(0,4)));
    const matched=ev.map(e=>matchNews(e,news)).filter(Boolean);
    if(!matched.length&&!monthly)throw Error('対象期間の公式資料不足 '+date);
    const cited=[...new Set([...matched.map(a=>a.url),...(monthly?[monthly.url]:[]),calendar,...urls])].map(url=>refs.get(url));
    if(cited.some(x=>!x))throw Error('出典を確認できません');
    const focus=raids.find(r=>r.window.includes('レイドアワー'))||raids.find(r=>!r.name.startsWith('シャドウ')&&r.weak)||raids[0];
    const steps=matches.filter(m=>m.rank>6).map(({time,title,detail})=>({time,title,detail}));
    addCalendarItems(date,ev,steps);
    if(focus){
      steps.push({title:focus.name+'に挑む準備',time:focus.window.length<=48?focus.window:'参加前',
        detail:focus.weak?'弱点のタイプは「'+focus.weak+'」です。'+focus.tip:'登場するジムと残り時間を確認し、開始前に仲間と合流しましょう。'});
    }
    if(!steps.length&&matches.length)steps.push(...matches.slice(0,1).map(({time,title,detail})=>({time,title,detail})));
    if(!steps.length)steps.push({title:'次のイベントに備えよう',time:'出発前',detail:'予定を確認できたイベントが少ない日です。直近の公式発表を確認して、道具とポケモンボックスの空きを用意しましょう。'});
    const hourly=steps.find(s=>s.title==='レイドアワー'||s.title==='スポットライトアワー'||s.title==='マックスマンデー');
    const main=matches[0]?.rank>=65?steps[0]:hourly||steps[0];
    const title=main.title==='レイドアワー'&&raids.filter(r=>r.window.includes('レイドアワー')).length===1?focus.name+'のレイドアワー':main.title;
    let summary=(main.time==='開催中'?'':main.time.replace(/。$/,'')+'。')+main.detail;
    if(main.title==='コピースペシャルレイドデイ'&&raids.length===5&&raids[0].name==='アーマードミュウツー')
      summary='アーマードミュウツーは'+raids[0].window+'、コピーポケモンは'+raids[1].window+'に登場します。';
    if(focus&&focus.window.length<=48&&focus.window.includes('時間はジムごとに'))steps.at(-1).time='レイドに参加する前';
    return {date,title,summary,steps:steps.slice(0,6),raids,sources:cited,
      shiny:matches.find(m=>m.shiny)?.shiny||'',budget:matches.find(m=>m.budget)?.budget||''};
  });
}
export function compile(plans,advice,checked,now){
  const checkedAt=new Date(checked.getTime()+32400000).toISOString().slice(0,19)+'+09:00';
  const days=plans.slice(0,3).map((plan,i)=>{
    const {summary,...day}=plan;
    const tip=advice[i];
    if(!tip?.title||!tip.detail)throw Error('攻略の助言が不足しています');
    return {...day,lead:summary,checkedAt,steps:[...day.steps,tip]};
  });
  const week={days:plans.map(({date,title,summary})=>({date,title,detail:summary})),checkedAt,
    sources:[...new Map(plans.flatMap(p=>p.sources).map(s=>[s.url,s])).values()]};
  const guide={days,week,builtAt:now.toISOString()};
  return validateGuide(guide,now);
}
