import {readFileSync,writeFileSync} from 'node:fs';
import {collectSources} from '../cloud/sources.mjs';
import {dateJST,checkPublicWords} from '../cloud/rules.cjs';
import {makePlans,compile} from './plan.mjs';
import {writeTips} from './ai.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

export async function build({collect=collectSources,complete,clock=()=>new Date(),template}){
  const start=clock(),collected=await collect({now:start}),checked=clock();
  assert.equal(dateJST(start),dateJST(checked));
  const plans=makePlans(collected,checked);
  console.log('公開情報の資料数',collected.sources.length,'予定数',collected.events.length,'日別のレイド数',plans.map(x=>x.raids.length).join(','));
  const advice=await writeTips(plans,complete);
  const now=clock();
  assert.equal(dateJST(start),dateJST(now));
  const guide=compile(plans,advice,checked,now);
  const encoded=JSON.stringify(guide).replace(/[<>&\u2028\u2029]/gu,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  assert.equal(template.split('__GUIDE_DATA__').length,2);
  checkPublicWords(template);
  const html=template.replace('__GUIDE_DATA__',()=>encoded);
  assert.ok(Buffer.byteLength(html)<=350000&&!html.includes('__GUIDE_DATA__'));
  return {html,guide};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const template=readFileSync(new URL('../template/index.html',import.meta.url),'utf8');
  const result=await build({template});
  writeFileSync(new URL('../docs/index.html',import.meta.url),result.html,'utf8');
  console.log('原稿の確認が終わりました',result.guide.builtAt);
}
