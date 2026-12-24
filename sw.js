const CACHE_NAME = "madrasah-cache-v20261221-36"; // Версия кэша, меняем при обновлении файлов библиотеки

const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./auth.js",
  "./adab/index.html",
  "./adab/adab_part1.js",
  "./adab/adab_part2.js",
  "./adab/adab_part3a.js",
  "./adab/adab_part3b.js",
  "./adab/adab_part4a.js",
  "./adab/adab_part4b.js",
  "./aqeedah/index.html",
  "./aqeedah/aqeedah_part1.js",
  "./aqeedah/aqeedah_part2.js",
  "./aqeedah/aqeedah_part3a.js",
  "./aqeedah/aqeedah_part3b.js",
  "./aqeedah/aqeedah_part4a.js",
  "./aqeedah/aqeedah_part4b.js",
  "./arabic/index.html",
  "./arabic/arabic_part1.js",
  "./arabic/arabic_part2.js",
  "./arabic/arabic_part3a.js",
  "./arabic/arabic_part3b.js",
  "./fiqh/index.html",
  "./fiqh/fiqh_cheats_1_4.js",
  "./fiqh/fiqh_part1.js",
  "./fiqh/fiqh_part2.js",
  "./fiqh/fiqh_part3a.js",
  "./fiqh/fiqh_part3b.js",
  "./fiqh/fiqh_part4a.js",
  "./fiqh/fiqh_part4b.js",
  "./fiqh_extra/index.html",
  "./fiqh_extra/fiqh_extra_part1.js",
  "./fiqh_extra/fiqh_extra_part2.js",
  "./nawawi/index.html",
  "./nawawi/chapter1.js",
  "./nawawi/chapter2.js",
  "./nawawi/chapter3.js",
  "./nawawi/chapter4.js",
  "./quran/index.html",
  "./quran/quran_part1.js",
  "./quran/quran_part2.js",
  "./quran/quran_part3.js",
  "./quran/quran_part4a1.js",
  "./quran/quran_part4a2.js",
  "./quran/quran_part4b.js",
  "./sahaba/index.html",
  "./sahaba/sahaba_part1.js",
  "./sahaba/sahaba_part2.js",
  "./sahaba/sahaba_part3.js",
  "./sahaba/sahaba_part4.js",
  "./sira/index.html",
  "./sira/sira_m1.js",
  "./sira/sira_m2.js",
  "./sira/sira_m3.js",
  "./sira/sira_m4.js",
  "./sira/sira_m5.js",
  "./sira/sira_m6.js",
  "./sira/sira_m7.js",
  "./tajweed/index.html",
  "./tajweed/tajweed_part1.js",
  "./tajweed/tajweed_part2.js",
  "./tajweed/tajweed_part3a.js",
  "./tajweed/tajweed_part3b.js",
  "./tajweed/tajweed_part3c.js",
  "./usul_fiqh/index.html",
  "./usul_fiqh/usul_fiqh_part1.js",
  "./usul_fiqh/usul_fiqh_part2.js",
  "./usul_fiqh/usul_fiqh_part3.js",
  "./usul_fiqh/usul_fiqh_part4.js"
];

// Установка: скачиваем все файлы библиотеки в память устройства
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

// Активация: удаляем все старые версии кэша
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Перехват запросов: жёстко обходим дисковый кэш браузера (Яндекс, Chrome, Telegram) для основных файлов
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  if (event.request.url.endsWith(".mp3")) return;
  if (!event.request.url.startsWith("http")) return;
  const url = new URL(event.request.url);
  const isCoreFile =
    event.request.mode === "navigate" ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith("auth.js");


  let networkReq = event.request;
  if (isCoreFile) {
    const bustUrl = new URL(event.request.url);
    bustUrl.searchParams.set("_nc", Date.now());
    networkReq = new Request(bustUrl.toString(), { cache: "no-store" });
  }

  event.respondWith(
    fetch(networkReq)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // Офлайн-режим: отдаём из кэша, игнорируя ?v=... и ?uid=...
        return caches.match(event.request, { ignoreSearch: true });
      })
  );
});
