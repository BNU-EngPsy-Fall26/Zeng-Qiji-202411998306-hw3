(function () {
  'use strict';
  var active = null;
  function abortError() { return new DOMException('Playback cancelled', 'AbortError'); }
  function stop() {
    if (!active) return;
    var task = active; active = null; task.controller.abort();
    if (task.audio) task.audio.pause();
    if (task.job) fetch(task.base + '/jobs/' + task.job, { method: 'DELETE', signal: AbortSignal.timeout(5000) }).catch(function () {});
  }
  async function request(base, route, options, signal) {
    var deadline = new AbortController();
    var relay = function () { deadline.abort(); };
    signal.addEventListener('abort', relay, { once: true });
    if (signal.aborted) deadline.abort();
    var timer = setTimeout(function () { deadline.abort(); }, 12000);
    try {
      var response = await fetch(base + route, Object.assign({}, options, { signal: deadline.signal }));
      var data = await response.json();
      if (!response.ok) throw new Error(data.error || '本机语音服务暂时不可用。');
      return data;
    } catch (error) {
      if (signal.aborted) throw abortError();
      if (error.name === 'AbortError') throw new Error('本机语音服务响应超时，请检查是否已启动。');
      if (error instanceof TypeError) throw new Error('连不上本机音色服务，请先运行“启动学习房间.ps1”。');
      throw error;
    } finally { clearTimeout(timer); signal.removeEventListener('abort', relay); }
  }
  function wait(milliseconds, signal) {
    return new Promise(function (resolve, reject) {
      if (signal.aborted) { reject(abortError()); return; }
      var onAbort = function () { clearTimeout(timer); reject(abortError()); };
      var timer = setTimeout(function () { signal.removeEventListener('abort', onAbort); resolve(); }, milliseconds);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }
  function playSegment(task, url) {
    return new Promise(function (resolve, reject) {
      var signal = task.controller.signal;
      if (signal.aborted) { reject(abortError()); return; }
      var player = new Audio(url); task.audio = player;
      var timeout = setTimeout(function () { finish(new Error('音频播放超时，请重试。')); }, 180000);
      var onAbort = function () { player.pause(); finish(abortError()); };
      function finish(error) {
        clearTimeout(timeout); signal.removeEventListener('abort', onAbort);
        player.onended = null; player.onerror = null;
        if (task.audio === player) task.audio = null;
        if (error) { player.pause(); reject(error); } else resolve();
      }
      player.onended = function () { finish(); };
      player.onerror = function () { finish(new Error('生成的音频未能加载，请重试。')); };
      signal.addEventListener('abort', onAbort, { once: true });
      player.play().catch(function (error) { finish(new Error(error.name === 'NotAllowedError' ? '浏览器阻止了自动播放，请点击朗读按钮重试。' : '音频播放失败。')); });
    });
  }
  async function play(text, notify) {
    stop();
    var base = (window.CONFIG.VOICE_SERVICE || '').replace(/\/$/, '');
    if (!base) throw new Error('尚未配置本机音色服务。');
    var task = { controller: new AbortController(), base: base, job: null, audio: null };
    active = task; var signal = task.controller.signal;
    try {
      notify({ phase: 'connecting' });
      var health = await request(base, '/health', {}, signal);
      if (!health.ready) throw new Error(health.error ? '本机音色模型启动失败，请查看服务窗口。' : '本机音色模型正在加载，请稍后再点击。');
      if (signal.aborted) throw abortError();
      var job = await request(base, '/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text }) }, new AbortController().signal);
      task.job = job.id;
      if (signal.aborted) {
        fetch(base + '/jobs/' + task.job, { method: 'DELETE', signal: AbortSignal.timeout(5000) }).catch(function () {});
        throw abortError();
      }
      var index = 0, started = Date.now();
      while (true) {
        if (signal.aborted) throw abortError();
        if (Date.now() - started > 1800000) throw new Error('朗读耗时过长，请缩短回答后重试。');
        job = await request(base, '/jobs/' + task.job, {}, signal);
        if (job.status === 'failed') throw new Error(job.error || '音频生成失败。');
        if (job.status === 'cancelled') throw abortError();
        var segment = job.segments[index];
        if (segment) {
          if (!/^\/audio\/[a-f0-9]{64}\.wav$/.test(segment.url)) throw new Error('音频地址格式错误。');
          notify({ phase: 'playing', index: index + 1, total: job.total, cached: segment.cached });
          await playSegment(task, base + segment.url);
          index += 1;
        } else if (job.status === 'done' && index >= job.total) {
          notify({ phase: 'done' }); break;
        } else {
          notify({ phase: job.status === 'queued' ? 'queued' : 'generating', index: index + 1, total: job.total });
          await wait(800, signal);
        }
      }
    } finally {
      if (active === task) stop();
    }
  }
  window.shinVoice = { play: play, stop: stop };
})();
