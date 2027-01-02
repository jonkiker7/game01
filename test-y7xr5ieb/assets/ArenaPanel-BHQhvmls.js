var e=[[`The Swarm`,[[`drone`,`Drone`],[`swarmer`,`Swarmer`],[`hive`,`Hive`],[`lancer`,`Lancer`],[`sniper`,`Sniper`],[`minelayer`,`Mine Layer`]]],[`Ground`,[[`pulsar`,`Pulsar`],[`crawler`,`Shield Crawler`]]],[`Jungle`,[[`thornbloom`,`Thornbloom`],[`sporecap`,`Sporecap`]]],[`Desert`,[[`vulture`,`Carrion Vulture`],[`beetle`,`Stink Beetle`]]],[`Ice`,[[`owl`,`Snow Owl`],[`drifter`,`Frost Drifter`]]],[`Lava`,[[`shardback`,`Shardback`],[`cinderray`,`Cinder Ray`]]],[`Redwood`,[[`barkglider`,`Barkglider`],[`stumpstrider`,`Stumpstrider`]]],[`Reef`,[[`voltjelly`,`Volt Jelly`],[`spinepuff`,`Spinepuff`]]],[`Bosses`,[[`titan`,`Fly Trap`],[`hive`,`Jungle Titan`],[`scarab`,`Dung Beetle`],[`worm`,`Sandworm`],[`wyrm`,`Frost Dragons`],[`yeti`,`Yeti`],[`golem`,`Obsidian Golem`],[`manta`,`Magma Manta`],[`mossback`,`Mossback`],[`shriker`,`Shriker (Desert)`],[`shriker2`,`Shriker (Lava)`],[`shriker3`,`Shriker (Reef)`],[`mother`,`Hive Mother`],[`shriker4`,`Shriker (his last fight)`],[`elderhorn`,`Elderhorn`],[`hermit`,`Hermit King`],[`lanternjaw`,`Lanternjaw`],[`flyer`,`Skyreaver`],[`tank`,`Juggernaut`]].map(([e,t])=>[`boss:${e}`,t])]],t=`
#arena-panel {
  position: fixed;
  top: calc(140px + env(safe-area-inset-top));
  right: calc(12px + var(--safe-r, 0px));
  z-index: 50;
  width: 190px;
  font: 12px/1.3 system-ui, sans-serif;
  color: #eef;
  background: rgba(14, 10, 30, 0.88);
  border: 1px solid rgba(160, 140, 255, 0.5);
  border-radius: 8px;
  touch-action: manipulation;
  user-select: none;
}
#arena-panel .head {
  padding: 6px 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  cursor: pointer;
}
#arena-panel .body { padding: 0 8px 8px; display: grid; gap: 6px; }
#arena-panel.closed .body { display: none; }
#arena-panel.closed { width: auto; }
#arena-panel select, #arena-panel button {
  font: inherit;
  color: inherit;
  background: rgba(40, 30, 80, 0.9);
  border: 1px solid rgba(160, 140, 255, 0.5);
  border-radius: 5px;
  padding: 5px 6px;
  width: 100%;
}
#arena-panel .row { display: flex; gap: 6px; }
#arena-panel .row > * { flex: 1; }
#arena-panel .spawn { background: #5b3fd6; font-weight: 700; }
#arena-panel label { display: flex; align-items: center; gap: 6px; }
#arena-panel label input { width: auto; }
`,n=class{h;el;planetSel;constructor(n){this.h=n;let r=document.createElement(`style`);r.textContent=t,document.head.appendChild(r),this.el=document.createElement(`div`),this.el.id=`arena-panel`,this.el.className=`closed`;let i=e.map(([e,t])=>`<optgroup label="${e}">${t.map(([e,t])=>`<option value="${e}">${t}</option>`).join(``)}</optgroup>`).join(``);this.el.innerHTML=`
      <div class="head">⚔ ARENA ▸</div>
      <div class="body">
        <select class="planet">
          <option value="jungle">Planet: Jungle</option>
          <option value="desert">Planet: Desert</option>
          <option value="ice">Planet: Ice</option>
        </select>
        <select class="enemy">${i}</select>
        <div class="row">
          <select class="count">${[1,2,3,5,10].map(e=>`<option value="${e}">× ${e}</option>`).join(``)}</select>
          <button class="spawn">SPAWN</button>
        </div>
        <div class="row">
          <button class="clear">CLEAR ALL</button>
        </div>
        <label><input type="checkbox" class="god" /> Invincible</label>
      </div>`,document.body.appendChild(this.el);for(let e of[`pointerdown`,`pointerup`,`touchstart`,`mousedown`])this.el.addEventListener(e,e=>e.stopPropagation());let a=e=>this.el.querySelector(e),o=a(`.head`),s=e=>{this.el.classList.toggle(`closed`,e),o.textContent=e?`⚔ ARENA ▸`:`⚔ ARENA ▾`};o.addEventListener(`click`,()=>s(!this.el.classList.contains(`closed`))),this.planetSel=a(`.planet`),this.planetSel.addEventListener(`change`,()=>n.setPlanet(this.planetSel.value));let c=a(`.enemy`),l=a(`.count`);a(`.spawn`).addEventListener(`click`,()=>{n.spawn(c.value,Number(l.value)),s(!0)}),a(`.clear`).addEventListener(`click`,()=>{n.clear(),s(!0)});let u=a(`.god`);u.addEventListener(`change`,()=>n.setInvincible(u.checked)),this.show(!1)}show(e){this.el.style.display=e?``:`none`,e&&(this.planetSel.value=this.h.planet())}};export{n as ArenaPanel};