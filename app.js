/* app.js - giao diện app Tạo License trên iPhone. Lõi ký nằm trong lic.js.
 * Khoá bí mật chỉ lưu trên máy ở dạng ĐÃ MÃ HOÁ (localStorage 'dtlic.khoa');
 * mở khoá xong thì khoá ký nằm trong bộ nhớ WebCrypto (không xuất ra được) tới khi
 * bấm Khoá / hết thời gian chờ / đóng app.
 */
(function () {
  'use strict';
  if (window.top !== window.self) { document.documentElement.innerHTML = ''; return; }

  var L = window.DTLic;
  var K_KHOA = 'dtlic.khoa', K_VANTAY = 'dtlic.vantay', K_SO = 'dtlic.so', K_TUKHOA = 'dtlic.tukhoa';
  var SCREENS = ['scrNhan', 'scrCai', 'scrMo', 'scrChinh'];
  var signKey = null, idleTimer = null, hiddenAt = 0, lastLicense = '', nhanCode = '', busy = false;
  var saiLan = 0, choDen = 0;

  function $(id) { return document.getElementById(id); }
  function show(id) {
    SCREENS.forEach(function (s) { $(s).hidden = s !== id; });
    $('btnKhoaNgay').hidden = id !== 'scrChinh';
    window.scrollTo(0, 0);
  }
  function save(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; }
  }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function standalone() {
    return window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }
  function msg(id, text, kind) { var el = $(id); el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }
  function on(id, ev, fn) { $(id).addEventListener(ev, fn); }

  function copyText(text) {
    function fallback() {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.className = 'offscreen';
      document.body.appendChild(t);
      t.select(); t.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(t);
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }

  // iPhone hiện bong bóng "Dán" - phải bấm vào đó; không bấm / bị chặn thì báo cách dán tay.
  function pasteInto(el, transform, msgId) {
    function fail() {
      el.focus();
      if (msgId) msg(msgId, 'iPhone chưa dán được tự động. Giữ ngón tay vào ô bên trên → chọn "Dán".', 'err');
    }
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (t) {
        if (!String(t || '').trim()) {
          if (msgId) msg(msgId, 'Bộ nhớ tạm đang trống - chưa sao chép gì. Quét lại mã QR khoá và bấm "Sao chép mã khoá".', 'err');
          return;
        }
        el.value = transform ? transform(t) : t;
        el.dispatchEvent(new Event('input'));
      }, fail);
    } else {
      fail();
    }
  }

  // --- khởi động -------------------------------------------------------------

  function start() {
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    var m = /[#&]khoa=([A-Za-z0-9_-]+)/.exec(location.hash || '');
    if (m) {
      // Bỏ mã khỏi thanh địa chỉ / lịch sử ngay khi đọc xong.
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
      if (!standalone()) { openNhan(m[1]); return; }
      $('caiMa').value = m[1];
      trangThaiMa();
    }
    route();
  }

  function route() {
    if (!load(K_KHOA)) {
      $('goiYCai').hidden = standalone();
      show('scrCai');
      return;
    }
    if (!signKey) { openMo(); return; }
    show('scrChinh');
  }

  function openNhan(code) {
    nhanCode = code;
    $('nhanMa').value = code;
    show('scrNhan');
  }

  function openMo() {
    $('moVanTay').textContent = load(K_VANTAY) || '';
    $('moMk').value = '';
    msg('moTT', '');
    show('scrMo');
  }

  function enterMain(session) {
    signKey = session.signKey;
    save(K_VANTAY, session.fingerprint);
    $('cdVanTay').textContent = session.fingerprint;
    resetIdle();
    show('scrChinh');
    renderSo();
  }

  // --- khoá tự động ----------------------------------------------------------

  function idleMinutes() {
    var v = parseInt(load(K_TUKHOA) || '5', 10);
    return [2, 5, 10, 30].indexOf(v) >= 0 ? v : 5;
  }

  function resetIdle() {
    if (!signKey) return;
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(lock, idleMinutes() * 60000);
  }

  function lock() {
    signKey = null;
    if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; }
    $('tKetQua').value = '';
    $('tKetQuaBox').hidden = true;
    lastLicense = '';
    if (load(K_KHOA)) openMo(); else route();
  }

  ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, resetIdle, { passive: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (signKey && hiddenAt && Date.now() - hiddenAt > idleMinutes() * 60000) lock();
  });

  // --- nhận mã từ QR ---------------------------------------------------------

  on('nhanCopy', 'click', function () {
    copyText(nhanCode).then(function (ok) {
      msg('nhanTT', ok ? 'Đã sao chép. Giờ mở app Tạo License trên màn hình chính rồi bấm Dán.' :
        'Không sao chép được. Bấm "Dùng luôn trong Safari".', ok ? 'ok' : 'err');
    });
  });
  on('nhanDungLuon', 'click', function () {
    $('caiMa').value = nhanCode;
    trangThaiMa();
    $('goiYCai').hidden = false;
    show('scrCai');
  });

  // --- cài khoá ----------------------------------------------------------------

  // Báo ngay dưới ô: đã có mã đúng chưa (khỏi bấm Cài khoá mới biết).
  function trangThaiMa() {
    var v = $('caiMa').value, code = L.blobTextFrom(v);
    if (!v.trim()) { $('caiMaTT').textContent = ''; $('caiMaTT').className = 'hint'; return ''; }
    if (code) {
      $('caiMaTT').textContent = 'Đã có mã khoá (' + code.length + ' ký tự).';
      $('caiMaTT').className = 'hint ok';
    } else if (/nguyennvietthanh\.github\.io\/dt-license\/?\s*$/i.test(v.trim())) {
      $('caiMaTT').textContent = 'Đây là link CÀI APP (mã QR Bước 1), không phải mã khoá. Quét mã QR hiện ra sau khi bấm "Tạo mã QR khoá".';
      $('caiMaTT').className = 'hint warn';
    } else {
      $('caiMaTT').textContent = 'Chữ dán vào không phải mã khoá. Quét lại mã QR khoá trên máy tính.';
      $('caiMaTT').className = 'hint warn';
    }
    return code;
  }
  on('caiMa', 'input', function () { trangThaiMa(); msg('caiTT', ''); });
  on('caiDan', 'click', function () { msg('caiTT', ''); pasteInto($('caiMa'), null, 'caiTT'); });
  on('btnCai', 'click', function () {
    if (busy) return;
    var code = trangThaiMa(), pw = $('caiMk').value;
    if (!$('caiMa').value.trim()) {
      msg('caiTT', 'Ô "Mã khoá" đang trống. Bấm "Dán" rồi bấm vào bong bóng "Dán" iPhone hiện ra ' +
        '(hoặc giữ ngón tay vào ô → Dán). Chưa sao chép thì quét mã QR khoá trên máy tính trước.', 'err');
      return;
    }
    if (!code) { msg('caiTT', 'Chữ trong ô "Mã khoá" không phải mã khoá - xem dòng nhắc ngay dưới ô.', 'err'); return; }
    if (!pw) { msg('caiTT', 'Nhập mật khẩu đã đặt trên máy tính.', 'err'); return; }
    busy = true;
    msg('caiTT', 'Đang kiểm tra khoá...', '');
    L.unlock(code, pw).then(function (session) {
      if (!save(K_KHOA, session.text)) throw L.error('storage', 'iPhone không cho lưu dữ liệu (đang ở chế độ Riêng tư?).');
      $('caiMa').value = '';
      $('caiMk').value = '';
      msg('caiTT', '');
      enterMain(session);
    }).catch(function (e) {
      msg('caiTT', e.message, 'err');
    }).then(function () { busy = false; });
  });

  // --- mở khoá -----------------------------------------------------------------

  function moKhoa() {
    if (busy) return;
    var now = Date.now();
    if (now < choDen) { msg('moTT', 'Sai nhiều lần. Chờ ' + Math.ceil((choDen - now) / 1000) + ' giây rồi thử lại.', 'err'); return; }
    var pw = $('moMk').value;
    if (!pw) { msg('moTT', 'Nhập mật khẩu.', 'err'); return; }
    busy = true;
    msg('moTT', 'Đang mở khoá...', '');
    L.unlock(load(K_KHOA), pw).then(function (session) {
      saiLan = 0;
      $('moMk').value = '';
      enterMain(session);
    }).catch(function (e) {
      if (e.code === 'password') {
        saiLan++;
        if (saiLan >= 5) { choDen = Date.now() + 30000; saiLan = 0; }
      }
      msg('moTT', e.message, 'err');
    }).then(function () { busy = false; });
  }
  on('btnMo', 'click', moKhoa);
  on('moMk', 'keydown', function (ev) { if (ev.key === 'Enter') moKhoa(); });

  function xoaKhoa() {
    if (!window.confirm('Xoá khoá khỏi điện thoại này?\n\nSổ license vẫn giữ. Muốn dùng lại phải quét mã QR từ máy tính.')) return;
    save(K_KHOA, null);
    save(K_VANTAY, null);
    signKey = null;
    route();
  }
  on('moXoaKhoa', 'click', xoaKhoa);
  on('cdXoaKhoa', 'click', xoaKhoa);
  on('btnKhoaNgay', 'click', lock);

  // --- tab -----------------------------------------------------------------------

  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (btn) {
    btn.addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (b) { b.classList.toggle('active', b === btn); });
      Array.prototype.forEach.call(document.querySelectorAll('.panel'), function (p) { p.hidden = p.id !== btn.getAttribute('data-tab'); });
      if (btn.getAttribute('data-tab') === 'tabSo') renderSo();
    });
  });

  // --- tạo license ---------------------------------------------------------------

  function hanDangChon() {
    var r = document.querySelector('input[name="han"]:checked');
    return r ? r.value : 'never';
  }
  function chonHan(v) {
    var r = document.querySelector('input[name="han"][value="' + v + '"]');
    if (r) r.checked = true;
    capNhatHan();
  }
  function capNhatHan() {
    var h = hanDangChon();
    $('hanNgay').classList.toggle('dim', h !== 'date');
    $('hanSpan').classList.toggle('dim', h !== 'span');
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="han"]'), function (r) {
    r.addEventListener('change', capNhatHan);
  });
  on('tNgay', 'input', function () { chonHan('date'); });
  on('tSo', 'input', function () { chonHan('span'); });
  on('tDonVi', 'change', function () { $('tSo').max = this.value === 'hour' ? '8760' : '3650'; chonHan('span'); });

  function ngayMacDinh() {
    var d = new Date(), today = L.localDate(d);
    $('tNgay').min = today;
    var y = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate());
    $('tNgay').value = L.localDate(y);
  }

  function capNhatQuyen() {
    var all = $('qAll').checked;
    ['qCnc', 'qCut', 'qMould', 'qThuVien'].forEach(function (id) { $(id).disabled = all; });
  }
  on('qAll', 'change', capNhatQuyen);

  function trangThaiMay() {
    var v = $('tMay').value;
    if (!v.trim()) { $('tMayTT').textContent = ''; $('tMayTT').className = 'hint'; return; }
    var ok = L.machineOk(L.machineFromText(v));
    $('tMayTT').textContent = ok ? 'Đúng dạng mã máy' : 'Chưa đúng dạng DT-XXXX-XXXX-XXXX-XXXX-XXXX';
    $('tMayTT').className = 'hint ' + (ok ? 'ok' : 'warn');
  }
  on('tMay', 'input', trangThaiMay);
  on('tMay', 'blur', function () {
    var f = L.machineFromText($('tMay').value);
    if (L.machineOk(f)) $('tMay').value = f;
  });
  on('tMayDan', 'click', function () { pasteInto($('tMay'), L.machineFromText, 'tTT'); });

  function dangNhap() {
    return {
      machine: L.machineFromText($('tMay').value),
      customer: $('tKhach').value,
      han: hanDangChon(),
      ngay: $('tNgay').value,
      soLuong: $('tSo').value,
      donVi: $('tDonVi').value,
      quyen: {
        all: $('qAll').checked, cnc: $('qCnc').checked, cut_group: $('qCut').checked,
        moulding: $('qMould').checked, thu_vien: $('qThuVien').checked, admin: $('qAdmin').checked
      }
    };
  }

  function gio(d) {
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  on('btnTao', 'click', function () {
    if (busy) return;
    if (!signKey) { lock(); return; }
    msg('tTT', '');
    var input = dangNhap(), now = new Date();
    try { L.buildPayload(input, now, 'KIEMTRA'); } catch (e) { msg('tTT', e.message, 'err'); return; }
    if (input.quyen.admin && !window.confirm('ĐÂY LÀ LICENSE ADMIN.\n\nMáy dùng license này có thanh công cụ ADMIN: Khóa thư viện, ' +
      'TẮT tự rã khi lưu (lưu ra file mẫu nguyên).\n\nCHỈ cấp cho máy của chính bạn. KHÔNG BAO GIỜ cấp cho khách.\n\nMáy: ' +
      input.machine + '\n\nTiếp tục?')) return;
    if (input.han === 'span') {
      var het = new Date(Math.floor(now.getTime() / 1000) * 1000 + L.spanOf(input));
      if (!window.confirm('Bắt đầu: ' + gio(now) + '\nHết hạn: ' + gio(het) +
        '\n\nKhách kích hoạt muộn không làm thay đổi giờ hết hạn. Cần plugin 3.9.319 trở lên. Tiếp tục?')) return;
    }
    busy = true;
    msg('tTT', 'Đang ký...', '');
    L.issue(signKey, input, { now: now }).then(function (res) {
      lastLicense = res.license;
      $('tKetQua').value = res.license;
      $('tKetQuaBox').hidden = false;
      themVaoSo(res, $('tGhiChu').value);
      var p = res.payload;
      msg('tTT', 'HỢP LỆ - ' + p.license_id + ' · ' + p.customer + ' · hạn ' + L.expiresText(p.expires) +
        ' · quyền ' + p.features.join(','), 'ok');
      return copyText(res.license).then(function (ok) {
        if (ok) msg('tTT', $('tTT').textContent + ' · đã sao chép', 'ok');
      });
    }).catch(function (e) {
      msg('tTT', e.message, 'err');
    }).then(function () {
      busy = false;
      $('tKetQuaBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  on('btnSaoChep', 'click', function () {
    if (!lastLicense) return;
    copyText(lastLicense).then(function (ok) { msg('tTT', ok ? 'Đã sao chép license.' : 'Không sao chép được - giữ tay vào ô license để chép.', ok ? 'ok' : 'err'); });
  });
  on('btnChiaSe', 'click', function () {
    if (!lastLicense) return;
    if (navigator.share) {
      navigator.share({ text: lastLicense }).catch(function () {});
    } else {
      copyText(lastLicense).then(function () { msg('tTT', 'Máy không có nút Chia sẻ - đã sao chép, dán vào Zalo.', 'ok'); });
    }
  });
  on('btnKhachMoi', 'click', function () {
    $('tMay').value = ''; $('tKhach').value = ''; $('tGhiChu').value = '';
    $('qAdmin').checked = false; $('qAll').checked = true;
    ['qCnc', 'qCut', 'qMould', 'qThuVien'].forEach(function (id) { $(id).checked = false; });
    capNhatQuyen();
    chonHan('never');
    $('tKetQua').value = ''; $('tKetQuaBox').hidden = true; lastLicense = '';
    msg('tTT', '');
    trangThaiMay();
    window.scrollTo(0, 0);
  });

  // --- kiểm tra ----------------------------------------------------------------

  on('kDan', 'click', function () { pasteInto($('kLic')); });
  on('btnKiem', 'click', function () {
    var box = $('kKetQua');
    box.textContent = 'Đang kiểm...';
    box.className = 'result';
    L.verify($('kLic').value, $('kMay').value).then(function (r) {
      box.textContent = '';
      var head = document.createElement('p');
      head.className = 'msg ' + (r.ok ? 'ok' : 'err');
      head.textContent = r.ok ? ('HỢP LỆ' + (r.legacy ? ' (ký bằng khoá cũ)' : '')) : r.message;
      box.appendChild(head);
      var p = r.payload || (r.ok ? null : docPayload($('kLic').value));
      if (!p) return;
      [['Khách', p.customer], ['Mã máy', p.machine_id], ['Hạn dùng', L.expiresText(p.expires)],
        ['Quyền', Array.isArray(p.features) ? p.features.join(', ') : ''], ['Mã license', p.license_id],
        ['Ngày cấp', p.issued_at]].forEach(function (row) {
        var line = document.createElement('div');
        line.className = 'kv';
        var k = document.createElement('span'); k.textContent = row[0];
        var v = document.createElement('b'); v.textContent = String(row[1] == null ? '' : row[1]);
        line.appendChild(k); line.appendChild(v);
        box.appendChild(line);
      });
    });
  });

  // Đọc nội dung license (không kiểm chữ ký) để biết license hỏng là của ai.
  function docPayload(raw) {
    try {
      var s = String(raw || '').replace(/\s+/g, '');
      if (s.indexOf(L.PREFIX) !== 0) return null;
      var part = s.slice(L.PREFIX.length).split('.')[0];
      return JSON.parse(new TextDecoder().decode(L.fromB64url(part)));
    } catch (e) { return null; }
  }

  // --- sổ license ----------------------------------------------------------------

  function docSo() {
    try { var a = JSON.parse(load(K_SO) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }

  function themVaoSo(res, ghiChu) {
    var p = res.payload, d = new Date();
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    var entry = {
      license_id: p.license_id, customer: p.customer, machine_id: p.machine_id, features: p.features,
      expires: p.expires, issued_at: p.issued_at,
      issued_time: L.localDate(d) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()),
      license: res.license, nguon: 'iphone'
    };
    var note = String(ghiChu || '').trim();
    if (note) entry.notes = note;
    var so = docSo();
    so.push(entry);
    if (!save(K_SO, JSON.stringify(so))) msg('tTT', 'Đã tạo license nhưng KHÔNG lưu được vào sổ (bộ nhớ đầy?).', 'err');
  }

  function renderSo() {
    var list = $('sDanhSach'), q = $('sTim').value.trim().toLowerCase();
    var so = docSo().slice().reverse();
    var shown = so.filter(function (e) {
      if (!q) return true;
      return [e.customer, e.machine_id, e.license_id, e.notes].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    list.textContent = '';
    $('sDem').textContent = so.length ? ('Đã cấp ' + so.length + ' license trên điện thoại này' + (q ? (' · khớp ' + shown.length) : '')) : 'Chưa có license nào.';
    shown.forEach(function (e) {
      var item = document.createElement('div');
      item.className = 'so-item';
      var t = document.createElement('div'); t.className = 'so-ten'; t.textContent = e.customer;
      var m = document.createElement('div'); m.className = 'so-dong mono'; m.textContent = e.machine_id;
      var i = document.createElement('div'); i.className = 'so-dong';
      i.textContent = e.license_id + ' · hạn ' + L.expiresText(e.expires) + ' · ' + (e.features || []).join(',') + ' · cấp ' + e.issued_time;
      item.appendChild(t); item.appendChild(m); item.appendChild(i);
      if (e.notes) { var n = document.createElement('div'); n.className = 'so-dong muted'; n.textContent = e.notes; item.appendChild(n); }
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn small'; b.textContent = 'Sao chép license';
      b.addEventListener('click', function () {
        copyText(e.license).then(function (ok) { msg('sTT', ok ? 'Đã sao chép license của ' + e.customer + '.' : 'Không sao chép được.', ok ? 'ok' : 'err'); });
      });
      item.appendChild(b);
      list.appendChild(item);
    });
  }
  on('sTim', 'input', renderSo);

  // Xuất đúng dạng issued.jsonl của TaoLicense (mỗi dòng 1 license) để gộp sổ trên máy tính.
  on('btnXuatSo', 'click', function () {
    var so = docSo();
    if (!so.length) { msg('sTT', 'Sổ đang trống.', ''); return; }
    var text = so.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n';
    var name = 'so_license_iphone_' + L.localDate(new Date()) + '.jsonl';
    var file = null;
    try { file = new File([text], name, { type: 'text/plain' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: name }).catch(function () {});
    } else {
      copyText(text).then(function (ok) { msg('sTT', ok ? 'Đã sao chép toàn bộ sổ (' + so.length + ' dòng).' : 'Không xuất được.', ok ? 'ok' : 'err'); });
    }
  });
  on('btnXoaSo', 'click', function () {
    var so = docSo();
    if (!so.length) return;
    if (!window.confirm('Xoá toàn bộ ' + so.length + ' dòng trong sổ trên điện thoại?\nNên bấm "Xuất sổ" trước.')) return;
    if (!window.confirm('Chắc chắn xoá? Không lấy lại được.')) return;
    save(K_SO, null);
    renderSo();
    msg('sTT', 'Đã xoá sổ.', '');
  });

  // --- cài đặt -------------------------------------------------------------------

  $('cdTuKhoa').value = String(idleMinutes());
  on('cdTuKhoa', 'change', function () { save(K_TUKHOA, this.value); resetIdle(); });
  $('cdPhienBan').textContent = L.APP_VERSION;

  ngayMacDinh();
  capNhatHan();
  capNhatQuyen();
  start();
}());
