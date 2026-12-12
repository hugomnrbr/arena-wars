"use strict";

// Motor determinístico do Arena Wars. Não depende de DOM, Canvas ou APIs do navegador.
// O servidor fornece os combatentes e recebe apenas comandos de entrada autenticados.
const WORLD_W = 2300;
const WORLD_H = 820;
const GROUND = 655;
const DASH_COOLDOWN = 1500;
const DASH_DURATION = 165;

function fillRect(terrain, x1, y1, x2, y2, mat) {
  for (let y = Math.max(0, Math.floor(y1)); y < Math.min(WORLD_H, Math.ceil(y2)); y++) {
    for (let x = Math.max(0, Math.floor(x1)); x < Math.min(WORLD_W, Math.ceil(x2)); x++) terrain[y * WORLD_W + x] = mat;
  }
}

function createTerrain(mapType = "classic") {
  const terrain = new Uint8Array(WORLD_W * WORLD_H);
  const traps = [];
  for (let x = 0; x < WORLD_W; x++) {
    let top = GROUND;
    if (mapType === "classic") top = Math.round(GROUND + Math.sin(x * .007) * 28 + Math.cos(x * .019) * 10);
    else if (mapType === "canyon") top = Math.round(GROUND - 35 + Math.exp(-Math.pow((x - 1150) / 480, 2)) * 95 + Math.sin(x * .015) * 14);
    else if (mapType === "islands") top = ((x > 470 && x < 720) || (x > 1010 && x < 1290) || (x > 1580 && x < 1830)) ? WORLD_H + 50 : Math.round(GROUND + Math.sin(x * .012) * 24);
    else if (mapType === "volcano") top = Math.round(GROUND + 25 - Math.exp(-Math.pow((x - 520) / 230, 2)) * 85 - Math.exp(-Math.pow((x - 1780) / 230, 2)) * 85 + Math.sin(x * .025) * 12);
    else if (mapType === "glacier") top = Math.round(GROUND + Math.sin(x * .0055) * 65 - Math.abs(Math.sin(x * .014)) * 32);
    else if (mapType === "ruins") top = Math.round(GROUND + (Math.floor(x / 287) % 2 === 0 ? -36 : 24) + Math.sin(x * .02) * 8);
    for (let y = Math.max(0, top); y < WORLD_H; y++) terrain[y * WORLD_W + x] = y - top < 8 ? 1 : y - top < 65 ? 2 : 3;
  }
  const platformSets = {
    classic: [[360,620,470,24],[960,1340,405,28],[1680,1940,470,24],[740,910,310,20],[1390,1560,310,20]],
    canyon: [[480,760,430,22],[990,1310,485,24],[1540,1820,430,22]],
    islands: [[330,560,420,24],[760,970,350,24],[1330,1540,350,24],[1740,1970,420,24],[1030,1270,265,22]],
    volcano: [[440,720,440,24],[980,1320,380,26],[1580,1860,440,24]],
    glacier: [[380,650,410,22],[790,1060,320,22],[1240,1510,320,22],[1650,1920,410,22]],
    ruins: [[420,700,420,24],[950,1350,360,26],[1600,1880,420,24]],
    citadel: [[160,500,285,22],[1800,2140,285,22],[560,950,415,24],[1350,1740,415,24],[180,650,545,22],[930,1370,545,22],[1650,2120,545,22]]
  };
  for (const [x1,x2,y,h] of platformSets[mapType] || platformSets.ruins) {
    fillRect(terrain,x1,y,x2,y+6,1); fillRect(terrain,x1,y+6,x2,y+h,2);
  }
  const solids = {
    classic:[[810,250,842,310],[1458,250,1490,310],[1128,340,1172,405]],
    canyon:[[600,320,636,430],[1664,320,1700,430],[1130,520,1170,750]],
    islands:[[845,265,880,350],[1420,265,1455,350]],
    volcano:[[760,530,798,680],[1502,530,1540,680],[1132,290,1168,380]],
    glacier:[[1125,360,1175,460],[510,320,540,410],[1760,320,1790,410]],
    ruins:[[640,290,676,420],[1624,290,1660,420],[1020,240,1054,360],[1246,240,1280,360]],
    citadel:[]
  };
  for (const r of solids[mapType] || solids.ruins) fillRect(terrain,...r,9);
  const trapSets = {
    classic:[{type:"spring",x:650,y:GROUND-16,w:56,bounceVy:-740},{type:"spikes",x:1090,y:GROUND-12,w:120,dmg:26},{type:"spring",x:1590,y:GROUND-16,w:56,bounceVy:-740}],
    canyon:[{type:"spikes",x:850,y:GROUND+35,w:110,dmg:28},{type:"spring",x:1122,y:GROUND+65,w:56,bounceVy:-780},{type:"spikes",x:1340,y:GROUND+35,w:110,dmg:28}],
    islands:[{type:"spring",x:410,y:GROUND-26,w:54,bounceVy:-760},{type:"spring",x:1835,y:GROUND-26,w:54,bounceVy:-760}],
    volcano:[{type:"lava",x:860,y:GROUND+12,w:110,dmg:34},{type:"lava",x:1095,y:GROUND+18,w:110,dmg:36},{type:"lava",x:1330,y:GROUND+12,w:110,dmg:34},{type:"spring",x:640,y:GROUND-55,w:54,bounceVy:-750}],
    glacier:[{type:"spring",x:910,y:GROUND-35,w:54,bounceVy:-730},{type:"spikes",x:1120,y:GROUND-20,w:85,dmg:25},{type:"spring",x:1340,y:GROUND-35,w:54,bounceVy:-730}],
    ruins:[{type:"spikes",x:780,y:GROUND-15,w:100,dmg:28},{type:"spring",x:1122,y:GROUND-36,w:56,bounceVy:-750},{type:"spikes",x:1420,y:GROUND-15,w:100,dmg:28}],
    citadel:[{type:"spring",x:910,y:GROUND-35,w:54,bounceVy:-730},{type:"spikes",x:1120,y:GROUND-20,w:85,dmg:25},{type:"spring",x:1340,y:GROUND-35,w:54,bounceVy:-730}]
  };
  traps.push(...(trapSets[mapType]||trapSets.ruins));
  return { terrain, traps };
}

