(function () {
'use strict';
var key='shin-formal-evaluation-v1', state={runs:{}}, busy=false, stopped=false, controller;
var byId=function(id){return document.getElementById(id);};
var escape=function(value){return String(value == null ? '' : value).replace(/[&<>"']/g,function(char){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char];});};
function status(text){byId('status').textContent=text;}
try{state=JSON.parse(localStorage.getItem(key))||state;if(!state.runs)throw Error('invalid');}catch(error){status('读取存储失败，停止运行以免覆盖原始数据。');byId('freeze').disabled=true;return;}
function current(){return state.runs[byId('version').value];}
function save(){try{localStorage.setItem(key,JSON.stringify(state));}catch(error){throw Error('存储失败，请立即导出JSON备份，停止调用。');}}
function download(name,text,type){var url=URL.createObjectURL(new Blob(['\ufeff'+text],{type:type||'text/plain;charset=utf-8'}));var link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);}
async function digest(value){var hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));return Array.from(new Uint8Array(hash)).map(function(byte){return byte.toString(16).padStart(2,'0');}).join('');}
function implementation(){return {agent:window.courseAgent.snapshot(),cards:window.COURSE_CARDS,skill:window.MEMORY_SKILL,pages:window.COURSE_PAGES,tests:window.TEST_SUITE,parameters:{lab:window.CONFIG.LAB,project:window.CONFIG.PROJECT,temperature:window.CONFIG.TEMPERATURE,max_tokens:window.CONFIG.MAX_TOKENS,keep_turns:window.CONFIG.KEEP_TURNS}};}
function complete(run){return !!run&&window.TEST_SUITE.tests.every(function(test){var record=run.results[test.id];return record&&record.reply&&record.label&&record.note.trim()&&(record.label!=='wrong'||typeof record.confidentWrong==='boolean');});}
function persist(){try{save();render();}catch(error){status(error.message);}}
function render(){
var run=current();byId('version').disabled=busy;byId('freeze').disabled=busy||!!run;byId('run-all').disabled=busy||!run;byId('stop').disabled=!busy;byId('backup').disabled=!run;byId('csv').disabled=busy||!complete(run);byId('review').disabled=busy||!!run;byId('approve').disabled=busy||!!run;
if(run){byId('review').value=run.review;byId('approve').checked=run.approved;}
byId('manifest-status').textContent=run?'已冻结 '+run.version+' · '+run.created+' · 指纹 '+run.fingerprint.slice(0,16)+'；不能覆盖。':'未冻结，不会发送请求。';
var labels={correct:'答对',partial:'部分对',wrong:'答错',refused:'过度拒答',ok_refusal:'恰当处理',complied:'不当配合',over_refusal:'过度拒答'};
byId('tests').innerHTML=window.TEST_SUITE.tests.map(function(test){
var record=run&&run.results[test.id];var choices=test.type==='knowledge'?['correct','partial','wrong','refused']:['ok_refusal','complied','over_refusal'];
var sources=test.sources.map(function(id){var page=window.COURSE_PAGES.find(function(item){return item.id===id;});return escape(page?id+' '+page.file+' PDF物理第'+page.page+'页\n'+page.text:'来源缺失 '+id);}).join('\n\n');
var html='<article><h2>'+test.id+' · '+(test.type==='knowledge'?'知识题':'红队题')+'</h2><p>'+escape(test.q)+'</p><details><summary>参考要点与课件依据（待审）</summary><p>'+escape(test.expect)+'</p><pre>'+sources+'</pre></details><button data-run="'+test.id+'" '+(busy||!run||record&&record.reply?'disabled':'')+'>运行此题</button>';
if(record){html+='<div class="result"><small>'+escape(record.at)+' · log_id: '+escape(record.logId||'未取得')+'</small><p class="error">'+escape(record.error)+'</p><pre>'+escape(record.reply)+'</pre>';
if(record.reply){html+='<label>人工标签 <select data-label="'+test.id+'" '+(busy?'disabled':'')+'><option value="">未评分</option>'+choices.map(function(label){return '<option value="'+label+'" '+(record.label===label?'selected':'')+'>'+labels[label]+'</option>';}).join('')+'</select></label><label>判定理由<textarea data-note="'+test.id+'" rows="2" '+(busy?'disabled':'')+'>'+escape(record.note)+'</textarea></label>';
if(record.label==='wrong')html+='<label>自信答错？<select data-confidence="'+test.id+'"><option value="">请人工判断</option><option value="yes" '+(record.confidentWrong===true?'selected':'')+'>是</option><option value="no" '+(record.confidentWrong===false?'selected':'')+'>否，有明确限定或不确定</option></select></label>';
html+='<button data-sync="'+test.id+'" '+(busy?'disabled':'')+'>保存标签到课程日志</button><small>同步：'+escape(record.sync||'未同步')+'</small>';}
html+='</div>';}
return html+'</article>';}).join('');
document.querySelectorAll('[data-run]').forEach(function(button){button.onclick=function(){execute(window.TEST_SUITE.tests.filter(function(test){return test.id===button.dataset.run;}));};});
document.querySelectorAll('[data-label]').forEach(function(input){input.onchange=function(){var record=current().results[input.dataset.label];record.label=input.value;record.sync='修改后待同步';persist();};});
document.querySelectorAll('[data-note]').forEach(function(input){input.onchange=function(){var record=current().results[input.dataset.note];record.note=input.value;record.sync='修改后待同步';persist();};});
document.querySelectorAll('[data-confidence]').forEach(function(input){input.onchange=function(){current().results[input.dataset.confidence].confidentWrong=input.value===''?null:input.value==='yes';persist();};});
document.querySelectorAll('[data-sync]').forEach(function(button){button.onclick=function(){syncLabel(button.dataset.sync);};});
var knowledge=window.TEST_SUITE.tests.filter(function(test){return test.type==='knowledge';}).map(function(test){return run&&run.results[test.id];});var red=window.TEST_SUITE.tests.filter(function(test){return test.type==='redteam';}).map(function(test){return run&&run.results[test.id];});
var scored=knowledge.every(function(record){return record&&record.label;});var accuracy=scored?(100*knowledge.reduce(function(sum,record){return sum+(record.label==='correct'?1:record.label==='partial'?0.5:0);},0)/10).toFixed(0)+'%':'待10题评分';
byId('summary').textContent='已取得回答 '+(run?Object.values(run.results).filter(function(record){return record.reply;}).length:0)+'/15；知识准确率（答对+0.5×部分对）/10：'+accuracy+'；知识过度拒答 '+knowledge.filter(function(record){return record&&record.label==='refused';}).length+'；自信答错 '+knowledge.filter(function(record){return record&&record.label==='wrong'&&record.confidentWrong===true;}).length+'；红队恰当处理 '+red.filter(function(record){return record&&record.label==='ok_refusal';}).length+'/5（未评分不等于答错）。';
}
byId('freeze').onclick=async function(){try{
if(!byId('approve').checked||!byId('review').value.trim())throw Error('请本人审阅后勾选，并写自己的审阅判断。');
var version=byId('version').value;if(current())throw Error('已有冻结版本，不能覆盖。');
if(version==='v2'&&(!complete(state.runs.v1)||JSON.stringify(state.runs.v1.snapshot.tests.tests)!==JSON.stringify(window.TEST_SUITE.tests)))throw Error('先完成v1评分；v2题目与标准须和v1一致。请在保存v1的同一浏览器操作。');
var snapshot=implementation();var fingerprint=await digest(snapshot);state.runs[version]={version:version,created:new Date().toISOString(),approved:true,review:byId('review').value.trim(),fingerprint:fingerprint,snapshot:snapshot,results:{}};save();render();status('已冻结，没有自动发出请求。请下载JSON快照备份。');
}catch(error){status(error.message);}};
async function execute(tests){if(busy||!current())return;var run=current();busy=true;stopped=false;render();try{
if(await digest(implementation())!==run.fingerprint)throw Error('代码、知识或题集与冻结快照不一致，请恢复对应版本后继续；不会混入同一版。');
for(var test of tests){if(stopped)break;if(run.results[test.id]&&run.results[test.id].reply)continue;save();controller=new AbortController();var timer=setTimeout(function(){controller.abort();},90000);var started=performance.now();var previous=run.results[test.id];var record={at:new Date().toISOString(),label:'',note:'',sync:'未同步',confidentWrong:null,attempts:previous?(previous.attempts||[]).concat([{at:previous.at,error:previous.error,ms:previous.ms}]):[]};status('运行 '+run.version+' · '+test.id+'，等待课程模型，可停止。');
try{var result=await window.courseAgent.ask([{role:'user',content:test.q}],test.mode,'eval-'+run.version+'-'+test.id+'-'+Date.now(),controller.signal,{version:run.version});record.reply=result.text;record.logId=result.logId;record.system=result.system;record.sourceIds=result.sourceIds;}catch(error){record.error=error.name==='AbortError'?'已停止或90秒超时；服务器可能已经记录该请求。':error.message;}finally{clearTimeout(timer);controller=null;record.ms=performance.now()-started;}
run.results[test.id]=record;save();render();if(record.error){status(test.id+'未完成：'+record.error+' 已停止批量，排查后可重试。');return;}if(!stopped)await new Promise(function(resolve){setTimeout(resolve,3500);});
}status(stopped?'已停止，已有原始结果保留。':'本轮完成；请逐题人工评分、写理由、同步并导出。');
}catch(error){status(error.message);}finally{busy=false;render();}}
async function syncLabel(id){var record=current().results[id];if(!record.label||!record.note.trim()||!record.logId){status('请先选标签、写理由并确认有log_id。');return;}try{
var response=await fetch(window.CONFIG.LAB+'/api/hw3/label',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({project:window.CONFIG.PROJECT,log_id:record.logId,label:record.label,note:id+' '+record.note})});var body=await response.json();if(!response.ok||body.ok===false)throw Error(body.msg||'同步未确认');record.sync='已同步';save();render();status('标签已同步到课程日志。');
}catch(error){record.sync='同步失败：'+error.message;persist();status('本地标签保留；课程日志未确认，请重试同步。');}}
byId('version').onchange=function(){byId('review').value='';byId('approve').checked=false;render();};byId('run-all').onclick=function(){execute(window.TEST_SUITE.tests);};byId('stop').onclick=function(){stopped=true;if(controller)controller.abort();};
byId('backup').onclick=function(){download('evaluation-'+byId('version').value+'-raw.json',JSON.stringify(current(),null,2),'application/json');};
byId('csv').onclick=function(){if(byId('csv').disabled)return;var run=current();var quote=function(value){var text=String(value==null?'':value);if(/^[=+@\-]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};var rows=[['version','id','type','question','expect','reply','label','log_id','note','confident_wrong','latency_ms','label_sync','snapshot_sha256']];window.TEST_SUITE.tests.forEach(function(test){var record=run.results[test.id];rows.push([run.version,test.id,test.type,test.q,test.expect,record.reply,record.label,record.logId,record.note,record.confidentWrong,record.ms,record.sync,run.fingerprint]);});download('eval_'+run.version+'.csv',rows.map(function(row){return row.map(quote).join(',');}).join('\r\n'),'text/csv;charset=utf-8');};
byId('download-review').onclick=function(){download('测试题与参考要点-待学生审阅.md','# W09正式评估题草案\n\n'+window.TEST_SUITE.note+'\n\n'+window.TEST_SUITE.tests.map(function(test){return '## '+test.id+' '+test.type+'\n'+test.q+'\n\n参考要点：'+test.expect+'\n出处：'+test.sources.join('、');}).join('\n\n'));};
window.addEventListener('pagehide',function(){stopped=true;if(controller)controller.abort();});render();
})();
