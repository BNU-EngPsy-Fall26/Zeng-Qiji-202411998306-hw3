(function (root) {
  'use strict';
  const orders = [['T1','T2','T3'],['T2','T3','T1'],['T3','T1','T2'],['T1','T3','T2'],['T2','T1','T3']];
  const taskHeaders = ['participant_id','experience','version','condition','order','task_id','outcome','seconds','errors','assistance','system_failure','observation'];
  const questionnaireHeaders = ['participant_id','version',...Array.from({length:10}, (_, index) => 'sus_q'+(index+1)),'sus_score','trust_1_to_7','comment'];
  function susScore(answers) {
    if (answers.length !== 10 || answers.some(value => !Number.isInteger(value) || value < 1 || value > 5)) return null;
    return answers.reduce((total, value, index) => total + (index % 2 === 0 ? value - 1 : 5 - value), 0) * 2.5;
  }
  function csvCell(value) {
    let text = value == null ? '' : String(value);
    if (/^[\s\uFEFF]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }
  function csv(headers, rows) {
    return '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
  }
  function elapsed(task, now) {
    if (!task.startedAt) return null;
    return Math.max(0, Math.min(240, ((task.stoppedAt || now) - task.startedAt) / 1000));
  }
  function exportRows(records) {
    const tasks = [], questionnaires = [];
    for (const person of records) {
      for (const task of person.tasks) {
        tasks.push([person.id, person.experience, person.version, person.condition, person.order.join('/'), task.id,
          task.outcome, task.seconds, task.errors, task.assistance, task.systemFailure, task.observation]);
      }
      questionnaires.push([person.id, person.version, ...person.answers, susScore(person.answers), person.trust,
        JSON.stringify({status:person.status, finishedAt:person.finishedAt, environment:person.environment, answers:person.comments})]);
    }
    return {tasks, questionnaires};
  }
  const api = {orders, taskHeaders, questionnaireHeaders, susScore, csvCell, csv, elapsed, exportRows};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UsabilityCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
