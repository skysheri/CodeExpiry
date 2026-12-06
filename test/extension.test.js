'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const core=require('../src/core');

test('extension activation, workspace diagnostics, tree and quick fix (mock API)',async t=>{
  const source='// @expires 2000-01-01 owner=dev: Remove old shim';
  const uri={path:'/project/src/main.js',scheme:'file',toString:()=> 'file:///project/src/main.js'};
  const doc={uri,getText:()=>source,lineAt:()=>({range:{start:{line:0},end:{line:0}}})};
  const commands=new Map(), ds=new Map();
  let tree,provider;
  const disposable=()=>({dispose(){}});
  const event=()=>disposable();
  class Range{constructor(a,b,c,d){this.start={line:a,character:b};this.end={line:c,character:d};}}
  class Diagnostic{constructor(range,message,severity){Object.assign(this,{range,message,severity});}}
  class TreeItem{constructor(label,state){Object.assign(this,{label,state});}}
  class CodeAction{constructor(title,kind){Object.assign(this,{title,kind});}}
  class WorkspaceEdit{replace(uri,range,text){this.replacement={uri,range,text};}}
  const api={
    Range,Diagnostic,TreeItem,CodeAction,WorkspaceEdit,
    DiagnosticSeverity:{Error:0,Warning:1,Information:2},TreeItemCollapsibleState:{Expanded:2},
    CodeActionKind:{QuickFix:'quickfix'},StatusBarAlignment:{Left:1},
    ThemeIcon:class{constructor(id){this.id=id;}},
    EventEmitter:class{event=event;fire(){}dispose(){}},
    languages:{
      createDiagnosticCollection:()=>({set:(u,d)=>ds.set(u.toString(),d),delete:u=>ds.delete(u.toString()),dispose(){}}),
      registerCodeActionsProvider:(_selector,p)=>{provider=p;return disposable();}
    },
    window:{
      createStatusBarItem:()=>({show(){},dispose(){}}),
      registerTreeDataProvider:(_id,p)=>{tree=p;return disposable();},
      showWarningMessage:m=>{throw Error(m);}
    },
    commands:{registerCommand:(name,fn)=>{commands.set(name,fn);return disposable();}},
    workspace:{
      getConfiguration:()=>({get:(_key,def)=>def}),
      getWorkspaceFolder:()=>({uri}),asRelativePath:()=> 'src/main.js',
      findFiles:async()=>[uri],textDocuments:[doc],
      createFileSystemWatcher:()=>({onDidCreate:event,onDidChange:event,onDidDelete:event,dispose(){}}),
      onDidOpenTextDocument:event,onDidChangeTextDocument:event,onDidCloseTextDocument:event,
      onDidChangeWorkspaceFolders:event,onDidChangeConfiguration:event
    }
  };
  const original=Module._load;
  Module._load=function(name,...args){return name==='vscode'?api:original.call(this,name,...args);};
  let extension;
  try{extension=require('../src/extension');}finally{Module._load=original;}
  const context={subscriptions:[]};
  extension.activate(context);
  t.after(()=>context.subscriptions.forEach(s=>s.dispose()));
  await commands.get('codeexpiry.refresh')();
  assert.equal(ds.get(uri.toString())[0].code,'expired');
  const [group]=tree.getChildren();
  assert.equal(tree.getTreeItem(group).label,'Expired (1)');
  const [item]=tree.getChildren(group);
  assert.equal(tree.getTreeItem(item).command.command,'vscode.open');
  const [action]=provider.provideCodeActions(doc,new Range(0,0,0,source.length));
  assert.equal(action.edit.replacement.text,'// @expires '+core.dateString(core.todayUTC()+14)+' owner=dev renewals=1: Remove old shim');
  assert.ok(commands.has('codeexpiry.export'));
  assert.ok(commands.has('codeexpiry.insert'));
});
