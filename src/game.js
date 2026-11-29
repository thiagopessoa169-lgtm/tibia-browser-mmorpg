(() => {
"use strict";
const TILE=32, MAP_W=72, MAP_H=48, WORLD_W=MAP_W*TILE, WORLD_H=MAP_H*TILE;
class WorldScene extends Phaser.Scene {
  constructor(){super("WorldScene")}
  getAvatarTexture(appearance){
    const avatar=window.AetheriaAvatar;
    if(!avatar)return "player";
    const safe=avatar.sanitize(appearance||avatar.defaults);
    const raw=JSON.stringify(safe);
    let hash=2166136261;for(let i=0;i<raw.length;i++){hash^=raw.charCodeAt(i);hash=Math.imul(hash,16777619);}
    const key="avatar-"+(hash>>>0).toString(16);
    if(!this.textures.exists(key)){
      const frameWidth=64,frameHeight=80,frameCount=12,canvas=document.createElement("canvas");
      canvas.width=frameWidth*frameCount;canvas.height=frameHeight;
      const ctx=canvas.getContext("2d");
      for(let frame=0;frame<frameCount;frame++){
        const frameCanvas=document.createElement("canvas");frameCanvas.width=frameWidth;frameCanvas.height=frameHeight;
        avatar.draw(frameCanvas,safe,frame);ctx.drawImage(frameCanvas,frame*frameWidth,0);
      }
      this.textures.addSpriteSheet(key,canvas,{frameWidth,frameHeight,endFrame:frameCount-1});
      this.anims.create({key:key+"-idle",frames:this.anims.generateFrameNumbers(key,{start:0,end:3}),frameRate:4,repeat:-1});
      this.anims.create({key:key+"-walk",frames:this.anims.generateFrameNumbers(key,{start:4,end:11}),frameRate:10,repeat:-1});
      this.anims.create({key:key+"-run",frames:this.anims.generateFrameNumbers(key,{start:4,end:11}),frameRate:15,repeat:-1});
    }
    return key;
  }
  setCameraZoom(value){
    this.cameraZoom=Phaser.Math.Clamp(Number(value)||1.25,.8,2.1);
    this.cameras.main.setZoom(this.cameraZoom);
    const label=document.getElementById("zoom-level");if(label)label.textContent=Math.round(this.cameraZoom*100)+"%";
    return this.cameraZoom;
  }
  adjustCameraZoom(delta){return this.setCameraZoom(this.cameraZoom+delta)}
  create(data={}){
    this.mapId=["bosque-antigo","ruinas-elyndor"].includes(data.mapId)?data.mapId:"aetheria-village";
    this.mapTransitioning=false;
    this.createTextures(); this.drawWorld(); this.createPlayer(data.appearance); if(Number.isFinite(data.x)&&Number.isFinite(data.y))this.player.setPosition(data.x,data.y); this.createVillagers(); this.createHerbNodes(); this.createRuneNodes(); this.createMonsters(); this.createPortals();
    this.cameras.main.setBounds(0,0,WORLD_W,WORLD_H);
    this.cameras.main.startFollow(this.player,true,.085,.085); this.setCameraZoom(1.25);
    const zoomIn=document.getElementById("zoom-in"),zoomOut=document.getElementById("zoom-out");
    if(zoomIn)zoomIn.onclick=()=>this.adjustCameraZoom(.12);
    if(zoomOut)zoomOut.onclick=()=>this.adjustCameraZoom(-.12);
    this.input.on("wheel",(_pointer,_objects,_dx,deltaY)=>this.adjustCameraZoom(deltaY<0?.1:-.1));
    this.setupTouchControls();
    this.cursors=this.input.keyboard.createCursorKeys();
    // addKeys captura W/A/S/D por padrão e pode impedir que inputs recebam essas letras.
    // Desabilitamos a captura padrão para que o navegador processe a digitação normalmente.
    this.keys=this.input.keyboard.addKeys("W,A,S,D,SHIFT,SPACE,E,ESC,I", false);
    this.attackCooldownAt = 0;
    this.playerHp = 100;
    this.playerMaxHp = 100;
    this.playerXp = 0;
    this.playerLevel = 1;
    this.playerRespawning = false;
    this.combatMessage = null;
    this.input.keyboard.removeCapture([
      Phaser.Input.Keyboard.KeyCodes.W,
      Phaser.Input.Keyboard.KeyCodes.A,
      Phaser.Input.Keyboard.KeyCodes.S,
      Phaser.Input.Keyboard.KeyCodes.D
    ]);

    // Não deixe o Phaser capturar teclas enquanto o usuário preenche formulários.
    const isTextField = (element) => Boolean(element?.closest?.(
      'input, textarea, select, [contenteditable="true"]'
    ));
    const updateKeyboardFocus = () => {
      if (this.input.keyboard) {
        this.input.keyboard.enabled = !isTextField(document.activeElement);
      }
    };
    const updateKeyboardFocusAfterBlur = () => requestAnimationFrame(updateKeyboardFocus);
    const disableKeyboardOnBlur = () => {
      if (this.input.keyboard) this.input.keyboard.enabled = false;
    };
    document.addEventListener("focusin", updateKeyboardFocus);
    document.addEventListener("focusout", updateKeyboardFocusAfterBlur);
    window.addEventListener("blur", disableKeyboardOnBlur);
    window.addEventListener("focus", updateKeyboardFocus);
    // Cada troca de região reinicia a cena; remova listeners globais da cena anterior.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener("focusin", updateKeyboardFocus);
      document.removeEventListener("focusout", updateKeyboardFocusAfterBlur);
      window.removeEventListener("blur", disableKeyboardOnBlur);
      window.removeEventListener("focus", updateKeyboardFocus);
    });
    updateKeyboardFocus();
    this.physics.world.setBounds(0,0,WORLD_W,WORLD_H);
    this.physics.add.collider(this.player,this.obstacles);
    this.physics.add.collider(this.player,this.villagers);
    this.physics.add.collider(this.villagers,this.obstacles);
    this.physics.add.collider(this.villagers,this.villagers);
    // Monstros não bloqueiam fisicamente o jogador: evita prendê-lo quando cercado.
    this.physics.add.overlap(this.player,this.monsters);
    this.physics.add.collider(this.monsters,this.obstacles);
    const regionName=this.mapId==="bosque-antigo"?"BOSQUE ANTIGO":this.mapId==="ruinas-elyndor"?"RUÍNAS DE ELYNDOR":"VILA DE AETHERIA";
    const regionSubtitle=this.mapId==="bosque-antigo"?"Uma floresta esquecida...":this.mapId==="ruinas-elyndor"?"Pedras antigas guardam ecos de outra era...":"Uma nova jornada começa...";
    this.add.text(18,18,regionName,{fontFamily:"Georgia,serif",fontSize:"13px",color:"#e7e0b9",stroke:"#17251d",strokeThickness:4,letterSpacing:2}).setScrollFactor(0).setDepth(1000);
    this.add.text(18,39,regionSubtitle,{fontFamily:"Arial",fontSize:"10px",color:"#c0d0b9",stroke:"#17251d",strokeThickness:3}).setScrollFactor(0).setDepth(1000);
    this.remotePlayers = new Map();
    this.locationLabel = document.querySelector(".location-card strong");
    if(this.locationLabel)this.locationLabel.textContent=this.mapId==="bosque-antigo"?"Bosque Antigo":this.mapId==="ruinas-elyndor"?"Ruínas de Elyndor":"Vila de Aetheria";
    this.dialoguePanel=document.getElementById("npc-dialogue");
    this.dialogueTitle=document.getElementById("npc-dialogue-title");
    this.dialogueText=document.getElementById("npc-dialogue-text");
    this.questAcceptButton=document.getElementById("npc-quest-accept");
    this.dialogueOpen=false;
    this.inventoryOpen=false;
    this.inventoryPanel=document.getElementById("inventory-panel");
    this.currentNpcQuestKey=null;
    if(this.questAcceptButton)this.questAcceptButton.addEventListener("click",()=>this.acceptCurrentQuest());
    const dialogueClose=document.getElementById("npc-dialogue-close");
    if(dialogueClose)dialogueClose.addEventListener("click",()=>this.closeNpcDialog());
    if(this.dialoguePanel)this.dialoguePanel.hidden=true;
    this.wasInArena = false;
    window.AetheriaWorld = {
      setAppearance: (appearance) => { this.playerAppearance=window.AetheriaAvatar?.sanitize?.(appearance)||appearance; if(this.player?.active){const texture=this.getAvatarTexture(this.playerAppearance);this.playerVisualKey=texture;this.player.setTexture(texture,0).play(texture+"-idle");this.player.setDisplaySize(32,40);} },
      setZoom: (value) => this.setCameraZoom(value),
      setLocalPosition: (x, y) => {
        if (Number.isFinite(x) && Number.isFinite(y)) this.player.setPosition(
          Phaser.Math.Clamp(x, 16, WORLD_W - 16),
          Phaser.Math.Clamp(y, 16, WORLD_H - 16)
        );
      },
      loadMap: (mapId,x,y,progress) => {
        const nextMap=["bosque-antigo","ruinas-elyndor"].includes(mapId)?mapId:"aetheria-village";
        if(nextMap===this.mapId){this.player.setPosition(Phaser.Math.Clamp(x,16,WORLD_W-16),Phaser.Math.Clamp(y,16,WORLD_H-16));return;}
        this.scene.restart({mapId:nextMap,x,y,progress,appearance:this.playerAppearance});
      },
      getLocalPosition: () => ({ x: this.player.x, y: this.player.y }),
      updateRemotePlayer: (data) => this.updateRemotePlayer(data),
      syncRemotePlayers: (players) => this.syncRemotePlayers(players),
      applyServerHp: (hp) => this.applyServerHp(hp),
      loadQuestData: (data) => this.loadQuestData(data),
      setInventoryOpen: (open) => {
        this.inventoryOpen=Boolean(open);
        if(this.inventoryPanel)this.inventoryPanel.hidden=!this.inventoryOpen;
        if(this.inventoryOpen)this.player.setVelocity(0,0);
      },
      showMessage: (message) => this.showCombatMessage(message),
      loadProgress: (progress) => {
        this.playerLevel = Math.max(1, Math.floor(Number(progress?.level) || 1));
        this.playerMaxHp = Math.max(1, Math.floor(Number(progress?.max_hp) || 100));
        this.playerHp = Phaser.Math.Clamp(
          Math.floor(Number(progress?.hp) || 0), 0, this.playerMaxHp
        );
        this.playerXp = Phaser.Math.Clamp(
          Math.floor(Number(progress?.xp) || 0), 0, this.playerLevel * 100 - 1
        );
        const levelLabel = document.getElementById("player-level");
        if (levelLabel) levelLabel.textContent = "Nível " + this.playerLevel + " · Aventureiro";
        this.updatePlayerHud();
      }
    };
    this.physics.world.setFPS(60);
    if(data.progress)window.AetheriaWorld?.loadProgress?.(data.progress);
  }
  createTextures(){
    const g=this.make.graphics({x:0,y:0,add:false});
    [0x527b58,0x587f5d,0x4d7654,0x5c825f].forEach((c,i)=>{g.clear();g.fillStyle(c,1);g.fillRect(0,0,TILE,TILE);g.fillStyle(0xffffff,.035);g.fillRect(2+i,3,9,2);g.fillStyle(0x183c2b,.12);g.fillRect(0,29,TILE,3);g.generateTexture("grass"+i,TILE,TILE)});
    g.clear();g.fillStyle(0xb4a078,1);g.fillRect(0,0,TILE,TILE);g.fillStyle(0x7e6b4c,.22);g.fillRect(4,7,8,2);g.fillRect(20,22,7,2);g.generateTexture("path",TILE,TILE);
    g.clear();g.fillStyle(0x4b493e,1);g.fillRoundedRect(3,7,26,19,5);g.fillStyle(0x77735d,1);g.fillRoundedRect(5,5,22,16,4);g.fillStyle(0x999078,.7);g.fillRect(9,9,5,2);g.generateTexture("rock",TILE,TILE);
    g.clear();g.fillStyle(0x60452e,1);g.fillRect(13,14,7,16);g.fillStyle(0x315d3c,1);g.fillCircle(16,11,12);g.fillStyle(0x47794a,1);g.fillCircle(10,9,7);g.fillCircle(21,8,7);g.fillStyle(0x8ca56a,.7);g.fillCircle(13,5,3);g.generateTexture("tree",TILE,TILE);
    g.clear();g.fillStyle(0x806044,1);g.fillRect(2,10,28,20);g.fillStyle(0x9b7950,1);g.fillRect(0,6,32,8);g.fillStyle(0x604a36,1);g.fillRect(12,18,8,12);g.fillStyle(0x4d6d54,1);g.fillRect(4,8,24,4);g.generateTexture("house",TILE,TILE);
    g.clear();g.fillStyle(0xe4c99a,1);g.fillCircle(16,8,6);g.fillStyle(0x547ba0,1);g.fillRoundedRect(9,14,14,14,4);g.fillStyle(0x293c34,1);g.fillRect(11,25,4,6);g.fillRect(18,25,4,6);g.generateTexture("player",TILE,TILE);
    g.clear();g.fillStyle(0xe2c18b,1);g.fillCircle(16,8,6);g.fillStyle(0x9a7048,1);g.fillRoundedRect(8,14,16,14,4);g.fillStyle(0x3d3429,1);g.fillRect(11,25,4,6);g.fillRect(18,25,4,6);g.generateTexture("villager",TILE,TILE);
    g.clear();g.fillStyle(0x527b45,1);g.fillEllipse(16,20,27,20);g.fillStyle(0x789b55,1);g.fillEllipse(16,17,20,16);g.fillStyle(0xf2e8bd,1);g.fillCircle(11,16,3);g.fillCircle(21,16,3);g.fillStyle(0x24352a,1);g.fillCircle(11,16,1.4);g.fillCircle(21,16,1.4);g.generateTexture("slime",TILE,TILE);
    g.clear();g.lineStyle(3,0x315b37,1);g.lineBetween(16,27,13,10);g.lineBetween(16,27,20,8);g.lineBetween(16,27,25,14);g.fillStyle(0x8fc16d,1);g.fillEllipse(10,13,10,5);g.fillEllipse(20,10,10,5);g.fillEllipse(24,16,9,5);g.fillStyle(0xd8e9a0,1);g.fillCircle(16,25,3);g.generateTexture("herb",TILE,TILE);
    g.clear();g.fillStyle(0x655d57,1);g.fillRect(4,3,24,29);g.fillStyle(0x918575,1);g.fillRect(7,5,18,23);g.fillStyle(0x403c3b,1);g.fillRect(11,10,10,18);g.fillStyle(0xb0a28a,.7);g.fillRect(8,7,4,3);g.generateTexture("ruin-pillar",TILE,TILE);
    g.clear();g.fillStyle(0x4b5554,1);g.fillRoundedRect(2,8,28,22,3);g.fillStyle(0x777d70,1);g.fillRect(5,5,22,8);g.fillStyle(0x343e3d,1);g.fillRect(9,15,14,15);g.generateTexture("ruin-wall",TILE,TILE);
    g.clear();g.fillStyle(0x244d55,.8);g.fillTriangle(16,2,29,27,3,27);g.fillStyle(0x78c8c0,1);g.fillTriangle(16,5,24,24,8,24);g.fillStyle(0xd1f5cb,.9);g.fillTriangle(16,9,19,21,13,21);g.generateTexture("ruin-crystal",TILE,TILE);
    g.clear();g.fillStyle(0x59636a,1);g.fillCircle(16,17,13);g.fillStyle(0x929b9b,1);g.fillCircle(16,13,9);g.fillStyle(0x283e43,1);g.fillCircle(12,14,2);g.fillCircle(20,14,2);g.fillStyle(0x9fe1d2,1);g.fillCircle(12,14,1);g.fillCircle(20,14,1);g.generateTexture("stone-sentinel",TILE,TILE);
    g.clear();g.fillStyle(0x202d32,1);g.fillEllipse(32,43,56,43);g.fillStyle(0x66777a,1);g.fillRoundedRect(9,12,46,42,10);g.fillStyle(0x9da9a2,1);g.fillRoundedRect(15,4,34,29,9);g.fillStyle(0x263b40,1);g.fillTriangle(17,10,7,0,20,4);g.fillTriangle(47,10,57,0,44,4);g.fillStyle(0x91e2d8,1);g.fillCircle(24,17,4);g.fillCircle(40,17,4);g.fillStyle(0xd9fff0,1);g.fillCircle(24,17,1.5);g.fillCircle(40,17,1.5);g.fillStyle(0x3c5557,1);g.fillRect(18,34,28,7);g.fillStyle(0x82928b,1);g.fillRect(11,49,13,14);g.fillRect(40,49,13,14);g.generateTexture("elyndor-guardian",64,64);
    // Fagulha Rúnica: espírito flutuante com núcleo luminoso e partículas.
    g.clear();
    g.fillStyle(0x163d49,.28);g.fillCircle(32,34,25);
    g.fillStyle(0x2b8290,.72);g.fillTriangle(32,3,57,31,32,59);g.fillTriangle(32,3,7,31,32,59);
    g.fillStyle(0x5bc6c8,1);g.fillCircle(32,29,17);
    g.fillStyle(0x9ce9df,1);g.fillCircle(32,26,11);
    g.fillStyle(0xe5fff0,1);g.fillCircle(32,23,5);
    g.fillStyle(0xeffff4,1);g.fillCircle(26,28,2);g.fillCircle(38,28,2);
    g.fillStyle(0x6be0dc,.9);g.fillTriangle(32,0,27,12,37,12);
    g.fillStyle(0x9ce9df,.8);g.fillTriangle(32,63,25,49,39,49);
    g.lineStyle(2,0xb4fff0,.85);g.strokeCircle(32,29,23);
    g.generateTexture("rune-wisp",64,64);
    // Vegetação e elementos de cenário com volume, luz e silhuetas distintas.
    g.clear();g.fillStyle(0x152b25,.28);g.fillEllipse(16,27,31,10);
    g.fillStyle(0x254d39,1);g.fillCircle(10,19,9);g.fillCircle(21,17,11);g.fillCircle(27,22,8);
    g.fillStyle(0x477c50,1);g.fillCircle(9,15,6);g.fillCircle(19,12,7);g.fillCircle(26,18,6);
    g.fillStyle(0x8eb66b,.8);g.fillCircle(15,10,3);g.fillCircle(24,14,2);
    g.generateTexture("bush",32,32);
    g.clear();g.fillStyle(0x17372a,.22);g.fillEllipse(16,28,13,4);
    g.lineStyle(2,0x39734b,1);g.lineBetween(16,27,16,12);g.lineBetween(16,22,8,16);g.lineBetween(16,22,24,15);
    g.fillStyle(0xf0c5d2,1);g.fillCircle(8,15,4);g.fillCircle(24,14,4);g.fillCircle(16,10,5);
    g.fillStyle(0xffe7a1,1);g.fillCircle(16,16,2.5);g.generateTexture("flower",32,32);
    g.clear();g.fillStyle(0x182b24,.25);g.fillEllipse(16,28,12,4);
    g.fillStyle(0xd7a27d,1);g.fillEllipse(16,20,9,8);g.fillStyle(0x9a594e,1);g.fillEllipse(16,15,10,7);
    g.fillStyle(0xf3d6a6,.9);g.fillEllipse(16,13,5,2);g.generateTexture("mushroom",32,32);
    g.clear();g.fillStyle(0x1a2533,.25);g.fillEllipse(16,29,12,4);
    g.fillStyle(0x574331,1);g.fillRoundedRect(12,8,8,19,3);g.fillStyle(0xb88a4d,1);g.fillRoundedRect(10,5,12,5,2);
    g.fillStyle(0xffc86e,.95);g.fillCircle(16,14,5);g.fillStyle(0xffedb2,.8);g.fillCircle(16,14,2);
    g.generateTexture("lantern",32,32);
    g.clear();g.fillStyle(0x273d39,.28);g.fillEllipse(16,28,16,5);
    g.fillStyle(0x777d72,1);g.fillRect(5,7,5,22);g.fillRect(22,7,5,22);
    g.fillStyle(0x9b9b83,1);g.fillRect(5,5,22,5);g.fillRect(9,9,14,3);
    g.fillStyle(0x485b55,1);g.fillRect(10,13,12,16);g.fillStyle(0x9ce9df,.55);g.fillRect(13,14,6,12);
    g.generateTexture("ruin-arch",32,32);
    g.destroy();
    // Sprites de monstros redesenhados em alta resolução, preservando as chaves de IA/servidor.
    const makeArt=(key,w,h,paint)=>{if(this.textures.exists(key))this.textures.remove(key);const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;const c=canvas.getContext("2d");paint(c,w,h);this.textures.addCanvas(key,canvas);};
    makeArt("slime-visual",80,64,(c)=>{
      c.fillStyle="rgba(9,22,19,.35)";c.beginPath();c.ellipse(40,57,28,5,0,0,Math.PI*2);c.fill();
      const grad=c.createRadialGradient(29,22,3,40,34,34);grad.addColorStop(0,"#d8f2a0");grad.addColorStop(.4,"#8fc45e");grad.addColorStop(1,"#426c48");
      c.fillStyle=grad;c.beginPath();c.moveTo(10,49);c.quadraticCurveTo(5,29,21,19);c.quadraticCurveTo(38,3,57,19);c.quadraticCurveTo(76,30,70,49);c.quadraticCurveTo(61,61,40,59);c.quadraticCurveTo(18,61,10,49);c.fill();
      c.strokeStyle="#31583b";c.lineWidth=3;c.stroke();
      c.fillStyle="rgba(239,255,197,.5)";c.beginPath();c.ellipse(29,22,9,5,-.5,0,Math.PI*2);c.fill();
      c.fillStyle="#f7f1d2";c.beginPath();c.ellipse(29,36,7,9,0,0,Math.PI*2);c.ellipse(51,36,7,9,0,0,Math.PI*2);c.fill();
      c.fillStyle="#243b30";c.beginPath();c.arc(31,38,3.2,0,Math.PI*2);c.arc(49,38,3.2,0,Math.PI*2);c.fill();
      c.fillStyle="#fff";c.beginPath();c.arc(32,36,1.2,0,Math.PI*2);c.arc(50,36,1.2,0,Math.PI*2);c.fill();
      c.strokeStyle="#36563c";c.lineWidth=2;c.beginPath();c.arc(40,43,5,.2,Math.PI-.2);c.stroke();
      c.fillStyle="#c3e78a";c.beginPath();c.arc(17,44,3,0,Math.PI*2);c.arc(63,45,2.5,0,Math.PI*2);c.fill();
    });
    makeArt("stone-sentinel-visual",88,96,(c)=>{
      c.fillStyle="rgba(5,12,14,.4)";c.beginPath();c.ellipse(44,88,31,6,0,0,Math.PI*2);c.fill();
      const stone=c.createLinearGradient(12,20,76,80);stone.addColorStop(0,"#b8c1b8");stone.addColorStop(.45,"#788982");stone.addColorStop(1,"#354b4b");
      c.fillStyle=stone;c.beginPath();c.moveTo(22,29);c.lineTo(13,42);c.lineTo(18,72);c.lineTo(30,82);c.lineTo(59,82);c.lineTo(72,69);c.lineTo(76,40);c.lineTo(64,26);c.closePath();c.fill();c.strokeStyle="#304543";c.lineWidth=4;c.stroke();
      c.fillStyle="#596d68";c.beginPath();c.moveTo(24,34);c.lineTo(31,20);c.lineTo(58,19);c.lineTo(67,35);c.lineTo(62,58);c.lineTo(26,58);c.closePath();c.fill();c.stroke();
      c.fillStyle="#87958a";c.beginPath();c.moveTo(31,22);c.lineTo(36,10);c.lineTo(45,18);c.lineTo(53,8);c.lineTo(61,25);c.closePath();c.fill();
      c.fillStyle="#243c40";c.beginPath();c.moveTo(29,34);c.lineTo(40,30);c.lineTo(39,44);c.lineTo(29,43);c.closePath();c.fill();c.beginPath();c.moveTo(49,30);c.lineTo(60,34);c.lineTo(60,43);c.lineTo(49,44);c.closePath();c.fill();
      c.shadowColor="#a9f4dd";c.shadowBlur=13;c.fillStyle="#a9f4dd";c.beginPath();c.ellipse(34,38,4,5,0,0,Math.PI*2);c.ellipse(55,38,4,5,0,0,Math.PI*2);c.fill();c.shadowBlur=0;
      c.fillStyle="#4b625e";c.beginPath();c.moveTo(22,56);c.lineTo(11,67);c.lineTo(17,81);c.lineTo(31,75);c.closePath();c.fill();c.beginPath();c.moveTo(65,55);c.lineTo(77,66);c.lineTo(70,81);c.lineTo(57,75);c.closePath();c.fill();
      c.fillStyle="#344744";c.fillRect(29,70,12,15);c.fillRect(48,70,12,15);c.fillStyle="#9ba99a";c.fillRect(27,81,17,7);c.fillRect(46,81,17,7);
      c.strokeStyle="rgba(221,239,214,.5)";c.lineWidth=2;c.beginPath();c.moveTo(21,48);c.lineTo(29,53);c.lineTo(25,64);c.moveTo(64,47);c.lineTo(57,55);c.stroke();
    });
    makeArt("rune-wisp-visual",80,88,(c)=>{
      c.fillStyle="rgba(23,90,99,.18)";c.beginPath();c.ellipse(40,74,24,8,0,0,Math.PI*2);c.fill();
      c.shadowColor="#64e6df";c.shadowBlur=22;c.fillStyle="rgba(70,203,198,.18)";c.beginPath();c.arc(40,42,31,0,Math.PI*2);c.fill();c.shadowBlur=0;
      c.fillStyle="#286d78";c.beginPath();c.moveTo(40,3);c.lineTo(68,34);c.lineTo(59,65);c.lineTo(40,80);c.lineTo(21,65);c.lineTo(12,34);c.closePath();c.fill();c.strokeStyle="#a1f4e5";c.lineWidth=3;c.stroke();
      const core=c.createRadialGradient(32,30,2,40,42,26);core.addColorStop(0,"#f4fff0");core.addColorStop(.35,"#a4f6dc");core.addColorStop(1,"#42aab2");
      c.fillStyle=core;c.beginPath();c.moveTo(40,14);c.quadraticCurveTo(62,23,57,48);c.quadraticCurveTo(53,67,40,70);c.quadraticCurveTo(27,67,23,48);c.quadraticCurveTo(18,23,40,14);c.fill();
      c.fillStyle="#17434c";c.beginPath();c.ellipse(32,42,3,5,0,0,Math.PI*2);c.ellipse(48,42,3,5,0,0,Math.PI*2);c.fill();
      c.fillStyle="#fff";c.beginPath();c.arc(33,40,1.3,0,Math.PI*2);c.arc(49,40,1.3,0,Math.PI*2);c.fill();
      c.strokeStyle="#e1fff0";c.lineWidth=2;c.beginPath();c.moveTo(40,4);c.lineTo(40,15);c.moveTo(15,31);c.lineTo(22,35);c.moveTo(65,31);c.lineTo(58,35);c.stroke();
      c.fillStyle="#b8fff0";[[15,19],[64,54],[20,63],[59,13]].forEach(([x,y])=>{c.beginPath();c.arc(x,y,2,0,Math.PI*2);c.fill();});
    });
    makeArt("elyndor-guardian-visual",144,160,(c)=>{
      c.fillStyle="rgba(3,13,17,.48)";c.beginPath();c.ellipse(72,148,47,8,0,0,Math.PI*2);c.fill();
      c.shadowColor="#63e2d1";c.shadowBlur=18;c.fillStyle="rgba(64,190,177,.16)";c.beginPath();c.arc(72,77,57,0,Math.PI*2);c.fill();c.shadowBlur=0;
      // Manto e armadura em placas: silhueta larga, ombreiras e pernas pesadas.
      const armor=c.createLinearGradient(24,45,119,138);armor.addColorStop(0,"#b5c6b6");armor.addColorStop(.38,"#6d8982");armor.addColorStop(1,"#263f45");
      c.fillStyle=armor;c.beginPath();c.moveTo(48,47);c.lineTo(25,61);c.lineTo(12,113);c.lineTo(39,132);c.lineTo(72,145);c.lineTo(105,132);c.lineTo(132,113);c.lineTo(119,61);c.lineTo(96,47);c.closePath();c.fill();c.strokeStyle="#1c3b40";c.lineWidth=5;c.stroke();
      c.fillStyle="#3d6263";c.beginPath();c.moveTo(42,63);c.lineTo(72,52);c.lineTo(102,63);c.lineTo(96,112);c.lineTo(72,130);c.lineTo(48,112);c.closePath();c.fill();c.stroke();
      c.fillStyle="#879d91";c.beginPath();c.moveTo(22,60);c.lineTo(8,43);c.lineTo(20,27);c.lineTo(48,43);c.lineTo(51,67);c.closePath();c.fill();c.stroke();
      c.fillStyle="#a7b8a8";c.beginPath();c.moveTo(122,60);c.lineTo(136,43);c.lineTo(124,27);c.lineTo(96,43);c.lineTo(93,67);c.closePath();c.fill();c.stroke();
      c.fillStyle="#607b76";c.beginPath();c.moveTo(45,20);c.lineTo(53,7);c.lineTo(63,16);c.lineTo(72,2);c.lineTo(82,16);c.lineTo(92,7);c.lineTo(99,22);c.lineTo(94,53);c.lineTo(72,66);c.lineTo(50,53);c.closePath();c.fill();c.stroke();
      c.fillStyle="#203c43";c.beginPath();c.moveTo(53,29);c.lineTo(72,22);c.lineTo(91,29);c.lineTo(87,48);c.lineTo(72,59);c.lineTo(57,48);c.closePath();c.fill();
      c.shadowColor="#ffb66b";c.shadowBlur=16;c.fillStyle="#ffcc83";c.beginPath();c.ellipse(62,39,5,3,0,0,Math.PI*2);c.ellipse(82,39,5,3,0,0,Math.PI*2);c.fill();c.shadowBlur=0;
      c.fillStyle="#d1e3cb";c.beginPath();c.moveTo(72,51);c.lineTo(82,73);c.lineTo(72,91);c.lineTo(62,73);c.closePath();c.fill();c.fillStyle="#67d8ca";c.beginPath();c.moveTo(72,56);c.lineTo(77,73);c.lineTo(72,83);c.lineTo(67,73);c.closePath();c.fill();
      c.fillStyle="#263c42";c.fillRect(43,111,23,30);c.fillRect(78,111,23,30);c.fillStyle="#879c91";c.fillRect(38,132,29,10);c.fillRect(77,132,29,10);
      c.strokeStyle="#b9d5c6";c.lineWidth=3;c.beginPath();c.moveTo(26,67);c.lineTo(38,85);c.lineTo(31,105);c.moveTo(118,67);c.lineTo(106,85);c.lineTo(113,105);c.stroke();
      c.fillStyle="#6ce2d4";c.beginPath();c.moveTo(72,92);c.lineTo(83,111);c.lineTo(72,126);c.lineTo(61,111);c.closePath();c.fill();
      c.strokeStyle="rgba(228,255,240,.55)";c.lineWidth=2;c.beginPath();c.moveTo(49,58);c.lineTo(39,92);c.moveTo(95,58);c.lineTo(105,92);c.stroke();
    });
  }
  drawGround(){
    const key="ground-"+this.mapId;
    if(this.activeGroundTextureKey&&this.activeGroundTextureKey!==key&&this.textures.exists(this.activeGroundTextureKey)){
      this.textures.remove(this.activeGroundTextureKey);
    }
    this.activeGroundTextureKey=key;
    if(!this.textures.exists(key)){
      const canvas=document.createElement("canvas");
      canvas.width=WORLD_W;canvas.height=WORLD_H;
      const ctx=canvas.getContext("2d",{alpha:false});
      const palettes={
        "aetheria-village":["#527b58","#587f5d","#4d7654","#5c825f"],
        "bosque-antigo":["#526b4c","#5b7352","#4b6447","#607856"],
        "ruinas-elyndor":["#626d6c","#697473","#586363","#707a78"]
      };
      const palette=palettes[this.mapId]||palettes["aetheria-village"];
      for(let y=0;y<MAP_H;y++)for(let x=0;x<MAP_W;x++){
        const n=(x*17+y*31+x*y*7)%4;
        const px=x*TILE,py=y*TILE;
        ctx.fillStyle=palette[n];ctx.fillRect(px,py,TILE,TILE);
        ctx.fillStyle="rgba(235,235,190,.045)";
        ctx.fillRect(px+2+(x%5),py+3+(y%4),8,2);
        ctx.fillStyle="rgba(20,40,28,.07)";
        ctx.fillRect(px,py+29,TILE,3);
      }
      const pathColor=this.mapId==="bosque-antigo"?"#8b8060":this.mapId==="ruinas-elyndor"?"#77766d":"#b4a078";
      ctx.fillStyle=pathColor;
      const horizontalStart=this.mapId==="aetheria-village"?7:this.mapId==="bosque-antigo"?3:4;
      const horizontalEnd=this.mapId==="aetheria-village"?65:this.mapId==="bosque-antigo"?69:68;
      const verticalStart=this.mapId==="aetheria-village"?8:this.mapId==="bosque-antigo"?7:6;
      const verticalEnd=this.mapId==="aetheria-village"?40:this.mapId==="bosque-antigo"?42:43;
      ctx.fillRect(horizontalStart*TILE,24*TILE,(horizontalEnd-horizontalStart)*TILE,TILE);
      ctx.fillRect(36*TILE,verticalStart*TILE,TILE,(verticalEnd-verticalStart)*TILE);
      if(this.mapId==="aetheria-village"){
        // Ruas secundárias organizam a vila em quadras residenciais e comerciais.
        const street=(x,y,w,h)=>{ctx.fillStyle="#a99572";ctx.fillRect(x*TILE,y*TILE,w*TILE,h*TILE);ctx.fillStyle="rgba(238,222,184,.45)";ctx.fillRect(x*TILE,y*TILE,w*TILE,3);ctx.fillStyle="rgba(74,67,52,.24)";ctx.fillRect(x*TILE,(y+h)*TILE-3,w*TILE,3);};
        street(5,13,62,2);street(5,29,62,2);street(5,35,25,1.5);street(42,35,25,1.5);
        // Travessas curtas conectam as quadras à avenida central.
        street(13,13,1,16);street(26,13,1,16);street(49,13,1,16);street(61,13,1,16);
        // Calçadas claras nas fachadas dão leitura de bairro construído.
        ctx.fillStyle="rgba(220,205,166,.72)";
        [[6,15,60,0.35],[6,27.7,60,0.35],[6,31,60,0.3],[6,12.7,60,0.3]].forEach(([x,y,w,h])=>ctx.fillRect(x*TILE,y*TILE,w*TILE,h*TILE));
      }
      if(this.mapId!=="bosque-antigo"){
        ctx.fillStyle=this.mapId==="ruinas-elyndor"?"#99917b":"#b4a078";
        ctx.fillRect(33*TILE,21*TILE,7*TILE,7*TILE);
      }
      // Manchas orgânicas, pedrinhas, folhas e trilhas secundárias quebram a repetição em grade.
      let seed=this.mapId==="bosque-antigo"?9137:this.mapId==="ruinas-elyndor"?4821:2719;
      const rand=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
      for(let i=0;i<950;i++){
        const x=rand()*WORLD_W,y=rand()*WORLD_H;
        const inMainPath=(y>23*TILE&&y<26*TILE)||(x>35*TILE&&x<38*TILE);
        if(inMainPath)continue;
        const radius=2+rand()*9;
        if(this.mapId==="ruinas-elyndor"){
          ctx.fillStyle=rand()>.5?"rgba(35,49,51,.15)":"rgba(190,183,148,.12)";
        }else if(this.mapId==="bosque-antigo"){
          ctx.fillStyle=rand()>.5?"rgba(17,39,26,.2)":"rgba(133,157,89,.13)";
        }else{
          ctx.fillStyle=rand()>.5?"rgba(34,65,42,.14)":"rgba(185,198,119,.13)";
        }
        ctx.beginPath();ctx.ellipse(x,y,radius*1.7,radius,rand()*Math.PI,0,Math.PI*2);ctx.fill();
      }
      // Textura granulada discreta para dar escala e quebrar a aparência chapada.
      for(let i=0;i<6200;i++){
        const x=rand()*WORLD_W,y=rand()*WORLD_H;
        ctx.fillStyle=this.mapId==="ruinas-elyndor"?"rgba(225,220,190,.10)":"rgba(232,237,190,.12)";
        ctx.fillRect(x,y,1+rand()*2,1+rand()*2);
      }
      // Vinheta suave nas bordas: profundidade sem esconder caminhos ou pontos de interesse.
      const vignette=ctx.createRadialGradient(WORLD_W*.5,WORLD_H*.48,Math.min(WORLD_W,WORLD_H)*.18,WORLD_W*.5,WORLD_H*.48,WORLD_W*.76);
      vignette.addColorStop(0,"rgba(8,18,24,0)");vignette.addColorStop(1,this.mapId==="aetheria-village"?"rgba(13,28,34,.24)":"rgba(7,17,24,.34)");
      ctx.fillStyle=vignette;ctx.fillRect(0,0,WORLD_W,WORLD_H);
      this.textures.addCanvas(key,canvas);
    }
    this.add.image(0,0,key).setOrigin(0).setDepth(-1000);
  }
  drawWorld(){
    this.obstacles=this.physics.add.staticGroup();
    this.drawGround();
    const villageProps=[[10,10,"tree"],[13,8,"tree"],[24,9,"tree"],[47,9,"tree"],[61,10,"tree"],[8,37,"tree"],[13,39,"tree"],[25,38,"tree"],[47,39,"tree"],[63,37,"tree"],[29,15,"rock"],[43,14,"rock"],[29,33,"rock"],[44,34,"rock"]];
    const forestProps=[[8,8,"tree"],[13,12,"tree"],[20,7,"tree"],[27,11,"tree"],[45,8,"tree"],[53,12,"tree"],[63,8,"tree"],[9,37,"tree"],[18,40,"tree"],[27,36,"tree"],[45,39,"tree"],[56,36,"tree"],[65,39,"tree"],[18,20,"rock"],[27,29,"rock"],[48,19,"rock"],[57,29,"rock"]];
    const ruinProps=[[9,10,"ruin-pillar"],[16,10,"ruin-wall"],[23,10,"ruin-pillar"],[49,10,"ruin-pillar"],[56,10,"ruin-wall"],[63,10,"ruin-pillar"],[9,38,"ruin-pillar"],[16,38,"ruin-wall"],[23,38,"ruin-pillar"],[49,38,"ruin-pillar"],[56,38,"ruin-wall"],[63,38,"ruin-pillar"],[20,18,"rock"],[52,18,"rock"],[20,31,"rock"],[52,31,"rock"],[30,17,"ruin-crystal"],[42,31,"ruin-crystal"],[34,8,"ruin-crystal"],[38,40,"ruin-crystal"],[36,10,"ruin-arch"],[36,37,"ruin-arch"]];
    const props=this.mapId==="bosque-antigo"?forestProps:this.mapId==="ruinas-elyndor"?ruinProps:villageProps;
    // Construções em camadas, desenhadas em alta resolução para combinar com o estilo do mundo.
    const buildingTexture=(key,kind)=>{
      if(this.textures.exists(key))return;
      const canvas=document.createElement("canvas");canvas.width=128;canvas.height=112;
      const c=canvas.getContext("2d");
      c.fillStyle="rgba(7,15,17,.28)";c.beginPath();c.ellipse(64,96,53,11,0,0,Math.PI*2);c.fill();
      const poly=(points,color)=>{c.fillStyle=color;c.beginPath();c.moveTo(points[0][0],points[0][1]);points.slice(1).forEach(p=>c.lineTo(p[0],p[1]));c.closePath();c.fill();};
      if(kind==="house"||kind==="inn"||kind==="smith"||kind==="hut"||kind==="shop"||kind==="bakery"||kind==="apothecary"||kind==="tailor"){
        const hut=kind==="hut",smith=kind==="smith",inn=kind==="inn",shop=["shop","bakery","apothecary","tailor"].includes(kind);
        const wall=hut?"#76664b":smith?"#916b4d":kind==="bakery"?"#c39b70":kind==="apothecary"?"#8e9a70":kind==="tailor"?"#9b7892":"#b58b63";
        const roof=inn?"#654451":smith?"#3f5054":hut?"#4c6048":kind==="bakery"?"#9b5941":kind==="apothecary"?"#496b57":kind==="tailor"?"#66527f":"#85483d";
        // Base de pedra e paredes com volumes separados para dar leitura de fachada.
        poly([[12,75],[64,55],[117,75],[64,103]],"#342f2a");
        poly([[17,48],[64,64],[64,101],[17,82]],wall);
        poly([[64,64],[111,47],[111,82],[64,101]],hut?"#65563f":smith?"#79583f":"#98704e");
        poly([[17,48],[64,30],[111,48],[64,66]],"#d0b184");
        // Telhado em duas águas com beiral e faixa de acabamento.
        poly([[7,48],[64,8],[122,46],[112,55],[64,25],[17,57]],roof);
        poly([[7,48],[64,25],[64,33],[12,56]],hut?"#394d39":smith?"#34454a":"#633b37");
        poly([[64,25],[122,46],[116,56],[64,33]],inn?"#533746":smith?"#2e3f45":hut?"#43543b":"#703d37");
        poly([[12,46],[64,11],[116,45],[106,49],[64,22],[22,52]],inn?"#c49a69":"#d2a878");
        // Tábuas, vigas e molduras da fachada.
        c.strokeStyle=hut?"#4f4936":"#654a35";c.lineWidth=3;
        c.beginPath();c.moveTo(19,53);c.lineTo(19,81);c.moveTo(63,67);c.lineTo(63,98);c.moveTo(108,51);c.lineTo(108,81);c.stroke();
        c.strokeStyle="rgba(245,220,174,.42)";c.lineWidth=1;
        c.beginPath();c.moveTo(22,58);c.lineTo(58,71);c.moveTo(69,71);c.lineTo(103,58);c.stroke();
        // Porta recuada com moldura, degrau e maçaneta.
        poly([[48,72],[64,66],[80,72],[80,100],[64,106],[48,100]],"#47362d");
        poly([[52,74],[64,70],[76,74],[76,99],[64,103],[52,99]],"#704a34");
        c.fillStyle="#d9b875";c.beginPath();c.arc(71,87,1.8,0,Math.PI*2);c.fill();
        poly([[46,72],[64,65],[82,72],[79,76],[64,70],[49,76]],"#d7b985");
        // Janelas com profundidade, vidro e travessas.
        [[27,62],[86,61]].forEach(([x,y])=>{
          c.fillStyle="#49372d";c.fillRect(x-2,y-2,17,18);
          c.fillStyle=smith?"#ffb45d":inn?"#f2c982":"#9bd1ca";c.fillRect(x,y,13,14);
          c.fillStyle="rgba(255,244,194,.45)";c.fillRect(x+2,y+2,3,9);
          c.strokeStyle="#dfc18c";c.lineWidth=2;c.strokeRect(x-1,y-1,15,16);
          c.beginPath();c.moveTo(x+6.5,y);c.lineTo(x+6.5,y+14);c.moveTo(x,y+7);c.lineTo(x+13,y+7);c.stroke();
        });
        // Chaminé, telhas e detalhes próprios de cada edifício.
        poly([[83,19],[96,13],[96,35],[83,40]],"#665347");
        c.fillStyle=roof;c.fillRect(80,16,20,5);
        c.strokeStyle="rgba(255,220,180,.28)";c.lineWidth=1;
        for(let row=0;row<3;row++){c.beginPath();c.moveTo(24+row*7,39+row*4);c.lineTo(63,16+row*4);c.lineTo(105-row*4,42+row*3);c.stroke();}
        if(inn){c.fillStyle="#d9b56f";c.fillRect(78,43,28,10);c.fillStyle="#4b392e";c.font="bold 8px Georgia";c.textAlign="center";c.fillText("TAVERNA",92,51);}
        if(smith){c.fillStyle="#d6a45d";c.fillRect(82,48,22,5);c.fillStyle="#ff9e4f";c.beginPath();c.arc(93,58,5,0,Math.PI*2);c.fill();}
        if(shop){const sign=kind==="bakery"?"PÃO":kind==="apothecary"?"ERVAS":kind==="tailor"?"ATELIÊ":"MERCADO";c.fillStyle=kind==="apothecary"?"#d7e5b4":kind==="tailor"?"#e6c5e2":"#f0d18a";c.fillRect(76,42,35,13);c.strokeStyle="#604a37";c.lineWidth=2;c.strokeRect(76,42,35,13);c.fillStyle="#46372d";c.font="bold 8px Georgia";c.textAlign="center";c.fillText(sign,93.5,51);c.fillStyle=kind==="bakery"?"#e9b66f":kind==="apothecary"?"#9fcf8a":kind==="tailor"?"#c89bc7":"#e0b65f";c.fillRect(83,59,20,3);}
        if(hut){c.fillStyle="#b7c88a";c.beginPath();c.arc(64,28,5,Math.PI,0);c.fill();}
      }else if(kind==="shrine"){
        poly([[13,86],[64,66],[116,86],[64,106]],"#343e3a");
        poly([[23,54],[40,42],[40,91],[23,98]],"#596d5b");poly([[88,42],[105,54],[105,98],[88,91]],"#40564b");
        poly([[15,51],[64,24],[113,51],[64,73]],"#8b9a76");
        poly([[24,51],[64,30],[104,51],[64,66]],"#3d5b50");
        c.fillStyle="#9ce4cb";c.shadowColor="#8bf3d5";c.shadowBlur=13;c.beginPath();c.moveTo(64,36);c.lineTo(76,60);c.lineTo(64,70);c.lineTo(52,60);c.closePath();c.fill();c.shadowBlur=0;
        c.fillStyle="#d4cba0";c.fillRect(60,72,8,23);
      }else if(kind==="ruin"){
        poly([[12,91],[64,70],[116,91],[64,108]],"#303b3a");
        poly([[18,35],[34,30],[34,91],[18,97]],"#777d70");poly([[94,30],[110,35],[110,97],[94,91]],"#626e68");
        poly([[10,37],[64,11],[118,37],[108,44],[64,24],[20,45]],"#858b7e");
        poly([[25,47],[40,42],[40,89],[25,95]],"#454e49");poly([[88,42],[103,47],[103,95],[88,89]],"#454e49");
        c.fillStyle="#1d3435";c.fillRect(45,54,38,42);
        c.fillStyle="#75c9bc";c.globalAlpha=.65;c.beginPath();c.moveTo(64,53);c.lineTo(74,76);c.lineTo(64,91);c.lineTo(54,76);c.closePath();c.fill();c.globalAlpha=1;
        c.fillStyle="#b6b49a";c.fillRect(13,34,20,7);c.fillRect(91,34,22,7);
        c.strokeStyle="#a7ad9c";c.lineWidth=3;c.beginPath();c.moveTo(22,30);c.lineTo(28,20);c.lineTo(34,27);c.stroke();
      }else if(kind==="tower"){
        poly([[31,40],[64,25],[97,40],[97,91],[64,106],[31,91]],"#4b5550");
        poly([[31,40],[64,53],[64,106],[31,91]],"#777d70");poly([[64,53],[97,40],[97,91],[64,106]],"#59665e");
        poly([[24,40],[64,13],[104,40],[96,48],[64,28],[32,48]],"#777f73");
        c.fillStyle="#273b3a";c.fillRect(53,61,22,29);c.fillStyle="#8bd9ce";c.fillRect(59,65,10,15);
      }
      if(["house","inn","smith","hut","shop","bakery","apothecary","tailor"].includes(kind)){
        // Redesenho da fachada: volumes mais legíveis, telhas individuais e madeira envelhecida.
        c.clearRect(0,0,128,112);
        c.fillStyle="rgba(9,16,15,.34)";c.beginPath();c.ellipse(64,99,55,10,0,0,Math.PI*2);c.fill();
        const wallGrad=c.createLinearGradient(0,48,0,101);wallGrad.addColorStop(0,kind==="hut"?"#9b8866":"#d0aa79");wallGrad.addColorStop(.55,wall);wallGrad.addColorStop(1,"#624c3a");
        c.fillStyle="#4b4034";c.beginPath();c.moveTo(17,48);c.lineTo(64,34);c.lineTo(111,48);c.lineTo(111,91);c.lineTo(64,108);c.lineTo(17,91);c.closePath();c.fill();
        c.fillStyle=wallGrad;c.beginPath();c.moveTo(20,49);c.lineTo(64,35);c.lineTo(64,101);c.lineTo(20,86);c.closePath();c.fill();
        c.fillStyle="#9b7654";c.beginPath();c.moveTo(64,35);c.lineTo(108,49);c.lineTo(108,86);c.lineTo(64,101);c.closePath();c.fill();
        c.fillStyle="rgba(255,230,184,.18)";c.beginPath();c.moveTo(23,52);c.lineTo(61,40);c.lineTo(61,46);c.lineTo(23,59);c.closePath();c.fill();
        // Telhado alto, com beirais grossos e fileiras de telhas.
        const roofGrad=c.createLinearGradient(0,8,0,57);roofGrad.addColorStop(0,"#a96c4c");roofGrad.addColorStop(.45,roof);roofGrad.addColorStop(1,"#382f32");
        c.fillStyle="#332c2b";c.beginPath();c.moveTo(5,48);c.lineTo(63,5);c.lineTo(124,47);c.lineTo(116,59);c.lineTo(64,28);c.lineTo(13,59);c.closePath();c.fill();
        c.fillStyle=roofGrad;c.beginPath();c.moveTo(8,44);c.lineTo(63,8);c.lineTo(120,44);c.lineTo(112,51);c.lineTo(64,23);c.lineTo(16,52);c.closePath();c.fill();
        c.strokeStyle="rgba(255,210,158,.35)";c.lineWidth=1.4;
        for(let row=0;row<4;row++){const yy=17+row*7;c.beginPath();c.moveTo(25-row*3,yy+17);c.lineTo(63,yy-7);c.lineTo(101+row*3,yy+17);c.stroke();}
        c.strokeStyle="rgba(40,28,28,.38)";c.lineWidth=1;
        for(let row=0;row<3;row++){c.beginPath();c.moveTo(37-row*3,17+row*7);c.lineTo(37-row*3,24+row*7);c.moveTo(87+row*3,17+row*7);c.lineTo(87+row*3,24+row*7);c.stroke();}
        // Vigas de sustentação e molduras claras.
        c.strokeStyle="#4a382d";c.lineWidth=4;c.beginPath();c.moveTo(20,50);c.lineTo(20,88);c.moveTo(64,39);c.lineTo(64,102);c.moveTo(108,51);c.lineTo(108,87);c.stroke();
        c.strokeStyle="#d5b98b";c.lineWidth=1.5;c.beginPath();c.moveTo(23,53);c.lineTo(60,66);c.moveTo(68,66);c.lineTo(104,53);c.stroke();
        // Porta de madeira com arco, tábuas e ferragens.
        c.fillStyle="#3b3029";c.beginPath();c.roundRect(49,68,30,39,4);c.fill();
        const doorGrad=c.createLinearGradient(49,70,79,105);doorGrad.addColorStop(0,"#93613e");doorGrad.addColorStop(1,"#49352c");c.fillStyle=doorGrad;c.fillRect(52,72,24,33);
        c.strokeStyle="#c39b68";c.lineWidth=2;c.strokeRect(51,70,26,36);
        c.strokeStyle="rgba(36,25,20,.65)";c.lineWidth=1;c.beginPath();c.moveTo(60,73);c.lineTo(60,104);c.moveTo(68,73);c.lineTo(68,104);c.stroke();
        c.fillStyle="#f1cc78";c.beginPath();c.arc(71,89,2,0,Math.PI*2);c.fill();
        c.fillStyle="#d5b58a";c.beginPath();c.moveTo(46,70);c.lineTo(64,62);c.lineTo(82,70);c.lineTo(79,74);c.lineTo(64,68);c.lineTo(49,74);c.closePath();c.fill();
        // Janelas profundas, com persianas e reflexo.
        [[26,60],[84,60]].forEach(([x,y],i)=>{
          c.fillStyle="#49372b";c.fillRect(x-3,y-3,19,21);c.fillStyle=smith?"#ffb45d":inn?"#f4d08a":kind==="apothecary"?"#a8d7a3":"#8dcbd1";c.fillRect(x,y,13,15);
          c.fillStyle="rgba(255,255,230,.5)";c.fillRect(x+2,y+2,3,10);c.fillStyle="rgba(30,43,39,.35)";c.fillRect(x+7,y+1,5,13);
          c.strokeStyle="#e0c394";c.lineWidth=2;c.strokeRect(x-1,y-1,15,17);c.beginPath();c.moveTo(x+6.5,y);c.lineTo(x+6.5,y+15);c.moveTo(x,y+7);c.lineTo(x+13,y+7);c.stroke();
          c.fillStyle="#725039";c.fillRect(x-5,y-1,3,18);c.fillRect(x+15,y-1,3,18);
        });
        // Chaminé, fumaça e letreiro próprio das lojas.
        c.fillStyle="#55463b";c.fillRect(87,14,11,24);c.fillStyle="#b38c65";c.fillRect(84,12,17,5);c.fillStyle="rgba(225,224,203,.18)";c.beginPath();c.arc(94,8,4,0,Math.PI*2);c.arc(99,4,3,0,Math.PI*2);c.fill();
        if(shop){const sign=kind==="bakery"?"PADARIA":kind==="apothecary"?"ERVAS":kind==="tailor"?"ATELIÊ":"MERCADO";c.fillStyle="#44352c";c.fillRect(76,43,39,16);c.fillStyle=kind==="apothecary"?"#dce9b5":kind==="tailor"?"#e6c5e2":"#f0d18a";c.fillRect(78,44,35,12);c.strokeStyle="#5a4434";c.lineWidth=1.5;c.strokeRect(78,44,35,12);c.fillStyle="#3e342c";c.font="bold 7px Georgia";c.textAlign="center";c.fillText(sign,95.5,52.5);}
        if(inn){c.fillStyle="#4b352d";c.fillRect(77,43,37,15);c.fillStyle="#e5c47d";c.fillRect(79,44,33,11);c.fillStyle="#4b392e";c.font="bold 7px Georgia";c.textAlign="center";c.fillText("TAVERNA",95,52);}
        if(smith){c.fillStyle="#433a34";c.fillRect(82,48,25,9);c.fillStyle="#ffb15b";c.fillRect(85,51,19,4);c.shadowColor="#ff9e4f";c.shadowBlur=7;c.fillStyle="#ff9e4f";c.beginPath();c.arc(95,63,5,0,Math.PI*2);c.fill();c.shadowBlur=0;}
        if(hut){c.fillStyle="#b7c88a";c.beginPath();c.arc(64,31,5,Math.PI,0);c.fill();}
        c.fillStyle="rgba(255,224,174,.22)";c.fillRect(21,88,41,2);
      }
      c.strokeStyle="rgba(255,239,196,.2)";c.lineWidth=2;c.beginPath();c.moveTo(19,44);c.lineTo(64,17);c.lineTo(108,44);c.stroke();
      this.textures.addCanvas(key,canvas);
    };
    const buildingSets=this.mapId==="aetheria-village"?[
      [15,17,"aetheria-home","house"],[20,17,"aetheria-inn","inn"],[52,32,"aetheria-smith","smith"],[57,32,"aetheria-home2","house"],
      [10,31,"aetheria-cottage-west","apothecary"],[24,31,"aetheria-cottage-north","bakery"],[49,16,"aetheria-market-house","shop"],[62,17,"aetheria-guard-post","smith"],[62,31,"aetheria-cottage-east","house"],
      [8,17,"aetheria-west-home","house"],[28,17,"aetheria-north-home","house"],[43,17,"aetheria-east-home","tailor"],[8,38,"aetheria-farmhouse","house"],[27,38,"aetheria-south-inn","inn"],[44,38,"aetheria-south-home","house"],[65,38,"aetheria-east-cottage","house"],
      [15,10,"aetheria-north-row-home","house"],[25,10,"aetheria-north-row-cottage","house"],[48,10,"aetheria-east-row-home","house"],[58,10,"aetheria-east-row-cottage","house"],[15,31,"aetheria-west-row-home","house"],[39,31,"aetheria-central-home","house"],[57,38,"aetheria-south-east-home","house"]
    ]:this.mapId==="bosque-antigo"?[
      [35,10,"forest-hut","hut"],[57,31,"forest-shrine","shrine"],
      [10,17,"forest-watch-hut","hut"],[63,14,"forest-herbalist-hut","hut"],[10,35,"forest-ranger-cabin","hut"],[31,38,"forest-old-shrine","shrine"],[64,39,"forest-woodcutter-hut","hut"],
      [8,8,"forest-ruin-hut-west","hut"],[22,8,"forest-gatherer-hut","hut"],[49,8,"forest-hidden-cabin","hut"],[8,27,"forest-moss-cabin","hut"],[25,42,"forest-elder-hut","hut"],[48,42,"forest-watch-cabin","hut"],[66,25,"forest-hermit-hut","hut"]
    ]:[
      [15,20,"elyndor-hall","ruin"],[57,20,"elyndor-tower","tower"],[15,32,"elyndor-tower2","tower"],[57,32,"elyndor-hall2","ruin"],
      [9,8,"elyndor-outer-sanctum","ruin"],[63,8,"elyndor-watchtower","tower"],[9,40,"elyndor-archive","ruin"],[63,40,"elyndor-broken-tower","tower"],
      [29,8,"elyndor-north-gate","ruin"],[44,8,"elyndor-north-spire","tower"],[8,27,"elyndor-west-crypt","ruin"],[29,40,"elyndor-south-crypt","ruin"],[44,40,"elyndor-south-spire","tower"],[66,27,"elyndor-east-gate","ruin"]
    ];
    buildingSets.forEach(([tx,ty,key,kind])=>buildingTexture(key,kind));
    buildingSets.forEach(([tx,ty,key,kind])=>{
      const x=tx*TILE+16,y=ty*TILE+16;
      const building=this.add.image(x,y,key).setOrigin(.5,.72).setDepth(y+34);
      building.setScale(kind==="tower"?.98:kind==="ruin"?1.12:1.02);
      building.setData("structure",kind);
      this.obstacles.add(building);
      const base=this.add.ellipse(x,y+19,kind==="tower"?94:108,19,0x10191b,.23).setDepth(y-2);
      building.setData("shadow",base);
    });
    props.forEach(([x,y,key])=>{
      const px=x*TILE+16,py=y*TILE+16;
      this.add.ellipse(px+3,py+12,key==="tree"?35:27,key==="tree"?12:8,0x101b20,.22).setDepth(py-2);
      const obj=this.add.image(px,py,key).setDepth(py+20);
      if(key==="tree"){obj.setScale(1.28);const trunk=this.add.rectangle(px,py+24,9,12,0x4c3828).setDepth(py+1);this.obstacles.add(trunk);obj.setDepth(py+42);}
      else if(["house","rock","ruin-wall","ruin-pillar","ruin-crystal"].includes(key))this.obstacles.add(obj);
    });
    // Pontos de vida: arbustos, flores, cogumelos e lanternas variam a silhueta do cenário.
    let decorSeed=this.mapId==="bosque-antigo"?771:this.mapId==="ruinas-elyndor"?338:119;
    const decorRand=()=>{decorSeed=(decorSeed*48271)%2147483647;return(decorSeed-1)/2147483646;};
    for(let i=0;i<105;i++){
      const tx=3+Math.floor(decorRand()*(MAP_W-6)),ty=4+Math.floor(decorRand()*(MAP_H-8));
      if((ty>=22&&ty<=26)||(tx>=34&&tx<=38))continue;
      const px=tx*TILE+8+decorRand()*16,py=ty*TILE+8+decorRand()*16;
      const roll=decorRand();
      const key=this.mapId==="ruinas-elyndor"?(roll<.58?"rock":roll<.83?"ruin-crystal":"mushroom"):(this.mapId==="bosque-antigo"?(roll<.45?"bush":roll<.78?"mushroom":"flower"):(roll<.48?"bush":roll<.83?"flower":"mushroom"));
      const scale=key==="ruin-crystal"?.35:key==="rock"?.48:.55+decorRand()*.25;
      const detail=this.add.image(px,py,key).setScale(scale).setAlpha(key==="flower"?.88:.95).setDepth(py+8);
      if(key==="ruin-crystal")detail.setTint(0x8edbd1);
    }
    // Pequenos pontos de luz orientam o olhar e criam atmosfera.
    const lanternSpots=this.mapId==="ruinas-elyndor"?[[18,19],[54,29],[36,8]]:this.mapId==="bosque-antigo"?[[14,25],[58,23]]:[[18,24],[54,24],[36,15],[36,33]];
    lanternSpots.forEach(([tx,ty])=>{
      const x=tx*TILE+16,y=ty*TILE+16;
      const glow=this.add.circle(x,y,34,this.mapId==="ruinas-elyndor"?0x79d7ca:0xffc56e,.075).setDepth(y+2);
      const lamp=this.add.image(x,y,"lantern").setScale(.8).setDepth(y+20);
      this.tweens.add({targets:glow,alpha:{from:.045,to:.14},scale:{from:.85,to:1.18},duration:1800+Math.random()*700,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
      lamp.setTint(this.mapId==="ruinas-elyndor"?0x9de6d9:0xffd28a);
    });
    // Névoa baixa em faixas translúcidas, mais presente nas regiões antigas.
    if(this.mapId!=="aetheria-village"){
      for(let i=0;i<7;i++){
        const x=(8+i*9)*TILE,y=(14+(i%3)*8)*TILE;
        const mist=this.add.ellipse(x,y,210,54,this.mapId==="bosque-antigo"?0xc8d7b2:0x9fd8d0,.045).setDepth(y+3);
        this.tweens.add({targets:mist,x:x+(i%2?95:-95),alpha:{from:.025,to:.065},duration:9000+i*800,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
      }
    }
    this.obstacles.refresh();
    this.add.graphics().lineStyle(8,0x2d4b37,.9).strokeRect(2,2,WORLD_W-4,WORLD_H-4).setDepth(WORLD_H+10);
    if(this.mapId==="aetheria-village"){const arenaX=31*TILE,arenaY=35*TILE,arenaW=12*TILE,arenaH=9*TILE;const arena=this.add.graphics().setDepth(4);arena.fillStyle(0x294b68,.34).fillRect(arenaX,arenaY,arenaW,arenaH);arena.lineStyle(5,0xa7d5e8,.95).strokeRect(arenaX,arenaY,arenaW,arenaH);this.add.text(arenaX+arenaW/2,arenaY+18,"ARENA DE AETHERIA",{fontFamily:"Georgia,serif",fontSize:"16px",color:"#e2f4ff",stroke:"#17334a",strokeThickness:5,letterSpacing:2}).setOrigin(.5).setDepth(8);}
    else if(this.mapId==="bosque-antigo"){const clearing=this.add.graphics().setDepth(4);clearing.fillStyle(0x293d2d,.42).fillEllipse(36*TILE+16,24*TILE+16,420,300);this.add.text(36*TILE+16,14*TILE,"BOSQUE ANTIGO",{fontFamily:"Georgia,serif",fontSize:"18px",color:"#e0e8c3",stroke:"#263523",strokeThickness:5,letterSpacing:2}).setOrigin(.5).setDepth(8);}
    else{const plaza=this.add.graphics().setDepth(4);plaza.fillStyle(0x3c4a4b,.5).fillCircle(36*TILE+16,24*TILE+16,190);plaza.lineStyle(5,0x9b9a82,.8).strokeCircle(36*TILE+16,24*TILE+16,155);this.add.text(36*TILE+16,18*TILE,"SANTUÁRIO ESQUECIDO",{fontFamily:"Georgia,serif",fontSize:"18px",color:"#d7d3b8",stroke:"#303b3b",strokeThickness:5,letterSpacing:2}).setOrigin(.5).setDepth(8);}
  }
  setupTouchControls(){
    this.touchAxisX=0;this.touchAxisY=0;this.touchRunning=false;this.touchAttackRequested=false;this.touchInteractRequested=false;
    const pad=document.getElementById("virtual-joystick"),knob=document.getElementById("joystick-knob");
    const attack=document.getElementById("touch-attack"),interact=document.getElementById("touch-interact"),run=document.getElementById("touch-run"),bag=document.getElementById("touch-bag");
    if(!pad||!knob)return;
    const resetStick=()=>{this.touchAxisX=0;this.touchAxisY=0;pad.classList.remove("is-active");knob.style.transform="translate(-50%,-50%)";};
    const moveStick=(event)=>{
      const rect=pad.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
      const max=rect.width*.31,dx=event.clientX-cx,dy=event.clientY-cy,len=Math.hypot(dx,dy)||1,scale=Math.min(1,max/len);
      const x=dx*scale,y=dy*scale;this.touchAxisX=x/max;this.touchAxisY=y/max;
      knob.style.transform="translate(calc(-50% + "+x+"px),calc(-50% + "+y+"px))";pad.classList.add("is-active");
    };
    const onStart=(event)=>{event.preventDefault();pad.setPointerCapture?.(event.pointerId);moveStick(event);};
    const onMove=(event)=>{if(pad.hasPointerCapture?.(event.pointerId))moveStick(event);};
    const onEnd=(event)=>{if(pad.hasPointerCapture?.(event.pointerId))pad.releasePointerCapture(event.pointerId);resetStick();};
    pad.addEventListener("pointerdown",onStart);pad.addEventListener("pointermove",onMove);pad.addEventListener("pointerup",onEnd);pad.addEventListener("pointercancel",onEnd);pad.addEventListener("lostpointercapture",resetStick);
    const press=(element,callback)=>{if(!element)return;const handler=(event)=>{event.preventDefault();callback();};element.addEventListener("pointerdown",handler);this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>element.removeEventListener("pointerdown",handler));};
    press(attack,()=>{this.touchAttackRequested=true;});press(interact,()=>{this.touchInteractRequested=true;});press(bag,()=>window.AetheriaBackend?.openInventory?.());
    if(run){const start=event=>{event.preventDefault();this.touchRunning=true;run.classList.add("is-active");};const stop=()=>{this.touchRunning=false;run.classList.remove("is-active");};run.addEventListener("pointerdown",start);run.addEventListener("pointerup",stop);run.addEventListener("pointercancel",stop);run.addEventListener("lostpointercapture",stop);this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{run.removeEventListener("pointerdown",start);run.removeEventListener("pointerup",stop);run.removeEventListener("pointercancel",stop);run.removeEventListener("lostpointercapture",stop);});}
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{pad.removeEventListener("pointerdown",onStart);pad.removeEventListener("pointermove",onMove);pad.removeEventListener("pointerup",onEnd);pad.removeEventListener("pointercancel",onEnd);pad.removeEventListener("lostpointercapture",resetStick);document.removeEventListener("visibilitychange",onVisibilityChange);resetStick();});
    const onVisibilityChange=()=>{if(document.hidden){resetStick();this.touchRunning=false;this.touchAttackRequested=false;this.touchInteractRequested=false;}};
    document.addEventListener("visibilitychange",onVisibilityChange);
  }
  createPlayer(appearance){this.playerAppearance=window.AetheriaAvatar?.sanitize?.(appearance)||appearance||window.AetheriaAvatar?.defaults;const texture=this.getAvatarTexture(this.playerAppearance);this.player=this.physics.add.sprite(36*TILE+16,24*TILE+16,texture,0);this.player.setDisplaySize(32,40).setDepth(this.player.y+30).setCollideWorldBounds(true);this.player.body.setSize(17,17).setOffset(7,19);this.player.speed=145;this.player.play(texture+"-idle");this.playerVisualKey=texture;}
 
  createVillagers(){
    this.villagers=this.physics.add.group({allowGravity:false});
    const characters=this.mapId==="ruinas-elyndor"?[
      {x:32,y:20,name:"Selene",role:"Arqueóloga de Elyndor",questKey:"rune_research",dialogue:"Você chegou ao coração das Ruínas de Elyndor. Sou Selene, e estudo os símbolos que ainda brilham nestas pedras.\n\nPreciso que investigue três cristais rúnicos espalhados pela região. Aproxime-se deles e pressione E para registrar cada fragmento.\n\nTraga os registros para que eu possa decifrar a memória da cidade.",look:{skin:"#e8b99e",hair:"#392d43",hairStyle:"long",outfit:"#527f91",pants:"#34465c",shoes:"#493c48",eyes:"#4a8a91",accessory:"headband"}},
      {x:40,y:28,name:"Kael",role:"Explorador das Ruínas",questKey:"ruins_clearance",dialogue:"As Sentinelas de Pedra e as Fagulhas Rúnicas estão impedindo a exploração segura das ruínas.\n\nDerrote três criaturas desta região para reduzir a ameaça. O progresso será registrado quando o servidor confirmar cada vitória.\n\nO Guardião no centro da praça continua sendo o maior perigo.",look:{skin:"#c88e6c",hair:"#252b39",hairStyle:"short",outfit:"#a66a4d",pants:"#35445a",shoes:"#3c3540",eyes:"#3c5d6c",accessory:"none"}}
    ]:this.mapId==="bosque-antigo"?[
      {x:39,y:22,name:"Eldrin",role:"Guardião do Bosque",dialogue:"Poucos viajantes encontram o caminho até aqui.\n\nO Bosque Antigo guarda trilhas esquecidas e criaturas mais resistentes. Explore com cuidado e volte à vila pelo portal ao oeste.",look:{skin:"#9a684f",hair:"#d1c18d",hairStyle:"long",outfit:"#55734a",pants:"#4b5540",shoes:"#493b2d",eyes:"#668c75",accessory:"headband"}}
    ]:[
      {x:33,y:22,name:"Mira",role:"Guia de Aetheria",questKey:"slime_hunt",dialogue:"Bem-vindo à Vila de Aetheria!\n\nOs Lodos da Floresta estão se aproximando das estradas. Você pode ajudar a vila derrotando três deles?\n\nAceite a missão para registrar seu progresso e receber uma recompensa.",look:{skin:"#f0c5a2",hair:"#6b3d5a",hairStyle:"curly",outfit:"#547fc2",pants:"#354b70",shoes:"#59445a",eyes:"#557caa",accessory:"headband"}},
      {x:40,y:26,name:"Ferreiro",role:"Mestre das ferramentas",questKey:"herb_gathering",dialogue:"Saudações, aventureiro! Estou precisando de ervas silvestres para preparar suprimentos.\n\nEncontre e recolha três ervas espalhadas pela vila. Elas ficam marcadas no chão.\n\nAceite a tarefa para começar.",look:{skin:"#bd8568",hair:"#4b3028",hairStyle:"short",outfit:"#b56b4d",pants:"#4c4652",shoes:"#44352d",eyes:"#604c3d",accessory:"glasses"}},
      {x:31,y:27,name:"Guarda",role:"Sentinela da vila",dialogue:"Atenção, aventureiro! A vila é uma zona segura.\n\nOs duelos entre jogadores são permitidos somente dentro da Arena de Aetheria, ao sul. Fique atento aos seus arredores e mantenha sua vida em dia.",look:{skin:"#d9a47e",hair:"#342b2a",hairStyle:"short",outfit:"#54735f",pants:"#34443e",shoes:"#3b342e",eyes:"#405d53",accessory:"crown"}}
    ];
    characters.forEach((data,index)=>{
      const appearance=window.AetheriaAvatar?.sanitize?.(data.look)||window.AetheriaAvatar?.defaults;
      const texture=this.getAvatarTexture(appearance);
      const npc=this.villagers.create(data.x*TILE+16,data.y*TILE+16,texture,0);
      npc.setDisplaySize(32,40).setDepth(npc.y+30).setCollideWorldBounds(true);
      npc.body.setSize(17,17).setOffset(7,19);
      npc.setPushable(false);
      npc.npcData=data;npc.homeX=npc.x;npc.homeY=npc.y;
      npc.wanderRadius=this.mapId==="bosque-antigo"?82:64;
      npc.wanderSpeed=20+(index%3)*2;
      npc.wanderTarget=null;npc.nextWanderAt=this.time.now+900+index*650;
      npc.lastWanderCheck=this.time.now;npc.lastWanderX=npc.x;npc.lastWanderY=npc.y;
      npc.appearanceKey=texture;
      npc.play(texture+"-idle");
      npc.nameLabel=this.add.text(npc.x,npc.y-29,data.name,{
        fontFamily:"Georgia,serif",fontSize:"11px",fontStyle:"bold",color:"#fff0c7",
        stroke:"#26352b",strokeThickness:4,shadow:{offsetX:0,offsetY:2,color:"#111b20",blur:4,fill:true}
      }).setOrigin(.5).setDepth(npc.y+50);
      npc.interactionHint=this.add.text(npc.x,npc.y-46,"E · conversar",{
        fontFamily:"Arial",fontSize:"9px",fontStyle:"bold",color:"#d7f2b0",
        stroke:"#26352b",strokeThickness:4
      }).setOrigin(.5).setDepth(npc.y+51).setVisible(false);
      npc.marker=this.add.circle(npc.x,npc.y-28,2.2,0xffd77d,.9).setDepth(npc.y+49);
    });
  }
  updateVillagers(time){
    if(!this.villagers)return;
    this.villagers.getChildren().forEach((npc)=>{
      if(!npc.active)return;
      if(this.dialogueOpen){npc.setVelocity(0,0);}
      else{
        const distanceFromHome=Phaser.Math.Distance.Between(npc.x,npc.y,npc.homeX,npc.homeY);
        if(!npc.wanderTarget&&time>=npc.nextWanderAt){
          const angle=Math.random()*Math.PI*2;
          const radius=18+Math.random()*Math.max(18,npc.wanderRadius-18);
          const tx=npc.homeX+Math.cos(angle)*radius,ty=npc.homeY+Math.sin(angle)*radius;
          npc.wanderTarget={x:Phaser.Math.Clamp(tx,48,WORLD_W-48),y:Phaser.Math.Clamp(ty,48,WORLD_H-48)};
        }
        if(npc.wanderTarget){
          const dx=npc.wanderTarget.x-npc.x,dy=npc.wanderTarget.y-npc.y,dist=Math.hypot(dx,dy);
          if(dist<7||distanceFromHome>npc.wanderRadius+22){
            npc.wanderTarget=null;npc.setVelocity(0,0);npc.nextWanderAt=time+1700+Math.random()*2600;
          }else{
            npc.setVelocity(dx/dist*npc.wanderSpeed,dy/dist*npc.wanderSpeed);
            if(npc.body.blocked.none===false||time-npc.lastWanderCheck>1300){
              const moved=Phaser.Math.Distance.Between(npc.x,npc.y,npc.lastWanderX,npc.lastWanderY);
              if(time-npc.lastWanderCheck>1200&&moved<5)npc.wanderTarget=null;
              npc.lastWanderCheck=time;npc.lastWanderX=npc.x;npc.lastWanderY=npc.y;
            }
          }
        }else npc.setVelocity(0,0);
      }
      const moving=Math.hypot(npc.body.velocity.x,npc.body.velocity.y)>2;
      const anim=moving?npc.appearanceKey+"-walk":npc.appearanceKey+"-idle";
      if(npc.anims.currentAnim?.key!==anim)npc.play(anim,true);
      if(Math.abs(npc.body.velocity.x)>1)npc.setFlipX(npc.body.velocity.x<0);
      npc.setDepth(npc.y+30);
      npc.nameLabel.setPosition(npc.x,npc.y-29).setDepth(npc.y+50);
      npc.interactionHint.setPosition(npc.x,npc.y-46).setDepth(npc.y+51);
      npc.marker.setPosition(npc.x,npc.y-28).setDepth(npc.y+49);
    });
  }

  createHerbNodes(){
    const nodes=this.mapId!=="aetheria-village"?[]:[
      {key:"herb_01",x:27,y:19},
      {key:"herb_02",x:45,y:20},
      {key:"herb_03",x:25,y:32}
    ];
    this.herbNodes=nodes.map((data)=>{
      const x=data.x*TILE+16,y=data.y*TILE+16;
      const sprite=this.add.image(x,y,"herb").setDepth(y+22);
      const label=this.add.text(x,y-20,"Erva silvestre",{
        fontFamily:"Arial",fontSize:"9px",color:"#e0f0b5",
        stroke:"#263523",strokeThickness:3
      }).setOrigin(.5).setDepth(y+50).setVisible(false);
      const hint=this.add.text(x,y-34,"E · coletar",{
        fontFamily:"Arial",fontSize:"9px",color:"#fff0b0",
        stroke:"#263523",strokeThickness:3
      }).setOrigin(.5).setDepth(y+51).setVisible(false);
      return {...data,x,y,sprite,label,hint,collected:false,collecting:false};
    });
  }
  createRuneNodes(){
    const nodes=this.mapId!=="ruinas-elyndor"?[]:[
      {key:"rune_01",x:27,y:17},
      {key:"rune_02",x:45,y:31},
      {key:"rune_03",x:34,y:12}
    ];
    this.runeNodes=nodes.map((data)=>{
      const x=data.x*TILE+16,y=data.y*TILE+16;
      const sprite=this.add.image(x,y,"ruin-crystal").setScale(.62).setTint(0x8ce8df).setAlpha(.88).setDepth(y+22);
      const label=this.add.text(x,y-20,"Fragmento rúnico",{
        fontFamily:"Arial",fontSize:"9px",color:"#c9fff4",
        stroke:"#263523",strokeThickness:3
      }).setOrigin(.5).setDepth(y+50).setVisible(false);
      const hint=this.add.text(x,y-34,"E · investigar",{
        fontFamily:"Arial",fontSize:"9px",color:"#fff0b0",
        stroke:"#263523",strokeThickness:3
      }).setOrigin(.5).setDepth(y+51).setVisible(false);
      return {...data,x,y,sprite,label,hint,collected:false,collecting:false};
    });
  }
  loadQuestData(data){
    const collected=new Set(data?.collected_nodes||[]);
    (this.herbNodes||[]).forEach((node)=>{
      if(collected.has(node.key)){
        node.collected=true;
        node.sprite.setVisible(false);
        node.label.setVisible(false);
        node.hint.setVisible(false);
      }
    });
    const runes=new Set(data?.collected_runes||[]);
    (this.runeNodes||[]).forEach((node)=>{
      if(runes.has(node.key)){
        node.collected=true;
        node.sprite.setVisible(false);
        node.label.setVisible(false);
        node.hint.setVisible(false);
      }
    });
    this.refreshNpcQuestButton();
  }
  findNearbyHerb(){
    let nearest=null,distanceLimit=40;
    (this.herbNodes||[]).forEach((node)=>{
      if(node.collected||!node.sprite.active)return;
      const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,node.x,node.y);
      if(distance<distanceLimit){distanceLimit=distance;nearest=node;}
    });
    (this.herbNodes||[]).forEach((node)=>{
      const visible=node===nearest&&!this.dialogueOpen;
      if(node.label?.active)node.label.setVisible(visible);
      if(node.hint?.active)node.hint.setVisible(visible);
    });
    return nearest;
  }
  interactWithHerb(){
    const node=this.findNearbyHerb();
    if(!node||node.collecting)return false;
    node.collecting=true;
    this.showCombatMessage("Registrando coleta...");
    Promise.resolve(window.AetheriaBackend?.collectHerb?.(node.key)).then((result)=>{
      node.collecting=false;
      if(!result?.ok){
        this.showCombatMessage(result?.message||"Não foi possível coletar a erva.");
        return;
      }
      node.collected=true;
      node.sprite.setVisible(false);
      node.label.setVisible(false);
      node.hint.setVisible(false);
      this.showCombatMessage(result.completed_now
        ? "Missão concluída! Recompensa registrada."
        : "Erva coletada! Progresso salvo.");
    }).catch(()=>{
      node.collecting=false;
      this.showCombatMessage("Não foi possível conectar ao diário.");
    });
    return true;
  }
  findNearbyRune(){
    let nearest=null,distanceLimit=48;
    (this.runeNodes||[]).forEach((node)=>{
      if(node.collected||!node.sprite.active)return;
      const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,node.x,node.y);
      if(distance<distanceLimit){distanceLimit=distance;nearest=node;}
    });
    (this.runeNodes||[]).forEach((node)=>{
      const visible=node===nearest&&!this.dialogueOpen;
      if(node.label?.active)node.label.setVisible(visible);
      if(node.hint?.active)node.hint.setVisible(visible);
    });
    return nearest;
  }
  interactWithRune(){
    const node=this.findNearbyRune();
    if(!node||node.collecting)return false;
    node.collecting=true;
    this.showCombatMessage("Investigando fragmento...");
    Promise.resolve(window.AetheriaBackend?.collectRune?.(node.key)).then((result)=>{
      node.collecting=false;
      if(!result?.ok){
        this.showCombatMessage(result?.message||"Não foi possível registrar o fragmento.");
        return;
      }
      node.collected=true;
      node.sprite.setVisible(false);
      node.label.setVisible(false);
      node.hint.setVisible(false);
      this.showCombatMessage(result.completed_now
        ? "Pesquisa concluída! Recompensa registrada."
        : "Fragmento registrado! Progresso salvo.");
    }).catch(()=>{
      node.collecting=false;
      this.showCombatMessage("Não foi possível conectar ao diário.");
    });
    return true;
  }
  refreshNpcQuestButton(){
    if(!this.questAcceptButton||!this.currentNpcQuestKey)return;
    const quest=window.AetheriaBackend?.getQuestState?.(this.currentNpcQuestKey);
    if(quest?.status==="completed"){
      this.questAcceptButton.textContent="Missão concluída";
      this.questAcceptButton.disabled=true;
    }else if(quest?.status==="active"){
      this.questAcceptButton.textContent="Missão aceita";
      this.questAcceptButton.disabled=true;
    }else{
      this.questAcceptButton.textContent="Aceitar missão";
      this.questAcceptButton.disabled=false;
    }
  }
  async acceptCurrentQuest(){
    if(!this.currentNpcQuestKey)return;
    this.questAcceptButton.disabled=true;
    this.questAcceptButton.textContent="Registrando...";
    const result=await window.AetheriaBackend?.acceptQuest?.(this.currentNpcQuestKey);
    if(result?.ok){
      this.showCombatMessage(result.already_accepted?"Você já aceitou esta missão.":"Missão aceita! Confira seu diário.");
    }else{
      this.showCombatMessage(result?.message||"Não foi possível aceitar a missão.");
    }
    this.refreshNpcQuestButton();
  }

  findNearbyNpc(){
    let nearest=null,distanceLimit=62;
    this.villagers.getChildren().forEach((npc)=>{
      if(!npc.active || !npc.npcData)return;
      const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,npc.x,npc.y);
      if(distance<distanceLimit){distanceLimit=distance;nearest=npc;}
    });
    this.villagers.getChildren().forEach((npc)=>{
      if(npc.interactionHint)npc.interactionHint.setVisible(npc===nearest && !this.dialogueOpen);
    });
    return nearest;
  }
  openNpcDialog(npc){
    if(!npc?.npcData)return;
    this.dialogueOpen=true;
    const data=npc.npcData;
    this.currentNpcQuestKey=data.questKey||null;
    if(this.questAcceptButton){
      this.questAcceptButton.hidden=!this.currentNpcQuestKey;
      this.refreshNpcQuestButton();
    }
    if(this.dialogueTitle)this.dialogueTitle.textContent=data.name+" · "+data.role;
    if(this.dialogueText)this.dialogueText.textContent=data.dialogue;
    if(this.dialoguePanel)this.dialoguePanel.hidden=false;
    this.player.setVelocity(0,0);
    this.villagers.getChildren().forEach((villager)=>{
      if(villager.interactionHint)villager.interactionHint.setVisible(false);
    });
  }
  closeNpcDialog(){
    this.dialogueOpen=false;
    this.currentNpcQuestKey=null;
    if(this.questAcceptButton)this.questAcceptButton.hidden=true;
    if(this.dialoguePanel)this.dialoguePanel.hidden=true;
  }
  interactWithNpc(){
    const npc=this.findNearbyNpc();
    if(npc){this.openNpcDialog(npc);return true;}
    return false;
  }
  createMonsters(){
    this.monsters = this.physics.add.group();
    this.monsterSpawns=this.mapId==="ruinas-elyndor"?[
      {x:25*TILE+16,y:16*TILE+16,name:"Sentinela de Pedra",zoneName:"Pátio das Sentinelas",texture:"stone-sentinel",hp:145,xp:55,damage:12,speed:43,aggro:190,tint:0xc3c9c3},
      {x:47*TILE+16,y:17*TILE+16,name:"Fagulha Rúnica",zoneName:"Jardim dos Cristais",texture:"rune-wisp",hp:90,xp:50,damage:8,speed:86,aggro:255,tint:0xb5e8ef},
      {x:25*TILE+16,y:32*TILE+16,name:"Sentinela de Pedra",zoneName:"Galeria Soterrada",texture:"stone-sentinel",hp:145,xp:55,damage:12,speed:43,aggro:190,tint:0xc3c9c3},
      {x:47*TILE+16,y:31*TILE+16,name:"Fagulha Rúnica",zoneName:"Altar das Runas",texture:"rune-wisp",hp:90,xp:50,damage:8,speed:86,aggro:255,tint:0xb5e8ef}
    ]:this.mapId==="bosque-antigo"?[
      {x:22*TILE+16,y:13*TILE+16,name:"Lodo Ancestral",zoneName:"Clareira das Raízes",hp:105,xp:40,damage:10,tint:0x9c83b7},{x:49*TILE+16,y:14*TILE+16,name:"Lodo Ancestral",zoneName:"Pântano das Brumas",hp:105,xp:40,damage:10,tint:0x9c83b7},{x:17*TILE+16,y:33*TILE+16,name:"Lodo Ancestral",zoneName:"Trilha dos Cogumelos",hp:105,xp:40,damage:10,tint:0x9c83b7},{x:58*TILE+16,y:32*TILE+16,name:"Lodo Ancestral",zoneName:"Ruínas Cobertas",hp:105,xp:40,damage:10,tint:0x9c83b7}
    ]:[
      {x:24*TILE+16,y:13*TILE+16,name:"Lodo da Floresta",zoneName:"Campos do Norte",hp:70,xp:25,damage:7,questTracked:true},{x:48*TILE+16,y:14*TILE+16,name:"Lodo da Floresta",zoneName:"Bosque Oriental",hp:70,xp:25,damage:7,questTracked:true},{x:13*TILE+16,y:29*TILE+16,name:"Lodo da Floresta",zoneName:"Campos do Oeste",hp:70,xp:25,damage:7,questTracked:true},{x:60*TILE+16,y:30*TILE+16,name:"Lodo da Floresta",zoneName:"Estrada do Leste",hp:70,xp:25,damage:7,questTracked:true}
    ];
    // Cada grupo mantém seu próprio território; os índices continuam compatíveis com o servidor.
    this.monsterSpawns.forEach((spawn,index)=>this.spawnMonster(spawn,index));
    this.monsterSpawns.forEach((spawn)=>{
      const x=spawn.x,y=spawn.y;
      const zone=this.add.graphics().setDepth(y-18);
      zone.lineStyle(2,this.mapId==="ruinas-elyndor"?0x9de6d9:this.mapId==="bosque-antigo"?0xb1c88a:0xe3cf91,.28);
      zone.strokeEllipse(x,y,190,132);
      zone.fillStyle(this.mapId==="ruinas-elyndor"?0x79cfc0:this.mapId==="bosque-antigo"?0x8da86b:0xc5a96e,.035);
      zone.fillEllipse(x,y,190,132);
      this.add.text(x,y-74,spawn.zoneName,{
        fontFamily:"Georgia,serif",fontSize:"10px",color:"#f0e8c7",
        stroke:"#18251f",strokeThickness:4,letterSpacing:1
      }).setOrigin(.5).setDepth(y+2).setAlpha(.88);
    });
    if(this.mapId==="ruinas-elyndor")this.createRegionalBoss();
  }
  spawnMonster(spawn,index){
    const monster=this.monsters.create(spawn.x,spawn.y,spawn.texture||"slime");
    const visualKey=spawn.texture==="stone-sentinel"?"stone-sentinel-visual":spawn.texture==="rune-wisp"?"rune-wisp-visual":"slime-visual";
    monster.setTexture(visualKey).setDisplaySize(spawn.texture==="stone-sentinel"?66:spawn.texture==="rune-wisp"?58:58,spawn.texture==="stone-sentinel"?72:spawn.texture==="rune-wisp"?70:48);
    monster.visualWidth=spawn.texture==="stone-sentinel"?66:58;monster.visualHeight=spawn.texture==="stone-sentinel"?72:spawn.texture==="rune-wisp"?70:48;
    monster.setDepth(monster.y+25).setCollideWorldBounds(true);
    monster.body.setSize(24,18).setOffset(4,12);
    monster.hp=spawn.hp||70;monster.maxHp=monster.hp;monster.speed=spawn.speed||(this.mapId==="bosque-antigo"?68:58);monster.aggroRange=spawn.aggro||210;monster.xpReward=spawn.xp||25;monster.attackDamage=spawn.damage||7;monster.questTracked=Boolean(spawn.questTracked);monster.regionId=this.mapId;monster.enemyType=spawn.texture||"slime";if(spawn.tint)monster.setTint(spawn.tint);
    monster.homeX=spawn.x; monster.homeY=spawn.y; monster.spawnIndex=index;monster.zoneName=spawn.zoneName||"Território";monster.homeRadius=spawn.texture==="rune-wisp"?48:38;
    monster.nextAttackAt=0; monster.patrolPhase=index*1.7;
    monster.name=spawn.name;
    monster.nameLabel=this.add.text(monster.x,monster.y-25,monster.name,{
      fontFamily:"Arial",fontSize:"9px",color:"#e5efc9",stroke:"#263523",strokeThickness:3
    }).setOrigin(.5).setDepth(monster.y+50);
    monster.hpBar=this.add.graphics().setDepth(monster.y+49);
    this.drawMonsterBar(monster);
    return monster;
  }
  createRegionalBoss(){
    const x=36*TILE+16,y=24*TILE+16;
    this.regionalBoss={x,y,hp:2400,maxHp:2400,phase:1,defeated:false,nextAttackAt:0,attackPending:false,syncAt:0,syncInFlight:false};
    const boss=this.add.image(x,y,"elyndor-guardian-visual").setDisplaySize(126,140).setDepth(y+35);
    this.regionalBoss.sprite=boss;
    this.regionalBoss.aura=this.add.circle(x,y,48,0x4aa69e,.08).setStrokeStyle(3,0x8be1d1,.7).setDepth(y+1);
    this.regionalBoss.nameLabel=this.add.text(x,y-62,"GUARDIÃO DE ELYNDOR",{fontFamily:"Georgia,serif",fontSize:"13px",color:"#e4f2df",stroke:"#18292b",strokeThickness:4,letterSpacing:1}).setOrigin(.5).setDepth(y+70);
    this.regionalBoss.bar=this.add.graphics().setScrollFactor(0).setDepth(1100);
    this.regionalBoss.barLabel=this.add.text(480,78,"GUARDIÃO DE ELYNDOR · 2.400 / 2.400",{fontFamily:"Arial",fontSize:"12px",color:"#f2ead0",stroke:"#17251d",strokeThickness:4}).setOrigin(.5).setScrollFactor(0).setDepth(1101);
    this.regionalBoss.telegraph=this.add.circle(x,y,132,0xe56a4f,.12).setStrokeStyle(4,0xff9a70,.9).setDepth(y+2).setVisible(false);
    this.drawRegionalBossBar();
    this.syncRegionalBoss();
    this.time.addEvent({delay:1000,loop:true,callback:()=>this.syncRegionalBoss()});
  }
  drawRegionalBossBar(){
    const boss=this.regionalBoss;if(!boss)return;
    const width=300,ratio=Phaser.Math.Clamp(boss.hp/boss.maxHp,0,1);
    boss.bar.clear();
    boss.bar.fillStyle(0x14201d,.94).fillRoundedRect(330,48,width,13,6);
    boss.bar.fillStyle(boss.phase===2?0xd17a55:0x69b9a3,1).fillRoundedRect(332,50,(width-4)*ratio,9,4);
    boss.barLabel.setText("GUARDIÃO DE ELYNDOR · "+boss.hp.toLocaleString("pt-BR")+" / "+boss.maxHp.toLocaleString("pt-BR")+" · FASE "+boss.phase);
    boss.nameLabel.setText(boss.defeated?"GUARDIÃO DERROTADO":"GUARDIÃO DE ELYNDOR");
    boss.sprite.setAlpha(boss.defeated ? .35 : 1);
    boss.aura.setVisible(!boss.defeated);
    if(boss.defeated){boss.telegraph?.setVisible(false);boss.attackPending=false;}
  }
  async syncRegionalBoss(){
    const boss=this.regionalBoss;
    if(!boss||!this.scene.isActive()||boss.syncInFlight)return;
    const backend=window.AetheriaBackend;
    if(!backend?.hasOnlineCharacter?.())return;
    // Evita consultas simultâneas quando a resposta do servidor demora mais que o intervalo.
    boss.syncInFlight=true;
    try{
      const result=await backend.getRegionalBossState?.();
      if(!this.scene.isActive()||this.regionalBoss!==boss||!result?.ok||!result.boss)return;
      const state=result.boss;
      boss.hp=Number(state.hp)||0;boss.maxHp=Number(state.max_hp)||2400;
      boss.phase=Number(state.phase)||1;boss.defeated=Boolean(state.defeated);
      this.drawRegionalBossBar();
      if(state.defeated&&boss.lastDefeatedNotice!==true){
        boss.lastDefeatedNotice=true;
        this.showCombatMessage("O Guardião foi derrotado! Retornará em breve.");
      }else if(!state.defeated)boss.lastDefeatedNotice=false;
    }catch(error){
      console.warn("[Aetheria] Não foi possível sincronizar o Guardião:",error);
    }finally{
      boss.syncInFlight=false;
    }
  }
  attackRegionalBoss(time){
    const boss=this.regionalBoss;
    if(!boss||boss.defeated||this.playerRespawning||time<this.attackCooldownAt)return false;
    if(Phaser.Math.Distance.Between(this.player.x,this.player.y,boss.x,boss.y)>105)return false;
    this.attackCooldownAt=time+550;
    const backend=window.AetheriaBackend;
    if(!backend?.hasOnlineCharacter?.()){this.showCombatMessage("Entre no jogo para enfrentar o Guardião.");return true;}
    this.showCombatMessage("Golpeando o Guardião...");
    Promise.resolve(backend.hitRegionalBoss?.()).then(result=>{
      if(!this.scene.isActive())return;
      if(result?.ok){
        if(result.boss){boss.hp=Number(result.boss.hp)||0;boss.phase=Number(result.boss.phase)||1;boss.defeated=Boolean(result.boss.defeated);this.drawRegionalBossBar();}
        this.showCombatMessage(result.reward_xp>0?"Guardião derrotado! +"+result.reward_xp+" XP.":"Golpe confirmado: -"+result.damage+" HP do chefe.");
      }else this.showCombatMessage(result?.message||"Não foi possível confirmar o golpe.");
    }).catch(()=>this.showCombatMessage("Falha ao conectar com o Guardião."));
    return true;
  }
  updateRegionalBoss(time){
    const boss=this.regionalBoss;if(!boss||boss.defeated||this.playerRespawning)return;
    const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,boss.x,boss.y);
    if(!boss.attackPending&&time>=boss.nextAttackAt&&distance<155){
      boss.attackPending=true;
      const phase=boss.phase;
      boss.telegraph.setRadius(phase===2?150:125).setVisible(true).setAlpha(.22);
      boss.telegraph.setStrokeStyle(4,phase===2?0xff7258:0xffc078,.95);
      this.showCombatMessage(phase===2?"O Guardião prepara uma onda rúnica! Afaste-se!":"O Guardião prepara um impacto! Afaste-se!");
      this.tweens.add({targets:boss.telegraph,alpha:.65,duration:520,yoyo:true,repeat:0});
      this.time.delayedCall(850,()=>{
        if(!this.scene.isActive()||boss.defeated)return;
        boss.telegraph.setVisible(false);
        boss.attackPending=false;boss.nextAttackAt=this.time.now+(boss.phase===2?2100:2600);
        const backend=window.AetheriaBackend;
        if(Phaser.Math.Distance.Between(this.player.x,this.player.y,boss.x,boss.y)<=155){
          if(backend?.hasOnlineCharacter?.()){
            Promise.resolve(backend.receiveRegionalBossStrike?.()).then(result=>{
              if(result?.ok)this.showCombatMessage("O Guardião atingiu você! -"+result.damage+" HP.");
            }).catch(()=>{});
          }else this.damagePlayer(boss.phase===2?18:12);
        }else this.showCombatMessage("Você escapou do impacto rúnico!");
      });
    }
  }
  drawMonsterBar(monster){
    if(!monster.active || !monster.hpBar) return;
    const width=30;
    // A barra usa coordenadas locais: acompanha o sprite em todo frame sem redesenhar a cada frame.
    if(monster._barRenderedHp !== monster.hp){
      const ratio=Phaser.Math.Clamp(monster.hp/monster.maxHp,0,1);
      monster.hpBar.clear();
      monster.hpBar.fillStyle(0x17251b,.9).fillRoundedRect(-width/2,-17,width,4,2);
      monster.hpBar.fillStyle(0xb6d477,1).fillRoundedRect(-width/2,-17,width*ratio,4,2);
      monster._barRenderedHp=monster.hp;
    }
    monster.hpBar.setPosition(monster.x,monster.y).setDepth(monster.y+49);
    monster.nameLabel.setPosition(monster.x,monster.y-27).setDepth(monster.y+50);
  }
  createPortals(){
    const definitions=this.mapId==="aetheria-village"?[
      {x:63,y:24,target:"bosque-antigo",targetX:10,targetY:24,label:"Portal para o Bosque"},
      {x:36,y:9,target:"ruinas-elyndor",targetX:36,targetY:40,label:"Portal para as Ruínas"}
    ]:this.mapId==="bosque-antigo"?[
      {x:8,y:24,target:"aetheria-village",targetX:60,targetY:24,label:"Portal para a Vila"},
      {x:63,y:24,target:"ruinas-elyndor",targetX:10,targetY:24,label:"Portal para as Ruínas"}
    ]:[
      {x:8,y:24,target:"bosque-antigo",targetX:60,targetY:24,label:"Portal para o Bosque"}
    ];
    this.portals=definitions.map((entry)=>{
      const data={x:entry.x*TILE+16,y:entry.y*TILE+16,target:entry.target,targetX:entry.targetX*TILE+16,targetY:entry.targetY*TILE+16,label:entry.label};
      const ring=this.add.circle(data.x,data.y,25,0x78b7c4,.22).setStrokeStyle(4,0x9de2d9,.95).setDepth(data.y+20);
      const core=this.add.circle(data.x,data.y,14,0x9de2d9,.38).setStrokeStyle(2,0xd6fff1,.9).setDepth(data.y+21);
      this.tweens.add({targets:[ring,core],alpha:.45,duration:900,yoyo:true,repeat:-1});
      const label=this.add.text(data.x,data.y-42,data.label,{fontFamily:"Arial",fontSize:"11px",color:"#e0fff2",stroke:"#18352e",strokeThickness:4}).setOrigin(.5).setDepth(data.y+30);
      const hint=this.add.text(data.x,data.y+42,"E · viajar",{fontFamily:"Arial",fontSize:"11px",color:"#fff0b0",stroke:"#263523",strokeThickness:3}).setOrigin(.5).setDepth(data.y+41).setVisible(false);
      return {...data,ring,core,label,hint};
    });
    this.input.on("pointerdown",()=>{
      if(this.mapTransitioning||this.dialogueOpen||this.inventoryOpen)return;
      const portal=this.findNearbyPortal();
      if(portal)this.transitionMap(portal);
    });
  }
  findNearbyPortal(){
    let nearest=null,distanceLimit=160;
    (this.portals||[]).forEach((portal)=>{
      const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,portal.x,portal.y);
      if(distance<distanceLimit){distanceLimit=distance;nearest=portal;}
      portal.hint?.setVisible(false);
    });
    if(nearest&&!this.mapTransitioning&&!this.dialogueOpen&&!this.inventoryOpen)nearest.hint?.setVisible(true);
    return nearest;
  }
  async transitionMap(portal=this.findNearbyPortal()){
    if(!portal||this.mapTransitioning)return;
    if(Phaser.Math.Distance.Between(this.player.x,this.player.y,portal.x,portal.y)>160){this.showCombatMessage("Chegue mais perto do portal para viajar.");return;}
    this.mapTransitioning=true;this.player.setVelocity(0,0);this.showCombatMessage("Atravessando o portal...");
    const result=await window.AetheriaBackend?.changeMap?.(portal.target,portal.targetX,portal.targetY);
    if(!result?.ok){this.mapTransitioning=false;this.showCombatMessage(result?.message||"Não foi possível viajar agora.");return;}
    this.scene.restart({mapId:portal.target,x:portal.targetX,y:portal.targetY,progress:{level:this.playerLevel,hp:this.playerHp,max_hp:this.playerMaxHp,xp:this.playerXp}});
  }
  isInArena(x,y){if(this.mapId!=="aetheria-village")return false;
    return x>=31*TILE+16 && x<=42*TILE+16
      && y>=35*TILE+16 && y<=43*TILE+16;
  }
  attackNearbyPlayer(time){
    if(!this.isInArena(this.player.x,this.player.y)) return false;
    let target=null,nearest=76;
    for(const remote of this.remotePlayers.values()){
      if(!remote.characterId || !this.isInArena(remote.targetX,remote.targetY)) continue;
      const distance=Phaser.Math.Distance.Between(
        this.player.x,this.player.y,remote.targetX,remote.targetY
      );
      if(distance<nearest){nearest=distance;target=remote;}
    }
    if(!target) return false;
    this.attackCooldownAt=time+1100;
    const pulse=this.add.circle(this.player.x,this.player.y,18,0xa7d5e8,.22)
      .setStrokeStyle(2,0xe2f4ff,.95).setDepth(this.player.y+60);
    this.tweens.add({targets:pulse,scale:2.1,alpha:0,duration:220,onComplete:()=>pulse.destroy()});
    this.showCombatMessage("Duelo: validando ação...");
    Promise.resolve(window.AetheriaBackend?.attackPlayer?.(target.characterId))
      .then(result=>{
        if(!this.scene.isActive()) return;
        this.showCombatMessage(result?.ok
          ? "Você atingiu "+result.target_name+"! (-"+result.damage+" HP)"
          : (result?.message || "Não foi possível realizar o duelo."));
      })
      .catch(()=>this.showCombatMessage("Não foi possível conectar à arena."));
    return true;
  }
  attackNearbyMonster(time){
    const touchAttack=Boolean(this.touchAttackRequested);this.touchAttackRequested=false;
    if((!Phaser.Input.Keyboard.JustDown(this.keys.SPACE)&&!touchAttack) || time<this.attackCooldownAt || this.playerRespawning) return;
    if(this.attackNearbyPlayer(time)) return;
    if(this.attackRegionalBoss(time))return;
    this.attackCooldownAt=time+550;
    let target=null,nearest=62;
    this.monsters.getChildren().forEach(monster=>{
      if(!monster.active || monster.hp<=0) return;
      const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,monster.x,monster.y);
      if(distance<nearest){nearest=distance;target=monster;}
    });
    const pulse=this.add.circle(this.player.x,this.player.y,15,0x9bd7a5,.18)
      .setStrokeStyle(2,0xcce9a8,.9).setDepth(this.player.y+60);
    this.tweens.add({targets:pulse,scale:2.1,alpha:0,duration:220,onComplete:()=>pulse.destroy()});
    if(!target){this.showCombatMessage("Nenhum monstro ao alcance.");return;}
    target.hp=Math.max(0,target.hp-35);
    target.setTint(0xffe2a1);
    this.time.delayedCall(110,()=>{if(target.active)target.clearTint();});
    this.drawMonsterBar(target);
    if(target.hp<=0){
      const index=target.spawnIndex;
      const regionId=target.regionId;
      const xpReward=target.xpReward||25;
      const defeatPosition={x:target.x,y:target.y};
      const tracked=target.questTracked;
      target.nameLabel.destroy();target.hpBar.destroy();target.destroy();
      const backend=window.AetheriaBackend;
      if(backend?.hasOnlineCharacter?.()){
        Promise.resolve(backend.awardMonsterDefeat?.(index,defeatPosition)).then(result=>{
          if(result?.ok){
            this.showCombatMessage("+"+(result.reward_xp||0)+" XP confirmado pelo servidor.");
            if(tracked){
              return backend.recordSlimeDefeat?.(index,defeatPosition);
            }
            if(regionId==="ruinas-elyndor"){
              return backend.recordRuinsDefeat?.(index,defeatPosition);
            }
          }else{
            this.showCombatMessage(result?.message||"Não foi possível confirmar a recompensa.");
          }
          return null;
        }).then(result=>{
          if(result?.ok&&result.completed_now)this.showCombatMessage("Missão concluída! Recompensa registrada.");
          else if(result?.ok&&result.tracked!==false)this.showCombatMessage("Progresso da missão atualizado: "+result.progress+" / "+result.target+".");
        }).catch(()=>this.showCombatMessage("Não foi possível conectar ao servidor de progressão."));
      }else{
        this.gainLocalExperience(xpReward);
        this.showCombatMessage("+"+xpReward+" XP");
      }
      this.time.delayedCall(7000,()=>{if(this.scene.isActive()&&this.mapId===regionId)this.spawnMonster(this.monsterSpawns[index],index);});
    }
  }
  gainLocalExperience(amount){
    this.playerXp+=amount;
    let required=this.playerLevel*100;
    while(this.playerXp>=required){
      this.playerXp-=required;this.playerLevel++;required=this.playerLevel*100;
      this.playerMaxHp+=10;this.playerHp=this.playerMaxHp;
      this.showCombatMessage("Nível "+this.playerLevel+" alcançado!");
    }
    const levelLabel=document.getElementById("player-level");
    if(levelLabel)levelLabel.textContent="Nível "+this.playerLevel+" · Aventureiro";
    this.updatePlayerHud();
  }
  applyServerHp(serverHp,serverMaxHp){
    if(this.playerRespawning) return;
    const maxHp=Number(serverMaxHp);
    if(Number.isFinite(maxHp)&&maxHp>0)this.playerMaxHp=Math.floor(maxHp);
    const value=Number(serverHp);
    if(!Number.isFinite(value))return;
    const nextHp=Phaser.Math.Clamp(Math.floor(value),0,this.playerMaxHp);
    if(nextHp===this.playerHp)return;
    if(nextHp<this.playerHp){
      this.damagePlayer(this.playerHp-nextHp);
      this.showCombatMessage(nextHp<=0?"Você foi derrotado!":"Você recebeu dano.");
      return;
    }
    this.playerHp=nextHp;
    this.updatePlayerHud();
  }
  damagePlayer(amount){
    if(this.playerRespawning) return;
    this.playerHp=Math.max(0,this.playerHp-amount);
    this.updatePlayerHud();
    this.cameras.main.shake(100,.002);
    if(this.playerHp<=0){
      this.playerRespawning=true;this.player.setVelocity(0,0);this.player.setTint(0x89918b);
      this.showCombatMessage("Você foi derrotado! Retornando à vila...");
      this.time.delayedCall(2200,async()=>{
        const safeX=36*TILE+16,safeY=24*TILE+16;
        const backend=window.AetheriaBackend;
        if(backend?.hasOnlineCharacter?.()){
          const restored=await backend.respawnCharacter?.();
          if(!restored?.ok||!restored.character){
            this.playerRespawning=false;
            this.showCombatMessage(restored?.message||"Não foi possível restaurar o personagem. Tente novamente.");
            return;
          }
          const progress=restored.character;
          if(this.mapId!=="aetheria-village"){
            const moved=await backend.changeMap?.("aetheria-village",safeX,safeY);
            if(moved?.ok){
              this.scene.restart({mapId:"aetheria-village",x:safeX,y:safeY,progress});
              return;
            }
            this.playerRespawning=false;
            this.showCombatMessage(moved?.message||"Não foi possível retornar à vila. Tente o portal novamente.");
            return;
          }
          this.player.setPosition(safeX,safeY).clearTint();
          this.playerLevel=Number(progress.level)||this.playerLevel;
          this.playerMaxHp=Number(progress.max_hp)||this.playerMaxHp;
          this.playerHp=Number(progress.hp)||this.playerMaxHp;
          this.playerXp=Number(progress.xp)||0;
          this.playerRespawning=false;
          this.updatePlayerHud();
          await backend.saveCurrentPosition?.();
          return;
        }
        const progress={level:this.playerLevel,hp:this.playerMaxHp,max_hp:this.playerMaxHp,xp:this.playerXp};
        if(this.mapId!=="aetheria-village"){
          this.scene.restart({mapId:"aetheria-village",x:safeX,y:safeY,progress});
          return;
        }
        this.player.setPosition(safeX,safeY).clearTint();
        this.playerHp=this.playerMaxHp;
        this.playerRespawning=false;
        this.updatePlayerHud();
      });
    }
  }
  updatePlayerHud(){
    const fill=document.querySelector(".health-track i");
    const hpText=document.querySelector("#player-hp-text");
    const xpFill=document.querySelector("#player-xp-fill");
    const xpText=document.querySelector("#player-xp-text");
    if(fill)fill.style.width=(this.playerHp/this.playerMaxHp*100)+"%";
    if(hpText)hpText.textContent=this.playerHp+" / "+this.playerMaxHp+" HP";
    if(xpFill)xpFill.style.width=(this.playerXp/(this.playerLevel*100)*100)+"%";
    if(xpText)xpText.textContent=this.playerXp+" / "+(this.playerLevel*100)+" XP";
  }
  showCombatMessage(message){
    const hintMessage=document.getElementById("hint-message");
    if(hintMessage){hintMessage.textContent=message;hintMessage.hidden=false;}
    // Cada mensagem controla apenas o próprio objeto, sem callbacks antigos
    // apagarem uma mensagem mais recente.
    if(this.combatMessage){
      this.combatMessage.destroy();
      this.combatMessage=null;
    }
    const messageObject=this.add.text(480,485,message,{
      fontFamily:"Arial",fontSize:"13px",color:"#f3e8bd",stroke:"#17251d",strokeThickness:4,
      backgroundColor:"#14211ddd",padding:{x:10,y:6}
    }).setOrigin(.5).setScrollFactor(0).setDepth(1200);
    this.combatMessage=messageObject;
    this.time.delayedCall(1300,()=>{
      if(messageObject.active) messageObject.destroy();
      if(this.combatMessage===messageObject){
        this.combatMessage=null;
        if(hintMessage){hintMessage.hidden=true;hintMessage.textContent="";}
      }
    });
  }
  updateMonsters(time){
    if(!this.player || this.playerRespawning)return;
    // A IA roda em intervalos curtos; o acompanhamento visual das barras ocorre no update de cada frame.
    if(time < (this.nextMonsterAiAt || 0)) return;
    this.nextMonsterAiAt = time + 100;
    this.monsters.getChildren().forEach(monster=>{
      if(!monster.active)return;
      const dx=this.player.x-monster.x,dy=this.player.y-monster.y;
      const distance=Math.hypot(dx,dy)||1;
      if(distance<(monster.aggroRange||210)){
        if(distance>29){
          monster.setVelocity(dx/distance*monster.speed,dy/distance*monster.speed);
        }else{
          monster.setVelocity(0,0);
          if(time>=monster.nextAttackAt){
            monster.nextAttackAt=time+1050;
            const backend=window.AetheriaBackend;
            if(backend?.hasOnlineCharacter?.()){
              Promise.resolve(backend.applyMonsterDamage?.(monster.spawnIndex)).catch(()=>console.warn("[Aetheria] Não foi possível confirmar o dano do monstro."));
            }else{
              this.damagePlayer(monster.attackDamage||7);
            }
          }
        }
      }else{
        const phase=time/(monster.enemyType==="rune-wisp"?620:900)+monster.patrolPhase;
        const patrolRadius=monster.enemyType==="rune-wisp"?48:34;
        const targetX=monster.homeX+Math.cos(phase)*patrolRadius;
        const targetY=monster.homeY+Math.sin(phase)*(monster.enemyType==="rune-wisp"?34:24);
        const px=targetX-monster.x,py=targetY-monster.y,plen=Math.hypot(px,py)||1;
        if(Math.hypot(px,py)>5)monster.setVelocity(px/plen*monster.speed*.38,py/plen*monster.speed*.38);
        else monster.setVelocity(0,0);
      }
      monster.setDepth(monster.y+25);

    });
  }
  updateRemotePlayer(data){
    if(!data || !data.user_id || data.map_id !== this.mapId) return;
    const x = Number(data.x), y = Number(data.y);
    if(!Number.isFinite(x) || !Number.isFinite(y)) return;
    let remote = this.remotePlayers.get(data.user_id);
    if(!remote){
      const appearance=window.AetheriaAvatar?.sanitize?.(data.appearance);
      const texture=this.getAvatarTexture(appearance||window.AetheriaAvatar?.defaults);
      const sprite = this.add.sprite(x,y,texture,0).setDisplaySize(32,40).setDepth(y+30);sprite.play(texture+"-idle");
      const label = this.add.text(x,y-28,String(data.name || "Aventureiro"),{
        fontFamily:"Arial",fontSize:"10px",color:"#d8efff",
        stroke:"#142b3b",strokeThickness:3
      }).setOrigin(.5).setDepth(y+50);
      remote = {
        sprite,label,targetX:x,targetY:y,lastVisualX:x,lastVisualY:y,
        characterId:data.character_id || null,
        appearanceKey:texture,
        lastUpdateAt:Number(data.sent_at)||0
      };
      this.remotePlayers.set(data.user_id,remote);
    } else {
      const incomingAt = Number(data.sent_at) || 0;
      // Presença pode chegar atrasada; não deixe dados antigos sobrescreverem o broadcast recente.
      if (incomingAt && remote.lastUpdateAt && incomingAt < remote.lastUpdateAt) return;
      remote.targetX = x;
      remote.targetY = y;
      remote.characterId = data.character_id || remote.characterId;
      const appearance=window.AetheriaAvatar?.sanitize?.(data.appearance);
      if(appearance){const texture=this.getAvatarTexture(appearance);if(remote.appearanceKey!==texture){remote.sprite.setTexture(texture).clearTint();remote.appearanceKey=texture;}}
      if (incomingAt) remote.lastUpdateAt = incomingAt;
      remote.label.setText(String(data.name || "Aventureiro"));
    }
    remote.label.setDepth(y+50);
  }
  syncRemotePlayers(players){
    const active = new Set();
    (players || []).forEach((player) => {
      if(!player?.user_id) return;
      active.add(player.user_id);
      this.updateRemotePlayer(player);
    });
    for(const [id,remote] of this.remotePlayers){
      if(!active.has(id)){
        remote.sprite.destroy();
        remote.label.destroy();
        this.remotePlayers.delete(id);
      }
    }
  }
  update(time, delta){
    this.updateVillagers(time);
    // Suaviza a posição dos jogadores remotos sem alterar a movimentação local.
    const blend = 1 - Math.exp(-Math.min(delta || 16.67, 50) / 125);
    for (const remote of this.remotePlayers.values()) {
      const currentX = remote.sprite.x;
      const currentY = remote.sprite.y;
      const nextX = Phaser.Math.Linear(currentX, remote.targetX, blend);
      const nextY = Phaser.Math.Linear(currentY, remote.targetY, blend);
      remote.sprite.setPosition(nextX, nextY).setDepth(nextY + 30);
      const remoteMoving=Math.hypot(nextX-(remote.lastVisualX??nextX),nextY-(remote.lastVisualY??nextY))>0.18;
      const remoteKey=remote.appearanceKey||"player";
      if(remoteMoving){if(remote.sprite.anims.currentAnim?.key!==remoteKey+"-walk")remote.sprite.play(remoteKey+"-walk",true);}
      else if(remote.sprite.anims.currentAnim?.key!==remoteKey+"-idle")remote.sprite.play(remoteKey+"-idle",true);
      if(Math.abs(remote.targetX-nextX)>0.15)remote.sprite.setFlipX(remote.targetX<nextX);
      remote.lastVisualX=nextX;remote.lastVisualY=nextY;
      remote.label.setPosition(nextX, nextY - 28).setDepth(nextY + 50);
    }
    // Mantém barras e nomes alinhados ao movimento físico dos monstros em todos os frames.
    if(this.monsters) this.monsters.getChildren().forEach(monster=>{
      this.drawMonsterBar(monster);
      if(monster.active){
        const moving=Math.hypot(monster.body?.velocity?.x||0,monster.body?.velocity?.y||0)>3;
        const phase=time/(monster.enemyType==="rune-wisp"?360:520)+(monster.spawnIndex||0)*1.4;
        if(monster.enemyType==="rune-wisp"){monster.setDisplaySize(monster.visualWidth*(1+Math.sin(phase)*.025),monster.visualHeight*(1+Math.cos(phase)*.025));monster.setAngle(Math.sin(phase*.7)*4);}
        else if(monster.enemyType==="stone-sentinel"){monster.setDisplaySize(monster.visualWidth,monster.visualHeight);monster.setAngle(moving?Math.sin(phase*.45)*2:Math.sin(phase*.25)*.8);}
        else {const squash=1+Math.sin(phase)*.035;monster.setDisplaySize(monster.visualWidth*squash,monster.visualHeight/squash);}
        monster.nameLabel?.setPosition(monster.x,monster.y-(monster.displayHeight||48)*.58).setDepth(monster.y+50);
      }
    });
    if(this.regionalBoss&&!this.regionalBoss.defeated){
      const boss=this.regionalBoss;
      boss.sprite.setDepth(boss.sprite.y+35);
      boss.aura.setPosition(boss.x,boss.y);
      boss.nameLabel.setPosition(boss.x,boss.y-62);
    }
    if(!this.player?.body)return;
    if(this.inventoryOpen){
      this.touchAttackRequested=false;this.touchInteractRequested=false;
      this.player.setVelocity(0,0);
      if(Phaser.Input.Keyboard.JustDown(this.keys.ESC) || Phaser.Input.Keyboard.JustDown(this.keys.I)){
        window.AetheriaBackend?.closeInventory?.();
      }
      return;
    }
    if(Phaser.Input.Keyboard.JustDown(this.keys.I)){
      window.AetheriaBackend?.openInventory?.();
      this.player.setVelocity(0,0);
      return;
    }
    const active=document.activeElement;
    const typing=active && (active.matches("input,textarea,select") || active.isContentEditable);
    if(typing || this.playerRespawning){this.player.setVelocity(0,0);return;}
    if(this.dialogueOpen){
      this.player.setVelocity(0,0);
      if(Phaser.Input.Keyboard.JustDown(this.keys.E) || Phaser.Input.Keyboard.JustDown(this.keys.ESC) || this.touchInteractRequested){
        this.touchInteractRequested=false;
        this.closeNpcDialog();
      }
      return;
    }
    if(Phaser.Input.Keyboard.JustDown(this.keys.E)||this.touchInteractRequested){this.touchInteractRequested=false;if(this.findNearbyPortal()){this.transitionMap();return;}if(this.interactWithNpc())return;if(this.interactWithHerb())return;if(this.interactWithRune())return;}
    this.findNearbyPortal();
    this.findNearbyNpc();
    this.findNearbyHerb();
    this.findNearbyRune();
    const inArena=this.isInArena(this.player.x,this.player.y);
    if(inArena!==this.wasInArena){
      this.wasInArena=inArena;
      if(this.locationLabel) this.locationLabel.textContent=inArena?"Arena de Aetheria":this.mapId==="bosque-antigo"?"Bosque Antigo":this.mapId==="ruinas-elyndor"?"Ruínas de Elyndor":"Vila de Aetheria";
      this.showCombatMessage(inArena
        ? "Você entrou na arena. O duelo está liberado!"
        : "Você saiu da arena. A vila é uma zona segura.");
    }
    this.updateMonsters(time);
    this.updateRegionalBoss(time);
    this.attackNearbyMonster(time);
    const left=this.cursors.left.isDown||this.keys.A.isDown||this.touchAxisX<-.18,right=this.cursors.right.isDown||this.keys.D.isDown||this.touchAxisX>.18,up=this.cursors.up.isDown||this.keys.W.isDown||this.touchAxisY<-.18,down=this.cursors.down.isDown||this.keys.S.isDown||this.touchAxisY>.18;
    const speed=this.keys.SHIFT.isDown||this.touchRunning?205:this.player.speed;
    let vx=(right?1:0)-(left?1:0),vy=(down?1:0)-(up?1:0),len=Math.hypot(vx,vy)||1;
    vx=vx/len*speed;vy=vy/len*speed;
    this.player.setVelocity(vx,vy).setDepth(this.player.y+30);
    const moving=Math.hypot(vx,vy)>1;
    const desiredAnimation=!moving?this.playerVisualKey+"-idle":(speed>this.player.speed+1?this.playerVisualKey+"-run":this.playerVisualKey+"-walk");
    if(this.player.anims.currentAnim?.key!==desiredAnimation)this.player.play(desiredAnimation,true);
    if(Math.abs(vx)>1)this.player.setFlipX(vx<0);
    if(time>=(this.nextPositionSyncAt||0)){
      this.nextPositionSyncAt=time+100;
      window.AetheriaBackend?.sendPosition({x:this.player.x,y:this.player.y,map_id:this.mapId});
    }
    this.player.setAngle(vx<0?-4:vx>0?4:0);
  }
}
new Phaser.Game({type:Phaser.AUTO,parent:"game",width:960,height:540,backgroundColor:"#527b58",pixelArt:true,antialias:false,roundPixels:true,physics:{default:"arcade",arcade:{debug:false}},scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.CENTER_BOTH},render:{powerPreference:"high-performance",pixelArt:true},scene:[WorldScene]});
})();