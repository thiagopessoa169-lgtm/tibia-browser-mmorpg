(() => {
  "use strict";
  const defaults={skin:"#f2c7a5",hair:"#5b3929",hairStyle:"short",outfit:"#4b78ad",pants:"#36445f",shoes:"#6f4d3d",eyes:"#27344a",accessory:"none"};
  const allowed={hairStyle:["short","long","curly"],accessory:["none","headband","crown","glasses"]};
  const ids={skin:"avatar-skin",hair:"avatar-hair",hairStyle:"avatar-hair-style",outfit:"avatar-outfit",pants:"avatar-pants",shoes:"avatar-shoes",eyes:"avatar-eyes",accessory:"avatar-accessory"};
  const validColor=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(String(value||""))?value:fallback;
  function sanitize(value={}){const result={};for(const key of ["skin","hair","outfit","pants","shoes","eyes"])result[key]=validColor(value[key],defaults[key]);result.hairStyle=allowed.hairStyle.includes(value.hairStyle)?value.hairStyle:defaults.hairStyle;result.accessory=allowed.accessory.includes(value.accessory)?value.accessory:defaults.accessory;return result;}
  function draw(canvas,value,frame=0){
    if(!canvas)return;const a=sanitize(value),ctx=canvas.getContext("2d");if(!ctx)return;
    const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.save();ctx.scale(w/64,h/80);
    const phase=frame===1?-1:frame===2?0:frame===3?1:0,walking=frame!==0;
    const limbSwing=walking?phase*5:0,bodyBob=walking&&frame===2?-1:0;
    ctx.fillStyle="rgba(8,16,25,.25)";ctx.beginPath();ctx.ellipse(32,74,15,4,0,0,Math.PI*2);ctx.fill();
    // Pernas e botas em camadas, com movimento alternado na caminhada.
    ctx.save();ctx.translate(0,bodyBob);
    ctx.fillStyle=a.pants;
    ctx.beginPath();ctx.roundRect(22,49+Math.max(0,limbSwing),8,17,3);ctx.roundRect(34,49+Math.max(0,-limbSwing),8,17,3);ctx.fill();
    ctx.fillStyle=a.shoes;
    ctx.beginPath();ctx.roundRect(18+Math.max(0,-limbSwing),63+Math.max(0,limbSwing),14,9,4);ctx.roundRect(32+Math.max(0,limbSwing),63+Math.max(0,-limbSwing),14,9,4);ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.18)";ctx.fillRect(21,65,5,2);ctx.fillRect(35,65,5,2);
    // Corpo, gola, cinto e detalhes da roupa.
    ctx.fillStyle=a.outfit;ctx.beginPath();ctx.roundRect(15,29+bodyBob,34,27,10);ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.2)";ctx.beginPath();ctx.roundRect(19,33+bodyBob,5,18,2);ctx.fill();
    ctx.fillStyle="rgba(8,20,35,.25)";ctx.fillRect(40,34+bodyBob,5,17);
    ctx.fillStyle="#d8c58f";ctx.fillRect(22,52+bodyBob,20,3);
    ctx.fillStyle="#f0d99c";ctx.fillRect(30,51+bodyBob,4,5);
    // Braços articulados.
    ctx.save();ctx.translate(17,35+bodyBob);ctx.rotate(-limbSwing*.045);ctx.fillStyle=a.skin;ctx.beginPath();ctx.roundRect(-4,0,8,20,4);ctx.fill();ctx.fillStyle=a.outfit;ctx.beginPath();ctx.roundRect(-5,-2,10,9,4);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(47,35+bodyBob);ctx.rotate(limbSwing*.045);ctx.fillStyle=a.skin;ctx.beginPath();ctx.roundRect(-4,0,8,20,4);ctx.fill();ctx.fillStyle=a.outfit;ctx.beginPath();ctx.roundRect(-5,-2,10,9,4);ctx.fill();ctx.restore();
    // Pescoço e rosto.
    ctx.fillStyle=a.skin;ctx.beginPath();ctx.roundRect(27,24+bodyBob,10,10,4);ctx.fill();
    ctx.fillStyle=a.skin;ctx.beginPath();ctx.ellipse(32,17+bodyBob,13,15,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="rgba(179,92,83,.2)";ctx.beginPath();ctx.ellipse(22,22+bodyBob,3,2,0,0,Math.PI*2);ctx.ellipse(42,22+bodyBob,3,2,0,0,Math.PI*2);ctx.fill();
    // Cabelo com volume e franja.
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.arc(32,15+bodyBob,14,Math.PI,Math.PI*2);ctx.lineTo(46,20+bodyBob);
    if(a.hairStyle==="long"){ctx.lineTo(45,39);ctx.quadraticCurveTo(40,43,39,31);ctx.lineTo(25,31);ctx.quadraticCurveTo(23,43,18,39);ctx.lineTo(18,20+bodyBob);}
    else if(a.hairStyle==="curly"){ctx.lineTo(46,21);ctx.arc(43,12,5,0,Math.PI*2);ctx.arc(36,7,6,0,Math.PI*2);ctx.arc(27,7,6,0,Math.PI*2);ctx.arc(20,12,5,0,Math.PI*2);ctx.lineTo(18,20+bodyBob);}
    else{ctx.quadraticCurveTo(40,7,33,4);ctx.quadraticCurveTo(22,3,18,17+bodyBob);}
    ctx.closePath();ctx.fill();
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.moveTo(19,14+bodyBob);ctx.quadraticCurveTo(29,20,38,12);ctx.quadraticCurveTo(43,15,45,19);ctx.lineTo(43,10);ctx.quadraticCurveTo(31,1,21,9);ctx.closePath();ctx.fill();
    // Olhos, brilho e sorriso.
    ctx.fillStyle="#fff";ctx.beginPath();ctx.ellipse(27,19+bodyBob,2.7,3.5,0,0,Math.PI*2);ctx.ellipse(37,19+bodyBob,2.7,3.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=a.eyes;ctx.beginPath();ctx.arc(27,19+bodyBob,1.5,0,Math.PI*2);ctx.arc(37,19+bodyBob,1.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff";ctx.fillRect(26,18+bodyBob,1,1);ctx.fillRect(36,18+bodyBob,1,1);
    ctx.strokeStyle="rgba(91,48,42,.8)";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(29,26+bodyBob);ctx.quadraticCurveTo(32,29,35,26+bodyBob);ctx.stroke();
    if(a.accessory==="headband"){ctx.fillStyle="#e6bd58";ctx.fillRect(19,11+bodyBob,26,3);ctx.fillStyle="#fff0b2";ctx.fillRect(30,11+bodyBob,4,3);}
    if(a.accessory==="crown"){ctx.fillStyle="#f0c34f";ctx.beginPath();ctx.moveTo(21,10+bodyBob);ctx.lineTo(23,2+bodyBob);ctx.lineTo(29,8+bodyBob);ctx.lineTo(32,0+bodyBob);ctx.lineTo(36,8+bodyBob);ctx.lineTo(42,2+bodyBob);ctx.lineTo(44,11+bodyBob);ctx.closePath();ctx.fill();ctx.fillStyle="#e98791";ctx.fillRect(30,5+bodyBob,4,3);}
    if(a.accessory==="glasses"){ctx.strokeStyle="#344d69";ctx.lineWidth=1.6;ctx.strokeRect(22,16+bodyBob,9,7);ctx.strokeRect(33,16+bodyBob,9,7);ctx.beginPath();ctx.moveTo(31,19+bodyBob);ctx.lineTo(33,19+bodyBob);ctx.stroke();}
    ctx.restore();ctx.restore();
  }
  function getAppearance(){const value={...defaults};Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)value[key]=element.value;});return sanitize(value);}
  function setAppearance(value){const a=sanitize(value);Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)element.value=a[key];});renderPreview();return a;}
  function renderPreview(){const canvas=document.getElementById("character-preview");draw(canvas,getAppearance(),0);const name=document.getElementById("character-name"),label=document.getElementById("character-preview-name");if(label)label.textContent=(name?.value||"").trim()||"Seu aventureiro";}
  function init(){Object.values(ids).forEach(id=>document.getElementById(id)?.addEventListener("input",renderPreview));document.getElementById("character-name")?.addEventListener("input",renderPreview);setAppearance(defaults);}
  window.AetheriaAvatar={defaults,sanitize,draw,getAppearance,setAppearance,renderPreview};
  document.addEventListener("DOMContentLoaded",init);
})();