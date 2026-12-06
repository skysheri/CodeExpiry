'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const cp=require('node:child_process');
const c=require('../src/core');
const cli=require('../src/cli');
const script=path.resolve(__dirname,'../src/cli.js');
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'expiry-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('CLI recursive scan, ignores dependencies, reports actual line numbers',t=>{
  const dir=fixture(t);
  fs.mkdirSync(path.join(dir,'node_modules'));
  fs.writeFileSync(path.join(dir,'node_modules','ignore.js'),'// @expires bad');
  fs.writeFileSync(path.join(dir,'source.js'),'let x=1;\n// @expires 2000-01-01: remove');
  fs.writeFileSync(path.join(dir,'readme.md'),'# @expires bad');
  const data=cli.collect(dir,c.DEFAULT_POLICY,c.dayNumber('2026-12-06'));
  assert.equal(data.files,1);assert.equal(data.blocking,1);assert.equal(data.entries[0].line,2);
});
test('process exits 1 for overdue and JSON report',t=>{
  const dir=fixture(t);
  fs.writeFileSync(path.join(dir,'source.js'),'// @expires 2000-01-01: remove');
  const result=cp.spawnSync(process.execPath,[script,dir,'--json'],{encoding:'utf8'});
  assert.equal(result.status,1);assert.equal(JSON.parse(result.stdout).entries[0].status,'expired');
});
test('process exits 0 for active or no markers',t=>{
  const dir=fixture(t);
  fs.writeFileSync(path.join(dir,'source.js'),'// @expires 2099-01-01: remove');
  assert.equal(cp.spawnSync(process.execPath,[script,dir]).status,0);
});
test('process exits 2 on bad options or unreadable root',t=>{
  const dir=fixture(t);
  assert.equal(cp.spawnSync(process.execPath,[script,dir,'--warning-days','-1']).status,2);
  assert.equal(cp.spawnSync(process.execPath,[script,path.join(dir,'missing')]).status,2);
});
test('oversized and binary supported files are reported, fail closed',t=>{
  const dir=fixture(t);
  fs.writeFileSync(path.join(dir,'huge.js'),Buffer.alloc(c.MAX_BYTES+1,65));
  fs.writeFileSync(path.join(dir,'binary.py'),Buffer.from([65,0,66]));
  const result=cp.spawnSync(process.execPath,[script,dir,'--json'],{encoding:'utf8'});
  assert.equal(result.status,2);assert.equal(JSON.parse(result.stdout).skipped.length,2);
});
test('policy flags and unexpected arguments',()=>{
  assert.deepEqual(cli.parseArgs(['--max-renewals','0','folder','--json']).policy,{warningDays:7,maxRenewals:0,renewalDays:14});
  assert.throws(()=>cli.parseArgs(['one','two']));
});
