import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { indexingPolicy, isRelease, robotsMeta, PUBLIC_ROBOTS, LOCAL_ROBOTS } from '../tooling/indexingPolicy.ts';
type Hook = (...args: unknown[]) => void;

test('only explicit production build enables indexing; all serve modes stay private',()=>{
  for(const target of ['local','test','preview','production'])assert.equal(isRelease(target,'serve','production'),false);
  for(const target of ['local','test','preview'])assert.equal(isRelease(target,'build','production'),false);
  assert.equal(isRelease('production','build','production'),true);
  assert.throws(()=>isRelease('production','build','local-test'));
  assert.throws(()=>isRelease('typo','build','production'));
});
test('HTML gets exactly one directive, including when toggled from local to release and back',()=>{
  const html='<html><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"></head></html>';
  const publicHtml=robotsMeta(html,true);assert.match(publicHtml,/content="index, follow"/);assert.doesNotMatch(publicHtml,/noindex/);
  const local=robotsMeta(publicHtml,false);assert.match(local,/noindex, nofollow/);assert.equal((local.match(/name="robots"/g)||[]).length,1);
});
test('public robots retains private exclusions; local robots denies all',()=>{
  assert.match(PUBLIC_ROBOTS,/^Allow: \/$/m);assert.doesNotMatch(PUBLIC_ROBOTS,/^Disallow: \/$/m);
  for(const p of ['/manager','/worker','/cart','/chat','/profile','/login','/catalog-new','/api/'])assert.ok(PUBLIC_ROBOTS.includes('Disallow: '+p+'\n'));
  assert.match(LOCAL_ROBOTS,/^Disallow: \/$/m);
});
test('each build overwrites a stale public robots file according to its explicit target',()=>{
  const root=mkdtempSync(join(tmpdir(),'profmax-indexing-'));mkdirSync(join(root,'dist'));
  try{for(const target of ['production','local']){const plugin=indexingPolicy(target);plugin.configResolved({root,command:'build',mode:'production',define:{},build:{outDir:'dist'}} as never);writeFileSync(join(root,'dist/robots.txt'),'STALE');(plugin.writeBundle as Hook)();assert.equal(readFileSync(join(root,'dist/robots.txt'),'utf8'),target==='production'?PUBLIC_ROBOTS:LOCAL_ROBOTS)}}finally{rmSync(root,{recursive:true,force:true})}
});
test('preview protects release artifact with header, local HTML and robots without changing disk',()=>{
  const root=mkdtempSync(join(tmpdir(),'profmax-preview-'));mkdirSync(join(root,'dist'));const html='<html><head><meta name="robots" content="index, follow"></head><body>Release</body></html>';writeFileSync(join(root,'dist/index.html'),html);
  try{const plugin=indexingPolicy('production');plugin.configResolved({root,command:'serve',mode:'production',define:{},build:{outDir:'dist'}} as never);let middleware: Hook; (plugin.configurePreviewServer as Hook)({middlewares:{use(fn: Hook){middleware=fn}}});
    for(const url of ['/index.html','/about','/robots.txt','/assets/app.js']){const headers:Record<string,string>={};let body='';let next=false;middleware!({url,method:'GET',headers:{accept:'text/html'}},{setHeader(k:string,v:string){headers[k]=v},end(v=''){body=v}},()=>{next=true});assert.equal(headers['X-Robots-Tag'],'noindex, nofollow');if(url==='/robots.txt')assert.equal(body,LOCAL_ROBOTS);else if(url==='/assets/app.js')assert.equal(next,true);else assert.match(body,/noindex, nofollow/)}
    assert.equal(readFileSync(join(root,'dist/index.html'),'utf8'),html);
  }finally{rmSync(root,{recursive:true,force:true})}
});
test('local-test configuration cannot produce an indexable release',()=>{
 const plugin=indexingPolicy('production');assert.throws(()=>plugin.configResolved({command:'build',mode:'production',define:{'import.meta.env.VITE_LOCAL_TEST':'"true"'}} as never));
});
