(function () {
  var REGISTRATION_BOT = "madrasah_support_bot";
  var currentNumericUid = "";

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
      navigator.serviceWorker.register(swPath).catch(function () {});
    }
  }

  function getTgUserId() {
    try {
      var tg = window.Telegram && window.Telegram.WebApp;
      if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id) {
        return String(tg.initDataUnsafe.user.id);
      }
    } catch (e) {}
    return "";
  }

  function updateIdBar() {
    var idBar = document.querySelector(".id-bar");
    if (idBar) {
      idBar.innerHTML =
        '<span style="font-weight:700;color:#1F523F;display:inline-flex;align-items:center;gap:6px;">' +
        '🕌 Бисмиллях • Свободный доступ' +
        '</span>' +
        '<span style="font-size:12px;font-weight:700;color:#8A6816;background:#FFF8E7;border:1px solid #D4AF37;padding:3px 9px;border-radius:999px;">' +
        'Все 11 разделов' +
        '</span>';
    }
  }

  // Заглушка для совместимости со страницами курсов (больше ничего не блокирует)
  window.protectCoursePage = function () {};

  function initAppAccess() {
    registerOfflineWorker();
    currentNumericUid = getTgUserId();

    try {
      if (window.Telegram && window.Telegram.WebApp) {
        if (typeof window.Telegram.WebApp.ready === "function") {
          window.Telegram.WebApp.ready();
        }
        if (typeof window.Telegram.WebApp.expand === "function") {
          window.Telegram.WebApp.expand();
        }
      }
    } catch (e) {}

    updateIdBar();
  }

  // Системная кнопка "Назад" на Android: сначала закрывает окна/курсы, затем выходит
  if (isAndroidApp() && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener("backButton", function () {
      var closeBtns = document.querySelectorAll("button");
      for (var i = 0; i < closeBtns.length; i++) {
        var txt = closeBtns[i].textContent.trim();
        if (closeBtns[i].offsetParent !== null && (txt === "Закрыть" || txt === "✕" || txt === "×")) {
          closeBtns[i].click();
          return;
        }
      }
      var isSubPage = /\/(adab|aqeedah|arabic|fiqh|fiqh_extra|nawawi|quran|sahaba|sira|tajweed|usul_fiqh)\//i.test(window.location.pathname);
      if (isSubPage || window.history.length > 1) {
        window.location.href = isSubPage ? "../index.html" : "index.html";
      } else {
        window.Capacitor.Plugins.App.exitApp();
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAppAccess);
  } else {
    initAppAccess();
  }
})();
