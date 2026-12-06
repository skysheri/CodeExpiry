#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {EXCLUDED_DIRS, MAX_BYTES, supportedFile, scanText, policyFrom, todayUTC, blocking, statusMessage} = require('./core');
function parseArgs(args) {
  const result = { root: '.', format:'text', policy:{} };
  let hasRoot = false;
  const opts = {'--warning-days':'warningDays','--max-renewals':'maxRenewals','--renewal-days':'renewalDays'};
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--help'||arg==='-h') result.help=true;
    else if(arg==='--json') result.format='json';
    else if(Object.hasOwn(opts,arg)){
      const value=args[++i];
      if(!/^\d+$/.test(value??'')) throw new Error('Missing or invalid integer for '+arg);
      result.policy[opts[arg]]=Number(value);
    } else if(arg.startsWith('-')||hasRoot) throw new Error('Unexpected argument: '+arg);
    else {result.root=arg;hasRoot=true;}
  }
  result.policy=policyFrom(result.policy);
  return result;
}
function collect(root, policy, today = todayUTC()) {
  const entries=[]; const skipped=[]; let files=0;
  const base=path.resolve(root);
  if(!fs.statSync(base).isDirectory()) throw new Error('Expected a directory: '+root);
  function visit(dir){
    for(const item of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      const full=path.join(dir,item.name);
      if(item.isSymbolicLink()) continue;
      if(item.isDirectory()){if(!EXCLUDED_DIRS.includes(item.name)) visit(full);continue;}
      if(!item.isFile()||!supportedFile(item.name)) continue;
      const relative=path.relative(base,full).split(path.sep).join('/');
      if(fs.statSync(full).size>MAX_BYTES){skipped.push(relative);continue;}
      const data=fs.readFileSync(full);
      if(data.includes(0)){skipped.push(relative);continue;}
      files++;
      for(const entry of scanText(data.toString('utf8'),policy,today)){
        const {original,...report}=entry;
        entries.push({file:relative,...report,line:entry.line+1,column:entry.column+1,endColumn:entry.endColumn+1});
      }
    }
  }
  visit(base);
  return {files,skipped,entries,blocking:entries.filter(blocking).length};
}
function run(args, io=console){
  try{
    const opts=parseArgs(args);
    if(opts.help){io.log('Usage: node src/cli.js [directory] [--json] [--warning-days N] [--max-renewals N] [--renewal-days N]\nExit: 0 clean, 1 blockers, 2 scan/usage error.');return 0;}
    const report=collect(opts.root,opts.policy);
    if(opts.format==='json') io.log(JSON.stringify(report,null,2));
    else{
      for(const e of report.entries) io.log(e.file+':'+e.line+':'+e.column+' ['+e.status+'] '+statusMessage(e));
      for(const file of report.skipped) io.error('Skipped oversized/binary file: '+file);
      io.log('Scanned '+report.files+' files · '+report.entries.length+' markers · '+report.blocking+' blocking · '+report.skipped.length+' skipped');
    }
    return report.skipped.length ? 2 : report.blocking ? 1 : 0;
  }catch(error){io.error('CodeExpiry: '+error.message);return 2;}
}
if(require.main===module) process.exitCode=run(process.argv.slice(2));
module.exports={parseArgs,collect,run};
