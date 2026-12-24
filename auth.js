(function () {
    var SUPPORT_BOT = "madrasah_support_bot";
    var TG_URL = "https://" + "t.me/" + SUPPORT_BOT;
    var TG_DEEP_LINK = "tg://resolve?domain=" + SUPPORT_BOT;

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

    function openSupportTelegram(e) {
        if (e && typeof e.preventDefault === "function") {
            e.preventDefault();
            e.stopPropagation();
        }

        // 1. Внутри Telegram Mini App
        if (window.Telegram && window.Telegram.WebApp) {
            try {
                if (typeof window.Telegram.WebApp.openTelegramLink === "function") {
                    window.Telegram.WebApp.openTelegramLink(TG_URL);
                    return;
                }
                if (typeof window.Telegram.WebApp.openLink === "function") {
                    window.Telegram.WebApp.openLink(TG_URL);
                    return;
                }
            } catch (err) { }
        }

        // 2. Внутри Android-приложения (Capacitor)
        if (isAndroidApp()) {
            try {
                window.location.href = TG_DEEP_LINK;
                setTimeout(function () {
                    window.location.href = TG_URL;
                }, 650);
            } catch (err) {
                window.location.href = TG_URL;
            }
            return;
        }

        // 3. Обычный браузер
        var win = window.open(TG_URL, "_blank", "noopener,noreferrer");
        if (!win || win.closed || typeof win.closed === "undefined") {
            window.location.href = TG_URL;
        }
    }

    function setupSupportAndHeader() {
        // 1. Внутренние страницы разделов: скрываем дублирующую басмалу, НЕ трогая плеер Аль-Фатихи на главной
        if (!document.getElementById("fatihaBanner")) {
            var headerNodes = document.querySelectorAll("header div, header p, .header div, .header p, .hero div, .hero p, .course-header div, .course-header p");
            for (var k = 0; k < headerNodes.length; k++) {
                var txt = headerNodes[k].textContent.trim();
                if (txt.indexOf("بِسْمِ اللَّهِ") !== -1 || txt.indexOf("بسم الله الرحمن الرحيم") !== -1) {
                    headerNodes[k].style.display = "none";
                }
            }
        }

        // 2. Привязываем правильную ссылку и обработчик ко всем кнопкам и ссылкам поддержки
        var allLinks = document.querySelectorAll("a, button");
        for (var i = 0; i < allLinks.length; i++) {
            var el = allLinks[i];
            var href = el.getAttribute("href") || "";
            var text = el.textContent || "";

            if (
                el.id === "supportLinkBtn" ||
                href.indexOf(SUPPORT_BOT) !== -1 ||
                text.indexOf("Написать в поддержку") !== -1 ||
                text.indexOf(SUPPORT_BOT) !== -1
            ) {
                if (el.tagName === "A") {
                    el.setAttribute("href", TG_URL);
                    el.setAttribute("target", "_blank");
                    el.setAttribute("rel", "noopener noreferrer");
                }
                el.removeEventListener("click", openSupportTelegram);
                el.addEventListener("click", openSupportTelegram);
            }
        }

        // 3. Заменяем старые mailto-ссылки в модальном окне, если они есть
        var mailLinks = document.querySelectorAll('a[href^="mailto:"]');
        for (var m = 0; m < mailLinks.length; m++) {
            var mLink = mailLinks[m];
            var parentLi = mLink.closest("li") || mLink.parentElement;
            if (parentLi && parentLi.textContent.indexOf("электронную почту") !== -1) {
                parentLi.innerHTML =
                    '<strong>Дополнительный канал связи:</strong> по официальным вопросам и предложениям вы также можете написать в поддержку ' +
                    '<a href="' + TG_URL + '" target="_blank" rel="noopener noreferrer" style="color:#1F523F;font-weight:700;text-decoration:underline;">@' + SUPPORT_BOT + ' (Telegram)</a>.';
                var newLink = parentLi.querySelector("a");
                if (newLink) {
                    newLink.addEventListener("click", openSupportTelegram);
                }
            }
        }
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

        setupSupportAndHeader();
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
