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

  // Ссылка на ваш Google Apps Script для проверки ID без VPN
  var CHECK_API_URL = "https://script.google.com/macros/s/AKfycbwChb_3sIHjMHOmD6Y3RM8w0Y91EhmeAQjBzDWQf2Sd3qn-fD5WNxC5LzofoLdACJfJAQ/exec";

  var ALLOWED_IDS = ALLOWED_IDS_TEXT
    .split(/[\s,;]+/)
    .map(function (id) { return id.trim(); })
    .filter(function (id) { return id.length > 0; });

  var TRIAL_KEY = "madrasah_trial_start_v2";
  var PAID_CACHE_KEY = "madrasah_paid_uid_v1";
  var APK_GUEST_KEY = "madrasah_apk_guest_v1";
  var TRIAL_MS = 72 * 60 * 60 * 1000;
  var currentNumericUid = "";
  var trialTimerInterval = null;
  var protectionEnabled = false;

  function isAndroidApp() {
    try {
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function") {
        return window.Capacitor.isNativePlatform();
      }
      return Boolean(window.Capacitor) || window.location.protocol === "capacitor:" || window.location.protocol === "file:";
    } catch (e) {
      return false;
    }
  }

  function registerOfflineWorker() {
    if (isAndroidApp()) return;
    if ("serviceWorker" in navigator) {
      var isSubfolder = /\/(adab|aqeedah|arabic|fiqh|fiqh_extra|nawawi|quran|sahaba|sira|tajweed|usul_fiqh)\//i.test(window.location.pathname);
      var swPath = isSubfolder ? "../sw.js" : "./sw.js";
      navigator.serviceWorker.register(swPath).catch(function () { });
    }
  }

  // Проверка ID через Google Apps Script (работает в РФ без VPN) с таймаутом 5 секунд
  function checkRemoteUidAccess(uid, callback) {
    var cleanUid = String(uid || "").trim();
    if (!cleanUid || !/^\d+$/.test(cleanUid)) {
      if (callback) callback(false);
      return;
    }
    if (isAdmin(cleanUid) || ALLOWED_IDS.indexOf(cleanUid) !== -1) {
      if (callback) callback(true);
      return;
    }
    if (!navigator.onLine) {
      if (callback) callback(false);
      return;
    }

    var done = false;
    function finish(result) {
      if (done) return;
      done = true;
      if (result && ALLOWED_IDS.indexOf(cleanUid) === -1) {
        ALLOWED_IDS.push(cleanUid);
      }
      if (callback) callback(Boolean(result));
    }

    var timer = setTimeout(function () {
      finish(false);
    }, 5500);

    var url = CHECK_API_URL + "?uid=" + encodeURIComponent(cleanUid) + "&t=" + Date.now();
    fetch(url, { method: "GET", redirect: "follow", cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        clearTimeout(timer);
        finish(Boolean(data && data.allowed));
      })
      .catch(function () {
        clearTimeout(timer);
        finish(false);
      });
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
    } catch (e) { }

    try {
      var match = window.location.search.match(/[?&]uid=(\d+)/);
      if (match && match[1]) return match[1];
    } catch (e) { }

    try {
      var saved = localStorage.getItem("madrasah_uid");
      if (saved && /^\d+$/.test(String(saved).trim())) {
        return String(saved).trim();
      }
    } catch (e) { }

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
      try { localStorage.setItem("madrasah_uid", uid); } catch (e) { }
    }

    if (isAdmin(uid)) {
      try { localStorage.setItem(PAID_CACHE_KEY, uid); } catch (e) { }
      return { allowed: true, mode: "admin", uid: uid };
    }

    if (uid && ALLOWED_IDS.indexOf(uid) !== -1) {
      try { localStorage.setItem(PAID_CACHE_KEY, uid); } catch (e) { }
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
    } catch (e) { }

    if (isAndroidApp() && !uid && localStorage.getItem(APK_GUEST_KEY) !== "1") {
      return { allowed: false, mode: "apk_login", uid: "" };
    }

    if (isInsideTelegram() || isAndroidApp() || !navigator.onLine) {
      var now = Date.now();
      var start = Number(localStorage.getItem(TRIAL_KEY) || "0");
      if (!start) {
        start = now;
        try { localStorage.setItem(TRIAL_KEY, String(start)); } catch (e) { }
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
      window.open(tgUrl, "_system");
    }
  }

  function renderApkLoginScreen(savedUid, errorMsg) {
    document.body.innerHTML =
      '<div style="max-width:440px;margin:28px auto;padding:24px 20px;background:#E5ECE6;color:#1A281F;border-radius:18px;border:1.5px solid #8FA695;box-shadow:0 8px 24px rgba(14,22,17,0.22);text-align:center;font-family:sans-serif;">' +
      '<div style="width:58px;height:58px;margin:0 auto 12px;border-radius:16px;background:#1F523F;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:28px;box-shadow:0 4px 12px rgba(31,82,63,0.3);">🕌</div>' +
      '<h2 style="margin:0 0 6px;font-size:20px;color:#1F523F;">Исламская библиотека знаний</h2>' +
      '<p style="margin:0 0 18px;font-size:13.5px;line-height:1.45;color:#435749;">Введите ваш цифровой <strong>ID-пропуск</strong>, полученный в Telegram-боте после оплаты:</p>' +
      '<input id="apkUidInput" type="tel" inputmode="numeric" pattern="[0-9]*" placeholder="Например: 859435297" value="' + (savedUid || "") + '" style="' +
      'width:100%;box-sizing:border-box;padding:13px 14px;border-radius:12px;border:1.5px solid #8FA695;' +
      'background:#FFFFFF;color:#1A281F;font-size:17px;font-weight:700;text-align:center;margin-bottom:10px;outline:none;" />' +
      '<div id="apkLoginError" style="min-height:18px;margin-bottom:10px;font-size:12.5px;font-weight:600;color:#A85B52;">' + (errorMsg || "") + '</div>' +
      '<button type="button" id="apkLoginSubmitBtn" style="' +
      'width:100%;background:#1F523F;color:#FFFFFF;border:none;border-radius:13px;padding:13px 18px;' +
      'font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(31,82,63,0.3);margin-bottom:10px;">' +
      '🔑 Войти по ID-пропуску' +
      '</button>' +
      '<button type="button" id="apkGetIdBotBtn" style="' +
      'width:100%;background:#DCE5DD;color:#1F523F;border:1px solid #8FA695;border-radius:13px;padding:11px 16px;' +
      'font-size:13.5px;font-weight:700;cursor:pointer;margin-bottom:14px;">' +
      '📝 Получить ID-пропуск в Telegram' +
      '</button>' +
      '<div style="border-top:1px solid #C5D3C8;padding-top:12px;">' +
      '<button type="button" id="apkTrialEnterBtn" style="' +
      'background:none;border:none;color:#435749;font-size:13px;font-weight:600;text-decoration:underline;cursor:pointer;">' +
      'Открыть пробный доступ на 72 часа →' +
      '</button>' +
      '</div>' +
      '</div>';

    var inputEl = document.getElementById("apkUidInput");
    var errEl = document.getElementById("apkLoginError");
    var submitBtn = document.getElementById("apkLoginSubmitBtn");
    var botBtn = document.getElementById("apkGetIdBotBtn");
    var trialBtn = document.getElementById("apkTrialEnterBtn");
    function handleLogin() {
      var val = (inputEl.value || "").replace(/\D/g, "").trim();
      if (!val) {
        errEl.textContent = "Пожалуйста, введите цифры вашего ID.";
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = "⏳ Проверка пропуска...";
      errEl.textContent = "";
      try {
        localStorage.setItem("madrasah_uid", val);
        localStorage.removeItem(APK_GUEST_KEY);
      } catch (e) { }
      checkRemoteUidAccess(val, function (isAllowed) {
        if (isAllowed) {
          try { localStorage.setItem(PAID_CACHE_KEY, val); } catch (e) { }
          window.location.reload();
        } else {
          submitBtn.disabled = false;
          submitBtn.textContent = "🔑 Войти по ID-пропуску";
          errEl.textContent = !navigator.onLine
            ? "Нет подключения к интернету для первой проверки ID. Включите сеть и попробуйте снова."
            : ("ID " + val + " пока не найден в списке оплативших. Если оплатили только что — подождите 1 минуту и нажмите снова.");
        }
      });
    }
    if (submitBtn) submitBtn.addEventListener("click", handleLogin);
    if (inputEl) {
      inputEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter") handleLogin();
      });
    }
    if (botBtn) {
      botBtn.addEventListener("click", function () {
        openRegistrationBot((inputEl && inputEl.value) || "");
      });
    }
    if (trialBtn) {
      trialBtn.addEventListener("click", function () {
        try { localStorage.setItem(APK_GUEST_KEY, "1"); } catch (e) { }
        window.location.reload();
      });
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
    var apkEnterHtml = isAndroidApp()
      ? '🔑 У меня уже есть ID-пропуск'
      : '';
    if (isExpired) {
      banner.style.cssText =
        "background:linear-gradient(145deg,#E5ECE6 0%,#DCE5DD 100%);" +
        "border:1.5px solid #1F523F;border-radius:16px;padding:15px 16px;" +
        "margin-bottom:14px;color:#1A281F;box-shadow:0 4px 14px rgba(14,22,17,0.14);" +
        "font-family:inherit;";
      banner.innerHTML =
        '' +
        '⏳' +
        'Пробный период (72 ч) завершён' +
        '' +
        '' +
        'Чтобы открыть постоянный доступ ко всем 11 разделам, аудиоматериалам и тестам, отправьте заявку в бот.' +
        (hasNumericId ? ' Сообщение с вашим ID (' + uid + ') подставится автоматически.' : '') +
        '' +
        '' +
        '📝 Перейти к регистрации' +
        '' + apkEnterHtml;
    } else {
      banner.style.cssText =
        "display:flex;flex-direction:column;gap:8px;" +
        "background:#E5ECE6;border:1px solid #8FA695;border-radius:14px;" +
        "padding:10px 13px;margin-bottom:14px;color:#1A281F;" +
        "box-shadow:0 2px 8px rgba(14,22,17,0.08);font-family:inherit;";
      banner.innerHTML =
        '' +
        '' +
        'Открыт пробный доступ' +
        'Подайте заявку для постоянного доступа ко всем разделам' +
        '' +
        '' +
        '📝 Регистрация' +
        '' +
        '' + apkEnterHtml;
    }
    var regBtn = document.getElementById("bannerRegBtn");
    if (regBtn) {
      regBtn.addEventListener("click", function () {
        openRegistrationBot(uid);
      });
    }
    var enterIdBtn = document.getElementById("bannerEnterIdBtn");
    if (enterIdBtn) {
      enterIdBtn.addEventListener("click", function () {
        try { localStorage.removeItem(APK_GUEST_KEY); } catch (e) { }
        renderApkLoginScreen(currentNumericUid, "");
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
    } catch (e) { }
  }
  function bindCopyHandler(idTextEl) {
    if (!idTextEl || idTextEl.dataset.copyBound === "1") return;
    idTextEl.dataset.copyBound = "1";
    var clickTarget = idTextEl.closest(".id-bar") || idTextEl;
    clickTarget.style.cursor = "pointer";
    clickTarget.title = "Нажмите, чтобы скопировать ваш ID";
    var resetTimer = null;
    clickTarget.addEventListener("click", function (e) {
      if (e.target && e.target.id === "apkSwitchIdBtn") return;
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
      if (isAndroidApp() && !document.getElementById("apkSwitchIdBtn")) {
        var switchBtn = document.createElement("button");
        switchBtn.id = "apkSwitchIdBtn";
        switchBtn.type = "button";
        switchBtn.textContent = "🔑 ID";
        switchBtn.title = "Ввести или сменить ID-пропуск";
        switchBtn.style.cssText =
          "margin-left:8px;padding:3px 8px;border-radius:8px;border:1px solid #8FA695;" +
          "background:#DCE5DD;color:#1F523F;font-size:11.5px;font-weight:700;cursor:pointer;";
        switchBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          try {
            localStorage.removeItem(APK_GUEST_KEY);
            localStorage.removeItem(PAID_CACHE_KEY);
          } catch (err) { }
          renderApkLoginScreen(currentNumericUid, "");
        });
        idTextEl.parentNode.insertBefore(switchBtn, idTextEl.nextSibling);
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
  function triggerCopyCheatSheet(targetContainer) {
    var container = targetContainer || document.body;
    var clone = container.cloneNode(true);
    var garbage = clone.querySelectorAll(
      "button, .btn, .no-print, .top-nav, .top-bar, .topbar, .header, .hero, .hero-banner, .course-header, .stats-bar, .hero-stats, .id-bar, #madrasahRegBanner, #madrasahWmOverlay"
    );
    for (var g = 0; g < garbage.length; g++) {
      if (garbage[g].parentNode) garbage[g].parentNode.removeChild(garbage[g]);
    }
    var titleEl = clone.querySelector("h1, h2, h3, .chapter-title");
    var rawTitle = titleEl ? titleEl.textContent.trim() : "";
    var bodyText = clone.innerText.trim();
    var cleanText = (rawTitle && bodyText.indexOf(rawTitle) !== 0)
      ? (rawTitle + "\n\n" + bodyText)
      : bodyText;
    cleanText = cleanText.replace(/\n{3,}/g, "\n\n");
    copyTextToClipboard(cleanText);
    var floatBtn = document.getElementById("madrasahFloatingPrintBtn");
    if (floatBtn) {
      floatBtn.innerHTML = "✓ Скопировано!";
      floatBtn.style.background = "#2E6F40";
      setTimeout(function () {
        floatBtn.innerHTML = "📋 Скопировать";
        floatBtn.style.background = "#1F523F";
      }, 2000);
    }
  }
  function injectPrintButtons(canCopy) {
    if (!canCopy) return;
    var btnId = "madrasahFloatingPrintBtn";
    var floatBtn = document.getElementById(btnId);
    if (!floatBtn) {
      floatBtn = document.createElement("button");
      floatBtn.id = btnId;
      floatBtn.type = "button";
      floatBtn.className = "no-print";
      floatBtn.innerHTML = "📋 Скопировать";
      floatBtn.style.cssText =
        "display: none; position: fixed; right: 16px; bottom: 18px; z-index: 99998;" +
        "background: #1F523F; color: #FFFFFF; border: 1.5px solid #8FA695;" +
        "border-radius: 999px; padding: 11px 18px; font-size: 14px; font-weight: 700;" +
        "box-shadow: 0 4px 16px rgba(14, 22, 17, 0.45); cursor: pointer;" +
        "align-items: center; gap: 6px; transition: background 0.2s;";
      floatBtn.addEventListener("click", function () {
        var modals = document.querySelectorAll(".modal-card, .modal-box");
        for (var m = 0; m < modals.length; m++) {
          if (modals[m].offsetParent !== null) {
            triggerCopyCheatSheet(modals[m]);
            return;
          }
        }
        var cards = document.querySelectorAll(".cheat-content, .sheet-body, .sheet-card, .cheat-card, .card, .panel");
        var bestCard = null;
        for (var i = 0; i < cards.length; i++) {
          if (cards[i].offsetParent !== null && cards[i].textContent.trim().length > 150) {
            bestCard = cards[i];
          }
        }
        triggerCopyCheatSheet(bestCard || document.querySelector(".container") || document.body);
      });
      document.body.appendChild(floatBtn);
    }
    if (document.getElementById("userIdDisplay")) {
      floatBtn.style.display = "none";
      return;
    }
    var options = document.querySelectorAll(".option-btn, .opt-btn");
    for (var o = 0; o < options.length; o++) {
      if (options[o].offsetParent !== null) {
        floatBtn.style.display = "none";
        return;
      }
    }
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
    if (hasCloseBtn) {
      floatBtn.style.display = "inline-flex";
      return;
    }
    if (hasCheatListBtn) {
      floatBtn.style.display = "none";
      return;
    }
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
      '' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" ' +
      'transform="rotate(-24 110 70)" fill="#1A281F" fill-opacity="0.065" ' +
      'font-family="sans-serif" font-size="15" font-weight="700" id="wmTextNode">' +
      label +
      '';
    var wmOverlay = document.createElement("div");
    wmOverlay.id = "madrasahWmOverlay";
    wmOverlay.setAttribute("aria-hidden", "true");
    wmOverlay.style.cssText =
      "position:fixed;inset:0;pointer-events:none;z-index:9998;" +
      "background-repeat:repeat;background-image:url('data:image/svg+xml," +
      encodeURIComponent(svg) +
      "');";
    document.body.appendChild(wmOverlay);
    var blurShield = document.createElement("div");
    blurShield.style.cssText =
      "display:none;position:fixed;inset:0;z-index:99999;" +
      "background:rgba(24,62,48,0.96);backdrop-filter:blur(12px);" +
      "-webkit-backdrop-filter:blur(12px);color:#F4F7F4;" +
      "align-items:center;justify-content:center;text-align:center;" +
      "padding:24px;font-family:sans-serif;";
    blurShield.innerHTML =
      '🔒' +
      'Содержимое скрыто' +
      'Вернитесь в окно приложения для продолжения чтения';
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
        try { navigator.clipboard.writeText(""); } catch (err) { }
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
      '' +
      '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" ' +
      'transform="rotate(-24 110 70)" fill="#1A281F" fill-opacity="0.065" ' +
      'font-family="sans-serif" font-size="15" font-weight="700">' +
      label +
      '';
    wmOverlay.style.backgroundImage = "url('data:image/svg+xml," + encodeURIComponent(svg) + "')";
  }
  function renderExpiredScreen(uid) {
    var hasNumericId = uid && /^\d+$/.test(String(uid));
    var apkEnterHtml = isAndroidApp()
      ? '🔑 Ввести ID-пропуск'
      : '';
    document.body.innerHTML =
      '' +
      '⏳' +
      'Пробный период завершён' +
      'Для получения постоянного доступа ко всем 11 разделам библиотеки, аудиозаписям и тестам отправьте заявку в бот.' +
      '' +
      'Ваш идентификатор (нажмите, чтобы скопировать):' +
      '' + uid + (hasNumericId ? ' 📋' : '') + '' +
      '' +
      '' +
      '📝 Перейти к регистрации' +
      '' + apkEnterHtml +
      '' +
      '← Вернуться на главную' +
      '' +
      '';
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
    var enterIdBtn = document.getElementById("expiredEnterIdBtn");
    if (enterIdBtn) {
      enterIdBtn.addEventListener("click", function () {
        try { localStorage.removeItem(APK_GUEST_KEY); } catch (e) { }
        renderApkLoginScreen(currentNumericUid, "");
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
          if (retryAccess.mode === "apk_login") {
            renderApkLoginScreen(currentNumericUid, "");
          } else {
            renderExpiredScreen(retryAccess.uid);
          }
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
    } catch (e) { }
    var access = checkAccess();
    if (access.mode === "apk_login") {
      renderApkLoginScreen(currentNumericUid, "");
      return;
    }
    if (access.mode === "outside") {
      document.body.innerHTML =
        '' +
        '📱' +
        'Доступно только в Telegram' +
        'Пожалуйста, откройте библиотеку через официального бота в приложении Telegram.' +
        'Открыть в Telegram' +
        '';
      return;
    }
    var canPrint = (access.mode === "full" || access.mode === "admin");
    updateIdBar(access);
    appendUidToLinks(access.uid);
    enableContentProtection(access.uid, canPrint);
    if (access.mode === "trial" && /^\d+$/.test(String(access.uid))) {
      checkRemoteUidAccess(access.uid, function (isAllowed) {
        if (!isAllowed) return;
        try { localStorage.setItem(PAID_CACHE_KEY, String(access.uid)); } catch (e) { }
        var freshAccess = checkAccess();
        var freshCanPrint = (freshAccess.mode === "full" || freshAccess.mode === "admin");
        updateIdBar(freshAccess);
        appendUidToLinks(freshAccess.uid);
        updateWatermark(freshAccess.uid);
        setupPrintRules(freshCanPrint);
        injectPrintButtons(freshCanPrint);
      });
    }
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
