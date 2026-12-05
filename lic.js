/* lic.js - lõi TẠO LICENSE của DT Design - Vách thờ CNC, chạy trên iPhone (Safari)
 * và trong Node (bài test test/test_license_iphone.rb).
 *
 * Phải tạo ra license GIỐNG TỪNG BYTE với TaoLicense.exe (tao-license/TaoLicenseApp.cs)
 * vì dt_vach_tho/license.rb trên máy khách là trọng tài cuối cùng:
 *   1. Canonical JSON: khoá sắp theo thứ tự, không khoảng trắng, chữ có dấu để nguyên.
 *   2. base64url: + thành -, / thành _, bỏ dấu =.
 *   3. Chữ ký RSA PKCS#1 v1.5 trên SHA-256 của chính chuỗi canonical.
 *
 * KHOÁ BÍ MẬT KHÔNG BAO GIỜ NẰM TRONG FILE NÀY. Trang này đăng công khai; khoá được
 * đưa vào iPhone 1 lần bằng mã QR (may_tinh.html), dạng ĐÃ MÃ HOÁ bằng mật khẩu
 * (PBKDF2-SHA256 + AES-GCM). Mã QR chỉ chứa thừa số nguyên tố p của khoá; phần còn
 * lại tính lại từ khoá CÔNG KHAI của plugin (n = p * q), nên mã QR ngắn, dễ quét,
 * và khoá nào không khớp plugin là bị từ chối ngay.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DTLic = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var APP_VERSION = '1.0.1';
  var APP_URL = 'https://nguyennvietthanh.github.io/dt-license/';
  var PREFIX = 'DTLIC1.';
  var PRODUCT = 'dt_vach_tho_cnc';
  var SCHEMA = 1;
  var MACHINE_PREFIX = 'DT';
  var KNOWN_FEATURES = ['all', 'cnc', 'cut_group', 'moulding', 'admin', 'thu_vien'];
  var PBKDF2_ROUNDS = 310000;
  var BLOB_VERSION = 1;
  var BLOB_AAD = 'DTLICKEY1';

  // Khoá công khai của plugin - PHẢI giống PUBLIC_KEY_PEM trong dt_vach_tho/license.rb
  // (bài test so từng ký tự).
  var PUBLIC_KEY_PEM =
    '-----BEGIN PUBLIC KEY-----\n' +
    'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAvBZxTImoyqRBmBq0kJE5\n' +
    'GWQvirJ+ieH5bzEU/3LBdiglTzjE74y0Z8vBL6ap4uZU6WBopGtSzx7IzyEDnN2L\n' +
    'H8Ni4wHmKlL03bPdr6BvNn55F6NnBBOVIe8n8yC8D26v5GMmWnOMQK0jGqn7iRAR\n' +
    '8UGodWjGRg/NTF8mkpN/mWpCD3nnwLjWFNdU7e1QMMUQb+Ed156DgXMlYnF8ESGW\n' +
    'ryRNVbeHc3e6lFUZycEUXMLqLXgks2naQLuviFvOSCWxd7S1svU+/KjF0Ljf4gX8\n' +
    'X+1h/82MYelSUMO+XyVJyUU7tzeh0QxFTfUH1hfu8rIIv/tCwZkjVePWuBD7LjJL\n' +
    'xQIDAQAB\n' +
    '-----END PUBLIC KEY-----\n';

  // Khoá cũ (LEGACY_PUBLIC_KEYS trong license.rb) - chỉ để KIỂM TRA license cũ khách gửi lại.
  var LEGACY_PUBLIC_KEYS = [
    '-----BEGIN PUBLIC KEY-----\n' +
    'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAt7AseLCiVcqN3HE2YDXS\n' +
    'JawOifmeuL8bpl6WeDZOkQKP1aqrL9g5VMwwnR5UiGOeZS/Ynak1sFTdLN8qLFHo\n' +
    'CmmuenKxJ4nc4M+Ndp7Yco+0SU3V01izhBJyy963xKqzhS5BABNq44m/TlrG9V81\n' +
    'AAI+bbL4RNCoRxAIV6MoaJbtmP+SYiAVui/b1creHMAevEtbRGRKOK2dofV+ygqn\n' +
    '1Ru1mOw8LEWEPUOfHiZBvBSrFuCBshGBQJlAzhUrcmd/+W6ym7ToVgn8Q1X7VILQ\n' +
    '+0etekL4I/fGyK81N57ZsZ/B+dmXYVbNKul4u4b4JZaWbJq1gtj52qxIANlz9NhS\n' +
    '0wIDAQAB\n' +
    '-----END PUBLIC KEY-----\n',
    '-----BEGIN PUBLIC KEY-----\n' +
    'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAtUjiMKFIdclVvB49acMN\n' +
    'azY+pE/gyOezTvgLMRrDmlhaFLXJ6PVgrGtoSJiEGKXfSdRk5ZUv6IaPMHXfb3ug\n' +
    'jwxKUGai7WLQ3BkkQUAnKe8Ww280dq/bP1pn0E5zVdmxCOIW6x5cafS/XlSg96Na\n' +
    'EcQhrueUN12OskxtWje4QBrVmBCacCR3nHC54j8zbjjwtHA4uwm6scAiFjuyEBTl\n' +
    'nPZ7XgY+elLLmX3kwZj4A3HCkrbQIByt9G/FWckkHO1y0ZyUYlR7tjs6n0265lbc\n' +
    'KFfQiRE/vgF0FZq26/PvNlwTsP7X1CPyJLBQVZNiW63QqUafzOZKTQlY0wDAEUtF\n' +
    'LQIDAQAB\n' +
    '-----END PUBLIC KEY-----\n'
  ];

  var ZERO = BigInt(0);
  var ONE = BigInt(1);
  var RSA_ALG_ID = new Uint8Array([0x30, 0x0D, 0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01, 0x05, 0x00]);
  var SIGN_ALG = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

  function error(code, message) {
    var e = new Error(message);
    e.code = code;
    return e;
  }

  function cryptoApi() {
    var c = (typeof globalThis !== 'undefined' && globalThis.crypto) ||
      (typeof self !== 'undefined' && self.crypto) || null;
    if ((!c || !c.subtle) && typeof require === 'function') {
      try { c = require('crypto').webcrypto; } catch (e) { c = null; }
    }
    if (!c || !c.subtle) {
      throw error('no_crypto', 'Máy không hỗ trợ mã hoá. Cần Safari trên iOS 14 trở lên và mở trang bằng https.');
    }
    return c;
  }

  // --- byte, chữ, base64 ---------------------------------------------------

  function utf8(text) { return new TextEncoder().encode(String(text)); }
  function fromUtf8(bytes) { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }

  function concat(parts) {
    var size = 0, i;
    for (i = 0; i < parts.length; i++) size += parts[i].length;
    var out = new Uint8Array(size), at = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], at); at += parts[i].length; }
    return out;
  }

  function b64encode(bytes) {
    if (typeof btoa === 'function') {
      var s = '';
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s);
    }
    return Buffer.from(bytes).toString('base64');
  }

  function b64decode(text) {
    var clean = String(text).replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) throw error('format', 'Dữ liệu base64 hỏng.');
    if (typeof atob === 'function') {
      var s = atob(clean), out = new Uint8Array(s.length);
      for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(clean, 'base64'));
  }

  function b64url(bytes) {
    return b64encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64url(text) {
    var v = String(text).replace(/-/g, '+').replace(/_/g, '/');
    if (/[^A-Za-z0-9+/]/.test(v) || v.length % 4 === 1) throw error('format', 'Chuỗi base64url không hợp lệ.');
    if (v.length % 4) v += v.length % 4 === 2 ? '==' : '=';
    return b64decode(v);
  }

  function random(n) {
    var out = new Uint8Array(n);
    cryptoApi().getRandomValues(out);
    return out;
  }

  // --- số lớn + ASN.1 DER --------------------------------------------------

  function bigFromBytes(bytes) {
    var hex = '';
    for (var i = 0; i < bytes.length; i++) hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return hex ? BigInt('0x' + hex) : ZERO;
  }

  function bytesFromBig(x) {
    var hex = x.toString(16);
    if (hex.length % 2) hex = '0' + hex;
    var out = new Uint8Array(hex.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }

  function modInv(a, m) {
    var r0 = ((a % m) + m) % m, r1 = m, s0 = ONE, s1 = ZERO, q, t;
    while (r1 !== ZERO) {
      q = r0 / r1;
      t = r0 - q * r1; r0 = r1; r1 = t;
      t = s0 - q * s1; s0 = s1; s1 = t;
    }
    if (r0 !== ONE) throw error('key_invalid', 'Khoá không hợp lệ.');
    return ((s0 % m) + m) % m;
  }

  function readTlv(bytes, pos) {
    if (pos + 2 > bytes.length) throw error('key_format', 'File khoá hỏng.');
    var tag = bytes[pos], len = bytes[pos + 1], p = pos + 2;
    if (len & 0x80) {
      var count = len & 0x7F;
      if (count < 1 || count > 4) throw error('key_format', 'File khoá hỏng.');
      len = 0;
      for (var i = 0; i < count; i++) {
        if (p >= bytes.length) throw error('key_format', 'File khoá hỏng.');
        len = len * 256 + bytes[p++];
      }
    }
    if (p + len > bytes.length) throw error('key_format', 'File khoá hỏng.');
    return { tag: tag, start: p, end: p + len, value: bytes.subarray(p, p + len) };
  }

  function children(bytes, tlv) {
    var out = [], p = tlv.start;
    while (p < tlv.end) {
      var c = readTlv(bytes, p);
      out.push(c);
      p = c.end;
    }
    return out;
  }

  function derLen(n) {
    if (n < 128) return new Uint8Array([n]);
    var digits = [];
    while (n > 0) { digits.unshift(n & 0xFF); n = Math.floor(n / 256); }
    digits.unshift(0x80 | digits.length);
    return new Uint8Array(digits);
  }

  function der(tag, content) { return concat([new Uint8Array([tag]), derLen(content.length), content]); }

  function derInt(x) {
    var b = bytesFromBig(x);
    if (b[0] & 0x80) b = concat([new Uint8Array([0]), b]);
    return der(0x02, b);
  }

  function spkiDer(pub) {
    var rsa = der(0x30, concat([derInt(pub.n), derInt(pub.e)]));
    return der(0x30, concat([RSA_ALG_ID, der(0x03, concat([new Uint8Array([0]), rsa]))]));
  }

  function pkcs8Der(k) {
    var rsa = der(0x30, concat([derInt(ZERO), derInt(k.n), derInt(k.e), derInt(k.d), derInt(k.p),
      derInt(k.q), derInt(k.dp), derInt(k.dq), derInt(k.qi)]));
    return der(0x30, concat([derInt(ZERO), RSA_ALG_ID, der(0x04, rsa)]));
  }

  // --- khoá ------------------------------------------------------------------

  function pemBlock(text) {
    var m = /-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/.exec(String(text || ''));
    if (!m) throw error('key_format', 'File không chứa khoá RSA.');
    return { label: m[1], header: m[2], der: b64decode(m[2].replace(/^[A-Za-z-]+:.*$/mg, '')) };
  }

  function parsePublicPem(text) {
    var block = pemBlock(text);
    if (block.label !== 'PUBLIC KEY') throw error('key_kind', 'Đây không phải khoá công khai.');
    var top = readTlv(block.der, 0);
    var kids = children(block.der, top);
    if (kids.length < 2 || kids[1].tag !== 0x03) throw error('key_format', 'Khoá công khai hỏng.');
    var inner = kids[1].value.subarray(1);
    var nums = children(inner, readTlv(inner, 0));
    return { n: bigFromBytes(nums[0].value), e: bigFromBytes(nums[1].value) };
  }

  // Đọc dt_license_private.pem (PKCS#1 "RSA PRIVATE KEY", hoặc PKCS#8 "PRIVATE KEY").
  function parsePrivatePem(text) {
    var block = pemBlock(text);
    if (block.label === 'PUBLIC KEY') {
      throw error('key_kind', 'Đây là khoá CÔNG KHAI. Hãy chọn file dt_license_private.pem.');
    }
    if (/ENCRYPTED/.test(block.label) || /Proc-Type:.*ENCRYPTED/.test(block.header)) {
      throw error('key_kind', 'File khoá đang có mật khẩu riêng - không đọc được.');
    }
    var bytes = block.der;
    if (block.label === 'PRIVATE KEY') {
      var outer = children(bytes, readTlv(bytes, 0));
      if (outer.length < 3 || outer[2].tag !== 0x04) throw error('key_format', 'File khoá hỏng.');
      bytes = outer[2].value;
    } else if (block.label !== 'RSA PRIVATE KEY') {
      throw error('key_kind', 'File này không phải khoá riêng RSA.');
    }
    var nums = children(bytes, readTlv(bytes, 0));
    if (nums.length < 9) throw error('key_format', 'File khoá thiếu thành phần.');
    for (var i = 0; i < 9; i++) if (nums[i].tag !== 0x02) throw error('key_format', 'File khoá hỏng.');
    return {
      n: bigFromBytes(nums[1].value), e: bigFromBytes(nums[2].value),
      p: bigFromBytes(nums[4].value), q: bigFromBytes(nums[5].value)
    };
  }

  var pluginKeyCache = null;
  function pluginKey() {
    if (!pluginKeyCache) pluginKeyCache = parsePublicPem(PUBLIC_KEY_PEM);
    return pluginKeyCache;
  }

  function trustedKeys() {
    return [pluginKey()].concat(LEGACY_PUBLIC_KEYS.map(parsePublicPem));
  }

  // Dựng lại khoá riêng đầy đủ từ p + khoá công khai (n, e). Chữ ký RSA là duy nhất
  // với mỗi (n, e), nên ký ra GIỐNG HỆT file khoá gốc trên máy tính.
  function keyFromPrime(p, pub) {
    pub = pub || pluginKey();
    var n = pub.n, e = pub.e;
    if (typeof p !== 'bigint' || p <= ONE || p >= n || n % p !== ZERO) {
      throw error('key_mismatch', 'Khoá không khớp khoá của plugin Vách thờ.');
    }
    var q = n / p;
    var d = modInv(e, (p - ONE) * (q - ONE));
    return { n: n, e: e, d: d, p: p, q: q, dp: d % (p - ONE), dq: d % (q - ONE), qi: modInv(q, p) };
  }

  // Vân tay = 8 byte đầu SHA-256 của khoá công khai (giống TaoLicense / DTLicense.ps1).
  function fingerprint(pub) {
    return cryptoApi().subtle.digest('SHA-256', spkiDer(pub || pluginKey())).then(function (buf) {
      var b = new Uint8Array(buf), hex = '';
      for (var i = 0; i < 8; i++) hex += (b[i] < 16 ? '0' : '') + b[i].toString(16);
      return hex.toUpperCase().match(/.{4}/g).join('-');
    });
  }

  // --- mã hoá khoá bằng mật khẩu ------------------------------------------

  function aesKey(password, salt, usage) {
    var c = cryptoApi();
    var pw = String(password || '');
    if (pw.normalize) pw = pw.normalize('NFC');
    return c.subtle.importKey('raw', utf8(pw), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return c.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: PBKDF2_ROUNDS, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, [usage]);
    });
  }

  function encryptPrime(p, password) {
    if (String(password || '').length < 8) return Promise.reject(error('password_short', 'Mật khẩu phải từ 8 ký tự.'));
    var c = cryptoApi(), salt = random(16), iv = random(12);
    return aesKey(password, salt, 'encrypt').then(function (key) {
      return c.subtle.encrypt({ name: 'AES-GCM', iv: iv, additionalData: utf8(BLOB_AAD) }, key, bytesFromBig(p));
    }).then(function (ct) {
      return concat([new Uint8Array([BLOB_VERSION]), salt, iv, new Uint8Array(ct)]);
    });
  }

  function decryptPrime(blob, password) {
    if (!blob || blob.length < 1 + 16 + 12 + 17 || blob[0] !== BLOB_VERSION) {
      return Promise.reject(error('blob', 'Mã khoá không đúng hoặc bị thiếu. Hãy quét lại mã QR trên máy tính.'));
    }
    var c = cryptoApi(), salt = blob.subarray(1, 17), iv = blob.subarray(17, 29), ct = blob.subarray(29);
    return aesKey(password, salt, 'decrypt').then(function (key) {
      return c.subtle.decrypt({ name: 'AES-GCM', iv: iv, additionalData: utf8(BLOB_AAD) }, key, ct);
    }).then(function (plain) {
      return bigFromBytes(new Uint8Array(plain));
    }, function () {
      throw error('password', 'Sai mật khẩu.');
    });
  }

  function linkFor(blobText) { return APP_URL + '#khoa=' + blobText; }

  // Nhận cả link đầy đủ lẫn chỉ phần mã (người dùng dán gì cũng được).
  function blobTextFrom(text) {
    var s = String(text || '').trim();
    var m = /khoa=([A-Za-z0-9_-]+)/.exec(s);
    if (m) return m[1];
    s = s.replace(/\s+/g, '');
    return /^[A-Za-z0-9_-]{60,}$/.test(s) ? s : '';
  }

  // Mở khoá: giải mã -> dựng khoá -> nạp vào WebCrypto (KHÔNG xuất ra được) -> ký thử.
  function unlock(blobText, password, pub) {
    pub = pub || pluginKey();
    var c = cryptoApi(), text = blobTextFrom(blobText), blob;
    if (!text) return Promise.reject(error('blob', 'Chưa có mã khoá. Hãy quét mã QR trên máy tính rồi dán vào.'));
    try { blob = fromB64url(text); } catch (e) { return Promise.reject(error('blob', 'Mã khoá bị thiếu hoặc sai ký tự.')); }
    var signKey;
    return decryptPrime(blob, password).then(function (p) {
      var k = keyFromPrime(p, pub);
      return c.subtle.importKey('pkcs8', pkcs8Der(k), SIGN_ALG, false, ['sign']);
    }).then(function (key) {
      signKey = key;
      var probe = utf8('kiem tra khoa DT');
      return c.subtle.sign(SIGN_ALG, key, probe).then(function (sig) {
        return verifySignature(pub, sig, probe);
      });
    }).then(function (ok) {
      if (!ok) throw error('key_mismatch', 'Khoá không ký được đúng chữ ký của plugin.');
      return fingerprint(pub);
    }).then(function (fp) {
      return { signKey: signKey, fingerprint: fp, text: text };
    });
  }

  function verifySignature(pub, sig, bytes) {
    var c = cryptoApi();
    return c.subtle.importKey('spki', spkiDer(pub), SIGN_ALG, false, ['verify']).then(function (key) {
      return c.subtle.verify(SIGN_ALG, key, sig, bytes);
    }).catch(function () { return false; });
  }

  // --- dữ liệu license -------------------------------------------------------

  function clean(value) {
    var s = String(value == null ? '' : value).replace(/[\u0000-\u001F]/g, ' ');
    if (s.normalize) s = s.normalize('NFC');
    return s.trim();
  }

  function formatMachine(value) {
    var raw = String(value == null ? '' : value).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    var m = new RegExp('^' + MACHINE_PREFIX + '([0-9A-F]{20})$').exec(raw);
    if (!m) return raw;
    return MACHINE_PREFIX + '-' + m[1].match(/.{4}/g).join('-');
  }

  function machineOk(value) {
    return new RegExp('^' + MACHINE_PREFIX + '(-[0-9A-F]{4}){5}$').test(formatMachine(value));
  }

  // Khách hay gửi cả câu "Mã máy của em là DT-..." - lấy mã ra khỏi đoạn chữ.
  function machineFromText(text) {
    var compact = String(text == null ? '' : text).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    var found = new RegExp(MACHINE_PREFIX + '[0-9A-F]{20}').exec(compact);
    return formatMachine(found ? found[0] : text);
  }

  // Giống SelectedFeatures() của TaoLicense: "Tất cả công cụ" ghi "all" + "thu_vien".
  function featureList(q) {
    var list = [];
    if (q.all) { list.push('all'); list.push('thu_vien'); } else {
      if (q.cnc) list.push('cnc');
      if (q.cut_group) list.push('cut_group');
      if (q.moulding) list.push('moulding');
      if (q.thu_vien) list.push('thu_vien');
    }
    if (q.admin) list.push('admin');
    return list;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localDate(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function isoUtc(d) { return d.toISOString().replace(/\.\d{3}Z$/, 'Z'); }

  function addYears(d, years) {
    var out = new Date(d.getFullYear() + years, d.getMonth(), d.getDate());
    if (out.getMonth() !== d.getMonth()) out = new Date(d.getFullYear() + years, d.getMonth() + 1, 0);
    return out;
  }

  function validDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ''));
    if (!m) return false;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
  }

  function newLicenseId(now) {
    var r = random(2), d = now || new Date();
    var hex = (r[0] < 16 ? '0' : '') + r[0].toString(16) + (r[1] < 16 ? '0' : '') + r[1].toString(16);
    return 'DT' + String(d.getFullYear()).slice(2) + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + hex.toUpperCase();
  }

  // Thời hạn theo giờ / ngày: tính từ lúc ký, giờ UTC (cần plugin 3.9.319 trở lên).
  function spanOf(input) {
    var n = parseInt(input.soLuong, 10), hours = input.donVi === 'hour', max = hours ? 8760 : 3650;
    if (!(n >= 1 && n <= max)) throw error('expires', 'Thời gian phải từ 1 đến ' + max + (hours ? ' giờ.' : ' ngày.'));
    return n * (hours ? 3600000 : 86400000);
  }

  function buildPayload(input, now, licenseId) {
    now = now || new Date();
    var machine = formatMachine(input.machine);
    if (!machine) throw error('machine', 'Chưa dán mã máy của khách.');
    if (!machineOk(machine)) {
      throw error('machine', 'Mã máy không đúng dạng DT-XXXX-XXXX-XXXX-XXXX-XXXX. ' +
        'Hãy lấy lại đầy đủ mã từ hộp thoại kích hoạt trên máy khách.');
    }
    var customer = clean(input.customer);
    if (!customer) throw error('customer', 'Chưa nhập tên khách hàng.');
    if (customer.length > 120) throw error('customer', 'Tên khách quá dài (tối đa 120 ký tự).');
    var features = featureList(input.quyen || {});
    if (!features.length) throw error('features', 'Chưa chọn quyền nào. Tích ít nhất một công cụ.');

    var issuedAt = localDate(now), expires;
    var han = input.han || 'never';
    if (han === 'never') {
      expires = 'never';
    } else if (han === 'year') {
      expires = localDate(addYears(now, 1));
    } else if (han === 'date') {
      if (!validDate(input.ngay)) throw error('expires', 'Chưa chọn ngày hết hạn.');
      if (input.ngay < localDate(now)) throw error('expires', 'Ngày hết hạn đã qua.');
      expires = input.ngay;
    } else if (han === 'span') {
      var start = new Date(Math.floor(now.getTime() / 1000) * 1000);
      issuedAt = isoUtc(start);
      expires = isoUtc(new Date(start.getTime() + spanOf(input)));
    } else {
      throw error('expires', 'Chưa chọn hạn dùng.');
    }
    return {
      schema: SCHEMA, product: PRODUCT, machine_id: machine, customer: customer,
      expires: expires, features: features, issued_at: issuedAt,
      license_id: licenseId ? clean(licenseId) : newLicenseId(now)
    };
  }

  // Bản sao License.canonical_json (license.rb).
  function canonical(value) {
    if (value === null || value === undefined) return 'null';
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (typeof value === 'object') {
      return '{' + Object.keys(value).sort().map(function (k) {
        return JSON.stringify(k) + ':' + canonical(value[k]);
      }).join(',') + '}';
    }
    if (typeof value === 'number') {
      if (!isFinite(value) || Math.floor(value) !== value) throw error('format', 'Số không hợp lệ.');
      return String(value);
    }
    return JSON.stringify(value);
  }

  function issue(signKey, input, opts) {
    opts = opts || {};
    var payload;
    try { payload = buildPayload(input, opts.now, opts.licenseId); } catch (e) { return Promise.reject(e); }
    if (!signKey) return Promise.reject(error('locked', 'Chưa mở khoá.'));
    var canon = canonical(payload), bytes = utf8(canon);
    return cryptoApi().subtle.sign(SIGN_ALG, signKey, bytes).then(function (sig) {
      var license = PREFIX + b64url(bytes) + '.' + b64url(new Uint8Array(sig));
      // Không bao giờ đưa ra license chưa tự kiểm - chốt cuối chặn key chết tới tay khách.
      return verify(license, payload.machine_id, { keys: [opts.pub || pluginKey()], now: opts.now }).then(function (check) {
        if (!check.ok) throw error('self_check', 'License vừa tạo không tự kiểm được: ' + check.message);
        return { license: license, payload: payload, canonical: canon, check: check };
      });
    });
  }

  function fail(reason, message) { return { ok: false, reason: reason, message: message }; }

  // Bản sao các phép kiểm của License.validate (license.rb), cùng câu thông báo.
  function verify(raw, machine, opts) {
    opts = opts || {};
    var key = String(raw || '').replace(/\s+/g, '');
    if (!key) return Promise.resolve(fail('empty', 'License đang trống.'));
    if (key.indexOf(PREFIX) !== 0) return Promise.resolve(fail('format', 'License không đúng định dạng.'));
    var rest = key.slice(PREFIX.length), dot = rest.indexOf('.');
    var p64 = dot < 0 ? rest : rest.slice(0, dot), s64 = dot < 0 ? '' : rest.slice(dot + 1);
    if (!p64 || !s64) return Promise.resolve(fail('format', 'License thiếu chữ ký.'));
    var payload, sig, bytes;
    try {
      payload = JSON.parse(fromUtf8(fromB64url(p64)));
      sig = fromB64url(s64);
    } catch (e) {
      return Promise.resolve(fail('format', 'License không đọc được dữ liệu.'));
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return Promise.resolve(fail('format', 'License không đọc được dữ liệu.'));
    }
    try { bytes = utf8(canonical(payload)); } catch (e) { return Promise.resolve(fail('format', 'License không đọc được dữ liệu.')); }
    var keys = opts.keys || trustedKeys();
    var idx = 0;
    function tryNext() {
      if (idx >= keys.length) return Promise.resolve(-1);
      var i = idx++;
      return verifySignature(keys[i], sig, bytes).then(function (ok) { return ok ? i : tryNext(); });
    }
    return tryNext().then(function (which) {
      if (which < 0) return fail('signature', 'License không hợp lệ: chữ ký không khớp khóa của plugin.');
      if (payload.product !== PRODUCT) return fail('product', 'License không dành cho bộ tool này.');
      var want = String(machine || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      var have = String(payload.machine_id || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (want && want !== have) return fail('machine', 'License không đúng máy.');
      var now = opts.now || new Date();
      var exp = String(payload.expires == null ? '' : payload.expires).trim();
      if (exp !== '' && exp.toLowerCase() !== 'never') {
        if (exp.indexOf('T') >= 0) {
          if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(exp)) return fail('format', 'Thời hạn phải có múi giờ UTC.');
          if (now.getTime() >= Date.parse(exp)) return fail('expired', 'License đã hết hạn sử dụng.');
        } else {
          if (!validDate(exp)) return fail('format', 'License không đọc được dữ liệu.');
          if (exp < localDate(now)) return fail('expired', 'License đã hết hạn sử dụng.');
        }
      }
      return {
        ok: true, reason: 'ok', message: 'License hợp lệ.', legacy: which > 0, payload: payload,
        customer: String(payload.customer || ''), machineId: String(payload.machine_id || ''),
        expires: exp, features: Array.isArray(payload.features) ? payload.features.map(String) : [],
        licenseId: String(payload.license_id || ''), issuedAt: String(payload.issued_at || '')
      };
    });
  }

  // Hạn dùng dễ đọc: "vĩnh viễn", "31/12/2027", "05/12/2026 14:30".
  function expiresText(exp) {
    exp = String(exp || '');
    if (!exp || exp === 'never') return 'vĩnh viễn';
    if (exp.indexOf('T') >= 0) {
      var d = new Date(Date.parse(exp));
      if (isNaN(d.getTime())) return exp;
      return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(exp);
    return m ? m[3] + '/' + m[2] + '/' + m[1] : exp;
  }

  return {
    APP_VERSION: APP_VERSION, APP_URL: APP_URL, PREFIX: PREFIX, PRODUCT: PRODUCT,
    KNOWN_FEATURES: KNOWN_FEATURES, PUBLIC_KEY_PEM: PUBLIC_KEY_PEM,
    error: error, b64url: b64url, fromB64url: fromB64url,
    parsePublicPem: parsePublicPem, parsePrivatePem: parsePrivatePem, pluginKey: pluginKey,
    keyFromPrime: keyFromPrime, fingerprint: fingerprint,
    encryptPrime: encryptPrime, decryptPrime: decryptPrime, linkFor: linkFor, blobTextFrom: blobTextFrom,
    unlock: unlock, formatMachine: formatMachine, machineOk: machineOk, machineFromText: machineFromText,
    featureList: featureList, buildPayload: buildPayload, canonical: canonical, spanOf: spanOf,
    issue: issue, verify: verify, expiresText: expiresText, localDate: localDate
  };
}));
