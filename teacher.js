// HSK4 · Thi giữa khoá — trang giáo viên
(function () {
  'use strict';
  var API = window.HSK4_API;
  var $app = document.getElementById('app');
  var T = { t: null, data: null, tab: 'hv', detail: null, refreshI: null };
  var KIND = { arrange: 'Sắp xếp từ', sentence: 'Đặt câu', reply: 'Đáp tình huống', essay: 'Đoạn văn' };
  var TASK = { s1: 'NV1 · Đọc to', s2a: 'NV2 · Câu hỏi 1', s2b: 'NV2 · Câu hỏi 2', s2c: 'NV2 · Câu hỏi 3', s3: 'NV3 · Nhìn tranh', s4: 'NV4 · Chủ đề' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { return null; } }
  function num(x) { return (Math.round(Number(x) * 100) / 100).toLocaleString('vi-VN'); }
  function han(t) { return (String(t || '').match(/[一-鿿]/g) || []).length; }
  function toast(m) { var d = document.createElement('div'); d.className = 'notice ok'; d.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:50;box-shadow:0 4px 20px rgba(0,0,0,.15)'; d.textContent = m; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }

  async function api(a, body) {
    body = Object.assign({ a: a, t: T.t }, body || {});
    var r = await fetch(API, { method: 'POST', body: JSON.stringify(body) });
    var j = await r.json();
    if (!j.ok) {
      if (/hết hạn/.test(j.error || '')) { ss('hsk4_t', null); T.t = null; renderLogin('Phiên đăng nhập đã hết hạn.'); }
      throw new Error(j.error || 'Lỗi máy chủ');
    }
    return j;
  }

  // ---------------------------------------------------------- đăng nhập
  async function renderLogin(msg) {
    clearInterval(T.refreshI);
    var init = true;
    try { init = (await api('tStatus')).initialized; } catch (e) { msg = msg || e.message; }
    $app.innerHTML = '<div class="center"><form class="card narrow" id="f"><h2>' + (init ? 'Trang chấm thi HSK4' : 'Tạo mật khẩu giáo viên') + '</h2>' +
      '<p class="mute">' + (init ? 'Nhập mật khẩu giáo viên.' : 'Lần đầu sử dụng: đặt mật khẩu (ít nhất 6 ký tự) để bảo vệ trang chấm.') + '</p>' +
      '<input type="password" id="p" autocomplete="' + (init ? 'current-password' : 'new-password') + '" required>' +
      (msg ? '<p class="notice err" style="margin-top:10px">' + esc(msg) + '</p>' : '') +
      '<button class="btn pri" style="width:100%;margin-top:12px">' + (init ? 'Đăng nhập' : 'Tạo mật khẩu') + '</button></form></div>';
    document.getElementById('f').onsubmit = async function (e) {
      e.preventDefault();
      try { var r = await api(init ? 'tLogin' : 'tInit', { pass: document.getElementById('p').value }); T.t = r.t; ss('hsk4_t', r.t); dashboard(); }
      catch (er) { renderLogin(er.message); }
    };
  }

  // ---------------------------------------------------------- bảng điều khiển
  function shell(inner) {
    return '<div class="top"><div class="in"><h1>Chấm thi HSK4 · Giữa khoá</h1><div class="tabs">' +
      [['hv', 'Học viên'], ['tk', 'Thống kê câu hỏi'], ['cd', 'Cài đặt']].map(function (x) { return '<button data-tab="' + x[0] + '" class="' + (T.tab === x[0] && !T.detail ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') +
      '</div><span class="spacer"></span><button class="btn ghost small" id="out">Đăng xuất</button></div></div><div class="wrap" id="main">' + inner + '</div>';
  }
  function bindShell() {
    document.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { T.tab = b.dataset.tab; T.detail = null; dashboard(); }; });
    document.getElementById('out').onclick = function () { ss('hsk4_t', null); T.t = null; renderLogin(); };
  }

  async function dashboard() {
    clearInterval(T.refreshI);
    if (T.tab === 'tk') return stats();
    try { T.data = await api('tList'); } catch (e) { return; }
    if (T.tab === 'cd') return settings();
    var d = T.data;
    var rows = d.students.map(function (s) {
      var online = s.lastSeen && Date.now() - s.lastSeen < 90 * 1000 && s.status !== 'done';
      return '<tr><td><span class="dot' + (online ? ' on' : '') + '" title="' + (online ? 'Đang trực tuyến' : '') + '"></span><b style="white-space:nowrap">' + esc(s.name) + '</b><div class="small mute">' + esc(s.code) + '</div></td>' +
        '<td>' + esc(s.statusText) + (s.violations ? ' <span class="pill ' + (s.violations >= 3 ? 'red' : 'warn') + '">Rời bài ' + s.violations + '</span>' : '') + '</td>' +
        '<td class="num">' + num(s.R) + '</td><td class="num">' + num(s.W) + '</td><td class="num">' + num(s.S) + '</td><td class="num"><b>' + num(s.total) + '</b></td>' +
        '<td>' + (s.status === 'done' ? (s.pending ? '<span class="pill warn">Chờ duyệt ' + s.pending + '</span>' : '<span class="pill ok">Đã duyệt</span>') + (s.aiError ? ' <span class="pill red" title="' + esc(s.aiError) + '">Lỗi chấm gợi ý</span>' : (!s.aiDone ? ' <span class="pill">' + (d.apiKey ? 'Đang chấm gợi ý…' : 'Chưa có gợi ý') + '</span>' : '')) : '') + '</td>' +
        '<td style="white-space:nowrap"><button class="btn small" data-open="' + esc(s.code) + '">Xem / chấm</button> <select data-act="' + esc(s.code) + '" aria-label="Thao tác khác" style="width:auto;min-height:40px"><option value="">Thao tác…</option><option value="unlock">Cho đăng nhập lại (đổi máy)</option><option value="reopen">Mở lại phần đang dở</option><option value="full">Xoá bài làm, cho thi lại</option><option value="del">Xoá học viên</option></select></td></tr>';
    }).join('');
    $app.innerHTML = shell(
      '<div class="settings"><div class="card"><label class="switch"><input type="checkbox" id="open"' + (d.open ? ' checked' : '') + '> Mở phòng thi</label><p class="small mute" style="margin:6px 0 0">Khi tắt, học viên không đăng nhập được.</p></div>' +
      '<div class="card"><label class="switch"><input type="checkbox" id="pub"' + (d.published ? ' checked' : '') + '> Công bố điểm</label><p class="small mute" style="margin:6px 0 0">Học viên xem điểm bằng mã thi ở mục "Xem kết quả thi".</p></div>' +
      '<div class="card"><b>Dữ liệu</b><p class="small" style="margin:6px 0 0"><a href="' + esc(d.sheetUrl) + '" target="_blank" rel="noopener">Mở Google Sheet kết quả</a> · <a href="' + esc(d.folderUrl) + '" target="_blank" rel="noopener">Thư mục ghi âm</a></p>' + (d.apiKey ? '' : '<p class="small mute" style="margin:8px 0 0">Điểm gợi ý: sau khi thi, nhắn Claude "chấm bài" trong cuộc trò chuyện.</p>') + '</div></div>' +
      '<div class="row" style="margin-bottom:10px"><h2 style="font-size:22px">Học viên (' + d.students.length + ')</h2><span class="spacer"></span><button class="btn" id="csv">Tải bảng điểm (.csv)</button><button class="btn" id="rf">Làm mới</button></div>' +
      '<div class="scroll"><table><thead><tr><th>Học viên</th><th>Trạng thái</th><th class="num">Đọc</th><th class="num">Viết</th><th class="num">Nói</th><th class="num">Tổng</th><th>Chấm</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" class="mute">Chưa có học viên. Thêm danh sách ở bên dưới.</td></tr>') + '</tbody></table></div>' +
      '<div class="card" style="margin-top:16px"><h3 style="font-size:18px">Thêm học viên</h3><p class="small mute">Mỗi dòng một họ tên. Hệ thống tạo mã thi riêng cho từng người để thầy gửi cho học viên.</p><textarea id="names" rows="4" placeholder="Nguyễn Văn A&#10;Trần Thị B"></textarea><button class="btn pri" id="add" style="margin-top:10px">Tạo mã thi</button><div id="added"></div></div>');
    bindShell();
    document.getElementById('open').onchange = async function () { await api('tSettings', { open: this.checked }); toast(this.checked ? 'Đã mở phòng thi' : 'Đã đóng phòng thi'); };
    document.getElementById('pub').onchange = async function () { await api('tSettings', { published: this.checked }); toast(this.checked ? 'Đã công bố điểm' : 'Đã ẩn điểm'); };
    document.getElementById('rf').onclick = dashboard;
    document.getElementById('csv').onclick = function () {
      var lines = [['Mã thi', 'Họ tên', 'Trạng thái', 'Rời bài', 'Đọc', 'Viết', 'Nói', 'Tổng', 'Còn chờ duyệt']].concat(d.students.map(function (s) { return [s.code, s.name, s.statusText, s.violations, s.R, s.W, s.S, s.total, s.pending]; }));
      var csv = '﻿' + lines.map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'HSK4_bang_diem_giua_khoa.csv'; a.click();
    };
    document.getElementById('add').onclick = async function () {
      var names = document.getElementById('names').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      if (!names.length) return;
      var r = await api('tAdd', { names: names });
      document.getElementById('names').value = '';
      await dashboard();
      document.getElementById('added').innerHTML = '<div class="notice ok" style="margin-top:10px">Đã tạo mã: ' + r.added.map(function (x) { return esc(x.name) + ' – <b>' + esc(x.code) + '</b>'; }).join(' · ') + '</div>';
    };
    document.querySelectorAll('[data-open]').forEach(function (b) { b.onclick = function () { openDetail(b.dataset.open); }; });
    document.querySelectorAll('[data-act]').forEach(function (sel) {
      sel.onchange = async function () {
        var code = sel.dataset.act, v = sel.value; sel.value = '';
        var msg = { unlock: 'Cho học viên ' + code + ' đăng nhập lại trên máy khác?', reopen: 'Mở lại phần đang làm dở cho ' + code + ' (thêm 10 phút nếu đã hết giờ)? Các phần sau sẽ làm lại từ đầu.', full: 'XOÁ TOÀN BỘ bài làm của ' + code + ' và cho thi lại từ đầu? Không thể hoàn tác.', del: 'Xoá học viên ' + code + ' khỏi danh sách? Không thể hoàn tác.' }[v];
        if (!v || !(await ask(msg))) return;
        if (v === 'del') await api('tDel', { code: code }); else await api('tReset', { code: code, full: v === 'full', reopen: v === 'reopen' });
        toast('Đã thực hiện'); dashboard();
      };
    });
    T.refreshI = setInterval(function () { if (!T.detail && T.tab === 'hv' && !document.querySelector('.modal')) dashboard(); }, 20000);
  }

  function ask(msg) {
    return new Promise(function (res) {
      var m = document.createElement('div'); m.className = 'modal';
      m.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(20,22,26,.5);display:grid;place-items:center;padding:16px';
      m.innerHTML = '<div class="card" style="max-width:460px"><p style="margin-top:0">' + esc(msg) + '</p><div class="row" style="justify-content:flex-end"><button class="btn" data-v="0">Huỷ</button><button class="btn red" data-v="1">Đồng ý</button></div></div>';
      document.body.appendChild(m);
      m.querySelectorAll('button').forEach(function (b) { b.onclick = function () { m.remove(); res(b.dataset.v === '1'); }; });
    });
  }

  function settings() {
    var d = T.data;
    $app.innerHTML = shell('<div class="card narrow"><h2 style="font-size:22px">Khoá API Claude</h2><p class="mute">Không bắt buộc. Khi chưa có khoá, thầy nhắn Claude "chấm bài" trong cuộc trò chuyện để có điểm gợi ý. Nếu sau này muốn Claude tự chấm ngay khi học viên nộp bài, dán khoá API vào đây (khoá được lưu trong Apps Script của thầy, không hiện lại).</p>' +
      '<p>' + (d.apiKey ? '<span class="pill ok">Đã có khoá</span>' : '<span class="pill warn">Chưa có khoá</span>') + '</p>' +
      '<label for="k" class="small mute">Dán khoá API mới (bắt đầu bằng sk-ant-…)</label><input type="password" id="k" autocomplete="off">' +
      '<div class="row" style="margin-top:10px"><button class="btn pri" id="save">Lưu khoá</button>' + (d.apiKey ? '<button class="btn" id="rm">Xoá khoá</button>' : '') + '</div></div>');
    bindShell();
    document.getElementById('save').onclick = async function () { var k = document.getElementById('k').value.trim(); if (!k) return; T.data = await api('tSettings', { apiKey: k }); toast('Đã lưu khoá API'); settings(); };
    var rm = document.getElementById('rm'); if (rm) rm.onclick = async function () { if (await ask('Xoá khoá API?')) { T.data = await api('tSettings', { apiKey: '' }); settings(); } };
  }

  async function stats() {
    $app.innerHTML = shell('<p class="mute">Đang tải…</p>'); bindShell();
    var r = await api('tStats');
    function block(title, list) {
      return '<div class="card" style="margin-bottom:14px"><h3 style="font-size:18px">' + title + '</h3><p class="small mute">Tỉ lệ học viên làm đúng từng câu. Câu có nhãn M1 mà nhiều bạn sai, hoặc M4 mà ai cũng đúng, nên xem lại khi ra đề cuối khoá.</p><div class="scroll"><table><thead><tr><th>Câu</th><th>Mức</th><th>Bài</th><th style="width:45%">Tỉ lệ đúng</th><th class="num">Đúng</th></tr></thead><tbody>' +
        list.map(function (x) { var p = x.n ? x.ok / x.n : 0; return '<tr><td>' + x.id.toUpperCase() + '</td><td>M' + x.level + '</td><td>' + x.lesson + '</td><td><div class="rbar"><i style="width:' + Math.round(p * 100) + '%"></i></div></td><td class="num">' + x.ok + '/' + x.n + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    }
    document.getElementById('main').innerHTML = block('Phần Đọc', r.reading) + block('Phần Viết · Sắp xếp từ', r.arrange);
  }

  // ---------------------------------------------------------- chi tiết & chấm
  async function openDetail(code) {
    clearInterval(T.refreshI);
    T.detail = code;
    $app.innerHTML = shell('<p class="mute">Đang tải bài làm…</p>'); bindShell();
    var r = await api('tDetail', { code: code });
    T.d = r; T.edit = { W: {}, S: {} };
    renderDetail();
  }

  function scoreInput(key, val, max, ph) {
    return '<input type="number" step="0.05" min="0" max="' + max + '" data-k="' + key + '" value="' + (val === undefined || val === null ? '' : val) + '" placeholder="' + (ph === undefined || ph === null ? '–' : ph) + '" aria-label="Điểm">';
  }

  function renderDetail() {
    var d = T.d, st = d.st, ex = d.exam, g = st.grade || { W: {}, S: {} }, auto = st.auto || {}, sc = d.scores;
    var rAns = (st.sec && st.sec.R && st.sec.R.answers) || {}, wAns = (st.sec && st.sec.W && st.sec.W.answers) || {}, tasks = (st.sec && st.sec.S && st.sec.S.tasks) || {};
    var head = '<div class="row"><button class="btn ghost" id="back">← Danh sách</button><h2 style="font-size:24px">' + esc(st.name) + ' <span class="mute" style="font-size:16px">' + esc(st.code) + '</span></h2><span class="spacer"></span>' +
      ((T.data && T.data.apiKey) ? '<button class="btn" id="ai">Chấm gợi ý lại bằng Claude</button>' : '') + '</div>' +
      (st.aiError ? '<p class="notice err" style="margin-top:10px">Lỗi chấm gợi ý: ' + esc(st.aiError) + '</p>' : '') +
      ((st.violations || []).length || (st.violationsPrev || []).length ? '<p class="notice warn" style="margin-top:10px">Rời bài thi: ' + (st.violations || []).concat(st.violationsPrev || []).map(function (v) { return new Date(v[0]).toLocaleTimeString('vi-VN') + ' (' + ({ roi_tab: 'chuyển tab', roi_cua_so: 'rời cửa sổ' }[v[1]] || v[1]) + ', phần ' + v[2] + ')'; }).join(' · ') + (st.forced ? '. Bài đã bị nộp tự động.' : '') + '</p>' : '') +
      '<div class="sumbar"><div>Đọc<b>' + num(sc.R) + '</b><span class="small mute">' + (auto.Rcorrect || 0) + '/50 câu đúng</span></div><div>Viết<b id="sW">' + num(sc.W) + '</b></div><div>Nói<b id="sS">' + num(sc.S) + '</b></div><div>Tổng kết<b id="sT" style="color:var(--brand)">' + num(sc.total) + '</b><span class="small mute" id="pend">' + (sc.wPending + sc.sPending ? 'Còn ' + (sc.wPending + sc.sPending) + ' mục chờ duyệt' : 'Đã duyệt hết') + '</span></div></div>';
    // Đọc
    var rd = '<h3 style="margin-top:18px">Đọc</h3><div class="card"><div class="qgrid">' + ex.reading.map(function (x) {
      var ok = auto.R && auto.R[x.id];
      var picked = rAns[x.id] === undefined || rAns[x.id] === null ? '–' : x.options[rAns[x.id]];
      return '<span class="' + (ok ? '' : 'x') + '" title="' + esc(x.id.toUpperCase() + ' · chọn: ' + picked + ' · đúng: ' + x.options[x.answer]) + '">' + x.id.slice(1) + '</span>';
    }).join('') + '</div><p class="small mute" style="margin-bottom:0">Xanh: đúng · đỏ: sai hoặc bỏ trống. Di chuột vào số câu để xem đáp án đã chọn.</p></div>';
    // Viết
    var wr = '<h3 style="margin-top:18px">Viết</h3><div class="card"><b>Sắp xếp từ (máy chấm)</b><div class="qgrid" style="margin-top:8px">' + ex.writing.filter(function (x) { return x.kind === 'arrange'; }).map(function (x) {
      var a = wAns[x.id]; a = Array.isArray(a) ? a.join('') : (a || '–');
      return '<span class="' + (auto.W && auto.W[x.id] ? '' : 'x') + '" title="' + esc(a + ' · đáp án: ' + x.answers[0]) + '">' + x.id.slice(1) + '</span>';
    }).join('') + '</div></div>' +
      '<div class="row" style="margin:12px 0"><span class="spacer"></span><button class="btn" id="accW">Đồng ý tất cả gợi ý phần Viết</button></div>' +
      ex.writing.filter(function (x) { return x.kind !== 'arrange'; }).map(function (x) {
        var e = g.W[x.id] || {}, a = wAns[x.id] || '';
        var req = x.kind === 'sentence' ? '<b class="zh">' + esc(x.word) + '</b> · ' + esc(x.context) : esc(x.prompt);
        return '<div class="it"><div class="hd"><b>' + x.id.toUpperCase() + '</b><span class="pill">' + KIND[x.kind] + ' · tối đa ' + x.pts + 'đ</span>' + (e.teacher !== undefined && e.teacher !== null ? '<span class="pill ok">GV đã chấm</span>' : '') + '</div>' +
          '<div class="zh" style="white-space:pre-line">' + req + '</div><div class="ans zh">' + (a ? esc(a) : '<span class="mute">(bỏ trống)</span>') + '</div>' + (x.kind === 'essay' ? '<div class="small mute">' + han(a) + ' chữ Hán</div>' : '') +
          '<div class="ref zh">Câu mẫu: ' + esc(x.ref) + '</div>' +
          (e.ai !== undefined ? '<div class="ai">Claude gợi ý <b>' + num(e.ai) + 'đ</b>' + (e.detail ? ' (nội dung ' + e.detail.noi_dung + ', cấu trúc ' + e.detail.cau_truc + ', từ vựng ' + e.detail.tu_vung + ', mạch lạc ' + e.detail.mach_lac + ')' : '') + ' · ' + esc(e.reason || '') + '</div>' : '<div class="ai">Chưa có gợi ý.</div>') +
          '<div class="score"><span class="small">Điểm GV:</span>' + scoreInput('W|' + x.id, e.teacher, x.pts, e.ai) + (e.ai !== undefined ? '<button class="btn small" data-accept="W|' + x.id + '" data-v="' + e.ai + '">Đồng ý ' + num(e.ai) + 'đ</button>' : '') + '</div></div>';
      }).join('');
    // Nói
    var sp = '<h3 style="margin-top:18px">Nói</h3>' + ex.speaking.map(function (x) {
      var e = g.S[x.id] || {}, t = tasks[x.id] || {}, tea = e.teacher || {}, ai = e.ai || {};
      var q = x.kind === 'read' ? '' : '<div class="zh">' + esc(x.kind === 'topic' ? x.topics[st.topic || 0] : x.q) + '</div>';
      var tr = t.transcript || '';
      var trHtml = x.kind === 'read' ? diffHtml(x.text, tr) : (tr ? esc(tr) : '<span class="mute">(không có bản phiên)</span>');
      var crit = d.crit[x.kind].map(function (c) {
        return '<div>' + c[1] + ' <span class="small mute">(tối đa ' + c[2] + ')</span></div><div class="small">' + (c[3] ? (ai[c[0]] !== undefined && ai[c[0]] !== null ? 'Gợi ý ' + num(ai[c[0]]) : 'Chưa có') : '<span class="mute">GV chấm</span>') + '</div><div>' + scoreInput('S|' + x.id + '|' + c[0], tea[c[0]], c[2], c[3] ? ai[c[0]] : null) + '</div>';
      }).join('');
      return '<div class="it"><div class="hd"><b>' + TASK[x.id] + '</b><span class="pill">tối đa ' + x.pts + 'đ</span>' + (t.dur ? '<span class="small mute">nói ' + t.dur + ' giây</span>' : '') + '</div>' + q +
        (t.fileId ? '<div class="row" style="margin:8px 0"><button class="btn small" data-audio="' + esc(t.fileId) + '">▶ Nghe ghi âm</button><span data-slot="' + esc(t.fileId) + '"></span></div>' : '<p class="notice warn">Không có ghi âm.</p>') +
        '<div class="small mute">Bản phiên chữ Hán (máy nhận dạng)' + (x.kind === 'read' ? ' · chữ tô đỏ: có trong văn bản nhưng không có trong bản phiên' : '') + ':</div><div class="' + (x.kind === 'read' ? 'diff ' : 'ans ') + 'zh">' + trHtml + '</div>' +
        (e.reason ? '<div class="ai">' + esc(e.reason) + '</div>' : '') +
        '<div class="crit" style="margin-top:8px"><div class="h">Tiêu chí</div><div class="h">Claude</div><div class="h">Điểm GV</div>' + crit + '</div>' +
        '<div class="row" style="margin-top:8px"><button class="btn small" data-accS="' + x.id + '">Dùng các gợi ý của Claude</button></div>' +
        '<label class="small mute" style="display:block;margin-top:8px">Nhận xét nhiệm vụ này</label><input type="text" data-k="C|' + x.id + '" value="' + esc(e.comment || '') + '"></div>';
    }).join('');
    var cm = '<h3 style="margin-top:18px">Nhận xét chung</h3><textarea id="cm" rows="3" placeholder="Nhận xét gửi học viên khi công bố điểm">' + esc(st.comment || '') + '</textarea>';
    $app.innerHTML = shell(head + rd + wr + sp + cm) + '<div class="savebar"><span class="small mute" id="dirty">Chưa có thay đổi</span><span class="spacer"></span><button class="btn pri" id="save">Lưu điểm</button></div>';
    bindShell();
    document.getElementById('back').onclick = function () { T.detail = null; dashboard(); };
    var aiBtn = document.getElementById('ai'); if (aiBtn) aiBtn.onclick = async function () {
      this.disabled = true; this.textContent = 'Claude đang chấm… (khoảng 30–60 giây)';
      try { await api('tGrade', { code: st.code }); toast('Đã chấm gợi ý xong'); } catch (e) { toast(e.message); }
      openDetail(st.code);
    };
    var mark = function () { document.getElementById('dirty').textContent = 'Có thay đổi chưa lưu'; document.getElementById('dirty').style.color = 'var(--warn)'; };
    document.querySelectorAll('input[data-k],#cm').forEach(function (i) { i.addEventListener('input', mark); });
    document.querySelectorAll('[data-accept]').forEach(function (b) { b.onclick = function () { document.querySelector('input[data-k="' + b.dataset.accept + '"]').value = b.dataset.v; mark(); }; });
    document.getElementById('accW').onclick = function () { document.querySelectorAll('[data-accept]').forEach(function (b) { var i = document.querySelector('input[data-k="' + b.dataset.accept + '"]'); if (i.value === '') i.value = b.dataset.v; }); mark(); toast('Đã điền các gợi ý vào ô còn trống. Bấm Lưu điểm để chốt.'); };
    document.querySelectorAll('[data-accS]').forEach(function (b) { b.onclick = function () { var x = ex.speaking.find(function (s) { return s.id === b.dataset.accs; }); var ai = (g.S[x.id] || {}).ai || {}; d.crit[x.kind].forEach(function (c) { if (c[3] && ai[c[0]] !== undefined && ai[c[0]] !== null) document.querySelector('input[data-k="S|' + x.id + '|' + c[0] + '"]').value = ai[c[0]]; }); mark(); }; });
    document.querySelectorAll('[data-audio]').forEach(function (b) {
      b.onclick = async function () {
        var slot = document.querySelector('[data-slot="' + b.dataset.audio + '"]');
        b.disabled = true; b.textContent = 'Đang tải…';
        try { var r = await api('tAudio', { fileId: b.dataset.audio }); var bytes = Uint8Array.from(atob(r.b64), function (c) { return c.charCodeAt(0); }); var url = URL.createObjectURL(new Blob([bytes], { type: r.mime })); slot.innerHTML = '<audio controls autoplay src="' + url + '" style="max-width:100%"></audio>'; b.remove(); }
        catch (e) { b.disabled = false; b.textContent = '▶ Nghe ghi âm'; toast(e.message); }
      };
    });
    document.getElementById('save').onclick = async function () {
      var W = {}, Sx = {};
      document.querySelectorAll('input[data-k]').forEach(function (i) {
        var p = i.dataset.k.split('|'), v = i.value.trim();
        if (p[0] === 'W') W[p[1]] = v === '' ? null : Number(v.replace(',', '.'));
        if (p[0] === 'S') { Sx[p[1]] = Sx[p[1]] || {}; Sx[p[1]][p[2]] = v === '' ? null : Number(v.replace(',', '.')); }
        if (p[0] === 'C') { Sx[p[1]] = Sx[p[1]] || {}; Sx[p[1]].comment = i.value; }
      });
      this.disabled = true;
      try {
        var r = await api('tScore', { code: st.code, W: W, S: Sx, comment: document.getElementById('cm').value });
        toast('Đã lưu điểm');
        T.d.scores = r.scores;
        document.getElementById('sW').textContent = num(r.scores.W); document.getElementById('sS').textContent = num(r.scores.S); document.getElementById('sT').textContent = num(r.scores.total);
        document.getElementById('pend').textContent = r.scores.wPending + r.scores.sPending ? 'Còn ' + (r.scores.wPending + r.scores.sPending) + ' mục chờ duyệt' : 'Đã duyệt hết';
        document.getElementById('dirty').textContent = 'Đã lưu'; document.getElementById('dirty').style.color = '';
      } catch (e) { toast(e.message); }
      this.disabled = false;
    };
  }

  // tô đỏ chữ trong văn bản gốc không xuất hiện trong bản phiên (theo dãy con chung dài nhất)
  function diffHtml(orig, said) {
    var a = orig.split(''), b = String(said || '').replace(/[^一-鿿]/g, '').split('');
    if (!b.length) return esc(orig).replace(/\n/g, '<br>') + '<div class="small mute">(không có bản phiên)</div>';
    var ai = [], i;
    for (i = 0; i < a.length; i++) if (/[一-鿿]/.test(a[i])) ai.push(i);
    var A = ai.map(function (k) { return a[k]; }), m = A.length, n = b.length;
    var dp = []; for (i = 0; i <= m; i++) dp.push(new Uint16Array(n + 1));
    for (i = m - 1; i >= 0; i--) for (var j = n - 1; j >= 0; j--) dp[i][j] = A[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    var hit = {}; i = 0; j = 0;
    while (i < m && j < n) { if (A[i] === b[j]) { hit[ai[i]] = 1; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    return a.map(function (c, k) { if (c === '\n') return '<br>'; if (/[一-鿿]/.test(c) && !hit[k]) return '<span class="miss">' + esc(c) + '</span>'; return esc(c); }).join('');
  }

  if (!API || API.indexOf('__') === 0) { $app.innerHTML = '<div class="center"><p class="notice err">Chưa cấu hình địa chỉ máy chủ (config.js).</p></div>'; return; }
  T.t = ss('hsk4_t');
  if (T.t) dashboard().catch(function () { renderLogin(); }); else renderLogin();
})();
