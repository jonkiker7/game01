import{a as e,c as t,d as n,i as r,l as i,n as a,o,r as s,s as c,t as l,u}from"./main-C37Qi6Bo.js";import{J as d,Q as f,Y as p}from"./Effects-BskXTpeO.js";var m=class e{constructor(t,n,r,i,a=`div`){this.parent=t,this.object=n,this.property=r,this._disabled=!1,this._hidden=!1,this.initialValue=this.getValue(),this.domElement=document.createElement(a),this.domElement.classList.add(`controller`),this.domElement.classList.add(i),this.$name=document.createElement(`div`),this.$name.classList.add(`name`),e.nextNameID=e.nextNameID||0,this.$name.id=`lil-gui-name-${++e.nextNameID}`,this.$widget=document.createElement(`div`),this.$widget.classList.add(`widget`),this.$disable=this.$widget,this.domElement.appendChild(this.$name),this.domElement.appendChild(this.$widget),this.domElement.addEventListener(`keydown`,e=>e.stopPropagation()),this.domElement.addEventListener(`keyup`,e=>e.stopPropagation()),this.parent.children.push(this),this.parent.controllers.push(this),this.parent.$children.appendChild(this.domElement),this._listenCallback=this._listenCallback.bind(this),this.name(r)}name(e){return this._name=e,this.$name.textContent=e,this}onChange(e){return this._onChange=e,this}_callOnChange(){this.parent._callOnChange(this),this._onChange!==void 0&&this._onChange.call(this,this.getValue()),this._changed=!0}onFinishChange(e){return this._onFinishChange=e,this}_callOnFinishChange(){this._changed&&(this.parent._callOnFinishChange(this),this._onFinishChange!==void 0&&this._onFinishChange.call(this,this.getValue())),this._changed=!1}reset(){return this.setValue(this.initialValue),this._callOnFinishChange(),this}enable(e=!0){return this.disable(!e)}disable(e=!0){return e===this._disabled||(this._disabled=e,this.domElement.classList.toggle(`disabled`,e),this.$disable.toggleAttribute(`disabled`,e)),this}show(e=!0){return this._hidden=!e,this.domElement.style.display=this._hidden?`none`:``,this}hide(){return this.show(!1)}options(e){let t=this.parent.add(this.object,this.property,e);return t.name(this._name),this.destroy(),t}min(e){return this}max(e){return this}step(e){return this}decimals(e){return this}listen(e=!0){return this._listening=e,this._listenCallbackID!==void 0&&(cancelAnimationFrame(this._listenCallbackID),this._listenCallbackID=void 0),this._listening&&this._listenCallback(),this}_listenCallback(){this._listenCallbackID=requestAnimationFrame(this._listenCallback);let e=this.save();e!==this._listenPrevValue&&this.updateDisplay(),this._listenPrevValue=e}getValue(){return this.object[this.property]}setValue(e){return this.getValue()!==e&&(this.object[this.property]=e,this._callOnChange(),this.updateDisplay()),this}updateDisplay(){return this}load(e){return this.setValue(e),this._callOnFinishChange(),this}save(){return this.getValue()}destroy(){this.listen(!1),this.parent.children.splice(this.parent.children.indexOf(this),1),this.parent.controllers.splice(this.parent.controllers.indexOf(this),1),this.parent.$children.removeChild(this.domElement)}},h=class extends m{constructor(e,t,n){super(e,t,n,`boolean`,`label`),this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`checkbox`),this.$input.setAttribute(`aria-labelledby`,this.$name.id),this.$widget.appendChild(this.$input),this.$input.addEventListener(`change`,()=>{this.setValue(this.$input.checked),this._callOnFinishChange()}),this.$disable=this.$input,this.updateDisplay()}updateDisplay(){return this.$input.checked=this.getValue(),this}};function g(e){let t,n;return(t=e.match(/(#|0x)?([a-f0-9]{6})/i))?n=t[2]:(t=e.match(/rgb\(\s*(\d*)\s*,\s*(\d*)\s*,\s*(\d*)\s*\)/))?n=parseInt(t[1]).toString(16).padStart(2,0)+parseInt(t[2]).toString(16).padStart(2,0)+parseInt(t[3]).toString(16).padStart(2,0):(t=e.match(/^#?([a-f0-9])([a-f0-9])([a-f0-9])$/i))&&(n=t[1]+t[1]+t[2]+t[2]+t[3]+t[3]),n?`#`+n:!1}var ee={isPrimitive:!0,match:e=>typeof e==`string`,fromHexString:g,toHexString:g},_={isPrimitive:!0,match:e=>typeof e==`number`,fromHexString:e=>parseInt(e.substring(1),16),toHexString:e=>`#`+e.toString(16).padStart(6,0)},v=[ee,_,{isPrimitive:!1,match:e=>Array.isArray(e),fromHexString(e,t,n=1){let r=_.fromHexString(e);t[0]=(r>>16&255)/255*n,t[1]=(r>>8&255)/255*n,t[2]=(r&255)/255*n},toHexString([e,t,n],r=1){r=255/r;let i=e*r<<16^t*r<<8^(n*r|0);return _.toHexString(i)}},{isPrimitive:!1,match:e=>Object(e)===e,fromHexString(e,t,n=1){let r=_.fromHexString(e);t.r=(r>>16&255)/255*n,t.g=(r>>8&255)/255*n,t.b=(r&255)/255*n},toHexString({r:e,g:t,b:n},r=1){r=255/r;let i=e*r<<16^t*r<<8^(n*r|0);return _.toHexString(i)}}];function y(e){return v.find(t=>t.match(e))}var b=class extends m{constructor(e,t,n,r){super(e,t,n,`color`),this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`color`),this.$input.setAttribute(`tabindex`,-1),this.$input.setAttribute(`aria-labelledby`,this.$name.id),this.$text=document.createElement(`input`),this.$text.setAttribute(`type`,`text`),this.$text.setAttribute(`spellcheck`,`false`),this.$text.setAttribute(`aria-labelledby`,this.$name.id),this.$display=document.createElement(`div`),this.$display.classList.add(`display`),this.$display.appendChild(this.$input),this.$widget.appendChild(this.$display),this.$widget.appendChild(this.$text),this._format=y(this.initialValue),this._rgbScale=r,this._initialValueHexString=this.save(),this._textFocused=!1,this.$input.addEventListener(`input`,()=>{this._setValueFromHexString(this.$input.value)}),this.$input.addEventListener(`blur`,()=>{this._callOnFinishChange()}),this.$text.addEventListener(`input`,()=>{let e=g(this.$text.value);e&&this._setValueFromHexString(e)}),this.$text.addEventListener(`focus`,()=>{this._textFocused=!0,this.$text.select()}),this.$text.addEventListener(`blur`,()=>{this._textFocused=!1,this.updateDisplay(),this._callOnFinishChange()}),this.$disable=this.$text,this.updateDisplay()}reset(){return this._setValueFromHexString(this._initialValueHexString),this}_setValueFromHexString(e){if(this._format.isPrimitive){let t=this._format.fromHexString(e);this.setValue(t)}else this._format.fromHexString(e,this.getValue(),this._rgbScale),this._callOnChange(),this.updateDisplay()}save(){return this._format.toHexString(this.getValue(),this._rgbScale)}load(e){return this._setValueFromHexString(e),this._callOnFinishChange(),this}updateDisplay(){return this.$input.value=this._format.toHexString(this.getValue(),this._rgbScale),this._textFocused||(this.$text.value=this.$input.value.substring(1)),this.$display.style.backgroundColor=this.$input.value,this}},x=class extends m{constructor(e,t,n){super(e,t,n,`function`),this.$button=document.createElement(`button`),this.$button.appendChild(this.$name),this.$widget.appendChild(this.$button),this.$button.addEventListener(`click`,e=>{e.preventDefault(),this.getValue().call(this.object),this._callOnChange()}),this.$button.addEventListener(`touchstart`,()=>{},{passive:!0}),this.$disable=this.$button}},S=class extends m{constructor(e,t,n,r,i,a){super(e,t,n,`number`),this._initInput(),this.min(r),this.max(i);let o=a!==void 0;this.step(o?a:this._getImplicitStep(),o),this.updateDisplay()}decimals(e){return this._decimals=e,this.updateDisplay(),this}min(e){return this._min=e,this._onUpdateMinMax(),this}max(e){return this._max=e,this._onUpdateMinMax(),this}step(e,t=!0){return this._step=e,this._stepExplicit=t,this}updateDisplay(){let e=this.getValue();if(this._hasSlider){let t=(e-this._min)/(this._max-this._min);t=Math.max(0,Math.min(t,1)),this.$fill.style.width=t*100+`%`}return this._inputFocused||(this.$input.value=this._decimals===void 0?e:e.toFixed(this._decimals)),this}_initInput(){this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`text`),this.$input.setAttribute(`aria-labelledby`,this.$name.id),window.matchMedia(`(pointer: coarse)`).matches&&(this.$input.setAttribute(`type`,`number`),this.$input.setAttribute(`step`,`any`)),this.$widget.appendChild(this.$input),this.$disable=this.$input;let e=()=>{let e=parseFloat(this.$input.value);isNaN(e)||(this._stepExplicit&&(e=this._snap(e)),this.setValue(this._clamp(e)))},t=e=>{let t=parseFloat(this.$input.value);isNaN(t)||(this._snapClampSetValue(t+e),this.$input.value=this.getValue())},n=e=>{e.key===`Enter`&&this.$input.blur(),e.code===`ArrowUp`&&(e.preventDefault(),t(this._step*this._arrowKeyMultiplier(e))),e.code===`ArrowDown`&&(e.preventDefault(),t(this._step*this._arrowKeyMultiplier(e)*-1))},r=e=>{this._inputFocused&&(e.preventDefault(),t(this._step*this._normalizeMouseWheel(e)))},i=!1,a,o,s,c,l,u=e=>{a=e.clientX,o=s=e.clientY,i=!0,c=this.getValue(),l=0,window.addEventListener(`mousemove`,d),window.addEventListener(`mouseup`,f)},d=e=>{if(i){let t=e.clientX-a,n=e.clientY-o;Math.abs(n)>5?(e.preventDefault(),this.$input.blur(),i=!1,this._setDraggingStyle(!0,`vertical`)):Math.abs(t)>5&&f()}if(!i){let t=e.clientY-s;l-=t*this._step*this._arrowKeyMultiplier(e),c+l>this._max?l=this._max-c:c+l<this._min&&(l=this._min-c),this._snapClampSetValue(c+l)}s=e.clientY},f=()=>{this._setDraggingStyle(!1,`vertical`),this._callOnFinishChange(),window.removeEventListener(`mousemove`,d),window.removeEventListener(`mouseup`,f)};this.$input.addEventListener(`input`,e),this.$input.addEventListener(`keydown`,n),this.$input.addEventListener(`wheel`,r,{passive:!1}),this.$input.addEventListener(`mousedown`,u),this.$input.addEventListener(`focus`,()=>{this._inputFocused=!0}),this.$input.addEventListener(`blur`,()=>{this._inputFocused=!1,this.updateDisplay(),this._callOnFinishChange()})}_initSlider(){this._hasSlider=!0,this.$slider=document.createElement(`div`),this.$slider.classList.add(`slider`),this.$fill=document.createElement(`div`),this.$fill.classList.add(`fill`),this.$slider.appendChild(this.$fill),this.$widget.insertBefore(this.$slider,this.$input),this.domElement.classList.add(`hasSlider`);let e=(e,t,n,r,i)=>(e-t)/(n-t)*(i-r)+r,t=t=>{let n=this.$slider.getBoundingClientRect(),r=e(t,n.left,n.right,this._min,this._max);this._snapClampSetValue(r)},n=e=>{this._setDraggingStyle(!0),t(e.clientX),window.addEventListener(`mousemove`,r),window.addEventListener(`mouseup`,i)},r=e=>{t(e.clientX)},i=()=>{this._callOnFinishChange(),this._setDraggingStyle(!1),window.removeEventListener(`mousemove`,r),window.removeEventListener(`mouseup`,i)},a=!1,o,s,c=e=>{e.preventDefault(),this._setDraggingStyle(!0),t(e.touches[0].clientX),a=!1},l=e=>{e.touches.length>1||(this._hasScrollBar?(o=e.touches[0].clientX,s=e.touches[0].clientY,a=!0):c(e),window.addEventListener(`touchmove`,u,{passive:!1}),window.addEventListener(`touchend`,d))},u=e=>{if(a){let t=e.touches[0].clientX-o,n=e.touches[0].clientY-s;Math.abs(t)>Math.abs(n)?c(e):(window.removeEventListener(`touchmove`,u),window.removeEventListener(`touchend`,d))}else e.preventDefault(),t(e.touches[0].clientX)},d=()=>{this._callOnFinishChange(),this._setDraggingStyle(!1),window.removeEventListener(`touchmove`,u),window.removeEventListener(`touchend`,d)},f=this._callOnFinishChange.bind(this),p;this.$slider.addEventListener(`mousedown`,n),this.$slider.addEventListener(`touchstart`,l,{passive:!1}),this.$slider.addEventListener(`wheel`,e=>{if(Math.abs(e.deltaX)<Math.abs(e.deltaY)&&this._hasScrollBar)return;e.preventDefault();let t=this._normalizeMouseWheel(e)*this._step;this._snapClampSetValue(this.getValue()+t),this.$input.value=this.getValue(),clearTimeout(p),p=setTimeout(f,400)},{passive:!1})}_setDraggingStyle(e,t=`horizontal`){this.$slider&&this.$slider.classList.toggle(`active`,e),document.body.classList.toggle(`lil-gui-dragging`,e),document.body.classList.toggle(`lil-gui-${t}`,e)}_getImplicitStep(){return this._hasMin&&this._hasMax?(this._max-this._min)/1e3:.1}_onUpdateMinMax(){!this._hasSlider&&this._hasMin&&this._hasMax&&(this._stepExplicit||this.step(this._getImplicitStep(),!1),this._initSlider(),this.updateDisplay())}_normalizeMouseWheel(e){let{deltaX:t,deltaY:n}=e;return Math.floor(e.deltaY)!==e.deltaY&&e.wheelDelta&&(t=0,n=-e.wheelDelta/120,n*=this._stepExplicit?1:10),t+-n}_arrowKeyMultiplier(e){let t=this._stepExplicit?1:10;return e.shiftKey?t*=10:e.altKey&&(t/=10),t}_snap(e){let t=0;return this._hasMin?t=this._min:this._hasMax&&(t=this._max),e-=t,e=Math.round(e/this._step)*this._step,e+=t,e=parseFloat(e.toPrecision(15)),e}_clamp(e){return e<this._min&&(e=this._min),e>this._max&&(e=this._max),e}_snapClampSetValue(e){this.setValue(this._clamp(this._snap(e)))}get _hasScrollBar(){let e=this.parent.root.$children;return e.scrollHeight>e.clientHeight}get _hasMin(){return this._min!==void 0}get _hasMax(){return this._max!==void 0}},C=class extends m{constructor(e,t,n,r){super(e,t,n,`option`),this.$select=document.createElement(`select`),this.$select.setAttribute(`aria-labelledby`,this.$name.id),this.$display=document.createElement(`div`),this.$display.classList.add(`display`),this.$select.addEventListener(`change`,()=>{this.setValue(this._values[this.$select.selectedIndex]),this._callOnFinishChange()}),this.$select.addEventListener(`focus`,()=>{this.$display.classList.add(`focus`)}),this.$select.addEventListener(`blur`,()=>{this.$display.classList.remove(`focus`)}),this.$widget.appendChild(this.$select),this.$widget.appendChild(this.$display),this.$disable=this.$select,this.options(r)}options(e){return this._values=Array.isArray(e)?e:Object.values(e),this._names=Array.isArray(e)?e:Object.keys(e),this.$select.replaceChildren(),this._names.forEach(e=>{let t=document.createElement(`option`);t.textContent=e,this.$select.appendChild(t)}),this.updateDisplay(),this}updateDisplay(){let e=this.getValue(),t=this._values.indexOf(e);return this.$select.selectedIndex=t,this.$display.textContent=t===-1?e:this._names[t],this}},w=class extends m{constructor(e,t,n){super(e,t,n,`string`),this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`text`),this.$input.setAttribute(`spellcheck`,`false`),this.$input.setAttribute(`aria-labelledby`,this.$name.id),this.$input.addEventListener(`input`,()=>{this.setValue(this.$input.value)}),this.$input.addEventListener(`keydown`,e=>{e.code===`Enter`&&this.$input.blur()}),this.$input.addEventListener(`blur`,()=>{this._callOnFinishChange()}),this.$widget.appendChild(this.$input),this.$disable=this.$input,this.updateDisplay()}updateDisplay(){return this.$input.value=this.getValue(),this}},T=`.lil-gui {
  font-family: var(--font-family);
  font-size: var(--font-size);
  line-height: 1;
  font-weight: normal;
  font-style: normal;
  text-align: left;
  color: var(--text-color);
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
  --background-color: #1f1f1f;
  --text-color: #ebebeb;
  --title-background-color: #111111;
  --title-text-color: #ebebeb;
  --widget-color: #424242;
  --hover-color: #4f4f4f;
  --focus-color: #595959;
  --number-color: #2cc9ff;
  --string-color: #a2db3c;
  --font-size: 11px;
  --input-font-size: 11px;
  --font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
  --font-family-mono: Menlo, Monaco, Consolas, "Droid Sans Mono", monospace;
  --padding: 4px;
  --spacing: 4px;
  --widget-height: 20px;
  --title-height: calc(var(--widget-height) + var(--spacing) * 1.25);
  --name-width: 45%;
  --slider-knob-width: 2px;
  --slider-input-width: 27%;
  --color-input-width: 27%;
  --slider-input-min-width: 45px;
  --color-input-min-width: 45px;
  --folder-indent: 7px;
  --widget-padding: 0 0 0 3px;
  --widget-border-radius: 2px;
  --checkbox-size: calc(0.75 * var(--widget-height));
  --scrollbar-width: 5px;
}
.lil-gui, .lil-gui * {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
.lil-gui.root {
  width: var(--width, 245px);
  display: flex;
  flex-direction: column;
  background: var(--background-color);
}
.lil-gui.root > .title {
  background: var(--title-background-color);
  color: var(--title-text-color);
}
.lil-gui.root > .children {
  overflow-x: hidden;
  overflow-y: auto;
}
.lil-gui.root > .children::-webkit-scrollbar {
  width: var(--scrollbar-width);
  height: var(--scrollbar-width);
  background: var(--background-color);
}
.lil-gui.root > .children::-webkit-scrollbar-thumb {
  border-radius: var(--scrollbar-width);
  background: var(--focus-color);
}
@media (pointer: coarse) {
  .lil-gui.allow-touch-styles, .lil-gui.allow-touch-styles .lil-gui {
    --widget-height: 28px;
    --padding: 6px;
    --spacing: 6px;
    --font-size: 13px;
    --input-font-size: 16px;
    --folder-indent: 10px;
    --scrollbar-width: 7px;
    --slider-input-min-width: 50px;
    --color-input-min-width: 65px;
  }
}
.lil-gui.force-touch-styles, .lil-gui.force-touch-styles .lil-gui {
  --widget-height: 28px;
  --padding: 6px;
  --spacing: 6px;
  --font-size: 13px;
  --input-font-size: 16px;
  --folder-indent: 10px;
  --scrollbar-width: 7px;
  --slider-input-min-width: 50px;
  --color-input-min-width: 65px;
}
.lil-gui.autoPlace {
  max-height: 100%;
  position: fixed;
  top: 0;
  right: 15px;
  z-index: 1001;
}

.lil-gui .controller {
  display: flex;
  align-items: center;
  padding: 0 var(--padding);
  margin: var(--spacing) 0;
}
.lil-gui .controller.disabled {
  opacity: 0.5;
}
.lil-gui .controller.disabled, .lil-gui .controller.disabled * {
  pointer-events: none !important;
}
.lil-gui .controller > .name {
  min-width: var(--name-width);
  flex-shrink: 0;
  white-space: pre;
  padding-right: var(--spacing);
  line-height: var(--widget-height);
}
.lil-gui .controller .widget {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  min-height: var(--widget-height);
}
.lil-gui .controller.string input {
  color: var(--string-color);
}
.lil-gui .controller.boolean {
  cursor: pointer;
}
.lil-gui .controller.color .display {
  width: 100%;
  height: var(--widget-height);
  border-radius: var(--widget-border-radius);
  position: relative;
}
@media (hover: hover) {
  .lil-gui .controller.color .display:hover:before {
    content: " ";
    display: block;
    position: absolute;
    border-radius: var(--widget-border-radius);
    border: 1px solid #fff9;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
  }
}
.lil-gui .controller.color input[type=color] {
  opacity: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
}
.lil-gui .controller.color input[type=text] {
  margin-left: var(--spacing);
  font-family: var(--font-family-mono);
  min-width: var(--color-input-min-width);
  width: var(--color-input-width);
  flex-shrink: 0;
}
.lil-gui .controller.option select {
  opacity: 0;
  position: absolute;
  width: 100%;
  max-width: 100%;
}
.lil-gui .controller.option .display {
  position: relative;
  pointer-events: none;
  border-radius: var(--widget-border-radius);
  height: var(--widget-height);
  line-height: var(--widget-height);
  max-width: 100%;
  overflow: hidden;
  word-break: break-all;
  padding-left: 0.55em;
  padding-right: 1.75em;
  background: var(--widget-color);
}
@media (hover: hover) {
  .lil-gui .controller.option .display.focus {
    background: var(--focus-color);
  }
}
.lil-gui .controller.option .display.active {
  background: var(--focus-color);
}
.lil-gui .controller.option .display:after {
  font-family: "lil-gui";
  content: "↕";
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  padding-right: 0.375em;
}
.lil-gui .controller.option .widget,
.lil-gui .controller.option select {
  cursor: pointer;
}
@media (hover: hover) {
  .lil-gui .controller.option .widget:hover .display {
    background: var(--hover-color);
  }
}
.lil-gui .controller.number input {
  color: var(--number-color);
}
.lil-gui .controller.number.hasSlider input {
  margin-left: var(--spacing);
  width: var(--slider-input-width);
  min-width: var(--slider-input-min-width);
  flex-shrink: 0;
}
.lil-gui .controller.number .slider {
  width: 100%;
  height: var(--widget-height);
  background: var(--widget-color);
  border-radius: var(--widget-border-radius);
  padding-right: var(--slider-knob-width);
  overflow: hidden;
  cursor: ew-resize;
  touch-action: pan-y;
}
@media (hover: hover) {
  .lil-gui .controller.number .slider:hover {
    background: var(--hover-color);
  }
}
.lil-gui .controller.number .slider.active {
  background: var(--focus-color);
}
.lil-gui .controller.number .slider.active .fill {
  opacity: 0.95;
}
.lil-gui .controller.number .fill {
  height: 100%;
  border-right: var(--slider-knob-width) solid var(--number-color);
  box-sizing: content-box;
}

.lil-gui-dragging .lil-gui {
  --hover-color: var(--widget-color);
}
.lil-gui-dragging * {
  cursor: ew-resize !important;
}

.lil-gui-dragging.lil-gui-vertical * {
  cursor: ns-resize !important;
}

.lil-gui .title {
  height: var(--title-height);
  font-weight: 600;
  padding: 0 var(--padding);
  width: 100%;
  text-align: left;
  background: none;
  text-decoration-skip: objects;
}
.lil-gui .title:before {
  font-family: "lil-gui";
  content: "▾";
  padding-right: 2px;
  display: inline-block;
}
.lil-gui .title:active {
  background: var(--title-background-color);
  opacity: 0.75;
}
@media (hover: hover) {
  body:not(.lil-gui-dragging) .lil-gui .title:hover {
    background: var(--title-background-color);
    opacity: 0.85;
  }
  .lil-gui .title:focus {
    text-decoration: underline var(--focus-color);
  }
}
.lil-gui.root > .title:focus {
  text-decoration: none !important;
}
.lil-gui.closed > .title:before {
  content: "▸";
}
.lil-gui.closed > .children {
  transform: translateY(-7px);
  opacity: 0;
}
.lil-gui.closed:not(.transition) > .children {
  display: none;
}
.lil-gui.transition > .children {
  transition-duration: 300ms;
  transition-property: height, opacity, transform;
  transition-timing-function: cubic-bezier(0.2, 0.6, 0.35, 1);
  overflow: hidden;
  pointer-events: none;
}
.lil-gui .children:empty:before {
  content: "Empty";
  padding: 0 var(--padding);
  margin: var(--spacing) 0;
  display: block;
  height: var(--widget-height);
  font-style: italic;
  line-height: var(--widget-height);
  opacity: 0.5;
}
.lil-gui.root > .children > .lil-gui > .title {
  border: 0 solid var(--widget-color);
  border-width: 1px 0;
  transition: border-color 300ms;
}
.lil-gui.root > .children > .lil-gui.closed > .title {
  border-bottom-color: transparent;
}
.lil-gui + .controller {
  border-top: 1px solid var(--widget-color);
  margin-top: 0;
  padding-top: var(--spacing);
}
.lil-gui .lil-gui .lil-gui > .title {
  border: none;
}
.lil-gui .lil-gui .lil-gui > .children {
  border: none;
  margin-left: var(--folder-indent);
  border-left: 2px solid var(--widget-color);
}
.lil-gui .lil-gui .controller {
  border: none;
}

.lil-gui label, .lil-gui input, .lil-gui button {
  -webkit-tap-highlight-color: transparent;
}
.lil-gui input {
  border: 0;
  outline: none;
  font-family: var(--font-family);
  font-size: var(--input-font-size);
  border-radius: var(--widget-border-radius);
  height: var(--widget-height);
  background: var(--widget-color);
  color: var(--text-color);
  width: 100%;
}
@media (hover: hover) {
  .lil-gui input:hover {
    background: var(--hover-color);
  }
  .lil-gui input:active {
    background: var(--focus-color);
  }
}
.lil-gui input:disabled {
  opacity: 1;
}
.lil-gui input[type=text],
.lil-gui input[type=number] {
  padding: var(--widget-padding);
  -moz-appearance: textfield;
}
.lil-gui input[type=text]:focus,
.lil-gui input[type=number]:focus {
  background: var(--focus-color);
}
.lil-gui input[type=checkbox] {
  appearance: none;
  width: var(--checkbox-size);
  height: var(--checkbox-size);
  border-radius: var(--widget-border-radius);
  text-align: center;
  cursor: pointer;
}
.lil-gui input[type=checkbox]:checked:before {
  font-family: "lil-gui";
  content: "✓";
  font-size: var(--checkbox-size);
  line-height: var(--checkbox-size);
}
@media (hover: hover) {
  .lil-gui input[type=checkbox]:focus {
    box-shadow: inset 0 0 0 1px var(--focus-color);
  }
}
.lil-gui button {
  outline: none;
  cursor: pointer;
  font-family: var(--font-family);
  font-size: var(--font-size);
  color: var(--text-color);
  width: 100%;
  border: none;
}
.lil-gui .controller button {
  height: var(--widget-height);
  text-transform: none;
  background: var(--widget-color);
  border-radius: var(--widget-border-radius);
}
@media (hover: hover) {
  .lil-gui .controller button:hover {
    background: var(--hover-color);
  }
  .lil-gui .controller button:focus {
    box-shadow: inset 0 0 0 1px var(--focus-color);
  }
}
.lil-gui .controller button:active {
  background: var(--focus-color);
}

@font-face {
  font-family: "lil-gui";
  src: url("data:application/font-woff;charset=utf-8;base64,d09GRgABAAAAAAUsAAsAAAAACJwAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAABHU1VCAAABCAAAAH4AAADAImwmYE9TLzIAAAGIAAAAPwAAAGBKqH5SY21hcAAAAcgAAAD0AAACrukyyJBnbHlmAAACvAAAAF8AAACEIZpWH2hlYWQAAAMcAAAAJwAAADZfcj2zaGhlYQAAA0QAAAAYAAAAJAC5AHhobXR4AAADXAAAABAAAABMAZAAAGxvY2EAAANsAAAAFAAAACgCEgIybWF4cAAAA4AAAAAeAAAAIAEfABJuYW1lAAADoAAAASIAAAIK9SUU/XBvc3QAAATEAAAAZgAAAJCTcMc2eJxVjbEOgjAURU+hFRBK1dGRL+ALnAiToyMLEzFpnPz/eAshwSa97517c/MwwJmeB9kwPl+0cf5+uGPZXsqPu4nvZabcSZldZ6kfyWnomFY/eScKqZNWupKJO6kXN3K9uCVoL7iInPr1X5baXs3tjuMqCtzEuagm/AAlzQgPAAB4nGNgYRBlnMDAysDAYM/gBiT5oLQBAwuDJAMDEwMrMwNWEJDmmsJwgCFeXZghBcjlZMgFCzOiKOIFAB71Bb8AeJy1kjFuwkAQRZ+DwRAwBtNQRUGKQ8OdKCAWUhAgKLhIuAsVSpWz5Bbkj3dEgYiUIszqWdpZe+Z7/wB1oCYmIoboiwiLT2WjKl/jscrHfGg/pKdMkyklC5Zs2LEfHYpjcRoPzme9MWWmk3dWbK9ObkWkikOetJ554fWyoEsmdSlt+uR0pCJR34b6t/TVg1SY3sYvdf8vuiKrpyaDXDISiegp17p7579Gp3p++y7HPAiY9pmTibljrr85qSidtlg4+l25GLCaS8e6rRxNBmsnERunKbaOObRz7N72ju5vdAjYpBXHgJylOAVsMseDAPEP8LYoUHicY2BiAAEfhiAGJgZWBgZ7RnFRdnVJELCQlBSRlATJMoLV2DK4glSYs6ubq5vbKrJLSbGrgEmovDuDJVhe3VzcXFwNLCOILB/C4IuQ1xTn5FPilBTj5FPmBAB4WwoqAHicY2BkYGAA4sk1sR/j+W2+MnAzpDBgAyEMQUCSg4EJxAEAwUgFHgB4nGNgZGBgSGFggJMhDIwMqEAYAByHATJ4nGNgAIIUNEwmAABl3AGReJxjYAACIQYlBiMGJ3wQAEcQBEV4nGNgZGBgEGZgY2BiAAEQyQWEDAz/wXwGAAsPATIAAHicXdBNSsNAHAXwl35iA0UQXYnMShfS9GPZA7T7LgIu03SSpkwzYTIt1BN4Ak/gKTyAeCxfw39jZkjymzcvAwmAW/wgwHUEGDb36+jQQ3GXGot79L24jxCP4gHzF/EIr4jEIe7wxhOC3g2TMYy4Q7+Lu/SHuEd/ivt4wJd4wPxbPEKMX3GI5+DJFGaSn4qNzk8mcbKSR6xdXdhSzaOZJGtdapd4vVPbi6rP+cL7TGXOHtXKll4bY1Xl7EGnPtp7Xy2n00zyKLVHfkHBa4IcJ2oD3cgggWvt/V/FbDrUlEUJhTn/0azVWbNTNr0Ens8de1tceK9xZmfB1CPjOmPH4kitmvOubcNpmVTN3oFJyjzCvnmrwhJTzqzVj9jiSX911FjeAAB4nG3HMRKCMBBA0f0giiKi4DU8k0V2GWbIZDOh4PoWWvq6J5V8If9NVNQcaDhyouXMhY4rPTcG7jwYmXhKq8Wz+p762aNaeYXom2n3m2dLTVgsrCgFJ7OTmIkYbwIbC6vIB7WmFfAAAA==") format("woff");
}`;function E(e){let t=document.createElement(`style`);t.innerHTML=e;let n=document.querySelector(`head link[rel=stylesheet], head style`);n?document.head.insertBefore(t,n):document.head.appendChild(t)}var D=!1,te=class e{constructor({parent:e,autoPlace:t=e===void 0,container:n,width:r,title:i=`Controls`,closeFolders:a=!1,injectStyles:o=!0,touchStyles:s=!0}={}){this.parent=e,this.root=e?e.root:this,this.children=[],this.controllers=[],this.folders=[],this._closed=!1,this._hidden=!1,this.domElement=document.createElement(`div`),this.domElement.classList.add(`lil-gui`),this.$title=document.createElement(`button`),this.$title.classList.add(`title`),this.$title.setAttribute(`aria-expanded`,!0),this.$title.addEventListener(`click`,()=>this.openAnimated(this._closed)),this.$title.addEventListener(`touchstart`,()=>{},{passive:!0}),this.$children=document.createElement(`div`),this.$children.classList.add(`children`),this.domElement.appendChild(this.$title),this.domElement.appendChild(this.$children),this.title(i),this.parent?(this.parent.children.push(this),this.parent.folders.push(this),this.parent.$children.appendChild(this.domElement)):(this.domElement.classList.add(`root`),s&&this.domElement.classList.add(`allow-touch-styles`),!D&&o&&(E(T),D=!0),n?n.appendChild(this.domElement):t&&(this.domElement.classList.add(`autoPlace`),document.body.appendChild(this.domElement)),r&&this.domElement.style.setProperty(`--width`,r+`px`),this._closeFolders=a)}add(e,t,n,r,i){if(Object(n)===n)return new C(this,e,t,n);let a=e[t];switch(typeof a){case`number`:return new S(this,e,t,n,r,i);case`boolean`:return new h(this,e,t);case`string`:return new w(this,e,t);case`function`:return new x(this,e,t)}console.error(`gui.add failed
	property:`,t,`
	object:`,e,`
	value:`,a)}addColor(e,t,n=1){return new b(this,e,t,n)}addFolder(t){let n=new e({parent:this,title:t});return this.root._closeFolders&&n.close(),n}load(e,t=!0){return e.controllers&&this.controllers.forEach(t=>{t instanceof x||t._name in e.controllers&&t.load(e.controllers[t._name])}),t&&e.folders&&this.folders.forEach(t=>{t._title in e.folders&&t.load(e.folders[t._title])}),this}save(e=!0){let t={controllers:{},folders:{}};return this.controllers.forEach(e=>{if(!(e instanceof x)){if(e._name in t.controllers)throw Error(`Cannot save GUI with duplicate property "${e._name}"`);t.controllers[e._name]=e.save()}}),e&&this.folders.forEach(e=>{if(e._title in t.folders)throw Error(`Cannot save GUI with duplicate folder "${e._title}"`);t.folders[e._title]=e.save()}),t}open(e=!0){return this._setClosed(!e),this.$title.setAttribute(`aria-expanded`,!this._closed),this.domElement.classList.toggle(`closed`,this._closed),this}close(){return this.open(!1)}_setClosed(e){this._closed!==e&&(this._closed=e,this._callOnOpenClose(this))}show(e=!0){return this._hidden=!e,this.domElement.style.display=this._hidden?`none`:``,this}hide(){return this.show(!1)}openAnimated(e=!0){return this._setClosed(!e),this.$title.setAttribute(`aria-expanded`,!this._closed),requestAnimationFrame(()=>{let t=this.$children.clientHeight;this.$children.style.height=t+`px`,this.domElement.classList.add(`transition`);let n=e=>{e.target===this.$children&&(this.$children.style.height=``,this.domElement.classList.remove(`transition`),this.$children.removeEventListener(`transitionend`,n))};this.$children.addEventListener(`transitionend`,n);let r=e?this.$children.scrollHeight:0;this.domElement.classList.toggle(`closed`,!e),requestAnimationFrame(()=>{this.$children.style.height=r+`px`})}),this}title(e){return this._title=e,this.$title.textContent=e,this}reset(e=!0){return(e?this.controllersRecursive():this.controllers).forEach(e=>e.reset()),this}onChange(e){return this._onChange=e,this}_callOnChange(e){this.parent&&this.parent._callOnChange(e),this._onChange!==void 0&&this._onChange.call(this,{object:e.object,property:e.property,value:e.getValue(),controller:e})}onFinishChange(e){return this._onFinishChange=e,this}_callOnFinishChange(e){this.parent&&this.parent._callOnFinishChange(e),this._onFinishChange!==void 0&&this._onFinishChange.call(this,{object:e.object,property:e.property,value:e.getValue(),controller:e})}onOpenClose(e){return this._onOpenClose=e,this}_callOnOpenClose(e){this.parent&&this.parent._callOnOpenClose(e),this._onOpenClose!==void 0&&this._onOpenClose.call(this,e)}destroy(){this.parent&&(this.parent.children.splice(this.parent.children.indexOf(this),1),this.parent.folders.splice(this.parent.folders.indexOf(this),1)),this.domElement.parentElement&&this.domElement.parentElement.removeChild(this.domElement),Array.from(this.children).forEach(e=>e.destroy())}controllersRecursive(){let e=Array.from(this.controllers);return this.folders.forEach(t=>{e=e.concat(t.controllersRecursive())}),e}foldersRecursive(){let e=Array.from(this.folders);return this.folders.forEach(t=>{e=e.concat(t.foldersRecursive())}),e}},ne=`star-rotor-dev`,O={shadowMode:`live`,shadowArea:190,cameraDistance:f},k=(e=>JSON.parse(JSON.stringify(e)))(d),re=[`sim`,`jungle`,`desert`,`ice`,`lava`,`redwood`,`reef`,`city`];function A(f){let m={...O,shadowMode:f.getShadowMode()};try{let e=JSON.parse(localStorage.getItem(ne)??`null`),t=e?.defaults;if(e?.look&&t?.look)for(let n of Object.keys(O))n!==`shadowMode`&&n in e.look&&l(t.look[n],O[n])&&(m[n]=e.look[n]);for(let n of re){let r=e?.planets?.[n],i=t?.planets?.[n];if(r&&i&&i.beyond===s[n].beyond)for(let e of Object.keys(s[n]))e in r&&l(i[e],s[n][e])&&(a[n][e]=r[e])}if(e?.tuning&&t?.tuning)for(let n of Object.keys(d)){let r=e.tuning[n],i=t.tuning[n],a=k[n];if(r&&i)for(let e of Object.keys(a))e in r&&l(i[e],a[e])&&(d[n][e]=r[e])}}catch{}let h=``,g=()=>{f.shadows.area=m.shadowArea,m.shadowMode!==h&&f.setShadows(m.shadowMode),h=m.shadowMode,f.setCameraDistance(m.cameraDistance),f.lookChanged()},ee=()=>{try{localStorage.setItem(ne,JSON.stringify({look:m,planets:a,tuning:d,defaults:{look:O,planets:s,tuning:k}}))}catch{}},_=()=>{g(),ee()},v={};for(let e of Object.keys(s.jungle))Object.defineProperty(v,e,{get:()=>a[f.getBiome()][e],set:t=>a[f.getBiome()][e]=t});let y=document.createElement(`div`);y.id=`dev-panel`,document.body.appendChild(y);let b=new te({title:`DEV`,container:y,width:250});b.close();let x=t(),S=b.addFolder(`Cloud look`),C={...f.getCloudLook(),reset:()=>{}},w=()=>f.setCloudLook({opacity:C.opacity,color:C.color});S.add(C,`opacity`,0,2,.05).name(`opacity (1 = normal)`).onChange(w),S.addColor(C,`color`).name(`colour`).onChange(w),C.reset=()=>{Object.assign(C,f.setCloudLook(null)),S.controllers.forEach(e=>e.updateDisplay())},S.add(C,`reset`).name(`↺ reset cloud look`),S.close();let T=b.addFolder(`Planet look`),E=T.addFolder(`Lighting`);E.add(v,`sunIntensity`,0,5,.05).name(`sun brightness`).onChange(_),E.addColor(v,`sunColor`).name(`sun colour`).onChange(_),E.add(v,`sunAngle`,-180,180,1).name(`sun direction °`).onChange(_),E.add(v,`sunHeight`,15,89,1).name(`sun height °`).onChange(_),E.add(v,`rimLight`,0,3,.05).name(`rim light`).onChange(_),E.addColor(v,`rimColor`).name(`rim light colour`).onChange(_),E.add(v,`shadowDarkness`,0,1,.05).name(`shadow darkness`).onChange(_);let D=T.addFolder(`Canyon fog`);D.addColor(v,`fogColor`).name(`colour`).onChange(_),D.add(v,`fogDensity`,0,.6,.01).name(`density`).onChange(_),D.add(v,`fogHeight`,0,1,.01).name(`height (0 = floor, 1 = rim)`).onChange(_);let A=T.addFolder(`Glow and vignette`);A.add(v,`glowStrength`,0,3,.05).name(`glow strength`).onChange(_),A.add(v,`glowSpread`,0,1,.05).name(`glow spread`).onChange(_),A.add(v,`glowThreshold`,0,3,.05).name(`glow threshold`).onChange(_),A.add(v,`haloStrength`,0,2,.05).name(`halo strength (halos mode)`).onChange(_),A.add(v,`vignette`,0,1,.05).name(`vignette strength`).onChange(_),A.add(v,`vignetteSize`,0,90,1).name(`vignette clear centre %`).onChange(_);let ie=null,ae=()=>{let e=f.getBiome();e!==ie&&(ie=e,T.title(`Planet look: ${e.toUpperCase()}`),S.title(`Cloud look: ${e.toUpperCase()}`),Object.assign(C,f.getCloudLook()),S.controllers.forEach(e=>e.updateDisplay()),T.controllersRecursive().forEach(e=>e.updateDisplay()))};if(ae(),setInterval(ae,500),x){let t=b.addFolder(`New base (live)`);t.add(e,`lamps`,0,2,.05).name(`Lamps and neon`).onChange(o),t.add(e,`ambient`,0,1,.02).name(`Fill light`).onChange(o),t.addColor(e,`sky`).name(`Fill colour`).onChange(o),t.addColor(e,`ground`).name(`Shade colour`).onChange(o),t.add(e,`keyPower`,0,1.5,.05).name(`Overhead light`).onChange(o),t.addColor(e,`key`).name(`Overhead colour`).onChange(o),t.add(r,`out`,12,30,.5).name(`Camera: back`),t.add(r,`up`,12,34,.5).name(`Camera: height`),t.add(r,`ahead`,0,8,.5).name(`Camera: look ahead`)}b.addFolder(`Camera`).add(m,`cameraDistance`,.7,3,.05).name(`camera distance ×`).onChange(_);let oe=b.addFolder(`Shadows (all planets)`);oe.add(m,`shadowMode`,{"baked (terrain once per arena)":`baked`,"live (all, every frame)":`live`,off:`off`}).name(`mode`).onChange(_),oe.add(m,`shadowArea`,60,250,5).name(`live area (bigger = blurrier)`).onChange(_);let j=b.addFolder(`Performance`),M=f.perf;j.add({get copy(){return u()}},`copy`).name(`offline copy`).listen().disable(),j.add({get size(){return n()}},`size`).name(`screen`).listen().disable(),j.add(M,`fps`).name(`fps`).listen().disable(),j.add(M,`frameMs`).name(`frame time ms`).listen().disable(),j.add(M,`cpuMs`).name(`game code ms`).listen().disable(),j.add(M,`logicMs`).name(`  of which game logic ms`).listen().disable(),j.add(M,`worstMs`).name(`worst frame ms (½ s)`).listen().disable(),j.add(M,`drawCalls`).name(`draw calls`).listen().disable(),j.add(M,`triangles`).name(`triangles`).listen().disable(),j.add(M,`bakeMs`).name(`last shadow bake ms`).listen().disable(),j.add(M,`programs`).name(`shaders compiled`).listen().disable(),j.add(M,`geometries`).name(`geometries in GPU`).listen().disable(),j.add(M,`textures`).name(`textures in GPU`).listen().disable();let N={quality:f.getQuality(),glow:f.getGlow(),outlines:!0,plants:!0,healthBars:!0,resolution:1};j.add(N,`quality`,{HIGH:`high`,LOW:`low`}).name(`quality`).onChange(e=>f.setQuality(e)),j.add(N,`glow`,{"auto (light on HIGH, halos on LOW)":`auto`,"full bloom":`full`,"light bloom (½ res)":`light`,"halos (no post-processing)":`halos`,off:`off`}).name(`glow (saved)`).onChange(e=>f.setGlow(e)),j.add(N,`outlines`).name(`ink outlines`).onChange(e=>f.setOutlines(e)),j.add(N,`plants`).name(`trees, plants, rocks`).onChange(e=>f.setProps(e)),j.add(N,`healthBars`).name(`enemy health bars`).onChange(e=>f.setHealthBars(e)),j.add(N,`resolution`,.4,1,.05).name(`resolution ×`).onChange(e=>f.setResScale(e));let P=j.addFolder(`UI effects`),F={texture:`plain`,glows:!1,drift:!1,noUi:!1,plain:!1},I=document.body.classList;P.add(F,`noUi`).name(`hide all UI (test)`).onChange(e=>I.toggle(`perf-no-ui`,e)),P.add(F,`plain`).name(`plain UI: no frames/texture (test)`).onChange(e=>I.toggle(`perf-plain`,e)),P.add(F,`texture`,{"plain (default)":`plain`,"blended (first restyle)":`blend`,off:`off`}).name(`LCD texture`).onChange(e=>{I.toggle(`fx-lcd-blend`,e===`blend`),I.toggle(`fx-lcd-off`,e===`off`)}),P.add(F,`glows`).name(`live glows`).onChange(e=>I.toggle(`fx-glow`,e)),P.add(F,`drift`).name(`turning notches`).onChange(e=>I.toggle(`fx-drift`,e)),setInterval(()=>{N.outlines||f.setOutlines(!1)},1e3);let L=b.addFolder(`Gameplay`);L.close();let R=L.addFolder(`Ship`);R.add(d.ship,`maxSpeed`,10,120,1).name(`top speed`).onChange(_),R.add(d.ship,`boostSpeed`,40,300,5).name(`boost speed`).onChange(_),R.add(d.ship,`rollSpeed`,20,200,5).name(`dodge speed`).onChange(_);let z=L.addFolder(`Gun heat (Expert Mode)`);z.add(d.gun,`overheatTime`,1,20,.5).name(`seconds of fire to overheat`).onChange(_),z.add(d.gun,`coolTime`,.5,10,.25).name(`seconds to cool (let go)`).onChange(_),z.add(d.gun,`overheatLock`,.5,8,.25).name(`seconds stopped when overheated`).onChange(_),z.add(d.gun,`dashVent`,0,1,.05).name(`heat vented per dash`).onChange(_);let B=L.addFolder(`Planet difficulty (from next mission)`),V=(e,t,n)=>{B.add(e,t,.25,25,.05).name(n).onChange(_);let r=B.add({get text(){let n=p(e[t]);return`HP ${n.health.toFixed(2)} · dmg ${n.damage.toFixed(2)} · count ${n.crowd.toFixed(2)}`},set text(e){}},`text`).disable().listen();r.$name.style.display=`none`,r.$widget.style.minWidth=`100%`};V(d.difficulty,`sim`,`💠 Simulator`),V(d.difficulty,`jungle`,`🌿 Jungle`),V(d.difficulty,`desert`,`🏜 Desert`),V(d.difficulty,`ice`,`❄ Ice`),V(d.difficulty,`lava`,`🌋 Lava`),V(d.difficulty,`redwood`,`🌲 Redwood`),V(d.difficulty,`reef`,`🐠 Reef`),V(d.tourDifficulty,`first`,`✦ Tour: 1st planet`),V(d.tourDifficulty,`second`,`✦ Tour: 2nd planet`),V(d.tourDifficulty,`third`,`✦ Tour: 3rd planet`),B.add(d.bosses,`health`,.5,3,.05).name(`★ Boss health × (next boss)`).onChange(_);let se=B.addFolder(`Expert Mode, on planets (from next mission)`);se.add(d.expert,`health`,1,3,.05).name(`× enemy health`).onChange(_),se.add(d.expert,`damage`,1,3,.05).name(`× enemy damage`).onChange(_);let H=L.addFolder(`Jungle Titan camera (live)`);H.add(d.titan,`zoom`,1,2,.05).name(`camera pulls back ×`).onChange(_),H.add(d.titan,`lean`,0,.7,.05).name(`camera leans toward it`).onChange(_),H.add(d.titan,`leanMost`,0,50,1).name(`lean, at most`).onChange(_);let U=L.addFolder(`Hive Mother (live)`);U.add(d.hive,`zoom`,1,2,.05).name(`camera pulls back ×`).onChange(_),U.add(d.hive,`lean`,0,.7,.05).name(`camera leans toward her`).onChange(_),U.add(d.hive,`leanMost`,0,50,1).name(`lean, at most`).onChange(_),U.add(d.hive,`health`,.25,3,.05).name(`health × (next fight)`).onChange(_),U.add(d.hive,`walk`,0,20,.5).name(`walking speed`).onChange(_),U.add(d.hive,`turn`,.05,1,.01).name(`turning speed`).onChange(_),U.add(d.hive,`hatch`,3,15,.5).name(`seconds until eggs hatch`).onChange(_),U.add(d.hive,`swarmers`,0,20,1).name(`most swarmers at once`).onChange(_);let W=L.addFolder(`Endless Swarm (from next round)`);W.add({skip:()=>f.skipRound()},`skip`).name(`▸▸ Finish this round`),W.add(d.endless,`difficulty`,.25,5,.05).name(`round 1 difficulty`).onChange(_),W.add(d.endless,`growth`,0,.5,.01).name(`harder each round by`).onChange(_),W.add(d.endless,`budget`,4,24,1).name(`wave size (threat points)`).onChange(_),W.add(d.endless,`overlap`,0,1,.05).name(`next wave when … is left`).onChange(_),W.add(d.endless,`escort`,0,1.5,.05).name(`company with a boss`).onChange(_),W.add(d.endless,`waveTime`,10,90,1).name(`seconds between waves`).onChange(_),W.add(d.endless,`bossEvery`,2,10,1).name(`boss every … rounds`).onChange(_),W.add(d.endless,`bossHeal`,0,1,.05).name(`repair after a boss`).onChange(_);let G=L.addFolder(`Enemies near you (planets, next mission)`);G.add(d.crowd,`on`).name(`limit them`).onChange(_),G.add(d.crowd.limit,`jungle`,4,50,1).name(`🌿 Jungle: most at once (points)`).onChange(_),G.add(d.crowd.limit,`desert`,4,50,1).name(`🏜 Desert: most at once`).onChange(_),G.add(d.crowd.limit,`ice`,4,50,1).name(`❄ Ice: most at once`).onChange(_),G.add(d.crowd.limit,`lava`,4,50,1).name(`🌋 Lava: most at once`).onChange(_),G.add(d.crowd.limit,`redwood`,4,50,1).name(`🌲 Redwood: most at once`).onChange(_),G.add(d.crowd.limit,`reef`,4,50,1).name(`🐠 Reef: most at once`).onChange(_),G.add(d.crowd,`perMission`,0,.3,.01).name(`more each mission`).onChange(_),G.add(d.crowd,`hive`,0,20,1).name(`extra for hive swarmers`).onChange(_),G.add(d.crowd,`sooner`,.3,1.5,.05).name(`time between arrivals ×`).onChange(_),G.add(d.crowd,`damage`,.5,2.5,.05).name(`damage to you ×`).onChange(_),G.add(d.crowd,`salvage`,.5,3,.05).name(`salvage per kill ×`).onChange(_),G.add(d.crowd,`orbs`,.5,3,.05).name(`health orb chance ×`).onChange(_),G.add(d.enemies,`swarmerHealth`,.5,6,.25).name(`swarmer health ×`).onChange(_);let ce=L.addFolder(`Enemy strength`);ce.add(d.enemies,`strength`,.5,2,.05).name(`health × (all enemies)`).onChange(_),ce.add(d.enemies,`damage`,.5,2,.05).name(`damage to you ×`).onChange(_);let K=L.addFolder(`Enemy wander and spacing`);K.add(d.drift,`wander`,0,30,.5).name(`random wander speed`).onChange(_),K.add(d.drift,`turn`,.1,4,.1).name(`wander changes direction ×`).onChange(_),K.add(d.drift,`spacing`,0,20,.5).name(`flyers keep apart`).onChange(_),K.add(d.drift,`push`,0,60,1).name(`push-apart speed`).onChange(_);let q=L.addFolder(`Score`);q.add(d.score,`perDamage`,0,5,.1).name(`points per damage`).onChange(_),q.add(d.score,`perSecond`,0,100,1).name(`time bonus per second`).onChange(_),q.add(d.score,`clear`,0,5e3,50).name(`mission clear bonus`).onChange(_),q.add(d.score,`bossClear`,0,1e4,100).name(`boss clear bonus`).onChange(_),q.add(d.score,`protect`,0,5e3,50).name(`protect bonus (full health)`).onChange(_);let J=L.addFolder(`Pulsars`);J.add(d.pulsar,`arms`,1,4,1).name(`spiral arms`).onChange(_),J.add(d.pulsar,`volleyGap`,.08,.6,.01).name(`seconds between orbs`).onChange(_),J.add(d.pulsar,`minDamage`,0,10,.5).name(`damage when clustered`).onChange(_),J.add(d.pulsar,`maxDamage`,0,10,.5).name(`damage when spread out`).onChange(_),J.add(d.pulsar,`fullDamageSpacing`,5,150,5).name(`spacing for full damage`).onChange(_);let le=L.addFolder(`Drone bullets`);le.add(d.drones,`gap`,.1,2,.05).name(`seconds between bullets`).onChange(_),le.add(d.drones,`rest`,0,6,.1).name(`pause after the third`).onChange(_);let ue=L.addFolder(`Shield Crawlers`);ue.add(d.crawler,`bombRange`,15,90,1).name(`how far they lob bombs`).onChange(_),ue.add(d.crawler,`bombRadius`,3,40,.5).name(`blast radius`).onChange(_);let Y=L.addFolder(`Dashes and burst attacks (live)`);Y.add(d.dash,`push`,0,250,5).name(`any dash: knock back`).onChange(_),Y.add(d.dash,`pushReach`,0,25,.5).name(`any dash: reach`).onChange(_),Y.add(d.dash,`burstRadius`,8,40,.5).name(`burst: size`).onChange(_),Y.add(d.dash,`burstDamage`,0,300,5).name(`burst: damage`).onChange(_),Y.add(d.dash,`burstPush`,0,300,5).name(`burst: knock back`).onChange(_),Y.add(d.dash,`burstLinger`,0,1.5,.05).name(`burst: seconds after the dash`).onChange(_),Y.add(d.dash,`arcBolts`,1,20,1).name(`Arc: enemies struck`).onChange(_),Y.add(d.dash,`arcReach`,1,3,.1).name(`Arc: lightning reach ×`).onChange(_);let de=L.addFolder(`Nova`);de.add(d.nova,`cooldown`,1,45,.5).name(`cooldown s`).onChange(_),de.add(d.nova,`damage`,50,1500,10).name(`damage`).onChange(_),de.add(d.nova,`damagePerSecond`,20,1e3,10).name(`damage per second off`).onChange(_);let fe=L.addFolder(`Tower bombs`);fe.add(d.towerBombs,`speed`,5,100,1).name(`speed`).onChange(_),fe.add(d.towerBombs,`radius`,3,40,.5).name(`blast radius`).onChange(_),fe.add(d.towerBombs,`damage`,0,50,1).name(`damage`).onChange(_);let X=L.addFolder(`Swarmers`);X.add(d.swarmers,`chaseSpeed`,5,60,1).name(`chase speed`).onChange(_),X.add(d.swarmers,`windup`,.1,2,.05).name(`warning before dive s`).onChange(_),X.add(d.swarmers,`diveSpeed`,10,120,1).name(`dive speed`).onChange(_),X.add(d.swarmers,`damage`,0,30,1).name(`damage`).onChange(_),X.add(d.swarmers,`restMin`,.2,6,.1).name(`rest between dives s`).onChange(_);let Z=L.addFolder(`Patrols`);Z.close(),Z.add(d.patrolsJungle,`zoneArea`,1e3,2e4,250).name(`sq units per group`).onChange(_),Z.add(d.patrolsJungle,`corridorZoneArea`,0,2e4,250).name(`same, corridors (0 = as above)`).onChange(_),Z.add(d.patrolsJungle,`minGroups`,0,20,1).name(`fewest groups`).onChange(_);let pe=[[`perMission`,`more per mission (0.075 = 7.5%)`,0,.5,.005],[`kindsPerGroup`,`enemy kinds per group`,1,4,1],[`perKind`,`enemies of each kind`,1,5,1],[`swarmersPerKind`,`swarmers per swarmer pick`,1,8,1],[`nestSpacing`,`homes at least this far apart`,10,150,5],[`arriveClear`,`homes this far from arrival`,0,200,5],[`loopRadius`,`loop size (from home)`,5,120,1],[`loopPoints`,`loop corners`,2,8,1],[`loopSpeed`,`patrol speed`,1,60,1],[`formation`,`members spaced`,0,30,.5],[`attackRange`,`attacks within`,10,150,1],[`leash`,`leash (from home)`,20,250,5],[`corridorLeash`,`leash on corridor maps`,20,250,5],[`maxAttackingGroups`,`groups attacking at once (0 = any)`,0,10,1],[`returnSpeed`,`flying home speed`,5,80,1],[`refill`,`refill after s`,0,180,1],[`refillAway`,`refill only when this far`,0,250,5],[`crawlerTether`,`Crawler walks within (radius)`,0,120,1]];for(let[e,t]of[[`Jungle`,d.patrolsJungle],[`Desert`,d.patrolsDesert],[`Ice`,d.patrolsIce]]){let n=Z.addFolder(e);n.close(),n.add(t,`enabled`).name(`patrols on (next mission)`).onChange(_),n.add(t,`hybrid`).name(`hybrid: drones & swarmers in waves`).onChange(_),n.add(t,`waveScale`,0,3,.05).name(`hybrid: wave size ×`).onChange(_),n.add(t,`groups`,0,3,.05).name(`number of groups ×`).onChange(_);for(let[e,r,i,a,o]of pe)n.add(t,e,i,a,o).name(r).onChange(_)}let Q=b.addFolder(`Skip to`);Q.add({jungle:()=>f.skipTo(`jungle`)},`jungle`).name(`🌿 Start of the jungle`),Q.add({desert:()=>f.skipTo(`desert`)},`desert`).name(`🏜 Start of the desert`),Q.add({ice:()=>f.skipTo(`ice`)},`ice`).name(`❄ Start of the ice planet`),Q.add({lava:()=>f.skipTo(`lava`)},`lava`).name(`🌋 Start of the lava planet`),Q.add({redwood:()=>f.skipTo(`redwood`)},`redwood`).name(`🌲 Start of the redwood planet`),Q.add({reef:()=>f.skipTo(`reef`)},`reef`).name(`🐠 Start of the reef planet`),Q.add({jungleMini:()=>f.skipTo(`jungle`,`mini`)},`jungleMini`).name(`🌿 Jungle mini boss (Titan)`),Q.add({jungleBoss:()=>f.skipTo(`jungle`,`boss`)},`jungleBoss`).name(`🌿 Jungle boss (Hive Mother)`),Q.add({desertMini:()=>f.skipTo(`desert`,`mini`)},`desertMini`).name(`🏜 Desert mini boss (Dung Beetle)`),Q.add({desertBoss:()=>f.skipTo(`desert`,`boss`)},`desertBoss`).name(`🏜 Desert boss (Sandworm)`),Q.add({iceMini:()=>f.skipTo(`ice`,`mini`)},`iceMini`).name(`❄ Ice mini boss (Yeti)`),Q.add({iceBoss:()=>f.skipTo(`ice`,`boss`)},`iceBoss`).name(`❄ Ice boss (Frost Dragons)`),Q.add({golem:()=>f.skipTo(`lava`,`mini`)},`golem`).name(`🌋 Lava mini boss (Golem)`),Q.add({manta:()=>f.skipTo(`lava`,`boss`)},`manta`).name(`🌋 Lava boss (Manta)`),Q.add({mossback:()=>f.skipTo(`redwood`,`mini`)},`mossback`).name(`🌲 Redwood mini boss (Mossback)`),Q.add({elderhorn:()=>f.skipTo(`redwood`,`boss`)},`elderhorn`).name(`🌲 Redwood boss (Elderhorn)`),Q.add({hermit:()=>f.skipTo(`reef`,`mini`)},`hermit`).name(`🐠 Reef mini boss (Hermit King)`),Q.add({lanternjaw:()=>f.skipTo(`reef`,`boss`)},`lanternjaw`).name(`🐠 Reef boss (Lanternjaw)`),Q.add({swapBase:()=>{i(!x),c();let e=new URL(location.href);e.searchParams.delete(`base`),e.href===location.href?location.reload():location.href=e.href}},`swapBase`).name(x?`🛰 Old base`:`🛰 Back to the new base`),Q.add({open:()=>f.unlockPlanets(!0)},`open`).name(`🔓 Unlock all planets & Grand Tour`),Q.add({close:()=>f.unlockPlanets(!1)},`close`).name(`🔒 Start over at the simulator`);let $=b.addFolder(`Power-ups (in a mission run)`);$.add({choose:()=>f.powerUps(`choose`)},`choose`).name(`⬆ Choose a power-up`),$.add({weapon:()=>f.powerUps(`weapon`)},`weapon`).name(`⚔ Choose a weapon`),$.add({random:()=>f.powerUps(`random`)},`random`).name(`🎲 +3 random power-ups`);let me=b.add({arena:()=>f.battleArena()},`arena`).name(`⚔ Go to Battle Arena`),he=b.add({restart:()=>f.restartMission()},`restart`).name(`↻ Restart mission`),ge={armor:100},_e=b.add(ge,`armor`,1).name(`🛡 Set armor amount`).onFinishChange(e=>{let t=f.setArmor(e);t!==null&&(ge.armor=t,_e.updateDisplay())});b.$children.prepend(me.domElement,he.domElement,_e.domElement,Q.domElement,$.domElement,L.domElement),b.add({edit:()=>f.editControls()},`edit`).name(`🎮 Edit control layout`),b.add({copy:()=>{let t=JSON.stringify({look:m,planets:a,tuning:d,...x?{newBase:{light:e,camera:r}}:{}},null,2);navigator.clipboard?.writeText(t).then(()=>alert(`Settings copied. Paste them to Claude to make them the defaults.`),()=>prompt(`Copy these settings:`,t))??prompt(`Copy these settings:`,t)}},`copy`).name(`📋 Copy settings`),b.add({reset:()=>{if(confirm(`Reset everything in the dev panel to the game defaults? (Planet looks, camera, shadows, performance and UI switches, gameplay numbers and the control layout. Your progress is kept.)`)){Object.assign(m,O),f.resetDeviceSettings(),Object.assign(N,{quality:`high`,glow:`auto`,outlines:!0,plants:!0,healthBars:!0,resolution:1}),f.setOutlines(!0),f.setProps(!0),f.setHealthBars(!0),f.setResScale(1),Object.assign(F,{texture:`plain`,glows:!1,drift:!1,noUi:!1,plain:!1}),I.remove(`fx-lcd-blend`,`fx-lcd-off`,`fx-glow`,`fx-drift`,`perf-no-ui`,`perf-plain`);for(let e of re)Object.assign(a[e],s[e]);for(let e of Object.keys(d))Object.assign(d[e],k[e]);b.controllersRecursive().forEach(e=>e.updateDisplay()),_()}}},`reset`).name(`↺ Reset to defaults`),b.add({give:()=>f.giveSalvage()},`give`).name(`⬢ Get 3,000 salvage`),b.add({wipe:()=>{confirm(`Reset your salvage to 0 and remove all of Rook's upgrades?`)&&f.resetProgress()}},`wipe`).name(`⚠ Reset salvage & upgrades`);let ve=f.isHigh();window.setInterval(()=>{f.isHigh()!==ve&&(ve=f.isHigh(),g())},500),g()}export{A as openDevPanel};