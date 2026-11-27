/* ============================================================
   app.js — 릴스 웹 편집기 본체
   ------------------------------------------------------------
   · 9:16 캔버스 실시간 미리보기 (1080×1920 내부 해상도)
   · 컷 구간·순서·클립 교체, 자막/폰트/그림자/테두리 스타일
   · 자연어 편집(ReelsNLP) 적용 + 실행 취소
   · moagool_reels_maker v3.0 JSON 불러오기/내보내기
   · 브라우저 녹화(MediaRecorder)로 MP4/WebM 내보내기
   · 핫 영상 포맷 보드 + 벤치마킹 자동 설계 (BenchmarkEngine)
   ============================================================ */
(function () {
  'use strict';

  /* ---------------- 작은 도구들 ---------------- */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var round1 = function (v) { return Math.round(v * 10) / 10; };
  var uid = function () { return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  function fmtTime(sec) {
    sec = Math.max(0, sec || 0);
    var m = Math.floor(sec / 60), s = sec - m * 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function deepMerge(base, patch) {
    var out = Object.assign({}, base);
    Object.keys(patch || {}).forEach(function (k) {
      var v = patch[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = deepMerge(base && base[k] ? base[k] : {}, v);
      else out[k] = v;
    });
    return out;
  }
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }
  function safeName(s) {
    return String(s || 'reels').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').slice(0, 40) || 'reels';
  }
  function toast(msg, kind) {
    var wrap = $('#toastWrap');
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity .3s';
      setTimeout(function () { el.remove(); }, 320);
    }, 2600);
    while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
  }

  /* ---------------- 폰트 ---------------- */
  var FONTS = {
    'Pretendard ExtraBold': { stack: 'Pretendard Variable, Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', weight: 800 },
    'Pretendard Bold': { stack: 'Pretendard Variable, Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', weight: 700 },
    'Pretendard SemiBold': { stack: 'Pretendard Variable, Pretendard, "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', weight: 600 },
    'Noto Sans KR Black': { stack: '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', weight: 900 },
    'Noto Sans KR Bold': { stack: '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif', weight: 700 },
    'Black Han Sans': { stack: '"Black Han Sans", "Noto Sans KR", "Malgun Gothic", sans-serif', weight: 400 },
    'Do Hyeon': { stack: '"Do Hyeon", "Noto Sans KR", "Malgun Gothic", sans-serif', weight: 400 },
    'Jua': { stack: 'Jua, "Noto Sans KR", "Malgun Gothic", sans-serif', weight: 400 },
    'Nanum Gothic ExtraBold': { stack: '"Nanum Gothic", "Noto Sans KR", "Malgun Gothic", sans-serif', weight: 800 },
    'System': { stack: '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif', weight: 700 }
  };
  function fontString(name, sizePx) {
    var f = FONTS[name] || FONTS['Pretendard ExtraBold'];
    return f.weight + ' ' + sizePx + 'px ' + f.stack;
  }
  function preloadFonts() {
    if (!document.fonts || !document.fonts.load) return;
    Object.keys(FONTS).forEach(function (k) {
      try { document.fonts.load(fontString(k, 80), '가나다 ABC'); } catch (e) {}
    });
    document.fonts.ready.then(function () { requestRender(); });
  }

  /* ---------------- 상태 ---------------- */
  function defaultStyle() {
    return {
      font: 'Pretendard ExtraBold',
      size: 74,
      color: '#ffffff',
      align: 'center',
      y: 0.78,
      maxWidth: 0.86,
      lineHeight: 1.2,
      stroke: { on: true, color: '#000000', width: 6 },
      shadow: { on: true, color: '#000000', blur: 18, dx: 0, dy: 6, alpha: 0.6 },
      box: { on: false, color: '#000000', alpha: 0.45, radius: 18 }
    };
  }

  var DEMO_IMAGES = [
    { name: 'demo_01_dusk.jpg', label: '노을' },
    { name: 'demo_02_field.jpg', label: '들판' },
    { name: 'demo_03_snow.jpg', label: '설경' },
    { name: 'demo_04_forest.jpg', label: '숲' },
    { name: 'demo_05_beach.jpg', label: '해변' },
    { name: 'demo_06_night.jpg', label: '밤' }
  ];
  var DEMO_PATH = 'assets/demo/';

  function demoMedia(i) {
    var d = DEMO_IMAGES[i % DEMO_IMAGES.length];
    return { type: 'demo', src: DEMO_PATH + d.name, name: d.name, label: d.label };
  }

  function newCut(opts) {
    opts = opts || {};
    return {
      id: uid(),
      media: opts.media || demoMedia(opts.demoIndex || 0),
      duration: opts.duration || 2.8,
      motion: opts.motion || 'push_in',
      fit: opts.fit || 'auto',
      subtitle: opts.subtitle || ['', ''],
      narration: opts.narration || '',
      mediaStart: opts.mediaStart || 0,
      style: opts.style || {}
    };
  }

  var PRESET_TRAVEL = {
    title: '주말 나들이 릴스 (데모)',
    cover: { on: true, lines: ['주말에 여기', '한 번 가보세요'] },
    cuts: [
      { subtitle: ['주말 나들이 고민이면', '이 코스로 가보세요'], narration: '주말에 어디 갈지 고민이라면 이 코스로 가보세요.', motion: 'push_in', duration: 3.0 },
      { subtitle: ['여기 12월부터', '눈놀이만 열어요'], narration: '12월부터는 눈놀이만 하는 코스가 열려요.', motion: 'pan_left', duration: 2.9 },
      { subtitle: ['곤돌라 타고', '올라가면 끝'], narration: '곤돌라 타고 올라가면 눈밭이 한 번에 보여요.', motion: 'push_in', duration: 2.8 },
      { subtitle: ['여기 온 김에', '체험까지 붙였어요'], narration: '여기 온 김에 체험까지 붙여서 다녀왔어요.', motion: 'pan_right', duration: 2.9 },
      { subtitle: ['주차는 입구 쪽', '여유 있어요'], narration: '주차는 입구 쪽이 가장 여유로웠어요.', motion: 'pull_out', duration: 2.7 },
      { subtitle: ['저장해두고', '주말에 꺼내 보세요'], narration: '저장해두고 주말에 꺼내 보세요.', motion: 'push_in', duration: 2.6 }
    ]
  };

  var PRESET_REVIEW = {
    title: '한 달 써본 리뷰 (데모)',
    cover: { on: false, lines: ['', ''] },
    cuts: [
      { subtitle: ['한 달 써봤는데', '결론부터 말할게요'], narration: '한 달 써보고 결론부터 말씀드릴게요.', motion: 'push_in', duration: 2.9 },
      { subtitle: ['좋았던 건', '가벼운 무게'], narration: '좋았던 건 생각보다 가벼운 무게였어요.', motion: 'pan_left', duration: 2.8 },
      { subtitle: ['매일 들고 다녀도', '부담 없어요'], narration: '매일 들고 다녀도 부담이 없었어요.', motion: 'push_in', duration: 2.8 },
      { subtitle: ['아쉬운 점은', '마감이에요'], narration: '아쉬운 점은 마감이 조금 거칠다는 거예요.', motion: 'pull_out', duration: 3.0 },
      { subtitle: ['이런 분께', '잘 맞아요'], narration: '이런 분께는 잘 맞을 것 같아요.', motion: 'pan_right', duration: 2.7 }
    ]
  };

  var state = {
    title: '새 릴스',
    fps: 30,
    crossfade: 0.24,
    cover: { on: false, lines: ['', ''] },
    littly: '',
    style: defaultStyle(),
    cuts: [],
    selected: 0
  };

  var history = [];
  var mediaCache = new Map();

  /* ---------------- 저장 ---------------- */
  var STORAGE_KEY = 'reels-studio:v1';
  var saveTimer = null;
  function saveState(now) {
    clearTimeout(saveTimer);
    var doSave = function () {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        var el = $('#saveState');
        if (el) {
          el.textContent = '자동 저장됨 · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
        }
      } catch (e) {
        var el2 = $('#saveState');
        if (el2) el2.textContent = '저장 공간 부족';
      }
    };
    if (now) doSave(); else saveTimer = setTimeout(doSave, 500);
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !Array.isArray(obj.cuts)) return null;
      return normalizeState(obj);
    } catch (e) { return null; }
  }
  function normalizeState(obj, keepBlobs) {
    var st = {
      title: obj.title || '새 릴스',
      fps: obj.fps === 24 ? 24 : 30,
      crossfade: typeof obj.crossfade === 'number' ? obj.crossfade : 0.24,
      cover: { on: !!(obj.cover && obj.cover.on), lines: (obj.cover && obj.cover.lines) || ['', ''] },
      littly: obj.littly || '',
      style: deepMerge(defaultStyle(), obj.style || {}),
      cuts: [],
      selected: 0
    };
    (obj.cuts || []).forEach(function (c, i) {
      var media = c.media || demoMedia(i);
      if (media.type === 'file') media = { type: 'none', src: '', name: media.name || '직접 올린 파일' };
      if (!keepBlobs && media.src && media.src.indexOf('blob:') === 0) media = { type: 'none', src: '', name: media.name || '직접 올린 파일' };
      st.cuts.push({
        id: c.id || uid(),
        media: media,
        duration: clamp(parseFloat(c.duration) || 2.8, 0.5, 10),
        motion: c.motion || 'push_in',
        fit: c.fit || 'auto',
        subtitle: Array.isArray(c.subtitle) ? [c.subtitle[0] || '', c.subtitle[1] || ''] : ['', ''],
        narration: c.narration || '',
        mediaStart: Math.max(0, parseFloat(c.mediaStart) || 0),
        style: c.style || {}
      });
    });
    st.selected = clamp(parseInt(obj.selected, 10) || 0, 0, Math.max(0, st.cuts.length - 1));
    return st;
  }

  function snapshot() {
    return JSON.stringify(state);
  }
  function pushHistory(before) {
    history.push(before);
    if (history.length > 40) history.shift();
    var btn = $('#btnUndo');
    if (btn) btn.disabled = history.length === 0;
  }
  function undo() {
    if (!history.length) return;
    var before = history.pop();
    try {
      state = normalizeState(JSON.parse(before), true);
      mediaCache.clear();
      syncAll();
      toast('실행 취소했습니다.');
    } catch (e) { toast('되돌릴 수 없습니다.', 'bad'); }
    var btn = $('#btnUndo');
    if (btn) btn.disabled = history.length === 0;
  }

  /* ---------------- 미디어 ---------------- */
  function mediaKey(m) { return (m.type || '') + '|' + (m.src || ''); }

  function ensureMedia(m) {
    if (!m || !m.src || m.type === 'none') return null;
    var key = mediaKey(m);
    if (mediaCache.has(key)) return mediaCache.get(key);
    var entry;
    if (m.type === 'video') {
      var v = document.createElement('video');
      v.src = m.src; v.muted = true; v.defaultMuted = true; v.playsInline = true;
      v.loop = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
      entry = { kind: 'video', el: v, ready: false, failed: false };
      v.addEventListener('loadeddata', function () {
        entry.ready = true;
        requestRender();
        try { syncInspector(); } catch (e) {}
      });
      v.addEventListener('seeked', function () { if (!player || !player.playing) requestRender(); });
      v.addEventListener('error', function () { entry.failed = true; requestRender(); });
      v.load();
    } else {
      var im = new Image();
      im.crossOrigin = 'anonymous';
      entry = { kind: 'image', el: im, ready: false, failed: false };
      im.onload = function () { entry.ready = true; requestRender(); };
      im.onerror = function () { entry.failed = true; requestRender(); };
      im.src = m.src;
    }
    mediaCache.set(key, entry);
    return entry;
  }

  function validateMedia() {
    state.cuts.forEach(function (c) {
      if (c.media && c.media.src && c.media.src.indexOf('blob:') === 0) {
        var e = ensureMedia(c.media);
        if (e && e.failed) c.media = { type: 'none', src: '', name: c.media.name || '직접 올린 파일' };
      }
    });
    syncAll();
  }

  function drawPlaceholder(ctx, W, H, text) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#1b2130');
    g.addColorStop(1, '#0c0f16');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.font = '600 ' + Math.round(W * 0.034) + 'px ' + FONTS['Pretendard SemiBold'].stack;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text || '미디어 없음', W / 2, H / 2);
  }

  function motionAt(motion, p) {
    switch (motion) {
      case 'push_in': return { zoom: 1 + 0.09 * p, dx: 0, dy: 0 };
      case 'pull_out': return { zoom: 1.09 - 0.09 * p, dx: 0, dy: 0 };
      case 'pan_left': return { zoom: 1.12, dx: (0.5 - p) * 0.11, dy: 0 };
      case 'pan_right': return { zoom: 1.12, dx: (p - 0.5) * 0.11, dy: 0 };
      case 'pan_up': return { zoom: 1.12, dx: 0, dy: (p - 0.5) * 0.11 };
      default: return { zoom: 1, dx: 0, dy: 0 };
    }
  }

  function mediaSize(entry) {
    if (!entry) return null;
    if (entry.kind === 'video') {
      var v = entry.el;
      if (!v.videoWidth) return null;
      return { w: v.videoWidth, h: v.videoHeight, el: v };
    }
    var im = entry.el;
    if (!im.naturalWidth) return null;
    return { w: im.naturalWidth, h: im.naturalHeight, el: im };
  }

  function drawCoverMedia(ctx, src, W, H, zoom, dx, dy, mode) {
    var iw = src.w, ih = src.h;
    var isLandscape = iw / ih > 1.25;
    var effectiveMode = mode === 'auto' ? (isLandscape ? 'blur_fit' : 'cover') : mode;

    if (effectiveMode === 'blur_fit' || effectiveMode === 'contain') {
      // 배경: 흐리게 채우기
      var sc = Math.max(W / iw, H / ih) * 1.18;
      ctx.save();
      try { ctx.filter = 'blur(' + Math.round(W * 0.022) + 'px) brightness(0.62) saturate(1.05)'; } catch (e) {}
      ctx.drawImage(src.el, (W - iw * sc) / 2, (H - ih * sc) / 2, iw * sc, ih * sc);
      ctx.restore();
      // 본체: 원본 비율 유지
      var s2 = Math.min(W / iw, H / ih) * (1 + (zoom - 1) * 0.6);
      var dw2 = iw * s2, dh2 = ih * s2;
      ctx.drawImage(src.el, (W - dw2) / 2 + dx * W, (H - dh2) / 2 + dy * H, dw2, dh2);
      return;
    }

    var s = Math.max(W / iw, H / ih) * zoom;
    var dw = iw * s, dh = ih * s;
    var x = (W - dw) / 2 + dx * W;
    var y = (H - dh) / 2 + dy * H;
    ctx.drawImage(src.el, x, y, dw, dh);
  }

  function effStyle(cut) {
    return deepMerge(state.style, (cut && cut.style) || {});
  }

  function wrapLines(ctx, text, maxW, size) {
    // 자막은 2줄 고정이지만, 한 줄이 너무 길면 자동으로 나눈다
    if (ctx.measureText(text).width <= maxW) return [text];
    var words = String(text).split(' ');
    if (words.length < 2) return [text];
    var best = 1, bestDiff = 1e9;
    for (var i = 1; i < words.length; i++) {
      var a = words.slice(0, i).join(' ');
      var b = words.slice(i).join(' ');
      var diff = Math.abs(ctx.measureText(a).width - ctx.measureText(b).width);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    }
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }

  function drawSubtitle(ctx, lines, style, W, H) {
    lines = (lines || []).filter(function (l) { return String(l || '').trim().length; });
    if (!lines.length) return;
    var scale = W / 1080;
    var size = Math.max(12, style.size * scale);
    var maxW = W * style.maxWidth;

    // 넘치는 줄은 폰트 크기를 줄여 맞춘다
    ctx.font = fontString(style.font, size);
    var widest = 0;
    var expanded = [];
    lines.forEach(function (l) {
      var parts = wrapLines(ctx, l, maxW, size);
      parts.forEach(function (p) { expanded.push(p); });
    });
    if (expanded.length > 3) expanded = expanded.slice(0, 3);
    expanded.forEach(function (l) { widest = Math.max(widest, ctx.measureText(l).width); });
    if (widest > maxW) {
      var ratio = maxW / widest;
      size = Math.max(12, size * ratio);
      ctx.font = fontString(style.font, size);
    }

    var lineH = size * (style.lineHeight || 1.2);
    var blockH = lineH * expanded.length;
    var cy = clamp(style.y, 0.1, 0.95) * H;
    var top = cy - blockH / 2 + lineH / 2;
    var x = style.align === 'left' ? (W - maxW) / 2 : style.align === 'right' ? W - (W - maxW) / 2 : W / 2;
    ctx.textAlign = style.align || 'center';
    ctx.textBaseline = 'middle';

    if (style.box && style.box.on) {
      var padX = size * 0.42, padY = size * 0.24;
      var bx = x - (style.align === 'left' ? 0 : style.align === 'right' ? widest : widest / 2) - padX;
      var bw = widest + padX * 2;
      var bh = blockH + padY * 2 - (lineH - size);
      ctx.save();
      ctx.globalAlpha = style.box.alpha == null ? 0.45 : style.box.alpha;
      ctx.fillStyle = style.box.color || '#000';
      var r = Math.min(style.box.radius || 18, bh / 2) * scale;
      if (ctx.roundRect) {
        ctx.beginPath(); ctx.roundRect(bx, top - lineH / 2 - padY + (lineH - size) / 2, bw, bh, r); ctx.fill();
      } else {
        ctx.fillRect(bx, top - lineH / 2 - padY + (lineH - size) / 2, bw, bh);
      }
      ctx.restore();
    }

    expanded.forEach(function (line, i) {
      var y = top + i * lineH;
      ctx.save();
      if (style.shadow && style.shadow.on) {
        var sc = style.shadow.color || '#000';
        ctx.shadowColor = hexToRgba(sc, style.shadow.alpha == null ? 0.6 : style.shadow.alpha);
        ctx.shadowBlur = (style.shadow.blur || 0) * scale;
        ctx.shadowOffsetX = (style.shadow.dx || 0) * scale;
        ctx.shadowOffsetY = (style.shadow.dy || 0) * scale;
      } else {
        ctx.shadowColor = 'transparent';
      }
      if (style.stroke && style.stroke.on && style.stroke.width > 0) {
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.strokeStyle = style.stroke.color || '#000';
        // 글자 속을 다 덮어 버리지 않도록 폰트 크기 대비 상한을 둔다
        var sw = Math.min(style.stroke.width, size * 0.12);
        ctx.lineWidth = sw * 2;
        ctx.strokeText(line, x, y);
      }
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = style.color || '#fff';
      ctx.fillText(line, x, y);
      ctx.restore();
    });
  }

  function hexToRgba(hex, alpha) {
    var h = String(hex || '#000').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) return 'rgba(0,0,0,' + alpha + ')';
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  function drawCoverTitle(ctx, W, H, played) {
    if (!state.cover.on) return;
    var lines = (state.cover.lines || []).filter(function (l) { return String(l || '').trim(); });
    if (!lines.length) return;
    // 첫 컷 구간 동안만 노출 (0초 훅 + 커버 역할)
    var firstDur = state.cuts[0] ? state.cuts[0].duration : 3;
    if (played > firstDur + 0.35) return;
    var scale = W / 1080;
    var size = Math.round(96 * scale);
    var style = state.style;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = fontString('Pretendard ExtraBold', size);
    lines.forEach(function (line, i) {
      var y = H * 0.30 + i * size * 1.22;
      // 긴 표지 문구는 화면 밖으로 넘어가지 않도록 줄마다 폭에 맞춰 줄인다
      var fs = size;
      ctx.font = fontString('Pretendard ExtraBold', fs);
      var maxW = W * 0.9;
      var textW = ctx.measureText(line).width;
      if (textW > maxW) {
        fs = Math.max(Math.round(size * 0.52), Math.floor(fs * maxW / textW));
        ctx.font = fontString('Pretendard ExtraBold', fs);
      }
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.55)';
      ctx.shadowBlur = 26 * scale;
      ctx.shadowOffsetY = 6 * scale;
      if (style.stroke && style.stroke.on) {
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.lineWidth = 10 * scale * (fs / size);
        ctx.strokeText(line, W / 2, y);
      }
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, W / 2, y);
      ctx.restore();
    });
    ctx.restore();
  }

  function drawCut(ctx, cut, local, W, H, playing) {
    var entry = ensureMedia(cut.media);
    var size = mediaSize(entry);
    var p = clamp(local / Math.max(0.05, cut.duration), 0, 1);
    var mo = motionAt(cut.motion, p);

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    if (!size) {
      var label = cut.media && cut.media.type === 'none'
        ? (cut.media.name || '미디어를 다시 선택하세요') + ' — 이미지·영상 교체'
        : '미디어 불러오는 중…';
      drawPlaceholder(ctx, W, H, label);
      if (entry && entry.kind === 'video' && !playing && entry.ready) {
        var v = entry.el;
        var tgt = Math.min(local, Math.max(0, (v.duration || local) - 0.05));
        if (Math.abs(v.currentTime - tgt) > 0.06) { try { v.currentTime = tgt; } catch (e) {} }
      }
      return;
    }

    if (entry.kind === 'video') {
      var v2 = entry.el;
      if (playing) {
        if (v2.paused) { try { v2.play().catch(function () {}); } catch (e) {} }
        var offset = cut.mediaStart || 0;
        var t2 = v2.duration ? ((local + offset) % v2.duration) : (local + offset);
        if (Math.abs(v2.currentTime - t2) > 0.3) { try { v2.currentTime = t2; } catch (e) {} }
      } else {
        if (!v2.paused) v2.pause();
        var t3 = Math.min(local + (cut.mediaStart || 0), Math.max(0, (v2.duration || local) - 0.04));
        if (Math.abs(v2.currentTime - t3) > 0.06) { try { v2.currentTime = t3; } catch (e) {} }
      }
    }

    drawCoverMedia(ctx, size, W, H, mo.zoom, mo.dx, mo.dy, cut.fit);
  }

  /* ---------------- 렌더 ---------------- */
  var stage = $('#stage');
  var sctx = stage.getContext('2d');
  var rafId = 0;

  function totalDuration() {
    return state.cuts.reduce(function (s, c) { return s + clamp(c.duration, 0.5, 10); }, 0);
  }
  function cutBounds(i) {
    var acc = 0;
    for (var j = 0; j < i; j++) acc += state.cuts[j].duration;
    return [acc, acc + (state.cuts[i] ? state.cuts[i].duration : 0)];
  }
  function activeIndex(t) {
    var acc = 0;
    for (var i = 0; i < state.cuts.length; i++) {
      var d = state.cuts[i].duration;
      if (t < acc + d) return i;
      acc += d;
    }
    return state.cuts.length - 1;
  }

  function drawFrame(targetCtx, time, W, H, playing, showCover) {
    targetCtx.clearRect(0, 0, W, H);
    if (!state.cuts.length) {
      drawPlaceholder(targetCtx, W, H, '컷을 추가해 보세요');
      return;
    }
    var total = totalDuration();
    var t = clamp(time, 0, Math.max(0, total - 0.001));
    var idx = activeIndex(t);
    var cut = state.cuts[idx];
    var start = cutBounds(idx)[0];
    var local = t - start;
    var xf = state.crossfade || 0;

    drawCut(targetCtx, cut, local, W, H, playing);

    // 자막 (현재 컷)
    drawSubtitle(targetCtx, cut.subtitle, effStyle(cut), W, H);

    // 크로스페이드
    if (xf > 0) {
      var remain = cut.duration - local;
      if (remain < xf && idx < state.cuts.length - 1) {
        var next = state.cuts[idx + 1];
        var alpha = 1 - remain / xf;
        targetCtx.save();
        targetCtx.globalAlpha = alpha;
        drawCut(targetCtx, next, Math.max(0, xf - remain), W, H, playing);
        targetCtx.restore();
      }
    }

    // 커버 제목은 다시 위에 (크로스페이드 뒤 묻히지 않게)
    if (showCover !== false) drawCoverTitle(targetCtx, W, H, t);
  }

  function drawStage() {
    drawFrame(sctx, player.time, stage.width, stage.height, player.playing, true);
  }

  function requestRender() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(function () {
      drawStage();
      updateTransport();
    });
  }

  /* ---------------- 플레이어 ---------------- */
  var player = { time: 0, playing: false, last: 0, loop: false, raf: 0 };

  function play() {
    if (!state.cuts.length) return;
    if (player.time >= totalDuration() - 0.02) player.time = 0;
    player.playing = true;
    player.last = performance.now();
    setPlayIcon(true);
    player.raf = requestAnimationFrame(loop);
  }
  function pause() {
    player.playing = false;
    cancelAnimationFrame(player.raf);
    setPlayIcon(false);
    drawStage();
    updateTransport();
  }
  function togglePlay() { player.playing ? pause() : play(); }

  function loop(ts) {
    if (!player.playing) return;
    var dt = Math.min(0.12, (ts - player.last) / 1000);
    player.last = ts;
    player.time += dt;
    var total = totalDuration();
    if (player.time >= total) {
      if (player.loop) { player.time = 0; }
      else { player.time = total; pause(); return; }
    }
    drawStage();
    updateTransport();
    player.raf = requestAnimationFrame(loop);
  }

  function setPlayIcon(isPlaying) {
    var b = $('#btnPlay');
    var ip = $('.i-play', b), ipa = $('.i-pause', b);
    if (!ip || !ipa) return;
    ip.hidden = isPlaying;
    ipa.hidden = !isPlaying;
    b.setAttribute('aria-label', isPlaying ? '일시정지' : '재생');
  }

  function seekTo(t) {
    player.time = clamp(t, 0, Math.max(0, totalDuration()));
    drawStage();
    updateTransport();
  }

  function updateTransport() {
    var total = totalDuration() || 0.001;
    $('#timeLabel').textContent = fmtTime(player.time);
    $('#durLabel').textContent = fmtTime(totalDuration());
    var seek = $('#seek');
    seek.value = String(Math.round((player.time / total) * 1000));
    var ph = $('#playhead');
    ph.style.left = (player.time / total * 100) + '%';
  }

  /* ---------------- 타임라인 ---------------- */
  function renderTimeline() {
    var tl = $('#timeline');
    var scroll = tl.scrollLeft;
    tl.innerHTML = '';
    state.cuts.forEach(function (cut, i) {
      var card = document.createElement('div');
      card.className = 'cut-card' + (i === state.selected ? ' is-sel' : '');
      card.draggable = true;
      card.dataset.index = String(i);
      var thumb = '';
      if (cut.media && cut.media.src && cut.media.type === 'video') {
        thumb = '<video src="' + esc(cut.media.src) + '#t=0.1" muted playsinline preload="metadata"></video>';
      } else if (cut.media && cut.media.src) {
        thumb = '<img src="' + esc(cut.media.src) + '" alt="">';
      } else {
        thumb = '<div class="ph">미디어<br>다시 선택</div>';
      }
      var sub = (cut.subtitle || []).filter(Boolean).join(' / ');
      card.innerHTML =
        '<div class="cut-thumb">' + thumb +
        '<span class="cut-no">' + (i + 1) + '</span>' +
        '<span class="cut-dur">' + cut.duration.toFixed(1) + 's</span></div>' +
        '<div class="cut-sub">' + (sub ? esc(sub) : '자막 없음') + '</div>';
      card.addEventListener('click', function () {
        selectCut(i);
      });
      card.addEventListener('dragstart', function (e) {
        e.dataTransfer.setData('text/plain', String(i));
        e.dataTransfer.effectAllowed = 'move';
      });
      card.addEventListener('dragover', function (e) { e.preventDefault(); card.classList.add('is-drop'); });
      card.addEventListener('dragleave', function () { card.classList.remove('is-drop'); });
      card.addEventListener('drop', function (e) {
        e.preventDefault();
        card.classList.remove('is-drop');
        var from = parseInt(e.dataTransfer.getData('text/plain'), 10);
        if (!isNaN(from) && from !== i) moveCut(from, i);
      });
      tl.appendChild(card);
    });
    var add = document.createElement('button');
    add.className = 'add-card';
    add.type = 'button';
    add.title = '컷 추가';
    add.textContent = '+';
    add.addEventListener('click', function () { addCut(); });
    tl.appendChild(add);
    tl.scrollLeft = scroll;
    $('#cutCount').textContent = state.cuts.length + '컷';
    $('#stageEmpty').hidden = state.cuts.length > 0;
    renderRuler();
  }

  function renderRuler() {
    var ticks = $('#rulerTicks');
    var total = totalDuration();
    ticks.innerHTML = '';
    var n = Math.max(1, Math.ceil(total));
    if (n > 30) n = 30;
    for (var i = 0; i <= n; i++) {
      var s = document.createElement('span');
      s.textContent = i + 's';
      ticks.appendChild(s);
    }
  }

  function selectCut(i) {
    state.selected = clamp(i, 0, state.cuts.length - 1);
    var b = cutBounds(state.selected);
    if (player.time < b[0] || player.time >= b[1]) seekTo(b[0] + 0.01);
    renderTimeline();
    syncInspector();
    saveState();
  }

  function moveCut(from, to) {
    if (from === to || from < 0 || to < 0 || from >= state.cuts.length) return;
    pushHistory(snapshot());
    var c = state.cuts.splice(from, 1)[0];
    state.cuts.splice(to, 0, c);
    state.selected = to;
    syncAll();
    toast('컷 순서를 바꿨습니다.');
  }

  function addCut(at, opts) {
    pushHistory(snapshot());
    var idx = (at == null) ? state.cuts.length : clamp(at, 0, state.cuts.length);
    var c = newCut(Object.assign({ demoIndex: idx % DEMO_IMAGES.length }, opts || {}));
    state.cuts.splice(idx, 0, c);
    state.selected = idx;
    if (!totalDuration()) player.time = 0;
    syncAll();
    saveState(true);
  }

  function removeCut(i) {
    if (state.cuts.length <= 1) { toast('컷은 최소 1개가 필요합니다.', 'warn'); return; }
    pushHistory(snapshot());
    state.cuts.splice(i, 1);
    state.selected = clamp(i, 0, state.cuts.length - 1);
    syncAll();
    saveState(true);
  }

  function duplicateCut(i) {
    pushHistory(snapshot());
    var src = state.cuts[i];
    if (!src) return;
    var copy = JSON.parse(JSON.stringify(src));
    copy.id = uid();
    state.cuts.splice(i + 1, 0, copy);
    state.selected = i + 1;
    syncAll();
    saveState(true);
  }

  /* ---------------- 인스펙터 ---------------- */
  var INSPECT_IDS = ['sub1', 'sub2', 'narration', 'durRange', 'durOut', 'motionSel', 'fitSel',
    'fontSel', 'sizeRange', 'sizeOut', 'colorPick', 'colorOut', 'strokeOn', 'strokeW', 'strokeWOut',
    'strokeColor', 'shadowOn', 'shadowBlur', 'shadowBlurOut', 'shadowDy', 'shadowDOut', 'shadowColor',
    'shadowAlpha', 'boxOn', 'boxColor', 'boxAlpha', 'boxAlphaOut', 'yRange', 'yOut',
    'projTitle', 'fpsSel', 'xfadeSel', 'coverOn', 'cover1', 'cover2', 'littly', 'mediaName', 'mediaThumb'];

  function setValue(id, v) {
    var el = $('#' + id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v;
  }

  var syncing = false;
  function syncInspector() {
    syncing = true;
    var cut = state.cuts[state.selected];
    var st = effStyle(cut);
    var n = state.cuts.length || 1;

    $('#cutTitle').textContent = state.cuts.length ? '컷 ' + (state.selected + 1) + ' / ' + n : '컷 없음';
    if (cut) {
      var b = cutBounds(state.selected);
      $('#cutRange').textContent = fmtTime(b[0]) + ' – ' + fmtTime(b[1]) + ' · ' + cut.duration.toFixed(1) + '초';
      setValue('sub1', cut.subtitle[0] || '');
      setValue('sub2', cut.subtitle[1] || '');
      setValue('narration', cut.narration || '');
      setValue('durRange', cut.duration);
      $('#durOut').textContent = cut.duration.toFixed(1) + '초';
      var vStartRow = $('#videoStartRow');
      var vEntry = cut.media && cut.media.type === 'video' ? ensureMedia(cut.media) : null;
      var vDur = vEntry && vEntry.el && vEntry.el.duration ? vEntry.el.duration : 0;
      vStartRow.hidden = !(cut.media && cut.media.type === 'video');
      if (!vStartRow.hidden) {
        $('#videoStart').max = String(Math.max(0, (vDur ? vDur - cut.duration : 30)).toFixed(1));
        setValue('videoStart', clamp(cut.mediaStart || 0, 0, parseFloat($('#videoStart').max) || 30));
        $('#videoStartOut').textContent = (cut.mediaStart || 0).toFixed(1) + '초';
      }
      setValue('motionSel', cut.motion);
      setValue('fitSel', cut.fit);
      $('#mediaName').textContent = cut.media.type === 'demo'
        ? '데모 이미지 · ' + (cut.media.label || cut.media.name)
        : cut.media.type === 'none' ? '미디어 다시 선택 필요'
        : (cut.media.name || '내 파일');
      var thumb = $('#mediaThumb');
      if (cut.media.src && cut.media.type !== 'video') {
        thumb.innerHTML = '<img src="' + esc(cut.media.src) + '" alt="">';
      } else if (cut.media.type === 'video' && cut.media.src) {
        thumb.innerHTML = '<video src="' + esc(cut.media.src) + '#t=0.1" muted playsinline preload="metadata"></video>';
      } else {
        thumb.innerHTML = '<span>없음</span>';
      }
    }

    var scope = $('#styleScope').value;
    var src = scope === 'cut' && cut ? deepMerge(state.style, cut.style || {}) : state.style;
    setValue('fontSel', src.font);
    setValue('sizeRange', src.size);
    $('#sizeOut').textContent = Math.round(src.size) + 'px';
    setValue('colorPick', src.color);
    $('#colorOut').textContent = src.color;
    setValue('strokeOn', src.stroke.on);
    setValue('strokeW', src.stroke.width);
    $('#strokeWOut').textContent = Math.round(src.stroke.width) + 'px';
    setValue('strokeColor', src.stroke.color);
    setValue('shadowOn', src.shadow.on);
    setValue('shadowBlur', src.shadow.blur);
    $('#shadowBlurOut').textContent = Math.round(src.shadow.blur);
    setValue('shadowDy', src.shadow.dy);
    $('#shadowDOut').textContent = Math.round(src.shadow.dy);
    setValue('shadowColor', src.shadow.color);
    setValue('shadowAlpha', Math.round((src.shadow.alpha == null ? 0.6 : src.shadow.alpha) * 100));
    setValue('boxOn', src.box.on);
    setValue('boxColor', src.box.color);
    setValue('boxAlpha', Math.round((src.box.alpha == null ? 0.45 : src.box.alpha) * 100));
    $('#boxAlphaOut').textContent = Math.round((src.box.alpha == null ? 0.45 : src.box.alpha) * 100) + '%';
    $('#boxControls').hidden = !src.box.on;
    setValue('yRange', Math.round(src.y * 100));
    $('#yOut').textContent = Math.round(src.y * 100) + '%';
    $$('#alignSeg button').forEach(function (b2) {
      b2.classList.toggle('is-active', b2.dataset.align === src.align);
    });

    setValue('projTitle', state.title);
    setValue('fpsSel', state.fps);
    setValue('xfadeSel', state.crossfade);
    setValue('coverOn', state.cover.on);
    setValue('cover1', state.cover.lines[0] || '');
    setValue('cover2', state.cover.lines[1] || '');
    setValue('littly', state.littly || '');
    $('#coverControls').hidden = !state.cover.on;
    syncing = false;
  }

  function setCutStyleOverride(i, patch) {
    var cut = state.cuts[i];
    if (!cut) return;
    cut.style = deepMerge(cut.style || {}, patch);
  }

  function setStyle(patch) {
    var scope = $('#styleScope').value;
    if (scope === 'cut' && state.cuts[state.selected]) {
      setCutStyleOverride(state.selected, patch);
    } else {
      state.style = deepMerge(state.style, patch);
      // 전체 적용 시 같은 항목의 컷별 덮어쓰기는 지운다(눈에 안 보이는 예외 방지)
      state.cuts.forEach(function (c) {
        if (!c.style) return;
        Object.keys(patch).forEach(function (k) {
          if (patch[k] && typeof patch[k] === 'object') {
            if (c.style[k]) Object.keys(patch[k]).forEach(function (k2) { delete c.style[k]; });
          } else {
            delete c.style[k];
          }
        });
      });
    }
    requestRender();
    saveState();
  }

  function applyStyleOp(op) {
    var indices = op.target ? op.target.indices.slice() : state.cuts.map(function (_, i) { return i; });
    indices = indices.filter(function (i) { return state.cuts[i]; });
    if (!indices.length) return;

    if (op.patch.yDelta !== undefined) {
      indices.forEach(function (i) {
        var cur = effStyle(state.cuts[i]).y;
        setCutStyleOverride(i, { y: clamp(cur + op.patch.yDelta, 0.3, 0.95) });
      });
      return;
    }
    if (op.patch.fontWeight === 'heavier') {
      indices.forEach(function (i) {
        var s = effStyle(state.cuts[i]);
        var w = s.stroke.on ? Math.min(24, s.stroke.width + 2) : 4;
        setCutStyleOverride(i, { stroke: { on: true, width: w } });
      });
      return;
    }
    var isAll = indices.length === state.cuts.length;
    if (isAll) {
      state.style = deepMerge(state.style, op.patch);
      state.cuts.forEach(function (c) {
        if (!c.style) return;
        Object.keys(op.patch).forEach(function (k) { delete c.style[k]; });
      });
    } else {
      indices.forEach(function (i) { setCutStyleOverride(i, op.patch); });
    }
  }

  function bindInspector() {
    var mark = function () { saveState(); requestRender(); };

    $('#sub1').addEventListener('input', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].subtitle[0] = this.value;
      mark(); renderTimeline();
    });
    $('#sub2').addEventListener('input', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].subtitle[1] = this.value;
      mark(); renderTimeline();
    });
    $('#narration').addEventListener('input', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].narration = this.value;
      mark();
    });
    $('#durRange').addEventListener('input', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].duration = clamp(parseFloat(this.value), 0.5, 10);
      $('#durOut').textContent = state.cuts[state.selected].duration.toFixed(1) + '초';
      var b = cutBounds(state.selected);
      $('#cutRange').textContent = fmtTime(b[0]) + ' – ' + fmtTime(b[1]) + ' · ' + state.cuts[state.selected].duration.toFixed(1) + '초';
      mark(); renderTimeline();
    });
    $('#videoStart').addEventListener('input', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].mediaStart = parseFloat(this.value) || 0;
      $('#videoStartOut').textContent = (parseFloat(this.value) || 0).toFixed(1) + '초';
      mark();
    });
    $('#motionSel').addEventListener('change', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].motion = this.value; mark();
    });
    $('#fitSel').addEventListener('change', function () {
      if (!state.cuts[state.selected]) return;
      state.cuts[state.selected].fit = this.value; mark();
    });

    $('#styleScope').addEventListener('change', syncInspector);

    $('#fontSel').addEventListener('change', function () {
      setStyle({ font: this.value });
      if (document.fonts && document.fonts.load) document.fonts.load(fontString(this.value, 80), '가나다').then(requestRender);
      syncInspector();
    });
    $('#sizeRange').addEventListener('input', function () {
      $('#sizeOut').textContent = this.value + 'px';
      setStyle({ size: parseInt(this.value, 10) });
    });
    $('#colorPick').addEventListener('input', function () {
      $('#colorOut').textContent = this.value;
      setStyle({ color: this.value });
    });
    $('#strokeOn').addEventListener('change', function () {
      setStyle({ stroke: { on: this.checked } }); syncInspector();
    });
    $('#strokeW').addEventListener('input', function () {
      $('#strokeWOut').textContent = this.value + 'px';
      setStyle({ stroke: { on: parseInt(this.value, 10) > 0, width: parseInt(this.value, 10) } });
    });
    $('#strokeColor').addEventListener('input', function () { setStyle({ stroke: { color: this.value } }); });
    $('#shadowOn').addEventListener('change', function () { setStyle({ shadow: { on: this.checked } }); });
    $('#shadowBlur').addEventListener('input', function () {
      $('#shadowBlurOut').textContent = this.value;
      setStyle({ shadow: { blur: parseInt(this.value, 10) } });
    });
    $('#shadowDy').addEventListener('input', function () {
      $('#shadowDOut').textContent = this.value;
      setStyle({ shadow: { dy: parseInt(this.value, 10) } });
    });
    $('#shadowColor').addEventListener('input', function () { setStyle({ shadow: { color: this.value } }); });
    $('#shadowAlpha').addEventListener('input', function () { setStyle({ shadow: { alpha: parseInt(this.value, 10) / 100 } }); });
    $('#boxOn').addEventListener('change', function () {
      setStyle({ box: { on: this.checked } }); syncInspector();
    });
    $('#boxColor').addEventListener('input', function () { setStyle({ box: { color: this.value } }); });
    $('#boxAlpha').addEventListener('input', function () {
      $('#boxAlphaOut').textContent = this.value + '%';
      setStyle({ box: { alpha: parseInt(this.value, 10) / 100 } });
    });
    $('#yRange').addEventListener('input', function () {
      $('#yOut').textContent = this.value + '%';
      setStyle({ y: parseInt(this.value, 10) / 100 });
    });
    $$('#alignSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#alignSeg button').forEach(function (x) { x.classList.remove('is-active'); });
        b.classList.add('is-active');
        setStyle({ align: b.dataset.align });
        syncInspector();
      });
    });

    $('#btnResetStyle').addEventListener('click', function () {
      if (!state.cuts[state.selected]) return;
      pushHistory(snapshot());
      state.cuts[state.selected].style = {};
      syncAll();
      toast('이 컷의 스타일을 기본값으로 되돌렸습니다.');
    });

    $('#projTitle').addEventListener('input', function () {
      state.title = this.value; saveState();
    });
    $('#fpsSel').addEventListener('change', function () { state.fps = parseInt(this.value, 10); saveState(); });
    $('#xfadeSel').addEventListener('change', function () { state.crossfade = parseFloat(this.value); saveState(); });
    $('#coverOn').addEventListener('change', function () {
      state.cover.on = this.checked; $('#coverControls').hidden = !this.checked; saveState(); requestRender();
    });
    $('#cover1').addEventListener('input', function () { state.cover.lines[0] = this.value; saveState(); requestRender(); });
    $('#cover2').addEventListener('input', function () { state.cover.lines[1] = this.value; saveState(); requestRender(); });
    $('#littly').addEventListener('input', function () {
      state.littly = this.value;
      saveState();
    });

    $('#btnMoveLeft').addEventListener('click', function () {
      if (state.selected > 0) moveCut(state.selected, state.selected - 1);
    });
    $('#btnMoveRight').addEventListener('click', function () {
      if (state.selected < state.cuts.length - 1) moveCut(state.selected, state.selected + 1);
    });
    $('#btnDupCut').addEventListener('click', function () { duplicateCut(state.selected); });
    $('#btnDelCut').addEventListener('click', function () { removeCut(state.selected); });
    $('#btnPrevCut').addEventListener('click', function () { selectCut(state.selected - 1); });
    $('#btnNextCut').addEventListener('click', function () { selectCut(state.selected + 1); });

    $('#fileInput').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f || !state.cuts[state.selected]) return;
      var isVideo = /^video\//.test(f.type);
      var isImage = /^image\//.test(f.type);
      if (!isVideo && !isImage) { toast('이미지 또는 영상 파일만 넣을 수 있습니다.', 'warn'); return; }
      if (f.size > 400 * 1024 * 1024) { toast('400MB 이하 파일을 권장합니다.', 'warn'); }
      pushHistory(snapshot());
      var url = URL.createObjectURL(f);
      var cut = state.cuts[state.selected];
      if (cut.media && cut.media.src && cut.media.src.indexOf('blob:') === 0) { try { URL.revokeObjectURL(cut.media.src); } catch (e) {} }
      cut.media = { type: isVideo ? 'video' : 'image', src: url, name: f.name };
      ensureMedia(cut.media);
      syncAll();
      toast(isVideo ? '영상 클립을 넣었습니다. 컷 길이만큼 재생됩니다.' : '이미지를 넣었습니다.');
    });

    $('#btnAddCut').addEventListener('click', function () { addCut(); });
    $('#btnEmptyAdd').addEventListener('click', function () { addCut(); });
    $('#btnPreset').addEventListener('click', function () { openPresetMenu(); });

    $('#btnPlay').addEventListener('click', togglePlay);
    $('#btnLoop').addEventListener('click', function () {
      player.loop = !player.loop;
      this.classList.toggle('is-on', player.loop);
      toast(player.loop ? '반복 재생 켜짐' : '반복 재생 꺼짐');
    });
    $('#btnGuides').addEventListener('click', function () {
      var g = $('#guides');
      g.hidden = !g.hidden;
      this.classList.toggle('is-on', !g.hidden);
    });
    $('#seek').addEventListener('input', function () {
      pause();
      seekTo((parseInt(this.value, 10) / 1000) * totalDuration());
    });
    $('#btnUndo').addEventListener('click', undo);
  }

  /* ---------------- 데모 프리셋 ---------------- */
  function loadPreset(preset) {
    pushHistory(snapshot());
    state.title = preset.title;
    state.cover = JSON.parse(JSON.stringify(preset.cover || { on: false, lines: ['', ''] }));
    state.cuts = preset.cuts.map(function (c, i) {
      return newCut({
        media: demoMedia(i),
        duration: c.duration,
        motion: c.motion,
        subtitle: c.subtitle.slice(),
        narration: c.narration,
        demoIndex: i
      });
    });
    state.selected = 0;
    player.time = 0;
    syncAll();
    saveState(true);
    toast('데모 프리셋을 불러왔습니다. 이미지를 내 파일로 바꿔 보세요.');
  }

  function openPresetMenu() {
    $('#presetModal').hidden = false;
  }

  function bindPresetMenu() {
    $$('#presetModal .preset-item').forEach(function (b) {
      b.addEventListener('click', function () {
        $('#presetModal').hidden = true;
        var p = b.dataset.p;
        if (p === 'travel') loadPreset(PRESET_TRAVEL);
        else if (p === 'review') loadPreset(PRESET_REVIEW);
        else {
          pushHistory(snapshot());
          state.cuts = [newCut({ demoIndex: 0 })];
          state.cover = { on: false, lines: ['', ''] };
          state.title = '새 릴스';
          state.selected = 0;
          player.time = 0;
          syncAll(); saveState(true);
          toast('빈 프로젝트로 시작합니다.');
        }
      });
    });
  }

  /* ---------------- 자연어 편집 ---------------- */
  function logCommand(said, ok, message) {
    var log = $('#cmdLog');
    var li = document.createElement('li');
    li.innerHTML = '<span class="' + (ok ? 'ok' : 'bad') + '">' + (ok ? '✓' : '!') + '</span>' +
      '<div><span class="cmd-echo">“' + esc(said) + '”</span><br>' + esc(message) + '</div>';
    log.insertBefore(li, log.firstChild);
    while (log.children.length > 12) log.removeChild(log.lastChild);
  }

  function applyOps(ops) {
    var before = snapshot();
    var changed = false;
    var removeIndices = [];
    ops.forEach(function (op) {
      if (op.type === 'noop') { /* 안내만 */ }
      else if (op.type === 'style') { applyStyleOp(op); changed = true; }
      else if (op.type === 'cut') {
        var inds = op.target ? op.target.indices : state.cuts.map(function (_, i) { return i; });
        inds.forEach(function (i) {
          var c = state.cuts[i];
          if (!c) return;
          if (op.patch.duration !== undefined) c.duration = clamp(op.patch.duration, 0.5, 10);
          if (op.patch.durationDelta !== undefined) c.duration = clamp(round1(c.duration + op.patch.durationDelta), 0.5, 10);
        });
        changed = true;
      } else if (op.type === 'text') {
        var ti = op.target ? op.target.indices : [state.selected];
        ti.forEach(function (i) {
          var c = state.cuts[i];
          if (!c) return;
          var text = String(op.text || '').trim();
          if (!text) c.subtitle = ['', ''];
          else if (text.indexOf('\n') !== -1) c.subtitle = text.split('\n').slice(0, 2);
          else if (text.length > 18) c.subtitle = window.BenchmarkEngine.splitTwoLines(text, 16);
          else c.subtitle = [text, ''];
        });
        changed = true;
      } else if (op.type === 'remove') {
        op.target.indices.forEach(function (i) { if (removeIndices.indexOf(i) === -1) removeIndices.push(i); });
        changed = true;
      } else if (op.type === 'duplicate') {
        var srcCut = state.cuts[op.index];
        if (srcCut) {
          var cp = JSON.parse(JSON.stringify(srcCut));
          cp.id = uid();
          state.cuts.splice(op.index + 1, 0, cp);
          state.selected = op.index + 1;
          changed = true;
        }
      } else if (op.type === 'add') {
        var atIdx = clamp(op.at == null ? state.cuts.length : op.at, 0, state.cuts.length);
        state.cuts.splice(atIdx, 0, newCut({ demoIndex: atIdx % DEMO_IMAGES.length }));
        state.selected = atIdx;
        changed = true;
      } else if (op.type === 'move') {
        var c = state.cuts.splice(op.from, 1)[0];
        state.cuts.splice(op.to, 0, c);
        state.selected = op.to;
        changed = true;
      }
    });

    if (removeIndices.length) {
      removeIndices.sort(function (a, b) { return b - a; }).forEach(function (i) {
        if (state.cuts.length > 1 && state.cuts[i]) state.cuts.splice(i, 1);
      });
      state.selected = clamp(state.selected, 0, state.cuts.length - 1);
    }

    if (changed) {
      pushHistory(before);
      syncAll();
      saveState(true);
    }
    return changed;
  }

  function runCommand(text) {
    var result = window.ReelsNLP.parse(text, state);
    if (!result.ok) {
      logCommand(text, false, result.message);
      toast(result.message, 'warn');
      return;
    }
    applyOps(result.ops);
    logCommand(text, true, result.ops.map(function (o) { return o.desc; }).join(' · '));
    toast(result.ops.length + '개 항목을 바꿨습니다.');
  }

  function bindCommandBar() {
    $('#cmdForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var v = $('#cmdInput').value.trim();
      if (!v) return;
      runCommand(v);
      $('#cmdInput').value = '';
    });
    $$('#cmdExamples .ex-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        $('#cmdInput').value = b.textContent;
        $('#cmdInput').focus();
      });
    });
    logCommand('준비 완료', true, '예시를 눌러 명령을 넣거나 직접 입력해 보세요. 실행은 Enter.');
  }

  /* ---------------- JSON (v3.0) ---------------- */
  function toV3() {
    var avg = state.cuts.length
      ? round1(state.cuts.reduce(function (s, c) { return s + c.duration; }, 0) / state.cuts.length)
      : 2.8;
    var cuts = state.cuts.map(function (c) {
      var s = effStyle(c);
      var o = {
        image: c.media && c.media.name ? c.media.name : '',
        subtitle: (c.subtitle || []).filter(function (x) { return String(x || '').trim(); }),
        narration: c.narration || '',
        duration: round1(c.duration),
        motion: c.motion
      };
      if (c.fit && c.fit !== 'auto') o.landscape_mode = c.fit === 'contain' ? 'blur_fit' : c.fit;
      if (Math.abs(s.y - state.style.y) > 0.001) o.caption_y = round1(s.y * 1000) / 1000;
      if (Math.round(s.size) !== Math.round(state.style.size)) o.caption_size = Math.round(s.size);
      return o;
    });

    var cover = (state.cover.lines || []).filter(function (l) { return String(l || '').trim(); });
    var meta = {
      title: state.title || '릴스',
      cover_title: state.cover.on ? cover : [],
      cover_title_colors: cover.map(function () { return 'white'; }),
      littly_number: state.littly || '',
      cut_duration: avg,
      crossfade: state.crossfade,
      fps: state.fps,
      badge: '',
      ai_tag: false,
      ad_tag: false,
      bgm: true,
      tts_rate: '+12%',
      tts_voice: 'ko-KR-SunHiNeural',
      tts_pitch: '+0Hz',
      landscape_mode: 'pan',
      body_caption_pct: round1(state.style.size / 1920 * 1000) / 1000,
      body_caption_y: state.style.y,
      scrim_strength: 0.85,
      hq: 'auto',
      caption_scrim: true
    };

    return {
      preset: 'travel_reels',
      meta: meta,
      cuts: cuts,
      post_caption: '',
      thread: state.cuts.map(function (c) { return c.narration || (c.subtitle || []).filter(Boolean).join(' '); }).filter(Boolean).join('\n'),
      _web_editor: {
        version: 1,
        generator: 'reels-web-editor',
        exportedAt: new Date().toISOString(),
        state: JSON.parse(JSON.stringify(state))
      }
    };
  }

  function exportJson() {
    if (!state.cuts.length) { toast('내보낼 컷이 없습니다.', 'warn'); return; }
    var data = toV3();
    var blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    downloadBlob(blob, safeName(state.title) + '_v3.json');
    toast('moagool_reels_maker v3.0 JSON으로 저장했습니다.');
  }

  function importJson(text, filename) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { toast('JSON 형식이 아닙니다.', 'bad'); return; }
    if (!obj || !Array.isArray(obj.cuts)) { toast('cuts 배열이 있는 JSON만 읽을 수 있습니다.', 'warn'); return; }

    pushHistory(snapshot());

    // 우리 편집기에서 내보낸 파일이면 상태 그대로 복원
    if (obj._web_editor && obj._web_editor.state && Array.isArray(obj._web_editor.state.cuts)) {
      state = normalizeState(obj._web_editor.state);
      mediaCache.clear();
      syncAll();
      saveState(true);
      toast('편집기 프로젝트를 불러왔습니다 (' + state.cuts.length + '컷)');
      return;
    }

    // v3.0 스키마 읽기
    var meta = obj.meta || {};
    var st = {
      title: meta.title || (filename || '불러온 프로젝트').replace(/\.json$/i, ''),
      fps: meta.fps === 24 ? 24 : 30,
      crossfade: typeof meta.crossfade === 'number' ? meta.crossfade : 0.24,
      cover: {
        on: Array.isArray(meta.cover_title) && meta.cover_title.filter(Boolean).length > 0,
        lines: [meta.cover_title && meta.cover_title[0] || '', meta.cover_title && meta.cover_title[1] || '']
      },
      littly: meta.littly_number ? String(meta.littly_number) : '',
      style: deepMerge(defaultStyle(), {
        y: typeof meta.body_caption_y === 'number' ? meta.body_caption_y : 0.76,
        size: meta.body_caption_pct ? Math.round(meta.body_caption_pct * 1920) : 74
      }),
      cuts: [],
      selected: 0
    };

    obj.cuts.forEach(function (c, i) {
      var name = c.image || c.img || '';
      var demo = DEMO_IMAGES.filter(function (d) { return d.name === name; })[0];
      var media;
      if (demo) media = { type: 'demo', src: DEMO_PATH + demo.name, name: demo.name, label: demo.label };
      else if (/^https?:/i.test(name)) media = { type: 'image', src: name, name: name.split('/').pop() };
      else media = { type: 'none', src: '', name: name || '이미지 없음' };
      var sub = c.subtitle || c.caption || [];
      if (typeof sub === 'string') sub = [sub, ''];
      var cut = {
        id: uid(),
        media: media,
        duration: clamp(parseFloat(c.duration) || 2.8, 0.5, 10),
        motion: c.motion || 'push_in',
        fit: c.landscape_mode === 'blur_fit' ? 'blur_fit' : c.landscape_mode === 'crop' ? 'cover' : 'auto',
        subtitle: [sub[0] || '', sub[1] || ''],
        narration: c.narration || '',
        mediaStart: 0,
        style: {}
      };
      if (typeof c.caption_y === 'number') cut.style.y = c.caption_y;
      if (typeof c.caption_size === 'number') cut.style.size = c.caption_size;
      st.cuts.push(cut);
    });

    if (!st.cuts.length) { toast('컷이 비어 있는 JSON입니다.', 'warn'); return; }
    state = st;
    mediaCache.clear();
    syncAll();
    saveState(true);
    var missing = st.cuts.filter(function (c) { return c.media.type === 'none'; }).length;
    toast('v3.0 스키마로 ' + st.cuts.length + '컷을 불러왔습니다.' + (missing ? ' 이미지 ' + missing + '개는 직접 선택해 주세요.' : ''));
  }

  /* ---------------- 영상 내보내기 ---------------- */
  var EXPORT_CANDIDATES = [
    { type: 'video/mp4;codecs=avc1.42E01E', label: 'MP4 · H.264', ext: 'mp4' },
    { type: 'video/mp4;codecs=avc1', label: 'MP4 · H.264', ext: 'mp4' },
    { type: 'video/mp4', label: 'MP4', ext: 'mp4' },
    { type: 'video/webm;codecs=vp9', label: 'WebM · VP9', ext: 'webm' },
    { type: 'video/webm;codecs=vp8', label: 'WebM · VP8', ext: 'webm' },
    { type: 'video/webm', label: 'WebM', ext: 'webm' }
  ];
  var exportJob = null;

  function supportedFormats() {
    if (typeof MediaRecorder === 'undefined') return [];
    return EXPORT_CANDIDATES.filter(function (c) {
      try { return MediaRecorder.isTypeSupported(c.type); } catch (e) { return false; }
    });
  }

  function prepareExportModal() {
    var sel = $('#expFormat');
    var list = supportedFormats();
    sel.innerHTML = '';
    var auto = document.createElement('option');
    auto.value = 'auto';
    auto.textContent = list.length ? '자동 (' + list[0].label + ')' : '지원 형식 없음';
    sel.appendChild(auto);
    var seen = {};
    list.forEach(function (f) {
      if (seen[f.type]) return;
      seen[f.type] = 1;
      var o = document.createElement('option');
      o.value = f.type;
      o.textContent = f.label;
      sel.appendChild(o);
    });
    var line = $('#codecSupport');
    if (!list.length) {
      line.textContent = '이 브라우저는 MediaRecorder 영상 녹화를 지원하지 않습니다. Chrome/Edge 최신 버전 또는 Android Chrome에서 열어 주세요. (JSON 내보내기로 PC 렌더는 가능합니다.)';
    } else {
      var hasMp4 = list.some(function (f) { return f.ext === 'mp4'; });
      line.textContent = hasMp4
        ? '이 브라우저는 MP4(H.264) 녹화를 지원합니다. 파일은 소리 없는 영상입니다 — 음성·BGM은 v3.0 JSON으로 PC 렌더에서 붙이세요.'
        : '이 브라우저는 MP4 대신 WebM으로 녹화합니다. 인스타그램·유튜브 업로드는 WebM도 대부분 인식되지만, MP4가 필요하면 Chrome 최신 버전이나 PC에서 다시 내보내세요.';
    }
    $('#expRes').value = '1080';
    $('#expFps').value = String(state.fps);
    $('#exportProgress').hidden = true;
    $('#exportResult').hidden = true;
    $('#btnExpStart').disabled = !list.length;
  }

  function startExport() {
    if (!state.cuts.length) { toast('컷이 없습니다.', 'warn'); return; }
    var list = supportedFormats();
    if (!list.length) { toast('이 브라우저는 녹화를 지원하지 않습니다.', 'bad'); return; }

    var res = $('#expRes').value === '720' ? 720 : 1080;
    var W = res, H = Math.round(res * 16 / 9);
    var fps = parseInt($('#expFps').value, 10) || 30;
    var quality = $('#expBitrate').value;
    var chosen = $('#expFormat').value;
    var fmt = chosen !== 'auto' ? (list.filter(function (f) { return f.type === chosen; })[0] || list[0]) : list[0];

    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    var stream = null, manualFrames = false, track = null;
    try {
      stream = canvas.captureStream(0);
      track = stream.getVideoTracks()[0];
      manualFrames = !!(track && typeof track.requestFrame === 'function');
      if (!manualFrames) stream = canvas.captureStream(fps);
    } catch (e) {
      try { stream = canvas.captureStream(fps); } catch (e2) { toast('캔버스 녹화를 시작할 수 없습니다: ' + e2.message, 'bad'); return; }
    }

    var bitrate = (quality === 'high' ? (res === 1080 ? 16e6 : 9e6) : (res === 1080 ? 9e6 : 5e6));
    var recorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: fmt.type, videoBitsPerSecond: bitrate });
    } catch (e) {
      try { recorder = new MediaRecorder(stream, { videoBitsPerSecond: bitrate }); fmt = list[0]; }
      catch (e2) { toast('녹화기를 시작할 수 없습니다: ' + e2.message, 'bad'); return; }
    }

    var chunks = [];
    var total = totalDuration();
    var job = { recorder: recorder, cancelled: false, raf: 0, stream: stream };
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = function () {
      if (job.cancelled) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        return;
      }
      var blob = new Blob(chunks, { type: fmt.type.split(';')[0] });
      var url = URL.createObjectURL(blob);
      var sizeMb = (blob.size / 1048576).toFixed(2);
      $('#expFill').style.width = '100%';
      $('#expStatus').textContent = '완료 · ' + total.toFixed(1) + '초 · ' + sizeMb + 'MB';
      var prev = $('#expPreview');
      prev.src = url;
      var a = $('#expDownload');
      a.href = url;
      a.download = safeName(state.title) + '_' + W + 'x' + H + '.' + fmt.ext;
      $('#expMeta').innerHTML = '해상도 ' + W + '×' + H + ' · ' + fps + 'fps · ' + (fmt.label || fmt.type) +
        '<br>파일 크기 ' + sizeMb + 'MB · 길이 ' + total.toFixed(1) + '초 · 소리 없음';
      $('#exportResult').hidden = false;
      $('#btnExpStart').textContent = '다시 녹화';
      $('#btnExpStart').disabled = false;
      exportJob = null;
      toast('영상 녹화가 끝났습니다. 파일 저장을 눌러 주세요.');
    };

    exportJob = job;

    pause();
    player.time = 0;
    $('#exportResult').hidden = true;
    $('#exportProgress').hidden = false;
    $('#expFill').style.width = '0%';
    $('#btnExpStart').disabled = true;
    $('#expStatus').textContent = '녹화 준비 중…';

    // 미디어 프리로드 대기
    var pending = state.cuts.map(function (c) { return ensureMedia(c.media); }).filter(Boolean);
    var waited = 0;
    var waitReady = function () {
      var notReady = pending.filter(function (e) { return !e.ready && !e.failed; });
      if (notReady.length && waited < 4000) { waited += 120; setTimeout(waitReady, 120); return; }
      begin();
    };

    var t0 = 0, frameIdx = 0;
    function begin() {
      recorder.start(250);
      t0 = performance.now();
      $('#expStatus').textContent = '녹화 중… 0.0 / ' + total.toFixed(1) + '초';
      var step = function () {
        if (!exportJob || exportJob.cancelled) return;
        var el = (performance.now() - t0) / 1000;
        var target = Math.min(Math.floor(el * fps), Math.max(1, Math.round(total * fps)));
        // 목표 프레임 수만큼 정확히 그려서 프레임 드랍을 줄인다
        while (frameIdx < target) {
          drawFrame(ctx, Math.min(frameIdx / fps, total), W, H, true, true);
          if (manualFrames) { try { track.requestFrame(); } catch (e) {} }
          frameIdx++;
        }
        var time = Math.min(el, total);
        $('#expFill').style.width = Math.min(100, (time / total) * 100).toFixed(1) + '%';
        $('#expStatus').textContent = '녹화 중… ' + time.toFixed(1) + ' / ' + total.toFixed(1) + '초 · ' + frameIdx + '프레임';
        if (el >= total + 0.2) {
          try { recorder.stop(); } catch (e) {}
          return;
        }
        exportJob.raf = setTimeout(step, 6);
      };
      step();
    }
    waitReady();
  }

  function cancelExport() {
    if (!exportJob) return;
    exportJob.cancelled = true;
    var job = exportJob;
    clearTimeout(exportJob.raf);
    cancelAnimationFrame(exportJob.raf);
    try { exportJob.recorder.stop(); } catch (e) {}
    try { exportJob.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    exportJob = null;
    $('#exportProgress').hidden = true;
    $('#btnExpStart').disabled = false;
    toast('녹화를 취소했습니다.');
  }

  /* ---------------- 벤치마킹 탭 ---------------- */
  var benchFilter = { cat: 'all', period: '24h' };
  var lastPlan = null;
  var planVariant = 0;
  var selectedHook = 0;

  function renderFormats() {
    var grid = $('#benchGrid');
    var items = window.BenchmarkEngine.FORMATS.filter(function (f) {
      var catOk = benchFilter.cat === 'all' || f.cat === benchFilter.cat;
      var periodOk = f.periods.indexOf(benchFilter.period) !== -1;
      return catOk && periodOk;
    });
    grid.innerHTML = '';
    items.forEach(function (f) {
      var card = document.createElement('article');
      card.className = 'fmt-card';
      var steps = f.steps.map(function (s) {
        return '<div class="fmt-step"><b>' + esc(s[0]) + '</b>' + esc(s[1]) + '</div>';
      }).join('');
      card.innerHTML =
        '<div class="fmt-top"><span class="fmt-cat">' + esc(window.BenchmarkEngine.CAT_LABEL[f.cat]) + '</span>' +
        (f.shop ? '<span class="fmt-cat shop">쇼핑쇼츠</span>' : '') +
        '<span class="fmt-period">' + (f.periods.indexOf('24h') !== -1 ? '24시간' : '') +
        (f.periods.length > 1 ? ' · 주간' : '') + '</span></div>' +
        '<h3 class="fmt-title">' + esc(f.title) + '</h3>' +
        '<p class="fmt-why">' + esc(f.why) + '</p>' +
        '<div class="fmt-struct">' + steps + '</div>' +
        '<div class="fmt-meta"><span>자막 ' + esc(f.caption) + '</span></div>' +
        '<div class="fmt-meta"><span>' + esc(f.cuts) + '</span><span>' + esc(f.len) + '</span><span>' + esc(f.motion) + '</span><span>난이도 ' + esc(f.diff) + '</span></div>' +
        '<div class="fmt-actions"><button class="soft-btn small" data-act="design">이 포맷으로 설계</button>' +
        (f.shop ? '<button class="soft-btn small" data-act="shop">컷 만들기</button>' : '') +
        '<button class="soft-btn small" data-act="ref">레퍼런스에 저장</button></div>';
      card.querySelector('[data-act="design"]').addEventListener('click', function () {
        prefillDesigner(f);
      });
      if (f.shop) {
        card.querySelector('[data-act="shop"]').addEventListener('click', function () {
          shopState.formatId = f.id;
          renderShopFormats();
          updateShopSummary();
          $('#shopmaker').scrollIntoView({ behavior: 'smooth', block: 'start' });
          $('#shopProduct').focus();
          toast('“' + f.title + '” 포맷을 골랏습니다. 상품명·가격만 넣으세요.');
        });
      }
      card.querySelector('[data-act="ref"]').addEventListener('click', function () {
        addRef({ url: location.href.split('#')[0] + '#fmt-' + f.id, memo: f.title + ' — ' + f.why.slice(0, 60), cat: f.cat });
        toast('포맷을 내 레퍼런스에 저장했습니다.');
      });
      grid.appendChild(card);
    });
    if (!items.length) grid.innerHTML = '<p class="tiny-note">이 조합의 포맷이 없습니다. 카테고리나 기간을 바꿔 보세요.</p>';
  }

  function prefillDesigner(f) {
    $('#designCat').value = f.cat;
    $('#benchSrc').value = '구조: ' + f.steps.map(function (s) { return s[0] + ' ' + s[1]; }).join(', ') +
      '\n자막 예: ' + f.caption + '\n포인트: ' + f.why;
    var nm = String(f.cuts).match(/\d+/);
    var n = nm ? parseInt(nm[0], 10) : 6;
    $('#cutCountSel').value = String(clamp(n || 6, 5, 7));
    switchTab('bench');
    setTimeout(function () {
      $('#designer').scrollIntoView({ behavior: 'smooth', block: 'start' });
      $('#topic').focus();
    }, 60);
    toast('포맷을 설계기에 채웠습니다. 내 주제만 적고 설계하기를 누르세요.');
  }

  /* --- 내 레퍼런스 (localStorage) --- */
  var REF_KEY = 'reels-studio:refs';
  function getRefs() {
    try { return JSON.parse(localStorage.getItem(REF_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveRefs(list) {
    try { localStorage.setItem(REF_KEY, JSON.stringify(list.slice(0, 100))); } catch (e) {}
  }
  function ytId(url) {
    var m = String(url).match(/(?:youtu\.be\/|[?&]v=|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
    return m ? m[1] : null;
  }
  function platformOf(url) {
    if (/youtu/.test(url)) return 'YouTube';
    if (/instagram/.test(url)) return 'Instagram';
    if (/tiktok/.test(url)) return 'TikTok';
    if (/threads/.test(url)) return 'Threads';
    return 'Link';
  }
  function addRef(item) {
    var refs = getRefs();
    refs.unshift({
      id: uid(),
      url: item.url,
      memo: item.memo || '',
      cat: item.cat || 'travel',
      platform: platformOf(item.url),
      createdAt: new Date().toISOString()
    });
    saveRefs(refs);
    renderRefs();
  }
  function renderRefs() {
    var refs = getRefs();
    var list = $('#refList');
    $('#refCount').textContent = refs.length ? refs.length + '개' : '';
    list.innerHTML = '';
    if (!refs.length) {
      list.innerHTML = '<li class="ref-empty">아직 저장한 레퍼런스가 없습니다. 위에 링크와 메모를 넣어 두면 이 브라우저에 남습니다.</li>';
      return;
    }
    refs.forEach(function (r) {
      var li = document.createElement('li');
      li.className = 'ref-item';
      var yid = ytId(r.url);
      var thumb = yid
        ? '<img class="ref-thumb" src="https://i.ytimg.com/vi/' + yid + '/mqdefault.jpg" alt="" loading="lazy">'
        : '<div class="ref-thumb">' + (r.platform === 'Instagram' ? '◎' : r.platform === 'TikTok' ? '♪' : '↗') + '</div>';
      li.innerHTML = thumb +
        '<div class="ref-body"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' +
        esc(r.memo || r.url) + '</a><span>' + esc(r.platform) + ' · ' + esc(window.BenchmarkEngine.CAT_LABEL[r.cat] || '') + '</span></div>' +
        '<div class="ref-actions"><button data-act="use">설계</button><button data-act="del">삭제</button></div>';
      li.querySelector('[data-act="use"]').addEventListener('click', function () {
        $('#benchSrc').value = (r.memo ? '메모: ' + r.memo + '\n' : '') + 'URL: ' + r.url;
        $('#designCat').value = r.cat;
        $('#designer').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('#topic').focus();
      });
      li.querySelector('[data-act="del"]').addEventListener('click', function () {
        saveRefs(getRefs().filter(function (x) { return x.id !== r.id; }));
        renderRefs();
      });
      list.appendChild(li);
    });
  }

  function renderDesign(plan) {
    lastPlan = plan;
    if (!plan.ok) {
      toast(plan.message, 'warn');
      return;
    }
    $('#designOut').hidden = false;

    var hl = $('#hookList');
    hl.innerHTML = '';
    plan.hooks.forEach(function (h, i) {
      var d = document.createElement('div');
      d.className = 'hook-item';
      d.innerHTML = '<span class="badge">' + (i === 0 ? '추천' : '대안 ' + i) + '</span><span>' + esc(h.text) + '</span>' +
        '<button class="soft-btn small" data-i="' + i + '">이 훅 쓰기</button>';
      d.querySelector('button').addEventListener('click', function () {
        selectedHook = i;
        plan.script[0].subtitle = h.lines.slice();
        plan.script[0].narration = h.text + '.';
        plan.json.cuts[0].subtitle = h.lines.filter(Boolean);
        plan.json.cuts[0].narration = h.text + '.';
        plan.json.meta.cover_title = h.lines.slice();
        renderScriptOnly(plan);
        toast('첫 컷 훅을 바꿨습니다.');
      });
      hl.appendChild(d);
    });

    renderScriptOnly(plan);

    var warn = $('#designWarn');
    if (plan.warnings && plan.warnings.length) {
      warn.hidden = false;
      warn.textContent = '금지어 주의: ' + plan.warnings.join(', ') + ' — 그대로 올리면 심사·노출에 불리할 수 있으니 다른 표현으로 바꿔 주세요.';
    } else {
      warn.hidden = true;
    }
    $('#btnReroll').disabled = false;
  }

  function renderScriptOnly(plan) {
    var table = $('#scriptTable');
    table.innerHTML = '';
    plan.script.forEach(function (c) {
      var row = document.createElement('div');
      row.className = 'sc-row';
      row.innerHTML = '<div class="sc-no">' + c.idx + '</div><div class="sc-body">' +
        '<div class="sc-sub">' + esc(c.subtitle.filter(Boolean).join(' / ') || '(자막 없음)') + '</div>' +
        '<div class="sc-line">' + esc(c.narration) + '</div>' +
        '<div class="sc-shot">' + esc(c.shot) + ' · ' + esc(motionLabel(c.motion)) + '</div>' +
        '<div class="sc-time">' + c.start.toFixed(1) + 's – ' + c.end.toFixed(1) + 's (' + c.duration.toFixed(1) + '초)</div>' +
        '</div>';
      table.appendChild(row);
    });
  }

  function motionLabel(m) {
    return { push_in: '줌인', pull_out: '줌아웃', pan_left: '좌 패닝', pan_right: '우 패닝', pan_up: '위 패닝', none: '고정' }[m] || m;
  }

  function bindBench() {
    $$('#catChips .chip-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        benchFilter.cat = b.dataset.cat;
        $$('#catChips .chip-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        renderFormats();
      });
    });
    $$('#periodChips .chip-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        benchFilter.period = b.dataset.period;
        $$('#periodChips .chip-btn').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        renderFormats();
      });
    });

    $('#refForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var url = $('#refUrl').value.trim();
      if (!url) return;
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      addRef({ url: url, memo: $('#refMemo').value.trim(), cat: $('#refCat').value });
      $('#refUrl').value = ''; $('#refMemo').value = '';
      toast('레퍼런스를 저장했습니다.');
    });

    $('#btnDesign').addEventListener('click', function () {
      var topic = $('#topic').value.trim();
      planVariant = 0;
      var plan = window.BenchmarkEngine.generate({
        topic: topic,
        benchSrc: $('#benchSrc').value,
        cat: $('#designCat').value,
        audience: $('#audience').value,
        tone: $('#tone').value,
        cta: $('#ctaText').value,
        cuts: $('#cutCountSel').value
      }, planVariant);
      if (!plan.ok) { toast(plan.message, 'warn'); $('#topic').focus(); return; }
      selectedHook = 0;
      renderDesign(plan);
      $('#designer').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('#btnReroll').addEventListener('click', function () {
      planVariant += 1;
      var plan = window.BenchmarkEngine.generate({
        topic: $('#topic').value.trim(),
        benchSrc: $('#benchSrc').value,
        cat: $('#designCat').value,
        audience: $('#audience').value,
        tone: $('#tone').value,
        cta: $('#ctaText').value,
        cuts: $('#cutCountSel').value
      }, planVariant);
      if (plan.ok) renderDesign(plan);
    });

    $('#btnToEditor').addEventListener('click', function () {
      if (!lastPlan || !lastPlan.ok) return;
      sendPlanToEditor(lastPlan);
    });

    $('#btnCopyJson').addEventListener('click', function () {
      if (!lastPlan || !lastPlan.ok) return;
      var text = JSON.stringify(lastPlan.json, null, 1);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast('JSON을 클립보드에 복사했습니다.'); },
          function () { legacyCopy(text); });
      } else {
        toast('이 브라우저는 클립보드 복사를 지원하지 않습니다.', 'warn');
      }
    });

    $('#btnDownloadJson').addEventListener('click', function () {
      if (!lastPlan || !lastPlan.ok) return;
      downloadBlob(new Blob([JSON.stringify(lastPlan.json, null, 1)], { type: 'application/json' }),
        safeName($('#topic').value) + '_benchmark_v3.json');
    });
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      toast(ok ? 'JSON을 클립보드에 복사했습니다.' : '복사가 막혔습니다. JSON 저장을 눌러 주세요.', ok ? '' : 'warn');
    } catch (e) {
      toast('복사가 막혔습니다. JSON 저장을 눌러 주세요.', 'warn');
    }
  }

  function sendPlanToEditor(plan, titleText) {
    pushHistory(snapshot());
    var topicText = $('#topic').value.trim();
    state.title = titleText || (topicText ? topicText + ' 릴스' : '벤치마킹 릴스');
    state.cover = {
      on: !!(plan.json.meta.cover_title && plan.json.meta.cover_title.filter(Boolean).length),
      lines: [plan.json.meta.cover_title[0] || '', plan.json.meta.cover_title[1] || '']
    };
    state.cuts = plan.script.map(function (c, i) {
      return newCut({
        media: demoMedia(i),
        duration: c.duration,
        motion: c.motion,
        subtitle: c.subtitle.slice(0, 2),
        narration: c.narration,
        demoIndex: i
      });
    });
    state.selected = 0;
    player.time = 0;
    syncAll();
    saveState(true);
    switchTab('editor');
    toast(plan.script.length + '컷을 타임라인에 넣었습니다. 이미지는 "이미지·영상 교체"로 바꿔 주세요.');
  }

  /* ---------------- 레퍼런스 찾기 (4개 플랫폼 검색 런처) ---------------- */
  var launcherState = { keyword: '', period: 'week', sort: 'views' };
  // #lkKeyword가 자동으로 채워 준 #ytKeyword 값. 사용자가 직접 고치면 이 값과 달라져 자동 동기화를 멈춘다.
  var ytAutoKw = '';

  function readLauncher() {
    return {
      keyword: $('#lkKeyword').value.trim(),
      period: $('#lkPeriod').value,
      sort: $('#lkSort').value
    };
  }

  function renderLauncher() {
    var grid = $('#launcherGrid');
    if (!grid || !window.RefLauncher) return;
    var q = readLauncher();
    launcherState = q;
    var res = window.RefLauncher.build(q.keyword, q.period, q.sort);

    grid.innerHTML = '';
    res.groups.forEach(function (g) {
      var card = document.createElement('div');
      card.className = 'lk-card';
      var top = document.createElement('div');
      top.className = 'lk-top';
      top.innerHTML = '<span class="lk-glyph" style="background:' + esc(g.color) + '">' + esc(g.glyph) + '</span>' +
        '<span class="lk-name">' + esc(g.platform) + '</span>';
      card.appendChild(top);

      var note = document.createElement('p');
      note.className = 'lk-note';
      note.textContent = g.note;
      card.appendChild(note);

      var box = document.createElement('div');
      box.className = 'lk-links';
      g.items.forEach(function (it) {
        var a = document.createElement('a');
        a.className = 'lk-link' + (it.primary ? ' primary' : '');
        a.href = it.url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.dataset.platform = g.platform;
        a.dataset.label = it.label;
        a.innerHTML = '<span class="lbl">' + esc(it.label) + (it.note ? '<small>' + esc(it.note) + '</small>' : '') + '</span>' +
          '<span class="arrow">↗</span>';
        box.appendChild(a);
      });
      card.appendChild(box);
      grid.appendChild(card);
    });

    var kw = q.keyword || '';
    $('#launcherFoot').textContent = kw
      ? '“' + kw + '” · ' + res.periodLabel + ' · ' + res.sortLabel +
        ' — 유튜브·네이버 클립은 검색 주소에 기간·정렬이 들어가고, 틱톡·인스타는 검색 화면으로 연결합니다.'
      : '키워드를 넣으면 주소가 바로 바뀝니다. 지금은 예시(상품·추천)로 만든 주소입니다.';

    syncYtKeyword(kw);
  }

  /* #ytKeyword가 비었거나 마지막 자동 값 그대로일 때만 전체 키워드를 따라가게 한다 (사용자가 고친 값은 유지) */
  function syncYtKeyword(kw) {
    var ytk = $('#ytKeyword');
    if (!ytk) return;
    var cur = ytk.value;
    if (cur.trim() && cur !== ytAutoKw) return;
    if (cur === kw) { ytAutoKw = kw; return; }
    ytk.value = kw;
    ytAutoKw = kw;
  }

  function openLauncherAll() {
    if (!window.RefLauncher) return;
    var q = readLauncher();
    var res = window.RefLauncher.build(q.keyword, q.period, q.sort);
    var opened = 0;
    res.primary.forEach(function (it) {
      var w = window.open(it.url, '_blank');
      if (w) { try { w.opener = null; } catch (e) {} opened++; }
    });
    if (opened < res.primary.length) {
      toast('브라우저가 팝업을 막아 ' + opened + '개만 열렸습니다. 카드의 링크를 하나씩 눌러 주세요.', 'warn');
    } else {
      toast('유튜브·틱톡·인스타·네이버 클립을 새 탭으로 열었습니다.');
    }
  }

  function bindLauncher() {
    ['#lkKeyword', '#lkPeriod', '#lkSort'].forEach(function (sel) {
      var el = $(sel);
      if (!el) return;
      el.addEventListener('input', renderLauncher);
      el.addEventListener('change', renderLauncher);
    });
    $('#btnLkOpenAll').addEventListener('click', openLauncherAll);
    renderLauncher();
  }

  /* ---------------- 쇼핑쇼츠 만들기 (가격 → 컷) ---------------- */
  var shopState = { formatId: null, variant: 0, lastPlan: null };

  function shopFormats() {
    return window.BenchmarkEngine.shopFormats();
  }
  function currentShopFormat() {
    var list = shopFormats();
    return list.filter(function (f) { return f.id === shopState.formatId; })[0] || list[0];
  }

  function renderShopFormats() {
    var box = $('#shopFormats');
    if (!box) return;
    var cur = currentShopFormat();
    shopState.formatId = cur ? cur.id : null;
    box.innerHTML = '';
    shopFormats().forEach(function (f) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'shop-format' + (f.id === shopState.formatId ? ' is-active' : '');
      b.dataset.id = f.id;
      b.innerHTML = '<b>' + esc(f.title) + '</b><span>' + esc(f.who || '') + ' · ' + esc(f.cuts) + ' · ' + esc(f.diff) + '</span>';
      b.addEventListener('click', function () {
        shopState.formatId = f.id;
        renderShopFormats();
        updateShopSummary();
      });
      box.appendChild(b);
    });
  }

  function shopInput() {
    var fmt = currentShopFormat();
    return {
      product: $('#shopProduct').value.trim(),
      platform: $('#shopPlatform').value,
      origPrice: $('#shopOrig').value,
      salePrice: $('#shopSale').value,
      feature: $('#shopFeature').value.trim(),
      formatId: fmt ? fmt.id : ''
    };
  }

  function updateShopSummary() {
    var inp = shopInput();
    var ps = window.BenchmarkEngine.priceSummary(inp.origPrice, inp.salePrice);
    var badge = $('#shopRateBadge'), sum = $('#shopSummary');
    var touched = !!(inp.origPrice || inp.salePrice);
    if (ps.ok) {
      badge.textContent = ps.rate + '% 할인';
      badge.classList.remove('bad');
      sum.className = 'shop-summary ok';
      sum.textContent = (inp.product ? inp.product + ' · ' : '') + ps.message +
        (inp.product ? ' → ' + currentShopFormat().title + ' (' + currentShopFormat().cuts + ')' : '');
    } else {
      badge.textContent = '할인율 —';
      badge.classList.toggle('bad', touched);
      sum.className = 'shop-summary' + (touched ? ' bad' : '');
      sum.textContent = ps.message;
    }
  }

  function renderShopPreview(plan) {
    var box = $('#shopPreview');
    box.hidden = false;
    box.innerHTML = '<h3>' + esc(plan.format.title) + ' · ' + plan.script.length + '컷 · ' + plan.totalDuration.toFixed(1) + '초 · ' +
      esc(plan.price.rate + '% 할인') + '</h3>' + '<div class="script-table"></div>';
    var table = box.querySelector('.script-table');
    plan.script.forEach(function (c) {
      var row = document.createElement('div');
      row.className = 'sc-row';
      row.innerHTML = '<div class="sc-no">' + c.idx + '</div><div class="sc-body">' +
        '<div class="sc-sub">' + esc(c.subtitle.filter(Boolean).join(' / ') || '(자막 없음)') + '</div>' +
        '<div class="sc-line">' + esc(c.narration) + '</div>' +
        '<div class="sc-shot">' + esc(c.shot) + ' · ' + esc(motionLabel(c.motion)) + '</div>' +
        '<div class="sc-time">' + c.start.toFixed(1) + 's – ' + c.end.toFixed(1) + 's (' + c.duration.toFixed(1) + '초)</div>' +
        '</div>';
      table.appendChild(row);
    });
  }

  function makeShopCuts() {
    var inp = shopInput();
    if (!inp.product) {
      toast('상품명을 먼저 적어 주세요.', 'warn');
      $('#shopProduct').focus();
      return;
    }
    var plan = window.BenchmarkEngine.generateShopping(inp, shopState.variant);
    if (!plan.ok) {
      toast(plan.message, 'warn');
      if (!window.BenchmarkEngine.priceSummary(inp.origPrice, inp.salePrice).ok) $('#shopOrig').focus();
      return;
    }
    shopState.lastPlan = plan;
    $('#btnShopReroll').disabled = false;
    renderShopPreview(plan);
    sendPlanToEditor(plan, (inp.product || '쇼핑') + ' 쇼핑쇼츠');
    if (plan.warnings && plan.warnings.length) toast('금지어 주의: ' + plan.warnings.join(', '), 'warn');
    else toast(plan.price.rate + '% 할인 · ' + plan.script.length + '컷을 타임라인에 넣었습니다.');
  }

  function initShop() {
    var sel = $('#shopPlatform');
    if (!sel) return;
    window.BenchmarkEngine.SHOP_PLATFORMS.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p;
      o.textContent = p;
      sel.appendChild(o);
    });
    renderShopFormats();
    ['#shopProduct', '#shopOrig', '#shopSale', '#shopFeature'].forEach(function (id) {
      $(id).addEventListener('input', updateShopSummary);
    });
    $('#btnShopMake').addEventListener('click', makeShopCuts);
    $('#btnShopReroll').addEventListener('click', function () {
      shopState.variant += 1;
      makeShopCuts();
    });
    // 상품명을 넣으면 레퍼런스 찾기 키워드도 같이 맞춰 준다
    $('#shopProduct').addEventListener('change', function () {
      var v = this.value.trim();
      if (!v) return;
      if (!$('#lkKeyword').value.trim()) {
        $('#lkKeyword').value = v;
        renderLauncher();
      }
      var ytkShop = $('#ytKeyword');
      if (ytkShop && !ytkShop.value.trim()) {
        ytkShop.value = v;
        ytAutoKw = v;
      }
    });
    updateShopSummary();
  }

  /* ---------------- 실시간 유튜브 쇼츠 (선택 · 무료 API 키) ---------------- */
  var YT_KEY_STORAGE = 'reels-studio:ytkey';
  var YT_SHORTS_MAX = 60; // 60초 이하 짧은 영상(쇼츠 기준)

  function getYtKey() {
    try { return String(localStorage.getItem(YT_KEY_STORAGE) || '').trim(); } catch (e) { return ''; }
  }
  function setYtKey(k) {
    try {
      if (k) localStorage.setItem(YT_KEY_STORAGE, k);
      else localStorage.removeItem(YT_KEY_STORAGE);
    } catch (e) { toast('브라우저 저장 공간을 쓸 수 없습니다.', 'bad'); }
  }
  function maskKey(k) {
    if (!k) return '';
    return k.length <= 8 ? k.slice(0, 2) + '…' : k.slice(0, 4) + '…' + k.slice(-4);
  }

  function isoSeconds(iso) {
    var m = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(iso || ''));
    if (!m) return 0;
    return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
  }
  function compactNum(n) {
    n = Number(n) || 0;
    if (n >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '만';
    return String(n);
  }
  function ytGet(path, params) {
    var key = getYtKey();
    if (!key) return Promise.reject(new Error('nokey'));
    var qs = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    var url = 'https://www.googleapis.com/youtube/v3/' + path + '?' + qs + '&key=' + encodeURIComponent(key);
    return fetch(url, { method: 'GET' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) {
          var first = j && j.error && j.error.errors && j.error.errors[0];
          var err = new Error((j && j.error && j.error.message) || ('HTTP ' + r.status));
          err.status = r.status;
          err.reason = first ? first.reason : '';
          throw err;
        }
        return j;
      });
    });
  }

  function normalizeYtItem(it) {
    var sn = it.snippet || {}, st = it.statistics || {}, cd = it.contentDetails || {};
    var th = sn.thumbnails || {};
    return {
      id: it.id,
      title: sn.title || '',
      channel: sn.channelTitle || '',
      published: sn.publishedAt || '',
      views: Number(st.viewCount || 0),
      seconds: isoSeconds(cd.duration),
      thumb: (th.medium || th.high || th.default || {}).url || '',
      url: 'https://www.youtube.com/shorts/' + it.id
    };
  }

  function setYtStatus(text, bad) {
    var el = $('#ytStatus');
    el.hidden = !text;
    el.textContent = text || '';
    el.classList.toggle('bad', !!bad);
  }

  function renderYtList(items) {
    var box = $('#ytList');
    box.innerHTML = '';
    if (!items.length) {
      setYtStatus('조건에 맞는 쇼츠가 없습니다. 키워드를 바꾸거나 기간을 늘려 보세요.', true);
      return;
    }
    items.forEach(function (v, i) {
      var el = document.createElement('article');
      el.className = 'yt-item';
      var days = v.published ? Math.max(0, Math.round((Date.now() - new Date(v.published).getTime()) / 86400000)) : null;
      el.innerHTML =
        '<div class="yt-thumb"><span class="rank">' + (i + 1) + '</span>' +
        (v.thumb ? '<img src="' + esc(v.thumb) + '" alt="" loading="lazy">' : '') + '</div>' +
        '<div class="yt-body"><div class="yt-title">' + esc(v.title) + '</div>' +
        '<div class="yt-meta">' + esc(v.channel) + ' · 조회 ' + compactNum(v.views) + '회 · ' + Math.round(v.seconds) + '초' +
        (days === null ? '' : ' · ' + (days === 0 ? '오늘' : days + '일 전')) + '</div>' +
        '<div class="yt-actions">' +
        '<a href="' + esc(v.url) + '" target="_blank" rel="noopener">열기</a>' +
        '<button data-act="ref">레퍼런스에 저장</button>' +
        '<button data-act="design">이 포맷으로 설계</button></div></div>';
      el.querySelector('[data-act="ref"]').addEventListener('click', function () {
        addRef({ url: v.url, memo: v.title + ' (조회 ' + compactNum(v.views) + ')', cat: 'shopping' });
        toast('내 레퍼런스에 저장했습니다.');
      });
      var img = el.querySelector('.yt-thumb img');
      if (img) img.addEventListener('error', function () { this.style.display = 'none'; });
      el.querySelector('[data-act="design"]').addEventListener('click', function () {
        $('#benchSrc').value = '영상: ' + v.title + '\nURL: ' + v.url + '\n조회 ' + compactNum(v.views) + '회 · ' + Math.round(v.seconds) + '초 쇼츠';
        $('#designCat').value = 'shopping';
        $('#designer').scrollIntoView({ behavior: 'smooth', block: 'start' });
        $('#topic').focus();
        toast('벤치마킹 요약을 채웠습니다. 내 주제만 적고 설계하기를 누르세요.');
      });
      box.appendChild(el);
    });
  }

  function ytError(e) {
    var msg;
    if (e && e.status === 400) msg = '키가 올바르지 않거나 이 API를 쓸 수 없는 키입니다. Google Cloud에서 YouTube Data API v3 사용 설정을 확인하세요.';
    else if (e && e.status === 403 && /quota/i.test(e.reason || '')) msg = '오늘 무료 할당량을 다 썼습니다. 내일 다시 시도하거나 키를 바꿔 주세요.';
    else if (e && e.status === 403) msg = '키 권한 문제로 막혔습니다. API 키 제한(HTTP 리퍼러·IP) 설정을 확인하세요.';
    else if (e && e.status === 404) msg = '조회 주소를 찾지 못했습니다. 잠시 뒤 다시 시도해 주세요.';
    else msg = '조회하지 못했습니다: ' + ((e && e.message) || '알 수 없는 오류') + ' — 잠시 뒤 다시 시도하거나 키를 확인해 주세요.';
    setYtStatus(msg, true);
    $('#ytList').innerHTML = '';
  }

  function loadYtTrending() {
    if (!getYtKey()) { toast('먼저 API 키를 넣어 주세요.', 'warn'); return; }
    setYtStatus('한국 급상승 영상 중 쇼츠를 고르는 중…');
    $('#ytList').innerHTML = '';
    ytGet('videos', {
      part: 'snippet,statistics,contentDetails',
      chart: 'mostPopular',
      regionCode: 'KR',
      maxResults: 50
    }).then(function (j) {
      var items = (j.items || []).map(normalizeYtItem)
        .filter(function (v) { return v.seconds > 0 && v.seconds <= YT_SHORTS_MAX; })
        .sort(function (a, b) { return b.views - a.views; })
        .slice(0, 10);
      setYtStatus(items.length ? '한국 급상승 쇼츠(60초 이하) · ' + items.length + '개 (조회수 순)' : '', false);
      renderYtList(items);
    }).catch(ytError);
  }

  function loadYtSearch() {
    if (!getYtKey()) { toast('먼저 API 키를 넣어 주세요.', 'warn'); return; }
    var kw = ($('#ytKeyword').value || $('#lkKeyword').value || '').trim();
    if (!kw) { toast('키워드를 먼저 적어 주세요.', 'warn'); $('#ytKeyword').focus(); return; }
    setYtStatus('“' + kw + '” 최근 30일 인기 쇼츠를 찾는 중…');
    $('#ytList').innerHTML = '';
    var after = new Date(Date.now() - 30 * 86400000).toISOString();
    ytGet('search', {
      part: 'snippet',
      type: 'video',
      q: kw,
      order: 'viewCount',
      maxResults: 25,
      regionCode: 'KR',
      videoDuration: 'short',
      publishedAfter: after
    }).then(function (j) {
      var ids = (j.items || []).map(function (x) { return x.id && x.id.videoId; }).filter(Boolean);
      if (!ids.length) return [];
      return ytGet('videos', { part: 'snippet,statistics,contentDetails', id: ids.join(','), maxResults: 50 })
        .then(function (v) { return v.items || []; });
    }).then(function (list) {
      var items = list.map(normalizeYtItem)
        .filter(function (v) { return v.seconds > 0 && v.seconds <= YT_SHORTS_MAX; })
        .sort(function (a, b) { return b.views - a.views; })
        .slice(0, 10);
      setYtStatus(items.length ? '“' + kw + '” 인기 쇼츠(60초 이하) · ' + items.length + '개 (조회수 순)' : '', false);
      renderYtList(items);
    }).catch(ytError);
  }

  function refreshYtUi() {
    var key = getYtKey();
    var has = !!key;
    $('#ytControls').hidden = !has;
    $('#btnYtClearKey').hidden = !has;
    $('#btnYtToggle').textContent = has ? '키 변경' : '키 입력';
    var el = $('#ytKeyState');
    if (has) {
      el.textContent = '키 저장됨 (' + maskKey(key) + ') · 이 브라우저에만 보관하고, 코드·문서에는 넣지 않습니다.';
      $('#ytKeyRow').hidden = true;
    } else {
      el.textContent = '키가 없어도 위 레퍼런스 찾기로 그대로 쓸 수 있습니다. 키는 이 브라우저(localStorage)에만 저장되고 코드·문서에는 들어가지 않습니다.';
      $('#ytKeyRow').hidden = true;
      $('#ytList').innerHTML = '';
      setYtStatus('');
    }
  }

  function bindYt() {
    if (!$('#ytlive')) return;
    refreshYtUi();
    $('#btnYtToggle').addEventListener('click', function () {
      var row = $('#ytKeyRow');
      row.hidden = !row.hidden;
      if (!row.hidden) $('#ytKeyInput').focus();
    });
    $('#btnYtCancelKey').addEventListener('click', function () {
      $('#ytKeyRow').hidden = true;
    });
    $('#btnYtSaveKey').addEventListener('click', function () {
      var v = ($('#ytKeyInput').value || '').trim();
      if (!v) { toast('키를 입력해 주세요.', 'warn'); return; }
      if (v.length < 20 || /\s/.test(v)) { toast('키 형식이 짧거나 띄어쓰기가 있습니다. AIza… 로 시작하는 키를 붙여넣어 주세요.', 'warn'); return; }
      setYtKey(v);
      $('#ytKeyInput').value = '';
      refreshYtUi();
      toast('키를 이 브라우저에 저장했습니다. 급상승 쇼츠를 눌러 확인해 보세요.');
    });
    $('#btnYtClearKey').addEventListener('click', function () {
      setYtKey('');
      $('#ytKeyInput').value = '';
      refreshYtUi();
      toast('저장한 키를 지웠습니다.');
    });
    $('#btnYtTrending').addEventListener('click', loadYtTrending);
    $('#btnYtSearch').addEventListener('click', loadYtSearch);
  }

  /* ---------------- 탭·모달·기타 ---------------- */
  function switchTab(name) {
    $$('.tab').forEach(function (t) {
      var on = t.dataset.tab === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.tab-panel').forEach(function (p) {
      var on = p.id === 'panel-' + name;
      p.classList.toggle('is-active', on);
    });
    if (name === 'editor') { drawStage(); updateTransport(); }
    if (name === 'bench') renderFormats();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  function bindTabs() {
    $$('.tab').forEach(function (t) {
      t.addEventListener('click', function () { switchTab(t.dataset.tab); });
    });
    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { $('#' + b.dataset.close).hidden = true; });
    });
    $$('.modal').forEach(function (m) {
      m.addEventListener('click', function (e) { if (e.target === m) m.hidden = true; });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { $$('.modal').forEach(function (m) { m.hidden = true; }); }
      var tag = (e.target && e.target.tagName) || '';
      if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
      if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
      if (e.key === 'ArrowRight') { pause(); seekTo(player.time + 0.2); }
      if (e.key === 'ArrowLeft') { pause(); seekTo(player.time - 0.2); }
    });
    $('#btnHelp').addEventListener('click', function () { $('#helpModal').hidden = false; });
    $('#btnExportVideo').addEventListener('click', function () {
      prepareExportModal();
      $('#exportModal').hidden = false;
    });
    $('#btnExportJson').addEventListener('click', exportJson);
    $('#btnExpStart').addEventListener('click', function () {
      if (exportJob) { cancelExport(); return; }
      startExport();
    });
    $('#btnExpCancel').addEventListener('click', function () {
      if (exportJob) cancelExport();
      $('#exportModal').hidden = true;
    });
    $('#jsonInput').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () { importJson(String(reader.result), f.name); };
      reader.readAsText(f);
    });

    // 색상 스와치
    var sw = $('#colorSwatches');
    window.ReelsNLP.COLORS.slice(0, 8).forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.background = c.hex;
      b.title = c.names[0];
      b.addEventListener('click', function () {
        $('#colorPick').value = c.hex;
        $('#colorOut').textContent = c.hex;
        setStyle({ color: c.hex });
      });
      sw.appendChild(b);
    });
  }

  function syncAll() {
    renderTimeline();
    syncInspector();
    if (player.time > totalDuration()) player.time = Math.max(0, totalDuration() - 0.01);
    drawStage();
    updateTransport();
  }

  /* ---------------- 시작 ---------------- */
  function buildDemoStrip() {
    var strip = $('#demoStrip');
    DEMO_IMAGES.forEach(function (d) {
      var b = document.createElement('button');
      b.type = 'button';
      b.title = d.label;
      b.innerHTML = '<img src="' + DEMO_PATH + d.name + '" alt="' + d.label + '">';
      b.addEventListener('click', function () {
        if (!state.cuts[state.selected]) return;
        pushHistory(snapshot());
        state.cuts[state.selected].media = demoMedia(DEMO_IMAGES.indexOf(d));
        mediaCache.clear();
        syncAll();
        saveState(true);
      });
      strip.appendChild(b);
    });
  }

  function init() {
    preloadFonts();
    bindTabs();
    bindInspector();
    bindPresetMenu();
    bindCommandBar();
    bindBench();
    bindLauncher();
    initShop();
    bindYt();
    buildDemoStrip();
    renderRefs();
    renderFormats();

    var saved = loadState();
    if (saved && saved.cuts.length) {
      state = saved;
      mediaCache.clear();
    } else {
      state.title = PRESET_TRAVEL.title;
      state.cover = { on: PRESET_TRAVEL.cover.on, lines: PRESET_TRAVEL.cover.lines.slice() };
      state.cuts = PRESET_TRAVEL.cuts.map(function (c, i) {
        return newCut({ media: demoMedia(i), duration: c.duration, motion: c.motion, subtitle: c.subtitle.slice(), narration: c.narration });
      });
    }
    syncAll();
    saveState(true);
    setTimeout(function () { drawStage(); updateTransport(); }, 300);
    var missing = state.cuts.filter(function (c) { return c.media && c.media.type === 'none'; }).length;
    if (missing) {
      setTimeout(function () {
        toast('이전에 올린 미디어 ' + missing + '개는 브라우저를 새로 열면 다시 선택해야 합니다.', 'warn');
      }, 1200);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 테스트/디버그용 (콘솔에서 확인 가능)
  window.ReelsStudio = {
    getState: function () { return state; },
    setState: function (s) { state = normalizeState(s, true); mediaCache.clear(); syncAll(); validateMedia(); },
    runCommand: runCommand,
    seekTo: seekTo,
    total: totalDuration,
    loadPreset: loadPreset,
    exportJsonData: toV3,
    importJson: importJson,
    selectCut: selectCut,
    renderTo: function (ctx, time, W, H) { drawFrame(ctx, time, W, H, false, false); },
    makeShopCuts: makeShopCuts,
    loadYtTrending: loadYtTrending,
    loadYtSearch: loadYtSearch,
    launcher: function () { renderLauncher(); return launcherState; },
    presets: { travel: PRESET_TRAVEL, review: PRESET_REVIEW }
  };
})();
