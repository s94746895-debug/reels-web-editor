/* ============================================================
   nlp-parser.js — 한국어 자연어 편집 지시 파서 (0원 규칙 기반)
   ------------------------------------------------------------
   외부 API 없이 정규식 규칙만으로 명령을 해석해 편집 op 목록을 만든다.
   반환값: { ok, ops:[...], said, message }
   각 op 는 app.js 가 타임라인/스타일 상태에 적용한다.
   ============================================================ */
(function (global) {
  'use strict';

  var COLORS = [
    { hex: '#ffffff', names: ['흰색', '흰', '하양', '화이트', 'white'] },
    { hex: '#111111', names: ['검정', '검은색', '까만', '까망', '블랙', 'black'] },
    { hex: '#ffd400', names: ['노란색', '노랑', '노란', '옐로', 'yellow'] },
    { hex: '#ff3b30', names: ['빨간색', '빨강', '빨간', '레드', 'red'] },
    { hex: '#2f7dfa', names: ['파란색', '파랑', '파란', '블루', 'blue'] },
    { hex: '#2ecc71', names: ['초록색', '초록', '그린', 'green'] },
    { hex: '#ff8a00', names: ['주황색', '주황', '오렌지'] },
    { hex: '#ff5c9d', names: ['분홍색', '분홍', '핑크', 'pink'] },
    { hex: '#6fe0ff', names: ['하늘색', '민트', 'cyan'] },
    { hex: '#9b6bff', names: ['보라색', '보라', '퍼플'] },
    { hex: '#e6b34d', names: ['금색', '골드'] }
  ];

  var VERB_RE = /(키워|키우|크게|확대|줄여|줄이|작게|축소|짧게|늘려|늘리|길게|두껍게|두껍|굵게|얇게|가늘게|얇|올려|올리|내려|내리|바꿔|바꾸|변경|수정|고쳐|추가|넣어|삽입|삭제|지워|없애|빼|복제|복사|켜|꺼|끄|숨겨|보이게)/g;

  function normalize(text) {
    return String(text || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  // 폰트 이름 안의 색 단어(예: '블랙한산스'의 '블랙')를 색으로 오인하지 않도록 가린다
  function stripFontNames(text) {
    return String(text).replace(/블랙\s*한\s*산스|black\s*han\s*sans|프리텐[다더]드|pretendard|노토(?:\s*산스)?(?:\s*블랙)?|noto(?:\s*sans)?|도\s*현|do\s*hyeon|주아|jua|나눔\s*고딕|nanum\s*gothic/gi, ' ');
  }

  function findColor(text) {
    for (var i = 0; i < COLORS.length; i++) {
      for (var j = 0; j < COLORS[i].names.length; j++) {
        if (text.indexOf(COLORS[i].names[j]) !== -1) return COLORS[i];
      }
    }
    return null;
  }

  function findFont(text) {
    var t = text.toLowerCase().replace(/\s+/g, '');
    if (/프리텐다드|프리텐더드|pretendard/.test(t)) {
      if (/엑스트라|extra|eb/.test(t)) return 'Pretendard ExtraBold';
      if (/세미|semi/.test(t)) return 'Pretendard SemiBold';
      return 'Pretendard Bold';
    }
    if (/노토|noto|본고딕/.test(t)) return /블랙|black|900/.test(t) ? 'Noto Sans KR Black' : 'Noto Sans KR Bold';
    if (/블랙한산스|blackhansans|한산스/.test(t)) return 'Black Han Sans';
    if (/도현|dohyeon/.test(t)) return 'Do Hyeon';
    if (/주아|jua/.test(t)) return 'Jua';
    if (/나눔|nanum/.test(t)) return 'Nanum Gothic ExtraBold';
    if (/시스템|기본고딕/.test(t)) return 'System';
    return null;
  }

  function splitQuoted(text) {
    var m = text.match(/["'`]([^"'`]{1,60})["'`]/);
    return m ? m[1].trim() : null;
  }

  function parseSeconds(text) {
    var m = text.match(/(\d+(?:\.\d+)?)\s*초/);
    return m ? parseFloat(m[1]) : null;
  }

  function parsePx(text) {
    var m = text.match(/(\d+)\s*(?:px|픽셀)/i);
    return m ? parseInt(m[1], 10) : null;
  }

  function parseSizeNumber(text) {
    var m = text.match(/크기\s*(?:는|은|가|이|를|을)?\s*(\d+)/) || text.match(/(\d+)\s*(?:으로|로)\s*(?:키워|크게|줄여)/);
    return m ? parseInt(m[1], 10) : null;
  }

  function parsePercentSet(text) {
    var m = text.match(/(?:위치|높이|세로)?\s*(\d{1,3})\s*%\s*(?:로|으로)?/);
    return m ? parseInt(m[1], 10) : null;
  }

  function magnitude(text) {
    if (/조금만|아주 조금|쪼끔/.test(text)) return 0.5;
    if (/조금|약간|살짝|쪼금/.test(text)) return 0.6;
    if (/많이|훨씬|확 |왕창|대폭|엄청/.test(text)) return 1.8;
    return 1;
  }

  function detectDomain(w) {
    if (/테두리|외곽선|아웃라인|스트로크|stroke|윤곽선/.test(w)) return 'stroke';
    if (/그림자|그늘|shadow/.test(w)) return 'shadow';
    if (/박스|배경|bg/i.test(w)) return 'box';
    if (/폰트|글꼴|서체|font/i.test(w)) return 'font';
    if (/(?:위로|아래로|위쪽|아래쪽|높이|위치|올려|올리|내려|내리)/.test(w) && /자막|글자|글씨|텍스트|캡션/.test(w)) return 'position';
    if (/컷|구간|장면|클립|길이|초|시간대|타임라인/.test(w)) return 'duration';
    if (/자막|글자|글씨|텍스트|캡션|문구|타이틀/.test(w)) return 'text';
    return null;
  }

  function allIndices(state) {
    var out = [];
    for (var i = 0; i < state.cuts.length; i++) out.push(i);
    return out;
  }

  function clampIndex(i, n) { return Math.max(0, Math.min(n - 1, i)); }

  function detectTargets(w, state) {
    var n = state.cuts.length;
    if (!n) return null;
    var m;

    if ((m = w.match(/(\d+)\s*번(?:째)?/))) {
      var idx = clampIndex(parseInt(m[1], 10) - 1, n);
      return { indices: [idx], label: (idx + 1) + '번 컷' };
    }
    if (/마지막|끝\s*(?:컷|부분|장면)|엔딩/.test(w)) return { indices: [n - 1], label: '마지막 컷' };
    if (/(?:첫|처음|앞부분|앞쪽|앞\s*컷|인트로|시작\s*컷)/.test(w)) return { indices: [0], label: '첫 컷' };
    if (/전체|모두|모든|싹|전부|다\s*(?:바꿔|고쳐|키워|줄여)/.test(w)) return { indices: allIndices(state), label: '전체' };
    if (/이\s*컷|선택|현재\s*컷/.test(w)) return { indices: [state.selected || 0], label: '선택한 컷' };
    return null;
  }

  function describeTarget(t) {
    if (!t) return '전체';
    if (t.label) return t.label;
    if (t.indices.length === 1) return (t.indices[0] + 1) + '번 컷';
    return t.indices.length + '개 컷';
  }

  function mkStyle(target, patch, desc) {
    return { type: 'style', target: target, patch: patch, desc: desc };
  }

  function parseCommand(rawText, state) {
    var text = normalize(rawText);
    if (!text) return { ok: false, message: '명령을 입력해 주세요.' };
    if (!state || !state.cuts || !state.cuts.length) {
      return { ok: false, message: '편집할 컷이 없습니다. 먼저 컷을 추가해 주세요.' };
    }

    var ops = [];
    var consumed = [];

    // ---------- 1) 순서 이동 (숫자 컷 이동) : 별도 선처리 ----------
    var movePatterns = [
      { re: /(\d+)\s*번\s*(?:컷|장면)?\s*(?:을|를)?\s*(?:한\s*칸\s*)?(?:오른쪽|뒤쪽|뒤)(?:으로)?\s*(?:옮겨|이동|보내)?/, step: 1 },
      { re: /(\d+)\s*번\s*(?:컷|장면)?\s*(?:을|를)?\s*(?:한\s*칸\s*)?(?:왼쪽|앞쪽)(?:으로)?\s*(?:옮겨|이동|보내)?/, step: -1 },
      { re: /(\d+)\s*번\s*(?:컷|장면)?\s*(?:을|를)?\s*(?:맨\s*)?앞(?:으로)?\s*(?:옮겨|이동|보내)?/, to: 0 },
      { re: /(\d+)\s*번\s*(?:컷|장면)?\s*(?:을|를)?\s*(?:맨\s*)?(?:뒤|끝)(?:로)?\s*(?:옮겨|이동|보내)?/, to: -1 },
      { re: /(\d+)\s*번\s*(?:컷|장면)?\s*(?:을|를)?\s*(\d+)\s*번\s*(?:앞|뒤)(?:로)?\s*(?:옮겨|이동|보내)?/, rel: true }
    ];
    movePatterns.forEach(function (p) {
      var m = text.match(p.re);
      if (!m) return;
      var n = state.cuts.length;
      var from = clampIndex(parseInt(m[1], 10) - 1, n);
      var to;
      if (p.rel) {
        to = clampIndex(parseInt(m[2], 10) - 1, n);
      } else if (p.step) {
        to = clampIndex(from + p.step, n);
      } else {
        to = p.to === -1 ? n - 1 : p.to;
      }
      if (from === to) {
        ops.push({ type: 'noop', desc: (from + 1) + '번 컷은 이미 그 자리예요' });
      } else {
        ops.push({ type: 'move', from: from, to: to, desc: (from + 1) + '번 컷을 ' + (to + 1) + '번 자리로 이동' });
      }
      consumed.push(m[0]);
    });

    // 이동 명령 부분은 이후 해석에서 제외
    var scanText = text;
    consumed.forEach(function (c) { scanText = scanText.replace(c, ' '); });

    // ---------- 2) 동사 단위 스캔 ----------
    var prevEnd = 0;
    var lastDomain = null;
    var m2;
    VERB_RE.lastIndex = 0;
    var verbHits = [];
    while ((m2 = VERB_RE.exec(scanText)) !== null) {
      verbHits.push({ verb: m2[1], start: m2.index, end: m2.index + m2[0].length });
      if (m2[0].length === 0) VERB_RE.lastIndex++;
    }

    verbHits.forEach(function (hit, i) {
      var windowText = scanText.slice(prevEnd, hit.end);
      var titleText = scanText.slice(hit.start, Math.min(scanText.length, hit.end + 24));
      var domain = detectDomain(windowText) || lastDomain;
      if (domain) lastDomain = domain;

      var target = detectTargets(windowText, state);
      var mag = magnitude(windowText);
      var color = findColor(stripFontNames(windowText));
      var font = findFont(windowText);
      var quoted = splitQuoted(windowText);
      var sec = parseSeconds(windowText);
      var px = parsePx(windowText);
      var sizeNum = parseSizeNumber(windowText);
      var pctSet = parsePercentSet(windowText);
      var verb = hit.verb;
      var done = false;

      // --- 색상 변경이 주 목적인 경우 (테두리/그림자/글자) ---
      if (color && /바꿔|바꾸|변경|수정|고쳐|켜|보이게/.test(verb)) {
        if (domain === 'stroke') {
          ops.push(mkStyle(target, { stroke: { on: true, color: color.hex } }, describeTarget(target) + ' 테두리 색 → ' + color.hex));
          done = true;
        } else if (domain === 'shadow') {
          ops.push(mkStyle(target, { shadow: { on: true, color: color.hex } }, describeTarget(target) + ' 그림자 색 → ' + color.hex));
          done = true;
        } else if (domain === 'box') {
          ops.push(mkStyle(target, { box: { on: true, color: color.hex } }, describeTarget(target) + ' 배경 박스 색 → ' + color.hex));
          done = true;
        } else {
          ops.push(mkStyle(target, { color: color.hex }, describeTarget(target) + ' 글자 색 → ' + color.hex));
          done = true;
        }
      }

      // --- 폰트 변경 ---
      if (!done && font && /바꿔|바꾸|변경|수정|고쳐|설정|적용|로|으로/.test(windowText)) {
        ops.push(mkStyle(target, { font: font }, describeTarget(target) + ' 폰트 → ' + font));
        done = true;
      }

      // --- 자막 문구 교체 ---
      if (!done && quoted && /바꿔|바꾸|변경|수정|고쳐|넣어|추가|설정/.test(verb)) {
        ops.push({ type: 'text', target: target, text: quoted, desc: describeTarget(target) + ' 자막 문구 → "' + quoted + '"' });
        done = true;
      }

      // --- 색상 + 두께를 함께 말한 경우 (예: 노란색 테두리 두껍게) ---
      if (!done && color && (verb === '두껍게' || verb === '두껍' || verb === '얇게' || verb === '얇')) {
        var wDelta = (verb === '얇게' || verb === '얇') ? -2 : 2;
        var baseW = state.style.stroke.width || 0;
        var newW = Math.max(1, Math.round(baseW + wDelta * mag));
        ops.push(mkStyle(target, { stroke: { on: true, color: color.hex, width: newW } }, describeTarget(target) + ' 테두리 ' + color.hex + ' · ' + newW + 'px'));
        done = true;
      }

      if (done) { prevEnd = hit.end; return; }

      // --- 동사별 처리 ---
      if (verb === '삭제' || verb === '지워' || verb === '없애' || verb === '빼' || verb === '끄' || verb === '꺼' || verb === '숨겨') {
        if (verb === '끄' || verb === '꺼' || verb === '숨겨' || domain === 'stroke' || domain === 'shadow' || domain === 'box') {
          if (domain === 'shadow') ops.push(mkStyle(target, { shadow: { on: false } }, describeTarget(target) + ' 그림자 끔'));
          else if (domain === 'box') ops.push(mkStyle(target, { box: { on: false } }, describeTarget(target) + ' 배경 박스 끔'));
          else ops.push(mkStyle(target, { stroke: { on: false } }, describeTarget(target) + ' 테두리 끔'));
        } else if (domain === 'text' || domain === 'position') {
          ops.push({ type: 'text', target: target, text: '', desc: describeTarget(target) + ' 자막 비움' });
        } else {
          ops.push({ type: 'remove', target: target, desc: describeTarget(target) + ' 삭제' });
        }
        prevEnd = hit.end; return;
      }

      if (verb === '추가' || verb === '넣어' || verb === '삽입') {
        if (domain === 'text' || quoted) {
          if (quoted) ops.push({ type: 'text', target: target, text: quoted, desc: describeTarget(target) + ' 자막 문구 → "' + quoted + '"' });
        } else {
          var at = target ? target.indices[target.indices.length - 1] + 1 : state.cuts.length;
          ops.push({ type: 'add', at: at, desc: at + '번 자리에 컷 추가' });
        }
        prevEnd = hit.end; return;
      }

      if (verb === '복제' || verb === '복사') {
        var di = target ? target.indices[0] : (state.selected || 0);
        ops.push({ type: 'duplicate', index: di, desc: (di + 1) + '번 컷 복제' });
        prevEnd = hit.end; return;
      }

      if (verb === '올려' || verb === '올리' || verb === '내려' || verb === '내리') {
        if (domain === 'duration') {
          var delta = (verb === '올려' || verb === '올리') ? 0.5 : -0.5;
          var durTargets = target ? target.indices : allIndices(state);
          ops.push({ type: 'cut', target: { indices: durTargets, label: describeTarget(target) }, patch: { durationDelta: delta * mag }, desc: describeTarget(target) + ' 길이 ' + (delta > 0 ? '+' : '') + (delta * mag).toFixed(1) + '초' });
        } else {
          var dy = (verb === '올려' || verb === '올리') ? -0.03 * mag : 0.03 * mag;
          if (pctSet !== null && /위치|높이/.test(windowText)) {
            ops.push(mkStyle(target, { y: Math.min(0.95, Math.max(0.3, pctSet / 100)) }, describeTarget(target) + ' 자막 세로 위치 → ' + pctSet + '%'));
          } else {
            ops.push(mkStyle(target, { yDelta: dy }, describeTarget(target) + ' 자막 ' + (dy < 0 ? '위로' : '아래로') + ' ' + Math.abs(dy * 100).toFixed(0) + '%'));
          }
        }
        prevEnd = hit.end; return;
      }

      if (verb === '두껍게' || verb === '두껍' || verb === '굵게') {
        if (domain === 'stroke') {
          var sw = Math.min(24, Math.round((state.style.stroke.width || 0) + 2 * mag));
          ops.push(mkStyle(target, { stroke: { on: true, width: sw } }, describeTarget(target) + ' 테두리 두께 → ' + sw + 'px'));
        } else if (domain === 'shadow') {
          var sb = Math.min(60, Math.round((state.style.shadow.blur || 0) + 8 * mag));
          ops.push(mkStyle(target, { shadow: { on: true, blur: sb } }, describeTarget(target) + ' 그림자 블러 → ' + sb));
        } else {
          ops.push(mkStyle(target, { fontWeight: 'heavier' }, describeTarget(target) + ' 자막 더 굵게'));
        }
        prevEnd = hit.end; return;
      }

      if (verb === '얇게' || verb === '얇' || verb === '가늘게') {
        var sw2 = Math.max(0, Math.round((state.style.stroke.width || 0) - 2 * mag));
        ops.push(mkStyle(target, { stroke: { on: sw2 > 0, width: sw2 } }, describeTarget(target) + ' 테두리 두께 → ' + sw2 + 'px'));
        prevEnd = hit.end; return;
      }

      if (verb === '키워' || verb === '키우' || verb === '크게' || verb === '확대') {
        if (domain === 'duration') {
          var dt = target ? target.indices : allIndices(state);
          ops.push({ type: 'cut', target: { indices: dt, label: describeTarget(target) }, patch: { durationDelta: 0.5 * mag }, desc: describeTarget(target) + ' 길이 +' + (0.5 * mag).toFixed(1) + '초' });
        } else if (domain === 'stroke') {
          var w2 = Math.min(24, Math.round((state.style.stroke.width || 0) + 3 * mag));
          ops.push(mkStyle(target, { stroke: { on: true, width: w2 } }, describeTarget(target) + ' 테두리 두께 → ' + w2 + 'px'));
        } else if (domain === 'shadow') {
          var b2 = Math.min(60, Math.round((state.style.shadow.blur || 0) + 8 * mag));
          ops.push(mkStyle(target, { shadow: { on: true, blur: b2 } }, describeTarget(target) + ' 그림자 블러 → ' + b2));
        } else if (domain === 'box') {
          ops.push(mkStyle(target, { box: { on: true } }, describeTarget(target) + ' 배경 박스 켬'));
        } else {
          var sz = (px || sizeNum) ? (px || sizeNum) : Math.round((state.style.size || 74) + 12 * mag);
          ops.push(mkStyle(target, { size: sz }, describeTarget(target) + ' 자막 크기 → ' + sz + 'px'));
        }
        prevEnd = hit.end; return;
      }

      if (verb === '줄여' || verb === '줄이' || verb === '작게' || verb === '축소' || verb === '짧게') {
        if (domain === 'duration') {
          if (sec) {
            var ti = target ? target.indices : allIndices(state);
            ops.push({ type: 'cut', target: { indices: ti, label: describeTarget(target) }, patch: { duration: sec }, desc: describeTarget(target) + ' 길이 → ' + sec + '초' });
          } else {
            var td = target ? target.indices : allIndices(state);
            ops.push({ type: 'cut', target: { indices: td, label: describeTarget(target) }, patch: { durationDelta: -0.5 * mag }, desc: describeTarget(target) + ' 길이 -' + (0.5 * mag).toFixed(1) + '초' });
          }
        } else if (domain === 'stroke') {
          var w3 = Math.max(0, Math.round((state.style.stroke.width || 0) - 2 * mag));
          ops.push(mkStyle(target, { stroke: { on: w3 > 0, width: w3 } }, describeTarget(target) + ' 테두리 두께 → ' + w3 + 'px'));
        } else if (domain === 'shadow') {
          var b3 = Math.max(0, Math.round((state.style.shadow.blur || 0) - 8 * mag));
          ops.push(mkStyle(target, { shadow: { on: b3 > 0, blur: b3 } }, describeTarget(target) + ' 그림자 블러 → ' + b3));
        } else {
          var sz2 = (px || sizeNum) ? (px || sizeNum) : Math.max(24, Math.round((state.style.size || 74) - 10 * mag));
          ops.push(mkStyle(target, { size: sz2 }, describeTarget(target) + ' 자막 크기 → ' + sz2 + 'px'));
        }
        prevEnd = hit.end; return;
      }

      if (verb === '늘려' || verb === '늘리' || verb === '길게') {
        if (domain === 'duration' && sec) {
          var tl = target ? target.indices : allIndices(state);
          ops.push({ type: 'cut', target: { indices: tl, label: describeTarget(target) }, patch: { duration: sec }, desc: describeTarget(target) + ' 길이 → ' + sec + '초' });
        } else if (domain === 'duration') {
          var tl2 = target ? target.indices : allIndices(state);
          ops.push({ type: 'cut', target: { indices: tl2, label: describeTarget(target) }, patch: { durationDelta: 0.6 * mag }, desc: describeTarget(target) + ' 길이 +' + (0.6 * mag).toFixed(1) + '초' });
        } else {
          var sz3 = (px || sizeNum) ? (px || sizeNum) : Math.round((state.style.size || 74) + 8 * mag);
          ops.push(mkStyle(target, { size: sz3 }, describeTarget(target) + ' 자막 크기 → ' + sz3 + 'px'));
        }
        prevEnd = hit.end; return;
      }

      if (verb === '켜' || verb === '보이게') {
        if (domain === 'shadow') ops.push(mkStyle(target, { shadow: { on: true } }, describeTarget(target) + ' 그림자 켬'));
        else if (domain === 'box') ops.push(mkStyle(target, { box: { on: true } }, describeTarget(target) + ' 배경 박스 켬'));
        else ops.push(mkStyle(target, { stroke: { on: true } }, describeTarget(target) + ' 테두리 켬'));
        prevEnd = hit.end; return;
      }

      prevEnd = hit.end;
    });

    // ---------- 3) 동사가 없거나 남은 구간에서 값만 지정한 명령 ----------
    if (!ops.length) {
      var t2 = detectTargets(scanText, state);
      var sec2 = parseSeconds(scanText);
      var color2 = findColor(stripFontNames(scanText));
      var font2 = findFont(scanText);
      var quoted2 = splitQuoted(scanText);
      var px2 = parsePx(scanText);
      var sizeNum = parseSizeNumber(scanText);
      var bareM = scanText.match(/(\d+(?:\.\d+)?)\s*(?:으로|로)(?:\s|$)/);
      if (sizeNum === null && bareM) sizeNum = Math.round(parseFloat(bareM[1]));
      var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

      if (quoted2) {
        ops.push({ type: 'text', target: t2, text: quoted2, desc: describeTarget(t2) + ' 자막 문구 → "' + quoted2 + '"' });
      } else if (sec2 !== null) {
        var ind = t2 ? t2.indices : allIndices(state);
        ops.push({ type: 'cut', target: { indices: ind, label: describeTarget(t2) }, patch: { duration: sec2 }, desc: describeTarget(t2) + ' 길이 → ' + sec2 + '초' });
      } else if (color2) {
        var dom3 = detectDomain(stripFontNames(scanText));
        if (dom3 === 'shadow') ops.push(mkStyle(t2, { shadow: { on: true, color: color2.hex } }, describeTarget(t2) + ' 그림자 색 → ' + color2.hex));
        else if (dom3 === 'stroke') ops.push(mkStyle(t2, { stroke: { on: true, color: color2.hex } }, describeTarget(t2) + ' 테두리 색 → ' + color2.hex));
        else if (dom3 === 'box') ops.push(mkStyle(t2, { box: { on: true, color: color2.hex } }, describeTarget(t2) + ' 배경 박스 색 → ' + color2.hex));
        else ops.push(mkStyle(t2, { color: color2.hex }, describeTarget(t2) + ' 글자 색 → ' + color2.hex));
      } else if (font2) {
        ops.push(mkStyle(t2, { font: font2 }, describeTarget(t2) + ' 폰트 → ' + font2));
      } else if (/(?:위로|위쪽|올려|올리)/.test(scanText) && /자막|글자|텍스트/.test(scanText)) {
        var upMag = magnitude(scanText);
        ops.push(mkStyle(t2, { yDelta: -0.03 * upMag }, describeTarget(t2) + ' 자막 위로 ' + Math.abs(0.03 * upMag * 100).toFixed(0) + '%'));
      } else if (/(?:아래로|아래쪽|내려|내리)/.test(scanText) && /자막|글자|텍스트/.test(scanText)) {
        var dnMag = magnitude(scanText);
        ops.push(mkStyle(t2, { yDelta: 0.03 * dnMag }, describeTarget(t2) + ' 자막 아래로 ' + Math.abs(0.03 * dnMag * 100).toFixed(0) + '%'));
      } else if (px2 !== null || sizeNum !== null) {
        var num = px2 !== null ? px2 : sizeNum;
        var dom2 = detectDomain(stripFontNames(scanText));
        if (dom2 === 'stroke') {
          ops.push(mkStyle(t2, { stroke: { on: num > 0, width: clamp(num, 0, 24) } }, describeTarget(t2) + ' 테두리 두께 → ' + clamp(num, 0, 24) + 'px'));
        } else if (dom2 === 'shadow') {
          ops.push(mkStyle(t2, { shadow: { on: num > 0, blur: clamp(num, 0, 60) } }, describeTarget(t2) + ' 그림자 블러 → ' + clamp(num, 0, 60)));
        } else {
          ops.push(mkStyle(t2, { size: clamp(num, 24, 160) }, describeTarget(t2) + ' 자막 크기 → ' + clamp(num, 24, 160) + 'px'));
        }
      }
    }

    // 자막 문구 교체는 대상이 없으면 '지금 편집 중인 컷'으로 본다
    ops.forEach(function (o) {
      if (o.type === 'text' && !o.target) {
        var sel = state.selected || 0;
        o.target = { indices: [sel], label: (sel + 1) + '번 컷' };
        o.desc = o.desc.replace(/^전체/, (sel + 1) + '번 컷');
      }
    });

    if (!ops.length) {
      return {
        ok: false,
        message: '명령을 이해하지 못했어요. 예) "2번 컷 3초로 늘려", "전체 자막 노란색 테두리", "자막 위로 조금"'
      };
    }

    // 컷 삭제가 마지막 컷까지 지우는 경우 방어
    var removeOps = ops.filter(function (o) { return o.type === 'remove'; });
    if (removeOps.length) {
      var totalRemove = 0;
      removeOps.forEach(function (o) { totalRemove += (o.target ? o.target.indices.length : 0); });
      if (totalRemove >= state.cuts.length) {
        return { ok: false, message: '모든 컷은 삭제할 수 없어요. 최소 1컷은 남겨 주세요.' };
      }
    }

    return { ok: true, ops: ops, said: text, message: ops.map(function (o) { return o.desc; }).join(' · ') };
  }

  global.ReelsNLP = {
    parse: parseCommand,
    COLORS: COLORS,
    colorNames: COLORS.map(function (c) { return c.names[0]; })
  };
})(typeof window !== 'undefined' ? window : this);
