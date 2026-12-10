(function () {
  'use strict';
  var byId = function (id) { return document.getElementById(id); };
  var escapeText = function (text) { return String(text).replace(/[&<>"']/g, function (symbol) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[symbol]; }); };
  var recordKey = 'shin-study-conversations-v2', preferenceKey = 'shin-study-prototype-preferences-v1';
  var records = [], preferences = { motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches, autoSpeak: false, remember: true };
  try {
    var saved = JSON.parse(localStorage.getItem(recordKey) || '[]');
    if (Array.isArray(saved)) records = saved.filter(function (entry) { return entry && Array.isArray(entry.messages) && typeof entry.id === 'string'; }).slice(-50);
    var savedPreferences = JSON.parse(localStorage.getItem(preferenceKey) || '{}');
    ['motion', 'autoSpeak', 'remember'].forEach(function (key) { if (typeof savedPreferences[key] === 'boolean') preferences[key] = savedPreferences[key]; });
  } catch (error) { records = []; }
  var current = null, mode = 'explain', busy = false, controller = null, speaking = false, speechRun = 0, toastTimer;
  function toast(message) { byId('toast').textContent = message; byId('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { byId('toast').classList.remove('show'); }, 6000); }
  function persist(force) {
    try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); if (preferences.remember || force) localStorage.setItem(recordKey, JSON.stringify(records)); }
    catch (error) { toast('浏览器存储空间不足，本次仍可继续对话。'); }
    byId('history-count').textContent = records.length;
  }
  function setState(state, caption) { if (window.shinScene) window.shinScene.setState(state); byId('character-state').textContent = caption; }
  function setBubble(line, second) { byId('bubble').replaceChildren(document.createTextNode(line)); var sub = document.createElement('span'); sub.textContent = second || '让小新老师来帮你！'; byId('bubble').appendChild(sub); }
  window.prototypeGreet = function () { setBubble('嘿嘿，小新老师在这里哦！', '直接打字问我，也可以接着追问。'); };
  function updateMark() { byId('mark-learned').disabled = busy || !current || !current.messages.some(function (message) { return message.role === 'assistant'; }); byId('mark-learned').setAttribute('aria-pressed', String(!!(current && current.practiced))); byId('mark-learned').textContent = current && current.practiced ? '✓ 已标记练习' : '＋ 标记已练习'; }
  function stopSpeech() {
    speechRun += 1;
    if (window.shinVoice) window.shinVoice.stop();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    speaking = false; byId('speak-answer').textContent = '▷ 朗读回答'; setState(busy ? 'thinking' : 'idle', busy ? '小新正在思考' : '小新准备好啦');
  }
  function latestAnswer() { return current && current.messages.filter(function (message) { return message.role === 'assistant'; }).slice(-1)[0]; }
  function render() {
    var answer = latestAnswer();
    byId('lesson-title').textContent = current ? current.title : '今天，你想弄懂什么？';
    byId('answer-summary').textContent = current ? '可以继续输入，接着这段对话追问。' : '把问题写在下面，小新会根据课件实时回答。';
    byId('answer-body').replaceChildren();
    if (current) current.messages.forEach(function (message) {
      var block = document.createElement('div'); block.className = 'chat-message ' + message.role;
      var label = document.createElement('strong'); label.textContent = message.role === 'user' ? '你' : '小新助教';
      var text = document.createElement('div'); text.className = 'message-text'; text.innerHTML = escapeText(message.content).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
      block.append(label, text); byId('answer-body').appendChild(block);
    });
    byId('source-label').textContent = '本次回答的课件依据';
    byId('source-pages').textContent = answer && answer.references && answer.references.length ? answer.references.map(function (page) { return page.id; }).join(' · ') + ' · 查看摘录' : '有明确引用时显示课件依据';
    byId('speak-answer').disabled = busy || !answer;
    byId('open-source').disabled = busy || !answer;
    updateMark();
  }
  function rememberCurrent() {
    if (!preferences.remember) return;
    var index = records.findIndex(function (record) { return record.id === current.id; });
    var snapshot = JSON.parse(JSON.stringify(current));
    if (index >= 0) records.splice(index, 1);
    records.push(snapshot); records = records.slice(-50); persist();
  }
  function setBusy(value) {
    busy = value; byId('question').disabled = value; byId('mic').disabled = value;
    document.querySelector('.send-button').disabled = value;
    byId('cancel-request').hidden = !value;
    byId('new-chat').disabled = value;
    document.querySelectorAll('[data-lesson], [data-mode]').forEach(function (button) { button.disabled = value; });
    byId('answer-body').setAttribute('aria-busy', String(value));
  }
  async function submitQuestion(question) {
    if (busy) return;
    question = question.trim();
    if (!question) { toast('先写下一个想问的问题吧。'); return; }
    if (question.length > 8000) { toast('一次问题请控制在8000字以内。'); return; }
    stopSpeech();
    if (!current) current = { id: 'study-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9), title: question.slice(0, 48), date: new Date().toISOString(), messages: [], practiced: false };
    var previousLength = current.messages.length, receivedAnswer = false;
    current.messages.push({ role: 'user', content: question });
    setBusy(true); render(); setState('thinking', '小新正在思考'); setBubble('我想一想哦…', '正在结合课件准备回答。');
    byId('input-status').textContent = '正在请求课程模型…';
    byId('answer-scroll').scrollTop = byId('answer-scroll').scrollHeight;
    controller = new AbortController(); var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; controller.abort(); }, 60000);
    try {
      var result = await window.courseAgent.ask(current.messages.map(function (message) { return { role: message.role, content: message.content }; }), mode, current.id, controller.signal);
      current.messages.push({ role: 'assistant', content: result.text, references: result.references, logId: result.logId });
      receivedAnswer = true; current.date = new Date().toISOString();
      byId('question').value = ''; byId('input-status').textContent = '实时回答 · 可继续追问';
      rememberCurrent(); setBubble('嘿嘿，我们接着聊！', '哪里没弄懂，直接告诉我。');
    } catch (error) {
      current.messages.splice(previousLength);
      if (!current.messages.length) current = null;
      byId('question').value = question;
      byId('input-status').textContent = '未收到回答，问题已保留，可重试';
      toast(error.name === 'AbortError' ? (timedOut ? '请求超时，请稍后重试。' : '已取消，问题已保留。') : '连接失败：' + error.message);
    } finally {
      clearTimeout(timer); controller = null; setBusy(false); render();
      setState('idle', '小新准备好啦');
      var lastMessage = byId('answer-body').lastElementChild; if (lastMessage) byId('answer-scroll').scrollTop += lastMessage.getBoundingClientRect().top - byId('answer-scroll').getBoundingClientRect().top - 16;
      byId('question').focus({ preventScroll: true });
    }
    if (preferences.autoSpeak && receivedAnswer) speak();
  }
  async function speak() {
    if (speaking) { stopSpeech(); return; }
    var answer = latestAnswer(); if (!answer || busy) return;
    var text = answer.content.replace(/【[^】]+】/g, '').replace(/[*#]/g, '');
    if (!window.shinVoice) { toast('语音模块未加载，请刷新网页。'); return; }
    var run = ++speechRun; speaking = true;
    byId('speak-answer').textContent = '■ 取消朗读';
    try {
      await window.shinVoice.play(text, function (status) {
        if (run !== speechRun) return;
        if (status.phase === 'playing') {
          setState('speaking', '小新正在讲解 · 第' + status.index + '/' + status.total + '段' + (status.cached ? ' · 缓存' : ''));
          byId('speak-answer').textContent = '■ 停止朗读';
        } else if (status.phase === 'generating' || status.phase === 'queued') {
          setState('thinking', (status.phase === 'queued' ? '朗读排队中' : '本机合成中') + ' · 第' + status.index + '/' + status.total + '段，可随时取消');
          byId('speak-answer').textContent = '■ 取消合成';
        } else if (status.phase === 'connecting') {
          setState('thinking', '正在连接本机小新音色服务');
        }
      });
    } catch (error) {
      if (run === speechRun && error.name !== 'AbortError') toast(error.message);
    } finally { if (run === speechRun) stopSpeech(); }
  }
  function openPanel(title, html) { byId('panel-title').textContent = title; byId('panel-content').innerHTML = html; if (!byId('panel').open) byId('panel').showModal(); }
  byId('close-panel').onclick = function () { byId('panel').close(); };
  byId('open-source').onclick = function () {
    var answer = latestAnswer();
    var references = answer && answer.references || [];
    var html = '<p>下面是最近一条回答明确引用的课件摘录。页码为PDF物理页码。教学例子和模型推理需与原文区分。</p>';
    if (!references.length) html += '<p>这条回答没有提供可核对的课件引用，不能将其视为已由课件证明。</p>';
    references.forEach(function (page) { html += '<h3>' + escapeText(page.id) + ' · 第' + page.page + '页</h3><p>' + escapeText(page.file) + '</p><pre class="source-excerpt">' + escapeText(page.text) + '</pre>'; });
    openPanel('核对课件依据', html);
  };
  byId('speak-answer').onclick = speak;
  byId('voice-sample').onclick = function () {
    stopSpeech();
    openPanel('小新音色 · 第一版试听', '<p>下面第一段是以你提供的视频为音色参考，新合成的讲解，不是原片录音，也不是官方配音。</p><h3>① 新合成的讲解 · 约10秒</h3><audio id="cloned-preview" controls preload="metadata" src="assets/voice/shin-synthesis-v1.wav" style="width:100%"></audio><p>嘿嘿，小新老师来啦！今天我们一起认识工作记忆。它不只是记住信息，还要一边记，一边处理哦。</p><h3>② 你的原片参考 · 约7秒</h3><audio id="reference-preview" controls preload="metadata" src="assets/voice/shin-reference.wav" style="width:100%"></audio><p>请比较音色、咬字和语气。相似度需要你试听判断，机器检测不能替代。这是你已确认的音色基准。动态回答现已接入本机分句合成；首次生成仍需等待，后续可复用缓存。</p>');
    var players = [byId('cloned-preview'), byId('reference-preview')];
    players.forEach(function (player) { player.onplay = function () { players.forEach(function (other) { if (other !== player) other.pause(); }); }; });
    byId('panel').addEventListener('close', function () { players.forEach(function (player) { player.pause(); }); }, { once: true });
  };
  byId('mark-learned').onclick = function () { if (!current) return; if (!preferences.remember) { toast('请先开启本地学习记录。'); return; } current.practiced = !current.practiced; rememberCurrent(); updateMark(); toast('练习标记已更新；练习过不代表已经掌握哦。'); };
  function openHistory() {
    var html = '<p>对话保存在当前浏览器，继续时会带上最近六轮上下文。课程服务另有请求日志。旧版示例记录不作为真实对话。</p>';
    if (!records.length) html += '<p>还没有真实对话记录，发送一个问题就可以开始。</p>';
    records.slice().reverse().forEach(function (entry, index) { html += '<div class="panel-row"><span>' + (entry.practiced ? '练习过' : '聊过') + '</span><div>' + escapeText(entry.title) + '<small>' + escapeText(new Date(entry.date).toLocaleString('zh-CN')) + '</small></div><button data-history="' + (records.length - index - 1) + '">继续</button><button data-delete="' + (records.length - index - 1) + '" aria-label="删除这段对话">×</button></div>'; });
    if (records.length) html += '<button class="panel-button danger" id="clear-records">清空本地对话</button>';
    openPanel('我的学习足迹', html);
    document.querySelectorAll('[data-history]').forEach(function (button) { button.disabled = busy; button.onclick = function () { stopSpeech(); current = JSON.parse(JSON.stringify(records[Number(button.dataset.history)])); render(); byId('panel').close(); }; });
    document.querySelectorAll('[data-delete]').forEach(function (button) { button.disabled = busy; button.onclick = function () { var deleted = records.splice(Number(button.dataset.delete), 1)[0]; if (current && current.id === deleted.id) current = null; persist(true); render(); openHistory(); }; });
    if (byId('clear-records')) { byId('clear-records').disabled = busy; byId('clear-records').onclick = function () { openPanel('清空本地对话？', '<p>这会删除本浏览器保存的对话。课程后台日志不会因此删除。</p><button class="panel-button danger" id="confirm-clear">确认清空</button>'); byId('confirm-clear').onclick = function () { records = []; current = null; persist(true); render(); openHistory(); }; }; }
  }
  byId('open-history').onclick = openHistory;
  byId('open-courses').onclick = function () {
    var html = '<p>十周知识卡，每张含定义、核心概念、教学自拟例子与PDF物理页码。已接入' + window.COURSE_PAGES.length + '页选取摘录，不是课件全文检索。AI已对照提取文本检查；仍待学生逐条审阅，未独立核对原论文。</p><p>W03/W04按合并课件的基础与应用部分分卡；W05/W06存在重复标题，具体归属说明见卡片。</p>';
    window.COURSE_CARDS.forEach(function (card) {
      html += '<details class="course-card"><summary>' + escapeText(card.week + ' · ' + card.title) + '</summary><p>' + escapeText(card.definition) + '</p><ul>' + card.concepts.map(function (concept) { return '<li><strong>' + escapeText(concept.term) + '</strong>：' + escapeText(concept.definition) + '<small>' + escapeText(concept.sources.join('、')) + '</small></li>'; }).join('') + '</ul><p>' + escapeText(card.example) + '</p>' + (card.note ? '<p>' + escapeText(card.note) + '</p>' : '') + '<button class="panel-button" data-card-source="' + card.id + '">查看本卡课件摘录</button></details>';
    });
    html += '<p><a href="eval.html">打开正式评估准备台</a>（测试题待学生审阅，当前没有正式评分数据）</p>';
    openPanel('工程心理学 · 十周知识卡', html);
    document.querySelectorAll('[data-card-source]').forEach(function (button) {
      button.onclick = function () {
        var card = window.COURSE_CARDS.find(function (item) { return item.id === button.dataset.cardSource; });
        var pages = window.COURSE_PAGES.filter(function (page) { return card.sources.includes(page.id); });
        openPanel(card.week + ' · 课件来源', '<button class="panel-button" id="back-cards">返回知识卡</button>' + pages.map(function (page) { return '<h3>' + escapeText(page.id) + '</h3><p>' + escapeText(page.file + ' PDF物理第' + page.page + '页') + '</p><pre class="source-excerpt">' + escapeText(page.text) + '</pre>'; }).join(''));
        byId('back-cards').onclick = byId('open-courses').onclick;
      };
    });
  };
  function applyMotion() {
    if (window.shinScene) window.shinScene.setMotion(preferences.motion);
    byId('toggle-motion').textContent = preferences.motion ? 'Ⅱ 暂停动作' : '▷ 开启动作'; byId('toggle-motion').setAttribute('aria-pressed', String(!preferences.motion));
  }
  byId('toggle-motion').onclick = function () { preferences.motion = !preferences.motion; applyMotion(); persist(); };
  byId('reset-view').onclick = function () { if (window.shinScene) window.shinScene.reset(); };
  byId('open-settings').onclick = function () {
    openPanel('学习偏好', '<label class="setting-row">人偶动作<input id="pref-motion" type="checkbox" ' + (preferences.motion ? 'checked' : '') + '></label><label class="setting-row">回答后自动朗读<input id="pref-speech" type="checkbox" ' + (preferences.autoSpeak ? 'checked' : '') + '></label><label class="setting-row">在本浏览器保存对话<input id="pref-remember" type="checkbox" ' + (preferences.remember ? 'checked' : '') + '></label><p>' + (window.CONFIG.VOICE_SERVICE ? '使用你已确认的小新参考音色，在本机分句合成。首次生成仍需等待；相同句子可复用缓存。取消会停止播放和后续分句，当前正在计算的一段可能继续完成。' : '小新音色服务尚未配置。') + '</p><p>问题、最近六轮对话及检索到的课件摘录会发送至课程服务。关闭本地保存不影响课程后台日志。语音转写可能使用浏览器的联网服务。</p>');
    byId('pref-motion').onchange = function (event) { preferences.motion = event.target.checked; applyMotion(); persist(); };
    byId('pref-speech').onchange = function (event) { preferences.autoSpeak = event.target.checked; if (!preferences.autoSpeak) stopSpeech(); persist(); };
    byId('pref-remember').onchange = function (event) { preferences.remember = event.target.checked; persist(); };
  };
  document.querySelectorAll('[data-mode]').forEach(function (button) { button.onclick = function () { mode = button.dataset.mode; document.querySelectorAll('[data-mode]').forEach(function (item) { item.classList.toggle('selected', item === button); }); byId('lesson-subtitle').textContent = { explain: '先讲明白，再一起举例', check: '说说你的理解，我来帮你看看', apply: '把课堂知识，放回生活里' }[mode]; byId('question').focus({ preventScroll: true }); }; });
  document.querySelectorAll('[data-lesson]').forEach(function (button) { button.onclick = function () { submitQuestion(button.dataset.lesson === 'capacity' ? '工作记忆容量为什么有人说7，有人说4？请说明测量条件。' : '怎么设计学习界面，才能降低工作记忆的负担？'); }; });
  byId('new-chat').onclick = function () { stopSpeech(); current = null; render(); byId('question').value = ''; byId('input-status').textContent = '新对话，不带入之前的上下文'; };
  byId('cancel-request').onclick = function () { if (controller) controller.abort(); };
  byId('chat-form').onsubmit = function (event) { event.preventDefault(); submitQuestion(byId('question').value); };
  byId('question').addEventListener('keydown', function (event) { if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); byId('chat-form').requestSubmit(); } });
  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition, recognition, listening = false;
  byId('mic').onclick = function () {
    if (!Recognition) { toast('当前浏览器没有语音识别接口，请先用打字提问。'); return; }
    if (listening && recognition) { recognition.stop(); return; }
    if (!window.isSecureContext) { toast('语音输入需要安全环境，请通过 localhost 或 HTTPS 打开。'); return; }
    toast('语音将交给浏览器识别服务处理，可能需要联网；转写后请确认再发送。');
    recognition = new Recognition(); recognition.lang = 'zh-CN'; recognition.continuous = false; recognition.interimResults = true;
    var initialText = byId('question').value;
    recognition.onstart = function () { stopSpeech(); listening = true; byId('mic').setAttribute('aria-pressed', 'true'); byId('mic').setAttribute('aria-label', '结束语音转写'); byId('input-status').textContent = '正在听，点击可结束'; setState('listening', '小新正在听你说'); };
    recognition.onresult = function (event) { var transcript = ''; for (var index = 0; index < event.results.length; index++) transcript += event.results[index][0].transcript; byId('question').value = initialText + transcript; };
    recognition.onerror = function (event) { byId('input-status').textContent = '识别未完成'; toast({ 'not-allowed': '麦克风未获授权，可以继续打字提问。', 'no-speech': '没有听清，试着再说一次或打字。', network: '语音识别服务暂时连不上，请用文字输入。' }[event.error] || '语音识别失败：' + event.error); };
    recognition.onend = function () { listening = false; byId('mic').setAttribute('aria-pressed', 'false'); byId('mic').setAttribute('aria-label', '开始语音转写'); byId('input-status').textContent = '转写已结束，请检查文字后发送'; setState('idle', '小新准备好啦'); };
    try { recognition.start(); } catch (error) { listening = false; toast('语音暂时不能启动，请用文字输入。'); }
  };
  byId('home').onclick = function () { byId('panel').close(); window.scrollTo({ top: 0, behavior: preferences.motion ? 'smooth' : 'auto' }); };
  window.addEventListener('pagehide', function () { stopSpeech(); if (controller) controller.abort(); if (recognition && listening) recognition.abort(); });
  applyMotion(); render(); persist();
  window.prototypeState = function () { return { mode: mode, records: records.length, busy: busy, messages: current ? current.messages.length : 0, preferences: Object.assign({}, preferences), scene: !!(window.shinScene && window.shinScene.ready) }; };
})();
