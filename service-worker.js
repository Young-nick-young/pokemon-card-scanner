// Cache only immutable, release-versioned same-origin static assets.
const CACHE_NAME = "tcg-scanner-v35-foundation-candidate";
const PREFIX = "tcg-scanner-";
const VERSIONED_ASSETS = [
  "./js/config.js?v=20261213-foundation-stage1",
  "./js/set-registry.js?v=20261213-foundation-stage1",
  "./js/schema-v1-adapter.js?v=20261213-foundation-stage1",
  "./js/schema-v1-set-loader.js?v=20261213-foundation-stage1",
  "./js/sets/destined-rivals.js?v=20261213-foundation-stage1",
  "./js/sets/ascended-heroes.js?v=20261213-foundation-stage1",
  "./js/sets/perfect-order.js?v=20261213-foundation-stage1",
  "./js/sets/chaos-rising.js?v=20261213-foundation-stage1",
  "./js/sets/pitch-black.js?v=20261213-foundation-stage1",
  "./js/sets/mega-evolution.js?v=20261213-foundation-stage1",
  "./js/sets/phantasmal-flames.js?v=20261213-foundation-stage1",
  "./js/sets/30th-celebration.js?v=20261213-foundation-stage1",
  "./js/sets/30th-c.js?v=20261213-foundation-stage1",
  "./js/sets/mega-evolution-promos.js?v=20261213-foundation-stage1",
  "./js/sets/delta-reign.js?v=20261213-foundation-stage1",
  "./js/set-selector.js?v=20261213-foundation-stage1",
  "./js/camera.js?v=20261213-foundation-stage1",
  "./js/recognizer.js?v=20261213-foundation-stage1",
  "./js/inventory-request.js?v=20261213-foundation-stage1",
  "./js/inventory.js?v=20261213-foundation-stage1",
  "./js/schema-v1-inventory-loader.js?v=20261213-foundation-stage1",
  "./js/app.js?v=20261213-foundation-stage1"
];
const STATIC_URLS = new Set(VERSIONED_ASSETS.map(path => new URL(path,self.registration.scope).href));

self.addEventListener("install",event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll([...STATIC_URLS])));
  // Do not force activation while an older page may have an in-flight transaction.
});
self.addEventListener("activate",event => {
  event.waitUntil(caches.keys().then(names => Promise.all(
    names.filter(name=>name.startsWith(PREFIX)&&name!==CACHE_NAME).map(name=>caches.delete(name))
  )));
});
self.addEventListener("fetch",event => {
  // Never intercept recognizer, public package, Google inventory/JSONP,
  // mutation, status, navigation or unversioned assets.
  if(event.request.method!=="GET" || !STATIC_URLS.has(event.request.url)) return;
  event.respondWith(caches.open(CACHE_NAME).then(async cache=>{
    const hit=await cache.match(event.request);
    if(hit) return hit;
    const response=await fetch(event.request);
    if(response.ok) await cache.put(event.request,response.clone());
    return response;
  }));
});
