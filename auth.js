(function () {
  // Вписывайте каждый новый ID с новой строки (без кавычек и запятых):
  var ALLOWED_IDS_TEXT = `
    859435297
    897958954
    1665058233
    897958974
    806762570
    765742237
  `;

  // Список ID администраторов (полный доступ + отключение водяных знаков и защиты)
  var ADMIN_IDS = [
    859435297
  ];

  // Имя бота для регистрации и поддержки (без @)
  var REGISTRATION_BOT = "madrasah_support_bot";

  var ALLOWED_IDS = ALLOWED_IDS_TEXT
    .split(/[\s,;]+/)
    .map(function (id) { return id.trim(); })
    .filter(function (id) { return id.length > 0; });

  var TRIAL_KEY = "madrasah_trial_start_v2";
  var PAID_CACHE_KEY = "madrasah_paid_uid_v1";
  var TRIAL_MS = 72 * 60 * 60 * 1000;
  var currentNumericUid = "";
  var trialTimerInterval = null;

  // Регистрация Service Worker для полной офлайн-работы
  function registerOfflineWorker() {
    if ("serviceWorker" in navigator) {
      var isSubfolder = /\/(adab|aqeedah|arabic|fiqh|fiqh_extra|nawawi|quran|sahaba|sira|tajweed|usul_fiqh)\//i.test(window.location.pathname);
      var swPath = isSubfolder ? "../sw.js" : "./sw.js";
      navigator.serviceWorker.register(swPath).catch(function () {});
    }
  }

  function getTgUserId() {
    try {
      var tg = window.Telegram && window.Telegram.WebApp;
      if (tg && tg.initDataUnsafe) {
        if (tg.initDataUnsafe.user && tg.initDataUnsafe.user.id) {
          return String(tg.initDataUnsafe.user.id);
        }
        if (tg.initDataUnsafe.start_param && /^\d+$/.test(String(tg.initDataUnsafe.start_param).trim())) {
          return String(tg.initDataUnsafe.start_param).trim();
        }
      }
    } catch (e) {}

    try {
      var match = window.location.search.match(/[?&]uid=(\d+)/);
      if (match && match[1]) return match[1];
    } catch (e) {}

    try {
      var saved = localStorage.getItem("madrasah_uid");
      if (saved && /^\d+$/.test(String(saved).trim())) {
        return String(saved).trim();
      }
    } catch (e) {}

    return "";
  }

  function isInsideTelegram() {
    try {
      return Boolean(window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData && window.Telegram.WebApp.initData.length > 0);
    } catch (e) {
      return false;
    }
  }

  function isAdmin(uid) {
    return Boolean(uid && ADMIN_IDS.map(String).indexOf(String(uid)) !== -1);
  }

  function checkAccess() {
    var uid = getTgUserId();
    if (uid) {
      currentNumericUid = uid;
      try { localStorage.setItem("madrasah_uid", uid); } catch (e) {}
    }

    if (isAdmin(uid)) {
      try { localStorage.setItem(PAID_CACHE_KEY, uid); } catch (e) {}
      return { allowed: true, mode: "admin", uid: uid };
    }

    if (uid && ALLOWED_IDS.indexOf(uid) !== -1) {
      try { localStorage.setItem(PAID_CACHE_KEY, uid); } catch (e) {}
      return { allowed: true, mode: "full", uid: uid };
    }

    try {
      var cachedPaidUid = localStorage.getItem(PAID_CACHE_KEY);
      if (cachedPaidUid && (!uid || uid === cachedPaidUid)) {
        if (isAdmin(cachedPaidUid)) {
          return { allowed: true, mode: "admin", uid: cachedPaidUid };
        }
        return { allowed: true, mode: "full", uid: cachedPaidUid };
      }
    } catch (e) {}

    if (isInsideTelegram() || !navigator.onLine) {
      var now = Date.now();
      var start = Number(localStorage.getItem(TRIAL_KEY) || "0");
      if (!start) {
        start = now;
        try { localStorage.setItem(TRIAL_KEY, String(start)); } catch (e) {}
      }
      var remainingMs = TRIAL_MS - (now - start);
      if (remainingMs > 0) {
        return { allowed: true, mode: "trial", uid: uid || "Гость", trialStart: start };
      }
      return { allowed: false, mode: "expired", uid: uid || "Не определён" };
    }

    return { allowed: false, mode: "outside", uid: "—" };
  }

  function formatRemainingTime(ms) {
    var totalSeconds = Math.max(0, Math.floor(ms / 1000));
    var hours = Math.floor(totalSeconds / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;
    var hh = hours < 10 ? "0" + hours : String(hours);
    var mm = minutes < 10 ? "0" + minutes : String(minutes);
    var ss = seconds < 10 ? "0" + seconds : String(seconds);
    return hh + ":" + mm + ":" + ss;
  }

  function buildRegistrationUrl(uid) {
    var cleanBot = REGISTRATION_BOT.replace(/^@/, "");
    var cleanUid = String(uid || currentNumericUid || "").trim();
    var msgText = /^\d+$/.test(cleanUid)
      ? ("Ассаляму алейкум! Прошу открыть доступ к библиотеке. Мой ID: " + cleanUid)
      : "Ассаляму алейкум! Прошу открыть доступ к библиотеке.";
    return "https://t.me" + cleanBot + "?text=" + encodeURIComponent(msgText);
  }

  function openRegistrationBot(uid) {
    var cleanUid = String(uid || currentNumericUid || "").trim();
    var tgUrl = buildRegistrationUrl(cleanUid);
    if (/^\d+$/.test(cleanUid)) {
      copyTextToClipboard(cleanUid);
    }
    if (window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.openTelegramLink === "function") {
      window.Telegram.WebApp.openTelegramLink(tgUrl);
    } else {
      window.open(tgUrl, "_blank", "noopener");
    }
  }

  function removeRegistrationBanner() {
    var existing = document.getElementById("madrasahRegBanner");
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  }

  function renderRegistrationBanner(uid, isExpired) {
    var idBar = document.querySelector(".id-bar");
    if (!idBar || !idBar.parentNode) return;

    var hasNumericId = uid && /^\d+$/.test(String(uid));
    var banner = document.getElementById("madrasahRegBanner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "madrasahRegBanner";
      idBar.parentNode.insertBefore(banner, idBar.nextSibling);
    }

    var stateKey = (isExpired ? "expired:" : "trial:") + String(uid);
    if (banner.dataset.stateKey === stateKey) return;
    banner.dataset.stateKey = stateKey;

    if (isExpired) {
      banner.style.cssText =
        "background:linear-gradient(145deg,#E5ECE6 0%,#DCE5DD 100%);" +
        "border:1.5px solid #1F523F;border-radius:16px;padding:15px 16px;" +
        "margin-bottom:14px;color:#1A281F;box-shadow:0 4px 14px rgba(14,22,17,0.14);" +
        "font-family:inherit;";

      banner.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">' +
        '<span style="font-size:19px;">⏳</span>' +
        '<strong style="font-size:15px;color:#1F523F;">Пробный период (72 ч) завершён</strong>' +
        '</div>' +
        '<p style="margin:0 0 12px;font-size:13.5px;line-height:1.45;color:#2E4034;">' +
        'Чтобы открыть постоянный доступ ко всем 11 разделам, аудиоматериалам и тестам, отправьте заявку в бот.' +
        (hasNumericId ? ' Сообщение с вашим ID (<strong>' + uid + '</strong>) подставится автоматически.' : '') +
        '</p>' +
        '<button type="button" id="bannerRegBtn" style="' +
        'width:100%;background:#1F523F;color:#FFFFFF;border:none;border-radius:12px;' +
        'padding:11px 16px;font-size:14px;font-weight:700;cursor:pointer;' +
        'display:flex;align-items:center;justify-content:center;gap:8px;' +
        'box-shadow:0 3px 10px rgba(31,82,63,0.28);">' +
        '📝 Перейти к регистрации' +
        '</button>';
    } else {
      banner.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;gap:12px;" +
        "background:#E5ECE6;border:1px solid #8FA695;border-radius:14px;" +
        "padding:10px 13px;margin-bottom:14px;color:#1A281F;" +
        "box-shadow:0 2px 8px rgba(14,22,17,0.08);font-family:inherit;";

      banner.innerHTML =
        '<div style="min-width:0;flex:1;">' +
        '<div style="font-size:13px;font-weight:700;color:#1F523F;margin-bottom:2px;">Открыт пробный доступ</div>' +
        '<div style="font-size:12px;line-height:1.35;color:#435749;">Подайте заявку для постоянного доступа ко всем разделам</div>' +
        '</div>' +
        '<button type="button" id="bannerRegBtn" style="' +
        'flex-shrink:0;background:#1F523F;color:#FFFFFF;border:none;border-radius:11px;' +
        'padding:9px 13px;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;' +
        'box-shadow:0 2px 6px rgba(31,82,63,0.24);">' +
        '📝 Регистрация' +
        '</button>';
    }

    var regBtn = document.getElementById("bannerRegBtn");
    if (regBtn) {
      regBtn.addEventListener("click", function () {
        openRegistrationBot(uid);
      });
    }
  }

  function startTrialCountdown(statusBadgeEl, trialStart, uid) {
    if (!statusBadgeEl) return;
    if (trialTimerInterval) {
      clearInterval(trialTimerInterval);
      trialTimerInterval = null;
    }

    renderRegistrationBanner(uid, false);

    function tick() {
      var left = TRIAL_MS - (Date.now() - trialStart);
      if (left <= 0) {
        clearInterval(trialTimerInterval);
        trialTimerInterval = null;
        statusBadgeEl.textContent = "Пробный период завершён";
        renderRegistrationBanner(uid, true);
        return;
      }
      statusBadgeEl.textContent = "Пробный: " + formatRemainingTime(left);
    }

    tick();
    trialTimerInterval = setInterval(tick, 1000);
  }

  function copyTextToClipboard(text) {
    if (!text) return;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).catch(function () {
        fallbackCopy(text);
      });
    } else {
      fallbackCopy(text);
    }
  }

    function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (e) {}
  }

  function bindCopyHandler(idTextEl) {
    if (!idTextEl || idTextEl.dataset.copyBound === "1") return;
    idTextEl.dataset.copyBound = "1";
    var clickTarget = idTextEl.closest(".id-bar") || idTextEl;
    clickTarget.style.cursor = "pointer";
    clickTarget.title = "Нажмите, чтобы скопировать ваш ID";

    var resetTimer = null;
    clickTarget.addEventListener("click", function () {
      if (!currentNumericUid) return;
      copyTextToClipboard(currentNumericUid);
      idTextEl.textContent = "✓ ID скопирован: " + currentNumericUid;
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(function () {
        idTextEl.textContent = "Ваш ID: " + currentNumericUid + " 📋";
      }, 1800);
    });
  }

  function appendUidToLinks(uid) {
    if (!uid || uid === "—" || uid === "Гость") return;
    var links = document.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) {
      var href = links[i].getAttribute("href");
      if (!href || href.indexOf("http") === 0 || href.indexOf("#") === 0 || href.indexOf("javascript:") === 0 || href.indexOf("mailto:") === 0) continue;
      if (href.indexOf("uid=") === -1) {
        var sep = href.indexOf("?") === -1 ? "?" : "&";
        links[i].setAttribute("href", href + sep + "uid=" + encodeURIComponent(uid));
      }
    }
  }

  function updateIdBar(access) {
    var idTextEl = document.getElementById("userIdDisplay");
    var statusBadgeEl = document.getElementById("userAccessBadge") || document.getElementById("accessStatusDisplay");
    var offlineTag = navigator.onLine ? "" : " (офлайн)";

    if (idTextEl) {
      if (/^\d+$/.test(String(access.uid))) {
        idTextEl.textContent = "Ваш ID: " + access.uid + " 📋";
        bindCopyHandler(idTextEl);
      } else {
        idTextEl.textContent = "Ваш ID: " + access.uid;
      }
    }
    if (statusBadgeEl) {
      if (access.mode !== "trial" && trialTimerInterval) {
        clearInterval(trialTimerInterval);
        trialTimerInterval = null;
      }

      if (access.mode === "admin") {
        statusBadgeEl.textContent = "Режим администратора" + offlineTag;
        removeRegistrationBanner();
      } else if (access.mode === "full") {
        statusBadgeEl.textContent = "Полный доступ" + offlineTag;
        removeRegistrationBanner();
      } else if (access.mode === "trial") {
        startTrialCountdown(statusBadgeEl, access.trialStart, access.uid);
      } else if (access.mode === "expired") {
        statusBadgeEl.textContent = "Доступ ограничен";
        renderRegistrationBanner(access.uid, true);
      } else {
        statusBadgeEl.textContent = "Ознакомительный режим";
        removeRegistrationBanner();
      }
    }
  }

  // Настройка стилей печати (разрешена ТОЛЬКО для full и admin)
  function setupPrintRules(canPrint) {
    var existing = document.getElementById("madrasahPrintRules");
    if (existing) existing.parentNode.removeChild(existing);

    var style = document.createElement("style");
    style.id = "madrasahPrintRules";
    if (canPrint) {
      style.textContent =
        "@media print { " +
        "  body * { visibility: hidden !important; } " +
        "  .madrasah-print-area, .madrasah-print-area *, " +
        "  .modal-card, .modal-card *, .modal-box, .modal-box *, " +
        "  .cheat-content, .cheat-content *, .sheet-body, .sheet-body * { visibility: visible !important; } " +
        "  .madrasah-print-area, .modal-card, .modal-box { " +
        "    position: absolute !important; left: 0 !important; top: 0 !important; " +
        "    width: 100% !important; max-height: none !important; overflow: visible !important; " +
        "    border: none !important; box-shadow: none !important; background: #fff !important; color: #000 !important; " +
        "  } " +
        "  #madrasahWmOverlay, .no-print, button, .btn, .top-nav, .header, .hero { display: none !important; visibility: hidden !important; } " +
        "}";
    } else {
      style.textContent = "@media print { body { display: none !important; } }";
    }
    document.head.appendChild(style);
  }

    function triggerPrint(targetContainer) {
    var oldAreas = document.querySelectorAll(".madrasah-print-area");
    for (var i = 0; i < oldAreas.length; i++) {
      oldAreas[i].classList.remove("madrasah-print-area");
    }
    var container = targetContainer || document.body;
    container.classList.add("madrasah-print-area");

    var isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (!isMobile) {
      window.print();
      return;
    }

    // На телефоне собираем чистую HTML-страницу шпаргалки без кнопок интерфейса
    var clone = container.cloneNode(true);
    var garbage = clone.querySelectorAll("button, .btn, .no-print, .top-nav, #madrasahWmOverlay");
    for (var g = 0; g < garbage.length; g++) {
      if (garbage[g].parentNode) garbage[g].parentNode.removeChild(garbage[g]);
    }

    var titleEl = clone.querySelector("h1, h2, h3, .chapter-title");
    var rawTitle = titleEl ? titleEl.textContent.trim() : "Шпаргалка_Madrasah";
    var safeFileName = rawTitle.replace(/[^a-zA-Zа-яА-ЯёЁ0-9_\- ]/g, "").trim().replace(/\s+/g, "_").slice(0, 45) || "Shpargalka";

    var docHtml =
      '<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
      '<title>' + rawTitle + '</title>' +
      '<style>' +
      'body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; line-height: 1.55; color: #111; max-width: 760px; margin: 20px auto; padding: 0 16px; }' +
      'h1, h2, h3 { color: #1F523F; margin-top: 18px; }' +
      'table { width: 100%; border-collapse: collapse; margin: 12px 0; }' +
      'th, td { border: 1px solid #999; padding: 8px; text-align: left; }' +
      'ul, ol { padding-left: 20px; }' +
      'li { margin-bottom: 6px; }' +
      '.print-bar { background: #E5ECE6; border: 1px solid #8FA695; padding: 12px; border-radius: 10px; margin-bottom: 20px; text-align: center; }' +
      '.print-bar button { background: #1F523F; color: #fff; border: none; padding: 10px 20px; border-radius: 8px; font-size: 15px; font-weight: bold; cursor: pointer; }' +
      '@media print { .print-bar { display: none !important; } }' +
      '</style></head><body>' +
      '<div class="print-bar"><button onclick="window.print()">🖨️ Отправить на печать / Сохранить в PDF</button></div>' +
      clone.innerHTML +
      '</body></html>';

    try {
      var blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = safeFileName + ".html";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
    } catch (e) {
      window.print();
    }
  }
  
  // Универсальная плавающая кнопка печати для всех шпаргалок во всех курсах
  function injectPrintButtons(canPrint) {
    if (!canPrint) return;

    var btnId = "madrasahFloatingPrintBtn";
    var floatBtn = document.getElementById(btnId);

    if (!floatBtn) {
      floatBtn = document.createElement("button");
      floatBtn.id = btnId;
      floatBtn.type = "button";
      floatBtn.className = "no-print";
      floatBtn.innerHTML = "🖨️ Печать";
      floatBtn.style.cssText =
        "display: none; position: fixed; right: 16px; bottom: 18px; z-index: 99998;" +
        "background: #1F523F; color: #FFFFFF; border: 1.5px solid #8FA695;" +
        "border-radius: 999px; padding: 11px 18px; font-size: 14px; font-weight: 700;" +
        "box-shadow: 0 4px 16px rgba(14, 22, 17, 0.45); cursor: pointer;" +
        "align-items: center; gap: 6px;";

      floatBtn.addEventListener("click", function () {
        // 1. Если открыто модальное окно — печатаем его содержимое
        var modals = document.querySelectorAll(".modal-card, .modal-box");
        for (var m = 0; m < modals.length; m++) {
          if (modals[m].offsetParent !== null) {
            triggerPrint(modals[m]);
            return;
          }
        }

        // 2. Если это встроенная шпаргалка (Сира, Арабский, Фикх. Дополнение) — печатаем карточку урока
        var cards = document.querySelectorAll(".card, .sheet-card, .panel, .cheat-card, .container");
        var bestCard = null;
        for (var i = 0; i < cards.length; i++) {
          if (cards[i].offsetParent !== null && cards[i].textContent.length > 200) {
            bestCard = cards[i];
          }
        }
        triggerPrint(bestCard || document.body);
      });

      document.body.appendChild(floatBtn);
    }

    // Не показываем на главной странице библиотеки
    if (document.getElementById("userIdDisplay")) {
      floatBtn.style.display = "none";
      return;
    }

    // Не показываем во время прохождения теста (когда видны варианты ответов)
    var options = document.querySelectorAll(".option-btn, .opt-btn");
    for (var o = 0; o < options.length; o++) {
      if (options[o].offsetParent !== null) {
        floatBtn.style.display = "none";
        return;
      }
    }

    // Проверяем:
    // а) открыто ли всплывающее окно шпаргалки (есть видимая кнопка "Закрыть")
    // б) открыт ли список глав (есть видимые кнопки "Шпаргалка")
    var hasCloseBtn = false;
    var hasCheatListBtn = false;
    var allBtns = document.querySelectorAll("button");

    for (var b = 0; b < allBtns.length; b++) {
      var btn = allBtns[b];
      if (btn.offsetParent === null) continue;
      var txt = btn.textContent.trim();
      if (txt === "Закрыть" || txt === "✕" || txt === "×") {
        hasCloseBtn = true;
      }
      if (txt.indexOf("Шпаргалка") !== -1) {
        hasCheatListBtn = true;
      }
    }

    // Если открыто модальное окно — точно показываем
    if (hasCloseBtn) {
      floatBtn.style.display = "inline-flex";
      return;
    }

    // Если мы на экране списка глав (видны кнопки "Шпаргалка") — скрываем
    if (hasCheatListBtn) {
      floatBtn.style.display = "none";
      return;
    }

    // Если список глав скрыт, мы внутри раздела и на экране есть текст урока — показываем
    if (document.body.innerText.trim().length > 250) {
      floatBtn.style.display = "inline-flex";
    } else {
      floatBtn.style.display = "none";
    }
  }

    function enableContentProtection(uid, canPrint) {
    setupPrintRules(canPrint);
    injectPrintButtons(canPrint);

    if (canPrint && !window._madrasahPrintObserver) {
      window._madrasahPrintObserver = new MutationObserver(function () {
        injectPrintButtons(true);
      });
      window._madrasahPrintObserver.observe(document.body, { childList: true, subtree: true });
    }

    if (isAdmin(uid) || protectionEnabled) return;
    protectionEnabled = true;

    var label = uid && uid !== "—" && uid !== "Гость" ? ("ID: " + uid) : "MADRASAH";

    var style = document.createElement("style");
    style.textContent =
      "body, .container, .card, .chapter-card, .cheat-content, .sheet-body { " +
      "  -webkit-user-select: none !important; " +
      "  -moz-user-select: none !important; " +
      "  -ms-user-select: none !important; " +
      "  user-select: none !important; " +
      "  -webkit-touch-callout: none !important; " +
      "}";
    document.head.appendChild(style);

    var svg =
      '<svg xmlns="http://w3.org" width="220" height="140">' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" ' +
      'transform="rotate(-24 110 70)" fill="#1A281F" fill-opacity="0.065" ' +
      'font-family="sans-serif" font-size="15" font-weight="700" id="wmTextNode">' +
      label +
      '</text></svg>';
    var wmOverlay = document.createElement("div");
    wmOverlay.id = "madrasahWmOverlay";
    wmOverlay.setAttribute("aria-hidden", "true");
    wmOverlay.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:9998;" +
      "background-repeat:repeat;background-image:url(\"data:image/svg+xml," +
      encodeURIComponent(svg) +
      "\");";
    document.body.appendChild(wmOverlay);

    var blurShield = document.createElement("div");
    blurShield.style.cssText =
      "display:none;position:fixed;inset:0;z-index:99999;" +
      "background:rgba(24,62,48,0.96);backdrop-filter:blur(12px);" +
      "-webkit-backdrop-filter:blur(12px);color:#F4F7F4;" +
      "align-items:center;justify-content:center;text-align:center;" +
      "padding:24px;font-family:sans-serif;";
    blurShield.innerHTML =
      '<div><div style="font-size:36px;margin-bottom:10px;">🔒</div>' +
      '<div style="font-size:17px;font-weight:700;margin-bottom:6px;">Содержимое скрыто</div>' +
      '<div style="font-size:13.5px;color:#D7E5DC;">Вернитесь в окно приложения для продолжения чтения</div></div>';
    document.body.appendChild(blurShield);

    function showShield() { blurShield.style.display = "flex"; }
    function hideShield() { blurShield.style.display = "none"; }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) showShield();
      else hideShield();
    });
    window.addEventListener("blur", showShield);
    window.addEventListener("focus", hideShield);

    document.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    document.addEventListener("copy", function (e) { e.preventDefault(); });
    document.addEventListener("cut", function (e) { e.preventDefault(); });
    document.addEventListener("dragstart", function (e) { e.preventDefault(); });

    document.addEventListener("keydown", function (e) {
      if (e.key === "PrintScreen") {
        showShield();
        try { navigator.clipboard.writeText(""); } catch (err) {}
        setTimeout(hideShield, 1500);
      }
      var blockedKeys = canPrint ? ["c", "u", "s", "a"] : ["c", "u", "s", "p", "a"];
      if ((e.ctrlKey || e.metaKey) && blockedKeys.indexOf(e.key.toLowerCase()) !== -1) {
        e.preventDefault();
      }
    });
  }

  function updateWatermark(uid) {
    if (!uid || uid === "—" || uid === "Гость") return;
    var wmOverlay = document.getElementById("madrasahWmOverlay");
    if (!wmOverlay) return;
    var label = "ID: " + uid;
    var svg =
      '<svg xmlns="http://w3.org" width="220" height="140">' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" ' +
      'transform="rotate(-24 110 70)" fill="#1A281F" fill-opacity="0.065" ' +
      'font-family="sans-serif" font-size="15" font-weight="700">' +
      label +
      '</text></svg>';
    wmOverlay.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  function renderExpiredScreen(uid) {
    var hasNumericId = uid && /^\d+$/.test(String(uid));
    document.body.innerHTML =
      '<div style="max-width:460px;margin:28px auto;padding:24px 20px;background:#E5ECE6;color:#1A281F;border-radius:18px;border:1.5px solid #8FA695;box-shadow:0 8px 24px rgba(14,22,17,0.18);text-align:center;font-family:sans-serif;">' +
      '<div style="width:56px;height:56px;margin:0 auto 12px;border-radius:16px;background:#DCE5DD;border:1px solid #8FA695;display:flex;align-items:center;justify-content:center;font-size:28px;">⏳</div>' +
      '<h2 style="margin:0 0 8px;font-size:20px;color:#1F523F;">Пробный период завершён</h2>' +
      '<p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#435749;">Для получения постоянного доступа ко всем 11 разделам библиотеки, аудиозаписям и тестам отправьте заявку в бот.</p>' +
      '<div id="expiredUidBox" style="background:#DCE5DD;border:1px solid #8FA695;border-radius:12px;padding:11px 14px;margin-bottom:16px;cursor:pointer;">' +
      '<div style="font-size:12px;color:#435749;margin-bottom:2px;">Ваш идентификатор (нажмите, чтобы скопировать):</div>' +
      '<div id="expiredUidCopy" style="font-size:17px;font-weight:700;color:#1A281F;">' + uid + (hasNumericId ? ' 📋' : '') + '</div>' +
      '</div>' +
      '<button type="button" id="expiredRegBtn" style="width:100%;background:#1F523F;color:#FFFFFF;border:none;border-radius:13px;padding:13px 18px;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(31,82,63,0.3);margin-bottom:10px;">' +
      '📝 Перейти к регистрации' +
      '</button>' +
      '<a href="../index.html' + (hasNumericId ? '?uid=' + encodeURIComponent(uid) : '') + '" style="display:inline-block;margin-top:4px;font-size:13px;color:#1F523F;font-weight:600;text-decoration:underline;">' +
      '← Вернуться на главную' +
      '</a>' +
      '</div>';

    var copyBox = document.getElementById("expiredUidBox");
    var copyEl = document.getElementById("expiredUidCopy");
    if (copyBox && copyEl && hasNumericId) {
      copyBox.addEventListener("click", function () {
        copyTextToClipboard(String(uid));
        copyEl.textContent = "✓ Скопировано: " + uid;
        setTimeout(function () {
          copyEl.textContent = uid + " 📋";
        }, 1800);
      });
    }

    var regBtn = document.getElementById("expiredRegBtn");
    if (regBtn) {
      regBtn.addEventListener("click", function () {
        openRegistrationBot(uid);
      });
    }
  }

  window.protectCoursePage = function () {
    var access = checkAccess();
    appendUidToLinks(access.uid);
    if (!access.allowed) {
      setTimeout(function () {
        var retryAccess = checkAccess();
        appendUidToLinks(retryAccess.uid);
        if (!retryAccess.allowed) {
          renderExpiredScreen(retryAccess.uid);
        }
      }, 350);
    }
  };

  function initAppAccess() {
    registerOfflineWorker();

    try {
      if (window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.ready === "function") {
        window.Telegram.WebApp.ready();
      }
    } catch (e) {}

    var access = checkAccess();
    if (access.mode === "outside") {
      document.body.innerHTML =
        '<div style="max-width:420px;margin:40px auto;padding:24px;background:#E5ECE6;color:#1A281F;border-radius:18px;border:1.5px solid #8FA695;text-align:center;font-family:sans-serif;">' +
        '<div style="font-size:36px;margin-bottom:10px;">📱</div>' +
        '<h2 style="margin:0 0 8px;color:#1F523F;">Доступно только в Telegram</h2>' +
        '<p style="margin:0 0 18px;font-size:14px;color:#435749;">Пожалуйста, откройте библиотеку через официального бота в приложении Telegram.</p>' +
        '<a href="https://' + 't.me/' + 'sira_exam_bot' + '" style="display:inline-block;background:#1F523F;color:#fff;text-decoration:none;padding:12px 20px;border-radius:12px;font-weight:700;">Открыть в Telegram</a>' +
        '</div>';
      return;
    }

    var canPrint = (access.mode === "full" || access.mode === "admin");

    updateIdBar(access);
    appendUidToLinks(access.uid);
    enableContentProtection(access.uid, canPrint);

    setTimeout(function () {
      var retryAccess = checkAccess();
      var retryCanPrint = (retryAccess.mode === "full" || retryAccess.mode === "admin");
      updateIdBar(retryAccess);
      appendUidToLinks(retryAccess.uid);
      updateWatermark(retryAccess.uid);
      setupPrintRules(retryCanPrint);
      injectPrintButtons(retryCanPrint);
    }, 300);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAppAccess);
  } else {
    initAppAccess();
  }
})();
