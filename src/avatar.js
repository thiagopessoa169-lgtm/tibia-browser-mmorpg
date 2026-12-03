(() => {
  "use strict";
  const defaults={skin:"#f2c7a5",hair:"#5b3929",hairStyle:"short",outfit:"#4b78ad",pants:"#36445f",shoes:"#6f4d3d",eyes:"#27344a",accessory:"none"};
  const allowed={hairStyle:["short","long","curly"],accessory:["none","headband","crown","glasses"]};
  const ids={skin:"avatar-skin",hair:"avatar-hair",hairStyle:"avatar-hair-style",outfit:"avatar-outfit",pants:"avatar-pants",shoes:"avatar-shoes",eyes:"avatar-eyes",accessory:"avatar-accessory"};
  const validColor=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(String(value||""))?value:fallback;
  function sanitize(value={}){const result={};for(const key of ["skin","hair","outfit","pants","shoes","eyes"])result[key]=validColor(value[key],defaults[key]);result.hairStyle=allowed.hairStyle.includes(value.hairStyle)?value.hairStyle:defaults.hairStyle;result.accessory=allowed.accessory.includes(value.accessory)?value.accessory:defaults.accessory;return result;}
  function draw(canvas,value,frame=0,equipment={}){
    if(!canvas)return;const a=sanitize(value),ctx=canvas.getContext("2d");if(!ctx)return;
    const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);ctx.save();ctx.scale(w/64,h/80);
    const idle=frame<4,phase=idle?0:((frame-4)/8)*Math.PI*2;
    const stride=idle?0:Math.sin(phase),opposite=idle?0:Math.sin(phase+Math.PI);
    const bounce=idle?Math.sin(frame/4*Math.PI*2)*.45:Math.abs(Math.cos(phase*2))*.9;
    const torsoY=-bounce,armSwing=stride*.42,legSwing=stride*.58;
    // Sombra acompanha a passada, sem deslocar a colisão do personagem.
    ctx.fillStyle="rgba(8,16,25,.27)";ctx.beginPath();ctx.ellipse(32,74,15+(Math.abs(stride)*1.2),3.8,0,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(0,torsoY);
    // Capa curta e estruturada, inspirada nas silhuetas de aventureiros das referências.
    ctx.fillStyle="rgba(17,27,39,.88)";ctx.beginPath();ctx.moveTo(18,31);ctx.lineTo(46,31);ctx.lineTo(51,57);ctx.lineTo(43,65);ctx.lineTo(32,60);ctx.lineTo(21,65);ctx.lineTo(13,57);ctx.closePath();ctx.fill();
    ctx.strokeStyle="rgba(204,177,119,.62)";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(18,34);ctx.lineTo(22,57);ctx.lineTo(32,60);ctx.lineTo(42,57);ctx.lineTo(46,34);ctx.stroke();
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
    ctx.fillStyle="rgba(12,24,30,.2)";ctx.beginPath();ctx.moveTo(17,35);ctx.lineTo(10,48);ctx.lineTo(14,59);ctx.lineTo(23,54);ctx.closePath();ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.16)";ctx.beginPath();ctx.moveTo(18,31);ctx.lineTo(32,35);ctx.lineTo(46,31);ctx.lineTo(43,39);ctx.lineTo(32,43);ctx.lineTo(21,39);ctx.closePath();ctx.fill();
    ctx.strokeStyle="rgba(238,218,164,.7)";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(20,43);ctx.lineTo(32,47);ctx.lineTo(44,43);ctx.stroke();
    ctx.fillStyle="#d8c58f";ctx.fillRect(22,52,20,3);ctx.fillStyle="#f0d99c";ctx.fillRect(30,51,4,5);
    ctx.fillStyle="rgba(24,34,39,.34)";ctx.beginPath();ctx.roundRect(39,43,8,10,2);ctx.fill();
    ctx.fillStyle="#c5a66c";ctx.fillRect(40,44,6,7);ctx.fillStyle="rgba(255,255,255,.28)";ctx.fillRect(41,45,2,2);
    ctx.fillStyle="rgba(255,255,255,.2)";ctx.fillRect(17,31,8,3);ctx.fillRect(39,31,8,3);
    // Peitoral, ombreiras e rebites dão leitura de equipamento medieval mesmo em escala pequena.
    const armorTone="#8c7955",armorLight="#d7c18b",armorShade="#4a4a3d";
    ctx.fillStyle=armorShade;ctx.beginPath();ctx.moveTo(19,31);ctx.lineTo(32,35);ctx.lineTo(45,31);ctx.lineTo(43,47);ctx.lineTo(32,53);ctx.lineTo(21,47);ctx.closePath();ctx.fill();
    ctx.fillStyle=armorTone;ctx.beginPath();ctx.moveTo(20,32);ctx.lineTo(32,36);ctx.lineTo(44,32);ctx.lineTo(41,45);ctx.lineTo(32,50);ctx.lineTo(23,45);ctx.closePath();ctx.fill();
    ctx.strokeStyle=armorLight;ctx.lineWidth=1.25;ctx.beginPath();ctx.moveTo(22,34);ctx.lineTo(32,38);ctx.lineTo(42,34);ctx.moveTo(32,38);ctx.lineTo(32,48);ctx.stroke();
    ctx.fillStyle="#e0c98e";[[22,36],[42,36],[25,46],[39,46],[32,40]].forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,1,0,Math.PI*2);ctx.fill();});
    ctx.fillStyle="#75664d";ctx.beginPath();ctx.moveTo(15,31);ctx.lineTo(20,28);ctx.lineTo(27,33);ctx.lineTo(23,40);ctx.lineTo(16,39);ctx.closePath();ctx.fill();
    ctx.fillStyle="#b7a077";ctx.beginPath();ctx.moveTo(16,31);ctx.lineTo(20,29);ctx.lineTo(25,33);ctx.lineTo(22,38);ctx.lineTo(17,37);ctx.closePath();ctx.fill();
    ctx.fillStyle="#75664d";ctx.beginPath();ctx.moveTo(49,31);ctx.lineTo(44,28);ctx.lineTo(37,33);ctx.lineTo(41,40);ctx.lineTo(48,39);ctx.closePath();ctx.fill();
    ctx.fillStyle="#b7a077";ctx.beginPath();ctx.moveTo(48,31);ctx.lineTo(44,29);ctx.lineTo(39,33);ctx.lineTo(42,38);ctx.lineTo(47,37);ctx.closePath();ctx.fill();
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
    ctx.strokeStyle="rgba(91,48,42,.25)";ctx.lineWidth=1;ctx.beginPath();ctx.ellipse(32,17,13,15,0,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle="rgba(255,255,255,.16)";ctx.beginPath();ctx.ellipse(27,12,4,6,-.35,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="rgba(179,92,83,.2)";ctx.beginPath();ctx.ellipse(22,22,3,2,0,0,Math.PI*2);ctx.ellipse(42,22,3,2,0,0,Math.PI*2);ctx.fill();
    // Cabelo: laterais longas ficam atrás do contorno do rosto; franja curta não invade os olhos.
    if(a.hairStyle==="long"){
      ctx.fillStyle=a.hair;
      ctx.beginPath();ctx.moveTo(20,10);ctx.quadraticCurveTo(15,18,17,31);ctx.lineTo(17,39);
      ctx.quadraticCurveTo(21,42,23,35);ctx.lineTo(24,20);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.moveTo(44,10);ctx.quadraticCurveTo(49,18,47,31);ctx.lineTo(47,39);
      ctx.quadraticCurveTo(43,42,41,35);ctx.lineTo(40,20);ctx.closePath();ctx.fill();
    }
    ctx.fillStyle=a.hair;ctx.beginPath();ctx.arc(32,14,14,Math.PI,Math.PI*2);
    ctx.quadraticCurveTo(44,10,45,17);ctx.lineTo(42,19);
    ctx.quadraticCurveTo(38,14,34,14);ctx.quadraticCurveTo(29,17,23,14);
    ctx.lineTo(20,19);ctx.quadraticCurveTo(18,11,25,7);ctx.quadraticCurveTo(32,2,39,7);
    ctx.quadraticCurveTo(44,9,45,16);ctx.closePath();ctx.fill();
    if(a.hairStyle==="curly"){
      ctx.fillStyle=a.hair;[[20,12,5],[27,7,6],[36,7,6],[44,12,5]].forEach(([x,y,r])=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();});
    }else{
      ctx.fillStyle=a.hair;ctx.beginPath();ctx.moveTo(21,13);ctx.quadraticCurveTo(27,17,32,14);
      ctx.quadraticCurveTo(38,17,43,13);ctx.lineTo(41,16);ctx.quadraticCurveTo(36,15,32,16);
      ctx.quadraticCurveTo(27,15,23,16);ctx.closePath();ctx.fill();
    }
    // Olhos, brilho e sorriso.
    ctx.fillStyle="#fff";ctx.beginPath();ctx.ellipse(27,19,2.7,3.5,0,0,Math.PI*2);ctx.ellipse(37,19,2.7,3.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=a.eyes;ctx.beginPath();ctx.arc(27,19,1.5,0,Math.PI*2);ctx.arc(37,19,1.5,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#fff";ctx.fillRect(26,18,1,1);ctx.fillRect(36,18,1,1);
    ctx.strokeStyle="rgba(91,48,42,.8)";ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(29,26);ctx.quadraticCurveTo(32,29,35,26);ctx.stroke();
    if(a.accessory==="headband"){ctx.fillStyle="#e6bd58";ctx.fillRect(19,11,26,3);ctx.fillStyle="#fff0b2";ctx.fillRect(30,11,4,3);}
    if(a.accessory==="crown"){ctx.fillStyle="#f0c34f";ctx.beginPath();ctx.moveTo(21,10);ctx.lineTo(23,2);ctx.lineTo(29,8);ctx.lineTo(32,0);ctx.lineTo(36,8);ctx.lineTo(42,2);ctx.lineTo(44,11);ctx.closePath();ctx.fill();ctx.fillStyle="#e98791";ctx.fillRect(30,5,4,3);}
    if(a.accessory==="glasses"){ctx.strokeStyle="#344d69";ctx.lineWidth=1.6;ctx.strokeRect(22,16,9,7);ctx.strokeRect(33,16,9,7);ctx.beginPath();ctx.moveTo(31,19);ctx.lineTo(33,19);ctx.stroke();}
    const gear=equipment&&typeof equipment==="object"?equipment:{};
    if(gear.body==="traveler_tunic"){
      ctx.fillStyle="#76513a";ctx.beginPath();ctx.moveTo(17,31);ctx.lineTo(47,31);ctx.lineTo(49,54);ctx.quadraticCurveTo(32,61,15,54);ctx.closePath();ctx.fill();ctx.strokeStyle="#d9b879";ctx.lineWidth=1.7;ctx.stroke();
      ctx.fillStyle="#c9a66d";ctx.fillRect(30,34,4,19);ctx.fillStyle="#e4d2a3";ctx.fillRect(19,36,4,3);ctx.fillRect(41,36,4,3);
    }else if(gear.body==="runic_mantle"){
      ctx.fillStyle="#35456f";ctx.beginPath();ctx.moveTo(17,30);ctx.lineTo(47,30);ctx.lineTo(53,64);ctx.lineTo(42,59);ctx.lineTo(32,66);ctx.lineTo(22,59);ctx.lineTo(11,64);ctx.closePath();ctx.fill();ctx.strokeStyle="#a9a1f2";ctx.lineWidth=1.8;ctx.stroke();
      ctx.strokeStyle="#d9d2ff";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(32,35);ctx.lineTo(32,57);ctx.moveTo(22,43);ctx.lineTo(32,49);ctx.lineTo(42,43);ctx.stroke();ctx.fillStyle="#d9d2ff";ctx.beginPath();ctx.arc(32,43,2.5,0,Math.PI*2);ctx.fill();
    }
    if(gear.feet==="trail_boots"||gear.feet==="stoneguard_boots"){
      const stone=gear.feet==="stoneguard_boots";ctx.fillStyle=stone?"#687d80":"#69452f";ctx.beginPath();ctx.roundRect(20,62,11,10,3);ctx.roundRect(34,62,11,10,3);ctx.fill();
      ctx.fillStyle=stone?"#c1d4cb":"#c69a61";ctx.fillRect(20,68,11,3);ctx.fillRect(34,68,11,3);if(stone){ctx.strokeStyle="#e0eee4";ctx.lineWidth=1;ctx.strokeRect(20,62,11,10);ctx.strokeRect(34,62,11,10);}
    }
    if(gear.amulet==="copper_charm"||gear.amulet==="elyndor_sigil"){
      const rune=gear.amulet==="elyndor_sigil";ctx.strokeStyle=rune?"#a5fff0":"#d6a15a";ctx.lineWidth=1.8;ctx.beginPath();ctx.moveTo(32,31);ctx.lineTo(32,40);ctx.stroke();
      ctx.fillStyle=rune?"#65d7d0":"#c8873f";ctx.beginPath();if(rune){ctx.moveTo(32,39);ctx.lineTo(37,44);ctx.lineTo(32,50);ctx.lineTo(27,44);}else{ctx.arc(32,44,4,0,Math.PI*2);}ctx.closePath();ctx.fill();ctx.strokeStyle=rune?"#e4fff8":"#f0c77f";ctx.lineWidth=1;ctx.stroke();
    }
    ctx.restore();ctx.restore();ctx.restore();
  }
  function getAppearance(){const value={...defaults};Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)value[key]=element.value;});return sanitize(value);}
  function setAppearance(value){const a=sanitize(value);Object.entries(ids).forEach(([key,id])=>{const element=document.getElementById(id);if(element)element.value=a[key];});renderPreview();return a;}
  function renderPreview(){const canvas=document.getElementById("character-preview");draw(canvas,getAppearance(),0);const name=document.getElementById("character-name"),label=document.getElementById("character-preview-name");if(label)label.textContent=(name?.value||"").trim()||"Seu aventureiro";}
  function init(){Object.values(ids).forEach(id=>document.getElementById(id)?.addEventListener("input",renderPreview));document.getElementById("character-name")?.addEventListener("input",renderPreview);setAppearance(defaults);}
  window.AetheriaAvatar={defaults,sanitize,draw,getAppearance,setAppearance,renderPreview};
  document.addEventListener("DOMContentLoaded",init);
})();