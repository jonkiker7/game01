import{M as e,k as t}from"./Effects-D6pu-C5N.js";import{n,r,t as i}from"./main-Dc0YQrlG.js";var a=class e{constructor(t,n,r,i,a=`div`){this.parent=t,this.object=n,this.property=r,this._disabled=!1,this._hidden=!1,this.initialValue=this.getValue(),this.domElement=document.createElement(a),this.domElement.classList.add(`controller`),this.domElement.classList.add(i),this.$name=document.createElement(`div`),this.$name.classList.add(`name`),e.nextNameID=e.nextNameID||0,this.$name.id=`lil-gui-name-${++e.nextNameID}`,this.$widget=document.createElement(`div`),this.$widget.classList.add(`widget`),this.$disable=this.$widget,this.domElement.appendChild(this.$name),this.domElement.appendChild(this.$widget),this.domElement.addEventListener(`keydown`,e=>e.stopPropagation()),this.domElement.addEventListener(`keyup`,e=>e.stopPropagation()),this.parent.children.push(this),this.parent.controllers.push(this),this.parent.$children.appendChild(this.domElement),this._listenCallback=this._listenCallback.bind(this),this.name(r)}name(e){return this._name=e,this.$name.textContent=e,this}onChange(e){return this._onChange=e,this}_callOnChange(){this.parent._callOnChange(this),this._onChange!==void 0&&this._onChange.call(this,this.getValue()),this._changed=!0}onFinishChange(e){return this._onFinishChange=e,this}_callOnFinishChange(){this._changed&&(this.parent._callOnFinishChange(this),this._onFinishChange!==void 0&&this._onFinishChange.call(this,this.getValue())),this._changed=!1}reset(){return this.setValue(this.initialValue),this._callOnFinishChange(),this}enable(e=!0){return this.disable(!e)}disable(e=!0){return e===this._disabled||(this._disabled=e,this.domElement.classList.toggle(`disabled`,e),this.$disable.toggleAttribute(`disabled`,e)),this}show(e=!0){return this._hidden=!e,this.domElement.style.display=this._hidden?`none`:``,this}hide(){return this.show(!1)}options(e){let t=this.parent.add(this.object,this.property,e);return t.name(this._name),this.destroy(),t}min(e){return this}max(e){return this}step(e){return this}decimals(e){return this}listen(e=!0){return this._listening=e,this._listenCallbackID!==void 0&&(cancelAnimationFrame(this._listenCallbackID),this._listenCallbackID=void 0),this._listening&&this._listenCallback(),this}_listenCallback(){this._listenCallbackID=requestAnimationFrame(this._listenCallback);let e=this.save();e!==this._listenPrevValue&&this.updateDisplay(),this._listenPrevValue=e}getValue(){return this.object[this.property]}setValue(e){return this.getValue()!==e&&(this.object[this.property]=e,this._callOnChange(),this.updateDisplay()),this}updateDisplay(){return this}load(e){return this.setValue(e),this._callOnFinishChange(),this}save(){return this.getValue()}destroy(){this.listen(!1),this.parent.children.splice(this.parent.children.indexOf(this),1),this.parent.controllers.splice(this.parent.controllers.indexOf(this),1),this.parent.$children.removeChild(this.domElement)}},o=class extends a{constructor(e,t,n){super(e,t,n,`boolean`,`label`),this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`checkbox`),this.$input.setAttribute(`aria-labelledby`,this.$name.id),this.$widget.appendChild(this.$input),this.$input.addEventListener(`change`,()=>{this.setValue(this.$input.checked),this._callOnFinishChange()}),this.$disable=this.$input,this.updateDisplay()}updateDisplay(){return this.$input.checked=this.getValue(),this}};function s(e){let t,n;return(t=e.match(/(#|0x)?([a-f0-9]{6})/i))?n=t[2]:(t=e.match(/rgb\(\s*(\d*)\s*,\s*(\d*)\s*,\s*(\d*)\s*\)/))?n=parseInt(t[1]).toString(16).padStart(2,0)+parseInt(t[2]).toString(16).padStart(2,0)+parseInt(t[3]).toString(16).padStart(2,0):(t=e.match(/^#?([a-f0-9])([a-f0-9])([a-f0-9])$/i))&&(n=t[1]+t[1]+t[2]+t[2]+t[3]+t[3]),n?`#`+n:!1}var c={isPrimitive:!0,match:e=>typeof e==`string`,fromHexString:s,toHexString:s},l={isPrimitive:!0,match:e=>typeof e==`number`,fromHexString:e=>parseInt(e.substring(1),16),toHexString:e=>`#`+e.toString(16).padStart(6,0)},u=[c,l,{isPrimitive:!1,match:e=>Array.isArray(e),fromHexString(e,t,n=1){let r=l.fromHexString(e);t[0]=(r>>16&255)/255*n,t[1]=(r>>8&255)/255*n,t[2]=(r&255)/255*n},toHexString([e,t,n],r=1){r=255/r;let i=e*r<<16^t*r<<8^(n*r|0);return l.toHexString(i)}},{isPrimitive:!1,match:e=>Object(e)===e,fromHexString(e,t,n=1){let r=l.fromHexString(e);t.r=(r>>16&255)/255*n,t.g=(r>>8&255)/255*n,t.b=(r&255)/255*n},toHexString({r:e,g:t,b:n},r=1){r=255/r;let i=e*r<<16^t*r<<8^(n*r|0);return l.toHexString(i)}}];function d(e){return u.find(t=>t.match(e))}var f=class extends a{constructor(e,t,n,r){super(e,t,n,`color`),this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`color`),this.$input.setAttribute(`tabindex`,-1),this.$input.setAttribute(`aria-labelledby`,this.$name.id),this.$text=document.createElement(`input`),this.$text.setAttribute(`type`,`text`),this.$text.setAttribute(`spellcheck`,`false`),this.$text.setAttribute(`aria-labelledby`,this.$name.id),this.$display=document.createElement(`div`),this.$display.classList.add(`display`),this.$display.appendChild(this.$input),this.$widget.appendChild(this.$display),this.$widget.appendChild(this.$text),this._format=d(this.initialValue),this._rgbScale=r,this._initialValueHexString=this.save(),this._textFocused=!1,this.$input.addEventListener(`input`,()=>{this._setValueFromHexString(this.$input.value)}),this.$input.addEventListener(`blur`,()=>{this._callOnFinishChange()}),this.$text.addEventListener(`input`,()=>{let e=s(this.$text.value);e&&this._setValueFromHexString(e)}),this.$text.addEventListener(`focus`,()=>{this._textFocused=!0,this.$text.select()}),this.$text.addEventListener(`blur`,()=>{this._textFocused=!1,this.updateDisplay(),this._callOnFinishChange()}),this.$disable=this.$text,this.updateDisplay()}reset(){return this._setValueFromHexString(this._initialValueHexString),this}_setValueFromHexString(e){if(this._format.isPrimitive){let t=this._format.fromHexString(e);this.setValue(t)}else this._format.fromHexString(e,this.getValue(),this._rgbScale),this._callOnChange(),this.updateDisplay()}save(){return this._format.toHexString(this.getValue(),this._rgbScale)}load(e){return this._setValueFromHexString(e),this._callOnFinishChange(),this}updateDisplay(){return this.$input.value=this._format.toHexString(this.getValue(),this._rgbScale),this._textFocused||(this.$text.value=this.$input.value.substring(1)),this.$display.style.backgroundColor=this.$input.value,this}},p=class extends a{constructor(e,t,n){super(e,t,n,`function`),this.$button=document.createElement(`button`),this.$button.appendChild(this.$name),this.$widget.appendChild(this.$button),this.$button.addEventListener(`click`,e=>{e.preventDefault(),this.getValue().call(this.object),this._callOnChange()}),this.$button.addEventListener(`touchstart`,()=>{},{passive:!0}),this.$disable=this.$button}},m=class extends a{constructor(e,t,n,r,i,a){super(e,t,n,`number`),this._initInput(),this.min(r),this.max(i);let o=a!==void 0;this.step(o?a:this._getImplicitStep(),o),this.updateDisplay()}decimals(e){return this._decimals=e,this.updateDisplay(),this}min(e){return this._min=e,this._onUpdateMinMax(),this}max(e){return this._max=e,this._onUpdateMinMax(),this}step(e,t=!0){return this._step=e,this._stepExplicit=t,this}updateDisplay(){let e=this.getValue();if(this._hasSlider){let t=(e-this._min)/(this._max-this._min);t=Math.max(0,Math.min(t,1)),this.$fill.style.width=t*100+`%`}return this._inputFocused||(this.$input.value=this._decimals===void 0?e:e.toFixed(this._decimals)),this}_initInput(){this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`text`),this.$input.setAttribute(`aria-labelledby`,this.$name.id),window.matchMedia(`(pointer: coarse)`).matches&&(this.$input.setAttribute(`type`,`number`),this.$input.setAttribute(`step`,`any`)),this.$widget.appendChild(this.$input),this.$disable=this.$input;let e=()=>{let e=parseFloat(this.$input.value);isNaN(e)||(this._stepExplicit&&(e=this._snap(e)),this.setValue(this._clamp(e)))},t=e=>{let t=parseFloat(this.$input.value);isNaN(t)||(this._snapClampSetValue(t+e),this.$input.value=this.getValue())},n=e=>{e.key===`Enter`&&this.$input.blur(),e.code===`ArrowUp`&&(e.preventDefault(),t(this._step*this._arrowKeyMultiplier(e))),e.code===`ArrowDown`&&(e.preventDefault(),t(this._step*this._arrowKeyMultiplier(e)*-1))},r=e=>{this._inputFocused&&(e.preventDefault(),t(this._step*this._normalizeMouseWheel(e)))},i=!1,a,o,s,c,l,u=e=>{a=e.clientX,o=s=e.clientY,i=!0,c=this.getValue(),l=0,window.addEventListener(`mousemove`,d),window.addEventListener(`mouseup`,f)},d=e=>{if(i){let t=e.clientX-a,n=e.clientY-o;Math.abs(n)>5?(e.preventDefault(),this.$input.blur(),i=!1,this._setDraggingStyle(!0,`vertical`)):Math.abs(t)>5&&f()}if(!i){let t=e.clientY-s;l-=t*this._step*this._arrowKeyMultiplier(e),c+l>this._max?l=this._max-c:c+l<this._min&&(l=this._min-c),this._snapClampSetValue(c+l)}s=e.clientY},f=()=>{this._setDraggingStyle(!1,`vertical`),this._callOnFinishChange(),window.removeEventListener(`mousemove`,d),window.removeEventListener(`mouseup`,f)};this.$input.addEventListener(`input`,e),this.$input.addEventListener(`keydown`,n),this.$input.addEventListener(`wheel`,r,{passive:!1}),this.$input.addEventListener(`mousedown`,u),this.$input.addEventListener(`focus`,()=>{this._inputFocused=!0}),this.$input.addEventListener(`blur`,()=>{this._inputFocused=!1,this.updateDisplay(),this._callOnFinishChange()})}_initSlider(){this._hasSlider=!0,this.$slider=document.createElement(`div`),this.$slider.classList.add(`slider`),this.$fill=document.createElement(`div`),this.$fill.classList.add(`fill`),this.$slider.appendChild(this.$fill),this.$widget.insertBefore(this.$slider,this.$input),this.domElement.classList.add(`hasSlider`);let e=(e,t,n,r,i)=>(e-t)/(n-t)*(i-r)+r,t=t=>{let n=this.$slider.getBoundingClientRect(),r=e(t,n.left,n.right,this._min,this._max);this._snapClampSetValue(r)},n=e=>{this._setDraggingStyle(!0),t(e.clientX),window.addEventListener(`mousemove`,r),window.addEventListener(`mouseup`,i)},r=e=>{t(e.clientX)},i=()=>{this._callOnFinishChange(),this._setDraggingStyle(!1),window.removeEventListener(`mousemove`,r),window.removeEventListener(`mouseup`,i)},a=!1,o,s,c=e=>{e.preventDefault(),this._setDraggingStyle(!0),t(e.touches[0].clientX),a=!1},l=e=>{e.touches.length>1||(this._hasScrollBar?(o=e.touches[0].clientX,s=e.touches[0].clientY,a=!0):c(e),window.addEventListener(`touchmove`,u,{passive:!1}),window.addEventListener(`touchend`,d))},u=e=>{if(a){let t=e.touches[0].clientX-o,n=e.touches[0].clientY-s;Math.abs(t)>Math.abs(n)?c(e):(window.removeEventListener(`touchmove`,u),window.removeEventListener(`touchend`,d))}else e.preventDefault(),t(e.touches[0].clientX)},d=()=>{this._callOnFinishChange(),this._setDraggingStyle(!1),window.removeEventListener(`touchmove`,u),window.removeEventListener(`touchend`,d)},f=this._callOnFinishChange.bind(this),p;this.$slider.addEventListener(`mousedown`,n),this.$slider.addEventListener(`touchstart`,l,{passive:!1}),this.$slider.addEventListener(`wheel`,e=>{if(Math.abs(e.deltaX)<Math.abs(e.deltaY)&&this._hasScrollBar)return;e.preventDefault();let t=this._normalizeMouseWheel(e)*this._step;this._snapClampSetValue(this.getValue()+t),this.$input.value=this.getValue(),clearTimeout(p),p=setTimeout(f,400)},{passive:!1})}_setDraggingStyle(e,t=`horizontal`){this.$slider&&this.$slider.classList.toggle(`active`,e),document.body.classList.toggle(`lil-gui-dragging`,e),document.body.classList.toggle(`lil-gui-${t}`,e)}_getImplicitStep(){return this._hasMin&&this._hasMax?(this._max-this._min)/1e3:.1}_onUpdateMinMax(){!this._hasSlider&&this._hasMin&&this._hasMax&&(this._stepExplicit||this.step(this._getImplicitStep(),!1),this._initSlider(),this.updateDisplay())}_normalizeMouseWheel(e){let{deltaX:t,deltaY:n}=e;return Math.floor(e.deltaY)!==e.deltaY&&e.wheelDelta&&(t=0,n=-e.wheelDelta/120,n*=this._stepExplicit?1:10),t+-n}_arrowKeyMultiplier(e){let t=this._stepExplicit?1:10;return e.shiftKey?t*=10:e.altKey&&(t/=10),t}_snap(e){let t=0;return this._hasMin?t=this._min:this._hasMax&&(t=this._max),e-=t,e=Math.round(e/this._step)*this._step,e+=t,e=parseFloat(e.toPrecision(15)),e}_clamp(e){return e<this._min&&(e=this._min),e>this._max&&(e=this._max),e}_snapClampSetValue(e){this.setValue(this._clamp(this._snap(e)))}get _hasScrollBar(){let e=this.parent.root.$children;return e.scrollHeight>e.clientHeight}get _hasMin(){return this._min!==void 0}get _hasMax(){return this._max!==void 0}},h=class extends a{constructor(e,t,n,r){super(e,t,n,`option`),this.$select=document.createElement(`select`),this.$select.setAttribute(`aria-labelledby`,this.$name.id),this.$display=document.createElement(`div`),this.$display.classList.add(`display`),this.$select.addEventListener(`change`,()=>{this.setValue(this._values[this.$select.selectedIndex]),this._callOnFinishChange()}),this.$select.addEventListener(`focus`,()=>{this.$display.classList.add(`focus`)}),this.$select.addEventListener(`blur`,()=>{this.$display.classList.remove(`focus`)}),this.$widget.appendChild(this.$select),this.$widget.appendChild(this.$display),this.$disable=this.$select,this.options(r)}options(e){return this._values=Array.isArray(e)?e:Object.values(e),this._names=Array.isArray(e)?e:Object.keys(e),this.$select.replaceChildren(),this._names.forEach(e=>{let t=document.createElement(`option`);t.textContent=e,this.$select.appendChild(t)}),this.updateDisplay(),this}updateDisplay(){let e=this.getValue(),t=this._values.indexOf(e);return this.$select.selectedIndex=t,this.$display.textContent=t===-1?e:this._names[t],this}},g=class extends a{constructor(e,t,n){super(e,t,n,`string`),this.$input=document.createElement(`input`),this.$input.setAttribute(`type`,`text`),this.$input.setAttribute(`spellcheck`,`false`),this.$input.setAttribute(`aria-labelledby`,this.$name.id),this.$input.addEventListener(`input`,()=>{this.setValue(this.$input.value)}),this.$input.addEventListener(`keydown`,e=>{e.code===`Enter`&&this.$input.blur()}),this.$input.addEventListener(`blur`,()=>{this._callOnFinishChange()}),this.$widget.appendChild(this.$input),this.$disable=this.$input,this.updateDisplay()}updateDisplay(){return this.$input.value=this.getValue(),this}},_=`.lil-gui {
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
}`;function v(e){let t=document.createElement(`style`);t.innerHTML=e;let n=document.querySelector(`head link[rel=stylesheet], head style`);n?document.head.insertBefore(t,n):document.head.appendChild(t)}var y=!1,b=class e{constructor({parent:e,autoPlace:t=e===void 0,container:n,width:r,title:i=`Controls`,closeFolders:a=!1,injectStyles:o=!0,touchStyles:s=!0}={}){this.parent=e,this.root=e?e.root:this,this.children=[],this.controllers=[],this.folders=[],this._closed=!1,this._hidden=!1,this.domElement=document.createElement(`div`),this.domElement.classList.add(`lil-gui`),this.$title=document.createElement(`button`),this.$title.classList.add(`title`),this.$title.setAttribute(`aria-expanded`,!0),this.$title.addEventListener(`click`,()=>this.openAnimated(this._closed)),this.$title.addEventListener(`touchstart`,()=>{},{passive:!0}),this.$children=document.createElement(`div`),this.$children.classList.add(`children`),this.domElement.appendChild(this.$title),this.domElement.appendChild(this.$children),this.title(i),this.parent?(this.parent.children.push(this),this.parent.folders.push(this),this.parent.$children.appendChild(this.domElement)):(this.domElement.classList.add(`root`),s&&this.domElement.classList.add(`allow-touch-styles`),!y&&o&&(v(_),y=!0),n?n.appendChild(this.domElement):t&&(this.domElement.classList.add(`autoPlace`),document.body.appendChild(this.domElement)),r&&this.domElement.style.setProperty(`--width`,r+`px`),this._closeFolders=a)}add(e,t,n,r,i){if(Object(n)===n)return new h(this,e,t,n);let a=e[t];switch(typeof a){case`number`:return new m(this,e,t,n,r,i);case`boolean`:return new o(this,e,t);case`string`:return new g(this,e,t);case`function`:return new p(this,e,t)}console.error(`gui.add failed
	property:`,t,`
	object:`,e,`
	value:`,a)}addColor(e,t,n=1){return new f(this,e,t,n)}addFolder(t){let n=new e({parent:this,title:t});return this.root._closeFolders&&n.close(),n}load(e,t=!0){return e.controllers&&this.controllers.forEach(t=>{t instanceof p||t._name in e.controllers&&t.load(e.controllers[t._name])}),t&&e.folders&&this.folders.forEach(t=>{t._title in e.folders&&t.load(e.folders[t._title])}),this}save(e=!0){let t={controllers:{},folders:{}};return this.controllers.forEach(e=>{if(!(e instanceof p)){if(e._name in t.controllers)throw Error(`Cannot save GUI with duplicate property "${e._name}"`);t.controllers[e._name]=e.save()}}),e&&this.folders.forEach(e=>{if(e._title in t.folders)throw Error(`Cannot save GUI with duplicate folder "${e._title}"`);t.folders[e._title]=e.save()}),t}open(e=!0){return this._setClosed(!e),this.$title.setAttribute(`aria-expanded`,!this._closed),this.domElement.classList.toggle(`closed`,this._closed),this}close(){return this.open(!1)}_setClosed(e){this._closed!==e&&(this._closed=e,this._callOnOpenClose(this))}show(e=!0){return this._hidden=!e,this.domElement.style.display=this._hidden?`none`:``,this}hide(){return this.show(!1)}openAnimated(e=!0){return this._setClosed(!e),this.$title.setAttribute(`aria-expanded`,!this._closed),requestAnimationFrame(()=>{let t=this.$children.clientHeight;this.$children.style.height=t+`px`,this.domElement.classList.add(`transition`);let n=e=>{e.target===this.$children&&(this.$children.style.height=``,this.domElement.classList.remove(`transition`),this.$children.removeEventListener(`transitionend`,n))};this.$children.addEventListener(`transitionend`,n);let r=e?this.$children.scrollHeight:0;this.domElement.classList.toggle(`closed`,!e),requestAnimationFrame(()=>{this.$children.style.height=r+`px`})}),this}title(e){return this._title=e,this.$title.textContent=e,this}reset(e=!0){return(e?this.controllersRecursive():this.controllers).forEach(e=>e.reset()),this}onChange(e){return this._onChange=e,this}_callOnChange(e){this.parent&&this.parent._callOnChange(e),this._onChange!==void 0&&this._onChange.call(this,{object:e.object,property:e.property,value:e.getValue(),controller:e})}onFinishChange(e){return this._onFinishChange=e,this}_callOnFinishChange(e){this.parent&&this.parent._callOnFinishChange(e),this._onFinishChange!==void 0&&this._onFinishChange.call(this,{object:e.object,property:e.property,value:e.getValue(),controller:e})}onOpenClose(e){return this._onOpenClose=e,this}_callOnOpenClose(e){this.parent&&this.parent._callOnOpenClose(e),this._onOpenClose!==void 0&&this._onOpenClose.call(this,e)}destroy(){this.parent&&(this.parent.children.splice(this.parent.children.indexOf(this),1),this.parent.folders.splice(this.parent.folders.indexOf(this),1)),this.domElement.parentElement&&this.domElement.parentElement.removeChild(this.domElement),Array.from(this.children).forEach(e=>e.destroy())}controllersRecursive(){let e=Array.from(this.controllers);return this.folders.forEach(t=>{e=e.concat(t.controllersRecursive())}),e}foldersRecursive(){let e=Array.from(this.folders);return this.folders.forEach(t=>{e=e.concat(t.foldersRecursive())}),e}},x=`star-rotor-dev`,S={shadowMode:`live`,shadowArea:190,cameraDistance:e},C=(e=>JSON.parse(JSON.stringify(e)))(t),w=[`jungle`,`desert`,`ice`,`city`];function T(e){let a={...S,shadowMode:e.getShadowMode()};try{let e=JSON.parse(localStorage.getItem(x)??`null`),o=e?.defaults;if(e?.look&&o?.look)for(let t of Object.keys(S))t!==`shadowMode`&&t in e.look&&i(o.look[t],S[t])&&(a[t]=e.look[t]);for(let t of w){let a=e?.planets?.[t],s=o?.planets?.[t];if(a&&s)for(let e of Object.keys(r[t]))e in a&&i(s[e],r[t][e])&&(n[t][e]=a[e])}if(e?.tuning&&o?.tuning)for(let n of Object.keys(t)){let r=e.tuning[n],a=o.tuning[n],s=C[n];if(r&&a)for(let e of Object.keys(s))e in r&&i(a[e],s[e])&&(t[n][e]=r[e])}}catch{}let o=``,s=()=>{e.shadows.area=a.shadowArea,a.shadowMode!==o&&e.setShadows(a.shadowMode),o=a.shadowMode,e.setCameraDistance(a.cameraDistance),e.lookChanged()},c=()=>{try{localStorage.setItem(x,JSON.stringify({look:a,planets:n,tuning:t,defaults:{look:S,planets:r,tuning:C}}))}catch{}},l=()=>{s(),c()},u={};for(let t of Object.keys(r.jungle))Object.defineProperty(u,t,{get:()=>n[e.getBiome()][t],set:r=>n[e.getBiome()][t]=r});let d=document.createElement(`div`);d.id=`dev-panel`,document.body.appendChild(d);let f=new b({title:`DEV`,container:d,width:250});f.close();let p=f.addFolder(`Planet look`),m=p.addFolder(`Lighting`);m.add(u,`sunIntensity`,0,5,.05).name(`sun brightness`).onChange(l),m.addColor(u,`sunColor`).name(`sun colour`).onChange(l),m.add(u,`sunAngle`,-180,180,1).name(`sun direction °`).onChange(l),m.add(u,`sunHeight`,15,89,1).name(`sun height °`).onChange(l),m.add(u,`rimLight`,0,3,.05).name(`rim light`).onChange(l),m.addColor(u,`rimColor`).name(`rim light colour`).onChange(l),m.add(u,`shadowDarkness`,0,1,.05).name(`shadow darkness`).onChange(l);let h=p.addFolder(`Canyon fog`);h.addColor(u,`fogColor`).name(`colour`).onChange(l),h.add(u,`fogDensity`,0,.6,.01).name(`density`).onChange(l),h.add(u,`fogHeight`,0,1,.01).name(`height (0 = floor, 1 = rim)`).onChange(l);let g=p.addFolder(`Glow and vignette`);g.add(u,`glowStrength`,0,3,.05).name(`glow strength`).onChange(l),g.add(u,`glowSpread`,0,1,.05).name(`glow spread`).onChange(l),g.add(u,`glowThreshold`,0,3,.05).name(`glow threshold`).onChange(l),g.add(u,`haloStrength`,0,2,.05).name(`halo strength (halos mode)`).onChange(l),g.add(u,`vignette`,0,1,.05).name(`vignette strength`).onChange(l),g.add(u,`vignetteSize`,0,90,1).name(`vignette clear centre %`).onChange(l);let _=null,v=()=>{let t=e.getBiome();t!==_&&(_=t,p.title(`Planet look: ${t.toUpperCase()}`),p.controllersRecursive().forEach(e=>e.updateDisplay()))};v(),setInterval(v,500),f.addFolder(`Camera`).add(a,`cameraDistance`,.7,3,.05).name(`camera distance ×`).onChange(l);let y=f.addFolder(`Shadows (all planets)`);y.add(a,`shadowMode`,{"baked (terrain once per arena)":`baked`,"live (all, every frame)":`live`,off:`off`}).name(`mode`).onChange(l),y.add(a,`shadowArea`,60,250,5).name(`live area (bigger = blurrier)`).onChange(l);let T=f.addFolder(`Performance`),E=e.perf;T.add(E,`fps`).name(`fps`).listen().disable(),T.add(E,`frameMs`).name(`frame time ms`).listen().disable(),T.add(E,`cpuMs`).name(`game code ms`).listen().disable(),T.add(E,`logicMs`).name(`  of which game logic ms`).listen().disable(),T.add(E,`worstMs`).name(`worst frame ms (½ s)`).listen().disable(),T.add(E,`drawCalls`).name(`draw calls`).listen().disable(),T.add(E,`triangles`).name(`triangles`).listen().disable(),T.add(E,`bakeMs`).name(`last shadow bake ms`).listen().disable(),T.add(E,`programs`).name(`shaders compiled`).listen().disable(),T.add(E,`geometries`).name(`geometries in GPU`).listen().disable(),T.add(E,`textures`).name(`textures in GPU`).listen().disable();let D={quality:e.getQuality(),glow:e.getGlow(),outlines:!0,plants:!0,healthBars:!0,resolution:1};T.add(D,`quality`,{HIGH:`high`,LOW:`low`}).name(`quality`).onChange(t=>e.setQuality(t)),T.add(D,`glow`,{"auto (light on HIGH, halos on LOW)":`auto`,"full bloom":`full`,"light bloom (½ res)":`light`,"halos (no post-processing)":`halos`,off:`off`}).name(`glow (saved)`).onChange(t=>e.setGlow(t)),T.add(D,`outlines`).name(`ink outlines`).onChange(t=>e.setOutlines(t)),T.add(D,`plants`).name(`trees, plants, rocks`).onChange(t=>e.setProps(t)),T.add(D,`healthBars`).name(`enemy health bars`).onChange(t=>e.setHealthBars(t)),T.add(D,`resolution`,.4,1,.05).name(`resolution ×`).onChange(t=>e.setResScale(t));let O=T.addFolder(`UI effects`),k={texture:`plain`,glows:!1,drift:!1,noUi:!1,plain:!1},A=document.body.classList;O.add(k,`noUi`).name(`hide all UI (test)`).onChange(e=>A.toggle(`perf-no-ui`,e)),O.add(k,`plain`).name(`plain UI: no frames/texture (test)`).onChange(e=>A.toggle(`perf-plain`,e)),O.add(k,`texture`,{"plain (default)":`plain`,"blended (first restyle)":`blend`,off:`off`}).name(`LCD texture`).onChange(e=>{A.toggle(`fx-lcd-blend`,e===`blend`),A.toggle(`fx-lcd-off`,e===`off`)}),O.add(k,`glows`).name(`live glows`).onChange(e=>A.toggle(`fx-glow`,e)),O.add(k,`drift`).name(`turning notches`).onChange(e=>A.toggle(`fx-drift`,e)),setInterval(()=>{D.outlines||e.setOutlines(!1)},1e3);let j=f.addFolder(`Gameplay`);j.close();let M=j.addFolder(`Ship`);M.add(t.ship,`maxSpeed`,10,120,1).name(`top speed`).onChange(l),M.add(t.ship,`boostSpeed`,40,300,5).name(`boost speed`).onChange(l),M.add(t.ship,`rollSpeed`,20,200,5).name(`dodge speed`).onChange(l);let N=j.addFolder(`Enemy strength`);N.add(t.enemies,`strength`,.5,2,.05).name(`health × (all enemies)`).onChange(l),N.add(t.enemies,`damage`,.5,2,.05).name(`damage to you ×`).onChange(l);let P=j.addFolder(`Enemy wander and spacing`);P.add(t.drift,`wander`,0,30,.5).name(`random wander speed`).onChange(l),P.add(t.drift,`turn`,.1,4,.1).name(`wander changes direction ×`).onChange(l),P.add(t.drift,`spacing`,0,20,.5).name(`flyers keep apart`).onChange(l),P.add(t.drift,`push`,0,60,1).name(`push-apart speed`).onChange(l);let F=j.addFolder(`Score`);F.add(t.score,`perDamage`,0,5,.1).name(`points per damage`).onChange(l),F.add(t.score,`perSecond`,0,100,1).name(`time bonus per second`).onChange(l),F.add(t.score,`clear`,0,5e3,50).name(`mission clear bonus`).onChange(l),F.add(t.score,`bossClear`,0,1e4,100).name(`boss clear bonus`).onChange(l),F.add(t.score,`protect`,0,5e3,50).name(`protect bonus (full health)`).onChange(l);let I=j.addFolder(`Pulsars`);I.add(t.pulsar,`arms`,1,4,1).name(`spiral arms`).onChange(l),I.add(t.pulsar,`volleyGap`,.08,.6,.01).name(`seconds between orbs`).onChange(l),I.add(t.pulsar,`minDamage`,0,10,.5).name(`damage when clustered`).onChange(l),I.add(t.pulsar,`maxDamage`,0,10,.5).name(`damage when spread out`).onChange(l),I.add(t.pulsar,`fullDamageSpacing`,5,150,5).name(`spacing for full damage`).onChange(l);let L=j.addFolder(`Nova`);L.add(t.nova,`cooldown`,1,30,.5).name(`cooldown s`).onChange(l),L.add(t.nova,`damagePerSecond`,20,1e3,10).name(`damage per second off`).onChange(l);let R=j.addFolder(`Tower bombs`);R.add(t.towerBombs,`speed`,5,100,1).name(`speed`).onChange(l),R.add(t.towerBombs,`radius`,3,40,.5).name(`blast radius`).onChange(l),R.add(t.towerBombs,`damage`,0,50,1).name(`damage`).onChange(l);let z=j.addFolder(`Swarmers`);z.add(t.swarmers,`chaseSpeed`,5,60,1).name(`chase speed`).onChange(l),z.add(t.swarmers,`windup`,.1,2,.05).name(`warning before dive s`).onChange(l),z.add(t.swarmers,`diveSpeed`,10,120,1).name(`dive speed`).onChange(l),z.add(t.swarmers,`damage`,0,30,1).name(`damage`).onChange(l),z.add(t.swarmers,`restMin`,.2,6,.1).name(`rest between dives s`).onChange(l);let B=j.addFolder(`Patrols`);B.close();let V=[[`zoneArea`,`sq units per group`,1e3,2e4,250],[`corridorZoneArea`,`sq units per group: corridors (0 = same)`,0,2e4,250],[`minGroups`,`fewest groups`,0,20,1],[`perMission`,`more per mission (0.075 = 7.5%)`,0,.5,.005],[`kindsPerGroup`,`enemy kinds per group`,1,4,1],[`perKind`,`enemies of each kind`,1,5,1],[`swarmersPerKind`,`swarmers per swarmer pick`,1,8,1],[`nestSpacing`,`homes at least this far apart`,10,150,5],[`arriveClear`,`homes this far from arrival`,0,200,5],[`loopRadius`,`loop size (from home)`,5,120,1],[`loopPoints`,`loop corners`,2,8,1],[`loopSpeed`,`patrol speed`,1,60,1],[`formation`,`members spaced`,0,30,.5],[`attackRange`,`attacks within`,10,150,1],[`leash`,`leash (from home)`,20,250,5],[`corridorLeash`,`leash on corridor maps`,20,250,5],[`maxAttackingGroups`,`groups attacking at once (0 = any)`,0,10,1],[`returnSpeed`,`flying home speed`,5,80,1],[`refill`,`refill after s`,0,180,1],[`refillAway`,`refill only when this far`,0,250,5],[`crawlerTether`,`Crawler walks within (radius)`,0,120,1]];for(let[e,n]of[[`Jungle`,t.patrolsJungle],[`Desert`,t.patrolsDesert],[`Ice`,t.patrolsIce]]){let t=B.addFolder(e);t.close(),t.add(n,`enabled`).name(`patrols on (next mission)`).onChange(l),t.add(n,`hybrid`).name(`hybrid: drones & swarmers in waves`).onChange(l),t.add(n,`waveScale`,0,3,.05).name(`hybrid: wave size ×`).onChange(l);for(let[e,r,i,a,o]of V)t.add(n,e,i,a,o).name(r).onChange(l)}let H=f.addFolder(`Skip to`);H.add({desert:()=>e.skipTo(`desert`)},`desert`).name(`🏜 Start of the desert`),H.add({ice:()=>e.skipTo(`ice`)},`ice`).name(`❄ Start of the ice planet`),H.add({jungleBoss:()=>e.skipTo(`jungle`,!0)},`jungleBoss`).name(`🌿 Jungle boss (Titan)`),H.add({desertBoss:()=>e.skipTo(`desert`,!0)},`desertBoss`).name(`🏜 Desert boss (Sandworm)`),H.add({iceBoss:()=>e.skipTo(`ice`,!0)},`iceBoss`).name(`❄ Ice boss (Frost Wyrm)`);let U=f.addFolder(`Power-ups (in a sortie)`);U.add({choose:()=>e.powerUps(`choose`)},`choose`).name(`⬆ Choose a power-up`),U.add({weapon:()=>e.powerUps(`weapon`)},`weapon`).name(`⚔ Choose a weapon`),U.add({random:()=>e.powerUps(`random`)},`random`).name(`🎲 +3 random power-ups`);let W=f.add({arena:()=>e.battleArena()},`arena`).name(`⚔ Go to Battle Arena`),G=f.add({restart:()=>e.restartMission()},`restart`).name(`↻ Restart mission`),K={armor:100},q=f.add(K,`armor`,1).name(`🛡 Set armor amount`).onFinishChange(t=>{let n=e.setArmor(t);n!==null&&(K.armor=n,q.updateDisplay())});f.$children.prepend(W.domElement,G.domElement,q.domElement,H.domElement,U.domElement,j.domElement),f.add({edit:()=>e.editControls()},`edit`).name(`🎮 Edit control layout`),f.add({copy:()=>{let e=JSON.stringify({look:a,planets:n,tuning:t},null,2);navigator.clipboard?.writeText(e).then(()=>alert(`Settings copied. Paste them to Claude to make them the defaults.`),()=>prompt(`Copy these settings:`,e))??prompt(`Copy these settings:`,e)}},`copy`).name(`📋 Copy settings`),f.add({reset:()=>{if(confirm(`Reset everything in the dev panel to the game defaults? (Planet looks, camera, shadows, performance and UI switches, gameplay numbers and the control layout. Your progress is kept.)`)){Object.assign(a,S),e.resetDeviceSettings(),Object.assign(D,{quality:`high`,glow:`auto`,outlines:!0,plants:!0,healthBars:!0,resolution:1}),e.setOutlines(!0),e.setProps(!0),e.setHealthBars(!0),e.setResScale(1),Object.assign(k,{texture:`plain`,glows:!1,drift:!1,noUi:!1,plain:!1}),A.remove(`fx-lcd-blend`,`fx-lcd-off`,`fx-glow`,`fx-drift`,`perf-no-ui`,`perf-plain`);for(let e of w)Object.assign(n[e],r[e]);for(let e of Object.keys(t))Object.assign(t[e],C[e]);f.controllersRecursive().forEach(e=>e.updateDisplay()),l()}}},`reset`).name(`↺ Reset to defaults`),f.add({wipe:()=>{confirm(`Reset your salvage to 0 and remove all of Rook's upgrades?`)&&e.resetProgress()}},`wipe`).name(`⚠ Reset salvage & upgrades`);let J=e.isHigh();window.setInterval(()=>{e.isHigh()!==J&&(J=e.isHigh(),s())},500),s()}export{T as openDevPanel};