'use strict';

// ローカルとクラウドで同じ公開基準を使う。原稿の取得や公開処理は呼び出し側で行う。
const HOUR = 3600000;
const MAX_AGE = 36 * HOUR;
// 新しい情報源は確認後に正確なホスト名を追加。任意のサブドメインは許可しない。
const OFFICIAL = new Set(['pokemongo.com', 'www.pokemongo.com']);
const SOURCES = new Set([...OFFICIAL, 'leekduck.com', 'pokemongo.gamewith.jp',
  'pokemongo-raku.com', 'pokedex.pokemongo-raku.com']);

function check(condition, reason) {
  if (!condition) throw new Error(reason);
}

function dateJST(now, offset = 0) {
  return new Date(now.getTime() + (9 + 24 * offset) * HOUR).toISOString().slice(0, 10);
}

function object(value, keyList, where) {
  const keys = keyList.split(' ');
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)),
    where + ' の項目に過不足があります。');
}

function array(value, min, max, where) {
  check(Array.isArray(value) && value.length >= min && value.length <= max &&
    Object.keys(value).length === value.length,
    where + ' は ' + min + '〜' + max + ' 件で指定してください。');
}

function unique(list, where) {
  const normalized = list.map(s => s.normalize('NFKC').replace(/\s/g, '').toLowerCase());
  check(new Set(normalized).size === list.length, where + ' が重複しています。');
}

// 公開する文章だけを確認する。公式LINE側の原稿やアカウント名は変えない。
function checkPublicWords(value) {
  const old = value.normalize('NFKC').match(/ポケ(?:モン)?(?:GO|ゴー)?手[帳帖]|ポケ(?:GO|ゴー)|オプチャ|100\s*%\s*(?:の)?CP|討伐人数|立ち回り/i);
  check(!old, '公開用の文章を分かりやすく書き直してください。対象の表記「' + (old?.[0] ?? '') + '」');
}

