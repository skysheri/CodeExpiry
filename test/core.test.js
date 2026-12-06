'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const c=require('../src/core');
const today=c.dayNumber('2026-12-06');
const parse=(s,p)=>c.scanText(s,p,today);
test('strict calendar validation including leap years',()=>{
  assert.equal(c.dayNumber('2024-02-29')!==null,true);
  for(const date of ['2025-02-29','2026-04-31','2026-00-01','2026-13-01','2026-1-01','not a date'])assert.equal(c.dayNumber(date),null);
});
test('UTC calendar boundaries',()=>{
  assert.equal(c.todayUTC(new Date('2026-12-06T23:59:59Z')),today);
  assert.equal(c.todayUTC(new Date('2026-12-07T00:00:00Z')),today+1);
});
test('expired, today, warning boundary, active',()=>{
  const s=['2026-12-05','2026-12-06','2026-12-13','2026-12-14'].map(d=>'// @expires '+d+': reason').join('\n');
  assert.deepEqual(parse(s).map(e=>[e.status,e.daysLeft]),[['expired',-1],['due-soon',0],['due-soon',7],['active',8]]);
});
test('owner, renewal count and zero-based offsets with CRLF',()=>{
  const [e]=parse('x\r\n  // @expires 2026-12-20 owner=dev-one renewals=1: fix API\r\n');
  assert.deepEqual([e.line,e.column,e.owner,e.renewals,e.reason],[1,5,'dev-one',1,'fix API']);
});
test('standalone comments and block/HTML endings',()=>{
  const lines=['//','#','--','/*','*','<!--'].map(p=>p+' @expires 2026-12-20: test'+(p==='/*'?' */':p==='<!--'?' -->':''));
  assert.equal(parse(lines.join('\n')).length,6);
  for(const e of parse(lines.join('\n')))assert.equal(e.reason,'test');
});
test('ignores ordinary strings, inline markers and unrelated comments',()=>{
  assert.equal(parse('const s = "// @expires 2026-12-06: test";\nlet a=1; // @expires 2026-12-06: test\n// TODO @expires 2026-12-06: test\n// @expiresSoon').length,0);
});
test('invalid markers are reported rather than dropped',()=>{
  const strings=['// @expires','// @expires 2026-02-30: reason','// @expires 2026-12-20:  ','// @expires 2026-12-20 renewals=-1: reason','// @expires 2026-12-20 renewals=999999999999999999: reason'];
  assert.ok(strings.every(s=>parse(s)[0].status==='invalid'));
});
test('renew from today for overdue marker, preserve owner and comment ending',()=>{
  const [e]=parse('  <!-- @expires 2026-11-01 owner=alice: replace cache -->');
  assert.equal(c.renewLine(e,undefined,today),'  <!-- @expires 2026-12-20 owner=alice renewals=1: replace cache -->');
});
test('renew from original date if still ahead',()=>{
  const [e]=parse('// @expires 2026-12-08 renewals=1: reason');
  assert.equal(c.renewLine(e,undefined,today),'// @expires 2026-12-22 renewals=2: reason');
});
test('renewal cap and policy overrides',()=>{
  const [atCap]=parse('// @expires 2026-12-06 renewals=2: reason');
  assert.equal(c.renewLine(atCap,undefined,today),null);
  const [over]=parse('// @expires 2027-01-01 renewals=3: reason');
  assert.equal(over.status,'over-limit');
  assert.equal(parse('// @expires 2026-12-07: reason',{warningDays:0})[0].status,'active');
  assert.throws(()=>c.policyFrom({renewalDays:0}));
  assert.throws(()=>c.policyFrom({maxRenewals:1.5}));
});
test('blocking status contract',()=>{
  for(const s of ['expired','invalid','over-limit'])assert.equal(c.blocking({status:s}),true);
  for(const s of ['active','due-soon'])assert.equal(c.blocking({status:s}),false);
});
test('file filtering',()=>{
  assert.ok(c.supportedFile('src/main.TS'));
  assert.ok(!c.supportedFile('js'));
  assert.ok(!c.supportedFile('README.md'));
  assert.ok(c.excludedPath('node_modules/pkg/a.js'));
  assert.ok(c.excludedPath('lib\\dist\\file.js'));
  assert.ok(!c.excludedPath('lib/distribute/file.ts'));
});
