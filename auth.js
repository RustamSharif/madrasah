(function () {
  var REGISTRATION_BOT = "madrasah_support_bot";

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

  function setupHeaderAndFooter() {
    // 1. Золотая арабская басмала в верхней плашке по центру
    var idBar = document.querySelector(".id-bar");
    if (idBar) {
      idBar.style.justifyContent = "center";
      idBar.style.padding = "10px 14px";
      idBar.innerHTML =
        '<div style="font-size:22px;font-weight:700;color:#9E7B1C;letter-spacing:0.5px;text-align:center;text-shadow:0 1px 1px rgba(255,255,255,0.8);font-family:\'Traditional Arabic\',\'Amiri\',serif;">' +
        'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' +
        '</div>';
    }

    // 2. Три одинаковые заметные кнопки внизу главной страницы
    var supportBtn = document.getElementById("supportLinkBtn");
    if (!supportBtn) {
      var allLinks = document.querySelectorAll("a, button");
      for (var i = 0; i < allLinks.length; i++) {
        if (allLinks[i].textContent.indexOf("Написать в поддержку") !== -1) {
          supportBtn = allLinks[i];
          break;
        }
      }
    }

    if (supportBtn && supportBtn.parentNode && !document.getElementById("madrasahFooterActions")) {
      var parentBlock = supportBtn.parentNode;
      var supportHref = "https://t.me" + REGISTRATION_BOT;
      var donateHref = "https://t.me" + REGISTRATION_BOT + "?text=" + encodeURIComponent("Ассаляму алейкум! Хочу поддержать развитие проекта «Исламская библиотека знаний».");

      var legalBtn = null;
      var btns = document.querySelectorAll("a, button");
      for (var j = 0; j < btns.length; j++) {
        if (btns[j].textContent.indexOf("Правовая справка") !== -1) {
          legalBtn = btns[j];
          break;
        }
      }

      var container = document.createElement("div");
      container.id = "madrasahFooterActions";
      container.style.cssText = "display:flex;flex-direction:column;gap:9px;margin-top:16px;margin-bottom:12px;width:100%;";

      var btnStyle =
        "display:flex;align-items:center;justify-content:center;gap:8px;width:100%;box-sizing:border-box;" +
        "padding:12px 16px;border-radius:13px;font-size:14px;font-weight:700;text-decoration:none;cursor:pointer;" +
        "background:linear-gradient(145deg,#1F523F 0%,#183E30 100%);color:#FFFFFF;" +
        "border:1.5px solid #D4AF37;box-shadow:0 4px 12px rgba(14,22,17,0.18);";

      if (legalBtn) {
        var legalClone = document.createElement("button");
        legalClone.type = "button";
        legalClone.style.cssText = btnStyle;
        legalClone.innerHTML = "ℹ️ Правовая справка и конфиденциальность";
        legalClone.addEventListener("click", function () {
          legalBtn.click();
        });
        legalBtn.style.display = "none";
        container.appendChild(legalClone);
      }

      var supLink = document.createElement("a");
      supLink.href = supportHref;
      supLink.target = "_system";
      supLink.style.cssText = btnStyle;
      supLink.innerHTML = "💬 Написать в поддержку";
      supLink.addEventListener("click", function (e) {
        if (window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.openTelegramLink === "function") {
          e.preventDefault();
          window.Telegram.WebApp.openTelegramLink(supportHref);
        }
      });
      container.appendChild(supLink);

      var donLink = document.createElement("a");
      donLink.href = donateHref;
      donLink.target = "_system";
      donLink.style.cssText = btnStyle;
      donLink.innerHTML = "🤍 Поддержать проект";
      donLink.addEventListener("click", function (e) {
        if (window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.openTelegramLink === "function") {
          e.preventDefault();
          window.Telegram.WebApp.openTelegramLink(donateHref);
        }
      });
      container.appendChild(donLink);

      parentBlock.parentNode.insertBefore(container, parentBlock);
      parentBlock.style.display = "none";
    }
  }

  // Заглушка для совместимости со страницами курсов
  window.protectCoursePage = function () {};

  function initAppAccess() {
    registerOfflineWorker();
    try {
      if (window.Telegram && window.Telegram.WebApp) {
        if (typeof window.Telegram.WebApp.ready === "function") window.Telegram.WebApp.ready();
        if (typeof window.Telegram.WebApp.expand === "function") window.Telegram.WebApp.expand();
      }
    } catch (e) {}

    setupHeaderAndFooter();
  }

  // Системная кнопка "Назад" на Android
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
