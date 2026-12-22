/* ==========================================================================
   main.js — 홈페이지 동작
   1) 브랜드 적용 (brand.js → 모든 위치, 한글 조사, 제목, favicon)
   2) 영수증 계산
   3) 이용 요금 목록
   4) 이용권·설치 데모 대화상자 (모두 모의 동작 — 네트워크 요청·저장 없음)
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- 설정값 ---------- */

  // 기본 브랜드 (brand.js를 못 읽었을 때만 쓰임)
  var FALLBACK_BRAND = { name: '오늘서랍', desc: '우리 매장의 오늘을 담다.', version: '0.1.5', logoSvg: '' };

  // 영수증 계산 예시값 (원)
  var RECEIPT = { guests: 8, maxGuests: 99, pricePerGuest: 60000, feePerGuest: 5000, dailyExpense: 30000 };

  // 이용 요금 — 정책 제안 예시값 (확정 가격 아님)
  var PLANS = [
    { days: 30, price: 14900 },
    { days: 90, price: 39900 },
    { days: 365, price: 149000 }
  ];

  // 데모 전용 값 — 실제 키가 아닙니다
  var DEMO_KEY = 'DEMO-ONLY-0000-0000';
  var DEMO_RECOVERY = 'DEMO-RECOVERY-ONLY';
  var SCREENSHOT = { src: 'assets/img/app-daily-sample.png', width: 1264, height: 781 };

  /* ---------- 공통 도구 ---------- */

  var $ = function (id) { return document.getElementById(id); };
  var won = function (n) { return n.toLocaleString('ko-KR') + '원'; };
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  /* ---------- 1) 브랜드 ---------- */

  var brand = (function () {
    var b = window.BRAND || {};
    return {
      name: String(b.name || FALLBACK_BRAND.name).trim(),
      desc: String(b.desc || FALLBACK_BRAND.desc).trim(),
      version: String(b.version || FALLBACK_BRAND.version).trim(),
      logoSvg: String(b.logoSvg || FALLBACK_BRAND.logoSvg).trim()
    };
  })();

  // 받침 있을 때 → 받침 없을 때
  var JOSA_PAIRS = { '이': '가', '을': '를', '은': '는', '과': '와', '으로': '로', '아': '야', '이나': '나', '이랑': '랑' };

  /**
   * 한글 조사 선택. pair는 '이/가', '을/를', '은/는', '와/과', '으로/로' 등 (순서 무관).
   * 마지막 글자가 한글이 아니면 숫자는 읽는 소리로, 그 밖에는 '이(가)'처럼 함께 표기합니다.
   */
  function josa(word, pair) {
    var parts = pair.split('/'), withFinal = parts[0], noFinal = parts[1];
    if (JOSA_PAIRS[noFinal] === withFinal) { withFinal = parts[1]; noFinal = parts[0]; }
    var last = word.charAt(word.length - 1);
    var code = last.charCodeAt(0) - 0xAC00;
    var hasFinal, finalIsRieul = false;
    if (code >= 0 && code < 11172) {
      var jong = code % 28;
      hasFinal = jong !== 0;
      finalIsRieul = jong === 8;
    } else if (/[0-9]/.test(last)) {
      hasFinal = '0136780'.indexOf(last) >= 0;   // 영·일·삼·육·칠·팔·십
      finalIsRieul = '178'.indexOf(last) >= 0;   // 일·칠·팔
    } else {
      return withFinal === '으로' ? '(으)로' : withFinal + '(' + noFinal + ')';
    }
    if (withFinal === '으로') return hasFinal && !finalIsRieul ? '으로' : '로';
    return hasFinal ? withFinal : noFinal;
  }

  function withJosa(pair) { return brand.name + josa(brand.name, pair); }

  // SVG 문자열을 안전하게 요소로 만들기 (스크립트·이벤트 속성 제거)
  function svgElement(size) {
    if (!brand.logoSvg) return null;
    // HTML에서 복사한 인라인 SVG는 XML 네임스페이스가 생략되기도 한다.
    var source = brand.logoSvg.replace(/<svg\b[^>]*>/i, function (tag) {
      return /\sxmlns\s*=/.test(tag) ? tag : tag.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    });
    var doc = new DOMParser().parseFromString(source, 'image/svg+xml');
    var svg = doc.documentElement;
    if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
    Array.prototype.forEach.call(svg.querySelectorAll('script,foreignObject'), function (n) { n.remove(); });
    Array.prototype.forEach.call([svg].concat([].slice.call(svg.querySelectorAll('*'))), function (n) {
      [].slice.call(n.attributes).forEach(function (a) { if (/^on/i.test(a.name)) n.removeAttribute(a.name); });
    });
    if (!svg.getAttribute('viewBox')) {
      var w = parseFloat(svg.getAttribute('width')) || 64, h = parseFloat(svg.getAttribute('height')) || 64;
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    }
    if (size) { svg.setAttribute('width', size); svg.setAttribute('height', size); }
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    return document.importNode(svg, true);
  }

  function setFavicon() {
    var link = $('favicon');
    var svg = svgElement(64);
    if (!link || !svg) return;
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    link.type = 'image/svg+xml';
    link.href = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  }

  function shotHTML() {
    return '<img src="' + SCREENSHOT.src + '" width="' + SCREENSHOT.width + '" height="' + SCREENSHOT.height + '" alt="' + esc(brand.name) + ' 일일 입력 화면 예시 (가상 장부)">' +
      '<span class="shot-logo" data-brand-logo></span>' +
      '<span class="shot-name"><b>' + esc(brand.name) + '</b><small>' + esc(brand.desc) + '</small></span>';
  }

  function fillLogos(root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-brand-logo]'), function (slot) {
      var svg = svgElement(slot.classList.contains('shot-logo') ? null : 40);
      if (!svg) { slot.remove(); return; }
      if (slot.classList.contains('shot-logo')) slot.appendChild(svg);   // 스크린샷 위 칸은 유지
      else slot.replaceWith(svg);                                        // 머리글은 원본처럼 SVG를 바로 배치
    });
  }

  function applyBrand() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-shot]'), function (el) { el.innerHTML = shotHTML(); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-brand]'), function (el) {
      var key = el.getAttribute('data-brand'), pair = el.getAttribute('data-josa');
      el.textContent = key === 'name' && pair ? withJosa(pair) : brand[key];
    });
    fillLogos(document);
    document.title = brand.name + ' — ' + brand.desc;
    setFavicon();
    document.documentElement.classList.add('brand-ready');
  }

  /* ---------- 2) 영수증 계산 ---------- */

  var guests = RECEIPT.guests;
  function adjust(delta) {
    guests = Math.min(RECEIPT.maxGuests, Math.max(0, guests + delta));
    $('count').textContent = guests + '명';
    $('sales').textContent = won(RECEIPT.pricePerGuest * guests);
    $('fee').textContent = '− ' + won(RECEIPT.feePerGuest * guests);
    $('expense').textContent = '− ' + won(RECEIPT.dailyExpense);
    $('net').textContent = won((RECEIPT.pricePerGuest - RECEIPT.feePerGuest) * guests - RECEIPT.dailyExpense);
    $('tip').innerHTML = '1인 매출 ' + won(RECEIPT.pricePerGuest) + ' · 타임비 ' + won(RECEIPT.feePerGuest) + '<br>월세 등 월 고정비 차감 전입니다.';
    $('minus').disabled = !guests;
    $('plus').disabled = guests === RECEIPT.maxGuests;
  }

  /* ---------- 3) 이용 요금 ---------- */

  var plan = 0;
  function renderPlans() {
    $('plans').innerHTML = PLANS.map(function (p, j) {
      return '<div class="priceRow"><span>' + p.days + '일</span><b>' + won(p.price) + '</b>' +
        '<button type="button" data-plan="' + j + '">체험하기</button></div>';
    }).join('');
  }

  /* ---------- 4) 이용권·설치 데모 (모의 동작) ---------- */

  var dlg = $('dlg');
  var MOCK = '<span class="mock-tag">모의</span>';

  // 순서: 0 주문 확인 → 1 결제 완료 → 2 설치 안내 → 3 첫 실행(키 등록) → 4 복구 코드 → 5 내 이용권 → 6 화면 확대
  var STEPS = [
    { label: '주문 확인 예시', html: function () {
      var p = PLANS[plan];
      return '<h2>' + p.days + '일 이용권 · ' + won(p.price) + '</h2>' +
        '<p>결제 내역과 키는 구매한 계정에서 확인할 수 있습니다. 자동으로 결제되지 않습니다.</p>' +
        '<p><small>이 페이지에서는 실제 결제가 진행되지 않습니다. 아래 버튼은 결제가 끝났다고 가정하고 다음 화면을 보여 줍니다.</small></p>' +
        '<button type="button" data-show="1">결제 완료 가정하기</button>';
    } },
    { label: '결제 완료 예시', html: function () {
      return '<h2>이용권이 발급됐습니다' + MOCK + '</h2><code>' + DEMO_KEY + '</code>' +
        '<p><small>예시 키입니다. 실제 이용권으로 쓸 수 없습니다.</small></p>' +
        '<div class="row"><button type="button" data-copy="key">이용권 키 복사</button><button type="button" class="alt" data-show="2">설치 안내</button></div>';
    } },
    { label: 'Windows 설치 예시', html: function () {
      return '<h2>' + esc(brand.name) + ' 설치하기' + MOCK + '</h2>' +
        '<p>매장에서 사용할 PC에서 설치 파일을 실행하세요. 설치 후 이용권 키를 등록해야 합니다.</p>' +
        '<p><small>이 페이지는 설치 파일을 내려받게 하지 않습니다. 정식 배포 경로는 서비스 오픈 때 안내됩니다.</small></p>' +
        '<button type="button" data-show="3">첫 실행 화면 보기</button>';
    } },
    { label: '앱 첫 실행 예시', html: function () {
      return '<h2>' + esc(brand.name) + ' 이용권 등록' + MOCK + '</h2>' +
        '<label>이용권 키<input id="license" autocomplete="off" spellcheck="false" placeholder="예시 키 채우기를 눌러 주세요"></label>' +
        '<div class="row"><button type="button" class="alt" data-fill-key>예시 키 채우기</button><button type="button" data-activate>등록하기</button></div>' +
        '<p><a href="#price" data-close>요금 예시 보기</a></p>';
    } },
    { label: '대표 관리자 등록 후', html: function () {
      return '<h2>복구 코드 보관 예시' + MOCK + '</h2>' +
        '<p>체험용 코드입니다. 실제 계정은 생성되지 않으며 이 코드를 따로 저장할 필요가 없습니다.</p>' +
        '<p>대표 관리자 비밀번호를 잊었을 때 사용합니다. 다른 사람이 접근할 수 없는 곳에 보관하세요.</p>' +
        '<code>' + DEMO_RECOVERY + '</code><button type="button" class="alt" data-copy="recovery">복구 코드 복사</button>' +
        '<p><label><input style="display:inline;width:auto" type="checkbox" id="kept"> 복구 코드 보관 방법을 확인했습니다</label></p>' +
        '<button type="button" disabled id="done" data-close>체험 마치기</button>';
    } },
    { label: '내 이용권 예시', html: function () {
      return '<h2>우리 매장' + MOCK + '</h2><p>로그인 후 보이는 이용권 정보 예시입니다.</p><p>등록 PC 1대 · 남은 기간 24일</p><code>' + DEMO_KEY + '</code>' +
        '<div class="row"><button type="button" data-copy="key">키 복사</button><a href="#price" data-close>기간별 요금 예시</a></div>';
    } },
    { label: '일일 입력 예시', wide: true, html: function () {
      return '<span class="shot">' + shotHTML() + '</span>';
    } }
  ];

  function show(n) {
    var step = STEPS[n];
    $('note').textContent = '';
    dlg.style.width = step.wide ? 'min(96%,1140px)' : '';
    $('step').textContent = step.label;
    $('body').innerHTML = step.html();
    fillLogos($('body'));
    if (!dlg.open) dlg.showModal();
  }

  function activate() {
    if ($('license').value.trim() !== DEMO_KEY) {
      $('note').textContent = '시안에서는 예시 키만 사용하세요.';
      return;
    }
    show(4);
  }

  function copy(text) {
    var done = function () { $('note').textContent = '복사했습니다.'; };
    var fallback = function () {
      var code = $('body').querySelector('code'), r = document.createRange(), sel = getSelection();
      r.selectNodeContents(code); sel.removeAllRanges(); sel.addRange(r);
      $('note').textContent = 'Ctrl+C로 복사하세요.';
    };
    if (navigator.clipboard && window.isSecureContext !== false) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  /* ---------- 이벤트 연결 ---------- */

  document.addEventListener('click', function (e) {
    var t = e.target.closest('button, a, [data-show]');
    if (!t) return;
    if (t.hasAttribute('data-adjust')) adjust(+t.getAttribute('data-adjust'));
    else if (t.hasAttribute('data-plan')) { plan = +t.getAttribute('data-plan'); show(0); }
    else if (t.hasAttribute('data-show')) show(+t.getAttribute('data-show'));
    else if (t.hasAttribute('data-copy')) copy(t.getAttribute('data-copy') === 'recovery' ? DEMO_RECOVERY : DEMO_KEY);
    else if (t.hasAttribute('data-fill-key')) $('license').value = DEMO_KEY;
    else if (t.hasAttribute('data-activate')) activate();
    else if (t.hasAttribute('data-close') || t.id === 'close') dlg.close();
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'kept') $('done').disabled = !e.target.checked;
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.id === 'license') activate();
  });

  applyBrand();
  renderPlans();
  adjust(0);

  // 테스트·점검용 (브라우저 콘솔에서 SiteDemo.josa('오늘서랍','이/가') 등)
  window.SiteDemo = { brand: brand, josa: josa, show: show, adjust: adjust };
})();
