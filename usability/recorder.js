'use strict';
const Core = window.UsabilityCore;
const storageKey = 'engpsy-usability-recorder-v1';
const byId = id => document.getElementById(id);
const texts = {
 T1: ['弄懂争议并核对出处','你复习时遇到“记忆容量是7还是4”的争议，请用学习房间查清，并找到支持解释的课件依据。最后用自己的话说明两个数为什么不必矛盾。','说明复述/组块/测量条件和项目与组块的区别，找到至少一处实际支持的PDF页码；主持人事前核对W09物理第13—15页。仅打开回答不算成功。'],
 T2: ['检查自己的误解','有同学说“工作记忆只是存储，推理不受记忆负荷影响”。请用助教检查此说法，并说明你会怎样纠正。','理解保持与加工的区别，指出负荷可能让推理变慢；不说达到固定数字就完全无法推理。可追问，不强制学习模式。'],
 T3: ['把理论用于设计并再次找回','你填报名表时必须记住前页费用和日期才能选方案。请获得至少两项具体改进建议，将本次学习标记为练习过，然后开启新对话，再从学习记录找回这段讨论。','两项具体建议联系减少保持负担/外部化；练习标记存在，能恢复原讨论。只点击标记不能算掌握理论。']
};
const questions = ['我想我愿意经常使用这个系统。','我觉得这个系统不必要地复杂。','我觉得这个系统容易使用。','我想我需要技术人员的支持才能使用这个系统。','我觉得这个系统各项功能整合得很好。','我觉得这个系统存在太多不一致。','我想大多数人会很快学会使用这个系统。','我觉得这个系统用起来很笨重。','使用这个系统时，我感到很有信心。','开始使用这个系统前，我需要学习很多东西。'];
const outcomes = ['独立完成','帮助后完成','未完成','超时','退出','退出未开始'];
function emptyState() { return {schema:1, records:[], draft:null}; }
let state = emptyState();
function notice(message) { byId('notice').textContent = message; }
function persist() {
 try { localStorage.setItem(storageKey, JSON.stringify(state)); }
 catch (error) { notice('浏览器保存失败，当前数据仅在内存中。请立即导出JSON备份：'+error.message); }
}
function validState(value) {
 if (!value || value.schema !== 1 || !Array.isArray(value.records) || value.records.length > 5) return false;
 const people = [...value.records, ...(value.draft ? [value.draft] : [])];
 if (new Set(people.map(person => person?.id)).size !== people.length) return false;
 return people.every(person => {
  if (!person || !/^P0[1-5]$/.test(person.id) || !['experience','version','condition','environment'].every(key => typeof person[key] === 'string')) return false;
  if (!Array.isArray(person.order) || person.order.join('/') !== Core.orders[Number(person.id.slice(1))-1].join('/')) return false;
  if (!Array.isArray(person.answers) || person.answers.length !== 10 || !person.answers.every(answer => answer === null || Number.isInteger(answer) && answer >= 1 && answer <= 5)) return false;
  if (!(person.trust === null || Number.isInteger(person.trust) && person.trust >= 1 && person.trust <= 7)) return false;
  if (!Array.isArray(person.comments) || person.comments.length !== 3 || !person.comments.every(text => typeof text === 'string')) return false;
  if (!['draft','complete','withdrawn'].includes(person.status) || !Array.isArray(person.tasks) || person.tasks.length !== 3) return false;
  return person.tasks.every((task, index) => task && task.id === person.order[index] && ['',...outcomes].includes(task.outcome)
   && ['assistance','systemFailure','observation'].every(key => typeof task[key] === 'string')
   && (task.errors === '' || Number.isInteger(task.errors) && task.errors >= 0)
   && ['startedAt','stoppedAt','seconds'].every(key => task[key] === null || Number.isFinite(task[key]) && task[key] >= 0)
   && (task.startedAt === null ? task.stoppedAt === null : task.startedAt > 0)
   && (task.stoppedAt === null || task.startedAt !== null && task.stoppedAt >= task.startedAt)
   && (task.seconds === null || task.seconds <= 240));
 });
}
try {
 const saved = localStorage.getItem(storageKey);
 if (saved) {
  const parsed = JSON.parse(saved);
  if (!validState(parsed)) throw new Error('数据结构不符合本页版本');
  state = parsed;
 }
} catch (error) {
 notice('未能读取本地记录。请勿建立新记录覆盖旧数据；先导出原始存储备份。'+error.message);
 byId('begin').disabled = true;
 byId('exportJson').onclick = () => download('unreadable-storage.txt', localStorage.getItem(storageKey) || '', 'text/plain');
}
function options(select, count, labels) {
 for (let value = 1; value <= count; value++) {
  const option = document.createElement('option'); option.value = value;
  option.textContent = value + (labels ? ' · '+labels[value-1] : ''); select.append(option);
 }
}
questions.forEach((text, index) => {
 const label = document.createElement('label'); label.textContent = (index+1)+'. '+text;
 const select = document.createElement('select'); select.id = 'q'+index;
 const blank = document.createElement('option'); blank.value = ''; blank.textContent = '未回答'; select.append(blank);
 options(select,5,['非常不同意','不同意','中立','同意','非常同意']);
 select.onchange = () => { state.draft.answers[index] = select.value ? Number(select.value) : null; persist(); };
 label.append(select); byId('questions').append(label);
});
options(byId('trust'),7);
byId('trust').onchange = event => { state.draft.trust = event.target.value ? Number(event.target.value) : null; persist(); };
for (let index=0; index<3; index++) byId('comment'+index).oninput = event => { state.draft.comments[index] = event.target.value; persist(); };
function renderTasks() {
 const person = state.draft;
 byId('tasks').replaceChildren();
 person.tasks.forEach((task,index) => {
  const block = document.createElement('article'); block.className = 'task';
  const description = texts[task.id];
  block.innerHTML = '<h3>'+ (index+1) +'. '+task.id+' · '+description[0]+'</h3><p>'+description[1]+'</p><details><summary>主持人成功标准（勿给参与者提示）</summary><p>'+description[2]+'</p></details><div class="bar"><p class="timer" id="clock'+index+'"></p><button id="start'+index+'">确认开始 · 计时</button><button id="stop'+index+'" class="secondary">停止计时</button></div><label>实际结果<select id="outcome'+index+'"><option value="">请选择实际结果</option><option>独立完成</option><option>帮助后完成</option><option>未完成</option><option>超时</option></select></label><div class="grid"><label>可观察错误次数（没有请填0）<input id="errors'+index+'" type="number" min="0" step="1"></label><label>帮助情况（没有请填“无”）<input id="assistance'+index+'"></label></div><label>系统故障（没有请填“无”；有则写过程）<input id="systemFailure'+index+'"></label><label>观察、完成证据与原话摘要<textarea id="observation'+index+'"></textarea></label>';
  byId('tasks').append(block);
  ['outcome','errors','assistance','systemFailure','observation'].forEach(key => {
   const element = byId(key+index); element.value = task[key];
   element.addEventListener(key === 'outcome' ? 'change' : 'input', () => {
    task[key] = key === 'errors' ? (element.value === '' || !element.validity.valid ? '' : Number(element.value)) : element.value;
    persist();
   });
  });
  byId('start'+index).onclick = () => {
   if (task.startedAt || person.tasks.some(other => other.startedAt && !other.stoppedAt) || person.tasks.slice(0,index).some(other => !other.stoppedAt)) return;
   task.startedAt = Date.now(); persist(); tick();
  };
  byId('stop'+index).onclick = () => {
   if (!task.startedAt || task.stoppedAt) return;
   const now = Date.now();
   task.stoppedAt = Math.min(now, task.startedAt + 240000);
   task.seconds = Math.round(Core.elapsed(task, now)*10)/10;
   if (now >= task.startedAt + 240000) task.outcome = '超时';
   persist(); tick();
  };
 });
}
function tick() {
 if (!state.draft) return;
 const tasks = state.draft.tasks, now = Date.now();
 tasks.forEach((task,index) => {
  if (task.startedAt && !task.stoppedAt && now >= task.startedAt+240000) {
   task.stoppedAt = task.startedAt+240000; task.seconds = 240; task.outcome = '超时';
   persist(); notice(task.id+'已到240秒，记为超时。请记录遇到的问题；计时不会重置。');
  }
  byId('clock'+index).textContent = !task.startedAt ? '尚未开始 / 最多240秒' : Core.elapsed(task,now).toFixed(1)+'秒 / 240秒'+(task.stoppedAt ? ' · 已停止' : ' · 进行中');
  byId('start'+index).disabled = Boolean(task.startedAt) || tasks.slice(0,index).some(other => !other.stoppedAt) || tasks.some(other => other.startedAt && !other.stoppedAt);
  byId('stop'+index).disabled = !task.startedAt || Boolean(task.stoppedAt);
  const result = byId('outcome'+index);
  const timedOut = task.stoppedAt && task.stoppedAt - task.startedAt >= 240000;
  result.disabled = !task.stoppedAt || Boolean(timedOut);
  if (timedOut) result.value = '超时';
 });
}
function render() {
 byId('setup').hidden = Boolean(state.draft); byId('session').hidden = !state.draft;
 if (state.draft) {
  byId('sessionTitle').textContent = state.draft.id+' · '+state.draft.version;
  byId('sessionMeta').textContent = state.draft.order.join(' → ')+'；文字；自动朗读关闭。'+state.draft.environment;
  renderTasks();
  state.draft.answers.forEach((answer,index) => { byId('q'+index).value = answer === null ? '' : answer; });
  byId('trust').value = state.draft.trust === null ? '' : state.draft.trust;
  state.draft.comments.forEach((text,index) => { byId('comment'+index).value = text; });
  byId('questionnaire').hidden = !state.draft.questionnaireOpened;
  byId('tasks').hidden = Boolean(state.draft.questionnaireOpened);
  byId('showQuestionnaire').textContent = state.draft.questionnaireOpened ? '返回主持人任务记录' : '进入参与者独立问卷';
  tick();
 }
 byId('records').replaceChildren();
 for (const person of state.records) {
  const paragraph = document.createElement('p'); paragraph.className = 'record';
  const score = Core.susScore(person.answers);
  paragraph.textContent = person.id+' · '+person.version+' · '+(person.status === 'complete' ? '三任务已记录' : '中途退出')+' · '+person.tasks.map(task => task.id+':'+task.outcome).join(' / ')+' · SUS '+(score === null ? '缺答，未计分' : score)+' · 信任 '+(person.trust === null ? '未回答' : person.trust+'/7');
  byId('records').append(paragraph);
 }
 const complete = state.records.filter(person => person.status === 'complete').length;
 byId('summary').textContent = state.records.length ? '已保存'+state.records.length+'人，其中三任务记录完整'+complete+'人、退出'+(state.records.length-complete)+'人。是否达到五人要求还需核查原始记录。' : '尚无正式记录；未把演示或AI模拟计为真人数据。';
}
byId('begin').onclick = () => {
 if (!byId('protocol').checked || !byId('consent').checked) return notice('请先确认固定材料和真实参与者知情同意。');
 const id = byId('participant').value;
 if (state.records.some(person => person.id === id)) return notice('该编号已有正式记录，请选择下一个编号。正式记录不会被覆盖。');
 const experience = byId('experience').value.trim(), version = byId('version').value.trim(), environment = byId('environment').value.trim();
 if (!experience || !version || !environment) return notice('请填写经验、实际版本和设备/浏览器/网络条件。');
 const order = [...Core.orders[Number(id.slice(1))-1]];
 state.draft = {id, experience, version, environment, condition:'文字；自动朗读关闭', order, status:'draft', createdAt:new Date().toISOString(), materialConfirmed:true, consent:true,
  tasks:order.map(taskId => ({id:taskId, startedAt:null, stoppedAt:null, seconds:null, outcome:'', errors:'', assistance:'', systemFailure:'', observation:''})),
  answers:Array(10).fill(null), trust:null, comments:['','',''], questionnaireOpened:false};
 persist(); notice('草稿已建立。请在参与者确认开始后计时。'); render();
};
byId('showQuestionnaire').onclick = () => {
 if (state.draft.tasks.some(task => !task.stoppedAt)) return notice('请先完成三项任务计时；中途退出可直接保存部分记录。');
 state.draft.questionnaireOpened = !state.draft.questionnaireOpened;
 if (state.draft.questionnaireOpened) state.draft.questionnaireOffered = true;
 persist(); render();
};
function finish(withdrawn) {
 tick();
 const person = state.draft;
 if (!byId('attest').checked) return notice('请确认这是真实观察、参与者独立作答后再正式保存。');
 if (!withdrawn && person.tasks.some(task => !task.stoppedAt || !task.outcome || task.errors === '' || !task.assistance.trim() || !task.systemFailure.trim() || !task.observation.trim())) return notice('每项须停止计时，选择实际结果，填写错误次数、帮助、故障及完成证据（没有请填0或无）。');
 if (!withdrawn && !person.questionnaireOffered && !person.questionnaireOpened) return notice('请先让参与者独立查看问卷；可自愿跳过题目。');
 if (!withdrawn && person.tasks.some(task => task.outcome === '超时' && task.stoppedAt - task.startedAt < 240000)) return notice('未到240秒请记为实际完成状态或未完成，不能提前标为超时。');
 if (!withdrawn && person.tasks.some(task => task.outcome === '帮助后完成' && task.assistance.trim() === '无')) return notice('帮助后完成的任务须写明帮助内容。');
 if (!withdrawn && person.tasks.some(task => task.outcome === '独立完成' && task.assistance.trim() !== '无')) return notice('接受过帮助请记为“帮助后完成”，或修正帮助记录。');
 if (withdrawn) for (const task of person.tasks) {
  if (!task.startedAt) { task.outcome = '退出未开始'; continue; }
  if (!task.stoppedAt) { task.stoppedAt = Math.min(Date.now(),task.startedAt+240000); task.seconds = Math.round(Core.elapsed(task, Date.now())*10)/10; task.outcome = task.seconds >= 240 ? '超时' : '退出'; }
  if (!task.outcome) task.outcome = '退出';
 }
 person.status = withdrawn ? 'withdrawn' : 'complete'; person.finishedAt = new Date().toISOString();
 state.records.push(person); state.draft = null; persist(); byId('attest').checked = false; byId('consent').checked = false;
 byId('questionnaire').hidden = true;
 notice('已保存'+person.id+'。请立即导出JSON备份；缺答保持空白。'); render();
}
byId('finish').onclick = () => finish(false);
byId('withdraw').onclick = () => finish(true);
function download(name, text, type) {
 const url = URL.createObjectURL(new Blob([text], {type:type+';charset=utf-8'}));
 const link = document.createElement('a'); link.href = url; link.download = name; link.click();
 setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function backup() { download('usability-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json',JSON.stringify(state,null,2),'application/json'); }
byId('backupDraft').onclick = backup;
if (!byId('exportJson').onclick) byId('exportJson').onclick = backup;
byId('exportTasks').onclick = () => {
 if (!state.records.length) return notice('尚无正式记录，不能导出为真人结果。');
 download('task-records.csv',Core.csv(Core.taskHeaders,Core.exportRows(state.records).tasks),'text/csv');
};
byId('exportQuestionnaire').onclick = () => {
 if (!state.records.length) return notice('尚无正式记录，不能导出为真人结果。');
 download('questionnaire.csv',Core.csv(Core.questionnaireHeaders,Core.exportRows(state.records).questionnaires),'text/csv');
};
byId('restore').onchange = async event => {
 if (state.records.length || state.draft) { event.target.value = ''; return notice('当前已有记录/草稿。为避免覆盖，请在空白浏览器环境恢复备份。'); }
 try {
  const file = event.target.files[0]; if (!file) return;
  if (file.size > 2000000) throw new Error('备份文件过大');
  const parsed = JSON.parse(await file.text()); if (!validState(parsed)) throw new Error('备份结构不符合本页版本');
  state = parsed; persist(); render(); notice('备份已恢复。请与原始文件核对人数、编号和版本。');
 } catch (error) { notice('未导入：'+error.message); }
 event.target.value = '';
};
render(); setInterval(tick,250);
