(() => {
"use strict";
const TILE=32, MAP_W=72, MAP_H=48, WORLD_W=MAP_W*TILE, WORLD_H=MAP_H*TILE;
const WEAPON_STATS={
 wooden_sword:{damage:22,range:66,cooldown:620,color:0xd7d5bd,texture:"weapon-wooden"},
 iron_sword:{damage:42,range:74,cooldown:560,color:0xe2edf2,texture:"weapon-iron"},
 greatsword:{damage:76,range:98,cooldown:980,color:0xe9b96b,texture:"weapon-greatsword"},
 oak_staff:{damage:34,range:132,cooldown:720,color:0x83d8ee,texture:"weapon-oak-staff",magic:true},
 twin_daggers:{damage:28,range:58,cooldown:520,color:0xc9e3e9,texture:"weapon-daggers"},
 battle_axe:{damage:62,range:84,cooldown:850,color:0xd89a6b,texture:"weapon-axe"},
 rune_staff:{damage:88,range:145,cooldown:820,color:0x9c8cff,texture:"weapon-rune-staff",magic:true}
};
class WorldScene extends Phaser.Scene {
  constructor(){super("WorldScene")}
  getAvatarTexture(appearance,equipment={}){
    const avatar=window.AetheriaAvatar;
    if(!avatar)return "player";
    const safe=avatar.sanitize(appearance||avatar.defaults);
    const gear=equipment&&typeof equipment==="object"?equipment:{};
    const raw=JSON.stringify({appearance:safe,equipment:gear});
    let hash=2166136261;for(let i=0;i<raw.length;i++){hash^=raw.charCodeAt(i);hash=Math.imul(hash,16777619);}
    const key="avatar-"+(hash>>>0).toString(16);
    if(!this.textures.exists(key)){
      const frameWidth=64,frameHeight=80,frameCount=12,canvas=document.createElement("canvas");
      canvas.width=frameWidth*frameCount;canvas.height=frameHeight;
      const ctx=canvas.getContext("2d");
      for(let frame=0;frame<frameCount;frame++){
        const frameCanvas=document.createElement("canvas");frameCanvas.width=frameWidth;frameCanvas.height=frameHeight;
        avatar.draw(frameCanvas,safe,frame,gear);ctx.drawImage(frameCanvas,frame*frameWidth,0);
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
    this.inBossCave=Boolean(data.inBossCave)&&this.mapId==="ruinas-elyndor";
    this.mapTransitioning=false;
    this.createTextures(); this.createWeaponTextures(); this.createEquipmentTextures(); this.drawWorld(); this.createAmbientAtmosphere(); this.createAmbientCreatures(); this.createNatureEffects(); this.createStreetDetails(); this.createPlayer(data.appearance,data.equipment||{}); if(Number.isFinite(data.x)&&Number.isFinite(data.y))this.player.setPosition(data.x,data.y); this.setEquippedWeapon(data.weaponKey||"wooden_sword"); if(this.inBossCave){this.villagers=this.physics.add.group();this.herbNodes=[];this.runeNodes=[];}else{this.createVillagers();this.createHerbNodes();this.createRuneNodes();} this.createMonsters(); this.createPortals();
    this.cameras.main.setBounds(0,0,WORLD_W,WORLD_H);
    this.cameras.main.startFollow(this.player,true,.085,.085); this.setCameraZoom(1.25);
    const audioToggle=document.getElementById("ambient-audio-toggle");
    if(audioToggle){audioToggle.textContent="♫ Som desligado";audioToggle.setAttribute("aria-pressed","false");audioToggle.onclick=()=>this.toggleAmbientAudio();}
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{if(this.ambientMusicEvent){this.ambientMusicEvent.remove(false);this.ambientMusicEvent=null;}if(this.audioContext){this.audioMaster?.gain?.setTargetAtTime(.0001,this.audioContext.currentTime,.08);this.audioContext.close?.().catch?.(()=>{});this.audioContext=null;}});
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
    this.physics.add.collider(this.villagers,this.obstacles);
    this.physics.add.collider(this.villagers,this.villagers);
    // Monstros não bloqueiam fisicamente o jogador: evita prendê-lo quando cercado.
    this.physics.add.overlap(this.player,this.monsters);
    this.physics.add.collider(this.monsters,this.obstacles);
    const regionName=this.inBossCave?"CAVERNA DE ELYNDOR":this.mapId==="bosque-antigo"?"BOSQUE ANTIGO":this.mapId==="ruinas-elyndor"?"RUÍNAS DE ELYNDOR":"VILA DE AETHERIA";
    const regionSubtitle=this.inBossCave?"O Guardião desperta nas profundezas...":this.mapId==="bosque-antigo"?"Uma floresta esquecida...":this.mapId==="ruinas-elyndor"?"Pedras antigas guardam ecos de outra era...":"Uma nova jornada começa...";
    this.add.text(18,18,regionName,{fontFamily:"Georgia,serif",fontSize:"13px",color:"#e7e0b9",stroke:"#17251d",strokeThickness:4,letterSpacing:2}).setScrollFactor(0).setDepth(1000);
    this.add.text(18,39,regionSubtitle,{fontFamily:"Arial",fontSize:"10px",color:"#c0d0b9",stroke:"#17251d",strokeThickness:3}).setScrollFactor(0).setDepth(1000);
    this.remotePlayers = new Map();
    this.locationLabel = document.querySelector(".location-card strong");
    if(this.locationLabel)this.locationLabel.textContent=this.inBossCave?"Caverna de Elyndor":this.mapId==="bosque-antigo"?"Bosque Antigo":this.mapId==="ruinas-elyndor"?"Ruínas de Elyndor":"Vila de Aetheria";
    this.dialoguePanel=document.getElementById("npc-dialogue");
    this.dialogueTitle=document.getElementById("npc-dialogue-title");
    this.dialogueText=document.getElementById("npc-dialogue-text");
    this.questAcceptButton=document.getElementById("npc-quest-accept");
    this.dialogueOpen=false;
    this.inventoryOpen=false;
    this.inventoryPanel=document.getElementById("inventory-panel");
    this.currentNpcQuestKey=null;
    if(this.questAcceptButton)this.questAcceptButton.addEventListener("click",()=>this.acceptCurrentQuest());
    this.weaponShopButton=document.getElementById("npc-weapon-shop");
    if(this.weaponShopButton)this.weaponShopButton.addEventListener("click",()=>window.AetheriaBackend?.openWeaponShop?.());
    const dialogueClose=document.getElementById("npc-dialogue-close");
    if(dialogueClose)dialogueClose.addEventListener("click",()=>this.closeNpcDialog());
    if(this.dialoguePanel)this.dialoguePanel.hidden=true;
    this.wasInArena = false;
    window.AetheriaWorld = {
      setWeapon: (weaponKey) => this.setEquippedWeapon(weaponKey),
      setEquipment: (equipment) => this.setEquippedEquipment(equipment),
      setAppearance: (appearance) => { this.playerAppearance=window.AetheriaAvatar?.sanitize?.(appearance)||appearance; if(this.player?.active){const texture=this.getAvatarTexture(this.playerAppearance,this.equippedItems);this.playerVisualKey=texture;this.player.setTexture(texture,0).play(texture+"-idle");this.player.setDisplaySize(36,46);} },
      setZoom: (value) => this.setCameraZoom(value),
      setLocalPosition: (x, y) => {
        if (Number.isFinite(x) && Number.isFinite(y)) this.player.setPosition(
          Phaser.Math.Clamp(x, 16, WORLD_W - 16),
          Phaser.Math.Clamp(y, 16, WORLD_H - 16)
        );
      },
      loadMap: (mapId,x,y,progress) => {
        const nextMap=["bosque-antigo","ruinas-elyndor"].includes(mapId)?mapId:"aetheria-village";
        if(nextMap===this.mapId&&!this.inBossCave){this.player.setPosition(Phaser.Math.Clamp(x,16,WORLD_W-16),Phaser.Math.Clamp(y,16,WORLD_H-16));return;}
        this.scene.restart({mapId:nextMap,x,y,progress,appearance:this.playerAppearance,weaponKey:this.weaponKey,inBossCave:false});
      },
      getLocalPosition: () => ({ x: this.player.x, y: this.player.y }),
      updateRemotePlayer: (data) => this.updateRemotePlayer(data),
      syncRemotePlayers: (players) => this.syncRemotePlayers(players),
      applyServerHp: (hp,maxHp) => this.applyServerHp(hp,maxHp),
      loadQuestData: (data) => this.loadQuestData(data),
      setWeaponShopOpen: (open) => {
        this.weaponShopOpen=Boolean(open);
        this.inventoryOpen=this.weaponShopOpen;
        if(this.inventoryPanel)this.inventoryPanel.hidden=true;
        if(this.inventoryOpen)this.player.setVelocity(0,0);
      },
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
    const loading=document.getElementById("game-loading");if(loading){window.setTimeout(()=>{loading.classList.add("is-hidden");const p=loading.querySelector("p"),small=loading.querySelector("small");if(p)p.textContent="Preparando o mundo...";if(small)small.textContent="Carregando cenário e aventureiros";},280);}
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
    g.clear();g.fillStyle(0x1b2b2c,1);g.fillCircle(16,18,13);g.fillStyle(0x4c9a83,1);g.fillEllipse(16,17,17,18);g.fillStyle(0x9ce7bd,1);g.fillCircle(11,14,3);g.fillCircle(21,14,3);g.fillStyle(0x203a34,1);g.fillCircle(11,14,1.2);g.fillCircle(21,14,1.2);g.fillStyle(0x76c7a4,1);g.fillEllipse(16,25,9,3);g.generateTexture("boss-minion-visual",32,32);
    // Arte aprimorada dos monstros e do Guardião: texturas únicas, sem substituir texturas em uso.
    const paintVisual=(key,w,h,paint)=>{
      if(this.textures.exists(key))return;
      const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
      const c=canvas.getContext("2d");paint(c,w,h);this.textures.addCanvas(key,canvas);
    };
    paintVisual("slime-visual",96,72,(c)=>{
      c.fillStyle="rgba(8,20,15,.3)";c.beginPath();c.ellipse(48,64,34,6,0,0,Math.PI*2);c.fill();
      const grad=c.createRadialGradient(32,20,3,48,39,39);grad.addColorStop(0,"#e3f4ad");grad.addColorStop(.48,"#91c56b");grad.addColorStop(1,"#416b4a");
      c.fillStyle=grad;c.beginPath();c.moveTo(12,55);c.quadraticCurveTo(4,31,25,17);c.quadraticCurveTo(47,2,69,17);c.quadraticCurveTo(92,31,84,55);c.quadraticCurveTo(72,68,48,66);c.quadraticCurveTo(22,68,12,55);c.fill();c.strokeStyle="#31583b";c.lineWidth=3;c.stroke();
      c.fillStyle="rgba(255,255,220,.45)";c.beginPath();c.ellipse(31,23,10,5,-.5,0,Math.PI*2);c.fill();
      c.fillStyle="#fff4d8";c.beginPath();c.ellipse(35,40,7,9,0,0,Math.PI*2);c.ellipse(61,40,7,9,0,0,Math.PI*2);c.fill();
      c.fillStyle="#263d30";c.beginPath();c.arc(37,42,3.4,0,Math.PI*2);c.arc(59,42,3.4,0,Math.PI*2);c.fill();
      c.strokeStyle="#36563c";c.lineWidth=2;c.beginPath();c.arc(48,49,6,.2,Math.PI-.2);c.stroke();
    });
    paintVisual("stone-sentinel-visual",96,112,(c)=>{
      c.fillStyle="rgba(4,12,14,.4)";c.beginPath();c.ellipse(48,103,34,7,0,0,Math.PI*2);c.fill();
      const grad=c.createLinearGradient(15,15,80,100);grad.addColorStop(0,"#c1c9bb");grad.addColorStop(.5,"#778b82");grad.addColorStop(1,"#344b4a");
      c.fillStyle=grad;c.beginPath();c.moveTo(25,31);c.lineTo(15,48);c.lineTo(21,88);c.lineTo(35,99);c.lineTo(63,99);c.lineTo(78,86);c.lineTo(82,46);c.lineTo(69,29);c.closePath();c.fill();c.strokeStyle="#304543";c.lineWidth=4;c.stroke();
      c.fillStyle="#596f68";c.beginPath();c.moveTo(25,35);c.lineTo(33,17);c.lineTo(48,26);c.lineTo(62,15);c.lineTo(73,36);c.lineTo(68,61);c.lineTo(28,61);c.closePath();c.fill();c.stroke();
      c.fillStyle="#263d40";c.fillRect(29,42,13,9);c.fillRect(54,42,13,9);
      c.shadowColor="#a9f4dd";c.shadowBlur=12;c.fillStyle="#b6ffdf";c.fillRect(32,44,7,4);c.fillRect(57,44,7,4);c.shadowBlur=0;
      c.fillStyle="#4b625e";c.beginPath();c.moveTo(20,60);c.lineTo(8,76);c.lineTo(19,91);c.lineTo(34,78);c.closePath();c.fill();c.beginPath();c.moveTo(76,60);c.lineTo(88,76);c.lineTo(77,91);c.lineTo(62,78);c.closePath();c.fill();
      c.fillStyle="#344744";c.fillRect(31,84,13,17);c.fillRect(52,84,13,17);
    });
    paintVisual("rune-wisp-visual",88,104,(c)=>{
      c.fillStyle="rgba(23,90,99,.2)";c.beginPath();c.ellipse(44,91,25,7,0,0,Math.PI*2);c.fill();
      c.shadowColor="#64e6df";c.shadowBlur=18;c.fillStyle="rgba(70,203,198,.22)";c.beginPath();c.arc(44,48,34,0,Math.PI*2);c.fill();c.shadowBlur=0;
      c.fillStyle="#286d78";c.beginPath();c.moveTo(44,4);c.lineTo(76,40);c.lineTo(65,75);c.lineTo(44,91);c.lineTo(23,75);c.lineTo(12,40);c.closePath();c.fill();c.strokeStyle="#a1f4e5";c.lineWidth=3;c.stroke();
      const core=c.createRadialGradient(33,29,2,44,48,28);core.addColorStop(0,"#f4fff0");core.addColorStop(.4,"#a4f6dc");core.addColorStop(1,"#42aab2");
      c.fillStyle=core;c.beginPath();c.ellipse(44,48,20,29,0,0,Math.PI*2);c.fill();
      c.fillStyle="#17434c";c.beginPath();c.ellipse(36,47,3,5,0,0,Math.PI*2);c.ellipse(52,47,3,5,0,0,Math.PI*2);c.fill();
      c.fillStyle="#b8fff0";[[14,24],[74,61],[20,76],[68,15]].forEach(([x,y])=>{c.beginPath();c.arc(x,y,2.5,0,Math.PI*2);c.fill();});
    });
         paintVisual("rootling-visual",88,76,(c)=>{
       c.fillStyle="rgba(8,20,12,.28)";c.beginPath();c.ellipse(44,68,30,5,0,0,Math.PI*2);c.fill();
       c.fillStyle="#76583c";c.beginPath();c.moveTo(24,58);c.lineTo(29,30);c.lineTo(43,18);c.lineTo(59,28);c.lineTo(67,58);c.lineTo(56,67);c.lineTo(31,66);c.closePath();c.fill();
       c.strokeStyle="#3c6841";c.lineWidth=5;c.beginPath();c.moveTo(30,40);c.lineTo(14,26);c.moveTo(58,39);c.lineTo(74,22);c.stroke();
       c.fillStyle="#5e9c55";c.beginPath();c.arc(14,24,8,0,Math.PI*2);c.arc(74,20,9,0,Math.PI*2);c.fill();
       c.fillStyle="#dff4b0";c.beginPath();c.arc(35,43,5,0,Math.PI*2);c.arc(53,43,5,0,Math.PI*2);c.fill();
       c.fillStyle="#263c2b";c.beginPath();c.arc(36,44,2,0,Math.PI*2);c.arc(52,44,2,0,Math.PI*2);c.fill();
       c.strokeStyle="#3b5130";c.lineWidth=3;c.beginPath();c.arc(44,53,6,.15,Math.PI-.15);c.stroke();
     });
     paintVisual("moss-brute-visual",104,112,(c)=>{
       c.fillStyle="rgba(9,18,12,.35)";c.beginPath();c.ellipse(52,103,38,7,0,0,Math.PI*2);c.fill();
       const grad=c.createLinearGradient(18,18,85,100);grad.addColorStop(0,"#b0b77a");grad.addColorStop(.55,"#647e4d");grad.addColorStop(1,"#344d38");
       c.fillStyle=grad;c.beginPath();c.moveTo(26,25);c.lineTo(12,47);c.lineTo(20,91);c.lineTo(38,103);c.lineTo(68,103);c.lineTo(87,89);c.lineTo(92,45);c.lineTo(76,24);c.closePath();c.fill();c.strokeStyle="#344a34";c.lineWidth=4;c.stroke();
       c.fillStyle="#4c6841";c.beginPath();c.moveTo(18,39);c.lineTo(2,63);c.lineTo(20,78);c.lineTo(36,58);c.closePath();c.fill();c.beginPath();c.moveTo(86,38);c.lineTo(102,63);c.lineTo(84,80);c.lineTo(68,58);c.closePath();c.fill();
       c.fillStyle="#d9e5a0";c.beginPath();c.ellipse(38,47,7,9,0,0,Math.PI*2);c.ellipse(66,47,7,9,0,0,Math.PI*2);c.fill();
       c.fillStyle="#293d2c";c.beginPath();c.arc(39,49,3,0,Math.PI*2);c.arc(65,49,3,0,Math.PI*2);c.fill();
       c.fillStyle="#7c9a58";for(let i=0;i<7;i++){c.beginPath();c.arc(18+i*11,25+(i%2)*8,5,0,Math.PI*2);c.fill();}
     });
     paintVisual("spore-wisp-visual",88,100,(c)=>{
       c.fillStyle="rgba(30,92,66,.2)";c.beginPath();c.ellipse(44,87,24,6,0,0,Math.PI*2);c.fill();
       c.shadowColor="#b5f08d";c.shadowBlur=18;c.fillStyle="rgba(150,213,111,.2)";c.beginPath();c.arc(44,48,33,0,Math.PI*2);c.fill();c.shadowBlur=0;
       c.fillStyle="#789d58";c.beginPath();c.moveTo(44,8);c.quadraticCurveTo(83,25,71,65);c.lineTo(44,88);c.lineTo(17,65);c.quadraticCurveTo(5,25,44,8);c.fill();c.strokeStyle="#d4ef9c";c.lineWidth=3;c.stroke();
       c.fillStyle="#d7f3a1";c.beginPath();c.arc(44,47,17,0,Math.PI*2);c.fill();
       c.fillStyle="#38553c";c.beginPath();c.arc(37,47,3,0,Math.PI*2);c.arc(51,47,3,0,Math.PI*2);c.fill();
       c.fillStyle="#e9ffc0";[[12,30],[75,25],[19,71],[68,74],[44,4]].forEach(([x,y])=>{c.beginPath();c.arc(x,y,3,0,Math.PI*2);c.fill();});
     });
     paintVisual("thorn-beast-visual",104,88,(c)=>{
       c.fillStyle="rgba(13,18,12,.32)";c.beginPath();c.ellipse(52,79,39,6,0,0,Math.PI*2);c.fill();
       c.fillStyle="#6b6041";c.beginPath();c.moveTo(13,55);c.lineTo(21,29);c.lineTo(42,18);c.lineTo(77,22);c.lineTo(93,43);c.lineTo(87,66);c.lineTo(62,75);c.lineTo(26,70);c.closePath();c.fill();c.strokeStyle="#3e4832";c.lineWidth=4;c.stroke();
       c.fillStyle="#b29b63";c.beginPath();c.moveTo(24,30);c.lineTo(10,5);c.lineTo(39,22);c.closePath();c.fill();c.beginPath();c.moveTo(76,24);c.lineTo(96,4);c.lineTo(89,36);c.closePath();c.fill();
       c.fillStyle="#e8d58d";c.beginPath();c.arc(38,44,5,0,Math.PI*2);c.arc(68,44,5,0,Math.PI*2);c.fill();
       c.fillStyle="#522f25";c.beginPath();c.arc(39,44,2,0,Math.PI*2);c.arc(67,44,2,0,Math.PI*2);c.fill();
       c.strokeStyle="#a6a36c";c.lineWidth=4;c.beginPath();c.moveTo(23,56);c.lineTo(8,66);c.moveTo(80,56);c.lineTo(96,66);c.stroke();
     });
paintVisual("elyndor-guardian-visual",160,176,(c)=>{
      c.fillStyle="rgba(3,13,17,.45)";c.beginPath();c.ellipse(80,164,53,8,0,0,Math.PI*2);c.fill();
      c.shadowColor="#63e2d1";c.shadowBlur=20;c.fillStyle="rgba(64,190,177,.16)";c.beginPath();c.arc(80,82,65,0,Math.PI*2);c.fill();c.shadowBlur=0;
      const armor=c.createLinearGradient(25,40,135,150);armor.addColorStop(0,"#c1d0bd");armor.addColorStop(.45,"#6d8982");armor.addColorStop(1,"#263f45");
      c.fillStyle=armor;c.beginPath();c.moveTo(54,48);c.lineTo(27,67);c.lineTo(13,126);c.lineTo(43,151);c.lineTo(80,164);c.lineTo(117,151);c.lineTo(147,126);c.lineTo(133,67);c.lineTo(106,48);c.closePath();c.fill();c.strokeStyle="#1c3b40";c.lineWidth=5;c.stroke();
      c.fillStyle="#3d6263";c.beginPath();c.moveTo(49,65);c.lineTo(80,54);c.lineTo(111,65);c.lineTo(103,121);c.lineTo(80,143);c.lineTo(57,121);c.closePath();c.fill();c.stroke();
      c.fillStyle="#a7b8a8";c.beginPath();c.moveTo(29,62);c.lineTo(9,42);c.lineTo(23,24);c.lineTo(55,45);c.lineTo(56,70);c.closePath();c.fill();c.stroke();
      c.beginPath();c.moveTo(131,62);c.lineTo(151,42);c.lineTo(137,24);c.lineTo(105,45);c.lineTo(104,70);c.closePath();c.fill();c.stroke();
      c.fillStyle="#607b76";c.beginPath();c.moveTo(51,25);c.lineTo(61,8);c.lineTo(73,19);c.lineTo(80,2);c.lineTo(89,19);c.lineTo(101,8);c.lineTo(109,27);c.lineTo(102,59);c.lineTo(80,70);c.lineTo(58,59);c.closePath();c.fill();c.stroke();
      c.fillStyle="#203c43";c.fillRect(58,34,44,20);c.shadowColor="#ffb66b";c.shadowBlur=14;c.fillStyle="#ffcc83";c.fillRect(65,40,9,4);c.fillRect(86,40,9,4);c.shadowBlur=0;
      c.fillStyle="#67d8ca";c.beginPath();c.moveTo(80,61);c.lineTo(91,83);c.lineTo(80,103);c.lineTo(69,83);c.closePath();c.fill();
      c.fillStyle="#263c42";c.fillRect(48,126,24,35);c.fillRect(88,126,24,35);c.fillStyle="#aab9a8";c.fillRect(42,151,32,11);c.fillRect(86,151,32,11);
      // Entalhes, rebites e placas sobrepostas dão leitura de armadura antiga.
      c.strokeStyle="rgba(220,235,211,.72)";c.lineWidth=2;c.beginPath();c.moveTo(32,75);c.lineTo(43,88);c.lineTo(36,112);c.moveTo(128,75);c.lineTo(117,88);c.lineTo(124,112);c.stroke();
      c.strokeStyle="#b2c6a8";c.lineWidth=2.5;c.beginPath();c.moveTo(57,78);c.lineTo(80,88);c.lineTo(103,78);c.moveTo(59,112);c.lineTo(80,125);c.lineTo(101,112);c.stroke();
      c.fillStyle="#d5e6c5";[[34,79],[126,79],[43,132],[117,132],[80,114]].forEach(([x,y])=>{c.beginPath();c.arc(x,y,2.6,0,Math.PI*2);c.fill();});
      c.fillStyle="#344f50";c.beginPath();c.moveTo(31,64);c.lineTo(18,79);c.lineTo(32,88);c.lineTo(43,72);c.closePath();c.fill();
      c.beginPath();c.moveTo(129,64);c.lineTo(142,79);c.lineTo(128,88);c.lineTo(117,72);c.closePath();c.fill();
      c.strokeStyle="#75e5d4";c.lineWidth=3;c.beginPath();c.moveTo(80,65);c.lineTo(80,98);c.moveTo(70,83);c.lineTo(80,91);c.lineTo(90,83);c.stroke();
      c.shadowColor="#77e8d7";c.shadowBlur=18;c.fillStyle="rgba(117,232,215,.5)";c.beginPath();c.arc(80,82,5,0,Math.PI*2);c.fill();c.shadowBlur=0;
    });
    g.destroy();
  }
  createAmbientAtmosphere(){
    // Pequenos pontos de luz dão escala e movimento ao cenário sem competir com a ação.
    const seedBase=this.mapId==="bosque-antigo"?731:this.mapId==="ruinas-elyndor"?193:419;
    let seed=seedBase;
    const rand=()=>{seed=(seed*48271)%2147483647;return(seed-1)/2147483646;};
    const palette=this.mapId==="ruinas-elyndor"?[0x9bded0,0xb8c8a0]:this.mapId==="bosque-antigo"?[0xd8e99a,0xb4d8a4]:[0xffe4a0,0xc4e8b0];
    const motes=this.add.group();
    for(let i=0;i<22;i++){
      const x=rand()*WORLD_W,y=rand()*WORLD_H;
      const radius=1.1+rand()*1.8;
      const mote=this.add.circle(x,y,radius,palette[i%palette.length],.18+rand()*.2).setDepth(y+2);
      motes.add(mote);
      this.tweens.add({targets:mote,y:y-7-rand()*12,alpha:.05+rand()*.2,scale:1.35,duration:2300+rand()*2600,delay:rand()*1800,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    }
    this.ambientMotes=motes;
    // Vinheta de luz muito suave acompanha a região, sem escurecer a área jogável.
    const tint=this.mapId==="ruinas-elyndor"?0x8bc9c1:this.mapId==="bosque-antigo"?0x9acb83:0xe5d59a;
    const glow=this.add.circle(36*TILE+16,24*TILE+16,250,tint,.035).setDepth(-850);
    this.tweens.add({targets:glow,alpha:.055,scale:1.08,duration:4200,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
  }
  createAmbientCreatures(){
    if(this.inBossCave)return;
    const makeCritter=(key,paint)=>{
      if(this.textures.exists(key))return;
      const canvas=document.createElement("canvas");canvas.width=64;canvas.height=48;
      const c=canvas.getContext("2d");paint(c);this.textures.addCanvas(key,canvas);
    };
    makeCritter("aetheria-fox",(c)=>{
      c.fillStyle="rgba(8,18,15,.22)";c.beginPath();c.ellipse(32,40,20,4,0,0,Math.PI*2);c.fill();
      c.fillStyle="#b98758";c.beginPath();c.ellipse(29,27,16,9,0,0,Math.PI*2);c.fill();
      c.fillStyle="#e1c99d";c.beginPath();c.ellipse(44,20,8,8,0,0,Math.PI*2);c.fill();
      c.fillStyle="#8e6546";c.beginPath();c.moveTo(39,14);c.lineTo(39,5);c.lineTo(46,13);c.moveTo(47,14);c.lineTo(55,7);c.lineTo(52,18);c.fill();
      c.fillStyle="#29352e";c.beginPath();c.arc(46,19,1.4,0,Math.PI*2);c.fill();
      c.fillStyle="#e6d6b6";c.beginPath();c.moveTo(19,25);c.quadraticCurveTo(5,17,12,10);c.quadraticCurveTo(22,14,24,23);c.fill();
      c.strokeStyle="#62452f";c.lineWidth=2;c.beginPath();c.moveTo(24,33);c.lineTo(22,39);c.moveTo(38,33);c.lineTo(40,39);c.stroke();
    });
    makeCritter("aetheria-rabbit",(c)=>{
      c.fillStyle="rgba(8,18,15,.2)";c.beginPath();c.ellipse(31,41,15,3,0,0,Math.PI*2);c.fill();
      c.fillStyle="#d8d0bd";c.beginPath();c.ellipse(29,29,13,9,0,0,Math.PI*2);c.arc(42,23,7,0,Math.PI*2);c.fill();
      c.fillStyle="#c69b9a";c.beginPath();c.ellipse(39,9,3,10,-.2,0,Math.PI*2);c.ellipse(47,10,3,10,.2,0,Math.PI*2);c.fill();
      c.fillStyle="#f1b5ad";c.beginPath();c.arc(45,23,1.2,0,Math.PI*2);c.fill();
      c.fillStyle="#fff0dc";c.beginPath();c.arc(17,27,4,0,Math.PI*2);c.fill();
      c.strokeStyle="#887f70";c.lineWidth=2;c.beginPath();c.moveTo(23,35);c.lineTo(22,40);c.moveTo(36,35);c.lineTo(37,40);c.stroke();
    });
    makeCritter("aetheria-bird",(c)=>{
      c.fillStyle="rgba(8,18,15,.18)";c.beginPath();c.ellipse(31,39,12,3,0,0,Math.PI*2);c.fill();
      c.fillStyle="#6b9e9a";c.beginPath();c.ellipse(30,27,12,8,0,0,Math.PI*2);c.arc(42,23,6,0,Math.PI*2);c.fill();
      c.fillStyle="#d8bd79";c.beginPath();c.moveTo(47,23);c.lineTo(56,26);c.lineTo(47,28);c.fill();
      c.fillStyle="#e5d7a8";c.beginPath();c.ellipse(27,25,8,4,-.5,0,Math.PI*2);c.fill();
      c.fillStyle="#20352f";c.beginPath();c.arc(43,21,1.2,0,Math.PI*2);c.fill();
      c.strokeStyle="#765c42";c.lineWidth=2;c.beginPath();c.moveTo(28,34);c.lineTo(27,39);c.moveTo(35,34);c.lineTo(36,39);c.stroke();
    });
    const count=this.mapId==="bosque-antigo"?7:this.mapId==="ruinas-elyndor"?3:5;
    let seed=this.mapId==="bosque-antigo"?1291:this.mapId==="ruinas-elyndor"?7741:3329;
    const rand=()=>{seed=(seed*48271)%2147483647;return(seed-1)/2147483646;};
    const species=this.mapId==="bosque-antigo"?["aetheria-fox","aetheria-rabbit","aetheria-bird"]:this.mapId==="ruinas-elyndor"?["aetheria-bird","aetheria-fox"]:["aetheria-rabbit","aetheria-bird","aetheria-fox"];
    this.ambientCreatures=[];
    for(let i=0;i<count;i++){
      const kind=species[i%species.length],x=(10+rand()*50)*TILE,y=(10+rand()*28)*TILE;
      const creature=this.add.image(x,y,kind).setDisplaySize(kind==="aetheria-bird"?23:29,kind==="aetheria-bird"?18:22).setAlpha(.9).setOrigin(.5,.82).setDepth(y+12);
      creature.critterKind=kind;creature.setFlipX(rand()>.5);this.ambientCreatures.push(creature);
      const wander=()=>{
        if(!creature.active||!this.scene.isActive())return;
        const nx=Phaser.Math.Clamp(creature.x+(rand()-.5)*(kind==="aetheria-bird"?250:170),7*TILE,65*TILE);
        const ny=Phaser.Math.Clamp(creature.y+(rand()-.5)*(kind==="aetheria-bird"?180:120),8*TILE,41*TILE);
        creature.setFlipX(nx<creature.x);
        const hopY=kind==="aetheria-rabbit"?creature.y-9:ny;
        this.tweens.add({targets:creature,x:nx,y:hopY,angle:kind==="aetheria-bird"?(rand()-.5)*7:(rand()-.5)*4,duration:(kind==="aetheria-bird"?1800:2800)+rand()*2200,ease:"Sine.easeInOut",yoyo:kind==="aetheria-rabbit",onComplete:()=>{
          if(!creature.active)return;creature.setY(ny).setAngle(0);
          this.time.delayedCall(900+rand()*2200,wander);
        }});
      };
      this.time.delayedCall(500+i*540,wander);
    }
  }
  createNatureEffects(){
    if(this.inBossCave)return;
    this.windTrees=this.windTrees||[];
    const pool=this.mapId==="bosque-antigo"?{x:18*TILE+16,y:25*TILE+16,w:190,h:66}:this.mapId==="ruinas-elyndor"?{x:36*TILE+16,y:15*TILE+16,w:150,h:48}:{x:37*TILE+16,y:30*TILE+16,w:168,h:54};
    const water=this.add.ellipse(pool.x,pool.y,pool.w,pool.h,this.mapId==="ruinas-elyndor"?0x568f91:0x397f78,.28).setDepth(pool.y+1);
    water.setStrokeStyle(3,this.mapId==="ruinas-elyndor"?0xa3d9ca:0x9bd9b4,.32);
    this.add.ellipse(pool.x,pool.y-2,pool.w*.78,pool.h*.58,0x9bd9cf,.12).setDepth(pool.y+2);
    for(let i=0;i<4;i++){
      const ripple=this.add.ellipse(pool.x-45+i*27,pool.y-7+(i%2)*12,25+(i%2)*10,3,0xd2f5d8,.32).setDepth(pool.y+3);
      this.tweens.add({targets:ripple,x:pool.x+50-i*18,alpha:.04,scaleX:1.8,duration:3200+i*420,delay:i*650,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    }
    const leafKey="aetheria-wind-leaf";
    if(!this.textures.exists(leafKey)){
      const canvas=document.createElement("canvas");canvas.width=20;canvas.height=14;const c=canvas.getContext("2d");
      c.fillStyle="#b6c77b";c.beginPath();c.moveTo(2,7);c.quadraticCurveTo(8,-1,18,5);c.quadraticCurveTo(12,15,2,7);c.fill();
      c.strokeStyle="#e0dda0";c.lineWidth=1;c.beginPath();c.moveTo(3,7);c.lineTo(16,6);c.stroke();this.textures.addCanvas(leafKey,canvas);
    }
    this.windLeaves=[];
    const bounds=this.mapId==="bosque-antigo"?{x1:5*TILE,x2:67*TILE,y1:5*TILE,y2:43*TILE}:this.mapId==="aetheria-village"?{x1:5*TILE,x2:67*TILE,y1:5*TILE,y2:43*TILE}:{x1:5*TILE,x2:67*TILE,y1:5*TILE,y2:43*TILE};
    for(let i=0;i<12;i++){
      const leaf=this.add.image(bounds.x1+Math.random()*(bounds.x2-bounds.x1),bounds.y1+Math.random()*(bounds.y2-bounds.y1),leafKey).setScale(.45+Math.random()*.45).setAlpha(.45+Math.random()*.25).setDepth(500);
      this.windLeaves.push(leaf);
      const drift=()=>{
        if(!leaf.active||!this.scene.isActive())return;
        leaf.setPosition(bounds.x1+Math.random()*(bounds.x2-bounds.x1),bounds.y1+Math.random()*(bounds.y2-bounds.y1)).setAlpha(.55).setAngle(Math.random()*360);
        this.tweens.add({targets:leaf,x:leaf.x+85+Math.random()*100,y:leaf.y+22+(Math.random()*34),angle:leaf.angle+220,alpha:.05,duration:5200+Math.random()*2600,ease:"Sine.easeInOut",onComplete:drift});
      };
      this.time.delayedCall(i*430,drift);
    }
  }
  createStreetDetails(){
    if(this.inBossCave)return;
    const drawTexture=(key,paint)=>{
      if(this.textures.exists(key))return;
      const canvas=document.createElement("canvas");canvas.width=48;canvas.height=48;
      const c=canvas.getContext("2d");paint(c);this.textures.addCanvas(key,canvas);
    };
    drawTexture("aetheria-crate",(c)=>{
      c.fillStyle="rgba(7,15,12,.25)";c.beginPath();c.ellipse(24,43,18,4,0,0,Math.PI*2);c.fill();
      c.fillStyle="#70492f";c.fillRect(7,14,34,27);c.fillStyle="#a8794d";c.fillRect(10,17,28,21);
      c.strokeStyle="#543723";c.lineWidth=3;c.strokeRect(9,16,30,23);c.beginPath();c.moveTo(11,18);c.lineTo(37,37);c.moveTo(37,18);c.lineTo(11,37);c.stroke();
      c.strokeStyle="#d1a46a";c.lineWidth=2;c.beginPath();c.moveTo(9,23);c.lineTo(39,23);c.moveTo(9,32);c.lineTo(39,32);c.stroke();
    });
    drawTexture("aetheria-barrel",(c)=>{
      c.fillStyle="rgba(7,15,12,.25)";c.beginPath();c.ellipse(24,43,16,4,0,0,Math.PI*2);c.fill();
      c.fillStyle="#825638";c.beginPath();c.moveTo(12,10);c.quadraticCurveTo(5,25,12,40);c.lineTo(36,40);c.quadraticCurveTo(43,25,36,10);c.closePath();c.fill();
      c.fillStyle="#b17b4e";c.fillRect(13,12,22,26);c.fillStyle="#67452f";c.fillRect(10,14,28,4);c.fillRect(10,33,28,4);
      c.strokeStyle="#d2a36a";c.lineWidth=2;c.beginPath();c.moveTo(17,13);c.lineTo(17,36);c.moveTo(31,13);c.lineTo(31,36);c.stroke();
    });
    const placements=this.mapId==="aetheria-village"?[
      [17,25,"aetheria-crate"],[48,25,"aetheria-barrel"],[26,35,"aetheria-barrel"],[55,30,"aetheria-crate"]
    ]:this.mapId==="bosque-antigo"?[
      [16,18,"aetheria-crate"],[57,29,"aetheria-barrel"],[30,34,"aetheria-crate"]
    ]:[
      [15,25,"aetheria-crate"],[56,25,"aetheria-crate"],[36,41,"aetheria-barrel"]
    ];
    placements.forEach(([tx,ty,key],i)=>{
      const x=tx*TILE+16,y=ty*TILE+16;
      this.add.ellipse(x,y+9,31,9,0x101a18,.2).setDepth(y+1);
      this.add.image(x,y,key).setDisplaySize(31,31).setDepth(y+12);
      if(i%2===0&&this.mapId!=="ruinas-elyndor"){
        const flower=this.add.image(x+19,y+5,"flower").setScale(.55).setDepth(y+14);
        this.tweens.add({targets:flower,angle:4,duration:2100+i*150,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
      }
    });
    if(this.mapId==="aetheria-village"){
      [[14,28],[58,27],[28,15],[46,35]].forEach(([tx,ty],i)=>{
        const x=tx*TILE+16,y=ty*TILE+16;
        const post=this.add.rectangle(x,y-7,4,18,0x68482f).setDepth(y+8);
        this.add.rectangle(x,y-15,25,12,i%2?0x8b5940:0x9a7849).setStrokeStyle(2,0xe2c58c).setDepth(y+9);
        this.add.text(x,y-15,["VILA","FEIRA","LAR","PRAÇA"][i],{fontFamily:"Georgia,serif",fontSize:"5px",fontStyle:"bold",color:"#fff0c8"}).setOrigin(.5).setDepth(y+10);
        post.setDepth(y+8);
      });
    }
  }
  initAmbientAudio(){
    if(this.audioContext)return this.audioContext;
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx)return null;
    this.audioContext=new AudioCtx();
    this.audioMaster=this.audioContext.createGain();this.audioMaster.gain.value=.0001;this.audioMaster.connect(this.audioContext.destination);
    this.audioEnabled=false;return this.audioContext;
  }
  toggleAmbientAudio(){
    const button=document.getElementById("ambient-audio-toggle");
    const ctx=this.initAmbientAudio();if(!ctx){if(button)button.textContent="Som indisponível";return;}
    this.audioEnabled=!this.audioEnabled;
    if(this.audioEnabled){
      ctx.resume?.();this.audioMaster.gain.setTargetAtTime(.32,ctx.currentTime,.45);
      this.startAmbientMusic();
      if(button){button.textContent="♫ Som ligado";button.setAttribute("aria-pressed","true");}
    }else{
      this.audioMaster.gain.setTargetAtTime(.0001,ctx.currentTime,.2);
      if(this.ambientMusicEvent){this.ambientMusicEvent.remove(false);this.ambientMusicEvent=null;}
      if(button){button.textContent="♫ Som desligado";button.setAttribute("aria-pressed","false");}
    }
  }
  startAmbientMusic(){
    if(!this.audioEnabled||this.ambientMusicEvent)return;
    const notes=[196,220,261.63,293.66,261.63,220,174.61,196],ctx=this.audioContext;
    let index=0;
    const playNote=()=>{
      if(!this.audioEnabled||!ctx||ctx.state!=="running")return;
      const now=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
      osc.type="sine";osc.frequency.value=notes[index%notes.length];filter.type="lowpass";filter.frequency.value=780;
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.075,now+.16);gain.gain.exponentialRampToValueAtTime(.0001,now+1.8);
      osc.connect(filter);filter.connect(gain);gain.connect(this.audioMaster);osc.start(now);osc.stop(now+1.9);index++;
    };
    playNote();this.ambientMusicEvent=this.time.addEvent({delay:1750,loop:true,callback:playNote});
  }
  playGameSound(kind="hit"){
    if(!this.audioEnabled||!this.audioContext||this.audioContext.state!=="running")return;
    const ctx=this.audioContext,now=ctx.currentTime;
    const presets=kind==="boss"?[110,164.81,220]:kind==="magic"?[440,587.33,783.99]:[220,293.66,369.99];
    presets.forEach((frequency,i)=>{
      const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type=i===0?"triangle":"sine";
      osc.frequency.setValueAtTime(frequency,now);osc.frequency.exponentialRampToValueAtTime(frequency*(kind==="boss"?.72:1.35),now+.22);
      gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(kind==="boss"?.11:.055,now+.018);gain.gain.exponentialRampToValueAtTime(.0001,now+.3);
      osc.connect(gain);gain.connect(this.audioMaster);osc.start(now);osc.stop(now+.32);
    });
  }
  drawGround(){
    if(this.inBossCave){const key="ground-elyndor-cave";if(!this.textures.exists(key)){const canvas=document.createElement("canvas");canvas.width=WORLD_W;canvas.height=WORLD_H;const ctx=canvas.getContext("2d",{alpha:false});const base=ctx.createLinearGradient(0,0,WORLD_W,WORLD_H);base.addColorStop(0,"#172528");base.addColorStop(.5,"#293b3b");base.addColorStop(1,"#101a20");ctx.fillStyle=base;ctx.fillRect(0,0,WORLD_W,WORLD_H);let seed=8417;const rand=()=>{seed=(seed*48271)%2147483647;return(seed-1)/2147483646;};for(let i=0;i<2600;i++){const x=rand()*WORLD_W,y=rand()*WORLD_H,r=2+rand()*17;ctx.fillStyle=rand()>.5?"rgba(151,171,153,.10)":"rgba(3,12,16,.24)";ctx.beginPath();ctx.ellipse(x,y,r*1.6,r,rand()*Math.PI,0,Math.PI*2);ctx.fill();}const glow=ctx.createRadialGradient(36*TILE+16,34*TILE+16,30,36*TILE+16,34*TILE+16,330);glow.addColorStop(0,"rgba(74,183,164,.19)");glow.addColorStop(1,"rgba(4,12,17,.5)");ctx.fillStyle=glow;ctx.fillRect(0,0,WORLD_W,WORLD_H);this.textures.addCanvas(key,canvas);}this.add.image(0,0,key).setOrigin(0).setDepth(-1000);return;}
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
      for(let i=0;i<(this.mapId==="bosque-antigo"?620:950);i++){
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
      for(let i=0;i<(this.mapId==="bosque-antigo"?850:4200);i++){
        const x=rand()*WORLD_W,y=rand()*WORLD_H;
        ctx.fillStyle=this.mapId==="ruinas-elyndor"?"rgba(225,220,190,.10)":"rgba(232,237,190,.12)";
        ctx.fillRect(x,y,1+rand()*2,1+rand()*2);
      }
      // Pequenos detalhes orgânicos e marcas de material quebram a repetição do piso.
      const detailCount=this.mapId==="bosque-antigo"?1250:900;
      for(let i=0;i<detailCount;i++){
        const x=rand()*WORLD_W,y=rand()*WORLD_H;
        const onRoad=(y>23*TILE&&y<26*TILE)||(x>35*TILE&&x<38*TILE);
        if(onRoad&&rand()>.18)continue;
        if(this.mapId==="ruinas-elyndor"){
          ctx.save();ctx.translate(x,y);ctx.rotate(rand()*Math.PI);
          ctx.strokeStyle=rand()>.5?"rgba(222,218,190,.16)":"rgba(25,39,42,.2)";
          ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(2+rand()*5,1+rand()*3);ctx.stroke();ctx.restore();
        }else if(rand()>.28){
          const shade=rand()>.5?"rgba(19,53,31,.28)":"rgba(195,211,129,.22)";
          ctx.strokeStyle=shade;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x,y+3);ctx.quadraticCurveTo(x-3,y-2,x-2-rand()*3,y-5);ctx.moveTo(x+2,y+3);ctx.quadraticCurveTo(x+4,y-1,x+3+rand()*3,y-4);ctx.stroke();
        }else{
          ctx.fillStyle="rgba(228,215,174,.2)";ctx.beginPath();ctx.ellipse(x,y,1+rand()*2,.8+rand(),rand()*Math.PI,0,Math.PI*2);ctx.fill();
        }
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
    if(this.inBossCave){const cx=36*TILE+16,cy=34*TILE+16;this.add.ellipse(cx,cy,760,590,0x243a39,.48).setDepth(-900);this.add.ellipse(cx,cy,680,520,0x35514a,.16).setDepth(-890);const walls=this.add.graphics().setDepth(-10);walls.lineStyle(42,0x101b20,1).strokeRoundedRect(cx-330,cy-258,660,516,112);walls.lineStyle(10,0x71877a,.9).strokeRoundedRect(cx-309,cy-237,618,474,96);walls.lineStyle(3,0x9cc3a8,.28).strokeRoundedRect(cx-296,cy-224,592,448,88);const addBlock=(x,y,w,h,color=0x263b3a)=>{const block=this.add.rectangle(x,y,w,h,color,1).setStrokeStyle(5,0x617b70,.95);this.obstacles.add(block);block.body.setSize(w,h);return block;};addBlock(cx,cy-268,660,42);addBlock(cx-202,cy+268,250,42);addBlock(cx+202,cy+268,250,42);addBlock(cx-338,cy,42,530);addBlock(cx+338,cy,42,530);this.bossBlockers=[];const addPillar=(x,y,scale=1)=>{const base=this.add.ellipse(x,y+13,58*scale,25*scale,0x101a1b,.58).setDepth(y+4);const pillar=this.add.image(x,y,"ruin-pillar").setScale(1.15*scale).setTint(0x70857a).setDepth(y+18);this.obstacles.add(this.add.rectangle(x,y+7,34*scale,30*scale,0x334842,.01).setStrokeStyle(3,0x7b9b89,.55));this.bossBlockers.push({x,y:y+6,radius:27*scale});const rune=this.add.image(x,y-22,"ruin-crystal").setScale(.52*scale).setTint(0x75d9c5).setAlpha(.76).setDepth(y+25);this.tweens.add({targets:rune,alpha:.35,angle:360,duration:6500,repeat:-1});return {base,pillar,rune};};[[cx-238,cy-166,1.05],[cx+238,cy-166,1.05],[cx-250,cy+164,1.1],[cx+250,cy+164,1.1],[cx-130,cy-8,.82],[cx+130,cy+8,.82]].forEach(p=>addPillar(...p));[[cx-286,cy-92],[cx+286,cy-92],[cx-286,cy+92],[cx+286,cy+92]].forEach(([x,y],i)=>{const glow=this.add.circle(x,y,68,0x54c8b5,.1).setDepth(y+3);this.add.image(x,y,"lantern").setScale(1.35).setTint(0x9af0dc).setDepth(y+20);this.tweens.add({targets:glow,alpha:.23,scale:1.3,duration:1450+i*110,yoyo:true,repeat:-1});});this.add.circle(cx,cy,220,0x56b8a9,.045).setStrokeStyle(4,0x73d9c7,.38).setDepth(cy-4);this.add.circle(cx,cy,146,0x6ac9b8,.025).setStrokeStyle(2,0xa1ead6,.28).setDepth(cy-3);for(let i=0;i<18;i++){const a=i*Math.PI*2/18,rr=292;const crystal=this.add.image(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*.72,"ruin-crystal").setScale(.42+(i%3)*.09).setTint(i%2?0x73cbb9:0x8c9e88).setAlpha(.65).setDepth(cy+Math.sin(a)*rr*.72+20);this.tweens.add({targets:crystal,angle:crystal.angle+(i%2?12:-12),alpha:.35,duration:1700+i*45,yoyo:true,repeat:-1});}this.add.text(cx,cy-300,"CÂMARA DO GUARDIÃO",{fontFamily:"Georgia,serif",fontSize:"19px",color:"#d5f4e5",stroke:"#102023",strokeThickness:5,letterSpacing:3}).setOrigin(.5).setDepth(cy+320);
// Estalactites, rochas e poças luminosas dão profundidade à câmara sem bloquear o caminho.
     const caveDecor=this.add.graphics().setDepth(-5);
     for(let i=0;i<34;i++){
       const side=i%2===0?-1:1,px=cx+side*(285+(i%5)*7),py=cy-226+Math.floor(i/2)*27;
       caveDecor.fillStyle(i%3===0?0x425552:0x263a3b,.9);
       caveDecor.fillPoints([{x:px-9,y:py-13},{x:px+10,y:py-10},{x:px+2,y:py+18+(i%4)*5}],true);
       caveDecor.lineStyle(2,0x81978a,.28).lineBetween(px-4,py-8,px+1,py+8);
     }
     for(let i=0;i<22;i++){
       const px=cx-292+(i*137)%584,py=cy-205+(i*83)%410;
       if(Math.abs(px-cx)<92&&Math.abs(py-cy)<80)continue;
       const pool=this.add.ellipse(px,py,28+(i%4)*10,11+(i%3)*5,i%2?0x3b9c91:0x547e83,.12).setDepth(-4);
       pool.setStrokeStyle(2,i%2?0x72d9c5:0x91b9b1,.2);
       if(i%3===0){const mote=this.add.circle(px,py,3,0xa6f5df,.55).setDepth(1);this.tweens.add({targets:mote,y:py-12,alpha:.08,duration:1400+i*35,yoyo:true,repeat:-1});}
     }
     // Fendas antigas no piso, desenhadas em traços irregulares.
     for(let i=0;i<18;i++){
       const px=cx-270+(i*97)%540,py=cy-190+(i*113)%380;
       if(Math.abs(px-cx)<115&&Math.abs(py-cy)<90)continue;
       const crack=this.add.graphics().setDepth(-2);
       crack.lineStyle(2,0x0c191c,.45).beginPath().moveTo(px,py);
       crack.lineTo(px+7+(i%4)*4,py+9);crack.lineTo(px+2+(i%3)*7,py+19+(i%5)*3);crack.strokePath();
       crack.lineStyle(1,0x9bb3a0,.18).lineBetween(px+2,py+2,px+7,py+9);
     }
     // Arcos rúnicos concêntricos sob o Guardião.
     const altar=this.add.graphics().setDepth(cy-2);
     altar.lineStyle(5,0x6ec8b4,.22).strokeCircle(cx,cy,112);
     altar.lineStyle(2,0xb2e8d1,.3).strokeCircle(cx,cy,96);
     altar.lineStyle(2,0x70c9b7,.2).strokeCircle(cx,cy,78);
     for(let i=0;i<12;i++){const a=i*Math.PI/6,rx=cx+Math.cos(a)*104,ry=cy+Math.sin(a)*104;altar.lineStyle(3,0x9ce8d2,.38).lineBetween(rx-Math.cos(a)*8,ry-Math.sin(a)*8,rx+Math.cos(a)*8,ry+Math.sin(a)*8);}
     const altarGlow=this.add.circle(cx,cy,122,0x52c9b0,.035).setDepth(cy-1);
     this.tweens.add({targets:altarGlow,alpha:.11,scale:1.12,duration:1800,yoyo:true,repeat:-1});
     // Cristais maiores nas paredes laterais e iluminação quente nas entradas.
     [[cx-300,cy-176],[cx+300,cy-176],[cx-300,cy+176],[cx+300,cy+176]].forEach(([px,py],i)=>{
       const shard=this.add.image(px,py,"ruin-crystal").setScale(.78).setTint(i%2?0x7dd8c8:0x9ab7a2).setAlpha(.82).setDepth(py+12);
       const halo=this.add.circle(px,py,34,0x65cdbb,.09).setDepth(py+5);
       this.tweens.add({targets:[shard,halo],alpha:.35,scale:1.16,duration:1650+i*140,yoyo:true,repeat:-1});
     });
     this.obstacles.refresh();return;}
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
      // Acabamento final nas fachadas: telhas marcadas, vigas, molduras e detalhes de madeira.
      if(["house","inn","smith","hut","shop","bakery","apothecary","tailor"].includes(kind)){
        c.strokeStyle="rgba(255,218,164,.42)";c.lineWidth=1.4;
        for(let row=0;row<4;row++){const yy=17+row*7;c.beginPath();c.moveTo(25-row*3,yy+17);c.lineTo(64,yy-7);c.lineTo(103+row*3,yy+17);c.stroke();}
        c.strokeStyle="rgba(45,31,27,.42)";c.lineWidth=1;
        for(let row=0;row<3;row++){c.beginPath();c.moveTo(35-row*3,18+row*7);c.lineTo(35-row*3,25+row*7);c.moveTo(93+row*3,18+row*7);c.lineTo(93+row*3,25+row*7);c.stroke();}
        c.strokeStyle="#49372d";c.lineWidth=3;c.beginPath();c.moveTo(20,50);c.lineTo(20,86);c.moveTo(108,50);c.lineTo(108,86);c.stroke();
        c.fillStyle="rgba(255,229,184,.22)";c.fillRect(23,87,38,2);
      }
      c.strokeStyle="rgba(255,239,196,.28)";c.lineWidth=2;c.beginPath();c.moveTo(19,44);c.lineTo(64,17);c.lineTo(108,44);c.stroke();
      this.textures.addCanvas(key,canvas);
    };
    const buildingSets=this.mapId==="aetheria-village"?[
      [11,10,"aetheria-northwest-home","house"],[22,10,"aetheria-north-inn","inn"],[49,10,"aetheria-northeast-shop","shop"],[61,10,"aetheria-east-home","house"],
      [9,18,"aetheria-west-apothecary","apothecary"],[20,18,"aetheria-west-home","house"],[52,18,"aetheria-east-tailor","tailor"],[63,18,"aetheria-east-guard","smith"],
      [10,32,"aetheria-southwest-home","house"],[22,32,"aetheria-south-bakery","bakery"],[50,32,"aetheria-south-smith","smith"],[62,32,"aetheria-southeast-home","house"],
      [15,40,"aetheria-farmhouse","house"],[29,40,"aetheria-south-inn","inn"],[45,40,"aetheria-south-home","house"],[58,40,"aetheria-east-cottage","house"]
    ]:this.mapId==="bosque-antigo"?[
      [10,10,"forest-west-hut","hut"],[23,10,"forest-gatherer-hut","hut"],[48,10,"forest-hidden-cabin","hut"],[62,10,"forest-east-hut","hut"],
      [9,18,"forest-watch-hut","hut"],[63,18,"forest-herbalist-hut","hut"],
      [10,32,"forest-ranger-cabin","hut"],[31,39,"forest-old-shrine","shrine"],[49,39,"forest-watch-cabin","hut"],[63,32,"forest-woodcutter-hut","hut"],
      [35,10,"forest-ancient-hut","hut"],[57,31,"forest-shrine","shrine"]
    ]:[
      [10,10,"elyndor-northwest-sanctum","ruin"],[22,10,"elyndor-north-archive","ruin"],[50,10,"elyndor-north-tower","tower"],[62,10,"elyndor-northeast-tower","tower"],
      [10,19,"elyndor-west-crypt","ruin"],[62,19,"elyndor-east-gate","ruin"],
      [10,32,"elyndor-west-tower","tower"],[62,32,"elyndor-east-sanctum","ruin"],
      [10,40,"elyndor-southwest-archive","ruin"],[22,40,"elyndor-south-crypt","ruin"],[50,40,"elyndor-south-spire","tower"],[62,40,"elyndor-southeast-tower","tower"]
    ];
    buildingSets.forEach(([tx,ty,key,kind])=>buildingTexture(key,kind));
    buildingSets.forEach(([tx,ty,key,kind])=>{
      const x=tx*TILE+16,y=ty*TILE+16;
      const building=this.add.image(x,y,key).setOrigin(.5,.72).setDepth(y+34);
      building.setScale(kind==="tower"?1.12:kind==="ruin"?1.2:1.1);
      building.setData("structure",kind);
      this.obstacles.add(building);if(building.body)building.body.setSize(74,28).setOffset(27,76);
      const base=this.add.ellipse(x,y+19,kind==="tower"?94:108,19,0x10191b,.23).setDepth(y-2);
      building.setData("shadow",base);
    });
    props.forEach(([x,y,key])=>{
      if(buildingSets.some(([bx,by])=>Math.abs(bx-x)<3&&Math.abs(by-y)<3))return;
      const px=x*TILE+16,py=y*TILE+16;
      this.add.ellipse(px+3,py+12,key==="tree"?35:27,key==="tree"?12:8,0x101b20,.22).setDepth(py-2);
      const obj=this.add.image(px,py,key).setDepth(py+20);
      if(key==="tree"){obj.setOrigin(.5,.88).setScale(1.28);this.windTrees.push({sprite:obj,phase:px*.013+py*.009,amount:1.1});const trunk=this.add.rectangle(px,py+24,9,12,0x4c3828).setDepth(py+1);this.obstacles.add(trunk);if(trunk.body)trunk.body.setSize(8,10);obj.setDepth(py+42);}
      else if(["house","rock","ruin-wall","ruin-pillar","ruin-crystal"].includes(key))this.obstacles.add(obj);
    });
    // Pontos de vida: arbustos, flores, cogumelos e lanternas variam a silhueta do cenário.
    let decorSeed=this.mapId==="bosque-antigo"?771:this.mapId==="ruinas-elyndor"?338:119;
    const decorRand=()=>{decorSeed=(decorSeed*48271)%2147483647;return(decorSeed-1)/2147483646;};
    for(let i=0;i<(this.mapId==="bosque-antigo"?58:this.mapId==="ruinas-elyndor"?72:85);i++){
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
    // Cinturão florestal: árvores visíveis e troncos sólidos substituem a antiga borda invisível.
    if(!this.textures.exists("boundary-tree-visual")){
      const canvas=document.createElement("canvas");canvas.width=112;canvas.height=136;const c=canvas.getContext("2d");
      c.fillStyle="rgba(5,14,12,.34)";c.beginPath();c.ellipse(56,126,38,8,0,0,Math.PI*2);c.fill();
      c.fillStyle="#60452f";c.fillRect(47,82,18,43);c.fillStyle="#8b6842";c.fillRect(51,84,5,36);
      const blobs=[[56,43,35,"#244d35"],[34,59,25,"#2f633d"],[78,59,26,"#28583a"],[44,28,25,"#3c7545"],[70,26,27,"#356b40"],[56,12,20,"#477f4c"],[20,43,16,"#315f3a"],[91,43,16,"#2e603b"]];
      blobs.forEach(([x,y,r,color])=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();});
      c.fillStyle="rgba(185,216,135,.28)";[[39,26,7],[61,15,8],[78,40,7],[29,52,6],[63,55,8]].forEach(([x,y,r])=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();});
      c.strokeStyle="rgba(12,39,25,.65)";c.lineWidth=3;c.beginPath();c.arc(56,43,34,Math.PI*1.05,Math.PI*1.9);c.stroke();
      this.textures.addCanvas("boundary-tree-visual",canvas);
    }
    this.windTrees=[];
    const placeBoundaryTree=(tx,ty,variant=0)=>{
      const x=tx*TILE+16,y=ty*TILE+16,tree=this.add.image(x,y,"boundary-tree-visual").setOrigin(.5,.88).setDisplaySize(78+(variant%3)*7,96+(variant%2)*8).setDepth(y+70);this.windTrees.push({sprite:tree,phase:variant*.73,amount:1.2+(variant%3)*.25});
      tree.setTint(variant%2?0xc0d0b0:0xffffff);
      const trunk=this.add.rectangle(x,y+42,19,19,0x443729,.01).setDepth(y+5);
      this.obstacles.add(trunk);trunk.body.setSize(18,18);
      this.add.ellipse(x+3,y+45,42,12,0x091510,.22).setDepth(y+3);
    };
    let edgeVariant=0;
    for(let tx=2;tx<MAP_W-2;tx+=2){placeBoundaryTree(tx,1,edgeVariant++);placeBoundaryTree(tx+(tx%4===0?1:0),MAP_H-2,edgeVariant++);}
    for(let ty=4;ty<MAP_H-4;ty+=2){placeBoundaryTree(1,ty,edgeVariant++);placeBoundaryTree(MAP_W-2,ty+(ty%4===0?1:0),edgeVariant++);}
    [[1,1],[MAP_W-2,1],[1,MAP_H-2],[MAP_W-2,MAP_H-2]].forEach(([x,y])=>placeBoundaryTree(x,y,edgeVariant++));
    this.obstacles.refresh();
    this.add.graphics().lineStyle(8,0x2d4b37,.9).strokeRect(2,2,WORLD_W-4,WORLD_H-4).setDepth(WORLD_H+10);
    if(this.mapId==="aetheria-village"){const arenaX=31*TILE,arenaY=35*TILE,arenaW=12*TILE,arenaH=9*TILE;const arena=this.add.graphics().setDepth(4);arena.fillStyle(0x294b68,.34).fillRect(arenaX,arenaY,arenaW,arenaH);arena.lineStyle(5,0xa7d5e8,.95).strokeRect(arenaX,arenaY,arenaW,arenaH);this.add.text(arenaX+arenaW/2,arenaY+18,"ARENA DE AETHERIA",{fontFamily:"Georgia,serif",fontSize:"16px",color:"#e2f4ff",stroke:"#17334a",strokeThickness:5,letterSpacing:2}).setOrigin(.5).setDepth(8);}
    else if(this.mapId==="bosque-antigo"){const clearing=this.add.graphics().setDepth(4);clearing.fillStyle(0x293d2d,.42).fillEllipse(36*TILE+16,24*TILE+16,420,300);this.add.text(36*TILE+16,14*TILE,"BOSQUE ANTIGO",{fontFamily:"Georgia,serif",fontSize:"18px",color:"#e0e8c3",stroke:"#263523",strokeThickness:5,letterSpacing:2}).setOrigin(.5).setDepth(8);}
    else{const plaza=this.add.graphics().setDepth(4);plaza.fillStyle(0x3c4a4b,.5).fillCircle(36*TILE+16,24*TILE+16,190);plaza.lineStyle(5,0x9b9a82,.8).strokeCircle(36*TILE+16,24*TILE+16,155);this.add.text(36*TILE+16,18*TILE,"SANTUÁRIO ESQUECIDO",{fontFamily:"Georgia,serif",fontSize:"18px",color:"#d7d3b8",stroke:"#303b3b",strokeThickness:5,letterSpacing:2}).setOrigin(.5).setDepth(8);}
  }
  createWeaponTextures(){
    const specs=[
      ["weapon-wooden",0x9a7046,"wood"],["weapon-iron",0xb8c6d0,"sword"],
      ["weapon-greatsword",0xe5c47c,"great"],["weapon-oak-staff",0x7e583c,"staff"],
      ["weapon-daggers",0xd8e4e9,"daggers"],["weapon-axe",0xb77a55,"axe"],
      ["weapon-rune-staff",0x9d8bff,"rune"]
    ];
    specs.forEach(([key,color,kind])=>{
      const g=this.make.graphics({x:0,y:0,add:false});
      g.lineStyle(4,0x392b2c,1);g.lineBetween(16,44,16,12);
      if(kind==="staff"||kind==="rune"){
        g.lineStyle(5,color,1);g.lineBetween(16,45,16,10);
        g.fillStyle(color,1);g.fillCircle(16,8,kind==="rune"?8:6);
        if(kind==="rune"){g.lineStyle(2,0xe7e3ff,1);g.strokeCircle(16,8,11);}
      }else if(kind==="axe"){
        g.lineStyle(5,0x70452f,1);g.lineBetween(16,46,16,10);
        g.fillStyle(color,1);g.fillTriangle(16,10,31,15,24,29);g.fillTriangle(16,10,5,16,9,28);
      }else if(kind==="daggers"){
        g.lineStyle(3,color,1);g.lineBetween(9,43,9,12);g.lineBetween(23,43,23,12);
        g.fillStyle(0x75503b,1);g.fillRect(5,34,8,9);g.fillRect(19,34,8,9);
      }else{
        g.lineStyle(kind==="great"?7:5,color,1);g.lineBetween(16,44,16,8);
        g.fillStyle(color,1);
        if(kind==="great"){g.fillTriangle(16,0,5,15,27,15);g.fillTriangle(16,15,8,25,24,25);}
        else{g.fillTriangle(16,0,8,14,24,14);}
        g.lineStyle(3,0x654b38,1);g.lineBetween(8,32,24,32);
      }
      g.generateTexture(key,32,52);g.destroy();
    });
  }
  createEquipmentTextures(){
    const make=(key,paint)=>{if(this.textures.exists(key))return;const c=document.createElement("canvas");c.width=64;c.height=80;const ctx=c.getContext("2d");paint(ctx);this.textures.addCanvas(key,c);};
    make("gear-body-traveler_tunic",c=>{c.fillStyle="#8a6847";c.beginPath();c.moveTo(17,28);c.lineTo(47,28);c.lineTo(53,57);c.lineTo(43,62);c.lineTo(21,62);c.lineTo(11,57);c.closePath();c.fill();c.strokeStyle="#d7b77a";c.lineWidth=2;c.stroke();c.fillStyle="#d9c28c";c.fillRect(29,31,6,27);});
    make("gear-body-runic_mantle",c=>{c.fillStyle="#354b79";c.beginPath();c.moveTo(18,27);c.lineTo(46,27);c.lineTo(58,69);c.lineTo(43,63);c.lineTo(32,70);c.lineTo(21,63);c.lineTo(6,69);c.closePath();c.fill();c.strokeStyle="#a9a1f2";c.lineWidth=2;c.stroke();c.fillStyle="#d8c8ff";c.beginPath();c.arc(32,43,4,0,Math.PI*2);c.fill();});
    make("gear-feet-trail_boots",c=>{c.fillStyle="#6f4930";c.fillRect(19,59,10,13);c.fillRect(36,59,10,13);c.fillStyle="#c69a61";c.fillRect(18,68,12,4);c.fillRect(35,68,12,4);});
    make("gear-feet-stoneguard_boots",c=>{c.fillStyle="#66777b";c.fillRect(18,57,12,16);c.fillRect(34,57,12,16);c.fillStyle="#b8c9c4";c.fillRect(18,65,12,4);c.fillRect(34,65,12,4);c.strokeStyle="#d8e9df";c.strokeRect(18,57,12,16);c.strokeRect(34,57,12,16);});
    make("gear-amulet-copper_charm",c=>{c.strokeStyle="#bd8a45";c.lineWidth=2;c.beginPath();c.moveTo(32,27);c.lineTo(32,42);c.stroke();c.fillStyle="#d89b50";c.beginPath();c.arc(32,45,5,0,Math.PI*2);c.fill();});
    make("gear-amulet-elyndor_sigil",c=>{c.strokeStyle="#9ce9df";c.lineWidth=2;c.beginPath();c.moveTo(32,26);c.lineTo(32,39);c.stroke();c.fillStyle="#72d9d0";c.beginPath();c.moveTo(32,38);c.lineTo(39,45);c.lineTo(32,53);c.lineTo(25,45);c.closePath();c.fill();c.strokeStyle="#e0fff5";c.stroke();});
  }
  setEquippedEquipment(equipment){
    const slots=equipment&&typeof equipment==="object"&&!Array.isArray(equipment)?equipment:{};
    this.equippedItems={...slots};
    if(this.player?.active){
      const texture=this.getAvatarTexture(this.playerAppearance,this.equippedItems);
      this.playerVisualKey=texture;this.player.setTexture(texture,0).play(texture+"-idle").setDisplaySize(36,46);
    }
    for(const remote of this.remotePlayers?.values?.()||[])this.setRemoteEquipment(remote,remote.equipment||{});
  }
  setEquippedWeapon(weaponKey){
    this.weaponKey=WEAPON_STATS[weaponKey]?weaponKey:"wooden_sword";
    const texture=WEAPON_STATS[this.weaponKey].texture;
    if(this.weaponSprite?.active){const dir=this.player?.flipX?-1:1;this.weaponSprite.setTexture(texture).setVisible(true).setOrigin(.5,.84).setScale(.54).setAngle(52*dir).setPosition(this.player.x+dir*this.weaponHandOffset.x,this.player.y+this.weaponHandOffset.y); }
  }
  playPlayerAttack(time,target){
    const weapon=WEAPON_STATS[this.weaponKey]||WEAPON_STATS.wooden_sword;
    this.playerAttackingUntil=time+Math.min(weapon.cooldown,520);
    this.weaponCombo=(this.weaponCombo||0)+1;
    this.playGameSound(weapon.magic?"magic":"hit");
    const powerStrike=this.weaponCombo%3===0;
    const dir=this.player.flipX?-1:1;
    this.tweens.killTweensOf(this.player);
    this.tweens.add({targets:this.player,scaleX:.92,scaleY:1.08,angle:dir*7,duration:95,yoyo:true,ease:"Quad.easeOut"});
    if(this.weaponSprite?.active){
      const handX=this.player.x+dir*this.weaponHandOffset.x,handY=this.player.y+this.weaponHandOffset.y;this.weaponSprite.setVisible(true).setPosition(handX,handY).setFlipX(false).setOrigin(.5,.84);
      this.tweens.killTweensOf(this.weaponSprite);
      const startAngle=52*dir;const swingByKey={wooden_sword:78,iron_sword:84,greatsword:108,oak_staff:28,twin_daggers:92,battle_axe:105,rune_staff:34};const swing=(swingByKey[this.weaponKey]||78)*dir;this.weaponSprite.setAngle(startAngle).setScale(.54);this.tweens.add({targets:this.weaponSprite,angle:swing,y:handY-(this.weaponKey==="greatsword"||this.weaponKey==="battle_axe"?7:3),scale:weapon.magic?.66:this.weaponKey==="greatsword"?.74:.68,duration:Math.min(weapon.cooldown*(this.weaponKey==="twin_daggers"?.32:.48),360),yoyo:true,ease:this.weaponKey==="greatsword"||this.weaponKey==="battle_axe"?"Back.easeOut":"Cubic.easeOut",onComplete:()=>{if(this.weaponSprite?.active)this.weaponSprite.setAngle(startAngle).setScale(.54);}});
    }
    if(weapon.magic){
      const orb=this.add.circle(this.player.x+dir*15,this.player.y-7,6,powerStrike?0xf1d5ff:weapon.color,.95).setStrokeStyle(2,0xffffff,.9).setDepth(this.player.y+55);
      this.tweens.add({targets:orb,x:target?.x??this.player.x+dir*weapon.range,y:target?.y??this.player.y-12,scale:powerStrike?2.8:1.8,alpha:0,duration:260,onComplete:()=>orb.destroy()});
    }else{
      const arc=this.add.arc(this.player.x+dir*18,this.player.y-1,weapon.range*.48,210,330,false,weapon.color,.32).setStrokeStyle(powerStrike?7:4,weapon.color,.95).setDepth(this.player.y+58);
      arc.setScale(.45,.65);
      this.tweens.add({targets:arc,scaleX:1.35,scaleY:1.2,alpha:0,duration:230,onComplete:()=>arc.destroy()});
    }
    if(powerStrike&&target){
      const burst=this.add.circle(target.x,target.y,14,weapon.color,.22).setStrokeStyle(3,weapon.color,.9).setDepth(target.y+65);
      this.tweens.add({targets:burst,scale:2.8,alpha:0,duration:300,onComplete:()=>burst.destroy()});
    }
    return {damage:Math.round(weapon.damage*(powerStrike?1.35:1)),range:weapon.range,cooldown:weapon.cooldown,powerStrike};
  }
  animateMonsterAttack(monster){
    if(!monster?.active||monster.attackAnimating)return;
    monster.attackAnimating=true;
    const dir=this.player.x<monster.x?-1:1,baseAngle=monster.angle||0,baseScaleX=monster.scaleX,baseScaleY=monster.scaleY;
    const finish=()=>{if(monster.active){monster.setAngle(baseAngle).setScale(baseScaleX,baseScaleY);monster.attackAnimating=false;}};
    if(monster.enemyType==="rootling"){
      this.tweens.add({targets:monster,scaleX:baseScaleX*1.35,scaleY:baseScaleY*.72,angle:dir*22,duration:190,yoyo:true,ease:"Back.easeOut",onComplete:finish});
      const lash=this.add.arc(monster.x+dir*15,monster.y-8,34,dir>0?210:30,dir>0?330:150,false,0xb8e477,.85).setStrokeStyle(5,0xc9ef8b,.95).setDepth(monster.y+62);
      this.tweens.add({targets:lash,scaleX:1.7,alpha:0,duration:260,onComplete:()=>lash.destroy()});
    }else if(monster.enemyType==="moss-brute"){
      this.tweens.add({targets:monster,y:monster.y-15,scaleX:baseScaleX*1.14,scaleY:baseScaleY*1.12,duration:260,yoyo:true,hold:90,ease:"Quad.easeOut",onComplete:finish});
      const impact=this.add.circle(monster.x,monster.y+8,13,0x829c54,.22).setStrokeStyle(4,0xb6d77b,.95).setDepth(monster.y+58);
      this.tweens.add({targets:impact,scale:3.2,alpha:0,duration:360,onComplete:()=>impact.destroy()});
    }else if(monster.enemyType==="spore-wisp"){
      monster.setAlpha(.35);
      this.tweens.add({targets:monster,x:monster.x+dir*22,y:monster.y-12,alpha:1,angle:dir*18,duration:260,yoyo:true,ease:"Sine.easeInOut",onComplete:finish});
      const spores=this.add.circle(monster.x,monster.y,8,0xa7e6c4,.6).setStrokeStyle(2,0xe3ffd5,.9).setDepth(monster.y+60);
      this.tweens.add({targets:spores,scale:3,alpha:0,duration:320,onComplete:()=>spores.destroy()});
    }else if(monster.enemyType==="thorn-beast"){
      this.tweens.add({targets:monster,scaleX:baseScaleX*1.2,scaleY:baseScaleY*.82,angle:dir*28,x:monster.x+dir*10,duration:170,yoyo:true,ease:"Cubic.easeOut",onComplete:finish});
      const thorns=this.add.star(monster.x+dir*18,monster.y-8,5,4,12,0xc5a66a,.9).setDepth(monster.y+62);
      this.tweens.add({targets:thorns,angle:dir*145,scale:2.3,alpha:0,duration:300,onComplete:()=>thorns.destroy()});
    }else if(monster.enemyType==="slime"){
      this.tweens.add({targets:monster,scaleX:baseScaleX*1.42,scaleY:baseScaleY*.58,x:monster.x+dir*9,duration:150,yoyo:true,ease:"Back.easeOut",onComplete:finish});
      const glob=this.add.circle(monster.x+dir*18,monster.y-4,7,0x9bcb6b,.8).setStrokeStyle(2,0xd7f2a4,.9).setDepth(monster.y+60);
      this.tweens.add({targets:glob,x:this.player.x,y:this.player.y,scale:1.7,alpha:0,duration:240,onComplete:()=>glob.destroy()});
    }else if(monster.enemyType==="stone-sentinel"){
      this.tweens.add({targets:monster,angle:dir*12,scaleX:baseScaleX*1.1,scaleY:baseScaleY*.9,y:monster.y-8,duration:310,yoyo:true,hold:100,ease:"Cubic.easeIn",onComplete:finish});
      const crack=this.add.line(monster.x,monster.y+9,monster.x-15,monster.y+14,monster.x+15,monster.y+14,0xc4d1c1,.9).setLineWidth(4).setDepth(monster.y+58);
      this.tweens.add({targets:crack,alpha:0,scaleX:1.8,duration:360,onComplete:()=>crack.destroy()});
    }else if(monster.enemyType==="rune-wisp"){
      this.tweens.add({targets:monster,scaleX:baseScaleX*.78,scaleY:baseScaleY*1.18,angle:dir*25,alpha:.55,duration:210,yoyo:true,ease:"Sine.easeInOut",onComplete:finish});
      const bolt=this.add.circle(monster.x,monster.y,7,0x85e9df,.9).setStrokeStyle(3,0xd8fff5,.95).setDepth(monster.y+60);
      this.tweens.add({targets:bolt,x:this.player.x,y:this.player.y,scale:2.2,alpha:0,duration:300,onComplete:()=>bolt.destroy()});
    }else{
      this.tweens.add({targets:monster,angle:baseAngle+dir*16,scaleX:baseScaleX*1.18,scaleY:baseScaleY*.88,duration:160,yoyo:true,ease:"Quad.easeOut",onComplete:finish});
      const slash=this.add.line(monster.x,monster.y-5,monster.x,monster.y-5,this.player.x,this.player.y,0xff9876,.9).setLineWidth(3).setDepth(monster.y+60);
      this.tweens.add({targets:slash,alpha:0,duration:190,onComplete:()=>slash.destroy()});
    }
  }
  animateBossAttack(boss,attackType){
    if(!boss?.sprite?.active)return;
    const sprite=boss.sprite,baseScaleX=1.0875,baseScaleY=1.1585;
    this.tweens.killTweensOf(sprite);
    const lunge=attackType==="rune_beam"?-28:attackType==="ground_burst"?-14:-22;
    this.tweens.add({targets:sprite,y:boss.y+lunge,scaleX:baseScaleX*(attackType==="rune_beam"?.82:1.12),scaleY:baseScaleY*(attackType==="rune_beam"?1.18:.9),angle:attackType==="rune_beam"?-12:7,duration:360,ease:"Cubic.easeOut",yoyo:true,hold:180,onComplete:()=>{if(sprite.active)sprite.setPosition(boss.x,boss.y).setDisplaySize(174,190).setAngle(0);}});
    const color=attackType==="rune_beam"?0x8ceaff:attackType==="ground_burst"?0xb58cff:0xffd18a;
    const ring=this.add.circle(boss.x,boss.y,38,color,.16).setStrokeStyle(6,color,.95).setDepth(boss.y+15);
    this.tweens.add({targets:ring,scale:attackType==="rune_beam"?3.4:5.4,alpha:0,duration:820,ease:"Cubic.easeOut",onComplete:()=>ring.destroy()});
    for(let i=0;i<10;i++){const angle=i*Math.PI/5,spark=this.add.circle(boss.x,boss.y,4,i%2?color:0xd5fff0,.95).setDepth(boss.y+30);this.tweens.add({targets:spark,x:boss.x+Math.cos(angle)*(105+i%3*24),y:boss.y+Math.sin(angle)*(105+i%3*24),alpha:0,scale:.25,duration:650+i%3*90,ease:"Cubic.easeOut",onComplete:()=>spark.destroy()});}
    if(attackType==="rune_beam"){const beam=this.add.rectangle(boss.x,boss.y,8,8,color,.9).setDepth(Math.max(boss.y,this.player.y)+8);this.tweens.add({targets:beam,scaleX:32,scaleY:2.4,alpha:0,duration:720,onComplete:()=>beam.destroy()});}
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
  createPlayer(appearance,equipment={}){this.playerAppearance=window.AetheriaAvatar?.sanitize?.(appearance)||appearance||window.AetheriaAvatar?.defaults;this.equippedItems=equipment&&typeof equipment==="object"?{...equipment}:{};const texture=this.getAvatarTexture(this.playerAppearance,this.equippedItems);this.player=this.physics.add.sprite(36*TILE+16,24*TILE+16,texture,0);this.player.setDisplaySize(36,46).setDepth(this.player.y+30).setCollideWorldBounds(true);this.player.body.setSize(17,17).setOffset(7,19);this.player.speed=145;this.player.play(texture+"-idle");this.playerVisualKey=texture;
    this.weaponKey="wooden_sword";this.weaponCombo=0;this.playerAttackingUntil=0;
    this.weaponHandOffset={x:8.5,y:7};this.weaponSprite=this.add.image(this.player.x+this.weaponHandOffset.x,this.player.y+this.weaponHandOffset.y,WEAPON_STATS.wooden_sword.texture).setOrigin(.5,.84).setScale(.54).setAngle(52).setDepth(this.player.y+38);this.equipmentLayers={};}
 
  createVillagers(){
    this.villagers=this.physics.add.group({allowGravity:false});
    const characters=this.mapId==="ruinas-elyndor"?[
      {x:32,y:20,name:"Selene",role:"Arqueóloga de Elyndor",questKey:"rune_research",dialogue:"Você chegou ao coração das Ruínas de Elyndor. Sou Selene, e estudo os símbolos que ainda brilham nestas pedras.\n\nPreciso que investigue três cristais rúnicos espalhados pela região. Aproxime-se deles e pressione E para registrar cada fragmento.\n\nTraga os registros para que eu possa decifrar a memória da cidade.",look:{skin:"#e8b99e",hair:"#392d43",hairStyle:"long",outfit:"#527f91",pants:"#34465c",shoes:"#493c48",eyes:"#4a8a91",accessory:"headband"}},
      {x:40,y:28,name:"Kael",role:"Explorador das Ruínas",questKey:"ruins_clearance",dialogue:"As Sentinelas de Pedra e as Fagulhas Rúnicas estão impedindo a exploração segura das ruínas.\n\nDerrote três criaturas desta região para reduzir a ameaça. O progresso será registrado quando o servidor confirmar cada vitória.\n\nO Guardião no centro da praça continua sendo o maior perigo.",look:{skin:"#c88e6c",hair:"#252b39",hairStyle:"short",outfit:"#a66a4d",pants:"#35445a",shoes:"#3c3540",eyes:"#3c5d6c",accessory:"none"}}
    ]:this.mapId==="bosque-antigo"?[
      {x:39,y:22,name:"Eldrin",role:"Guardião do Bosque",dialogue:"Poucos viajantes encontram o caminho até aqui.\n\nO Bosque Antigo guarda trilhas esquecidas e criaturas mais resistentes. Explore com cuidado e volte à vila pelo portal ao oeste.",look:{skin:"#9a684f",hair:"#d1c18d",hairStyle:"long",outfit:"#55734a",pants:"#4b5540",shoes:"#493b2d",eyes:"#668c75",accessory:"headband"}}
    ]:[
      {x:33,y:22,name:"Mira",role:"Guia de Aetheria",questKey:"slime_hunt",dialogue:"Bem-vindo à Vila de Aetheria!\n\nOs Lodos da Floresta estão se aproximando das estradas. Você pode ajudar a vila derrotando três deles?\n\nAceite a missão para registrar seu progresso e receber uma recompensa.",look:{skin:"#f0c5a2",hair:"#6b3d5a",hairStyle:"curly",outfit:"#547fc2",pants:"#354b70",shoes:"#59445a",eyes:"#557caa",accessory:"headband"}},
      {x:40,y:26,name:"Ferreiro",role:"Mestre das ferramentas",questKey:"herb_gathering",shop:true,shop:true,dialogue:"Saudações, aventureiro! Estou precisando de ervas silvestres para preparar suprimentos.\n\nEncontre e recolha três ervas espalhadas pela vila. Elas ficam marcadas no chão.\n\nAceite a tarefa para começar.",look:{skin:"#bd8568",hair:"#4b3028",hairStyle:"short",outfit:"#b56b4d",pants:"#4c4652",shoes:"#44352d",eyes:"#604c3d",accessory:"glasses"}},
      {x:31,y:27,name:"Guarda",role:"Sentinela da vila",dialogue:"Atenção, aventureiro! A vila é uma zona segura.\n\nOs duelos entre jogadores são permitidos somente dentro da Arena de Aetheria, ao sul. Fique atento aos seus arredores e mantenha sua vida em dia.",look:{skin:"#d9a47e",hair:"#342b2a",hairStyle:"short",outfit:"#54735f",pants:"#34443e",shoes:"#3b342e",eyes:"#405d53",accessory:"crown"}}
    ];
    characters.forEach((data,index)=>{
      const appearance=window.AetheriaAvatar?.sanitize?.(data.look)||window.AetheriaAvatar?.defaults;
      const texture=this.getAvatarTexture(appearance);
      const npc=this.villagers.create(data.x*TILE+16,data.y*TILE+16,texture,0);
      npc.setDisplaySize(36,46).setDepth(npc.y+30).setCollideWorldBounds(true);
      npc.body.setSize(17,17).setOffset(7,19);
      npc.setPushable(false);
      npc.npcData=data;npc.homeX=npc.x;npc.homeY=npc.y;
      npc.behavior=this.mapId==="aetheria-village"?["social","work","guard"][index%3]:this.mapId==="bosque-antigo"?["scout","watch"][index%2]:["research","patrol"][index%2];
      npc.wanderRadius=npc.behavior==="guard"?14:npc.behavior==="work"?28:npc.behavior==="scout"?76:this.mapId==="bosque-antigo"?48:this.mapId==="ruinas-elyndor"?52:64;
      npc.wanderSpeed=npc.behavior==="guard"?12:npc.behavior==="work"?15:npc.behavior==="scout"?25:18+(index%3)*4;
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
    if(!this.villagers||time<(this.nextVillagerUpdateAt||0))return;
    this.nextVillagerUpdateAt=time+140;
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
      if(!npc.nextEmoteAt)npc.nextEmoteAt=time+9000+Math.random()*9000;
      if(time>=npc.nextEmoteAt&&!this.dialogueOpen){
        npc.nextEmoteAt=time+14000+Math.random()*15000;
        const symbols={social:["✦","♥","…"],work:["⚒","✦","…"],guard:["!","✦"],scout:["✧","…"],watch:["✧","!"],research:["✦","⌕","…"]};
        const choices=symbols[npc.behavior]||["✦","…"];
        const emote=this.add.text(npc.x,npc.y-57,choices[Math.floor(Math.random()*choices.length)],{fontFamily:"Georgia,serif",fontSize:"15px",color:"#ffe5a3",stroke:"#26352b",strokeThickness:3}).setOrigin(.5).setDepth(npc.y+58);
        this.tweens.add({targets:emote,y:emote.y-17,alpha:0,duration:1250,ease:"Sine.easeOut",onComplete:()=>emote.destroy()});
      }
      const moving=Math.hypot(npc.body.velocity.x,npc.body.velocity.y)>2;
      const anim=moving?npc.appearanceKey+"-walk":npc.appearanceKey+"-idle";
      if(npc.anims.currentAnim?.key!==anim)npc.play(anim,true);
      if(Math.abs(npc.body.velocity.x)>1)npc.setFlipX(npc.body.velocity.x<0);
      npc.setAngle(moving?Math.sin(time/145+npc.homeX)*.7:Math.sin(time/610+npc.homeY)*.45);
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
    if(this.dialogueText){
       const quest=data.questKey?window.AetheriaBackend?.getQuestState?.(data.questKey):null;
       const completed=quest?.status==="completed";
       const completedLines={
         slime_hunt:"Você já concluiu a missão de afastar os Lodos da Floresta. A vila agradece sua ajuda!",
         herb_gathering:"As ervas já foram entregues e a tarefa está concluída. Obrigado por ajudar minha oficina!",
         rune_research:"Você já registrou os três cristais rúnicos. Sua pesquisa está completa, e a memória de Elyndor foi revelada!",
         ruins_clearance:"Você já derrotou as criaturas que ameaçavam as ruínas. A região está mais segura graças a você!"
       };
       this.dialogueText.textContent=completed?(completedLines[data.questKey]||"Você já completou esta missão. Muito obrigado pela ajuda!"):data.dialogue;
     }
    if(this.weaponShopButton)this.weaponShopButton.hidden=!data.shop;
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
    if(this.weaponShopButton)this.weaponShopButton.hidden=true;
    if(this.dialoguePanel)this.dialoguePanel.hidden=true;
  }
  interactWithNpc(){
    const npc=this.findNearbyNpc();
    if(npc){this.openNpcDialog(npc);return true;}
    return false;
  }
  createMonsters(){
    this.monsters = this.physics.add.group();
    this.monsterSpawns=this.inBossCave?[]:this.mapId==="ruinas-elyndor"?[
      {x:25*TILE+16,y:16*TILE+16,name:"Sentinela de Pedra",zoneName:"Pátio das Sentinelas",texture:"stone-sentinel",hp:145,xp:55,damage:12,speed:43,aggro:190,tint:0xc3c9c3},
      {x:47*TILE+16,y:17*TILE+16,name:"Fagulha Rúnica",zoneName:"Jardim dos Cristais",texture:"rune-wisp",hp:90,xp:50,damage:8,speed:86,aggro:255,tint:0xb5e8ef},
      {x:25*TILE+16,y:32*TILE+16,name:"Sentinela de Pedra",zoneName:"Galeria Soterrada",texture:"stone-sentinel",hp:145,xp:55,damage:12,speed:43,aggro:190,tint:0xc3c9c3},
      {x:47*TILE+16,y:31*TILE+16,name:"Fagulha Rúnica",zoneName:"Altar das Runas",texture:"rune-wisp",hp:90,xp:50,damage:8,speed:86,aggro:255,tint:0xb5e8ef}
    ]:this.mapId==="bosque-antigo"?[
      {x:22*TILE+16,y:13*TILE+16,name:"Broto Guardião",zoneName:"Clareira das Raízes",texture:"rootling",hp:115,xp:42,damage:11,speed:58},{x:49*TILE+16,y:14*TILE+16,name:"Fungo Errante",zoneName:"Pântano das Brumas",texture:"spore-wisp",hp:92,xp:44,damage:9,speed:82},{x:17*TILE+16,y:33*TILE+16,name:"Brutamonte Musgoso",zoneName:"Trilha dos Cogumelos",texture:"moss-brute",hp:185,xp:62,damage:15,speed:39,aggro:185},{x:58*TILE+16,y:32*TILE+16,name:"Fera Espinhosa",zoneName:"Ruínas Cobertas",texture:"thorn-beast",hp:132,xp:50,damage:13,speed:72,aggro:230}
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
    if(this.inBossCave)this.createRegionalBoss();
  }
  spawnMonster(spawn,index){
    const monster=this.monsters.create(spawn.x,spawn.y,spawn.texture||"slime");
    const visualKey=spawn.texture==="stone-sentinel"?"stone-sentinel-visual":spawn.texture==="rune-wisp"?"rune-wisp-visual":"slime-visual";
    monster.setTexture(visualKey).setDisplaySize(spawn.texture==="stone-sentinel"?82:spawn.texture==="rune-wisp"?72:70,spawn.texture==="stone-sentinel"?96:spawn.texture==="rune-wisp"?86:58);
    monster.visualWidth=spawn.texture==="stone-sentinel"?82:spawn.texture==="rune-wisp"?72:70;monster.visualHeight=spawn.texture==="stone-sentinel"?96:spawn.texture==="rune-wisp"?86:58;
    monster.setDepth(monster.y+25).setCollideWorldBounds(true);
    monster.body.setSize(24,18).setOffset(4,12);
    monster.hp=spawn.hp||70;monster.maxHp=monster.hp;monster.speed=spawn.speed||(this.mapId==="bosque-antigo"?68:58);monster.aggroRange=spawn.aggro||210;monster.xpReward=spawn.xp||25;monster.attackDamage=spawn.damage||7;monster.questTracked=Boolean(spawn.questTracked);monster.regionId=this.mapId;monster.enemyType=spawn.texture||"slime";if(spawn.tint)monster.setTint(spawn.tint);
    monster.homeX=spawn.x; monster.homeY=spawn.y; monster.spawnIndex=index;monster.zoneName=spawn.zoneName||"Território";monster.homeRadius=["rune-wisp","spore-wisp"].includes(spawn.texture)?48:38;
    monster.nextAttackAt=0; monster.patrolPhase=index*1.7;
    monster.name=spawn.name;
    monster.nameLabel=this.add.text(monster.x,monster.y-25,monster.name,{
      fontFamily:"Arial",fontSize:"9px",color:"#e5efc9",stroke:"#263523",strokeThickness:3
    }).setOrigin(.5).setDepth(monster.y+50);
    monster.hpBar=this.add.graphics().setDepth(monster.y+49);
    this.tweens.add({targets:monster,scaleY:monster.scaleY*1.045,duration:820+index*65,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});
    this.drawMonsterBar(monster);
    return monster;
  }
  createRegionalBoss(){
    const x=36*TILE+16,y=34*TILE+16;
    this.regionalBoss={x,y,hp:3200,maxHp:3200,phase:1,defeated:false,nextAttackAt:0,attackPending:false,syncAt:0,syncInFlight:false,nextMoveAt:0,targetX:x,targetY:y,nextSummonAt:0,summonCount:0,attackIndex:0,visualPhase:0};
    const shadow=this.add.ellipse(x,y+44,118,30,0x071012,.5).setDepth(y+2);
    const boss=this.add.image(x,y,"elyndor-guardian-visual").setDisplaySize(198,216).setDepth(y+35);
    this.regionalBoss.sprite=boss;this.regionalBoss.shadow=shadow;
    this.regionalBoss.aura=this.add.circle(x,y,62,0x4aa69e,.09).setStrokeStyle(4,0x8be1d1,.78).setDepth(y+1);
    this.regionalBoss.nameLabel=this.add.text(x,y-82,"GUARDIÃO DE ELYNDOR",{fontFamily:"Georgia,serif",fontSize:"14px",color:"#e4f2df",stroke:"#18292b",strokeThickness:4,letterSpacing:1}).setOrigin(.5).setDepth(y+70);
    this.regionalBoss.bar=this.add.graphics().setScrollFactor(0).setDepth(1100);
    this.regionalBoss.barLabel=this.add.text(480,78,"GUARDIÃO DE ELYNDOR · 3.200 / 3.200",{fontFamily:"Arial",fontSize:"12px",color:"#f2ead0",stroke:"#17251d",strokeThickness:4}).setOrigin(.5).setScrollFactor(0).setDepth(1101);
    this.regionalBoss.telegraph=this.add.circle(x,y,132,0xe56a4f,.12).setStrokeStyle(4,0xff9a70,.9).setDepth(y+2).setVisible(false);
    this.drawRegionalBossBar();this.syncRegionalBoss();
    this.time.addEvent({delay:1000,loop:true,callback:()=>this.syncRegionalBoss()});
  }
  drawRegionalBossBar(){
    const boss=this.regionalBoss;if(!boss)return;
    const width=300,ratio=Phaser.Math.Clamp(boss.hp/boss.maxHp,0,1);
    boss.bar.clear();
    boss.bar.fillStyle(0x14201d,.94).fillRoundedRect(330,48,width,13,6);
    boss.bar.fillStyle(boss.phase===2?0xd17a55:0x69b9a3,1).fillRoundedRect(332,50,(width-4)*ratio,9,4);
    boss.barLabel.setText("GUARDIÃO DE ELYNDOR · "+boss.hp.toLocaleString("pt-BR")+" / "+boss.maxHp.toLocaleString("pt-BR")+" · FASE "+boss.phase);
    boss.barLabel.setColor(boss.phase===2?"#ffd2a7":"#f2ead0");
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
      boss.hp=Number(state.hp)||0;boss.maxHp=Math.max(3200,Number(state.max_hp)||3200);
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
    if(Phaser.Math.Distance.Between(this.player.x,this.player.y,boss.x,boss.y)>112)return false;
    const attack=this.playPlayerAttack(time,boss.sprite);this.attackCooldownAt=time+attack.cooldown;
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
  bossHasCover(x1,y1,x2,y2){
    const blockers=this.bossBlockers||[],dx=x2-x1,dy=y2-y1,len2=dx*dx+dy*dy||1;
    return blockers.some(b=>{const t=Phaser.Math.Clamp(((b.x-x1)*dx+(b.y-y1)*dy)/len2,0,1);return Math.hypot(x1+t*dx-b.x,y1+t*dy-b.y)<b.radius;});
  }
  updateRegionalBoss(time,delta=16.67){
    const boss=this.regionalBoss;if(!boss||boss.defeated||this.playerRespawning)return;
    const dt=Math.min(delta||16.67,50),phase2=boss.phase===2;
    if(!boss.attackPending){
      if(time>=boss.nextMoveAt||Math.hypot(boss.targetX-boss.x,boss.targetY-boss.y)<8){const angle=Math.random()*Math.PI*2,radius=65+Math.random()*185;boss.targetX=36*TILE+16+Math.cos(angle)*radius;boss.targetY=34*TILE+16+Math.sin(angle)*radius*.68;boss.nextMoveAt=time+1050+Math.random()*950;}
      const moveDist=Math.hypot(boss.targetX-boss.x,boss.targetY-boss.y)||1,step=Math.min(moveDist,(phase2?72:52)*dt/1000);
      boss.x+=(boss.targetX-boss.x)/moveDist*step;boss.y+=(boss.targetY-boss.y)/moveDist*step;
    }
    const bob=Math.sin(time/175)*4,breath=1+Math.sin(time/260)*.025;
    if(!boss.attackPending)boss.sprite.setPosition(boss.x,boss.y+bob).setDisplaySize(198*breath,216/breath).setAngle(Math.sin(time/390)*2.2);
    boss.shadow?.setPosition(boss.x,boss.y+48).setScale(1+Math.sin(time/240)*.045,1);
    const auraColor=phase2?0xd17a55:0x4aa69e;
    boss.aura.setPosition(boss.x,boss.y).setScale(1+Math.sin(time/310)*.11).setAlpha(.08+Math.sin(time/240)*.04).setFillStyle(auraColor,.09).setStrokeStyle(phase2?6:4,phase2?0xffbd82:0x8be1d1,.82);
    if(boss.visualPhase!==boss.phase){
      boss.visualPhase=boss.phase;
      this.cameras.main.shake(420,phase2?.006:.0025);
      const flash=this.add.circle(boss.x,boss.y,56,phase2?0xd17a55:0x4aa69e,.2).setDepth(boss.y+62);
      this.tweens.add({targets:flash,scale:4,alpha:0,duration:760,ease:"Cubic.easeOut",onComplete:()=>flash.destroy()});
      this.showCombatMessage(phase2?"O Guardião desperta sua forma ancestral!":"A energia rúnica do Guardião se intensifica!");
    }
    boss.nameLabel.setPosition(boss.x,boss.y-84);
    boss.telegraph.setPosition(boss.x,boss.y);
    if(time>=boss.nextSummonAt){const maxMinions=phase2?4:2;if(this.monsters.countActive(true)<maxMinions)this.spawnBossMinions(phase2?2:1);boss.nextSummonAt=time+(phase2?6500:10500);}
    const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,boss.x,boss.y);
    if(!boss.attackPending&&time>=boss.nextAttackAt&&distance<360){
      boss.attackPending=true;
      const patterns=phase2?["shockwave","rune_beam","ground_burst"]:["shockwave","rune_beam"];
      const attackType=patterns[boss.attackIndex++%patterns.length];
      const targetX=this.player.x,targetY=this.player.y,dx=targetX-boss.x,dy=targetY-boss.y,len=Math.hypot(dx,dy)||1;
      const radius=phase2?192:158,windup=attackType==="ground_burst"?1250:attackType==="rune_beam"?1150:1000;
      boss.telegraph.setVisible(true).setPosition(attackType==="ground_burst"?targetX:boss.x,attackType==="ground_burst"?targetY:boss.y).setRadius(attackType==="ground_burst"?72:attackType==="rune_beam"?Math.max(90,Math.min(230,distance)):radius).setAlpha(.22);
      boss.telegraph.setStrokeStyle(5,attackType==="rune_beam"?0x8ceaff:attackType==="ground_burst"?0xb58cff:0xffa16c,.98);
      this.animateBossAttack(boss,attackType);
      this.playGameSound("boss");
      const messages={shockwave:"O Guardião concentra energia! Prepare-se para a onda de impacto!",rune_beam:"O Guardião está mirando um raio rúnico! Use as colunas como cobertura!",ground_burst:"O chão está brilhando! Saia das marcas rúnicas!"};
      this.showCombatMessage(messages[attackType]);
      this.tweens.add({targets:boss.telegraph,alpha:.68,duration:360,yoyo:true,repeat:Math.max(1,Math.floor(windup/720))});
      this.time.delayedCall(windup,()=>{
        if(!this.scene.isActive()||boss.defeated)return;
        boss.telegraph.setVisible(false);boss.attackPending=false;boss.nextAttackAt=this.time.now+(boss.phase===2?1350:1850);
        const backend=window.AetheriaBackend;
        let hit=false,blocked=false,damage=phase2?23:16;
        if(attackType==="rune_beam"){
          const px=this.player.x-(boss.x),py=this.player.y-(boss.y),along=(px*dx+py*dy)/(len*len),cross=Math.abs(px*dy-py*dx)/len;
          hit=along>=0&&along<=1.12&&cross<(phase2?62:48);
          blocked=this.bossHasCover(boss.x,boss.y,targetX,targetY);
          damage=phase2?27:19;
        }else if(attackType==="ground_burst"){
          const blastRadius=phase2?92:72;
          hit=Phaser.Math.Distance.Between(this.player.x,this.player.y,targetX,targetY)<blastRadius;
          blocked=this.bossHasCover(boss.x,boss.y,targetX,targetY);
          damage=phase2?21:15;
        }else{
          hit=Phaser.Math.Distance.Between(this.player.x,this.player.y,boss.x,boss.y)<radius;
          blocked=this.bossHasCover(boss.x,boss.y,this.player.x,this.player.y);
        }
        if(hit&&blocked){this.showCombatMessage("Uma coluna antiga bloqueou o ataque do Guardião!");return;}
        if(hit){
          if(backend?.hasOnlineCharacter?.()){
            Promise.resolve(backend.receiveRegionalBossStrike?.()).then(result=>{if(result?.ok)this.showCombatMessage("O Guardião atingiu você! -"+result.damage+" HP.");}).catch(()=>{});
          }else this.damagePlayer(damage);
        }else this.showCombatMessage("Você escapou do ataque rúnico!");
      });
    }
  }
  spawnBossMinions(amount=1){if(!this.inBossCave||!this.monsters)return;for(let i=0;i<amount&&this.monsters.countActive(true)<4;i++){const angle=Math.random()*Math.PI*2,dist=90+Math.random()*65,x=Phaser.Math.Clamp(this.player.x+Math.cos(angle)*dist,36*TILE-270,36*TILE+270),y=Phaser.Math.Clamp(this.player.y+Math.sin(angle)*dist,34*TILE-215,34*TILE+215);const minion=this.monsters.create(x,y,"boss-minion-visual").setDisplaySize(36,38).setDepth(y+26).setTint(i%2?0x8ce3c8:0xb6e8cf);minion.body.setSize(19,18).setOffset(6,12);minion.hp=32;minion.maxHp=32;minion.speed=78;minion.attackDamage=4;minion.enemyType="boss-minion";minion.bossSummon=true;minion.spawnIndex=-1;minion.nextAttackAt=0;minion.name="Serviçal Rúnico";minion.nameLabel=this.add.text(x,y-24,minion.name,{fontFamily:"Arial",fontSize:"9px",color:"#d9fff0",stroke:"#152a29",strokeThickness:3}).setOrigin(.5).setDepth(y+50);minion.hpBar=this.add.graphics().setDepth(y+49);this.drawMonsterBar(minion);this.tweens.add({targets:minion,scaleX:1.14,scaleY:.88,duration:340,yoyo:true,repeat:-1,ease:"Sine.easeInOut"});}this.showCombatMessage("O Guardião invocou Serviçais Rúnicos!");}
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
    if(this.inBossCave){const x=36*TILE+16,y=34*TILE+16;const ring=this.add.circle(x,y+206,42,0x182b2b,.75).setStrokeStyle(5,0x83cbbb,.95).setDepth(y+250);const core=this.add.circle(x,y+206,24,0x65b7a3,.22).setStrokeStyle(2,0xb4f5df,.9).setDepth(y+251);this.tweens.add({targets:[ring,core],scale:1.12,alpha:.55,duration:950,yoyo:true,repeat:-1});const label=this.add.text(x,y+260,"SAÍDA DA CAVERNA",{fontFamily:"Arial",fontSize:"10px",color:"#d9fff0",stroke:"#102023",strokeThickness:4}).setOrigin(.5).setDepth(y+260);this.portals=[{x,y:y+206,target:"ruinas-elyndor",targetX:x,targetY:24*TILE+116,label:"Saída para as Ruínas",inBossCave:false,ring,core,label,hint:this.add.text(x,y+236,"E · sair",{fontFamily:"Arial",fontSize:"11px",color:"#fff0b0",stroke:"#102023",strokeThickness:3}).setOrigin(.5).setDepth(y+261).setVisible(false)}];this.input.on("pointerdown",()=>{if(!this.mapTransitioning&&!this.dialogueOpen&&!this.inventoryOpen){const portal=this.findNearbyPortal();if(portal)this.transitionMap(portal);}});return;}
    const definitions=this.mapId==="aetheria-village"?[
      {x:63,y:24,target:"bosque-antigo",targetX:10,targetY:24,label:"Portal para o Bosque"},
      {x:36,y:9,target:"ruinas-elyndor",targetX:36,targetY:40,label:"Portal para as Ruínas"}
    ]:this.mapId==="bosque-antigo"?[
      {x:8,y:24,target:"aetheria-village",targetX:60,targetY:24,label:"Portal para a Vila"},
      {x:63,y:24,target:"ruinas-elyndor",targetX:10,targetY:24,label:"Portal para as Ruínas"}
    ]:[
      {x:8,y:24,target:"bosque-antigo",targetX:60,targetY:24,label:"Portal para o Bosque"},
      {x:36,y:24,target:"ruinas-elyndor",targetX:36,targetY:29,label:"Entrada da Caverna",inBossCave:true},
      {x:63,y:24,target:"aetheria-village",targetX:60,targetY:24,label:"Portal para a Vila Inicial"}
    ];
    this.portals=definitions.map((entry)=>{
      const data={x:entry.x*TILE+16,y:entry.y*TILE+16,target:entry.target,targetX:entry.targetX*TILE+16,targetY:entry.targetY*TILE+16,label:entry.label,inBossCave:Boolean(entry.inBossCave)};
      const isHole=data.inBossCave;const ring=this.add.circle(data.x,data.y,isHole?35:25,isHole?0x172326:0x78b7c4,isHole?.7:.22).setStrokeStyle(isHole?6:4,isHole?0x78d4c1:0x9de2d9,.95).setDepth(data.y+20);
      const core=this.add.circle(data.x,data.y,isHole?20:14,isHole?0x071215:0x9de2d9,isHole?.9:.38).setStrokeStyle(2,isHole?0x9be8d4:0xd6fff1,.9).setDepth(data.y+21);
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
    const loading=document.getElementById("game-loading");
    if(loading){loading.classList.remove("is-hidden");const p=loading.querySelector("p"),small=loading.querySelector("small");if(p)p.textContent="Viajando para "+portal.label+"...";if(small)small.textContent="Preparando a próxima região";}
    const result=await window.AetheriaBackend?.changeMap?.(portal.target,portal.targetX,portal.targetY);
    if(!result?.ok){this.mapTransitioning=false;if(loading){loading.classList.add("is-hidden");const p=loading.querySelector("p"),small=loading.querySelector("small");if(p)p.textContent="Preparando o mundo...";if(small)small.textContent="Carregando cenário e aventureiros";}this.showCombatMessage(result?.message||"Não foi possível viajar agora.");return;}
    this.scene.restart({mapId:portal.target,x:portal.targetX,y:portal.targetY,inBossCave:Boolean(portal.inBossCave),weaponKey:this.weaponKey,appearance:this.playerAppearance,equipment:{...this.equippedItems},progress:{level:this.playerLevel,hp:this.playerHp,max_hp:this.playerMaxHp,xp:this.playerXp}});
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
    this.playPlayerAttack(time,target.sprite);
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
    const weapon=WEAPON_STATS[this.weaponKey]||WEAPON_STATS.wooden_sword;this.attackCooldownAt=time+weapon.cooldown;
    let target=null,nearest=weapon.range;
    this.monsters.getChildren().forEach(monster=>{
      if(!monster.active || monster.hp<=0) return;
      const distance=Phaser.Math.Distance.Between(this.player.x,this.player.y,monster.x,monster.y);
      if(distance<nearest){nearest=distance;target=monster;}
    });
    const pulse=this.add.circle(this.player.x,this.player.y,15,0x9bd7a5,.18)
      .setStrokeStyle(2,0xcce9a8,.9).setDepth(this.player.y+60);
    this.tweens.add({targets:pulse,scale:2.1,alpha:0,duration:220,onComplete:()=>pulse.destroy()});
    if(!target){this.playPlayerAttack(time);this.showCombatMessage("Nenhum monstro ao alcance.");return;}
    const hit=this.playPlayerAttack(time,target);target.hp=Math.max(0,target.hp-hit.damage);
    target.setTint(0xffe2a1);
    this.time.delayedCall(110,()=>{if(target.active)target.clearTint();});
    this.drawMonsterBar(target);
    if(target.hp<=0){
      if(target.bossSummon){target.nameLabel?.destroy();target.hpBar?.destroy();target.destroy();this.showCombatMessage("Serviçal Rúnico derrotado!");return;}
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
            this.showCombatMessage("+"+(result.reward_xp||0)+" XP · +" +(result.gold_drop||0)+" ouro" +(result.weapon_drop?" · Arma encontrada!":""));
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
    if(this.playerRespawning||!Number.isFinite(Number(amount))||Number(amount)<=0)return;
    this.playerHp=Math.max(0,this.playerHp-Number(amount));
    this.updatePlayerHud();
    this.cameras.main.shake(100,.002);
    if(this.playerHp<=0){
      this.playerRespawning=true;
      this.player.setVelocity(0,0).setTint(0x89918b);
      this.showCombatMessage("Você foi derrotado! Retornando à vila...");
      this.time.delayedCall(1500,()=>{this.completePlayerRespawn();});
    }
  }
  async completePlayerRespawn(){
    const safeX=36*TILE+16,safeY=24*TILE+16;
    const backend=window.AetheriaBackend;
    const online=Boolean(backend?.hasOnlineCharacter?.());
    let progress={level:this.playerLevel,hp:this.playerMaxHp,max_hp:this.playerMaxHp,xp:this.playerXp};
    try{
      if(online){
        const restored=await backend.respawnCharacter?.();
        if(!restored?.ok||!restored.character)throw new Error(restored?.message||"O servidor não confirmou o renascimento.");
        progress=restored.character;
        if(this.mapId!=="aetheria-village"){
          const moved=await backend.changeMap?.("aetheria-village",safeX,safeY);
          if(!moved?.ok)throw new Error(moved?.message||"Não foi possível salvar o retorno à vila.");
          if(!this.scene.isActive())return;
          this.scene.restart({mapId:"aetheria-village",x:safeX,y:safeY,progress,appearance:this.playerAppearance,weaponKey:this.weaponKey});
          return;
        }
      }else if(this.mapId!=="aetheria-village"){
        if(this.scene.isActive())this.scene.restart({mapId:"aetheria-village",x:safeX,y:safeY,progress,appearance:this.playerAppearance});
        return;
      }
      if(!this.scene.isActive())return;
      this.player.setPosition(safeX,safeY).setVelocity(0,0).clearTint();
      this.playerLevel=Math.max(1,Number(progress.level)||this.playerLevel);
      this.playerMaxHp=Math.max(1,Number(progress.max_hp)||this.playerMaxHp);
      this.playerHp=Phaser.Math.Clamp(Number(progress.hp)||this.playerMaxHp,1,this.playerMaxHp);
      this.playerXp=Math.max(0,Number(progress.xp)||0);
      this.playerRespawning=false;
      this.updatePlayerHud();
      if(online)Promise.resolve(backend.saveCurrentPosition?.()).catch(error=>console.warn("[Aetheria] Não foi possível salvar o ponto de renascimento:",error));
      this.showCombatMessage("Você renasceu na Vila de Aetheria!");
    }catch(error){
      console.error("[Aetheria] Falha no renascimento:",error);
      if(!this.scene.isActive())return;
      // Se a restauração de HP foi confirmada mas a troca de mapa falhou, ainda recupera o controle local.
      if(progress?.hp>0&&this.mapId!=="aetheria-village"){
        this.scene.restart({mapId:"aetheria-village",x:safeX,y:safeY,progress,appearance:this.playerAppearance});
        return;
      }
      this.player.clearTint().setVelocity(0,0);
      this.playerRespawning=false;
      this.playerHp=Math.max(1,Math.min(this.playerMaxHp,this.playerHp));
      this.updatePlayerHud();
      this.showCombatMessage(error?.message||"O renascimento falhou. Tente novamente.");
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
    this.nextMonsterAiAt = time + 160;
    this.monsters.getChildren().forEach(monster=>{
      if(!monster.active)return;
      const dx=this.player.x-monster.x,dy=this.player.y-monster.y;
      const distance=Math.hypot(dx,dy)||1;
      if(monster.bossSummon){if(distance>28)monster.setVelocity(dx/distance*monster.speed,dy/distance*monster.speed);else{monster.setVelocity(0,0);if(time>=monster.nextAttackAt){monster.nextAttackAt=time+2800;this.animateMonsterAttack(monster);const backend=window.AetheriaBackend;if(backend?.hasOnlineCharacter?.())Promise.resolve(backend.receiveMinionStrike?.()).then(result=>{if(result?.ok)this.showCombatMessage("Um Serviçal Rúnico atingiu você! -"+result.damage+" HP.");}).catch(()=>{});else this.damagePlayer(4);}}monster.setDepth(monster.y+25);return;}
      if(this.mapId==="bosque-antigo"&&distance>620){monster.setVelocity(0,0);if(monster.body)monster.body.enable=false;return;}if(monster.body)monster.body.enable=true;
      if(distance<(monster.aggroRange||210)){
        if(distance>29){
          monster.setVelocity(dx/distance*monster.speed,dy/distance*monster.speed);
        }else{
          monster.setVelocity(0,0);
          if(time>=monster.nextAttackAt){
            monster.nextAttackAt=time+1050;
            this.animateMonsterAttack(monster);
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
      const texture=this.getAvatarTexture(appearance||window.AetheriaAvatar?.defaults,data.equipment||{});
      const sprite = this.add.sprite(x,y,texture,0).setDisplaySize(36,46).setDepth(y+30);sprite.play(texture+"-idle");
      const label = this.add.text(x,y-28,String(data.name || "Aventureiro"),{
        fontFamily:"Arial",fontSize:"10px",color:"#d8efff",
        stroke:"#142b3b",strokeThickness:3
      }).setOrigin(.5).setDepth(y+50);
      const remoteWeaponKey=WEAPON_STATS[data.weapon_key]?data.weapon_key:"";
      const weaponSprite=this.add.image(x+8,y+7,remoteWeaponKey?WEAPON_STATS[remoteWeaponKey].texture:WEAPON_STATS.wooden_sword.texture).setOrigin(.5,.84).setScale(.43).setAngle(52).setVisible(Boolean(remoteWeaponKey)).setDepth(y+38);
      remote = {
        sprite,label,weaponSprite,equipmentLayers:{},targetX:x,targetY:y,lastVisualX:x,lastVisualY:y,
        characterId:data.character_id || null,
        appearanceKey:texture,weaponKey:remoteWeaponKey,equipment:{...(data.equipment||{})},appearance,
        lastUpdateAt:Number(data.sent_at)||0
      };
      this.setRemoteEquipment(remote,data.equipment||{});

      this.remotePlayers.set(data.user_id,remote);
    } else {
      const incomingAt = Number(data.sent_at) || 0;
      // Presença pode chegar atrasada; não deixe dados antigos sobrescreverem o broadcast recente.
      if (incomingAt && remote.lastUpdateAt && incomingAt < remote.lastUpdateAt) return;
      remote.targetX = x;
      remote.targetY = y;
      const receivedAt=Number(data.sent_at)||Date.now();
      if(remote.lastPacketAt&&receivedAt>remote.lastPacketAt){
        const elapsed=Math.max(16,receivedAt-remote.lastPacketAt);
        remote.velocityX=Phaser.Math.Clamp((x-remote.packetX)/elapsed,-.45,.45)*1000;
        remote.velocityY=Phaser.Math.Clamp((y-remote.packetY)/elapsed,-.45,.45)*1000;
      }
      remote.packetX=x;remote.packetY=y;remote.lastPacketAt=receivedAt;
      const nextWeapon=WEAPON_STATS[data.weapon_key]?data.weapon_key:"";
      if(nextWeapon!==remote.weaponKey){remote.weaponKey=nextWeapon;remote.weaponSprite.setVisible(Boolean(nextWeapon));if(nextWeapon)remote.weaponSprite.setTexture(WEAPON_STATS[nextWeapon].texture);}
      this.setRemoteEquipment(remote,data.equipment||{});
      remote.characterId = data.character_id || remote.characterId;
      const appearance=window.AetheriaAvatar?.sanitize?.(data.appearance);
      if(appearance)remote.appearance=appearance;
      if(data.equipment)remote.equipment={...data.equipment};
      this.setRemoteEquipment(remote,remote.equipment||{});
      if (incomingAt) remote.lastUpdateAt = incomingAt;
      remote.label.setText(String(data.name || "Aventureiro"));
    }
    remote.label.setDepth(y+50);
  }
  setRemoteEquipment(remote,equipment){
    if(!remote?.sprite?.active)return;
    remote.equipment={...(equipment||{})};
    const texture=this.getAvatarTexture(remote.appearance||window.AetheriaAvatar?.defaults,remote.equipment);
    if(remote.appearanceKey!==texture){remote.appearanceKey=texture;remote.sprite.setTexture(texture,0).clearTint().setDisplaySize(36,46).play(texture+"-idle");}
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
        remote.weaponSprite?.destroy();
        this.remotePlayers.delete(id);
      }
    }
  }
  updateNature(time){
    if(this.windTrees?.length){
      this.windTrees.forEach(({sprite,phase,amount})=>{
        if(sprite?.active)sprite.setAngle(Math.sin(time/1750+phase)*amount+Math.sin(time/3100+phase*.7)*.45);
      });
    }
    if(this.ambientCreatures?.length){
      this.ambientCreatures.forEach((creature,i)=>{
        if(!creature.active)return;
        creature.setDepth(creature.y+12);
        if(creature.critterKind==="aetheria-bird"&&!this.tweens.isTweening(creature))creature.setAngle(Math.sin(time/330+i)*3);
      });
    }
  }
  update(time, delta){
    this.updateVillagers(time);
    this.updateNature(time);
    // Interpolação curta com pequena previsão de velocidade reduz a sensação de atraso no multiplayer.
    const frameDelta=Math.min(delta||16.67,40);
    const blend=1-Math.exp(-frameDelta/62);
    for (const remote of this.remotePlayers.values()) {
      const currentX = remote.sprite.x;
      const currentY = remote.sprite.y;
      const lead=Math.min(48,Math.max(0,Date.now()-(remote.lastPacketAt||Date.now()))+28)/1000;
      const predictedX=remote.targetX+(remote.velocityX||0)*lead;
      const predictedY=remote.targetY+(remote.velocityY||0)*lead;
      const nextX = Phaser.Math.Linear(currentX, predictedX, blend);
      const nextY = Phaser.Math.Linear(currentY, predictedY, blend);
      remote.sprite.setPosition(nextX, nextY).setDepth(nextY + 30);
      const remoteMoving=Math.hypot(nextX-(remote.lastVisualX??nextX),nextY-(remote.lastVisualY??nextY))>0.18;
      const remoteKey=remote.appearanceKey||"player";
      if(remoteMoving){if(remote.sprite.anims.currentAnim?.key!==remoteKey+"-walk")remote.sprite.play(remoteKey+"-walk",true);}
      else if(remote.sprite.anims.currentAnim?.key!==remoteKey+"-idle")remote.sprite.play(remoteKey+"-idle",true);
      if(Math.abs(remote.targetX-nextX)>0.15)remote.sprite.setFlipX(remote.targetX<nextX);
      remote.lastVisualX=nextX;remote.lastVisualY=nextY;
      remote.label.setPosition(nextX, nextY - 28).setDepth(nextY + 50);
      if(remote.weaponSprite?.active){const dir=remote.sprite.flipX?-1:1;remote.weaponSprite.setPosition(nextX+dir*8.5,nextY+7+(remoteMoving?Math.sin(time/75)*1.1:0)).setAngle(52*dir).setDepth(nextY+38);}
    }
    // Mantém barras e nomes alinhados ao movimento físico dos monstros em todos os frames.
    if(this.monsters) this.monsters.getChildren().forEach(monster=>{
      this.drawMonsterBar(monster);
      if(!monster.active||monster.attackAnimating)return;
      const phase=time/(monster.enemyType==="rune-wisp"?360:520)+(monster.spawnIndex||0)*1.4;
      if(["rune-wisp","spore-wisp"].includes(monster.enemyType)){
        const pulse=1+Math.sin(phase)*.035;
        monster.setDisplaySize(monster.visualWidth*pulse,monster.visualHeight*(2-pulse));
        monster.setAngle(Math.sin(phase*.7)*5);
        if(monster.enemyType==="spore-wisp")monster.setAlpha(.82+Math.sin(phase*1.6)*.16);
      }else if(["stone-sentinel","moss-brute"].includes(monster.enemyType)){
        const breath=1+Math.sin(phase*.45)*.012;
        monster.setDisplaySize(monster.visualWidth*breath,monster.visualHeight*(2-breath));
        monster.setAngle(Math.sin(phase*.25)*(monster.enemyType==="moss-brute"?1.8:.8));
      }else if(monster.enemyType==="rootling"){
        const squash=1+Math.sin(phase*1.3)*.055;
        monster.setDisplaySize(monster.visualWidth*squash,monster.visualHeight/squash);
        monster.setAngle(Math.sin(phase*.8)*3);
      }else if(monster.enemyType==="thorn-beast"){
        monster.setDisplaySize(monster.visualWidth,monster.visualHeight*(1+Math.sin(phase*.65)*.025));
        monster.setAngle(Math.sin(phase*.4)*2.2);
      }else{
        const squash=1+Math.sin(phase)*.035;
        monster.setDisplaySize(monster.visualWidth*squash,monster.visualHeight/squash);
      }
    });
    if(this.weaponSprite?.active&&this.player?.active){
       const dir=this.player.flipX?-1:1;
       const moving=Math.hypot(this.player.body?.velocity?.x||0,this.player.body?.velocity?.y||0)>1;
       const bob=moving?Math.sin(time/75)*1.1:Math.sin(time/260)*.45;
       const handX=this.player.x+dir*this.weaponHandOffset.x,handY=this.player.y+this.weaponHandOffset.y+bob;
       if(time>=this.playerAttackingUntil)this.weaponSprite.setPosition(handX,handY).setFlipX(false).setOrigin(.5,.84).setAngle(52*dir).setScale(.54);
       else this.weaponSprite.setPosition(handX,handY).setFlipX(false);
       this.weaponSprite.setDepth(this.player.y+38);
     }
     if(this.regionalBoss&&!this.regionalBoss.defeated){
      const boss=this.regionalBoss;
      boss.sprite.setPosition(boss.x,boss.y).setDepth(boss.sprite.y+35);
      boss.aura.setPosition(boss.x,boss.y);
      boss.nameLabel.setPosition(boss.x,boss.y-70);
      boss.telegraph.setPosition(boss.x,boss.y);
    }
    if(!this.player?.body)return;
    if(this.inventoryOpen){
      this.touchAttackRequested=false;this.touchInteractRequested=false;
      this.player.setVelocity(0,0);
      if(Phaser.Input.Keyboard.JustDown(this.keys.ESC) || Phaser.Input.Keyboard.JustDown(this.keys.I)){
        if(this.weaponShopOpen)window.AetheriaBackend?.closeWeaponShop?.();else window.AetheriaBackend?.closeInventory?.();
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
    this.updateRegionalBoss(time,delta);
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
      this.nextPositionSyncAt=time+50;
      window.AetheriaBackend?.sendPosition({x:this.player.x,y:this.player.y,map_id:this.mapId});
    }
    if(time>=this.playerAttackingUntil)this.player.setAngle(vx<0?-4:vx>0?4:0);
  }
}
new Phaser.Game({type:Phaser.AUTO,parent:"game",width:960,height:540,backgroundColor:"#527b58",pixelArt:true,antialias:false,roundPixels:true,physics:{default:"arcade",arcade:{debug:false}},scale:{mode:Phaser.Scale.RESIZE,autoCenter:Phaser.Scale.CENTER_BOTH},render:{powerPreference:"high-performance",pixelArt:true},scene:[WorldScene]});
})();