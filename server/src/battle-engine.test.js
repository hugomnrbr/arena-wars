"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createTerrain,makeBattle,configurePlayer,applyInput,stepBattle,carveCrater,WORLD_W,WORLD_H}=require("./battle-engine");
test("gera terreno reproduzível para mapas suportados",()=>{for(const map of ["classic","canyon","islands","volcano","glacier","ruins"]){const a=createTerrain(map),b=createTerrain(map);assert.equal(a.terrain.length,WORLD_W*WORLD_H);assert.deepEqual(a.terrain,b.terrain);}});
test("somente jogador da sala recebe controle válido",()=>{const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});assert.equal(applyInput(b,"intruso",{move:1}),false);assert.equal(applyInput(b,"u1",{move:1}),true);});
test("tick aplica movimento e atualiza revisão",()=>{const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1",stats:{actualPxSpeed:240}},{id:"b",userId:"u2"}]});const now=Date.now();applyInput(b,"u1",{move:1},now);const before=b.combatants[0].x;const state=stepBattle(b,1/30,now+16);assert.ok(b.combatants[0].x>before);assert.equal(state.revision,1);});
test("explosão destrói terreno destrutível, preserva aço e aplica dano",()=>{const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1",stats:{atk:80,blastRadius:60}},{id:"b",userId:"u2"}]});const x=180,y=GROUND_Y();const idx=Math.floor(y)*WORLD_W+Math.floor(x);b.terrain[idx]=1;carveCrater(b.terrain,x,y,25);assert.equal(b.terrain[idx],0);b.combatants[1].x=x+15;b.combatants[1].y=y;b.projectiles.push({x,y,vx:0,vy:0,ownerId:"a",ownerTeam:0,life:0,damage:80,radius:60,isCrit:false,windResist:1});stepBattle(b,1/30);assert.ok(b.combatants[1].hp<100);});
function GROUND_Y(){return 655;}

test("pulo, dash e habilidade são acionados uma vez por pressionamento",()=>{
 const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1",activeBar:[{id:"s",kind:"shield",maxCdMs:5000}]},{id:"b",userId:"u2"}]});
 applyInput(b,"u1",{jump:true,dash:true,skillSlot:0},1000);
 const first=b.inputs.get("u1");
 assert.equal(first.jumpPressed,true);
 assert.equal(first.dashPressed,true);
 assert.equal(first.skillPressed,true);
 applyInput(b,"u1",{jump:true,dash:true,skillSlot:0},1016);
 const held=b.inputs.get("u1");
 assert.equal(held.jumpPressed,false);
 assert.equal(held.dashPressed,false);
 assert.equal(held.skillPressed,false);
 applyInput(b,"u1",{jump:false,dash:false,skillSlot:null},1032);
 applyInput(b,"u1",{jump:true,dash:true,skillSlot:0},1048);
 assert.equal(b.inputs.get("u1").jumpPressed,true);
});
test("comando antigo não mantém personagem andando ou atirando",()=>{
 const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
 applyInput(b,"u1",{move:1,fire:true},1000);
 const startX=b.combatants[0].x;
 stepBattle(b,1/30,1600);
 assert.equal(b.combatants[0].x,startX);
 assert.equal(b.projectiles.length,0);
});

test("configuração de habilidades aceita apenas tipos permitidos",()=>{
 const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
 assert.equal(configurePlayer(b,"u1",{activeBar:[
  {id:"assassin_s1",kind:"blink_crit",cd:6},
  {id:"assassin_s2",kind:"instant_shot",cd:4},
  {id:"bad",kind:"run_arbitrary_code",cd:1}
 ]}),true);
 assert.equal(b.combatants[0].activeBar.length,2);
 assert.equal(b.combatants[0].activeBar[1].kind,"instant_shot");
});
test("habilidade de leque cria projéteis no servidor",()=>{
 const b=makeBattle({roomId:"r",players:[
  {id:"a",userId:"u1",activeBar:[{id:"s",kind:"fan_3",cd:9,mult:.6}]},
  {id:"b",userId:"u2"}
 ]});
 configurePlayer(b,"u1",{activeBar:[{id:"s",kind:"fan_3",cd:9,mult:.6}]});
 applyInput(b,"u1",{skillSlot:0},1000);
 stepBattle(b,1/30,1016);
 assert.equal(b.projectiles.length,3);
});

test("atributos recebidos são limitados pelo servidor",()=>{
 const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
 configurePlayer(b,"u1",{stats:{hp:9999,atk:9999,def:-50,actualShotCdMs:1,actualPxSpeed:9999}});
 const p=b.combatants[0];
 assert.equal(Number.isFinite(p.shotCdMs),true);
 assert.equal(p.maxHp,600);
 assert.equal(p.stats.atk,220);
 assert.equal(p.stats.def,0);
 assert.equal(p.shotCdMs,320);
 assert.equal(p.stats.actualPxSpeed,500);
});


test("tracks damage, kills, deaths, assists and publishes MVP",()=>{
 const b=makeBattle({roomId:"stats",players:[
  {id:"a",userId:"u1",stats:{atk:120,blastRadius:60}},
  {id:"b",userId:"u2",stats:{hp:100}}
 ]});
 const attacker=b.combatants[0],victim=b.combatants[1];
 victim.x=attacker.x+15;victim.y=655;
 b.projectiles.push({x:attacker.x,y:655,vx:0,vy:0,ownerId:attacker.id,ownerTeam:attacker.team,life:0,damage:500,radius:60,isCrit:false,windResist:1});
 const state=stepBattle(b,1/30,Date.now());
 assert.equal(attacker.matchStats.kills,1);
 assert.equal(victim.matchStats.deaths,1);
 assert.ok(attacker.matchStats.damageDealt>0);
 assert.equal(state.mvp.userId,"u1");
 assert.equal(state.combatants.find(p=>p.id==="a").matchStats.kills,1);
});


test("mago conjura bola de fogo com dano ampliado e recarga fixa de 1,5s",()=>{
 const b=makeBattle({roomId:"mage",players:[{id:"m",userId:"mage-user",classId:"mage",stats:{atk:100,actualShotCdMs:4500,blastRadius:48}},{id:"f",userId:"foe",classId:"fighter"}]});
 const mage=b.combatants[0];
 applyInput(b,"mage-user",{fire:true},10000);
 stepBattle(b,1/30,10016);
 assert.equal(b.projectiles.length,1);
 assert.equal(b.projectiles[0].kind,"fireball");
 assert.ok(b.projectiles[0].damage>=155);
 assert.equal(mage.shotCdMs,1500);
 applyInput(b,"mage-user",{fire:true},10100);
 stepBattle(b,1/30,10116);
 assert.equal(b.projectiles.length,1,"não deve permitir segundo disparo antes de 1,5s");
 applyInput(b,"mage-user",{fire:true},11520);
 stepBattle(b,1/30,11536);
 assert.equal(b.projectiles.length,2,"deve liberar novo disparo após 1,5s");
});

test("setup online identifica o mago e mantém recarga mágica em 1,5s",()=>{
 const b=makeBattle({roomId:"mage-setup",players:[{id:"m",userId:"u1"},{id:"f",userId:"u2"}]});
 configurePlayer(b,"u1",{stats:{classId:"mage",atk:100,actualShotCdMs:4200}});
 assert.equal(b.combatants[0].classId,"mage");
 assert.equal(b.combatants[0].shotCdMs,1500);
});

test("assassino aplica golpe corpo a corpo sem criar projétil e sincroniza animação",()=>{
 const b=makeBattle({roomId:"assassin-melee",players:[{id:"a",userId:"a",classId:"assassin",stats:{atk:40}},{id:"f",userId:"f",classId:"fighter",stats:{atk:10}}]});
 b.combatants[0].x=100;b.combatants[0].y=100;b.combatants[0].aimAngle=0;
 b.combatants[1].x=155;b.combatants[1].y=100;
 applyInput(b,"a",{fire:true,aimAngle:0},10000);stepBattle(b,1/30,10016);
 assert.equal(b.projectiles.length,0);
 assert.equal(b.combatants[0].meleeTimer,260);
 assert.ok(b.combatants[1].hp<100);
});

test("queda aterrissa na plataforma cruzada mesmo com uma borda mais alta em apenas um lado",()=>{
 const b=makeBattle({roomId:"swept-edge",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
 b.terrain.fill(0);
 const p=b.combatants[0];
 p.x=1000;p.y=605;p.vy=600;p.onGround=false;
 const halfW=p.w*.5-4;
 const left=Math.floor(p.x-halfW+2),center=Math.floor(p.x),right=Math.floor(p.x+halfW-2);
 // A borda esquerda já está acima dos pés; o centro e a direita têm chão em y=650.
 for(let y=620;y<WORLD_H;y++)b.terrain[y*WORLD_W+left]=1;
 for(let y=650;y<WORLD_H;y++){b.terrain[y*WORLD_W+center]=1;b.terrain[y*WORLD_W+right]=1;}
 stepBattle(b,1/30,Date.now());
 assert.equal(p.onGround,true);
 assert.equal(p.vy,0);
 assert.ok(Math.abs((p.y+p.h/2)-650)<0.001);
});

test("dash tem recarga de exatamente 1,5 segundo no servidor",()=>{
 const b=makeBattle({roomId:"dash-15",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
 const p=b.combatants[0];
 applyInput(b,"u1",{move:1,dash:true},1000);stepBattle(b,1/30,1016);
 assert.equal(p.dashCooldown,1500);
 stepBattle(b,1/30,1516);
 assert.ok(p.dashCooldown<1500);
});

test("projétil rápido acerta a hitbox da cabeça mesmo atravessando entre ticks",()=>{
 const b=makeBattle({roomId:"head-hit",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
 b.terrain.fill(0);
 const shooter=b.combatants[0],target=b.combatants[1];
 target.x=500;target.y=300;shooter.x=300;shooter.y=300;
 const hp=target.hp;
 b.projectiles.push({x:target.x-70,y:target.y-25,vx:2400,vy:0,ownerId:shooter.id,ownerTeam:shooter.team,life:2,damage:60,radius:20,isCrit:false,windResist:0});
 stepBattle(b,1/30,Date.now());
 assert.ok(target.hp<hp,"o projétil deve atingir a região da cabeça");
 assert.equal(b.projectiles.length,0,"o projétil deve ser removido após o impacto");
});


test("queda alta aumenta dano direto em comparação com tiro rasante",()=>{
 const damageFor=(fallHeight)=>{
  const b=makeBattle({roomId:"impact-"+fallHeight,players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});
  b.terrain.fill(0);
  const shooter=b.combatants[0],target=b.combatants[1];
  target.x=500;target.y=300;shooter.x=200;shooter.y=300;
  const hp=target.hp;
  b.projectiles.push({x:490,y:290,apexY:290-fallHeight,vx:600,vy:0,ownerId:shooter.id,ownerTeam:shooter.team,life:2,damage:100,radius:20,isCrit:false,windResist:0});
  stepBattle(b,1/30,Date.now());
  assert.ok(target.hp<hp,"o tiro deve acertar diretamente o personagem");
  return hp-target.hp;
 };
 const lowDamage=damageFor(0),highDamage=damageFor(300);
 assert.ok(highDamage>lowDamage, `queda alta (${highDamage}) deve causar mais dano que tiro baixo (${lowDamage})`);
});
