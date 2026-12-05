/* may_tinh.js - trang chạy trên MÁY TÍNH: hiện mã QR cài app, và mã QR chứa khoá
 * license ĐÃ MÃ HOÁ bằng mật khẩu để iPhone quét. File khoá chỉ đọc tại chỗ (FileReader),
 * không gửi lên mạng; chỉ thừa số p của khoá đi vào mã QR, sau khi mã hoá AES-GCM.
 */
(function () {
  'use strict';
  var L = window.DTLic, Q = window.DTQR;
  var priv = null, clearTimer = null;

  function $(id) { return document.getElementById(id); }
  function msg(id, text, kind) { var el = $(id); el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }

  $('appUrl').textContent = L.APP_URL;
  try {
    Q.draw($('qrApp'), Q.encode(L.APP_URL), 6, 4);
  } catch (e) {
    $('appUrl').textContent = L.APP_URL + ' (không vẽ được mã QR: ' + e.message + ')';
  }

  function xoaQr() {
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
    var c = $('qrKhoa');
    c.width = 10; c.height = 10;
    $('maChu').value = '';
    $('qrKhoaBox').hidden = true;
  }

  $('fileKhoa').addEventListener('change', function () {
    var input = this, f = input.files && input.files[0];
    priv = null;
    xoaQr();
    msg('qrTT', '');
    if (!f) return;
    if (f.size > 20000) { msg('khoaTT', 'File quá lớn - không phải file khoá.', 'err'); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var k = L.parsePrivatePem(String(reader.result || ''));
        var pub = L.pluginKey();
        if (k.n !== pub.n) {
          throw L.error('key_mismatch', 'File khoá này KHÔNG khớp khoá của plugin Vách thờ. ' +
            'Hãy chọn đúng file dt_license_private.pem trong thư mục tao-license của mã nguồn.');
        }
        priv = k;
        L.fingerprint(pub).then(function (fp) { msg('khoaTT', 'Đúng khoá của plugin - vân tay ' + fp, 'ok'); });
      } catch (e) {
        msg('khoaTT', e.message, 'err');
      } finally {
        input.value = '';
      }
    };
    reader.onerror = function () { msg('khoaTT', 'Không đọc được file.', 'err'); input.value = ''; };
    reader.readAsText(f);
  });

  $('btnTaoQr').addEventListener('click', function () {
    var pw1 = $('mk1').value, pw2 = $('mk2').value;
    if (!priv) { msg('qrTT', 'Chưa chọn file khoá (hoặc file chọn chưa đúng).', 'err'); return; }
    if (pw1.length < 8) { msg('qrTT', 'Mật khẩu phải từ 8 ký tự.', 'err'); return; }
    if (pw1 !== pw2) { msg('qrTT', 'Hai lần nhập mật khẩu không giống nhau.', 'err'); return; }
    msg('qrTT', 'Đang mã hoá...', '');
    var btn = this;
    btn.disabled = true;
    L.encryptPrime(priv.p, pw1).then(function (blob) {
      var link = L.linkFor(L.b64url(blob));
      var qr = Q.encode(link);
      Q.draw($('qrKhoa'), qr, qr.size > 60 ? 6 : 8, 4);
      $('maChu').value = link;
      $('qrKhoaBox').hidden = false;
      $('mk1').value = '';
      $('mk2').value = '';
      msg('qrTT', 'Đã tạo mã QR (phiên bản ' + qr.version + ', ' + qr.size + ' ô). Quét bằng iPhone ngay.', 'ok');
      if (clearTimer) clearTimeout(clearTimer);
      clearTimer = setTimeout(function () { xoaQr(); priv = null; msg('qrTT', 'Đã tự xoá mã sau 5 phút. Chọn lại file khoá nếu cần.', ''); }, 5 * 60000);
    }).catch(function (e) {
      msg('qrTT', e.message, 'err');
    }).then(function () { btn.disabled = false; });
  });

  $('btnXoaQr').addEventListener('click', function () {
    xoaQr();
    priv = null;
    msg('khoaTT', '');
    msg('qrTT', 'Đã xoá mã khỏi màn hình.', '');
  });
}());
