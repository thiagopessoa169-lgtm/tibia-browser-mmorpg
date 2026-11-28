(() => {
  "use strict";
  const defaults={skin:"#f2c7a5",hair:"#5b3929",hairStyle:"short",outfit:"#4b78ad",pants:"#36445f",shoes:"#6f4d3d",eyes:"#27344a",accessory:"none"};
  const allowed={
    hairStyle:["short","long","curly"],
    accessory:["none","headband","crown","glasses"]
  };
  const ids={skin:"avatar-skin",hair:"avatar-hair",hairStyle:"avatar-hair-style",outfit:"avatar-outfit",pants:"avatar-pants",shoes:"avatar-shoes",eyes:"avatar-eyes",accessory:"avatar-accessory"};
  const validColor=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(String(value||""))?value:fallback;
  function sanitize(value={}){
    const result={};
    for(const key of ["skin","hair","outfit","pants","shoes","eyes"])result[key]=validColor(value[key],defaults[key]);
    result.hairStyle=allowed.hairStyle.includes(value.hairStyle)?value.hairStyle:defaults.hairStyle;
    result.accessory=allowed.accessory.includes(value.accessory)?value.accessory:defaults.accessory;
    return result;
  }
  function draw(canvas,value){
    if(!canvas)return;
    const a=sanitize(value),ctx=canvas.getContext("2d");
    if(!ctx)return;
    const w=canvas.width,h=canvas.height;
    ctx.clearRect(0,0,w,h);ctx.save();ctx.scale(w/64,h/80);
    ctx.fillStyle="rgba(9,18,35,.28)";ctx.beginPath();ctx.ellipse(32,75,18,4,0,0,Math.PI*2);ctx.fill();
    // Botas e pernas
    ctx.fillStyle=a.pants;ctx.fillRect(21,54,9,15);ctx.fillRect(34,54,9,15);
    ctx.fillStyle=a.shoes;ctx.beginPath();ctx.roundRect(17,66,15,8,3);ctx.roundRect(32,66,15,8,3);ctx.fill();
    // Corpo, mangas e gola
    ctx.fillStyle=a.outfit;ctx.beginPath();ctx.roundRect(16,34,32,25,8);ctx.fill();
    ctx.fillStyle=a.skin;ctx.beginPath();ctx.roundRect(11,38,8,18,4);ctx.roundRect(45,38,8,18,4);ctx.fill();
    ctx.fillStyle="#f4d6b4";ctx.beginPath();ctx.roundRect(27,29,10,9,3);ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.24)";ctx.fillRect(20,39,3,13);
    ctx.fillStyle="rgba(10,25,45,.22)";ctx.fillRect(40,39,3,13);
    // Rosto
    ctx.fillStyle=a.skin;ctx.beginPath();ctx.arc(32,21,13,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="rgba(160,82,75,.25)";ctx.beginPath();ctx.arc(23,26,3,0,Math.PI*2);ctx.arc(41,26,3,0,Math.PI*2);ctx.fill();
    // Cabelo
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.arc(32,18,14,Math.PI,Math.PI*2);ctx.lineTo(46,19);
    if(a.hairStyle==="long"){ctx.lineTo(44,42);ctx.quadraticCurveTo(39,45,39,34);ctx.lineTo(25,34);ctx.quadraticCurveTo(24,44,19,42);ctx.lineTo(18,19);}
    else if(a.hairStyle==="curly"){ctx.lineTo(46,22);ctx.arc(43,13,5,0,Math.PI*2);ctx.arc(36,8,6,0,Math.PI*2);ctx.arc(27,8,6,0,Math.PI*2);ctx.arc(20,14,5,0,Math.PI*2);ctx.lineTo(18,19);}
    else{ctx.quadraticCurveTo(40,10,33,7);ctx.quadraticCurveTo(23,5,18,18);}
    ctx.closePath();ctx.fill();
    // Franja e olhos
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.moveTo(20,16);ctx.quadraticCurveTo(29,22,37,15);ctx.quadraticCurveTo(42,18,44,20);ctx.lineTo(42,12);ctx.quadraticCurveTo(31,3,21,12);ctx.closePath();ctx.fill();
    ctx.fillStyle="#fff";ctx.beginPath();ctx.ellipse(27,22,2.6,3.2,0,0,Math.PI*2);ctx.ellipse(37,22,2.6,3.2,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=a.eyes;ctx.beginPath();ctx.arc(27,22,1.5,0,Math.PI*2);ctx.arc(37,22,1.5,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle="rgba(80,45,38,.8)";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(29,29);ctx.quadraticCurveTo(32,31,35,29);ctx.stroke();
    // Acessórios
    if(a.accessory==="headband"){ctx.fillStyle="#f0c65e";ctx.fillRect(19,13,26,3);ctx.fillStyle="#fff0b2";ctx.fillRect(30,13,4,3);}
    if(a.accessory==="crown"){ctx.fillStyle="#f4c84f";ctx.beginPath();ctx.moveTo(22,10);ctx.lineTo(23,3);ctx.lineTo(29,8);ctx.lineTo(32,1);ctx.lineTo(36,8);ctx.lineTo(42,3);ctx.lineTo(43,11);ctx.closePath();ctx.fill();ctx.fillStyle="#f58e9a";ctx.fillRect(31,5,3,3);}
    if(a.accessory==="glasses"){ctx.strokeStyle="#3d526d";ctx.lineWidth=1.6;ctx.strokeRect(23,19,8,6);ctx.strokeRect(33,19,8,6);ctx.beginPath();ctx.moveTo(31,21);ctx.lineTo(33,21);ctx.stroke();}
    ctx.restore();
  }
  function getAppearance(){
    const value={...defaults};
    Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)value[key]=element.value;});
    return sanitize(value);
  }
  function setAppearance(value){
    const a=sanitize(value);
    Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)element.value=a[key];});
    renderPreview();
    return a;
  }
  function renderPreview(){
    const canvas=document.getElementById("character-preview");
    draw(canvas,getAppearance());
    const name=document.getElementById("character-name");
    const label=document.getElementById("character-preview-name");
    if(label)label.textContent=(name?.value||"").trim()||"Seu aventureiro";
  }
  function init(){
    Object.values(ids).forEach(id=>document.getElementById(id)?.addEventListener("input",renderPreview));
    document.getElementById("character-name")?.addEventListener("input",renderPreview);
    setAppearance(defaults);
  }
  window.AetheriaAvatar={defaults,sanitize,draw,getAppearance,setAppearance,renderPreview};
  document.addEventListener("DOMContentLoaded",init);
})();