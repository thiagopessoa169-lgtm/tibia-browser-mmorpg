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
    const idle=frame<4,phase=idle?0:((frame-4)/8)*Math.PI*2;
    const stride=idle?0:Math.sin(phase),opposite=idle?0:Math.sin(phase+Math.PI);
    const bounce=idle?Math.sin(frame/4*Math.PI*2)*.45:Math.abs(Math.cos(phase*2))*.9;
    const torsoY=-bounce,armSwing=stride*.42,legSwing=stride*.58;
    // Sombra acompanha a passada, sem deslocar a colisão do personagem.
    ctx.fillStyle="rgba(8,16,25,.27)";ctx.beginPath();ctx.ellipse(32,74,15+(Math.abs(stride)*1.2),3.8,0,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(0,torsoY);
    // Pernas articuladas no quadril, com passada alternada e botas separadas.
    function leg(x,swing){
      ctx.save();ctx.translate(x,49);ctx.rotate(swing);
      ctx.fillStyle=a.pants;ctx.beginPath();ctx.roundRect(-4,0,8,15,3);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,.13)";ctx.fillRect(-2,3,2,8);
      ctx.translate(0,14);ctx.rotate(-swing*.35);
      ctx.fillStyle=a.shoes;ctx.beginPath();ctx.roundRect(-6,-1,13,9,4);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,.22)";ctx.beginPath();ctx.roundRect(-3,1,5,2,1);ctx.fill();
      ctx.restore();
    }
    leg(26,legSwing*.72);leg(38,opposite*.72);
    // Tronco com roupa em camadas, cinto, gola e pequenos realces.
    ctx.fillStyle=a.outfit;ctx.beginPath();ctx.roundRect(15,29,34,27,10);ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.2)";ctx.beginPath();ctx.roundRect(19,33,5,18,2);ctx.fill();
    ctx.fillStyle="rgba(8,20,35,.23)";ctx.fillRect(40,34,5,17);
    ctx.fillStyle="#d8c58f";ctx.fillRect(22,52,20,3);ctx.fillStyle="#f0d99c";ctx.fillRect(30,51,4,5);
    // Braços balançam em oposição às pernas, com cotovelos arredondados.
    function arm(x,swing){
      ctx.save();ctx.translate(x,35);ctx.rotate(swing);
      ctx.fillStyle=a.outfit;ctx.beginPath();ctx.roundRect(-5,-3,10,11,4);ctx.fill();
      ctx.translate(0,6);ctx.rotate(swing*.22);
      ctx.fillStyle=a.skin;ctx.beginPath();ctx.roundRect(-3.8,0,7.6,14,4);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,.16)";ctx.fillRect(-1.8,3,1.5,7);
      ctx.restore();
    }
    arm(17,-armSwing);arm(47,armSwing);
    // Pescoço, cabeça e rosto acompanham o balanço de forma sutil.
    ctx.save();ctx.translate(0,Math.sin(phase)*.35);
    ctx.fillStyle=a.skin;ctx.beginPath();ctx.roundRect(27,24,10,10,4);ctx.fill();
    ctx.fillStyle=a.skin;ctx.beginPath();ctx.ellipse(32,17,13,15,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="rgba(179,92,83,.2)";ctx.beginPath();ctx.ellipse(22,22,3,2,0,0,Math.PI*2);ctx.ellipse(42,22,3,2,0,0,Math.PI*2);ctx.fill();
    // Cabelo com volume e franja.
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.arc(32,15,14,Math.PI,Math.PI*2);ctx.lineTo(46,20);
    if(a.hairStyle==="long"){ctx.lineTo(45,39);ctx.quadraticCurveTo(40,43,39,31);ctx.lineTo(25,31);ctx.quadraticCurveTo(23,43,18,39);ctx.lineTo(18,20);}
    else if(a.hairStyle==="curly"){ctx.lineTo(46,21);ctx.arc(43,12,5,0,Math.PI*2);ctx.arc(36,7,6,0,Math.PI*2);ctx.arc(27,7,6,0,Math.PI*2);ctx.arc(20,12,5,0,Math.PI*2);ctx.lineTo(18,20);}
    else{ctx.quadraticCurveTo(40,7,33,4);ctx.quadraticCurveTo(22,3,18,17);}
    ctx.closePath();ctx.fill();
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.moveTo(19,14);ctx.quadraticCurveTo(29,20,38,12);ctx.quadraticCurveTo(43,15,45,19);ctx.lineTo(43,10);ctx.quadraticCurveTo(31,1,21,9);ctx.closePath();ctx.fill();
    // Olhos, brilho e sorriso.
    ctx.fillStyle="#fff";ctx.beginPath();ctx.ellipse(27,19,2.7,3.5,0,0,Math.PI*2);ctx.ellipse(37,19,2.7,3.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=a.eyes;ctx.beginPath();ctx.arc(27,19,1.5,0,Math.PI*2);ctx.arc(37,19,1.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff";ctx.fillRect(26,18,1,1);ctx.fillRect(36,18,1,1);
    ctx.strokeStyle="rgba(91,48,42,.8)";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(29,26);ctx.quadraticCurveTo(32,29,35,26);ctx.stroke();
    if(a.accessory==="headband"){ctx.fillStyle="#e6bd58";ctx.fillRect(19,11,26,3);ctx.fillStyle="#fff0b2";ctx.fillRect(30,11,4,3);}
    if(a.accessory==="crown"){ctx.fillStyle="#f0c34f";ctx.beginPath();ctx.moveTo(21,10);ctx.lineTo(23,2);ctx.lineTo(29,8);ctx.lineTo(32,0);ctx.lineTo(36,8);ctx.lineTo(42,2);ctx.lineTo(44,11);ctx.closePath();ctx.fill();ctx.fillStyle="#e98791";ctx.fillRect(30,5,4,3);}
    if(a.accessory==="glasses"){ctx.strokeStyle="#344d69";ctx.lineWidth=1.6;ctx.strokeRect(22,16,9,7);ctx.strokeRect(33,16,9,7);ctx.beginPath();ctx.moveTo(31,19);ctx.lineTo(33,19);ctx.stroke();}
    ctx.restore();ctx.restore();ctx.restore();
  }
  function getAppearance(){const value={...defaults};Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)value[key]=element.value;});return sanitize(value);}
  function setAppearance(value){const a=sanitize(value);Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)element.value=a[key];});renderPreview();return a;}
  function renderPreview(){const canvas=document.getElementById("character-preview");draw(canvas,getAppearance(),0);const name=document.getElementById("character-name"),label=document.getElementById("character-preview-name");if(label)label.textContent=(name?.value||"").trim()||"Seu aventureiro";}
  function init(){Object.values(ids).forEach(id=>document.getElementById(id)?.addEventListener("input",renderPreview));document.getElementById("character-name")?.addEventListener("input",renderPreview);setAppearance(defaults);}
  window.AetheriaAvatar={defaults,sanitize,draw,getAppearance,setAppearance,renderPreview};
  document.addEventListener("DOMContentLoaded",init);
})();