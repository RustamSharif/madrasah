(function () {
  var SUPPORT_BOT = "madrasah_support_bot";
  var TG_URL = "https://t.me/" + SUPPORT_BOT;

  var isSubfolder = /\/(adab|aqeedah|arabic|fiqh|fiqh_extra|nawawi|quran|sahaba|sira|tajweed|usul_fiqh)\//i.test(window.location.pathname);
  var swBaseUrl = isSubfolder ? "../sw.js" : "./sw.js";

  function syncVersionWithServiceWorker() {
    fetch(swBaseUrl + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (res) { return res.text(); })
      .then(function (code) {
        var match = code.match(/CACHE_NAME\s*=\s*["']([^"']+)["']/);
        if (!match) return;

        var currentVersion = match[1];

        var links = document.querySelectorAll('link[rel="stylesheet"]');
        for (var i = 0; i < links.length; i++) {
          var href = links[i].getAttribute("href");
          if (href && href.indexOf("style.css") !== -1) {
            var cleanHref = href.split("?")[0];
            var targetHref = cleanHref + "?v=" + encodeURIComponent(currentVersion);
            if (href !== targetHref) {
              links[i].setAttribute("href", targetHref);
            }
          }
        }

        var savedVer = localStorage.getItem("madrasah_app_version");
        if (savedVer !== currentVersion) {
          localStorage.setItem("madrasah_app_version", currentVersion);

          if ("caches" in window) {
            caches.keys().then(function (names) {
              for (var j = 0; j < names.length; j++) {
                caches.delete(names[j]);
              }
            });
          }

          if ("serviceWorker" in navigator) {
            navigator.serviceWorker.getRegistrations().then(function (regs) {
              for (var k = 0; k < regs.length; k++) {
                regs[k].update();
              }
            });
          }

          if (savedVer !== null) {
            window.location.reload();
          }
        }
      })
      .catch(function () { });
  }

  syncVersionWithServiceWorker();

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
      navigator.serviceWorker.register(swBaseUrl).catch(function () { });
    }
  }

  function openSupportTelegram() {
    if (window.Telegram && window.Telegram.WebApp && typeof window.Telegram.WebApp.openTelegramLink === "function") {
      window.Telegram.WebApp.openTelegramLink(TG_URL);
    } else {
      window.open(TG_URL, "_blank");
    }
  }

  function fixLegalModalEmail() {
    var mailLinks = document.querySelectorAll('a[href^="mailto:"], a[href*="madrasah_support_bot"]');
    for (var i = 0; i < mailLinks.length; i++) {
      var link = mailLinks[i];
      var parentLi = link.closest("li") || link.parentElement;
      if (parentLi && parentLi.textContent.indexOf("электронную почту") !== -1) {
        parentLi.innerHTML =
          '<strong>Дополнительный канал связи:</strong> по официальным вопросам и предложениям вы также можете написать в поддержку ' +
          '<a href="' + TG_URL + '" target="_blank" style="color:#1F523F;font-weight:700;text-decoration:underline;">@' + SUPPORT_BOT + ' (Telegram)</a>.';
        var newLink = parentLi.querySelector("a");
        if (newLink) {
          newLink.onclick = function (e) {
            e.preventDefault();
            openSupportTelegram();
          };
        }
      }
    }
  }

  function setupHeaderAndFooter() {
    // 1. Золотая арабская басмала в верхней плашке на главной странице
    var idBar = document.querySelector(".id-bar");
    if (idBar) {
      idBar.style.justifyContent = "center";
      idBar.style.padding = "10px 14px";
      idBar.innerHTML =
        '<div style="font-size:22px;font-weight:700;color:#9E7B1C;letter-spacing:0.5px;text-align:center;text-shadow:0 1px 1px rgba(255,255,255,0.8);font-family:\'Traditional Arabic\',\'Amiri\',serif;">' +
        'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ' +
        '</div>';
    } else {
      var headerNodes = document.querySelectorAll("header div, header p, .header div, .header p, .hero div, .hero p, .course-header div, .course-header p");
      for (var k = 0; k < headerNodes.length; k++) {
        var txt = headerNodes[k].textContent.trim();
        if (txt.indexOf("بِسْمِ اللَّهِ") !== -1 || txt.indexOf("بسم الله الرحمن الرحيم") !== -1) {
          headerNodes[k].style.display = "none";
        }
      }
    }

    // 2. Нижние кнопки: Правовая справка + одна кнопка технической поддержки в Telegram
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
          setTimeout(fixLegalModalEmail, 50);
        });
        legalBtn.style.display = "none";
        container.appendChild(legalClone);
      }

      var supBtn = document.createElement("button");
      supBtn.type = "button";
      supBtn.style.cssText = btnStyle;
      supBtn.innerHTML = "💬 Написать в поддержку (Telegram)";
      supBtn.addEventListener("click", function () {
        openSupportTelegram();
      });
      container.appendChild(supBtn);

      parentBlock.parentNode.insertBefore(container, parentBlock);
      parentBlock.style.display = "none";
    }

    fixLegalModalEmail();
  }

  window.protectCoursePage = function () { };

  function initAppAccess() {
    registerOfflineWorker();
    try {
      if (window.Telegram && window.Telegram.WebApp) {
        if (typeof window.Telegram.WebApp.ready === "function") window.Telegram.WebApp.ready();
        if (typeof window.Telegram.WebApp.expand === "function") window.Telegram.WebApp.expand();
      }
    } catch (e) { }

    setupHeaderAndFooter();
  }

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
