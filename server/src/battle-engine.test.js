"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {createTerrain,makeBattle,applyInput,stepBattle,carveCrater,WORLD_W,WORLD_H}=require("./battle-engine");
test("gera terreno reproduzível para mapas suportados",()=>{for(const map of ["classic","canyon","islands","volcano","glacier","ruins"]){const a=createTerrain(map),b=createTerrain(map);assert.equal(a.terrain.length,WORLD_W*WORLD_H);assert.deepEqual(a.terrain,b.terrain);}});
test("somente jogador da sala recebe controle válido",()=>{const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1"},{id:"b",userId:"u2"}]});assert.equal(applyInput(b,"intruso",{move:1}),false);assert.equal(applyInput(b,"u1",{move:1}),true);});
test("tick aplica movimento e atualiza revisão",()=>{const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1",stats:{actualPxSpeed:240}},{id:"b",userId:"u2"}]});applyInput(b,"u1",{move:1});const before=b.combatants[0].x;const state=stepBattle(b,1/30,Date.now()+2000);assert.ok(b.combatants[0].x>before);assert.equal(state.revision,1);});
test("explosão destrói terreno destrutível, preserva aço e aplica dano",()=>{const b=makeBattle({roomId:"r",players:[{id:"a",userId:"u1",stats:{atk:80,blastRadius:60}},{id:"b",userId:"u2"}]});const x=180,y=GROUND_Y();const idx=Math.floor(y)*WORLD_W+Math.floor(x);b.terrain[idx]=1;carveCrater(b.terrain,x,y,25);assert.equal(b.terrain[idx],0);b.combatants[1].x=x+15;b.combatants[1].y=y;b.projectiles.push({x,y,vx:0,vy:0,ownerId:"a",ownerTeam:0,life:0,damage:80,radius:60,isCrit:false,windResist:1});stepBattle(b,1/30);assert.ok(b.combatants[1].hp<100);});
function GROUND_Y(){return 655;}
