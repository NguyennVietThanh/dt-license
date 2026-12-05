/* qr.js - vẽ mã QR (chuẩn ISO 18004, chế độ byte, mức sửa lỗi L, phiên bản 1-25).
 * Viết riêng, không dùng thư viện ngoài (trang chạy không cần mạng).
 * Dùng cho may_tinh.html: hiện link cài app + mã khoá đã mã hoá để iPhone quét.
 * Bài test test/test_license_iphone.rb kiểm: bảng dung lượng, bit định dạng / phiên bản
 * theo bảng chuẩn, Reed-Solomon (hội chứng = 0), số ô dữ liệu đúng công thức.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DTQR = api;
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_VERSION = 25;
  // Số byte sửa lỗi mỗi khối + số khối, mức L, phiên bản 1..25 (ô 0 bỏ trống).
  var ECC_PER_BLOCK = [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26];
  var NUM_BLOCKS = [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12];
  var ECL_FORMAT_BITS = 1; // L

  function bit(x, i) { return ((x >>> i) & 1) !== 0; }

  function utf8(text) { return Array.prototype.slice.call(new TextEncoder().encode(String(text))); }

  function numRawDataModules(ver) {
    var result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      var na = Math.floor(ver / 7) + 2;
      result -= (25 * na - 10) * na - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function numDataCodewords(ver) {
    return Math.floor(numRawDataModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];
  }

  function gfMul(x, y) {
    var z = 0;
    for (var i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11D);
      z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xFF;
  }

  function rsDivisor(degree) {
    var result = [], i, j;
    for (i = 0; i < degree - 1; i++) result.push(0);
    result.push(1);
    var root = 1;
    for (i = 0; i < degree; i++) {
      for (j = 0; j < result.length; j++) {
        result[j] = gfMul(result[j], root);
        if (j + 1 < result.length) result[j] ^= result[j + 1];
      }
      root = gfMul(root, 0x02);
    }
    return result;
  }

  function rsRemainder(data, divisor) {
    var result = divisor.map(function () { return 0; });
    data.forEach(function (b) {
      var factor = b ^ result.shift();
      result.push(0);
      divisor.forEach(function (coef, i) { result[i] ^= gfMul(coef, factor); });
    });
    return result;
  }

  // Chia dữ liệu thành khối + thêm byte sửa lỗi (chưa xen kẽ).
  function makeBlocks(data, ver) {
    var numBlocks = NUM_BLOCKS[ver], eccLen = ECC_PER_BLOCK[ver];
    var raw = Math.floor(numRawDataModules(ver) / 8);
    var numShort = numBlocks - raw % numBlocks;
    var shortLen = Math.floor(raw / numBlocks);
    var div = rsDivisor(eccLen), blocks = [], k = 0;
    for (var i = 0; i < numBlocks; i++) {
      var dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
      k += dat.length;
      blocks.push({ data: dat, ecc: rsRemainder(dat, div) });
    }
    return { blocks: blocks, numShort: numShort, shortLen: shortLen, eccLen: eccLen };
  }

  function interleave(data, ver) {
    var mb = makeBlocks(data, ver), result = [];
    var full = mb.blocks.map(function (b, i) {
      var d = b.data.slice();
      if (i < mb.numShort) d.push(0); // chỗ trống, bỏ qua khi xen kẽ
      return d.concat(b.ecc);
    });
    for (var i = 0; i < full[0].length; i++) {
      for (var j = 0; j < full.length; j++) {
        if (i !== mb.shortLen - mb.eccLen || j >= mb.numShort) result.push(full[j][i]);
      }
    }
    return result;
  }

  function formatBits(mask) {
    var data = (ECL_FORMAT_BITS << 3) | mask, rem = data;
    for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionBits(ver) {
    var rem = ver;
    for (var i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    return (ver << 12) | rem;
  }

  function alignPositions(ver, size) {
    if (ver === 1) return [];
    var na = Math.floor(ver / 7) + 2;
    var step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    var result = [6];
    for (var pos = size - 7; result.length < na; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  function maskBit(m, x, y) {
    switch (m) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return x * y % 2 + x * y % 3 === 0;
      case 6: return (x * y % 2 + x * y % 3) % 2 === 0;
      default: return ((x + y) % 2 + x * y % 3) % 2 === 0;
    }
  }

  function dataCodewords(bytes, ver) {
    var cap = numDataCodewords(ver) * 8, bits = [];
    function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
    put(4, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - bits.length % 8) % 8);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var out = [];
    for (var i = 0; i < bits.length; i += 8) {
      var v = 0;
      for (var j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      out.push(v);
    }
    return out;
  }

  function chooseVersion(len) {
    for (var ver = 1; ver <= MAX_VERSION; ver++) {
      if (4 + (ver <= 9 ? 8 : 16) + len * 8 <= numDataCodewords(ver) * 8) return ver;
    }
    throw new Error('Dữ liệu quá dài cho mã QR.');
  }

  function encode(text) {
    var bytes = utf8(text);
    var ver = chooseVersion(bytes.length);
    var cw = interleave(dataCodewords(bytes, ver), ver);
    var size = ver * 4 + 17, mod = [], fn = [], x, y, i, j, dx, dy;
    for (y = 0; y < size; y++) {
      mod.push([]); fn.push([]);
      for (x = 0; x < size; x++) { mod[y].push(false); fn[y].push(false); }
    }
    function setF(xx, yy, dark) { mod[yy][xx] = dark; fn[yy][xx] = true; }

    // Vạch định thời, 3 ô định vị, ô căn chỉnh.
    for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (dy = -4; dy <= 4; dy++) {
        for (dx = -4; dx <= 4; dx++) {
          var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = c[0] + dx, yy = c[1] + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, d !== 2 && d !== 4);
        }
      }
    });
    var pos = alignPositions(ver, size), na = pos.length;
    for (i = 0; i < na; i++) {
      for (j = 0; j < na; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) continue;
        for (dy = -2; dy <= 2; dy++) {
          for (dx = -2; dx <= 2; dx++) setF(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }

    function drawFormat(mask) {
      var b = formatBits(mask), k;
      for (k = 0; k <= 5; k++) setF(8, k, bit(b, k));
      setF(8, 7, bit(b, 6)); setF(8, 8, bit(b, 7)); setF(7, 8, bit(b, 8));
      for (k = 9; k < 15; k++) setF(14 - k, 8, bit(b, k));
      for (k = 0; k < 8; k++) setF(size - 1 - k, 8, bit(b, k));
      for (k = 8; k < 15; k++) setF(8, size - 15 + k, bit(b, k));
      setF(8, size - 8, true);
    }
    drawFormat(0);
    if (ver >= 7) {
      var vb = versionBits(ver);
      for (i = 0; i < 18; i++) {
        var a = size - 11 + i % 3, c = Math.floor(i / 3);
        setF(a, c, bit(vb, i)); setF(c, a, bit(vb, i));
      }
    }

    // Dữ liệu theo đường zig-zag từ góc dưới phải.
    var dataModules = 0, k2 = 0, total = cw.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) {
        for (j = 0; j < 2; j++) {
          x = right - j;
          var upward = ((right + 1) & 2) === 0;
          y = upward ? size - 1 - vert : vert;
          if (!fn[y][x]) {
            dataModules++;
            if (k2 < total) { mod[y][x] = bit(cw[k2 >>> 3], 7 - (k2 & 7)); k2++; }
          }
        }
      }
    }

    function applyMask(m) {
      for (var yy = 0; yy < size; yy++) {
        for (var xx = 0; xx < size; xx++) if (!fn[yy][xx] && maskBit(m, xx, yy)) mod[yy][xx] = !mod[yy][xx];
      }
    }

    var best = 0, bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      applyMask(m);
      drawFormat(m);
      var s = penalty(mod, size);
      if (s < bestScore) { bestScore = s; best = m; }
      applyMask(m);
    }
    applyMask(best);
    drawFormat(best);
    return { version: ver, size: size, mask: best, modules: mod, dataModules: dataModules, codewords: cw.length };
  }

  // Điểm phạt chọn mặt nạ (4 luật của chuẩn) - chỉ để mã dễ quét, không ảnh hưởng nội dung.
  var FINDER_A = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  var FINDER_B = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  function penalty(mod, size) {
    var score = 0, x, y, run, dark = 0;
    function at(xx, yy, vertical) { return vertical ? mod[xx][yy] : mod[yy][xx]; }
    for (var pass = 0; pass < 2; pass++) {
      var vertical = pass === 1;
      for (y = 0; y < size; y++) {
        run = 1;
        for (x = 1; x < size; x++) {
          if (at(x, y, vertical) === at(x - 1, y, vertical)) run++;
          else { if (run >= 5) score += run - 2; run = 1; }
        }
        if (run >= 5) score += run - 2;
        for (x = 0; x + 11 <= size; x++) {
          var okA = true, okB = true;
          for (var t = 0; t < 11; t++) {
            var v = at(x + t, y, vertical) ? 1 : 0;
            if (v !== FINDER_A[t]) okA = false;
            if (v !== FINDER_B[t]) okB = false;
          }
          if (okA) score += 40;
          if (okB) score += 40;
        }
      }
    }
    for (y = 0; y < size; y++) {
      for (x = 0; x < size; x++) {
        if (mod[y][x]) dark++;
        if (x < size - 1 && y < size - 1) {
          var c = mod[y][x];
          if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) score += 3;
        }
      }
    }
    var totalCells = size * size;
    var k = Math.ceil(Math.abs(dark * 20 - totalCells * 10) / totalCells) - 1;
    return score + Math.max(0, k) * 10;
  }

  // Vẽ lên <canvas>: ô đen trên nền trắng, chừa lề 4 ô (chuẩn yêu cầu).
  function draw(canvas, qr, scale, border) {
    border = border == null ? 4 : border;
    var n = qr.size + border * 2;
    canvas.width = n * scale;
    canvas.height = n * scale;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000000';
    for (var y = 0; y < qr.size; y++) {
      for (var x = 0; x < qr.size; x++) {
        if (qr.modules[y][x]) ctx.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
      }
    }
  }

  return {
    encode: encode, draw: draw,
    // cho bài test
    _formatBits: formatBits, _versionBits: versionBits, _numDataCodewords: numDataCodewords,
    _numRawDataModules: numRawDataModules, _makeBlocks: makeBlocks, _dataCodewords: dataCodewords,
    _chooseVersion: chooseVersion
  };
}));
