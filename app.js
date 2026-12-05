// HSK4 · Thi giữa khoá — trang học viên
(function () {
  'use strict';
  var API = window.HSK4_API;
  var $app = document.getElementById('app');
  var MAXV = 3;
  var SECNAME = { R: 'Đọc · 阅读', W: 'Viết · 书写', S: 'Nói · 口语' };
  var PARTNAME = {
    R: { 1: 'Dạng 1 · Chọn bộ từ điền vào đoạn văn', 2: 'Dạng 2 · Sắp xếp thứ tự câu', 3: 'Dạng 3 · Đọc đoạn ngắn', 4: 'Dạng 4 · Đọc đoạn dài' },
    W: { 1: 'Dạng 1 · Sắp xếp từ thành câu', 2: 'Dạng 2 · Dùng từ cho sẵn đặt câu', 3: 'Dạng 3 · Đáp lại tình huống', 4: 'Dạng 4 · Viết đoạn văn' }
  };
  var PARTHINT = {
    R: { 1: 'Mỗi đoạn có 4 chỗ trống. Chọn phương án có 4 từ điền đúng theo thứ tự (1)(2)(3)(4).', 2: 'Chọn thứ tự đúng của ba câu A, B, C.', 3: 'Đọc đoạn văn rồi chọn câu trả lời đúng.', 4: 'Đọc bài văn rồi trả lời câu hỏi.' },
    W: { 1: 'Bấm lần lượt các từ để ghép thành một câu đúng. Bấm vào từ đã chọn để trả lại.', 2: 'Dùng từ hoặc cấu trúc cho sẵn, viết một câu hoàn chỉnh phù hợp với tình huống.', 3: 'Viết 1–2 câu (khoảng 20–30 chữ) để đáp lại tình huống.', 4: 'Viết một đoạn văn theo yêu cầu.' }
  };
  var TASKNAME = { s1: 'Nhiệm vụ 1 · Đọc to', s2a: 'Nhiệm vụ 2 · Câu hỏi 1', s2b: 'Nhiệm vụ 2 · Câu hỏi 2', s2c: 'Nhiệm vụ 2 · Câu hỏi 3', s3: 'Nhiệm vụ 3 · Nhìn tranh nói', s4: 'Nhiệm vụ 4 · Nói theo chủ đề' };

  var S = { offset: 0, answers: { R: {}, W: {} }, arr: {}, flags: {}, dirty: {}, cur: { R: 0, W: 0 }, guard: false, away: false, violations: 0, busy: false };

  // ---------------------------------------------------------- tiện ích
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function hanCount(t) { return (String(t || '').match(/[一-鿿]/g) || []).length; }
  function now() { return Date.now() + S.offset; }
  function fmt(ms) { ms = Math.max(0, ms); var s = Math.floor(ms / 1000), m = Math.floor(s / 60); s %= 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var DEVICE = load('hsk4_dev');
  if (!DEVICE) { DEVICE = 'd' + Math.random().toString(36).slice(2) + Date.now().toString(36); store('hsk4_dev', DEVICE); }

  function toast(msg, ms) {
    var t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 3000);
  }

  async function api(a, body, tries) {
    tries = tries || 3;
    body = Object.assign({ a: a }, body || {});
    if (S.token && !body.token) { body.token = S.token; if (!body.code) body.code = S.code; }
    var lastErr;
    for (var i = 0; i < tries; i++) {
      try {
        var res = await fetch(API, { method: 'POST', body: JSON.stringify(body) });
        var j = await res.json();
        if (j.now) S.offset = j.now - Date.now();
        if (!j.ok) { var e = new Error(j.error || 'Lỗi máy chủ'); e.server = true; throw e; }
        return j;
      } catch (e) {
        lastErr = e;
        if (e.server) throw e;
        await sleep(800 * (i + 1));
      }
    }
    var ne = new Error('Mất kết nối mạng. Kiểm tra Internet rồi thử lại.'); ne.network = true; ne.cause = lastErr;
    throw ne;
  }

  // xáo trộn cố định theo mã thi
  function rng(seed) {
    var h = 2166136261;
    for (var i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () { h += 0x6D2B79F5; var t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function shuffle(a, r) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function prepareLists() {
    var r = rng(S.code + '|hsk4');
    ['R', 'W'].forEach(function (k) {
      var src = k === 'R' ? S.exam.reading : S.exam.writing;
      var groups = {};
      src.forEach(function (x) { var g = x.kind === 'long' ? x.part + '-9-p' + x.passage : x.part + '-' + x.level; (groups[g] = groups[g] || []).push(x); });
      var out = [];
      Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, 'en', { numeric: true }); }).forEach(function (g) {
        var list = groups[g];
        if (list[0].kind !== 'long') list = shuffle(list, r);
        out = out.concat(list);
      });
      // giữ thứ tự dạng 1 → 4, trong mỗi dạng dễ trước khó sau; bài đọc dài giữ nguyên thứ tự câu
      out.sort(function (a, b) { return a.part - b.part || (a.kind === 'long' ? (a.passage - b.passage) : 0) || 0; });
      out.forEach(function (x, i) {
        x.no = i + 1;
        if (x.options) x.perm = shuffle(x.options.map(function (_, j) { return j; }), r);
        if (x.chunks) x.chunkPerm = shuffle(x.chunks.map(function (_, j) { return j; }), r);
      });
      S['list' + k] = out;
    });
  }

  // ---------------------------------------------------------- chống gian lận
  function guardOn() {
    if (S.guard) return;
    S.guard = true;
    document.body.classList.add('exam');
    var wm = document.getElementById('wm');
    var txt = (S.name + ' · ' + S.code).replace(/[<&]/g, '');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160"><text x="10" y="90" transform="rotate(-18 160 80)" font-family="sans-serif" font-size="18" fill="#000">' + txt + '</text></svg>';
    wm.style.backgroundImage = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
    wm.classList.remove('hide');
  }
  function guardOff() {
    S.guard = false;
    document.body.classList.remove('exam');
    document.getElementById('wm').classList.add('hide');
    closeShield();
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  }
  function block(e) { if (S.guard) { e.preventDefault(); if (e.type === 'paste') toast('Không được dán nội dung trong khi thi.'); } }
  ['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'drop'].forEach(function (ev) { document.addEventListener(ev, block, true); });
  document.addEventListener('keydown', function (e) {
    if (!S.guard) return;
    var k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x', 'p', 's', 'u', 'a', 'f'].indexOf(k) >= 0 && !(k === 'a' && e.target.tagName === 'TEXTAREA')) { e.preventDefault(); }
    if (k === 'f12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].indexOf(k) >= 0)) e.preventDefault();
  }, true);
  window.addEventListener('beforeunload', function (e) { if (S.guard) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('visibilitychange', function () { if (S.guard && document.hidden) leave('roi_tab'); });
  window.addEventListener('blur', function () {
    if (!S.guard) return;
    setTimeout(function () { if (S.guard && !document.hasFocus()) leave('roi_cua_so'); }, 400);
  });
  document.addEventListener('fullscreenchange', function () { if (S.guard && !document.fullscreenElement) showShield(); });

  async function leave(type) {
    if (S.away) return;
    S.away = true;
    showShield();
    try {
      var body = { type: type };
      if (S.sec === 'R' || S.sec === 'W') { body.sec = S.sec; body.answers = collect(S.sec); }
      var r = await api('violation', body);
      S.violations = r.count;
      if (r.forced) { guardOff(); renderDone(true); return; }
      showShield();
    } catch (e) { showShield(); }
  }

  function showShield() {
    var el = document.getElementById('shield');
    if (!el) { el = document.createElement('div'); el.id = 'shield'; el.className = 'shield'; document.body.appendChild(el); }
    var left = MAXV - S.violations;
    el.innerHTML = '<div class="card"><h2>Bạn đã rời khỏi bài thi</h2>' +
      (S.violations ? '<p class="notice err" style="margin:14px 0">Cảnh báo lần ' + S.violations + '/' + MAXV + '. Rời thêm ' + left + ' lần nữa, bài thi sẽ tự động được nộp.</p>'
        : '<p style="margin:14px 0">Bài thi phải làm ở chế độ toàn màn hình. Đồng hồ vẫn đang chạy.</p>') +
      '<button class="btn pri" id="backBtn" style="width:100%">Quay lại bài thi</button></div>';
    document.getElementById('backBtn').onclick = function () {
      document.documentElement.requestFullscreen().then(function () { S.away = false; closeShield(); }).catch(function () { toast('Trình duyệt chưa cho bật toàn màn hình, hãy bấm lại.'); });
    };
  }
  function closeShield() { var el = document.getElementById('shield'); if (el) el.remove(); }

  // ---------------------------------------------------------- đăng nhập
  function renderLogin(err) {
    guardOff();
    $app.innerHTML = '<div class="center"><div class="narrow"><div class="brand"><div class="seal zh">考</div><div><h1 style="font-size:28px">Thi giữa khoá HSK4</h1><div class="mute">新HSK教程4上 · Bài 1–10</div></div></div>' +
      '<form class="card" id="f"><label for="code" style="font-weight:600">Mã thi</label><p class="mute small" style="margin:2px 0 8px">Giáo viên đã gửi mã thi riêng cho từng bạn, ví dụ HSK1234.</p>' +
      '<input type="text" id="code" class="code-in" autocomplete="off" autocapitalize="characters" spellcheck="false" required>' +
      (err ? '<p class="notice err" style="margin-top:12px">' + esc(err) + '</p>' : '') +
      '<button class="btn pri" style="width:100%;margin-top:14px" id="go">Vào thi</button></form>' +
      '<p class="small mute" style="text-align:center;margin-top:16px"><a href="#ket-qua" id="res">Xem kết quả thi</a> · Dùng Google Chrome trên máy tính và có micro.</p></div></div>';
    var saved = load('hsk4_code'); if (saved) document.getElementById('code').value = saved;
    document.getElementById('res').onclick = function (e) { e.preventDefault(); renderResult(); };
    document.getElementById('f').onsubmit = async function (e) {
      e.preventDefault();
      var code = document.getElementById('code').value.trim().toUpperCase();
      if (!code) return;
      var b = document.getElementById('go'); b.disabled = true; b.textContent = 'Đang kiểm tra…';
      try {
        var r = await api('login', { code: code, device: DEVICE, ua: navigator.userAgent });
        S.code = code; S.token = r.token; S.name = r.name; S.exam = r.exam; S.state = r.state;
        store('hsk4_code', code);
        S.violations = r.state.violations || 0;
        ['R', 'W'].forEach(function (k) { if (r.state.sec[k]) S.answers[k] = r.state.sec[k].answers || {}; });
        Object.keys(S.answers.W).forEach(function (id) { if (Array.isArray(S.answers.W[id])) S.arr[id] = null; });
        prepareLists();
        restoreArr();
        if (r.state.status === 'new') renderConfirm(); else renderResume();
      } catch (er) { renderLogin(er.message); }
    };
  }

  function restoreArr() {
    S.listW.forEach(function (x) {
      if (x.kind !== 'arrange') return;
      var a = S.answers.W[x.id];
      var idx = [];
      if (Array.isArray(a)) { var used = {}; a.forEach(function (t) { for (var j = 0; j < x.chunks.length; j++) if (!used[j] && x.chunks[j] === t) { used[j] = 1; idx.push(j); break; } }); }
      S.arr[x.id] = idx;
    });
  }

  function renderConfirm() {
    $app.innerHTML = '<div class="center"><div class="narrow card"><h2>Xin chào, ' + esc(S.name) + '</h2><p class="mute">Mã thi ' + esc(S.code) + '. Nếu không phải tên của bạn, hãy báo giáo viên ngay.</p>' +
      '<h3 style="margin-top:18px;font-size:18px">Quy chế thi</h3><ol class="rules">' +
      '<li>Bài thi gồm 3 phần làm lần lượt: <b>Đọc</b> (50 câu, 45 phút), <b>Viết</b> (40 câu, 40 phút), <b>Nói</b> (6 lần ghi âm, khoảng 15 phút). Nộp phần nào thì không quay lại phần đó.</li>' +
      '<li>Bài thi chạy ở <b>chế độ toàn màn hình</b>. Không chuyển tab, không mở ứng dụng khác.</li>' +
      '<li>Mỗi lần rời khỏi bài thi được tính một lần vi phạm. <b>Đến lần thứ 3, bài thi tự động được nộp.</b></li>' +
      '<li>Không sao chép, không dán nội dung. Tên và mã thi của bạn hiện mờ trên màn hình.</li>' +
      '<li>Bài làm được lưu liên tục. Nếu mất mạng hoặc lỡ tắt máy, mở lại trang và nhập mã thi để làm tiếp; đồng hồ vẫn chạy.</li>' +
      '<li>Hết giờ, phần đang làm tự động được nộp.</li></ol>' +
      '<label class="row" style="margin:10px 0 16px;cursor:pointer"><input type="checkbox" id="ok" style="width:22px;height:22px;accent-color:var(--brand)"> <span>Tôi đã đọc và đồng ý với quy chế thi.</span></label>' +
      '<button class="btn pri" id="next" style="width:100%" disabled>Tiếp tục: kiểm tra micro</button></div></div>';
    var c = document.getElementById('ok'), n = document.getElementById('next');
    c.onchange = function () { n.disabled = !c.checked; };
    n.onclick = function () { renderMic(function () { startSection('R'); }); };
  }

  function renderResume() {
    var st = S.state.status;
    $app.innerHTML = '<div class="center"><div class="narrow card"><h2>Tiếp tục bài thi</h2><p>Xin chào ' + esc(S.name) + '. Bạn đang ở phần <b>' + SECNAME[st] + '</b>. Bài làm trước đó đã được lưu, đồng hồ vẫn đang chạy.</p>' +
      (S.violations ? '<p class="notice warn">Bạn đã rời bài thi ' + S.violations + '/' + MAXV + ' lần.</p>' : '') +
      '<button class="btn pri" id="go" style="width:100%;margin-top:14px">' + (st === 'S' ? 'Kiểm tra lại micro' : 'Vào lại phòng thi') + '</button></div></div>';
    document.getElementById('go').onclick = function () {
      if (st === 'S') renderMic(function () { startSection('S'); });
      else enterRoom(function () { startSection(st); });
    };
  }

  function enterRoom(then) {
    document.documentElement.requestFullscreen().then(function () { guardOn(); then(); }).catch(function () {
      toast('Cần cho phép chế độ toàn màn hình để vào thi. Hãy bấm lại.', 4000);
    });
  }

  // ---------------------------------------------------------- kiểm tra micro
  function renderMic(then) {
    $app.innerHTML = '<div class="center"><div class="narrow card"><h2>Kiểm tra micro</h2>' +
      '<p>Bài thi có phần Nói nên cần dùng micro. Bấm nút dưới đây, cho phép trình duyệt dùng micro, rồi <b>đọc to câu sau trong 6 giây</b>:</p>' +
      '<p class="zh" style="font-size:26px;text-align:center;margin:14px 0">我们一起去爬长城吧。</p>' +
      '<div class="row"><button class="btn pri" id="t">Bắt đầu kiểm tra</button><div class="meter"><i id="lv"></i></div></div>' +
      '<div id="out" style="margin-top:14px"></div>' +
      '<button class="btn pri" id="go" style="width:100%;margin-top:16px" disabled>Vào phòng thi</button></div></div>';
    var go = document.getElementById('go');
    go.onclick = function () { enterRoom(then); };
    document.getElementById('t').onclick = async function () {
      var btn = this, out = document.getElementById('out');
      btn.disabled = true; out.innerHTML = '<p class="mute">Đang ghi âm 6 giây… hãy đọc to câu trên.</p>';
      var rec;
      try { rec = await startRecording(document.getElementById('lv')); }
      catch (e) {
        out.innerHTML = '<p class="notice err">Không dùng được micro (' + esc(e.name || e.message) + '). Hãy bấm biểu tượng ổ khoá cạnh thanh địa chỉ → Micrô → Cho phép, rồi tải lại trang.</p>';
        btn.disabled = false; return;
      }
      await sleep(6000);
      var r = await rec.stop();
      var url = URL.createObjectURL(r.blob);
      var heard = r.transcript.trim();
      var okMic = r.blob.size > 2000 && r.peak > 0.02;
      out.innerHTML = '<p>' + (okMic ? '<span class="pill ok">Micro hoạt động</span>' : '<span class="pill red">Chưa nghe thấy tiếng</span>') + '</p>' +
        '<audio controls src="' + url + '" style="width:100%;margin:8px 0"></audio>' +
        (heard ? '<p class="notice ok">Máy nhận dạng được: <span class="zh">' + esc(heard) + '</span></p>'
          : '<p class="notice warn">Máy chưa nhận dạng được chữ. Bạn vẫn có thể thi, giáo viên sẽ nghe ghi âm để chấm. Nếu được, hãy thử lại ở nơi yên tĩnh hơn.</p>') +
        '<p class="small mute">Nghe lại đoạn ghi âm để chắc giọng bạn rõ. Có thể thử lại nhiều lần.</p>';
      btn.disabled = false; btn.textContent = 'Thử lại';
      if (okMic) go.disabled = false;
    };
  }

  // ghi âm + nhận dạng giọng nói
  async function startRecording(meterEl) {
    var stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    var mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); }) || '';
    var mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    var chunks = [];
    mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    mr.start(1000);
    var t0 = Date.now();
    // đo mức âm
    var peak = 0, raf, ac;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      var an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(stream).connect(an);
      var buf = new Uint8Array(an.fftSize);
      (function tick() {
        an.getByteTimeDomainData(buf);
        var m = 0; for (var i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128) / 128);
        peak = Math.max(peak, m);
        if (meterEl) meterEl.style.width = Math.min(100, m * 160) + '%';
        raf = requestAnimationFrame(tick);
      })();
    } catch (e) {}
    // nhận dạng tiếng Trung
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var asr = { fin: '', inter: '', on: true, err: '' };
    if (SR) {
      var r = new SR(); r.lang = 'zh-CN'; r.continuous = true; r.interimResults = true;
      r.onresult = function (e) {
        var it = '';
        for (var i = e.resultIndex; i < e.results.length; i++) { if (e.results[i].isFinal) asr.fin += e.results[i][0].transcript; else it += e.results[i][0].transcript; }
        asr.inter = it;
      };
      r.onerror = function (e) { asr.err = e.error; };
      r.onend = function () { if (asr.on && ['not-allowed', 'service-not-allowed', 'network'].indexOf(asr.err) < 0) { try { r.start(); } catch (e) {} } };
      try { r.start(); } catch (e) {}
      asr.r = r;
    }
    return {
      stop: function () {
        return new Promise(function (resolve) {
          asr.on = false;
          if (asr.r) try { asr.r.stop(); } catch (e) {}
          mr.onstop = function () {
            cancelAnimationFrame(raf);
            if (ac) ac.close().catch(function () {});
            stream.getTracks().forEach(function (t) { t.stop(); });
            setTimeout(function () {
              resolve({ blob: new Blob(chunks, { type: mr.mimeType || 'audio/webm' }), mime: mr.mimeType || 'audio/webm', transcript: asr.fin + asr.inter, dur: Math.round((Date.now() - t0) / 1000), peak: peak, asrErr: asr.err });
            }, 700);
          };
          try { mr.stop(); } catch (e) { resolve({ blob: new Blob(chunks), mime: 'audio/webm', transcript: '', dur: 0, peak: 0 }); }
        });
      }
    };
  }

  // ---------------------------------------------------------- phần Đọc / Viết
  async function startSection(k) {
    try {
      var r = await api('start', { sec: k });
      S.state = r.state;
    } catch (e) { toast(e.message, 5000); return; }
    S.sec = k;
    if (k === 'S') { renderSpeakIntro(); return; }
    var sec = S.state.sec[k];
    if (now() > sec.end) { await submitSection(k, true); return; }
    renderSection(k);
  }

  function collect(k) {
    if (k === 'W') {
      var out = {};
      S.listW.forEach(function (x) {
        if (x.kind === 'arrange') out[x.id] = (S.arr[x.id] || []).map(function (j) { return x.chunks[j]; });
        else if (S.answers.W[x.id] !== undefined) out[x.id] = S.answers.W[x.id];
      });
      return out;
    }
    return Object.assign({}, S.answers.R);
  }

  function answered(k, x) {
    if (k === 'R') return S.answers.R[x.id] !== undefined && S.answers.R[x.id] !== null;
    if (x.kind === 'arrange') return (S.arr[x.id] || []).length === x.chunks.length;
    return hanCount(S.answers.W[x.id]) > 0;
  }

  function renderSection(k) {
    var list = S['list' + k];
    $app.innerHTML = '<div class="bar"><div class="in"><span class="sec">' + SECNAME[k] + '</span><span class="who">' + esc(S.name) + ' · ' + esc(S.code) + '</span><span class="spacer"></span>' +
      '<span class="small mute" id="prog"></span><span class="timer" id="timer">--:--</span><button class="btn red" id="sub">Nộp phần ' + (k === 'R' ? 'Đọc' : 'Viết') + '</button></div></div>' +
      '<div class="layout"><aside class="navq" id="nav"></aside><main id="q"></main></div>';
    document.getElementById('sub').onclick = function () { confirmSubmit(k); };
    renderNav(k); renderQ(k); tick(k);
    clearInterval(S.timerI); S.timerI = setInterval(function () { tick(k); }, 1000);
    clearInterval(S.saveI); S.saveI = setInterval(function () { flush(k); }, 5000);
  }

  function renderNav(k) {
    var list = S['list' + k], html = '', part = 0, done = 0;
    list.forEach(function (x, i) {
      if (x.part !== part) { if (part) html += '</div>'; part = x.part; html += '<h4>' + PARTNAME[k][part] + '</h4><div class="grid">'; }
      var a = answered(k, x); if (a) done++;
      html += '<button data-i="' + i + '" class="' + (a ? 'done ' : '') + (S.flags[x.id] ? 'flag ' : '') + (S.cur[k] === i ? 'cur' : '') + '" aria-label="Câu ' + x.no + '">' + x.no + '</button>';
    });
    html += '</div><div class="legend"><span><i style="background:var(--brand2)"></i>Đã làm</span><span><i></i>Chưa làm</span><span><i style="background:var(--warn);border-radius:50%"></i>Xem lại</span></div>';
    var nav = document.getElementById('nav');
    nav.innerHTML = html;
    nav.querySelectorAll('button').forEach(function (b) { b.onclick = function () { S.cur[k] = Number(b.dataset.i); renderQ(k); renderNav(k); }; });
    document.getElementById('prog').textContent = 'Đã làm ' + done + '/' + list.length;
  }

  // cập nhật trạng thái ô câu hỏi mà không vẽ lại (tránh mất cú bấm khi ô nhập vừa mất tiêu điểm)
  function markNav(k) {
    var list = S['list' + k], done = 0;
    document.querySelectorAll('#nav button[data-i]').forEach(function (b) {
      var x = list[Number(b.dataset.i)], a = answered(k, x); if (a) done++;
      b.classList.toggle('done', a);
    });
    var pg = document.getElementById('prog'); if (pg) pg.textContent = 'Đã làm ' + done + '/' + list.length;
  }

  function optsHtml(k, x) {
    var name = 'o_' + x.id;
    return '<div class="opts" role="radiogroup">' + x.perm.map(function (orig, j) {
      var sel = S.answers.R[x.id] === orig;
      return '<label class="opt' + (sel ? ' sel' : '') + '"><input type="radio" name="' + name + '" value="' + orig + '"' + (sel ? ' checked' : '') + '><b>' + 'ABCD'[j] + '</b><span class="zh">' + esc(x.options[orig]) + '</span></label>';
    }).join('') + '</div>';
  }

  function renderQ(k) {
    var list = S['list' + k], i = S.cur[k], x = list[i], el = document.getElementById('q');
    var head = '<p class="small mute" style="margin:0 0 6px">' + PARTNAME[k][x.part] + ' · ' + PARTHINT[k][x.part] + '</p>';
    var body = '', split = false;
    if (k === 'R') {
      if (x.kind === 'cloze') body = '<div class="card"><span class="qno">Câu ' + x.no + '</span><p class="qtext zh">' + esc(x.text).replace(/（(\d)）/g, '<u>（$1）</u>') + '</p>' + optsHtml(k, x) + '</div>';
      else if (x.kind === 'order') body = '<div class="card"><span class="qno">Câu ' + x.no + '</span><ul class="parts zh">' + x.parts.map(function (p, j) { return '<li><b>' + 'ABC'[j] + '</b>' + esc(p) + '</li>'; }).join('') + '</ul><p class="ask">Thứ tự đúng là:</p>' + optsHtml(k, x) + '</div>';
      else if (x.kind === 'short') body = '<div class="card"><span class="qno">Câu ' + x.no + '</span><p class="qtext zh">' + esc(x.text) + '</p><p class="ask zh">★ ' + esc(x.q) + '</p>' + optsHtml(k, x) + '</div>';
      else {
        split = true;
        var p = S.exam.passages[x.passage];
        body = '<div class="card passage zh"><h3 style="font-size:20px;margin-bottom:6px">' + esc(p.title) + '</h3>' + p.text.split('\n').map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>' +
          '<div class="card"><span class="qno">Câu ' + x.no + '</span><p class="ask zh">' + esc(x.q) + '</p>' + optsHtml(k, x) + '</div>';
      }
    } else {
      if (x.kind === 'arrange') {
        var used = S.arr[x.id] || [];
        body = '<div class="card"><span class="qno">Câu ' + x.no + '</span><p class="small mute">Câu của bạn:</p><div class="chips line zh" id="line">' +
          (used.length ? used.map(function (j, pos) { return '<button class="chip" data-pos="' + pos + '">' + esc(x.chunks[j]) + '</button>'; }).join('') : '<span class="mute small">Bấm các từ bên dưới để ghép câu…</span>') + '</div>' +
          '<div class="chips bank zh" id="bank">' + x.chunkPerm.filter(function (j) { return used.indexOf(j) < 0; }).map(function (j) { return '<button class="chip" data-j="' + j + '">' + esc(x.chunks[j]) + '</button>'; }).join('') + '</div>' +
          '<div class="row" style="margin-top:10px"><button class="btn ghost small" id="clr">Làm lại câu này</button></div></div>';
      } else if (x.kind === 'sentence') {
        body = '<div class="card"><span class="qno">Câu ' + x.no + '</span><p class="qtext zh"><span class="word">' + esc(x.word) + '</span>　情境：' + esc(x.context) + '</p>' +
          '<textarea class="zh" id="ta" rows="3" placeholder="Gõ câu của bạn bằng chữ Hán…" style="font-size:19px"></textarea><div class="count" id="cnt"></div></div>';
      } else {
        body = '<div class="card"><span class="qno">Câu ' + x.no + '</span><p class="qtext zh" style="white-space:pre-line">' + esc(x.prompt) + '</p>' +
          '<textarea class="zh" id="ta" rows="' + (x.kind === 'essay' ? 10 : 4) + '" placeholder="Gõ bài của bạn bằng chữ Hán…" style="font-size:19px"></textarea><div class="count" id="cnt"></div></div>';
      }
    }
    var flag = S.flags[x.id];
    el.innerHTML = head + '<div class="qwrap' + (split ? ' split' : '') + '">' + body + '</div>' +
      '<div class="foot" style="margin-top:14px"><button class="btn" id="prev"' + (i === 0 ? ' disabled' : '') + '>← Câu trước</button>' +
      '<button class="btn" id="flag">' + (flag ? 'Bỏ đánh dấu' : 'Đánh dấu xem lại') + '</button><span class="spacer"></span>' +
      '<button class="btn pri" id="next"' + (i === list.length - 1 ? ' disabled' : '') + '>Câu sau →</button></div>';
    document.getElementById('prev').onclick = function () { S.cur[k]--; renderQ(k); renderNav(k); };
    document.getElementById('next').onclick = function () { S.cur[k]++; renderQ(k); renderNav(k); };
    document.getElementById('flag').onclick = function () { S.flags[x.id] = !S.flags[x.id]; renderQ(k); renderNav(k); };
    el.querySelectorAll('input[type=radio]').forEach(function (r) {
      r.onchange = function () { S.answers.R[x.id] = Number(r.value); S.dirty[x.id] = 1; el.querySelectorAll('.opt').forEach(function (o) { o.classList.toggle('sel', o.querySelector('input').checked); }); renderNav(k); };
    });
    if (x.kind === 'arrange') {
      el.querySelectorAll('#bank .chip').forEach(function (b) { b.onclick = function () { (S.arr[x.id] = S.arr[x.id] || []).push(Number(b.dataset.j)); S.dirty[x.id] = 1; renderQ(k); renderNav(k); }; });
      el.querySelectorAll('#line .chip').forEach(function (b) { b.onclick = function () { S.arr[x.id].splice(Number(b.dataset.pos), 1); S.dirty[x.id] = 1; renderQ(k); renderNav(k); }; });
      document.getElementById('clr').onclick = function () { S.arr[x.id] = []; S.dirty[x.id] = 1; renderQ(k); renderNav(k); };
    }
    var ta = document.getElementById('ta');
    if (ta) {
      ta.value = S.answers.W[x.id] || '';
      var cnt = document.getElementById('cnt');
      var upd = function () { var n = hanCount(ta.value); cnt.textContent = n + ' chữ Hán' + (x.minChars ? ' / tối thiểu ' + x.minChars : ''); cnt.style.color = x.minChars && n < x.minChars ? 'var(--warn)' : ''; };
      upd();
      ta.oninput = function () { S.answers.W[x.id] = ta.value.slice(0, 2000); S.dirty[x.id] = 1; upd(); markNav(k); };
    }
    el.scrollIntoView({ block: 'start' });
  }

  async function flush(k) {
    var ids = Object.keys(S.dirty);
    if (!ids.length || S.busy) return;
    var all = collect(k), part = {};
    ids.forEach(function (id) { part[id] = all[id] === undefined ? null : all[id]; });
    S.dirty = {};
    try {
      var r = await api('save', { sec: k, answers: part }, 1);
      if (r.closed) { await submitSection(k, true); }
    } catch (e) { ids.forEach(function (id) { S.dirty[id] = 1; }); }
  }

  function tick(k) {
    var sec = S.state.sec[k]; if (!sec) return;
    var left = sec.end - now();
    var t = document.getElementById('timer'); if (!t) return;
    t.textContent = fmt(left);
    t.classList.toggle('low', left < 5 * 60 * 1000);
    if (left <= 0 && !S.autoSub) { S.autoSub = true; submitSection(k, true); }
  }

  function confirmSubmit(k) {
    var list = S['list' + k], miss = list.filter(function (x) { return !answered(k, x); }).length;
    var m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = '<div class="card"><h3>Nộp phần ' + (k === 'R' ? 'Đọc' : 'Viết') + '?</h3><p>' + (miss ? 'Bạn còn <b>' + miss + ' câu</b> chưa làm xong. ' : 'Bạn đã làm hết các câu. ') +
      'Sau khi nộp, bạn không thể quay lại phần này.</p><div class="row" style="justify-content:flex-end"><button class="btn" id="no">Làm tiếp</button><button class="btn red" id="yes">Nộp bài</button></div></div>';
    document.body.appendChild(m);
    m.querySelector('#no').onclick = function () { m.remove(); };
    m.querySelector('#yes').onclick = function () { m.remove(); submitSection(k, false); };
  }

  async function submitSection(k, auto) {
    clearInterval(S.timerI); clearInterval(S.saveI);
    S.busy = true;
    $app.innerHTML = '<div class="center"><div class="narrow card"><h2>' + (auto ? 'Hết giờ' : 'Đang nộp bài') + '</h2><p class="mute">Đang gửi phần ' + SECNAME[k] + '…</p></div></div>';
    for (var i = 0; i < 20; i++) {
      try {
        var r = await api('submitSec', { sec: k, answers: collect(k) });
        S.state = r.state; S.busy = false; S.autoSub = false; S.dirty = {};
        var next = k === 'R' ? 'W' : 'S';
        renderBreak(k, next);
        return;
      } catch (e) {
        if (e.server) { S.busy = false; toast(e.message, 6000); renderLogin(e.message); return; }
        $app.querySelector('.mute').textContent = 'Mất kết nối, đang thử lại (' + (i + 1) + ')… Đừng đóng trang.';
        await sleep(3000);
      }
    }
  }

  function renderBreak(done, next) {
    S.sec = null;
    var info = next === 'W' ? 'Phần Viết gồm 40 câu, làm trong 40 phút. Cần gõ chữ Hán bằng bộ gõ pinyin.' : 'Phần Nói gồm 4 nhiệm vụ với 6 lần ghi âm, khoảng 15 phút. Hãy ngồi ở nơi yên tĩnh, đeo tai nghe có micro nếu có.';
    $app.innerHTML = '<div class="center"><div class="narrow card"><span class="pill ok">Đã nộp phần ' + (done === 'R' ? 'Đọc' : 'Viết') + '</span><h2 style="margin-top:10px">Phần tiếp theo: ' + SECNAME[next] + '</h2><p>' + info + '</p>' +
      '<p class="small mute">Đồng hồ của phần mới chỉ bắt đầu khi bạn bấm nút dưới đây. Bạn vẫn đang ở trong phòng thi.</p>' +
      '<button class="btn pri" id="go" style="width:100%;margin-top:10px">Bắt đầu phần ' + (next === 'W' ? 'Viết' : 'Nói') + '</button></div></div>';
    document.getElementById('go').onclick = function () { startSection(next); };
  }

  // ---------------------------------------------------------- phần Nói
  function renderSpeakIntro() {
    var done = S.state.sec.S.done || [];
    var list = S.exam.speaking;
    var html = list.map(function (t) {
      var ok = done.indexOf(t.id) >= 0;
      return '<li>' + TASKNAME[t.id] + ' · chuẩn bị ' + t.prep + ' giây, nói tối đa ' + (t.time >= 120 ? (t.time / 60) + ' phút' : t.time + ' giây') + (ok ? ' <span class="pill ok">Đã ghi âm</span>' : '') + '</li>';
    }).join('');
    $app.innerHTML = '<div class="center"><div class="narrow card"><h2>Phần Nói · 口语</h2><ol class="rules">' + html + '</ol>' +
      '<p class="notice warn">Mỗi nhiệm vụ có thời gian chuẩn bị, sau đó máy <b>tự động ghi âm</b>. Bấm "Nói xong" khi bạn đã nói hết. Mỗi nhiệm vụ chỉ ghi âm một lần.</p>' +
      '<button class="btn pri" id="go" style="width:100%;margin-top:14px">' + (done.length ? 'Làm tiếp' : 'Bắt đầu') + '</button></div></div>';
    document.getElementById('go').onclick = function () { nextTask(); };
  }

  function nextTask() {
    var done = S.state.sec.S.done || [];
    var t = S.exam.speaking.find(function (x) { return done.indexOf(x.id) < 0; });
    if (!t) { finishAll(); return; }
    runTask(t);
  }

  function taskContent(t) {
    if (t.kind === 'read') return '<h3 class="zh" style="text-align:center;font-size:22px">' + esc(t.title) + '</h3><div class="readtext zh">' + t.text.split('\n').map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('') + '</div>';
    if (t.kind === 'picture') return '<img class="task-img" alt="Tranh cho phần nhìn tranh nói" src="' + t.image + '"><p class="qtext zh">' + esc(t.q) + '</p>';
    return '<p class="qtext zh" style="font-size:24px;text-align:center;margin:30px 0">' + esc(t.q) + '</p>';
  }

  function stepsHtml(cur) {
    var done = S.state.sec.S.done || [];
    return '<div class="steps">' + S.exam.speaking.map(function (x) { return '<span class="' + (x.id === cur ? 'on' : (done.indexOf(x.id) >= 0 ? 'ok' : '')) + '">' + TASKNAME[x.id].replace('Nhiệm vụ ', 'NV') + '</span>'; }).join('') + '</div>';
  }

  async function runTask(t) {
    S.sec = 'S';
    var hint = t.kind === 'read' ? 'Đọc to đoạn văn dưới đây.' : (t.kind === 'picture' ? 'Nhìn tranh và trả lời.' : 'Trả lời câu hỏi bằng tiếng Trung, nói càng đầy đủ càng tốt.');
    $app.innerHTML = '<div class="bar"><div class="in"><span class="sec">' + SECNAME.S + '</span><span class="who">' + esc(S.name) + ' · ' + esc(S.code) + '</span></div></div>' +
      '<div class="stage">' + stepsHtml(t.id) + '<div class="card"><h2 style="font-size:22px">' + TASKNAME[t.id] + '</h2><p class="mute">' + hint + '</p>' +
      '<div class="phase" id="ph" style="margin:10px 0 6px"></div><div class="meter" style="margin-bottom:14px"><i id="lv"></i></div>' + taskContent(t) + '</div></div>';
    var ph = document.getElementById('ph');
    // chuẩn bị
    var skip = false, end = Date.now() + t.prep * 1000;
    ph.innerHTML = '<span class="pill warn">Chuẩn bị</span><span class="big" id="cd"></span><span class="spacer"></span><button class="btn" id="skip">Bắt đầu nói ngay</button>';
    document.getElementById('skip').onclick = function () { skip = true; };
    while (!skip && Date.now() < end) { document.getElementById('cd').textContent = fmt(end - Date.now()); await sleep(200); }
    // ghi âm
    var rec;
    try { rec = await startRecording(document.getElementById('lv')); }
    catch (e) { ph.innerHTML = '<p class="notice err">Không mở được micro: ' + esc(e.message) + '. Hãy báo giáo viên.</p><button class="btn pri" id="re">Thử lại</button>'; document.getElementById('re').onclick = function () { runTask(t); }; return; }
    var stop = false, t0 = Date.now(); end = t0 + t.time * 1000;
    ph.innerHTML = '<span class="rec-dot"></span><b>Đang ghi âm</b><span class="big" id="cd"></span><span class="spacer"></span><button class="btn red" id="stop" disabled>Nói xong</button>';
    var sb = document.getElementById('stop');
    sb.onclick = function () { stop = true; };
    while (!stop && Date.now() < end) {
      document.getElementById('cd').textContent = fmt(end - Date.now());
      if (Date.now() - t0 > 8000) sb.disabled = false;
      await sleep(200);
    }
    ph.innerHTML = '<span class="pill">Đang lưu bài nói…</span>';
    var r = await rec.stop();
    await uploadTask(t, r);
  }

  async function uploadTask(t, r) {
    var ph = document.getElementById('ph');
    var b64 = await new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result).split(',')[1] || ''); }; fr.readAsDataURL(r.blob); });
    for (var i = 0; i < 6; i++) {
      try {
        await api('audio', { task: t.id, b64: b64, mime: r.mime, transcript: r.transcript, dur: r.dur }, 2);
        S.state.sec.S.done = (S.state.sec.S.done || []).concat([t.id]);
        toast('Đã lưu ' + TASKNAME[t.id]);
        nextTask();
        return;
      } catch (e) {
        if (e.server) { ph.innerHTML = '<p class="notice err">' + esc(e.message) + '</p>'; return; }
        ph.innerHTML = '<span class="pill warn">Mất kết nối, đang thử lưu lại (' + (i + 1) + ')… đừng đóng trang.</span>';
        await sleep(4000);
      }
    }
    ph.innerHTML = '<p class="notice err">Chưa lưu được bài nói vì mất mạng.</p><button class="btn pri" id="re">Thử lưu lại</button>';
    document.getElementById('re').onclick = function () { uploadTask(t, r); };
  }

  async function finishAll() {
    $app.innerHTML = '<div class="center"><div class="narrow card"><h2>Đang nộp bài…</h2></div></div>';
    for (var i = 0; i < 10; i++) {
      try { await api('finish', {}); guardOff(); renderDone(false); return; }
      catch (e) { if (e.server) { renderDone(false); return; } await sleep(3000); }
    }
    $app.innerHTML = '<div class="center"><div class="narrow card"><p class="notice err">Chưa nộp được vì mất mạng.</p><button class="btn pri" id="re">Thử lại</button></div></div>';
    document.getElementById('re').onclick = finishAll;
  }

  function renderDone(forced) {
    guardOff();
    clearInterval(S.timerI); clearInterval(S.saveI);
    S.token = null;
    $app.innerHTML = '<div class="center"><div class="narrow card" style="text-align:center"><div class="seal zh" style="margin:0 auto 12px">完</div><h2>' + (forced ? 'Bài thi đã được nộp tự động' : 'Bạn đã hoàn thành bài thi') + '</h2>' +
      '<p>' + (forced ? 'Bạn đã rời khỏi bài thi ' + MAXV + ' lần nên hệ thống tự động nộp bài. Các câu đã làm vẫn được chấm.' : 'Cảm ơn ' + esc(S.name || '') + '. Bài làm và ghi âm đã được lưu.') + '</p>' +
      '<p class="mute">Kết quả sẽ có sau khi giáo viên chấm xong. Bạn có thể xem bằng mã thi ở mục "Xem kết quả thi".</p>' +
      '<button class="btn" id="home" style="margin-top:10px">Về trang đầu</button></div></div>';
    document.getElementById('home').onclick = function () { renderLogin(); };
  }

  // ---------------------------------------------------------- xem kết quả
  function renderResult(msg) {
    guardOff();
    $app.innerHTML = '<div class="center"><div class="narrow"><form class="card" id="f"><h2>Xem kết quả thi</h2><label for="c" class="small mute">Mã thi</label>' +
      '<input id="c" type="text" class="code-in" autocomplete="off" required><button class="btn pri" style="width:100%;margin-top:12px">Xem</button><div id="out" style="margin-top:14px"></div></form>' +
      '<p class="small" style="text-align:center;margin-top:14px"><a href="#" id="back">← Về trang thi</a></p></div></div>';
    var saved = load('hsk4_code'); if (saved) document.getElementById('c').value = saved;
    document.getElementById('back').onclick = function (e) { e.preventDefault(); renderLogin(); };
    document.getElementById('f').onsubmit = async function (e) {
      e.preventDefault();
      var out = document.getElementById('out');
      out.innerHTML = '<p class="mute">Đang tra cứu…</p>';
      try {
        var r = await api('result', { code: document.getElementById('c').value.trim().toUpperCase() });
        if (!r.published) { out.innerHTML = '<p class="notice warn">' + esc(r.name) + ': giáo viên chưa công bố điểm.</p>'; return; }
        out.innerHTML = '<h3>' + esc(r.name) + '</h3><table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:17px">' +
          [['Đọc', r.R], ['Viết', r.W], ['Nói', r.S]].map(function (x) { return '<tr><td style="padding:6px 0;border-bottom:1px solid var(--line)">' + x[0] + '</td><td style="text-align:right;border-bottom:1px solid var(--line)"><b>' + x[1] + '</b> / 10</td></tr>'; }).join('') +
          '<tr><td style="padding:8px 0;font-weight:700">Điểm tổng kết</td><td style="text-align:right;font-size:24px;font-weight:700;color:var(--brand)">' + r.total + '</td></tr></table>' +
          (r.comment ? '<p class="notice ok" style="margin-top:10px">Nhận xét: ' + esc(r.comment) + '</p>' : '');
      } catch (er) { out.innerHTML = '<p class="notice err">' + esc(er.message) + '</p>'; }
    };
  }

  // báo "đang trực tuyến" cho giáo viên và giữ quyền dùng mã thi trên máy này
  setInterval(function () { if (S.token && S.guard) api('ping', {}, 1).catch(function () {}); }, 60000);

  if (!API || API.indexOf('__') === 0) { $app.innerHTML = '<div class="center"><p class="notice err">Chưa cấu hình địa chỉ máy chủ (config.js).</p></div>'; return; }
  if (location.hash === '#ket-qua') renderResult(); else renderLogin();
})();
