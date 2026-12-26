/*
 * The game's offline copy (a service worker, written to sw.js by the build; see offlineCopy() in
 * vite.config.ts, which fills in the two lists below). The phone runs it beside the game:
 *   - the first time, and after each update, it saves every file of the game in the background;
 *   - pictures, models, sounds and code then come from the phone. Each address changes when its file
 *     does, so a saved copy is never an old one;
 *   - the page itself always comes from the internet when there is a signal, so updates arrive as
 *     before. The saved page is only for when there's none (or it's too weak to wait for).
 * It leaves everything else alone: version.json, the leaderboard, and any other build on this site
 * (the test build and the live game each have their own copy).
 *
 * To switch it off for everyone, make offlineCopy() write a sw.js that only does this:
 *   self.addEventListener('install', () => self.skipWaiting());
 *   self.addEventListener('activate', () => self.registration.unregister());
 */
/** Every file of this build, by its address within the game. */
const FILES = ["assets/main-C37Qi6Bo.js","assets/ArenaPanel-DTHaQIN6.js","assets/DevPanel-CpqmnDWV.js","assets/Effects-BskXTpeO.js","assets/ShipDesigns-C3k6GNIu.js","assets/index.esm-CpL814Ks.js","assets/index.esm-Dfn1IyF9.js","assets/index.esm-cujs37-i.js","assets/audiowide-_uzmiHKb.woff2","assets/background-BwTczWB4.jpg","assets/exo2-CzJRY8la.woff2","assets/exo2-italic-wZPyuTpK.woff2","assets/logo-BFkVnLgj.webp","assets/main-BFPgavYU.css","sfx/sounds.json?v=ca3d163b","codex/fortress-unknown.webp?v=187b49eb","codex/thornbloom-unknown.webp?v=d2fdd9d0","codex/sporecap-unknown.webp?v=6df9f685","codex/owl-unknown.webp?v=e8f20f50","codex/vulture-unknown.webp?v=108ee7d6","codex/minelayer-unknown.webp?v=ae7281ea","codex/crawler-unknown.webp?v=d44ef13f","codex/swarmer-unknown.webp?v=e44fdfd3","codex/sniper-unknown.webp?v=a7576cb5","codex/lancer-unknown.webp?v=dc612911","codex/saboteur-unknown.webp?v=4933cb12","codex/drifter-unknown.webp?v=875edd10","codex/turret-unknown.webp?v=576e2120","codex/beetle-unknown.webp?v=4a6fd2ba","codex/pulsar-unknown.webp?v=3f3faeae","codex/mine-unknown.webp?v=9fbe5509","codex/drone-unknown.webp?v=7e7c1565","codex/worm-unknown.webp?v=35a37ae9","codex/stumpstrider-unknown.webp?v=b11a2c61","codex/cinderray-unknown.webp?v=406cb715","codex/barkglider-unknown.webp?v=9e56264b","codex/mossback-unknown.webp?v=5a1a5939","codex/yeti-unknown.webp?v=9ec2db0d","codex/voltjelly-unknown.webp?v=2db3ac0e","codex/lanternjaw-unknown.webp?v=93ac8977","codex/scarab-unknown.webp?v=37f1dcd9","codex/hermit-unknown.webp?v=a88d5ef9","codex/golem-unknown.webp?v=06f6876e","codex/owl.webp?v=2ddd34d1","models/swarm.glb?v=101a4e2f","codex/manta-unknown.webp?v=69bf3f8e","codex/vulture.webp?v=9b193afd","codex/sporecap.webp?v=287bf0a7","codex/thornbloom.webp?v=533b92c9","codex/elderhorn-unknown.webp?v=c427c3dd","codex/fortress.webp?v=e38ec501","codex/hive-unknown.webp?v=66cd1b42","codex/wyrm-unknown.webp?v=53a64c7e","codex/shardback-unknown.webp?v=09e69af3","codex/spinepuff-unknown.webp?v=1a282030","codex/lancer.webp?v=68d604a0","codex/swarmer.webp?v=7e43d0f7","codex/saboteur.webp?v=af3dcb2d","codex/sniper.webp?v=ae92a5d7","codex/minelayer.webp?v=4ccfec1b","codex/turret.webp?v=8bb2d92f","codex/crawler.webp?v=30b8e035","codex/pulsar.webp?v=583bfa7c","codex/stumpstrider.webp?v=5d8dba29","codex/mine.webp?v=ef78333e","models/bomb.glb?v=6e1922e4","codex/titan-unknown.webp?v=828760a4","codex/voltjelly.webp?v=8a98ef4e","models/missile.glb?v=ac77a84e","codex/barkglider.webp?v=df39be43","codex/drifter.webp?v=a2ee384e","codex/worm.webp?v=9fb72cdf","models/hunter.glb?v=72e9fd89","codex/mossback.webp?v=ea6a2eba","codex/cinderray.webp?v=8918b34d","models/cluster.glb?v=7d9cc63d","galaxy/unknown-ring.webp?v=08149a21","portraits/rook/surprised-talk.webp?v=8d37b8e2","codex/shardback.webp?v=c7c259f4","portraits/rook/happy-talk.webp?v=42bd8acc","portraits/rook/neutral-talk.webp?v=de0ec09e","portraits/rook/sad-talk.webp?v=2ef38960","codex/drone.webp?v=03e8b794","portraits/rook/annoyed-talk.webp?v=1a724011","codex/beetle.webp?v=cd064d24","codex/elderhorn.webp?v=c1799fd0","codex/spinepuff.webp?v=7291f22c","codex/scarab.webp?v=9ced269e","codex/lanternjaw.webp?v=4143f255","codex/hermit.webp?v=4c7215df","galaxy/unknown.webp?v=6f347421","codex/wyrm.webp?v=1837c196","codex/manta.webp?v=39b25812","codex/golem.webp?v=7e32e083","models/disc.glb?v=7f5d97a3","codex/hive.webp?v=8ed557ef","codex/yeti.webp?v=0cfb889b","codex/titan.webp?v=b69d438d","galaxy/stars.webp?v=a4d61eb6","galaxy/sim.webp?v=1735cb6a","galaxy/redwood.webp?v=028f2809","galaxy/lava.webp?v=53daba72","galaxy/ice.webp?v=9d311da8","galaxy/jungle.webp?v=1f9bdba0","portraits/rook/neutral.webp?v=a3558251","portraits/rook/sad.webp?v=37c4941e","portraits/rook/happy.webp?v=3c49ff15","portraits/rook/annoyed.webp?v=df309fd5","vfx/scatter_fx_arc.png?v=35e22bcf","portraits/rook/surprised.webp?v=cec3455e","galaxy/desert.webp?v=99d9d8ca","galaxy/reef.webp?v=9dc40a07","portraits/juno/neutral.webp?v=72541f21","vfx/scatter_fx.png?v=9fc48b0d","vfx/rail_fx_arc.png?v=e586b24b","vfx/scatter_fx_plasma.png?v=76e50876","vfx/scatter_fx_cryo.png?v=27a3cac9","vfx/rail_fx.png?v=e4fa737e","vfx/rail_fx_cryo.png?v=6197fec5","vfx/gun_fx_arc.png?v=2f359442","vfx/rail_fx_plasma.png?v=6cfb9156","vfx/gun_fx.png?v=c75024e1","vfx/gun_fx_plasma.png?v=f3902ab2","vfx/gun_fx_cryo.png?v=af3df2e8","vfx/ordnance_fx_arc.png?v=eb9639b0","vfx/ordnance_fx_plasma.png?v=866015a6","vfx/ordnance_fx_cryo.png?v=035e7a71","vfx/ordnance_fx.png?v=56d6dab6","vfx/missile_fx_arc.png?v=fbd5e445","models/ship-kestrel.webp?v=6f923d61","vfx/missile_fx_plasma.png?v=dd2563c2","vfx/missile_fx_cryo.png?v=d36efc0d","vfx/missile_fx.png?v=e7b963fb","models/ship-valkyrie.webp?v=a3b8cea4","models/ship-atlas.webp?v=a119deaf","models/scarab.glb?v=703a0d61","models/ship-manta.webp?v=3be2eee3","models/juno.webp?v=513be41a","models/scarab.webp?v=562a7bf9","models/rook.webp?v=3bb39452","models/pilot.webp?v=339b1cf7","models/ship-valkyrie.glb?v=1326de5e","models/ship-kestrel.glb?v=38df5d84","models/dragon.glb?v=86d7fef8","models/manta.glb?v=fdd49ff4","models/worm.webp?v=ea5520f3","models/dragon-snow.webp?v=6d2c671b","models/ship-atlas.glb?v=0c0e6d50","models/dragon-ice.webp?v=1ec05cd6","models/golem.webp?v=def00ab6","models/worm.glb?v=401e3bc9","models/manta.webp?v=d260accc","models/yeti.webp?v=c678f8ec","models/golem.glb?v=2003728f","models/titan.webp?v=89caa951","models/ship-manta.glb?v=5dcba078","models/juno.glb?v=10f9af67","models/rook.glb?v=518411b8","models/pilot.glb?v=e8f58507","models/titan.glb?v=cc96d6b3","models/yeti.glb?v=4ef04d00","models/hive.webp?v=be37f796","models/hive.glb?v=858738b4"];
/** This build's page. It's kept in here so that it always matches the files above. */
const PAGE = "<!doctype html>\n<html lang=\"en\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    <meta\n      name=\"viewport\"\n      content=\"width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover\"\n    />\n    <meta name=\"theme-color\" content=\"#1c0a24\" />\n    <meta name=\"mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\" />\n    <meta name=\"apple-mobile-web-app-title\" content=\"Star Rotor\" />\n    <link rel=\"manifest\" href=\"./manifest.webmanifest\" />\n    <link rel=\"icon\" href=\"./icon.svg?v=2cc3469c\" type=\"image/svg+xml\" />\n    <link rel=\"apple-touch-icon\" href=\"./icon.svg?v=2cc3469c\" />\n    <title>Star Rotor</title>\n    <!-- Until the game has set itself up (main.ts adds .ready to <html>), show only the dark\n         background: the flight controls below would otherwise appear while the code downloads. -->\n    <style>html:not(.ready),html:not(.ready) body{background:#080210}html:not(.ready) #hud{visibility:hidden}</style>\n    <script type=\"module\" crossorigin src=\"./assets/main-C37Qi6Bo.js\"></script>\n    <link rel=\"modulepreload\" crossorigin href=\"./assets/ShipDesigns-C3k6GNIu.js\">\n    <link rel=\"modulepreload\" crossorigin href=\"./assets/Effects-BskXTpeO.js\">\n    <link rel=\"stylesheet\" crossorigin href=\"./assets/main-BFPgavYU.css\">\n  </head>\n  <body>\n    <div id=\"app\"></div>\n\n    <div id=\"hud\">\n      <div id=\"stick-zone\">\n        <div id=\"stick-base\"><div id=\"stick-knob\"></div></div>\n      </div>\n\n      <div id=\"buttons\">\n        <!-- The dash ring around GUN: tap anywhere on it to dash that way. Only the ring itself takes touches. -->\n        <div id=\"btn-dash\" aria-label=\"Dash ring\"><svg viewBox=\"0 0 200 200\">\n          <circle id=\"dash-hit\" role=\"button\" aria-label=\"Dash\" cx=\"100\" cy=\"100\" r=\"78\" />\n          <circle class=\"rim\" cx=\"100\" cy=\"100\" r=\"57\" />\n        </svg>\n          <!-- GUN sits inside the ring as one piece: its border line is the ring's inner edge. -->\n          <div class=\"lcd-ring\"></div>\n          <div id=\"btn-gun\" class=\"btn btn-big\" role=\"button\" aria-label=\"Machine gun\">GUN</div>\n        </div>\n        <div id=\"btn-missile\" class=\"btn\" role=\"button\" aria-label=\"Missile\">MSL</div>\n        <div id=\"btn-special\" class=\"btn\" role=\"button\" aria-label=\"Nova special ability\">NOVA</div>\n      </div>\n\n      <div id=\"fps\"></div>\n    </div>\n\n    <div id=\"rotate\">\n      <div class=\"rotate-msg\"><span class=\"rotate-icon\">⟳</span><span>Turn your phone<br />sideways to play</span></div>\n    </div>\n\n  </body>\n</html>\n";

