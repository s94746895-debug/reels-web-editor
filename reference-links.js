/* ============================================================
   reference-links.js
   ------------------------------------------------------------
   쇼핑쇼츠 레퍼런스 원클릭 검색 런처
   키워드 + 기간 + 정렬 → 유튜브 쇼츠 · 틱톡 · 인스타 · 네이버 클립의
   실제 검색/트렌드 주소를 만든다. API 키·서버 없이 주소만 조립한다.

   주소 규칙 (2026-11 기준 확인)
   · 유튜브 : search?search_query=…&sp=<base64 protobuf>
              필터 코드 = SearchFilter{ sort_by(1), filters{ upload_date(1), type(2) } }
              type 9 = Shorts, sort 3 = 조회수(Popularity)
              ※ 쇼츠 + 조회수 정렬 조합은 유튜브가 결과를 주지 않아 만들지 않는다.
              ※ 날짜 정렬(sort 2)은 2026-01 메뉴 개편으로 사라져 기간 필터로 대신한다.
   · 네이버 : search.naver.com … ssc=tab.clip.all&where=clip&query=…
              조회수순 sort=v + nso=p:1d|p:1w|p:1m
              최신순   sort=dd + nso=so:dd,p:…
   · 틱톡   : /search?q= , /tag/… , Creative Center 트렌드(period=7|30)
   · 인스타 : /explore/search/keyword/?q= , /explore/tags/…/ , /reels/
   ============================================================ */
(function (global) {
  'use strict';

  var PERIODS = {
    today: { label: '오늘', ytUpload: 2, naver: 'p:1d', tt: 7 },
    week: { label: '이번 주', ytUpload: 3, naver: 'p:1w', tt: 7 },
    month: { label: '이번 달', ytUpload: 4, naver: 'p:1m', tt: 30 }
  };
  var SORTS = { views: '조회수순', latest: '최신순' };
  var YT_TYPE_SHORTS = 9;

  function enc(s) { return encodeURIComponent(String(s == null ? '' : s)); }

  /* 바이트 → base64 (유튜브 sp 값) */
  function b64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return global.btoa(bin);
  }

  /* 유튜브 검색 필터 코드 만들기 */
  function ytSp(sortBy, uploadDate, type) {
    var body = [];
    if (sortBy) body.push(0x08, sortBy);
    var filters = [];
    if (uploadDate) filters.push(0x08, uploadDate);
    if (type) filters.push(0x10, type);
    if (filters.length) body.push(0x12, filters.length);
    for (var i = 0; i < filters.length; i++) body.push(filters[i]);
    return b64(body);
  }

  function slug(keyword) {
    return String(keyword || '').replace(/[#\s]+/g, '');
  }

  /* 키워드·기간·정렬 → 플랫폼별 링크 묶음 */
  function build(keyword, period, sort) {
    var q = String(keyword == null ? '' : keyword).trim();
    var pKey = PERIODS[period] ? period : 'week';
    var sKey = SORTS[sort] ? sort : 'views';
    var p = PERIODS[pKey];
    var hash = slug(q);

    var ytBase = 'https://www.youtube.com/results?search_query=';
    var ytQuery = q ? q + ' shorts' : 'shorts';
    var shortsUrl = ytBase + enc(ytQuery) + '&sp=' + enc(ytSp(null, p.ytUpload, YT_TYPE_SHORTS));

    var ytMain = sKey === 'views'
      ? {
        label: '인기순 (조회수)',
        url: ytBase + enc(q || '쇼핑') + '&sp=' + enc(ytSp(3, p.ytUpload, null)),
        note: 'Popularity 정렬 + 업로드 ' + p.label
      }
      : {
        label: '최신 업로드',
        url: ytBase + enc(q || '쇼핑') + '&sp=' + enc(ytSp(null, p.ytUpload, null)),
        note: '유튜브가 날짜 정렬을 없애 기간 필터로 대신합니다'
      };

    var naverSort = sKey === 'views' ? 'v' : 'dd';
    var naverNso = sKey === 'views' ? p.naver : 'so:dd,' + p.naver;

    var groups = [
      {
        platform: 'YouTube',
        color: '#ff4d4d',
        glyph: '▶',
        note: '쇼츠는 기간 필터, 인기순은 조회수 정렬',
        items: [
          { label: '쇼츠 검색 (' + p.label + ')', url: shortsUrl, primary: true, note: 'Shorts 필터 + 업로드 ' + p.label },
          ytMain
        ]
      },
      {
        platform: 'TikTok',
        color: '#25f4ee',
        glyph: '♪',
        note: '정렬·기간은 열린 화면의 필터에서 고르세요',
        items: [
          { label: '키워드 검색', url: 'https://www.tiktok.com/search?q=' + enc(q), primary: true, note: '키워드 영상 검색' },
          { label: '해시태그', url: 'https://www.tiktok.com/tag/' + enc(hash), note: '#' + (hash || '키워드') },
          { label: '트렌드 (기간)', url: 'https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/ko?period=' + p.tt, note: 'Creative Center 인기 해시태그 ' + (p.tt === 30 ? '30일' : '7일') }
        ]
      },
      {
        platform: 'Instagram',
        color: '#e1306c',
        glyph: '◎',
        note: '로그인 상태에서 열립니다',
        items: [
          { label: '키워드 검색', url: 'https://www.instagram.com/explore/search/keyword/?q=' + enc(q), primary: true, note: '릴스·게시물 키워드 검색' },
          { label: '해시태그', url: 'https://www.instagram.com/explore/tags/' + enc(hash) + '/', note: '#' + (hash || '키워드') },
          { label: '릴스 피드', url: 'https://www.instagram.com/reels/', note: '추천 릴스' }
        ]
      },
      {
        platform: '네이버 클립',
        color: '#03c75a',
        glyph: '◐',
        note: '조회수순·최신순과 기간을 주소로 넘깁니다',
        items: [
          {
            label: SORTS[sKey] + ' · ' + p.label,
            url: 'https://search.naver.com/search.naver?ssc=tab.clip.all&where=clip&query=' + enc(q) +
              '&sort=' + naverSort + '&nso=' + enc(naverNso),
            primary: true,
            note: '클립검색 ' + SORTS[sKey]
          },
          { label: '클립 홈', url: 'https://clip.naver.com/', note: '네이버 클립 둘러보기' }
        ]
      }
    ];

    return {
      keyword: q,
      period: pKey,
      periodLabel: p.label,
      sort: sKey,
      sortLabel: SORTS[sKey],
      groups: groups,
      primary: groups.map(function (g) {
        return g.items.filter(function (it) { return it.primary; })[0];
      }).filter(Boolean)
    };
  }

  global.RefLauncher = {
    PERIODS: PERIODS,
    SORTS: SORTS,
    build: build,
    ytSp: ytSp,
    slug: slug
  };
})(typeof window !== 'undefined' ? window : this);