function text(value, max, where, allowEmpty = false) {
  if (allowEmpty && value === '') return;
  check(typeof value === 'string' && value.length && value.trim() === value && value.length <= max,
    where + ' の形式または文字数が不正です。上限 ' + max + ' 字。');
  const s = value.normalize('NFKC');
  const markup = /[<>\p{Cc}\p{Cs}\u200B\u2028-\u202E\u2066-\u2069]|&(?:lt|gt|#\d+|#x[\da-f]+);/iu;
  const link = /@|:\/\/|(?:javascript|mailto|tel|data):|[a-z0-9-]+\.[a-z]{2,}|[a-z0-9+_\/=-]{48,}/i;
  const contact = /(?:\d[\s()\-‐ー]*){10,}|(?:LINE\s*ID|トレーナーコード|電話番号|住所)\s*[:=]/i;
  check(!markup.test(s) && !link.test(s) && !contact.test(s), where + ' に公開できない記述があります。');
}

function metadata({ checkedAt, sources }, now) {
  const iso = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?\+09:00$/;
  check(typeof checkedAt === 'string' && iso.test(checkedAt), 'checkedAt は日本時間のISO形式（+09:00）で指定してください。');
  const checked = new Date(checkedAt);
  check(Number.isFinite(checked.getTime()) && dateJST(checked) === checkedAt.slice(0, 10) &&
    now >= checked && now - checked <= MAX_AGE, 'checkedAt が不正、未来、または36時間より前です。');

  array(sources, 1, 32, 'sources');
  let official = false;
  const urls = sources.map(source => {
    object(source, 'label url', 'source');
    text(source.label, 90, 'source.label');
    const raw = source.url;
    check(typeof raw === 'string' && raw.length <= 768 && /^https:\/\/[a-z0-9.-]+\/[^\s]+$/.test(raw) &&
      URL.canParse(raw), 'source.url は記事へのHTTPSリンクが必要です。');
    const url = new URL(raw);
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { throw new Error('source.url のエンコードが不正です。'); }
    check(SOURCES.has(url.hostname) && url.href === raw && !url.search && !url.hash &&
      !/[\s\\<>"'`@%?#\p{Cc}]|\/\//u.test(pathname), '許可されていない出典URLです。');
    if (OFFICIAL.has(url.hostname)) official = true;
    return url.hostname.replace(/^www\./, '') + pathname.replace(/\/$/, '');
  });
  unique(urls, '出典URL');
  check(official, 'ポケモンGO公式の出典が必要です。');
}

function validateDay(day, date, now) {
  object(day, 'date checkedAt title lead steps raids shiny budget sources', date);
  check(day.date === date, '対象日がファイル名と異なります。');
  metadata(day, now);
  text(day.title, 52, 'title');
  text(day.lead, 300, 'lead');
  text(day.shiny, 300, 'shiny', true);
  text(day.budget, 300, 'budget', true);
  array(day.steps, 1, 8, 'steps');
  for (const step of day.steps) {
    object(step, 'time title detail', 'step');
    text(step.time, 48, 'step.time');
    text(step.title, 60, 'step.title');
    text(step.detail, 360, 'step.detail');
  }
  unique(day.steps.map(s => s.title), '立ち回り');
  array(day.raids, 0, 18, 'raids');
  for (const raid of day.raids) {
    // 代わりのポケモンは、参考にした記事に載っているときだけ付く。
    const spare = Object.hasOwn(Object(raid), 'substitutes');
    object(raid, 'name window weak party cp counters tip' + (spare ? ' substitutes' : ''), 'raid');
    text(raid.name, 64, 'raid.name');
    for (const [key, limit] of Object.entries({ window: 100, weak: 120, party: 150, cp: 100, tip: 360 })) {
      text(raid[key], limit, 'raid.' + key, true);
    }
    array(raid.counters, 0, 10, 'raid.counters');
    for (const counter of raid.counters) text(counter, 120, '対策ポケモン');
    unique(raid.counters, '対策ポケモン');
    if (spare) {
      array(raid.substitutes, 1, 3, 'raid.substitutes');
      for (const item of raid.substitutes) text(item, 120, '代わりのポケモン');
      unique([...raid.counters, ...raid.substitutes], '代わりのポケモン');
    }
    check(raid.window || raid.tip || raid.counters.length, 'レイドの情報が不足しています。');
  }
  unique(day.raids.map(r => r.name), 'レイド名');
}

function validateWeek(week, now, minDays = 7) {
  object(week, 'checkedAt days sources', 'week');
  metadata(week, now);
  array(week.days, minDays, 8, 'week.days');
  for (const [i, item] of week.days.entries()) {
    object(item, 'date title detail', 'week.day');
    check(item.date === dateJST(now, i), '週間予定は日本時間の今日から連続した日付が必要です。');
    text(item.title, 64, 'week.title');
    text(item.detail, 360, 'week.detail');
  }
}

function validateGuide(guide, now = new Date()) {
  object(guide, 'days week builtAt', 'guide');
  const { days, week, builtAt } = guide;
  // 既存の公開データと同じUTC表記。存在しない日付の繰り上がりも拒否する。
  const iso = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/;
  check(typeof builtAt === 'string' && iso.test(builtAt), 'builtAt はUTCのISO形式（Z）で指定してください。');
  const built = new Date(builtAt);
  check(Number.isFinite(built.getTime()) && built.toISOString().slice(0, 10) === builtAt.slice(0, 10) &&
    built <= now && dateJST(built) === dateJST(now), 'builtAt が不正、未来、または日本時間の当日ではありません。');

  // 公開した翌日も「明日」と7日分の週間予定を表示できるようにする。
  array(days, 3, 3, 'days');
  for (const [i, day] of days.entries()) validateDay(day, dateJST(now, i), now);
  validateWeek(week, now, 8);
  check([...days, week].every(part => new Date(part.checkedAt) <= built), 'checkedAt が builtAt より後です。');
  checkPublicWords(JSON.stringify(guide));
  return guide;
}

module.exports = { checkPublicWords, dateJST, validateDay, validateWeek, validateGuide };