const ROOT = self.registration.scope;
const HOME = new URL(ROOT).pathname;
const STORE = `star-rotor ${ROOT}`;
const ours = new Set(FILES.map((f) => new URL(f, ROOT).href));

/** Save what isn't saved yet, a few at a time. If the signal drops, what arrived is kept for the next try. */
async function saveAll() {
  const store = await caches.open(STORE);
  const have = new Set((await store.keys()).map((r) => r.url));
  const missing = [...ours].filter((url) => !have.has(url));
  const next = async () => {
    for (let url = missing.shift(); url; url = missing.shift()) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      await store.put(url, res);
    }
  };
  await Promise.all([next(), next(), next()]);
}

/** Drop files that only older builds used. */
async function tidy() {
  const store = await caches.open(STORE);
  for (const r of await store.keys()) if (!ours.has(r.url)) await store.delete(r);
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(saveAll());
});

self.addEventListener('activate', (e) => e.waitUntil(tidy().then(() => self.clients.claim())));

/** The newest page from the internet, or the saved one if that fails or takes too long. */
async function page(request, url) {
  const online = fetch(request).then((res) => (res.ok ? res : Promise.reject(new Error(String(res.status)))));
  // (?v= is the game reloading into an update it has just heard of, so the signal is good: be patient.)
  const patience = new Promise((_, stop) => setTimeout(() => stop(new Error('slow')), url.searchParams.has('v') ? 15000 : 4000));
  try {
    return await Promise.race([online, patience]);
  } catch {
    online.catch(() => {});
    return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

/** A file from the phone, or from the internet (and saved) if it isn't there. */
async function file(request) {
  const store = await caches.open(STORE);
  const hit = await store.match(request.url);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await store.put(request.url, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const url = new URL(r.url);
  if (r.mode === 'navigate') {
    if (url.origin === self.location.origin && (url.pathname === HOME || url.pathname === `${HOME}index.html`)) e.respondWith(page(r, url));
  } else if (ours.has(url.href)) e.respondWith(file(r));
});
