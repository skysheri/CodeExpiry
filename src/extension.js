'use strict';
const vscode = require('vscode');
const core = require('./core');
const STATUS = {expired:'Expired', 'over-limit':'Renewal limit exceeded', invalid:'Invalid markers', 'due-soon':'Due soon', active:'Active'};
const ICON = {expired:'error','over-limit':'error',invalid:'warning','due-soon':'clock',active:'check'};
const ORDER = ['expired','over-limit','invalid','due-soon','active'];
const INCLUDE = '**/*.{'+core.EXTENSIONS.map(ext=>ext.split('').map(c=>'['+c+c.toUpperCase()+']').join('')).join(',')+'}';
const EXCLUDE = '**/{'+core.EXCLUDED_DIRS.join(',')+'}/**';

function activate(context) {
  const diagnostics = vscode.languages.createDiagnosticCollection('CodeExpiry');
  const change = new vscode.EventEmitter();
  const cache = new Map();
  const bar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 20);
  bar.command = 'codeexpiry.markers.focus';
  bar.name = 'CodeExpiry';
  let generation = 0, timer, disposed = false, skipped = 0;
  function policy(uri) {
    const cfg = vscode.workspace.getConfiguration('codeexpiry',uri);
    return core.policyFrom(Object.fromEntries(Object.keys(core.DEFAULT_POLICY).map(k=>[k,cfg.get(k,core.DEFAULT_POLICY[k])])));
  }
  function eligible(uri) {
    if(!core.supportedFile(uri.path) || uri.scheme === 'untitled') return false;
    const folder=vscode.workspace.getWorkspaceFolder(uri);
    return folder ? !core.excludedPath(vscode.workspace.asRelativePath(uri,false)) : !core.excludedPath(uri.path);
  }
  function rows() { return Array.from(cache.values()).flatMap(f=>f.entries.map(e=>({uri:f.uri,...e}))); }
  function setFile(uri,text) {
    const entries=core.scanText(text,policy(uri));
    const key=uri.toString();
    if(entries.length) cache.set(key,{uri,entries}); else cache.delete(key);
    const ds=entries.filter(e=>e.status!=='active').map(e=>{
      const d=new vscode.Diagnostic(new vscode.Range(e.line,e.column,e.line,e.endColumn),core.statusMessage(e),
        e.status==='over-limit'||e.status==='invalid'?vscode.DiagnosticSeverity.Error:e.status==='expired'?vscode.DiagnosticSeverity.Warning:vscode.DiagnosticSeverity.Information);
      d.source='CodeExpiry';d.code=e.status;return d;
    });
    if(ds.length) diagnostics.set(uri,ds);else diagnostics.delete(uri);
  }
  function refreshUI(){
    const all=rows();
    const blocking=all.filter(core.blocking).length;
    bar.text='$(clock) Expiry: '+blocking+' / '+all.length+(skipped?' + skipped':'');
    bar.tooltip='CodeExpiry · '+blocking+' blocking · '+all.filter(e=>e.status==='due-soon').length+' due soon · '+skipped+' skipped';
    bar.show();
    change.fire(undefined);
  }
  function updateDocument(doc){
    if(!eligible(doc.uri)) return;
    const str=doc.getText();
    if(Buffer.byteLength(str)>core.MAX_BYTES||str.includes('\0')){
      cache.delete(doc.uri.toString());diagnostics.delete(doc.uri);
      return;
    }
    setFile(doc.uri,str);
  }
  async function scanWorkspace(){
    const token=++generation;
    const found=await vscode.workspace.findFiles(INCLUDE, EXCLUDE, 10001);
    if(disposed||token!==generation)return;
    const files=found.slice(0,10000);
    const current=new Set(files.map(u=>u.toString()));
    const open=vscode.workspace.textDocuments.filter(d=>eligible(d.uri));
    open.forEach(d=>current.add(d.uri.toString()));
    for(const {uri} of cache.values()) if(!current.has(uri.toString())){cache.delete(uri.toString());diagnostics.delete(uri);}
    let errors=found.length>10000?1:0;
    for(let offset=0;offset<files.length;offset+=24){
      await Promise.all(files.slice(offset,offset+24).map(async uri=>{
        try {
          if(!eligible(uri))return;
          const opened=vscode.workspace.textDocuments.find(d=>d.uri.toString()===uri.toString());
          if(opened){if(token===generation&&!disposed)updateDocument(opened);return;}
          const stat=await vscode.workspace.fs.stat(uri);
          if(stat.size>core.MAX_BYTES){errors++;if(token===generation&&!disposed){cache.delete(uri.toString());diagnostics.delete(uri);}return;}
          const bytes=await vscode.workspace.fs.readFile(uri);
          if(disposed||token!==generation)return;
          const nowOpen=vscode.workspace.textDocuments.find(d=>d.uri.toString()===uri.toString());
          if(nowOpen) updateDocument(nowOpen);
          else if(bytes.length<=core.MAX_BYTES&&!bytes.includes(0))setFile(uri,Buffer.from(bytes).toString('utf8'));
          else {errors++;cache.delete(uri.toString());diagnostics.delete(uri);}
        }catch{errors++;if(token===generation&&!disposed){cache.delete(uri.toString());diagnostics.delete(uri);}}
      }));
      if(disposed||token!==generation)return;
    }
    for(const d of vscode.workspace.textDocuments)if(eligible(d.uri))updateDocument(d);
    skipped=errors;refreshUI();
  }
  function refresh(){
    return scanWorkspace().catch(err=>{if(!disposed)vscode.window.showWarningMessage('CodeExpiry: '+err.message);});
  }
  function schedule(){
    clearTimeout(timer);
    timer=setTimeout(()=>{if(!disposed)void refresh();},400);
  }
  const tree={
    onDidChangeTreeData:change.event,
    getChildren(element){
      if(!element){
        const all=rows();
        return ORDER.map(status=>({status,count:all.filter(e=>e.status===status).length})).filter(g=>g.count);
      }
      if(element.uri)return [];
      return rows().filter(e=>e.status===element.status).sort((a,b)=>(a.daysLeft??0)-(b.daysLeft??0)||a.uri.path.localeCompare(b.uri.path)||a.line-b.line);
    },
    getTreeItem(element){
      if(!element.uri){
        const item=new vscode.TreeItem(STATUS[element.status]+' ('+element.count+')',vscode.TreeItemCollapsibleState.Expanded);
        item.id='status:'+element.status;item.iconPath=new vscode.ThemeIcon(ICON[element.status]);return item;
      }
      const item=new vscode.TreeItem(element.status==='invalid'?'Invalid @expires marker':element.reason);
      item.description=vscode.workspace.asRelativePath(element.uri)+':'+(element.line+1);
      item.tooltip=core.statusMessage(element);
      item.iconPath=new vscode.ThemeIcon(ICON[element.status]);
      item.command={command:'vscode.open',title:'Open marker',arguments:[element.uri,{selection:new vscode.Range(element.line,element.column,element.line,element.endColumn)}]};
      return item;
    }
  };
  const actions={
    provideCodeActions(document,range){
      if(!eligible(document.uri))return [];
      const p=policy(document.uri);
      return core.scanText(document.getText(),p).filter(e=>e.line>=range.start.line&&e.line<=range.end.line&&['due-soon','expired'].includes(e.status)).flatMap(e=>{
        const replacement=core.renewLine(e,p);
        if(!replacement)return [];
        const a=new vscode.CodeAction('Renew expiry by '+p.renewalDays+' days (uses one renewal)',vscode.CodeActionKind.QuickFix);
        a.edit=new vscode.WorkspaceEdit();
        a.edit.replace(document.uri,document.lineAt(e.line).range,replacement);
        return [a];
      });
    }
  };
  const prefixes={
    python:'#',ruby:'#',shellscript:'#',powershell:'#',yaml:'#',toml:'#',r:'#',
    sql:'--',lua:'--',html:'<!--',xml:'<!--',css:'/*',scss:'//',less:'//',
    javascript:'//',javascriptreact:'//',typescript:'//',typescriptreact:'//',
    java:'//',go:'//',rust:'//',c:'//',cpp:'//',csharp:'//',swift:'//',kotlin:'//',
    php:'//',dart:'//',scala:'//'
  };
  async function insert(){
    const editor=vscode.window.activeTextEditor;
    if(!editor||!eligible(editor.document.uri)||!prefixes[editor.document.languageId]){
      vscode.window.showInformationMessage('CodeExpiry: open a supported source file to insert a marker.');return;
    }
    const line=editor.selection.active.line, doc=editor.document, version=doc.version;
    const date=await vscode.window.showInputBox({prompt:'Expiry date (UTC)',value:core.dateString(core.todayUTC()+14),validateInput:v=>core.dayNumber(v)===null?'Enter a valid YYYY-MM-DD date':undefined});
    if(date===undefined)return;
    const prefix=prefixes[doc.languageId];
    const reason=await vscode.window.showInputBox({prompt:'Why is this code temporary?',validateInput:v=>!v.trim()?'Reason is required':(prefix==='/*'&&v.includes('*/')||prefix==='<!--'&&v.includes('-->'))?'Do not close the comment inside the reason':undefined});
    if(reason===undefined)return;
    if(doc.version!==version||vscode.window.activeTextEditor!==editor){vscode.window.showWarningMessage('CodeExpiry: editor changed; run Insert again.');return;}
    const end=prefix==='<!--'?' -->':prefix==='/*'?' */':'';
    const indent=doc.lineAt(line).text.match(/^\s*/)[0];
    const newline=doc.eol===vscode.EndOfLine.CRLF?'\r\n':'\n';
    await editor.edit(edit=>edit.insert(new vscode.Position(line,0),indent+prefix+' @expires '+date+': '+reason.trim()+end+newline));
  }
  async function exportReport(){
    const uri=await vscode.window.showSaveDialog({filters:{JSON:['json']},saveLabel:'Export expiry report',defaultUri:vscode.workspace.workspaceFolders?.[0]&&vscode.Uri.joinPath(vscode.workspace.workspaceFolders[0].uri,'codeexpiry-report.json')});
    if(!uri)return;
    const entries=rows().map(({uri,original,...e})=>({file:vscode.workspace.asRelativePath(uri),...e,line:e.line+1,column:e.column+1,endColumn:e.endColumn+1}));
    await vscode.workspace.fs.writeFile(uri,Buffer.from(JSON.stringify({generatedAt:new Date().toISOString(),skipped,entries},null,2)));
    vscode.window.showInformationMessage('CodeExpiry: exported '+entries.length+' markers.');
  }
  const watcher=vscode.workspace.createFileSystemWatcher(INCLUDE);
  context.subscriptions.push(diagnostics,bar,change,watcher,
    vscode.window.registerTreeDataProvider('codeexpiry.markers',tree),
    vscode.commands.registerCommand('codeexpiry.refresh',refresh),
    vscode.commands.registerCommand('codeexpiry.insert',insert),
    vscode.commands.registerCommand('codeexpiry.export',()=>exportReport().catch(e=>vscode.window.showErrorMessage('CodeExpiry: '+e.message))),
    vscode.languages.registerCodeActionsProvider({pattern:INCLUDE},actions,{providedCodeActionKinds:[vscode.CodeActionKind.QuickFix]}),
    vscode.workspace.onDidOpenTextDocument(d=>{updateDocument(d);refreshUI();}),
    vscode.workspace.onDidChangeTextDocument(e=>{updateDocument(e.document);refreshUI();}),
    vscode.workspace.onDidCloseTextDocument(schedule),
    vscode.workspace.onDidChangeWorkspaceFolders(schedule),
    vscode.workspace.onDidChangeConfiguration(e=>{if(e.affectsConfiguration('codeexpiry'))schedule();}),
    watcher.onDidCreate(schedule),watcher.onDidChange(schedule),watcher.onDidDelete(schedule),
    {dispose(){disposed=true;generation++;clearTimeout(timer);clearInterval(interval);}}
  );
  const interval=setInterval(()=>void refresh(),60000);
  void refresh();
}
module.exports={activate};
