/* ============================================================
   benchmark-generator.js
   ------------------------------------------------------------
   ① 핫 영상 포맷 보드 데이터 (큐레이션)
   ② 벤치마킹 → 후킹 문구·대본·장면 컷 구성 자동 설계 (0원 규칙 엔진)
   외부 크롤링·유료 API 없이 브라우저에서만 동작한다.
   ============================================================ */
(function (global) {
  'use strict';

  var CAT_LABEL = { travel: '여행/나들이', living: '살림/육아', ai: 'AI/부업', shopping: '쇼핑/리뷰' };

  var FORBIDDEN = ['최저가', '1위', '완판', '무조건', '안전인증', '100%', '유일', '최고급', '전액환불'];

  /* ---------------- ① 포맷 보드 ---------------- */
  var FORMATS = [
    /* ---- 여행/나들이 ---- */
    {
      id: 'tr-01', cat: 'travel', periods: ['24h', 'week'],
      title: '0초 풍경 훅 + 가격·날짜 한 줄',
      why: '첫 프레임을 풍경으로 꽉 채우고 0.5초 안에 "언제부터" 정보를 자막으로 던지면 스와이프가 멈춥니다. 정보가 늦으면 이탈.',
      steps: [
        ['0–2.5s', '풍경 와이드 + 줌인'],
        ['2.5–5s', '가격·날짜 자막'],
        ['5–9s', '코스 2~3장면'],
        ['9–12s', '프로필 CTA']
      ],
      caption: '“12월 8일부터”, “스키 없이 눈만”',
      cuts: '5~6컷', len: '2.5~3.2초', motion: '줌인 위주', diff: '쉬움'
    },
    {
      id: 'tr-02', cat: 'travel', periods: ['24h'],
      title: '회피형 훅 (“안 해도 되는”)',
      why: '“스키는 무서운데”처럼 못 하는 이유를 먼저 인정하면 같은 처지의 시청자가 붙습니다. 대안을 주는 구조.',
      steps: [
        ['0–2s', '못 하는 이유 인정'],
        ['2–5s', '대안 한 줄'],
        ['5–10s', '현장 장면'],
        ['10–13s', '동선 정리']
      ],
      caption: '“스키 안 타도”, “눈은 실컷”',
      cuts: '5컷', len: '2.8~3.2초', motion: '패닝', diff: '보통'
    },
    {
      id: 'tr-03', cat: 'travel', periods: ['week'],
      title: '코스 3곳 리스트형',
      why: '저장을 부르는 가장 강한 형식. 한 컷에 한 장소, 자막에 순번을 고정하면 “나중에 보려고” 저장됩니다.',
      steps: [
        ['0–2s', '총 정리 훅 (3곳)'],
        ['2–4s', '1곳'],
        ['4–7s', '2곳'],
        ['7–10s', '3곳 + 지도'],
        ['10–13s', '저장 CTA']
      ],
      caption: '“1곳. OO”, “2곳. OO”',
      cuts: '6~7컷', len: '2.2~3.0초', motion: '고정+줌', diff: '보통'
    },
    {
      id: 'tr-04', cat: 'travel', periods: ['week'],
      title: '1박 2일 타임라인',
      why: '시간 표기가 계속 바뀌면 “끝까지 보는” 이유가 생깁니다. 여행 준비자는 동선을 그대로 따라 쓰려고 봅니다.',
      steps: [
        ['0–2s', '출발 훅'],
        ['2–6s', '오전 동선'],
        ['6–10s', '점심·카페'],
        ['10–14s', '숙소·마무리']
      ],
      caption: '“10:00 도착”, “13:00 점심”',
      cuts: '6~8컷', len: '2.5~3.5초', motion: '좌우 패닝', diff: '어려움'
    },
    {
      id: 'tr-05', cat: 'travel', periods: ['24h', 'week'],
      title: '정보 갭 (“모르고 가면”)',
      why: '주차·입장 마감·예약처럼 실제로 손해 보는 정보를 하나만 꺼내면 댓글로 확인 질문이 붙습니다.',
      steps: [
        ['0–2s', '손해 경고 훅'],
        ['2–5s', '핵심 정보 1개'],
        ['5–9s', '현장 증거 컷'],
        ['9–12s', '질문 유도 CTA']
      ],
      caption: '“이거 모르고 가면”, “주차는 여기”',
      cuts: '5컷', len: '2.6~3.2초', motion: '줌인', diff: '쉬움'
    },
    {
      id: 'tr-06', cat: 'travel', periods: ['week'],
      title: '아이랑 갈 곳 3 (육아 여행)',
      why: '아이 기준(화장실·수유·그늘·이동 거리)을 자막에 넣으면 부모가 저장합니다. 감성만 있으면 저장이 안 됩니다.',
      steps: [
        ['0–2s', '아이 기준 훅'],
        ['2–6s', '장소 1 + 편의 정보'],
        ['6–9s', '장소 2'],
        ['9–12s', '장소 3 + 준비물']
      ],
      caption: '“기저귀실 있음”, “그늘 많아요”',
      cuts: '6컷', len: '2.6~3.0초', motion: '고정', diff: '보통'
    },
    {
      id: 'tr-07', cat: 'travel', periods: ['24h'],
      title: '비 오는 날 대체 코스',
      why: '날씨 검색량이 튀는 날 바로 먹히는 실시간형. 오늘 날씨를 첫 자막에 넣으면 체류가 늘어납니다.',
      steps: [
        ['0–2s', '오늘 날씨 훅'],
        ['2–5s', '실내 1'],
        ['5–8s', '실내 2'],
        ['8–11s', '동선·주차']
      ],
      caption: '“오늘 비 와도”, “실내 2곳”',
      cuts: '5컷', len: '2.4~3.0초', motion: '줌아웃', diff: '쉬움'
    },

    /* ---- 살림/육아 ---- */
    {
      id: 'lv-01', cat: 'living', periods: ['24h', 'week'],
      title: '전후 비교 (Before → After)',
      why: '같은 구도에서 전/후를 붙이면 효과가 즉시 보입니다. 설명보다 컷 두 개가 강합니다.',
      steps: [
        ['0–2s', 'Before 컷'],
        ['2–3s', '전환 (휙)'],
        ['3–6s', 'After 컷'],
        ['6–9s', '사용법 한 줄']
      ],
      caption: '“쓰기 전”, “3분 뒤”',
      cuts: '5컷', len: '2.2~3.0초', motion: '고정', diff: '쉬움'
    },
    {
      id: 'lv-02', cat: 'living', periods: ['week'],
      title: '육아템 실사용 후기',
      why: '스펙 나열은 안 봅니다. “하루에 몇 번 쓰는지” 같은 사용 빈도와 불편했던 점을 말해야 신뢰가 생깁니다.',
      steps: [
        ['0–2s', '한 달 결론 훅'],
        ['2–5s', '쓰는 장면'],
        ['5–8s', '아쉬운 점 1개'],
        ['8–11s', '추천 대상']
      ],
      caption: '“한 달 써봤어요”, “이건 아쉬움”',
      cuts: '6컷', len: '2.8~3.4초', motion: '줌인', diff: '보통'
    },
    {
      id: 'lv-03', cat: 'living', periods: ['24h'],
      title: '가격 먼저 (얼마인지 3초 안에)',
      why: '생활용품은 가격이 곧 후킹입니다. “이게 얼마게요”를 0~2초에 던지고 쓰임을 뒤에 붙입니다.',
      steps: [
        ['0–2s', '가격 훅 + 제품'],
        ['2–5s', '쓰임 1'],
        ['5–8s', '쓰임 2'],
        ['8–10s', '구매 정보 CTA']
      ],
      caption: '“이게 3천원대”, “두 개 샀어요”',
      cuts: '5컷', len: '2.2~2.8초', motion: '고정', diff: '쉬움'
    },
    {
      id: 'lv-04', cat: 'living', periods: ['week'],
      title: '10분 루틴 압축',
      why: '긴 과정을 10초로 압축하면 “나도 할 수 있겠다”가 됩니다. 자막에 분 단위를 계속 갱신하세요.',
      steps: [
        ['0–2s', '루틴 선언'],
        ['2–6s', '1~3단계'],
        ['6–9s', '4~5단계'],
        ['9–12s', '결과 + 저장 CTA']
      ],
      caption: '“1분: 창문”, “7분: 정리”',
      cuts: '7컷', len: '2.0~2.8초', motion: '타임랩스감 줌', diff: '보통'
    },
    {
      id: 'lv-05', cat: 'living', periods: ['24h', 'week'],
      title: '생활 꿀팁 정보 갭',
      why: '“이거 모르면 계속 손해” 구조. 하나의 팁을 3단계로 쪼개 보여 주면 끝까지 봅니다.',
      steps: [
        ['0–2s', '손해 경고'],
        ['2–5s', '방법 1단계'],
        ['5–8s', '2·3단계'],
        ['8–10s', '결과 컷']
      ],
      caption: '“이렇게 하세요”, “반만 쓰면 돼요”',
      cuts: '5컷', len: '2.4~3.0초', motion: '손 클로즈업 줌', diff: '쉬움'
    },
    {
      id: 'lv-06', cat: 'living', periods: ['week'],
      title: '아침 루틴 브이로그 (자막 중심)',
      why: '말 없이 자막만으로 시간을 넘기는 형식. 소리가 꺼진 상태로 보는 시청자를 잡습니다.',
      steps: [
        ['0–2s', '기상 시간 자막'],
        ['2–7s', '준비 과정 3컷'],
        ['7–10s', '나가기 직전'],
        ['10–12s', '한 줄 마무리']
      ],
      caption: '“06:40 기상”, “10분 컷”',
      cuts: '6~8컷', len: '1.8~2.4초', motion: '고정', diff: '보통'
    },
    {
      id: 'lv-07', cat: 'living', periods: ['24h'],
      title: '실패담 먼저 (역후킹)',
      why: '“이거 사서 후회한 이유”로 시작하면 광고 피로가 줄어듭니다. 마지막에 대안을 주면 저장으로 이어집니다.',
      steps: [
        ['0–2s', '실패 선언'],
        ['2–6s', '이유 2가지'],
        ['6–9s', '대안 제시'],
        ['9–11s', '질문 CTA']
      ],
      caption: '“사지 마세요”, “이건 괜찮아요”',
      cuts: '5컷', len: '2.6~3.2초', motion: '줌아웃', diff: '보통'
    },

    /* ---- AI/부업 ---- */
    {
      id: 'ai-01', cat: 'ai', periods: ['24h', 'week'],
      title: '결과물 먼저 (Result First)',
      why: '과정 설명부터 하면 이탈합니다. 완성된 결과를 0~2초에 보여 주고 “이걸 어떻게?”로 끌고 갑니다.',
      steps: [
        ['0–2s', '완성 결과 화면'],
        ['2–5s', '걸린 시간·비용'],
        ['5–9s', '도구 2~3개'],
        ['9–12s', '순서 요약 CTA']
      ],
      caption: '“하루 만에”, “돈은 0원”',
      cuts: '6컷', len: '2.5~3.2초', motion: '화면 줌인', diff: '보통'
    },
    {
      id: 'ai-02', cat: 'ai', periods: ['week'],
      title: '퇴근 후 2시간 루틴',
      why: '직장인 시청자는 “내가 쓸 수 있는 시간”에 반응합니다. 시간 예산을 자막으로 계속 보여 주세요.',
      steps: [
        ['0–2s', '시간 예산 훅'],
        ['2–6s', '1시간: 준비'],
        ['6–10s', '2시간: 실행'],
        ['10–13s', '결과 + 다음 편 예고']
      ],
      caption: '“20:30 시작”, “2시간 컷”',
      cuts: '6~7컷', len: '2.4~3.0초', motion: '고정', diff: '보통'
    },
    {
      id: 'ai-03', cat: 'ai', periods: ['24h'],
      title: '무료 툴 3개 리스트',
      why: '“무료”와 “3개”는 저장을 부르는 조합. 각 툴을 한 컷씩 끊고 화면에 이름을 고정합니다.',
      steps: [
        ['0–2s', '총 3개 훅'],
        ['2–5s', '툴1'],
        ['5–8s', '툴2'],
        ['8–11s', '툴3 + 링크 CTA']
      ],
      caption: '“1. OO”, “2. OO”',
      cuts: '5컷', len: '2.4~2.8초', motion: '화면 전환', diff: '쉬움'
    },
    {
      id: 'ai-04', cat: 'ai', periods: ['week'],
      title: '프롬프트 공개',
      why: '프롬프트 전문을 자막으로 천천히 보여 주면 캡처·저장이 발생합니다. 속도를 일부러 늦추세요.',
      steps: [
        ['0–2s', '결과 훅'],
        ['2–6s', '프롬프트 1~2줄'],
        ['6–9s', '적용 결과'],
        ['9–11s', '복사 유도 CTA']
      ],
      caption: '“이 문장 그대로”, “붙여넣기만”',
      cuts: '6컷', len: '3.0~3.6초', motion: '고정', diff: '쉬움'
    },
    {
      id: 'ai-05', cat: 'ai', periods: ['week'],
      title: '수익 여정 (숫자 공개)',
      why: '구체적 숫자와 기간을 함께 보여 주면 신뢰가 생깁니다. 단, 보장처럼 들리는 표현은 피해야 합니다.',
      steps: [
        ['0–2s', '기간·결과 훅'],
        ['2–6s', '첫 시도'],
        ['6–10s', '바꾼 것 2가지'],
        ['10–13s', '현재 상태 + 안내']
      ],
      caption: '“3주 차”, “바꾼 건 두 개”',
      cuts: '6컷', len: '2.8~3.4초', motion: '줌인', diff: '어려움'
    },
    {
      id: 'ai-06', cat: 'ai', periods: ['24h'],
      title: '과정 3배속 (스크린 녹화)',
      why: 'AI 작업은 화면이 곧 증거. 커서 움직임을 2~3배속으로 압축하면 “진짜 되네”가 남습니다.',
      steps: [
        ['0–2s', '결과 1줄 훅'],
        ['2–8s', '3배속 과정'],
        ['8–11s', '결과 비교'],
        ['11–13s', '저장 CTA']
      ],
      caption: '“3배속으로 보세요”, “클릭 3번”',
      cuts: '5~6컷', len: '2.2~3.0초', motion: '고정(녹화)', diff: '보통'
    },
    {
      id: 'ai-07', cat: 'ai', periods: ['24h', 'week'],
      title: '0원 자동화 선언',
      why: '“구독 안 하고” 같은 비용 회피 훅은 클릭률이 높습니다. 대신 실제로 무료인 경로를 정확히 보여 줘야 합니다.',
      steps: [
        ['0–2s', '0원 선언'],
        ['2–5s', '무료 도구'],
        ['5–9s', '자동화 순서'],
        ['9–12s', '결과']
      ],
      caption: '“결제 없이”, “이 조합이면 돼요”',
      cuts: '5컷', len: '2.6~3.2초', motion: '화면 줌', diff: '보통'
    },

    /* ---- 쇼핑/리뷰 ---- */
    {
      id: 'sh-01', cat: 'shopping', periods: ['24h', 'week'],
      title: '한 달 후기 결론',
      why: '리뷰는 결론을 먼저 말해야 합니다. “좋아요”보다 “누구에게 맞는지”를 말할 때 저장됩니다.',
      steps: [
        ['0–2s', '결론 훅'],
        ['2–5s', '좋았던 점 2개'],
        ['5–8s', '아쉬운 점 1개'],
        ['8–10s', '추천 대상']
      ],
      caption: '“한 달 써봤어요”, “이런 분께”',
      cuts: '6컷', len: '2.8~3.4초', motion: '줌인', diff: '쉬움'
    },
    {
      id: 'sh-02', cat: 'shopping', periods: ['24h'],
      title: '가격 대비 비교 (A vs B)',
      why: '두 제품을 같은 구도로 번갈아 보여 주면 비교가 즉시 됩니다. 자막에 차이만 남기세요.',
      steps: [
        ['0–2s', '가격 훅'],
        ['2–5s', 'A 특징'],
        ['5–8s', 'B 특징'],
        ['8–10s', '결론']
      ],
      caption: '“A는 이게 좋고”, “B는 이게 아쉬워요”',
      cuts: '6컷', len: '2.6~3.0초', motion: '고정', diff: '보통'
    },
    {
      id: 'sh-03', cat: 'shopping', periods: ['24h'],
      title: '언박싱 3초 훅',
      why: '개봉 첫 장면은 클릭을 정당화합니다. 다만 제품이 늦게 나오면 이탈하니 0.5초 안에 보여 주세요.',
      steps: [
        ['0–1.5s', '박스 개봉'],
        ['1.5–4s', '제품 첫인상'],
        ['4–8s', '디테일 2컷'],
        ['8–10s', '가격·링크 CTA']
      ],
      caption: '“도착했어요”, “첫인상은”',
      cuts: '5컷', len: '2.0~2.8초', motion: '줌아웃', diff: '쉬움'
    },
    {
      id: 'sh-04', cat: 'shopping', periods: ['week'],
      title: '사기 전 체크 3',
      why: '구매 직전 검색어(“사기 전”)를 잡는 포맷. 체크리스트 3개를 고정 자막으로 보여 주세요.',
      steps: [
        ['0–2s', '경고 훅'],
        ['2–5s', '체크1'],
        ['5–8s', '체크2'],
        ['8–11s', '체크3 + 저장']
      ],
      caption: '“1. 사이즈”, “2. 소재”',
      cuts: '6컷', len: '2.4~3.0초', motion: '고정', diff: '쉬움'
    },
    {
      id: 'sh-05', cat: 'shopping', periods: ['week'],
      title: '실사용 3일 브이로그형',
      why: '하루씩 끊어 보여 주면 사용 맥락이 생깁니다. “3일 차” 같은 자막이 리듬을 만듭니다.',
      steps: [
        ['0–2s', '3일 결론 훅'],
        ['2–6s', '1일 차'],
        ['6–9s', '2·3일 차'],
        ['9–11s', '총평']
      ],
      caption: '“1일 차”, “3일 차”',
      cuts: '6컷', len: '2.4~3.0초', motion: '패닝', diff: '보통'
    },
    {
      id: 'sh-06', cat: 'shopping', periods: ['24h'],
      title: '솔직 후기 (반품 고민)',
      why: '불편을 먼저 꺼내면 광고 냄새가 줄고 신뢰가 올라갑니다. 마지막에 “그래도 산다면” 기준을 주세요.',
      steps: [
        ['0–2s', '반품 고민 훅'],
        ['2–6s', '불편 2가지'],
        ['6–9s', '그래도 괜찮은 점'],
        ['9–11s', '기준 제시']
      ],
      caption: '“반품할 뻔했어요”, “이건 좋아요”',
      cuts: '5컷', len: '2.8~3.2초', motion: '줌인', diff: '보통'
    },
    {
      id: 'sh-07', cat: 'shopping', periods: ['week'],
      title: '디테일 클로즈업 3연타',
      why: '질감·마감을 3초 동안 연속 클로즈업하면 “실물이 궁금하다”가 해소됩니다. 자막은 최소로.',
      steps: [
        ['0–3s', '디테일 3컷'],
        ['3–6s', '크기 비교'],
        ['6–9s', '사용 장면'],
        ['9–10s', 'CTA']
      ],
      caption: '“마감 이 정도”, “손바닥만 해요”',
      cuts: '5컷', len: '1.8~2.6초', motion: '느린 줌', diff: '쉬움'
    },

    /* ---- 쇼핑쇼츠 전용 (상품명·정가·할인가로 컷까지 자동 생성) ---- */
    {
      id: 'sc-01', cat: 'shopping', shop: true, periods: ['24h', 'week'],
      title: '가격 충격형 (정가 → 할인가)',
      why: '정가와 할인가를 첫 2초에 같이 던지면 “얼마나 싼지”가 바로 계산됩니다. 숫자를 바꾸면 매번 새 영상이 됩니다.',
      who: '쿠팡 · 올리브영',
      steps: [
        ['0–2.8s', '정가 → 할인가 자막'],
        ['2.8–5.4s', '할인 폭·차액'],
        ['5.4–8.2s', '쓰는 장면'],
        ['8.2–13s', '가격 재확인 + 저장']
      ],
      caption: '“49,000원인데 지금 29,000원”',
      cuts: '5컷', len: '2.4~2.8초', motion: '줌인', diff: '쉬움',
      tpl: [
        { sub: ['{product} 정가 {orig}원인데', '지금 {sale}원이에요'], narr: '{product} 정가는 {orig}원인데 지금 {sale}원이에요.', shot: '제품 전체샷 + 가격 2줄 자막, 첫 1초에 숫자 고정', dur: 2.8, motion: 'push_in' },
        { sub: ['{rate}% 내려서', '{save}원 차이'], narr: '정가에서 {save}원이 빠졌어요. {rate}% 할인이에요.', shot: '가격표·장바구니 화면 클로즈업', dur: 2.6, motion: 'push_in' },
        { sub: ['{feature}', '{platform}에서 봤어요'], subAlt: ['{platform}에서', '{sale}원에 팔아요'], narr: '{feature}', narrAlt: '{platform}에서 {sale}원에 팔고 있어요.', shot: '실사용 장면 2컷', dur: 2.8, motion: 'pan_left' },
        { sub: ['같은 제품인데', '가격만 다시'], narr: '같은 제품인데 가격만 다시 보여 드릴게요.', shot: '가격 자막 한 번 더 + 제품 컷', dur: 2.4, motion: 'none' },
        { sub: ['저장해두고', '가격 확인하세요'], narr: '저장해 두고 {platform}에서 가격 확인해 보세요.', shot: '마지막 컷: 제품 + 저장 유도', dur: 2.6, motion: 'pull_out' }
      ]
    },
    {
      id: 'sc-02', cat: 'shopping', shop: true, periods: ['24h', 'week'],
      title: '2종 비교형 (A vs B)',
      why: '같은 구도로 A/B를 번갈아 붙이고 가격 차이만 자막에 남기면 “뭘 사야 하나”가 바로 풀립니다.',
      who: '무신사 · 쿠팡',
      steps: [
        ['0–2.8s', '비교 선언'],
        ['2.8–8.2s', 'A 특징·가격'],
        ['5.6–8.2s', 'B 특징'],
        ['8.2–11s', '차이·결론'],
        ['11–13.6s', '저장 CTA']
      ],
      caption: '“A는 29,000원, B는 39,000원”',
      cuts: '6컷', len: '2.4~2.8초', motion: '좌우 패닝', diff: '보통',
      tpl: [
        { sub: ['{product} 살 때', '고민되는 두 개'], narr: '{product} 살 때 제일 많이 고민하는 두 개를 붙여 봤어요.', shot: '두 제품 나란히 놓기', dur: 2.8, motion: 'push_in' },
        { sub: ['A. {product}', '{sale}원 · {rate}% 할인'], narr: 'A는 {product}, 지금 {sale}원이에요.', shot: 'A 제품 + 가격 자막', dur: 2.8, motion: 'pan_left' },
        { sub: ['B. 비교 모델', '이름·가격은 여기에'], narr: 'B는 비교할 모델 이름과 가격을 적어 주세요.', shot: 'B 제품을 같은 구도로', dur: 2.6, motion: 'none' },
        { sub: ['차이는 {save}원', '구성에서 갈려요'], narr: 'A는 정가보다 {save}원 싸게 살 수 있어요.', shot: 'A·B 디테일 번갈아', dur: 2.8, motion: 'pan_right' },
        { sub: ['{feature}', '이건 A가 나아요'], subAlt: ['결론은 A', '가격이 더 낮아요'], narr: '{feature}', narrAlt: '결론은 A예요. 같은 구성이면 가격이 더 낮아요.', shot: 'A 쪽 사용 장면', dur: 2.6, motion: 'push_in' },
        { sub: ['저장해두고', '직접 비교하세요'], narr: '저장해 두고 직접 비교해 보세요.', shot: '두 제품 나란히 + 저장 유도', dur: 2.6, motion: 'pull_out' }
      ]
    },
    {
      id: 'sc-03', cat: 'shopping', shop: true, periods: ['week'],
      title: '단점 먼저 솔직형',
      why: '아쉬운 점을 먼저 꺼내면 광고 냄새가 줄고 끝까지 봅니다. 마지막에 “그래도 사는 이유”를 가격으로 붙이세요.',
      who: '쿠팡 · 올리브영',
      steps: [
        ['0–2.8s', '단점 고백 훅'],
        ['2.8–5.4s', '불편 2가지'],
        ['5.4–8.2s', '그래도 좋은 점'],
        ['8.2–10.8s', '추천 대상·저장']
      ],
      caption: '“이건 좀 아쉬워요”',
      cuts: '5컷', len: '2.4~2.8초', motion: '줌인', diff: '보통',
      tpl: [
        { sub: ['{product} 이건 좀', '아쉬워요'], narr: '{product} 먼저 아쉬운 점부터 말할게요.', shot: '단점 부위 클로즈업', dur: 2.8, motion: 'push_in' },
        { sub: ['불편한 점', '두 가지예요'], narr: '불편했던 건 두 가지였어요.', shot: '불편한 장면 2컷', dur: 2.6, motion: 'pan_left' },
        { sub: ['그래도 {sale}원이면', '납득돼요'], narr: '그래도 {sale}원이면 납득되는 부분이 있어요.', shot: '가격 자막 + 제품', dur: 2.8, motion: 'push_in' },
        { sub: ['좋았던 건', '{feature}'], subAlt: ['좋았던 건', '{rate}% 가격이에요'], narr: '{feature}', narrAlt: '제일 좋았던 건 {rate}% 빠진 가격이에요.', shot: '좋았던 부위 클로즈업', dur: 2.6, motion: 'none' },
        { sub: ['이런 분께 맞아요', '저장해두세요'], narr: '이런 분께는 잘 맞을 것 같아요. 저장해 두세요.', shot: '실사용 장면 + 저장 유도', dur: 2.6, motion: 'pull_out' }
      ]
    },
    {
      id: 'sc-04', cat: 'shopping', shop: true, periods: ['24h'],
      title: '할인 마감형 (지금 확인)',
      why: '가격과 마감을 한 화면에 붙이면 저장보다 지금 클릭이 납니다. 숫자와 기한을 자막에 고정하세요.',
      who: '쿠팡 · 카톡선물하기',
      steps: [
        ['0–2.6s', '가격 + 마감 훅'],
        ['2.6–5.0s', '할인 폭'],
        ['5.0–7.6s', '플랫폼 혜택'],
        ['7.6–12.8s', '확인·저장 CTA']
      ],
      caption: '“29,000원, 마감 전에”',
      cuts: '5컷', len: '2.2~2.6초', motion: '줌인', diff: '쉬움',
      tpl: [
        { sub: ['{sale}원이에요', '마감 전에 보세요'], narr: '{product} 지금 {sale}원이에요. 마감 전에 확인하세요.', shot: '가격 자막 + 제품 전체샷', dur: 2.6, motion: 'push_in' },
        { sub: ['{orig}원에서', '{save}원 내렸어요'], narr: '정가 {orig}원에서 {save}원 내렸어요.', shot: '가격표 클로즈업', dur: 2.4, motion: 'push_in' },
        { sub: ['{platform} 혜택까지', '챙기세요'], narr: '{platform} 혜택까지 챙기면 더 싸져요.', shot: '혜택·쿠폰 화면 캡처', dur: 2.6, motion: 'pan_left' },
        { sub: ['{feature}', '이게 끝이에요'], subAlt: ['{rate}% 할인', '숫자 그대로예요'], narr: '{feature}', narrAlt: '{rate}% 할인, 숫자 그대로예요.', shot: '실사용 장면', dur: 2.6, motion: 'none' },
        { sub: ['지금 확인하고', '저장해두세요'], narr: '지금 {platform}에서 확인하고 저장해 두세요.', shot: '마지막 컷: 구매 동선 + 저장', dur: 2.6, motion: 'pull_out' }
      ]
    },
    {
      id: 'sc-05', cat: 'shopping', shop: true, periods: ['24h', 'week'],
      title: '선물 개봉형',
      why: '받는 사람 반응이 먼저 나오면 “누구에게 보낼지”가 떠오릅니다. 가격은 마지막에 붙이세요.',
      who: '카톡선물하기 · 올리브영',
      steps: [
        ['0–2.6s', '개봉 반응 훅'],
        ['2.6–5.4s', '구성품'],
        ['5.4–8.0s', '쓰는 장면'],
        ['8.0–12.8s', '가격 + 선물 CTA']
      ],
      caption: '“받자마자 이 표정”',
      cuts: '5컷', len: '2.4~2.8초', motion: '줌아웃', diff: '보통',
      tpl: [
        { sub: ['{product} 받은 날', '표정이 이래요'], narr: '{product} 선물 받은 날 반응이에요.', shot: '개봉 순간 리액션', dur: 2.6, motion: 'push_in' },
        { sub: ['구성은', '이렇게 와요'], narr: '구성은 이렇게 와요.', shot: '구성품 펼치기 (탑샷)', dur: 2.8, motion: 'pull_out' },
        { sub: ['{feature}', '선물로 좋아요'], subAlt: ['{sale}원이면', '선물로 괜찮아요'], narr: '{feature}', narrAlt: '{sale}원이면 선물로 괜찮아요.', shot: '사용 장면', dur: 2.6, motion: 'pan_left' },
        { sub: ['{orig}원인데', '{sale}원이에요'], narr: '정가 {orig}원인데 지금 {sale}원이에요.', shot: '가격 자막 + 제품', dur: 2.4, motion: 'none' },
        { sub: ['{platform}에서', '바로 보내세요'], narr: '{platform}에서 바로 보낼 수 있어요.', shot: '선물하기 화면 + 저장 유도', dur: 2.6, motion: 'push_in' }
      ]
    },
    {
      id: 'sc-06', cat: 'shopping', shop: true, periods: ['week'],
      title: '한 제품 3가지 사용법',
      why: '한 제품을 세 가지 경우에 써 보여 주면 “내 상황에 맞나”가 해결됩니다. 같은 제품, 다른 조합.',
      who: '무신사 · 올리브영',
      steps: [
        ['0–2.6s', '제품 훅'],
        ['2.6–5.2s', '1번 사용'],
        ['5.2–7.8s', '2번 사용'],
        ['7.8–10.4s', '3번 사용'],
        ['10.4–13s', '가격·저장']
      ],
      caption: '“이거 하나로 3가지”',
      cuts: '6컷', len: '2.2~2.6초', motion: '패닝', diff: '보통',
      tpl: [
        { sub: ['{product} 하나로', '세 번 바꿔 봤어요'], narr: '{product} 하나로 세 가지 경우에 써 봤어요.', shot: '제품 전체샷', dur: 2.6, motion: 'push_in' },
        { sub: ['1. 첫 번째', '{feature}'], subAlt: ['1. 첫 번째', '기본 조합'], narr: '첫 번째는 기본 조합이에요.', shot: '첫 번째 사용·착장 컷', dur: 2.6, motion: 'pan_left' },
        { sub: ['2. 두 번째', '{sale}원 그대로'], narr: '같은 제품, 두 번째 조합이에요.', shot: '두 번째 컷', dur: 2.6, motion: 'pan_right' },
        { sub: ['3. 세 번째', '이게 제일 나아요'], narr: '세 번째가 제일 마음에 들었어요.', shot: '세 번째 컷', dur: 2.6, motion: 'push_in' },
        { sub: ['{orig}원 →', '{sale}원'], narr: '정가 {orig}원에서 {sale}원이에요.', shot: '가격 자막', dur: 2.4, motion: 'none' },
        { sub: ['저장해두고', '골라 쓰세요'], narr: '저장해 두고 골라 쓰세요.', shot: '세 컷 다시 빠르게 + 저장 CTA', dur: 2.6, motion: 'pull_out' }
      ]
    }
  ];

  /* ---------------- ② 후킹 문구 템플릿 ---------------- */
  var HOOKS = {
    travel: [
      ['{topic} 찾고 있다면', '이 순서로 가세요'],
      ['{topic}, 이거 모르고', '가면 아쉬워요'],
      ['스키 안 타도', '{key}는 실컷'],
      ['{audience}라면', '{topic} 이거 보세요'],
      ['{topic} 딱 한 번', '다녀온 결론']
    ],
    living: [
      ['{topic} 하나로', '살림이 30분 줄었어요'],
      ['{topic}, 진작', '살 걸 그랬어요'],
      ['{topic} 이렇게 쓰면', '두 배로 씁니다'],
      ['{topic} 사기 전에', '이것만 보세요'],
      ['{topic} 한 달', '써본 솔직 후기']
    ],
    ai: [
      ['{topic}, AI로', '하루 만에 끝냈어요'],
      ['퇴근 후 2시간으로', '{topic}'],
      ['{topic} 하려면', '돈 안 들어요'],
      ['AI한테 {topic}', '시켰더니 이렇게'],
      ['{topic} 자동화는', '이 3단계면 돼요']
    ],
    shopping: [
      ['{topic} 한 달', '써보고 남은 결론'],
      ['{topic}, 이 가격이면', '반칙이죠'],
      ['{topic} 사기 전에', '3가지만 보세요'],
      ['{topic} 실사용 3일', '솔직 후기'],
      ['{topic} 바꾸고', '달라진 것']
    ]
  };

  var BODY = {
    travel: [
      { l1: '{audience}라면', l2: '{topic} 고민되죠', n: '{audience} 입장에서 제일 고민되는 부분이에요.', shot: '이동·입구 등 상황 와이드 컷' },
      { l1: '핵심은 {key}', l2: '이거 하나예요', n: '제가 본 건 {key} 하나였어요.', shot: '핵심 장소 미디엄 + 천천히 줌인' },
      { l1: '{key2}까지', l2: '한 번에 됩니다', n: '{key2}까지 붙여서 다녀왔어요.', shot: '음식·체험 클로즈업' },
      { l1: '직접 가보니', l2: '동선이 편했어요', n: '실제로 걸어보니 동선이 짧았어요.', shot: '지도·표지판 클로즈업' },
      { l1: '주차·입장은', l2: '이렇게 하세요', n: '주차랑 입장은 미리 확인하는 게 좋아요.', shot: '안내판·데스크 컷' }
    ],
    living: [
      { l1: '{audience}라면', l2: '이거 한 번 보세요', n: '{audience}라면 한 번쯤 겪는 문제예요.', shot: '문제 상황 (지저분한 전 모습)' },
      { l1: '핵심은 {key}', l2: '이거 하나예요', n: '결국 {key} 하나가 제일 컸어요.', shot: '손 클로즈업 사용 장면' },
      { l1: '{key2}', l2: '이렇게 쓰면 돼요', n: '{key2}는 이렇게 쓰면 돼요.', shot: '사용 순서 2컷 연결' },
      { l1: '하루에', l2: '몇 번 쓰는지 보세요', n: '하루에 몇 번 쓰는지가 기준이에요.', shot: '반복 사용 장면 타임랩스' },
      { l1: '아쉬운 점도', l2: '있어요', n: '아쉬운 점도 있어서 같이 말할게요.', shot: '단점 부위 클로즈업' }
    ],
    ai: [
      { l1: '{audience}라면', l2: '이 순서로 하세요', n: '{audience}한테 맞는 순서로 정리했어요.', shot: '작업 화면 전체 (스크린)' },
      { l1: '핵심은 {key}', l2: '이거 하나예요', n: '핵심은 {key} 하나예요.', shot: '도구 UI 클로즈업' },
      { l1: '{key2}는', l2: '이렇게 하면 돼요', n: '{key2}는 이렇게 처리하면 됩니다.', shot: '클릭·타이핑 장면 3배속' },
      { l1: '걸린 시간은', l2: '이 정도예요', n: '실제로 걸린 시간은 이 정도예요.', shot: '타이머·결과 화면' },
      { l1: '돈은', l2: '안 들었어요', n: '결제한 건 없어요. 무료 범위에서 끝냈습니다.', shot: '무료 플랜 화면' }
    ],
    shopping: [
      { l1: '{audience}라면', l2: '이거 보세요', n: '{audience}라면 판단이 갈리는 부분이에요.', shot: '제품 전체샷' },
      { l1: '좋았던 건', l2: '{key}', n: '좋았던 건 {key}였어요.', shot: '디테일 클로즈업' },
      { l1: '{key2}', l2: '이건 아쉬워요', n: '{key2}는 좀 아쉬웠어요.', shot: '단점 부위 클로즈업' },
      { l1: '한 달 쓰니', l2: '차이가 보여요', n: '한 달 쓰니까 차이가 확실히 보여요.', shot: '사용 전/후 비교' },
      { l1: '이런 분께', l2: '맞아요', n: '이런 분께는 잘 맞을 것 같아요.', shot: '실사용 장면' }
    ]
  };

  var CTA_LINES = {
    friendly: [['저장해두고', '필요할 때 보세요'], ['댓글에', '질문 주세요']],
    info: [['자세한 정보는', '프로필에 있어요'], ['저장해 두세요', '나중에 필요합니다']],
    empathy: [['같이 고민하는 분께', '도움이 되면 좋겠어요'], ['저장해두고', '천천히 보세요']],
    bold: [['일단 저장', '나중에 보세요'], ['지금 안 보면', '또 잊어요']]
  };

  /* ---------------- 유틸 ---------------- */
  var STOP = ['그리고', '하지만', '그래서', '위한', '대한', '있는', '없는', '하는', '되는', '이런', '저런', '정말', '너무', '그냥', '약간', '조금', '때문', '경우', '사람', '영상', '릴스', '숏폼', '자막', '컷', '초', '링크', '프로필', '리틀리', '이거', '저거', '그거', '우리', '제가', '내가', '하면', '해보니', '입니다', '합니다'];

  function stripParticle(w) {
    var suf = ['으로서', '으로써', '에서는', '에게서', '이라고', '라는', '으로', '에서', '부터', '까지', '보다', '처럼', '에게', '한테', '이랑', '하고', '에는', '에도', '만큼', '이나', '거나', '은', '는', '이', '가', '을', '를', '에', '의', '도', '로', '와', '과', '랑', '만'];
    for (var i = 0; i < suf.length; i++) {
      if (w.length > suf[i].length + 1 && w.slice(-suf[i].length) === suf[i]) return w.slice(0, -suf[i].length);
    }
    return w;
  }

  function keywords(text) {
    if (!text) return [];
    var raw = String(text).split(/[^가-힣a-zA-Z0-9]+/);
    var freq = {};
    raw.forEach(function (w) {
      w = stripParticle(w.trim());
      if (w.length < 2 || w.length > 12) return;
      if (/^\d+$/.test(w)) return;
      if (STOP.indexOf(w) !== -1) return;
      freq[w] = (freq[w] || 0) + 1;
    });
    return Object.keys(freq).sort(function (a, b) {
      var sa = freq[a] * 3 + a.length, sb = freq[b] * 3 + b.length;
      return sb - sa;
    });
  }

  /* 받침 판정 — 한글은 유니코드 계산, 숫자·영문은 읽는 소리 기준, 그 밖의 글자는 받침 없음으로 본다 */
  var DIGIT_BATCHIM = { '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false };
  var LATIN_BATCHIM = { l: true, m: true, n: true, r: true };

  function hasBatchim(str) {
    var s = String(str == null ? '' : str).replace(/[\s"'’”\)\]\}>,.!?~·…:;]+$/, '');
    if (!s) return false;
    var last = s.charAt(s.length - 1);
    if (last >= '0' && last <= '9') return !!DIGIT_BATCHIM[last];
    var code = s.charCodeAt(s.length - 1);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
    var lower = last.toLowerCase();
    if (LATIN_BATCHIM.hasOwnProperty(lower)) return true;
    return false;
  }

  /* 조사 자동 선택: 받침이 있으면 withBatchim, 없으면 withoutBatchim */
  function withJosa(word, withBatchim, withoutBatchim) {
    return String(word == null ? '' : word) + (hasBatchim(word) ? withBatchim : withoutBatchim);
  }

  /* 조사 쌍 [받침 있을 때, 받침 없을 때] — 긴 것부터 검사한다 */
  var JOSA_PAIRS = [
    ['이라면', '라면'], ['이에요', '예요'], ['이랑', '랑'],
    ['은', '는'], ['을', '를'], ['과', '와'], ['이', '가']
  ];

  /* 자리표시자 바로 뒤에 붙은 조사를 찾아 받침에 맞는 형태와 소비할 글자 수를 돌려준다 */
  function pickJosa(rest, word) {
    for (var i = 0; i < JOSA_PAIRS.length; i++) {
      var withB = JOSA_PAIRS[i][0], noB = JOSA_PAIRS[i][1], hit = '';
      if (rest.slice(0, withB.length) === withB) hit = withB;
      else if (rest.slice(0, noB.length) === noB) hit = noB;
      if (!hit) continue;
      /* 한 글자 조사(이/가)는 뒤에 한글이 이어지면 조사가 아니다 (예: '이렇게') */
      if (hit.length === 1 && /[가-힣]/.test(rest.charAt(1))) continue;
      return { text: hasBatchim(word) ? withB : noB, length: hit.length };
    }
    return { text: '', length: 0 };
  }

  /* 템플릿 치환: '{topic}은' '{audience}라면'처럼 붙은 조사까지 받침에 맞춰 고른다 */
  function fillTpl(tpl, ctx) {
    var s = String(tpl == null ? '' : tpl);
    var vars = ctx || {};
    var out = '', i = 0;
    while (i < s.length) {
      var open = s.indexOf('{', i);
      if (open === -1) { out += s.slice(i); break; }
      var close = s.indexOf('}', open);
      if (close === -1) { out += s.slice(i); break; }
      out += s.slice(i, open);
      var name = s.slice(open + 1, close);
      if (Object.prototype.hasOwnProperty.call(vars, name)) {
        var word = String(vars[name] == null ? '' : vars[name]);
        var josa = pickJosa(s.slice(close + 1), word);
        out += word + josa.text;
        i = close + 1 + josa.length;
      } else {
        out += s.slice(open, close + 1);
        i = close + 1;
      }
    }
    return out;
  }

  function fit(text, max) {
    text = String(text || '').trim();
    if (text.length <= max) return text;
    var cut = text.slice(0, max);
    var sp = cut.lastIndexOf(' ');
    if (sp > max * 0.55) cut = cut.slice(0, sp);
    return cut.replace(/[,·\s]+$/, '') + '…';
  }

  function splitTwoLines(text, max) {
    text = String(text || '').trim();
    if (!text) return ['', ''];
    if (text.length <= max) return [text, ''];
    var mid = Math.floor(text.length / 2);
    var best = -1, bestD = 999;
    for (var i = 0; i < text.length; i++) {
      if (text[i] === ' ') {
        var d = Math.abs(i - mid);
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    if (best < 0) return [text.slice(0, max), text.slice(max, max * 2)];
    return [text.slice(0, best).trim(), text.slice(best + 1).trim()];
  }

  function analyzeBench(src) {
    var s = String(src || '');
    return {
      hasPrice: /가격|원|만원|천원|비용|얼마/i.test(s),
      hasTime: /초|분|시간|타임라인|[0-9]:[0-9]/i.test(s),
      hasCta: /CTA|리틀리|프로필|링크|저장|댓글/i.test(s),
      hasHook: /훅|0초|첫 프레임|시작|인트로/i.test(s),
      hasCaption: /자막|폰트|테두리|컬러|색/i.test(s),
      seconds: (s.match(/(\d+)\s*초/g) || []).length
    };
  }

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }

  function forbiddenCheck(texts) {
    var hits = [];
    texts.forEach(function (t) {
      FORBIDDEN.forEach(function (w) {
        if (t && String(t).indexOf(w) !== -1 && hits.indexOf(w) === -1) hits.push(w);
      });
    });
    return hits;
  }

  /* ---------------- 설계 엔진 ---------------- */
  function generate(input, variant) {
    input = input || {};
    var topic = String(input.topic || '').trim();
    if (!topic) return { ok: false, message: '내 주제(상품·장소)를 먼저 적어 주세요.' };

    var cat = CAT_LABEL[input.cat] ? input.cat : 'travel';
    var tone = CTA_LINES[input.tone] ? input.tone : 'friendly';
    var bench = String(input.benchSrc || '');
    var audience = String(input.audience || '').trim() || (cat === 'living' ? '살림하는 분' : cat === 'travel' ? '주말에 나갈 곳 찾는 분' : cat === 'ai' ? '퇴근 후 뭔가 해보려는 분' : '사기 전에 검색하는 분');
    var cta = String(input.cta || '').trim();
    var wantCuts = Math.max(5, Math.min(7, parseInt(input.cuts || 6, 10)));

    var kws = keywords(topic + ' ' + bench);
    var key1 = kws[0] || topic;
    var key2 = kws[1] || '가격·시간';
    var key3 = kws[2] || key1;
    var benchFlags = analyzeBench(bench);
    var seed = hashStr(topic + '|' + cat + '|' + tone + '|' + (variant || 0) + '|' + bench.length);

    var tpl = { topic: topic, audience: audience, key: key1, key2: key2 };
    var hooks = HOOKS[cat].map(function (pair) {
      return [
        fit(fillTpl(pair[0], tpl), 16),
        fit(fillTpl(pair[1], tpl), 16)
      ];
    });
    // seed 로 순서 회전 (다른 안 보기)
    var rot = seed % hooks.length;
    hooks = hooks.slice(rot).concat(hooks.slice(0, rot));

    var bodyPool = BODY[cat].slice();
    var bodyRot = seed % bodyPool.length;
    bodyPool = bodyPool.slice(bodyRot).concat(bodyPool.slice(0, bodyRot));

    var hook = hooks[0];
    var script = [];
    var t = 0;
    var motions = ['push_in', 'pan_left', 'pull_out', 'pan_right', 'push_in', 'pan_left'];

    function pushCut(sub, narr, shot, dur, motion) {
      dur = Math.round(dur * 10) / 10;
      script.push({
        idx: script.length + 1,
        start: Math.round(t * 10) / 10,
        end: Math.round((t + dur) * 10) / 10,
        subtitle: sub,
        narration: narr,
        shot: shot,
        duration: dur,
        motion: motion || motions[script.length % motions.length]
      });
      t += dur;
    }

    // 1) 훅 (0~3초)
    var hookNarr = hook[0] + (hook[1] ? ' ' + hook[1] : '') + '.';
    pushCut([hook[0], hook[1]], hookNarr, '첫 프레임: 대표 장면/제품 와이드, 즉시 줌인', 2.8, 'push_in');

    // 2~N-1) 본문
    var bodyCount = wantCuts - 2;
    for (var i = 0; i < bodyCount; i++) {
      var b = bodyPool[i % bodyPool.length];
      var l1 = fit(fillTpl(b.l1, tpl), 16);
      var l2 = fit(fillTpl(b.l2, tpl), 16);
      var narr = fillTpl(b.n, tpl);
      pushCut([l1, l2], narr, b.shot, 2.9);
    }

    // 마지막) CTA
    var ctaPair = cta ? splitTwoLines(cta, 16) : CTA_LINES[tone][seed % CTA_LINES[tone].length];
    var ctaNarr = cta ? cta + ' 확인해 주세요.' : (tone === 'info' ? '자세한 내용은 프로필에 정리해 두었습니다.' : '필요할 때 다시 보시라고 저장해 두시면 좋아요.');
    pushCut(ctaPair, ctaNarr, '마지막 컷: 결과 한 번 더 + 프로필/저장 유도', 2.6, 'pull_out');

    // 벤치마킹 요소 반영 표시
    var used = [];
    if (benchFlags.hasHook) used.push('0초 훅');
    if (benchFlags.hasPrice) used.push('가격·비용 컷');
    if (benchFlags.hasCaption) used.push('2줄 자막 강조');
    if (benchFlags.hasCta) used.push('CTA 구조');
    if (benchFlags.hasTime) used.push('시간 표기');

    var json = {
      preset: 'travel_reels',
      meta: {
        title: topic + ' — 벤치마킹 자동 설계',
        cover_title: [hook[0], hook[1] || ''],
        cover_title_colors: ['white', 'white'],
        cut_duration: 2.9,
        crossfade: 0.24,
        fps: 30,
        bgm: true,
        body_caption_pct: 0.045,
        caption_scrim: true,
        body_caption_y: 0.76
      },
      cuts: script.map(function (c) {
        return {
          image: '',
          subtitle: c.subtitle.filter(Boolean),
          narration: c.narration,
          duration: c.duration,
          motion: c.motion
        };
      }),
      post_caption: topic + ' 정리해 봤어요.\n\n' + (cta || '궁금한 점은 댓글에 남겨 주세요.'),
      thread: script.map(function (c) { return c.narration; }).join('\n'),
      _web_editor: { generator: 'benchmark-rule-engine-v1', topic: topic, category: cat, tone: tone, createdAt: new Date().toISOString() }
    };

    // 금지어 점검 (자막·나레이션·CTA)
    var allTexts = [topic, bench, cta, audience].concat(script.map(function (c) { return c.subtitle.join(' ') + ' ' + c.narration; }));
    var forbidden = forbiddenCheck(allTexts);

    return {
      ok: true,
      category: cat,
      categoryLabel: CAT_LABEL[cat],
      tone: tone,
      hooks: hooks.map(function (h) { return { lines: h, text: h.filter(Boolean).join(' ') }; }),
      script: script,
      totalDuration: Math.round(t * 10) / 10,
      usedBench: used,
      warnings: forbidden,
      json: json
    };
  }

  /* ---------------- ③ 쇼핑쇼츠 전용 설계 ---------------- */
  var SHOP_PLATFORMS = ['쿠팡', '무신사', '올리브영', '카톡선물하기'];

  /* '49,000' '4.9만' '4만9천' '49000원' 같은 입력을 숫자로 바꾼다 */
  function parsePrice(v) {
    if (typeof v === 'number' && isFinite(v)) return Math.max(0, Math.round(v));
    var s = String(v == null ? '' : v).replace(/[\s,원₩￦]/g, '');
    if (!s) return 0;
    var total = 0, m;
    m = s.match(/(\d+(?:\.\d+)?)만/);
    if (m) total += parseFloat(m[1]) * 10000;
    m = s.match(/(\d+(?:\.\d+)?)천/);
    if (m) total += parseFloat(m[1]) * 1000;
    m = s.match(/(\d+)백/);
    if (m) total += parseFloat(m[1]) * 100;
    if (total > 0) return Math.round(total);
    var plain = s.replace(/[^\d.]/g, '');
    if (!plain) return 0;
    var n = parseFloat(plain);
    return isNaN(n) ? 0 : Math.round(n);
  }

  function won(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /* 정가·할인가 점검 + 할인율 계산 (UI와 생성기가 같은 결과를 쓴다) */
  function priceSummary(origRaw, saleRaw) {
    var orig = parsePrice(origRaw), sale = parsePrice(saleRaw);
    var out = { orig: orig, sale: sale, save: 0, rate: 0, ok: false, message: '' };
    if (!orig || !sale) {
      out.message = '정가와 할인가를 숫자로 적어 주세요.';
      return out;
    }
    if (sale >= orig) {
      out.message = '할인가가 정가보다 크거나 같습니다.';
      return out;
    }
    out.save = orig - sale;
    out.rate = Math.round((orig - sale) / orig * 1000) / 10;
    out.ok = true;
    out.message = won(orig) + '원 → ' + won(sale) + '원 · ' + out.rate + '% 할인 (' + won(out.save) + '원) ';
    return out;
  }

  function shopFormats() {
    return FORMATS.filter(function (f) { return f.shop === true; });
  }

  function shopHooks(ctx, fmt, variant) {
    var pool = [
      ['{product} 정가 {orig}원인데', '지금 {sale}원이에요'],
      ['{rate}% 빠진', '{product}'],
      ['{product}', '지금 {sale}원이에요'],
      ['{save}원 아끼는', '방법 하나'],
      ['{platform}에서', '{sale}원이에요']
    ];
    if (fmt && fmt.tpl && fmt.tpl[0]) pool[0] = fmt.tpl[0].sub.slice();
    var rot = Math.abs(variant || 0) % pool.length;
    pool = pool.slice(rot).concat(pool.slice(0, rot));
    return pool.map(function (pair) {
      return [fit(fillTpl(pair[0], ctx), 18), fit(fillTpl(pair[1], ctx), 18)];
    });
  }

  /* 상품명·정가·할인가 → 쇼핑쇼츠 컷 대본 (조사는 fillTpl이 받침에 맞춰 고른다) */
  function generateShopping(input, variant) {
    input = input || {};
    var product = String(input.product || '').trim();
    if (!product) return { ok: false, message: '상품명을 먼저 적어 주세요.' };

    var price = priceSummary(input.origPrice, input.salePrice);
    if (!price.ok) return { ok: false, message: price.message };

    var formats = shopFormats();
    var fmt = formats.filter(function (f) { return f.id === input.formatId; })[0] || formats[0];
    if (!fmt) return { ok: false, message: '쇼핑쇼츠 포맷을 찾을 수 없습니다.' };

    var platform = SHOP_PLATFORMS.indexOf(input.platform) !== -1 ? input.platform : '쿠팡';
    var feature = String(input.feature || '').trim();
    var ctx = {
      product: product,
      platform: platform,
      orig: won(price.orig),
      sale: won(price.sale),
      save: won(price.save),
      rate: String(price.rate),
      feature: feature
    };
    var hasFeature = feature.length > 0;

    var hooks = shopHooks(ctx, fmt, variant || 0);
    var hook = hooks[0];
    var script = [];
    var t = 0;

    function pushCut(sub, narr, shot, dur, motion) {
      dur = Math.round(dur * 10) / 10;
      var lines = sub.map(function (s) { return fit(fillTpl(s, ctx), 18); }).filter(function (s) { return String(s || '').trim().length > 0; });
      if (!lines.length) lines = [''];
      script.push({
        idx: script.length + 1,
        start: Math.round(t * 10) / 10,
        end: Math.round((t + dur) * 10) / 10,
        subtitle: lines,
        narration: fillTpl(narr, ctx),
        shot: shot,
        duration: dur,
        motion: motion || 'push_in'
      });
      t += dur;
    }

    // 첫 컷은 훅 문구로 (포맷 첫 컷 대신 가격이 살아 있는 훅을 쓴다)
    pushCut(hook, hook.filter(Boolean).join(' ') + '.', fmt.tpl[0].shot, fmt.tpl[0].dur, fmt.tpl[0].motion);

    fmt.tpl.slice(1).forEach(function (c) {
      var sub = (!hasFeature && c.subAlt) ? c.subAlt : c.sub;
      var narr = (!hasFeature && c.narrAlt) ? c.narrAlt : c.narr;
      pushCut(sub.slice(), narr, c.shot, c.dur, c.motion);
    });

    // 표지 제목은 2줄 요약으로 따로 만든다 — 첫 컷 자막과 같은 문구가 위·아래에 겹치지 않도록
    var hookLines = hook.filter(function (l) { return String(l || '').trim(); });
    function coverClash(line) {
      if (!line) return true;
      return hookLines.some(function (h) {
        if (h === line) return true;
        // 잘린 표지 문구가 첫 컷 자막 앞부분과 겹치면 같은 말이 두 번 보인다
        return /…$/.test(line) && h.indexOf(line.replace(/…$/, '')) === 0;
      });
    }
    var coverPairs = [
      ['{product}', '{rate}% 할인 · {sale}원'],
      ['{rate}% 할인', '{orig}원 → {sale}원'],
      ['{product} 할인', '{save}원 아껴요']
    ];
    var cover = null;
    for (var ci = 0; ci < coverPairs.length && !cover; ci++) {
      var ca = fit(fillTpl(coverPairs[ci][0], ctx), 12);
      var cb = fit(fillTpl(coverPairs[ci][1], ctx), 20);
      if (ca && cb && ca !== cb && !coverClash(ca) && !coverClash(cb)) cover = [ca, cb];
    }
    if (!cover) cover = [fit(fillTpl('{rate}% 할인', ctx), 12), fit(fillTpl('{sale}원이에요', ctx), 20)];
    var json = {
      preset: 'travel_reels',
      meta: {
        title: product + ' — 쇼핑쇼츠 ' + fmt.title,
        cover_title: cover,
        cover_title_colors: ['white', 'white'],
        cut_duration: Math.round((t / script.length) * 10) / 10,
        crossfade: 0.24,
        fps: 30,
        bgm: true,
        body_caption_pct: 0.045,
        caption_scrim: true,
        body_caption_y: 0.76
      },
      cuts: script.map(function (c) {
        return {
          image: '',
          subtitle: c.subtitle,
          narration: c.narration,
          duration: c.duration,
          motion: c.motion
        };
      }),
      post_caption: product + ' 가격 정리했어요.\n\n' + price.message + '\n' + platform + '에서 확인해 보세요.',
      thread: script.map(function (c) { return c.narration; }).join('\n'),
      _web_editor: {
        generator: 'shopping-rule-engine-v1',
        product: product,
        platform: platform,
        format: fmt.id,
        price: { orig: price.orig, sale: price.sale, rate: price.rate },
        createdAt: new Date().toISOString()
      }
    };

    var allTexts = [product, feature].concat(script.map(function (c) { return c.subtitle.join(' ') + ' ' + c.narration; }));
    var forbidden = forbiddenCheck(allTexts);

    return {
      ok: true,
      kind: 'shopping',
      category: 'shopping',
      categoryLabel: CAT_LABEL.shopping,
      tone: 'friendly',
      format: fmt,
      price: price,
      hooks: hooks.map(function (h) { return { lines: h, text: h.filter(Boolean).join(' ') }; }),
      script: script,
      totalDuration: Math.round(t * 10) / 10,
      usedBench: ['가격 훅', '숫자 자막', '저장 CTA'],
      warnings: forbidden,
      json: json
    };
  }

  global.BenchmarkEngine = {
    FORMATS: FORMATS,
    CAT_LABEL: CAT_LABEL,
    FORBIDDEN: FORBIDDEN,
    SHOP_PLATFORMS: SHOP_PLATFORMS,
    generate: generate,
    generateShopping: generateShopping,
    shopFormats: shopFormats,
    parsePrice: parsePrice,
    formatWon: won,
    priceSummary: priceSummary,
    keywords: keywords,
    splitTwoLines: splitTwoLines,
    analyzeBench: analyzeBench,
    fillTpl: fillTpl,
    hasBatchim: hasBatchim
  };
})(typeof window !== 'undefined' ? window : this);
