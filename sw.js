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
const FILES = ["assets/main-Dm_fB9Uk.js","assets/index.esm-CpL814Ks.js","assets/index.esm-Dfn1IyF9.js","assets/index.esm-cujs37-i.js","assets/audiowide-_uzmiHKb.woff2","assets/background-BwTczWB4.jpg","assets/exo2-CzJRY8la.woff2","assets/exo2-italic-wZPyuTpK.woff2","assets/logo-BFkVnLgj.webp","assets/main-B0-WsGzq.css","sfx/sounds.json?v=ca3d163b","codex/fortress-unknown.webp?v=187b49eb","codex/thornbloom-unknown.webp?v=d2fdd9d0","codex/sporecap-unknown.webp?v=6df9f685","codex/owl-unknown.webp?v=e8f20f50","codex/vulture-unknown.webp?v=108ee7d6","codex/swarmer-unknown.webp?v=e44fdfd3","codex/lancer-unknown.webp?v=dc612911","codex/saboteur-unknown.webp?v=4933cb12","codex/drifter-unknown.webp?v=875edd10","codex/turret-unknown.webp?v=576e2120","codex/beetle-unknown.webp?v=4a6fd2ba","codex/drone-unknown.webp?v=7e7c1565","codex/minelayer-unknown.webp?v=d917b16c","codex/pulsar-unknown.webp?v=c2308f35","codex/mine-unknown.webp?v=96c692a0","codex/crawler-unknown.webp?v=0eb9b9db","codex/sniper-unknown.webp?v=b9749537","codex/worm-unknown.webp?v=35a37ae9","codex/stumpstrider-unknown.webp?v=b11a2c61","codex/cinderray-unknown.webp?v=406cb715","codex/barkglider-unknown.webp?v=9e56264b","codex/mossback-unknown.webp?v=5a1a5939","codex/yeti-unknown.webp?v=9ec2db0d","codex/voltjelly-unknown.webp?v=2db3ac0e","codex/lanternjaw-unknown.webp?v=93ac8977","codex/mother-unknown.webp?v=f0b81102","codex/scarab-unknown.webp?v=37f1dcd9","codex/hermit-unknown.webp?v=a88d5ef9","codex/golem-unknown.webp?v=06f6876e","codex/owl.webp?v=2ddd34d1","portraits/juno/annoyed-blink.webp?v=c3271700","portraits/juno/happy-blink.webp?v=95473891","portraits/juno/sad-blink.webp?v=d89bab16","portraits/rook/annoyed-blink.webp?v=1a6b2ebc","codex/shriker-unknown.webp?v=67c0941b","models/swarm.glb?v=101a4e2f","codex/manta-unknown.webp?v=69bf3f8e","portraits/rook/sad-blink.webp?v=0a6ed224","codex/vulture.webp?v=9b193afd","portraits/rook/happy-blink.webp?v=17af1d6d","portraits/rook/neutral-blink.webp?v=ccbc9926","portraits/juno/neutral-blink.webp?v=1e411680","portraits/pip/annoyed-blink.webp?v=80fe3334","portraits/juno/surprised-blink.webp?v=2cc9fbd3","portraits/rook/surprised-blink.webp?v=ede580c0","portraits/pip/sad-blink.webp?v=d9f92cb2","portraits/pip/happy-blink.webp?v=7b9c724c","codex/sporecap.webp?v=287bf0a7","codex/thornbloom.webp?v=533b92c9","portraits/pip/neutral-blink.webp?v=1cc36d0c","codex/elderhorn-unknown.webp?v=c427c3dd","portraits/shriker/annoyed-blink.webp?v=00e07c7e","portraits/shriker/neutral-blink.webp?v=d3137375","codex/fortress.webp?v=e38ec501","codex/hive-unknown.webp?v=66cd1b42","codex/wyrm-unknown.webp?v=53a64c7e","codex/shardback-unknown.webp?v=09e69af3","portraits/shriker/sad-blink.webp?v=31cbd165","portraits/pip/surprised-blink.webp?v=b0adc5dd","codex/spinepuff-unknown.webp?v=1a282030","codex/lancer.webp?v=68d604a0","codex/swarmer.webp?v=7e43d0f7","codex/saboteur.webp?v=af3dcb2d","codex/turret.webp?v=8bb2d92f","codex/pulsar.webp?v=655956a0","portraits/bot/sad-talk.webp?v=53e3e3f1","portraits/bot/neutral-talk.webp?v=3b7e4249","portraits/bot/surprised-talk.webp?v=00edc454","portraits/bot/annoyed-talk.webp?v=bce74bb0","portraits/bot/happy-talk.webp?v=6a82890a","codex/stumpstrider.webp?v=5d8dba29","codex/mine.webp?v=99ef0c4b","portraits/bot/annoyed-blink.webp?v=62046a51","portraits/bot/happy-blink.webp?v=62046a51","portraits/bot/neutral-blink.webp?v=62046a51","portraits/bot/sad-blink.webp?v=62046a51","portraits/bot/surprised-blink.webp?v=62046a51","models/bomb.glb?v=6e1922e4","codex/titan-unknown.webp?v=828760a4","codex/voltjelly.webp?v=8a98ef4e","portraits/pip/neutral-talk.webp?v=29e424be","models/missile.glb?v=ac77a84e","codex/minelayer.webp?v=8ce858ee","portraits/pip/happy-talk.webp?v=75812cd8","codex/barkglider.webp?v=df39be43","codex/drifter.webp?v=a2ee384e","codex/worm.webp?v=9fb72cdf","models/hunter.glb?v=72e9fd89","portraits/juno/annoyed-talk.webp?v=f5928a57","codex/sniper.webp?v=9a88f810","portraits/juno/neutral-talk.webp?v=57561043","portraits/juno/surprised-talk.webp?v=b85e60d7","portraits/juno/sad-talk.webp?v=045ebbb3","portraits/juno/happy-talk.webp?v=55046632","codex/mossback.webp?v=ea6a2eba","codex/cinderray.webp?v=8918b34d","models/cluster.glb?v=7d9cc63d","portraits/rook/surprised-talk.webp?v=8d37b8e2","codex/shardback.webp?v=c7c259f4","portraits/rook/happy-talk.webp?v=42bd8acc","portraits/rook/neutral-talk.webp?v=de0ec09e","portraits/rook/sad-talk.webp?v=2ef38960","codex/drone.webp?v=03e8b794","portraits/rook/annoyed-talk.webp?v=1a724011","codex/beetle.webp?v=cd064d24","portraits/shriker3/neutral-talk.webp?v=83ddfc0d","portraits/shriker3/sad-talk.webp?v=5fd5b063","codex/elderhorn.webp?v=c1799fd0","codex/spinepuff.webp?v=7291f22c","portraits/shriker3/annoyed-talk.webp?v=50dc496c","portraits/shriker/neutral-talk.webp?v=ec3a9a36","models/mine.glb?v=a0d73187","portraits/shriker/sad-talk.webp?v=ff11f4bf","codex/scarab.webp?v=9ced269e","portraits/shriker/annoyed-talk.webp?v=1bc841a7","codex/lanternjaw.webp?v=4143f255","codex/crawler.webp?v=f44ab5dc","portraits/shriker2/sad-talk.webp?v=2a79efe1","portraits/shriker2/neutral-talk.webp?v=63ac9107","codex/hermit.webp?v=4c7215df","portraits/shriker2/annoyed-talk.webp?v=fa8737aa","galaxy/unknown.webp?v=6f347421","codex/wyrm.webp?v=1837c196","codex/shriker.webp?v=4a4d6176","codex/manta.webp?v=39b25812","codex/golem.webp?v=7e32e083","models/disc.glb?v=7f5d97a3","codex/hive.webp?v=8ed557ef","codex/yeti.webp?v=0cfb889b","codex/mother.webp?v=323ea8dd","models/bolt-faces.webp?v=c6d33932","codex/titan.webp?v=b69d438d","models/mine.webp?v=95d698d1","galaxy/stars.webp?v=a4d61eb6","galaxy/sim.webp?v=1735cb6a","galaxy/redwood.webp?v=028f2809","galaxy/lava.webp?v=53daba72","models/swarmer.glb?v=ae92cd1c","models/tendril.webp?v=90b32112","models/swarmer.webp?v=9b516881","models/sniper.webp?v=0509ac04","galaxy/ice.webp?v=9d311da8","galaxy/jungle.webp?v=1f9bdba0","models/claw.webp?v=50a45a0e","models/lancer.webp?v=813a7d39","models/sniper.glb?v=1886b372","portraits/rook/neutral.webp?v=a3558251","portraits/rook/sad.webp?v=37c4941e","portraits/rook/happy.webp?v=3c49ff15","portraits/rook/annoyed.webp?v=df309fd5","vfx/scatter_fx_arc.png?v=35e22bcf","models/crawler.webp?v=ec1af48c","portraits/rook/surprised.webp?v=cec3455e","portraits/bot/neutral.webp?v=ead348c2","galaxy/desert.webp?v=99d9d8ca","portraits/bot/happy.webp?v=7eceec3a","portraits/bot/surprised.webp?v=09f92448","portraits/bot/annoyed.webp?v=c187bc0f","portraits/bot/sad.webp?v=c0cd80d8","models/pulsar.webp?v=7b7592e4","galaxy/reef.webp?v=9dc40a07","portraits/juno/annoyed.webp?v=27ad6a90","portraits/juno/happy.webp?v=ae9eaef3","portraits/juno/sad.webp?v=d39dab6d","portraits/juno/surprised.webp?v=ea972b67","models/minelayer.webp?v=50837fce","portraits/juno/neutral.webp?v=4c691b68","models/claw.glb?v=3fa37a57","models/drone.webp?v=23d69492","models/lancer.glb?v=a574bd48","vfx/scatter_fx.png?v=9fc48b0d","vfx/rail_fx_arc.png?v=e586b24b","vfx/scatter_fx_plasma.png?v=76e50876","vfx/scatter_fx_cryo.png?v=27a3cac9","models/nest.webp?v=4258baed","vfx/rail_fx.png?v=e4fa737e","vfx/rail_fx_cryo.png?v=6197fec5","models/minelayer.glb?v=e0b3d979","models/shriker1.webp?v=4d7990ad","vfx/gun_fx_arc.png?v=2f359442","vfx/rail_fx_plasma.png?v=6cfb9156","vfx/scatter_fx_shrikershot.png?v=e6009faf","portraits/pip/annoyed.webp?v=173606de","portraits/pip/sad.webp?v=51753e70","portraits/pip/happy.webp?v=d3811c45","portraits/pip/annoyed-talk.webp?v=ac455b75","portraits/pip/sad-talk.webp?v=ae8c5ab1","portraits/pip/surprised.webp?v=7abe6e9f","portraits/pip/surprised-talk.webp?v=839c8489","portraits/pip/neutral.webp?v=be4018d5","galaxy/station.webp?v=fa7b3795","portraits/shriker/sad.webp?v=79531ce7","vfx/gun_fx.png?v=c75024e1","vfx/gun_fx_plasma.png?v=f3902ab2","vfx/gun_fx_cryo.png?v=af3df2e8","portraits/shriker/annoyed.webp?v=09e9ff17","models/crawler.glb?v=d07869dc","portraits/shriker/neutral.webp?v=4d357989","models/pulsar.glb?v=01bfe02c","portraits/shriker2/sad.webp?v=a8f8f6e3","portraits/shriker3/sad.webp?v=a9918285","portraits/shriker2/annoyed.webp?v=37f9f473","portraits/shriker3/annoyed.webp?v=42e41930","models/drone.glb?v=846922b4","portraits/shriker2/neutral.webp?v=e4388c82","portraits/shriker3/neutral.webp?v=629a1480","vfx/ordnance_fx_arc.png?v=eb9639b0","vfx/ordnance_fx_plasma.png?v=866015a6","vfx/ordnance_fx_cryo.png?v=035e7a71","vfx/ordnance_fx.png?v=56d6dab6","models/tendril.glb?v=dd01e92d","vfx/missile_fx_arc.png?v=fbd5e445","models/ship-kestrel.webp?v=6f923d61","vfx/missile_fx_plasma.png?v=dd2563c2","vfx/missile_fx_cryo.png?v=d36efc0d","vfx/missile_fx.png?v=e7b963fb","models/ship-valkyrie.webp?v=a3b8cea4","models/ship-atlas.webp?v=a119deaf","vfx/missile_fx_shriker.png?v=6ec287c4","models/nest.glb?v=bd122133","models/shriker2.webp?v=dcf6c334","models/shriker1.glb?v=b61bc07c","models/scarab.glb?v=703a0d61","models/ship-manta.webp?v=3be2eee3","models/juno.webp?v=513be41a","models/scarab.webp?v=562a7bf9","models/rook.webp?v=3bb39452","models/bolt.webp?v=241dcad3","models/pilot.webp?v=339b1cf7","models/shriker3.webp?v=63d2ea55","models/ship-valkyrie.glb?v=1326de5e","models/ship-kestrel.glb?v=38df5d84","models/dragon.glb?v=86d7fef8","models/manta.glb?v=fdd49ff4","models/pip.webp?v=5f155c28","models/worm.webp?v=ea5520f3","models/motherbase.webp?v=3ad55f8a","models/motherbase.glb?v=b803eba8","models/dragon-snow.webp?v=6d2c671b","models/ship-atlas.glb?v=0c0e6d50","models/dragon-ice.webp?v=1ec05cd6","models/golem.webp?v=def00ab6","models/worm.glb?v=401e3bc9","models/manta.webp?v=d260accc","models/mother.webp?v=8de829ef","models/bolt.glb?v=7ee50fc6","models/yeti.webp?v=c678f8ec","models/shriker2.glb?v=f025fa3b","models/golem.glb?v=2003728f","models/shriker3.glb?v=46ea35a6","models/titan.webp?v=89caa951","models/mother.glb?v=132f71b3","models/ship-manta.glb?v=5dcba078","models/juno.glb?v=10f9af67","models/rook.glb?v=518411b8","models/pip.glb?v=5b68081a","models/pilot.glb?v=e8f58507","models/titan.glb?v=cc96d6b3","models/yeti.glb?v=4ef04d00","models/hive.webp?v=be37f796","models/hive.glb?v=858738b4"];
/** This build's page. It's kept in here so that it always matches the files above. */
const PAGE = "<!doctype html>\n<html lang=\"en\">\n  <head>\n    <meta charset=\"UTF-8\" />\n    <meta\n      name=\"viewport\"\n      content=\"width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover\"\n    />\n    <meta name=\"theme-color\" content=\"#1c0a24\" />\n    <meta name=\"mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\" />\n    <meta name=\"apple-mobile-web-app-title\" content=\"Star Rotor\" />\n    <link rel=\"manifest\" href=\"./manifest.webmanifest\" />\n    <link rel=\"icon\" href=\"./icon.svg?v=2cc3469c\" type=\"image/svg+xml\" />\n    <link rel=\"apple-touch-icon\" href=\"./icon.svg?v=2cc3469c\" />\n    <title>Star Rotor</title>\n    <!-- Until the game has set itself up (main.ts adds .ready to <html>), show only the dark\n         background: the flight controls below would otherwise appear while the code downloads. -->\n    <style>html:not(.ready),html:not(.ready) body{background:#080210}html:not(.ready) #hud{visibility:hidden}</style>\n    <script type=\"module\" crossorigin src=\"./assets/main-Dm_fB9Uk.js\"></script>\n    <link rel=\"stylesheet\" crossorigin href=\"./assets/main-B0-WsGzq.css\">\n  </head>\n  <body>\n    <div id=\"app\"></div>\n\n    <div id=\"hud\">\n      <div id=\"stick-zone\">\n        <div id=\"stick-base\"><div id=\"stick-knob\"></div></div>\n      </div>\n\n      <div id=\"buttons\">\n        <!-- The dash ring around GUN: tap anywhere on it to dash that way. Only the ring itself takes touches. -->\n        <div id=\"btn-dash\" aria-label=\"Dash ring\"><svg viewBox=\"0 0 200 200\">\n          <circle id=\"dash-hit\" role=\"button\" aria-label=\"Dash\" cx=\"100\" cy=\"100\" r=\"78\" />\n          <circle class=\"rim\" cx=\"100\" cy=\"100\" r=\"57\" />\n        </svg>\n          <!-- GUN sits inside the ring as one piece: its border line is the ring's inner edge. -->\n          <div class=\"lcd-ring\"></div>\n          <div id=\"btn-gun\" class=\"btn btn-big\" role=\"button\" aria-label=\"Machine gun\">GUN</div>\n        </div>\n        <div id=\"btn-missile\" class=\"btn\" role=\"button\" aria-label=\"Missile\">MSL</div>\n        <div id=\"btn-special\" class=\"btn\" role=\"button\" aria-label=\"Nova special ability\">NOVA</div>\n      </div>\n\n      <div id=\"fps\"></div>\n    </div>\n\n    <div id=\"rotate\">\n      <div class=\"rotate-msg\"><span class=\"rotate-icon\">⟳</span><span>Turn your phone<br />sideways to play</span></div>\n    </div>\n\n  </body>\n</html>\n";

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