function isSolid(t, x, y) {
  const ix=Math.floor(x), iy=Math.floor(y);
  if(ix<0||ix>=WORLD_W||iy>=WORLD_H)return true;
  return iy>=0 && t[iy*WORLD_W+ix]!==0;
}
function findSurfaceY(t,x,refY,up=16,down=65) {
  const ix=Math.max(0,Math.min(WORLD_W-1,Math.floor(x)));
  for(let y=Math.max(0,Math.floor(refY-up));y<Math.min(WORLD_H,Math.floor(refY+down));y++)
    if(t[y*WORLD_W+ix]!==0&&(y===0||t[(y-1)*WORLD_W+ix]===0))return y;
  return null;
}
function carveCrater(t,x,y,radius) {
  const r=Math.max(8,Math.min(180,Number(radius)||48));
  for(let py=Math.max(0,Math.floor(y-r));py<=Math.min(WORLD_H-1,Math.ceil(y+r));py++)
    for(let px=Math.max(0,Math.floor(x-r));px<=Math.min(WORLD_W-1,Math.ceil(x+r));px++)
      if(Math.hypot(px-x,py-y)<=r && t[py*WORLD_W+px]!==9)t[py*WORLD_W+px]=0;
}
function clamp(n,min,max){return Math.max(min,Math.min(max,n));}
function makeBattle({roomId,mapType="classic",players,wind=0}) {
  if(!roomId||!Array.isArray(players)||players.length!==2)throw new Error("Uma batalha 1v1 exige dois jogadores.");
  const map=createTerrain(mapType);
  const combatants=players.map((p,i)=>({
    id:p.id,userId:p.userId,team:i,classId:p.classId||"fighter",name:String(p.name||"Jogador").slice(0,32),
    x:i===0?180:WORLD_W-180,y:GROUND-140,vx:0,vy:0,w:36,h:50,
    hp:Math.max(1,Number(p.stats?.hp)||100),maxHp:Math.max(1,Number(p.stats?.hp)||100),
    stats:{atk:Number(p.stats?.atk)||25,def:Number(p.stats?.def)||0,actualPxSpeed:clamp(Number(p.stats?.actualPxSpeed)||220,80,500),actualShotCdMs:clamp(Number(p.stats?.actualShotCdMs)||1000,320,5000),blastRadius:clamp(Number(p.stats?.blastRadius)||48,20,120),critChancePct:clamp(Number(p.stats?.critChancePct)||0,0,75),critDmgMult:clamp(Number(p.stats?.critDmgMult)||1.5,1,3),windResistMult:clamp(Number(p.stats?.windResistMult)||1,0,2)},
    facing:i===0?1:-1,aimAngle:i===0?.55:Math.PI-.55,aimPower:72,onGround:false,coyoteTime:0,jumpsLeft:2,
    dashTime:0,dashCooldown:0,invuln:0,shieldTimer:0,damageMult:1,bonusRadius:0,guaranteedCrit:false,
    lastShotAt:0,lastMeleeAt:0,meleeTimer:0,
    // Classes comuns respeitam o intervalo mínimo dos atributos; mago conjura a cada 1,5s.
    shotCdMs:(p.classId==="mage"?1500:clamp(Number(p.stats?.actualShotCdMs)||1000,320,5000)),
    fireQueued:false,ammo:5,reloadTimer:0,magicCastUntil:0,activeBar:Array.isArray(p.activeBar)?p.activeBar.map(s=>({...s,cdRemaining:0})):[],
    recoil:0,hurtFlash:0,idleAnim:Math.random()*6,walkAnim:0,
    alive:true,
    lastHitBy:null,
    matchStats:{kills:0,deaths:0,assists:0,damageDealt:0,damageReceived:0,damageContributors:{}}
  }));
  return {roomId,mapType,terrain:map.terrain,traps:map.traps,combatants,projectiles:[],wind:Number(wind)||0,windTimer:8,startedAt:Date.now(),tick:0,revision:0,terrainEventId:0,terrainEvents:[],visualEventId:0,visualEvents:[],gameOver:false,winner:null,inputs:new Map()};
}
function applyInput(battle,userId,input,now=Date.now()) {
  const p=battle.combatants.find(c=>c.userId===userId);
  if(!p||battle.gameOver)return false;
  const d=input&&typeof input==="object"?input:{};
  const prev=battle.inputs.get(userId)||{};
  const skillSlot = Number.isInteger(d.skillSlot)&&d.skillSlot>=0&&d.skillSlot<5?d.skillSlot:null;
  const fireNow=!!d.fire;
  // Disparos de toque/clique podem durar menos que um tick do servidor.
  // Guarda a borda de disparo até o motor conseguir consumir o comando.
  if(fireNow&&!prev.fire)p.fireQueued=true;
  battle.inputs.set(userId,{
    move:clamp(Number(d.move)||0,-1,1),
    aimAngle:Number.isFinite(d.aimAngle)?clamp(d.aimAngle,-Math.PI,Math.PI):prev.aimAngle??p.aimAngle,
    power:clamp(Number(d.power)||72,20,100),
    jump:!!d.jump,jumpPressed:!!d.jump&&!prev.jump,
    dash:!!d.dash,dashPressed:!!d.dash&&!prev.dash,fire:fireNow,
    skillSlot,skillPressed:skillSlot!==null&&skillSlot!==prev.skillSlot,
    receivedAt:now
  });
  return true;
}
function configurePlayer(battle,userId,setup={}) {
  const p=battle.combatants.find(c=>c.userId===userId);
  if(!p)return false;
  const rawStats=setup.stats&&typeof setup.stats==="object"?setup.stats:{};
  if(["assassin","fighter","tank","mage"].includes(rawStats.classId)) p.classId=rawStats.classId;
  const hp=clamp(Number(rawStats.hp)||p.maxHp,60,600);
  p.stats={
    ...p.stats,
    hp,atk:clamp(Number(rawStats.atk)||p.stats.atk,5,220),
    def:clamp(Number(rawStats.def)||p.stats.def,0,350),
    actualPxSpeed:clamp(Number(rawStats.actualPxSpeed)||p.stats.actualPxSpeed,80,500),
    actualShotCdMs:clamp(Number(rawStats.actualShotCdMs)||p.stats.actualShotCdMs,320,5000),
    blastRadius:clamp(Number(rawStats.blastRadius)||p.stats.blastRadius,20,120),
    critChancePct:clamp(Number(rawStats.critChancePct)||p.stats.critChancePct,0,75),
    critDmgMult:clamp(Number(rawStats.critDmgMult)||p.stats.critDmgMult,1,3),
    windResistMult:clamp(Number(rawStats.windResistMult)||p.stats.windResistMult,0,2)
  };
  p.maxHp=hp;p.hp=hp;
  // Mago: 1,5s por conjuração. Demais classes: intervalo validado (mín. 320ms).
  p.shotCdMs=p.classId==="mage"?1500:p.stats.actualShotCdMs;
  p.fireQueued=false;p.ammo=5;p.reloadTimer=0;
  const allowed=new Set(["blink_crit","instant_shot","buff_shot","shield","stealth_speed","high_jump","heal","double_shot","fan_3","fan_5","cdr_burst"]);
  p.activeBar=(Array.isArray(setup.activeBar)?setup.activeBar:[]).slice(0,5).filter(sk=>sk&&allowed.has(sk.kind)).map((sk,i)=>({
    id:String(sk.id||("skill_"+i)).slice(0,48),kind:sk.kind,
    maxCdMs:clamp(Number(sk.maxCdMs)||Number(sk.cd)*1000||5000,500,120000),
    cdRemaining:0,mult:clamp(Number(sk.mult)||1,0.2,3),
    rad:clamp(Number(sk.rad)||0,0,100),dur:clamp(Number(sk.dur)||3.5,0.5,15),
    amount:clamp(Number(sk.amount)||45,1,150)
  }));
  return true;
}
function jump(p){if(p.onGround||p.coyoteTime>0){p.vy=-515;p.onGround=false;p.coyoteTime=0;p.jumpsLeft=1;}else if(p.jumpsLeft>0){p.vy=-460;p.jumpsLeft=0;}}
function dash(p,move){if(p.dashCooldown>0)return;p.dashTime=DASH_DURATION;p.dashCooldown=DASH_COOLDOWN;p.invuln=260;p.vx=(Math.sign(move)||p.facing)*p.stats.actualPxSpeed*2.5;p.vy=Math.min(p.vy,-45);}
function movePlayer(b,p,input,dt,now) {
  if(p.hp<=0)return;
  p.invuln=Math.max(0,p.invuln-dt*1000);p.dashCooldown=Math.max(0,p.dashCooldown-dt*1000);
  p.shieldTimer=Math.max(0,p.shieldTimer-dt);
  if(p.reloadTimer>0){p.reloadTimer=Math.max(0,p.reloadTimer-dt*1000);if(p.reloadTimer===0)p.ammo=5;}
  for(const sk of p.activeBar)sk.cdRemaining=Math.max(0,(sk.cdRemaining||0)-dt*1000);
  if(input){p.aimAngle=input.aimAngle;p.aimPower=input.power;if(input.jumpPressed)jump(p);if(input.dashPressed)dash(p,input.move);if(input.skillPressed&&input.skillSlot!==null)useSkill(p,input.skillSlot,b,now);}
  if(p.dashTime>0)p.dashTime=Math.max(0,p.dashTime-dt*1000);
  else if(input?.move){p.vx+=(input.move*p.stats.actualPxSpeed-p.vx)*Math.min(1,dt*15);p.facing=Math.sign(input.move);p.walkAnim+=dt*12;}
  else p.vx*=Math.pow(.001,dt);
  p.idleAnim+=dt*3.8;
  // A direção do deslocamento tem prioridade sobre a mira: evita correr de costas.
  if(!input?.move && input?.aimAngle!==undefined)p.facing=Math.cos(p.aimAngle)>=0?1:-1;
  resolvePhysics(b,p,dt);
}
function resolvePhysics(b,p,dt) {
  const t=b.terrain,halfW=p.w*.5-4,halfH=p.h*.5,stepX=p.vx*dt,steps=Math.max(1,Math.ceil(Math.abs(stepX)/3)),sub=stepX/steps;
  for(let s=0;s<steps;s++){
    const nx=clamp(p.x+sub,24,WORLD_W-24),fy=p.y+halfH-2,hy=p.y-halfH+6,front=nx+Math.sign(sub||p.facing)*halfW;
    if(isSolid(t,front,p.y)||isSolid(t,front,fy)||isSolid(t,front,hy)){
      let climbed=false;for(let c=1;c<=15;c++)if(!isSolid(t,front,fy-c)&&!isSolid(t,front,p.y-c)&&!isSolid(t,front,hy-c)){p.x=nx;p.y-=c;climbed=true;break;}
      if(!climbed){p.vx=0;break;}
    }else p.x=nx;
  }
  const was=p.onGround;
  // Guarda os pés antes da gravidade para varrer a distância percorrida neste tick.
  const previousFeet=p.y+halfH;
  p.vy=Math.min(820,p.vy+(p.dashTime>0?240:1080)*dt);
  p.y+=p.vy*dt;
  if(p.vy<0){const top=p.y-halfH;if(isSolid(t,p.x-halfW+2,top)||isSolid(t,p.x,top)||isSolid(t,p.x+halfW-2,top)){p.vy=40;p.y+=3;}}
  const feet=p.y+halfH;
  const fallDistance=Math.max(0,feet-previousFeet);
  const searchDown=Math.max(48,Math.ceil(fallDistance)+4);
  // Considera somente superfícies realmente atravessadas pelos pés neste tick.
  // Uma borda mais alta sob apenas um lado do personagem não pode bloquear
  // a detecção de uma plataforma mais baixa sob o centro/outro lado.
  const grounds=[findSurfaceY(t,p.x-halfW+2,previousFeet,2,searchDown),findSurfaceY(t,p.x,previousFeet,2,searchDown),findSurfaceY(t,p.x+halfW-2,previousFeet,2,searchDown)]
    .filter(y=>y!==null&&previousFeet<=y+2&&feet>=y-2);
  if(p.vy>=0&&grounds.length){
    const y=Math.min(...grounds);
    p.y=y-halfH;p.vy=0;p.onGround=true;p.coyoteTime=.11;p.jumpsLeft=2;
  }else p.onGround=false;
  if(!p.onGround)p.coyoteTime=Math.max(0,p.coyoteTime-dt);
  for(const tr of b.traps){if(Math.abs(p.x-(tr.x+tr.w/2))<tr.w*.5+12&&Math.abs(p.y+halfH-tr.y)<22){if(tr.type==="spring"){p.vy=tr.bounceVy;p.onGround=false;}else if(p.invuln<=0){p.hp=Math.max(0,p.hp-(tr.dmg||25));p.invuln=1100;}}}
  if(p.y>WORLD_H+60)p.hp=0;
  if(!was&&p.onGround)p.vy=0;
}
function useSkill(p,slot,b,now=Date.now()) {
  const sk=p.activeBar[slot];if(!sk||sk.cdRemaining>0)return;
  sk.cdRemaining=Number(sk.maxCdMs)||Number(sk.cd)*1000||5000;
  switch(sk.kind){
    case "blink_crit":p.x=clamp(p.x+p.facing*155,30,WORLD_W-30);p.y-=18;p.invuln=350;p.guaranteedCrit=true;break;
    case "instant_shot":spawnProjectile(b,p,0,sk.mult||0.85,now);break;
    case "buff_shot":p.damageMult=Math.max(p.damageMult,sk.mult||1.45);p.bonusRadius+=sk.rad||25;break;
    case "shield":p.shieldTimer=sk.dur||3.5;break;
    case "stealth_speed":p.invuln=1800;p.vx=p.facing*p.stats.actualPxSpeed*1.8;break;
    case "high_jump":p.vy=-620;p.onGround=false;p.dashCooldown=0;break;
    case "heal":p.hp=Math.min(p.maxHp,p.hp+(sk.amount||55));break;
    case "double_shot":spawnProjectile(b,p,-0.04,sk.mult||0.85,now);spawnProjectile(b,p,0.04,sk.mult||0.85,now);break;
    case "fan_3":for(const a of [-0.14,0,0.14])spawnProjectile(b,p,a,sk.mult||0.6,now);break;
    case "fan_5":for(const a of [-0.22,-0.11,0,0.11,0.22])spawnProjectile(b,p,a,sk.mult||0.5,now);break;
    case "cdr_burst":p.dashCooldown=0;for(const other of p.activeBar)if(other!==sk)other.cdRemaining=Math.max(0,other.cdRemaining-4000);break;
  }
}
function spawnProjectile(b,p,angleOffset=0,dmgScale=1,now=Date.now()) {
  const a=p.aimAngle+angleOffset,crit=p.guaranteedCrit||Math.random()*100<p.stats.critChancePct;
  const isMage=p.classId==='mage';
  let damage=p.stats.atk*(p.damageMult||1)*dmgScale*(isMage?1.55:1);if(crit)damage*=p.stats.critDmgMult;
  const speed=p.aimPower*6.8*(isMage?.92:1);
  b.projectiles.push({x:p.x+Math.cos(a)*(isMage?34:26),y:p.y-4-Math.sin(a)*(isMage?34:26),vx:Math.cos(a)*speed,vy:-Math.sin(a)*speed,ownerId:p.id,ownerTeam:p.team,life:5.2,damage,radius:isMage?Math.max(58,p.stats.blastRadius+(p.bonusRadius||0)):p.stats.blastRadius+(p.bonusRadius||0),isCrit:crit,kind:isMage?'fireball':(p.classId==='tank'?'heavy_shell':(p.classId==='fighter'?'blade_wave':'bullet')),windResist:p.stats.windResistMult});
  p.recoil=9;p.lastShotAt=now;if(isMage)p.magicCastUntil=now+460;
  b.visualEvents.push({id:++b.visualEventId,type:"shot",x:p.x+Math.cos(a)*(isMage?34:26),y:p.y-4-Math.sin(a)*(isMage?34:26),color:isMage?"#ff922b":(p.classId==="tank"?"#3bc9db":(p.classId==="fighter"?"#ff9f43":"#ffe066")),kind:isMage?"fireball":(p.classId==="tank"?"heavy_shell":(p.classId==="fighter"?"blade_wave":"bullet")),critical:crit});
  if(b.visualEvents.length>64)b.visualEvents.shift();
}
function fire(b,p,input,now) {
  if((!input?.fire&&!p.fireQueued)||p.hp<=0)return;
  if(p.classId==="assassin"){
    if(now-(p.lastMeleeAt||0)<620)return;
    p.fireQueued=false;
    p.lastMeleeAt=now;p.meleeTimer=260;p.recoil=7;
    const dir=Math.cos(p.aimAngle)>=0?1:-1;
    p.facing=dir;
    for(const target of b.combatants){
      if(target.hp<=0||target.team===p.team)continue;
      const dx=(target.x-p.x)*dir;
      if(dx< -8||dx>88||Math.abs(target.y-p.y)>62)continue;
      const crit=p.guaranteedCrit||Math.random()*100<p.stats.critChancePct;
      let damage=p.stats.atk*1.35*(p.damageMult||1)*(crit?p.stats.critDmgMult:1);
      damage=Math.min(target.hp,Math.max(8,Math.round(damage*(200/(200+target.stats.def))*(target.shieldTimer>0?.25:1))));
      target.hp=Math.max(0,target.hp-damage);target.vx+=dir*260;target.vy-=90;target.onGround=false;
      target.hurtFlash=1;target.lastHitBy=p.id;
      target.matchStats.damageReceived+=damage;
      target.matchStats.damageContributors[p.id]=(target.matchStats.damageContributors[p.id]||0)+damage;
      p.matchStats.damageDealt+=damage;
      if(target.hp<=0){target.alive=false;target.matchStats.deaths++;p.matchStats.kills++;}
    }
    p.damageMult=1;p.bonusRadius=0;p.guaranteedCrit=false;
    return;
  }
  if(p.reloadTimer>0){p.fireQueued=false;return;}
  if(p.ammo<=0){p.reloadTimer=1500;p.fireQueued=false;return;}
  if(now-p.lastShotAt<p.shotCdMs)return;
  spawnProjectile(b,p,0,1,now);
  p.fireQueued=false;
  p.ammo=Math.max(0,p.ammo-1);
  if(p.ammo===0){p.reloadTimer=1500;p.fireQueued=false;}
  p.damageMult=1;p.bonusRadius=0;p.guaranteedCrit=false;
}
function explode(b,shot,directId) {
  b.visualEvents.push({id:++b.visualEventId,type:"explosion",x:shot.x,y:shot.y,radius:shot.radius,color:shot.isCrit?"#ff6b6b":(shot.kind==="fireball"?"#ff922b":(shot.kind==="heavy_shell"?"#3bc9db":(shot.kind==="blade_wave"?"#ff9f43":"#ffe066"))),critical:!!shot.isCrit});
  if(b.visualEvents.length>64)b.visualEvents.shift();
  carveCrater(b.terrain,shot.x,shot.y,shot.radius);
  b.terrainEvents.push({id:++b.terrainEventId,x:shot.x,y:shot.y,radius:shot.radius});
  if(b.terrainEvents.length>256)b.terrainEvents.shift();
  for(const p of b.combatants){if(p.hp<=0)continue;const d=Math.hypot(p.x-shot.x,p.y-shot.y),range=shot.radius*1.85;if(d>=range)continue;
    const falloff=p.id===directId||d<=22?1:Math.max(.45,1-d/range*.65),knock=(210+Math.min(420,shot.damage*.55))*falloff,angle=Math.atan2(p.y-shot.y,p.x-shot.x),same=p.team===shot.ownerTeam,mult=same?.35:1;
    p.vx+=Math.cos(angle)*knock*mult;p.vy+=(Math.sin(angle)*knock-160*falloff)*mult;p.onGround=false;
    if(!same&&p.invuln<=0){
      const def=200/(200+p.stats.def),shield=p.shieldTimer>0?.25:1;
      const damage=Math.min(p.hp,Math.max(5,Math.round(shot.damage*falloff*def*shield)));
      p.hp=Math.max(0,p.hp-damage);p.lastHitBy=shot.ownerId;p.hurtFlash=1;
      p.matchStats.damageReceived+=damage;
      p.matchStats.damageContributors[shot.ownerId]=(p.matchStats.damageContributors[shot.ownerId]||0)+damage;
      const shooter=b.combatants.find(c=>c.id===shot.ownerId);
      if(shooter)shooter.matchStats.damageDealt+=damage;
    }
  }
}
function stepBattle(b,dt=1/30,now=Date.now()) {
  if(b.gameOver)return snapshot(b);
  dt=clamp(dt,0,1/20);
  b.windTimer-=dt;
  if(b.windTimer<=0){b.wind=(Math.random()*2-1)*95;b.windTimer=8+Math.random()*5;}
  for(const p of b.combatants){
    p.recoil=Math.max(0,(p.recoil||0)-dt*38);p.meleeTimer=Math.max(0,(p.meleeTimer||0)-dt*1000);
    p.hurtFlash=Math.max(0,(p.hurtFlash||0)-dt*4);
    const latest=b.inputs.get(p.userId);
    const inputIsStale=!!latest&&now-latest.receivedAt>500;
    const input=inputIsStale?{...latest,move:0,jump:false,dash:false,fire:false,jumpPressed:false,dashPressed:false,skillPressed:false,skillSlot:null}:latest;
    // Um toque de disparo não pode sobreviver ao prazo de validade do input.
    if(inputIsStale)p.fireQueued=false;
    movePlayer(b,p,input,dt,now);fire(b,p,input,now);
  }
  for(let i=b.projectiles.length-1;i>=0;i--){const s=b.projectiles[i],previousX=s.x,previousY=s.y;s.vx+=b.wind*s.windResist*dt;s.vy+=450*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;
    let hit=isSolid(b.terrain,s.x,s.y)||s.x<0||s.x>=WORLD_W||s.y>=WORLD_H,direct=null;
    // Varre todo o trajeto entre ticks e usa uma hitbox que cobre cabeça, tronco e pernas.
    for(const p of b.combatants){
      if(p.hp<=0||p.team===s.ownerTeam)continue;
      const left=p.x-(p.w*.5+10),right=p.x+(p.w*.5+10);
      const top=p.y-8-(p.h*.5+14),bottom=p.y-8+(p.h*.5+14);
      const dx=s.x-previousX,dy=s.y-previousY;let tMin=0,tMax=1,intersects=true;
      for(const [origin,delta,min,max] of [[previousX,dx,left,right],[previousY,dy,top,bottom]]){
        if(Math.abs(delta)<1e-9){if(origin<min||origin>max){intersects=false;break;}continue;}
        let a=(min-origin)/delta,c=(max-origin)/delta;if(a>c)[a,c]=[c,a];
        tMin=Math.max(tMin,a);tMax=Math.min(tMax,c);if(tMin>tMax){intersects=false;break;}
      }
      if(intersects){hit=true;direct=p.id;break;}
    }
    if(hit||s.life<=0){explode(b,s,direct);b.projectiles.splice(i,1);}
  }
  for(const p of b.combatants){
    if(p.alive&&p.hp<=0){
      p.alive=false;p.matchStats.deaths++;
      const killer=b.combatants.find(c=>c.id===p.lastHitBy);
      if(killer)killer.matchStats.kills++;
      for(const [attackerId,amount] of Object.entries(p.matchStats.damageContributors)){
        if(attackerId!==p.lastHitBy&&amount>=15){const assister=b.combatants.find(c=>c.id===attackerId);if(assister)assister.matchStats.assists++;}
      }
    }
  }
  const alive=b.combatants.filter(p=>p.hp>0);if(alive.length<=1){b.gameOver=true;b.winner=alive[0]?.userId||null;}
  b.tick++;b.revision++;return snapshot(b);
}
function snapshot(b){
  const ranked=b.combatants.map(p=>({p,score:p.matchStats.kills*100+p.matchStats.assists*35+p.matchStats.damageDealt*.1})).sort((a,c)=>c.score-a.score);
  const best=ranked[0];
  return {roomId:b.roomId,tick:b.tick,revision:b.revision,gameOver:b.gameOver,winner:b.winner,mvp:b.gameOver&&best?{id:best.p.id,userId:best.p.userId,name:best.p.name,score:Math.round(best.score)}:null,wind:b.wind,windTimer:b.windTimer,terrainEvents:b.terrainEvents.slice(-8),visualEvents:b.visualEvents.slice(-16),combatants:b.combatants.map(p=>({id:p.id,userId:p.userId,team:p.team,x:p.x,y:p.y,vx:p.vx,vy:p.vy,hp:p.hp,maxHp:p.maxHp,ammo:p.ammo,reloadTimer:p.reloadTimer,facing:p.facing,aimAngle:p.aimAngle,aimPower:p.aimPower,onGround:p.onGround,dashTime:p.dashTime,dashCooldown:p.dashCooldown,invuln:p.invuln,shieldTimer:p.shieldTimer,recoil:p.recoil,hurtFlash:p.hurtFlash,idleAnim:p.idleAnim,walkAnim:p.walkAnim,matchStats:{kills:p.matchStats.kills,deaths:p.matchStats.deaths,assists:p.matchStats.assists,damageDealt:p.matchStats.damageDealt,damageReceived:p.matchStats.damageReceived},magicCastUntil:p.magicCastUntil||0,meleeTimer:p.meleeTimer||0,activeBar:p.activeBar.map(s=>({id:s.id,cdRemaining:s.cdRemaining}))})),projectiles:b.projectiles.map(s=>({...s}))};
}
module.exports={WORLD_W,WORLD_H,createTerrain,makeBattle,configurePlayer,applyInput,stepBattle,snapshot,carveCrater};
