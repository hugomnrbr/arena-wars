// ============================================================================
// ARENA WARS - game.js
// Sistema de Combate 2D Lateral com Terreno Destrutível, Classes, Armas Modulares
// e Encaixe/Rotação Corrigidos (Pivô na Empunhadura + Espelhamento Vertical)
// ============================================================================

const canvas = document.getElementById('gameCanvas') || document.querySelector('canvas');
const ctx = canvas ? canvas.getContext('2d') : null;

// ============================================================================
// 1. CONFIGURAÇÃO DE SPRITES, CLASSES E ARMAS
// ============================================================================

const SPRITE_GRID = {
    cols: 5,
    rows: 4,
    cellW: 256,
    cellH: 256,
    animations: {
        IDLE: { row: 0, frames: 5, fps: 8 },
        RUN:  { row: 1, frames: 5, fps: 12 },
        JUMP: { row: 2, frames: 5, fps: 10 },
        DASH: { row: 3, frames: 5, fps: 15 }
    }
};

const CLASSES_CONFIG = {
    guerreiro: {
        id: 'guerreiro',
        name: 'Guerreiro',
        hp: 130,
        speed: 240,
        jumpForce: -560,
        spritePath: 'assets/chars/guerreiro.png',
        defaultWeapon: 'espada_plasma',
        isMelee: true
    },
    assassino: {
        id: 'assassino',
        name: 'Assassino',
        hp: 100,
        speed: 310,
        jumpForce: -610,
        spritePath: 'assets/chars/assassino.png',
        defaultWeapon: 'adaga_sombria',
        isMelee: true
    },
    tank: {
        id: 'tank',
        name: 'Tank',
        hp: 200,
        speed: 195,
        jumpForce: -500,
        spritePath: 'assets/chars/tank.png',
        defaultWeapon: 'metralhadora_pesada',
        isMelee: false
    },
    mago: {
        id: 'mago',
        name: 'Mago',
        hp: 105,
        speed: 245,
        jumpForce: -550,
        spritePath: 'assets/chars/mago.png',
        defaultWeapon: 'cajado_arcano',
        isMelee: false
    },
    curandeiro: {
        id: 'curandeiro',
        name: 'Curandeiro',
        hp: 115,
        speed: 250,
        jumpForce: -555,
        spritePath: 'assets/chars/curandeiro.png',
        defaultWeapon: 'rifle_luz',
        isMelee: false
    }
};

// Definição de ponto de empunhadura (gripRatioX, gripRatioY) e escala por arma
const WEAPONS_CONFIG = {
    metralhadora_pesada: {
        id: 'metralhadora_pesada',
        name: 'Metralhadora Pesada',
        src: 'assets/weapons/tank_minigun.png',
        width: 72,
        height: 34,
        gripRatioX: 0.28, // Onde a mão segura no eixo X (0 = esquerda, 1 = direita)
        gripRatioY: 0.52, // Onde a mão segura no eixo Y (0 = topo, 1 = base)
        muzzleOffsetY: -2,
        shoulderX: 8,
        shoulderY: 6,
        fireRate: 0.14,
        damage: 14,
        bulletSpeed: 880,
        color: '#38bdf8'
    },
    cajado_arcano: {
        id: 'cajado_arcano',
        name: 'Cajado Arcano',
        src: 'assets/weapons/mago_staff.png',
        width: 68,
        height: 28,
        gripRatioX: 0.35,
        gripRatioY: 0.50,
        muzzleOffsetY: 0,
        shoulderX: 10,
        shoulderY: 4,
        fireRate: 0.45,
        damage: 34,
        bulletSpeed: 720,
        color: '#c084fc'
    },
    rifle_luz: {
        id: 'rifle_luz',
        name: 'Rifle de Luz',
        src: 'assets/weapons/curandeiro_rifle.png',
        width: 64,
        height: 28,
        gripRatioX: 0.26,
        gripRatioY: 0.54,
        muzzleOffsetY: -1,
        shoulderX: 8,
        shoulderY: 5,
        fireRate: 0.28,
        damage: 22,
        bulletSpeed: 820,
        color: '#34d399'
    },
    espada_plasma: {
        id: 'espada_plasma',
        name: 'Espada de Plasma',
        src: 'assets/weapons/guerreiro_sword.png',
        width: 66,
        height: 26,
        gripRatioX: 0.18,
        gripRatioY: 0.50,
        muzzleOffsetY: 0,
        shoulderX: 10,
        shoulderY: 6,
        fireRate: 0.35,
        damage: 38,
        bulletSpeed: 0,
        meleeRange: 85,
        color: '#fb923c'
    },
    adaga_sombria: {
        id: 'adaga_sombria',
        name: 'Adaga Sombria',
        src: 'assets/weapons/assassino_dagger.png',
        width: 46,
        height: 20,
        gripRatioX: 0.22,
        gripRatioY: 0.50,
        muzzleOffsetY: 0,
        shoulderX: 11,
        shoulderY: 7,
        fireRate: 0.22,
        damage: 28,
        bulletSpeed: 0,
        meleeRange: 68,
        color: '#4ade80'
    }
};

// ============================================================================
// 2. GESTOR DE IMAGENS (SPRITES E ARMAS)
// ============================================================================

const AssetLoader = {
    images: {},
    load(key, src) {
        if (this.images[key]) return this.images[key];
        const img = new Image();
        img.src = src;
        this.images[key] = img;
        return img;
    },
    preloadAll() {
        Object.values(CLASSES_CONFIG).forEach(cls => {
            this.load('char_' + cls.id, cls.spritePath);
        });
        Object.values(WEAPONS_CONFIG).forEach(wpn => {
            this.load('wpn_' + wpn.id, wpn.src);
        });
    }
};

AssetLoader.preloadAll();

// ============================================================================
// 3. MAPA E TERRENO DESTRUTÍVEL (CHÃO DESTRUTÍVEL + PLATAFORMAS SÓLIDAS)
// ============================================================================

class ArenaMap {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.groundHeights = new Float32Array(width);
        this.platforms = [];
        this.spikes = [];
        this.generate();
    }

    generate() {
        // Terreno ondulado largo
        for (let x = 0; x < this.width; x++) {
            const wave1 = Math.sin(x * 0.0045) * 42;
            const wave2 = Math.cos(x * 0.011) * 16;
            this.groundHeights[x] = this.height - 115 + wave1 + wave2;
        }

        // Plataformas suspensas (não destrutíveis)
        this.platforms = [
            { x: this.width * 0.22, y: this.height - 255, w: 180, h: 18 },
            { x: this.width * 0.58, y: this.height - 255, w: 220, h: 18 },
            { x: this.width * 0.40, y: this.height - 375, w: 190, h: 18 }
        ];

        // Armadilhas de espinhos nas extremidades
        this.spikes = [
            { x: this.width - 130, w: 90, h: 22 }
        ];
    }

    getGroundY(x) {
        const ix = Math.max(0, Math.min(this.width - 1, Math.floor(x)));
        return this.groundHeights[ix];
    }

    // Cratera no terreno causada por projéteis (exclui plataformas)
    deformGround(hitX, radius = 26, depth = 18) {
        const startX = Math.max(0, Math.floor(hitX - radius));
        const endX = Math.min(this.width - 1, Math.ceil(hitX + radius));
        for (let x = startX; x <= endX; x++) {
            const dist = Math.abs(x - hitX) / radius;
            const crater = Math.cos(dist * (Math.PI / 2)) * depth;
            this.groundHeights[x] = Math.min(this.height - 24, this.groundHeights[x] + crater);
        }
    }

    draw(ctx) {
        // Fundo céu desértico/cyber-fantasy
        const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
        bgGrad.addColorStop(0, '#d97742');
        bgGrad.addColorStop(1, '#f3a678');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, this.width, this.height);

        // Pilares de fundo decorativos
        ctx.fillStyle = 'rgba(255, 224, 194, 0.28)';
        ctx.fillRect(this.width * 0.25, 0, this.width * 0.5, this.height);

        // Plataformas suspensas sólidas
        this.platforms.forEach(p => {
            ctx.fillStyle = '#c2410c';
            ctx.fillRect(p.x, p.y, p.w, p.h);
            ctx.fillStyle = '#ea580c';
            ctx.fillRect(p.x, p.y, p.w, 5);
        });

        // Camada principal do chão destrutível
        ctx.beginPath();
        ctx.moveTo(0, this.height);
        for (let x = 0; x < this.width; x += 2) {
            ctx.lineTo(x, this.groundHeights[x]);
        }
        ctx.lineTo(this.width, this.height);
        ctx.closePath();
        ctx.fillStyle = '#c2410c';
        ctx.fill();

        // Borda superior iluminada do terreno
        ctx.beginPath();
        for (let x = 0; x < this.width; x += 2) {
            if (x === 0) ctx.moveTo(x, this.groundHeights[x]);
            else ctx.lineTo(x, this.groundHeights[x]);
        }
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Subsolo escuro
        ctx.beginPath();
        ctx.moveTo(0, this.height);
        for (let x = 0; x < this.width; x += 4) {
            ctx.lineTo(x, this.groundHeights[x] + 38);
        }
        ctx.lineTo(this.width, this.height);
        ctx.closePath();
        ctx.fillStyle = '#6b2410';
        ctx.fill();

        // Espinhos
        this.spikes.forEach(sp => {
            const count = 4;
            const step = sp.w / count;
            for (let i = 0; i < count; i++) {
                const sx = sp.x + i * step;
                const baseY = this.getGroundY(sx + step * 0.5);
                ctx.beginPath();
                ctx.moveTo(sx, baseY + 4);
                ctx.lineTo(sx + step * 0.5, baseY - sp.h);
                ctx.lineTo(sx + step, baseY + 4);
                ctx.closePath();
                ctx.fillStyle = '#94a3b8';
                ctx.fill();
                ctx.strokeStyle = '#0f172a';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        });
    }
}

// ============================================================================
// 4. ENTIDADE JOGADOR / BOT & RENDERIZAÇÃO CORRIGIDA DA ARMA
// ============================================================================

class Fighter {
    constructor({ id, name, classId, x, y, isBot = false }) {
        const cls = CLASSES_CONFIG[classId] || CLASSES_CONFIG.tank;
        this.id = id;
        this.name = name;
        this.classId = cls.id;
        this.isBot = isBot;

        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.radius = 28;
        this.height = 68;

        this.maxHp = cls.hp;
        this.hp = cls.hp;
        this.speed = cls.speed;
        this.jumpForce = cls.jumpForce;

        // Inventário de 2 slots de armas com 1 ativa
        this.weaponSlots = [cls.defaultWeapon, 'adaga_sombria'];
        this.activeSlot = 0;

        this.aimAngle = 0; // radianos (-PI a PI)
        this.facing = 1;   // 1 = direita, -1 = esquerda
        this.onGround = false;

        this.fireCooldown = 0;
        this.swingTimer = 0;
        this.animState = 'IDLE';
        this.animFrame = 0;
        this.animTimer = 0;
    }

    get currentWeapon() {
        const wpnId = this.weaponSlots[this.activeSlot];
        return WEAPONS_CONFIG[wpnId] || WEAPONS_CONFIG.metralhadora_pesada;
    }

    switchWeaponSlot(slotIndex) {
        if (slotIndex >= 0 && slotIndex < this.weaponSlots.length) {
            this.activeSlot = slotIndex;
        }
    }

    // Calcula a posição exata do ombro/empunhadura e da boca do cano
    getWeaponTransform() {
        const wpn = this.currentWeapon;
        const isFacingLeft = Math.cos(this.aimAngle) < 0;
        this.facing = isFacingLeft ? -1 : 1;

        const pivotX = this.x + (isFacingLeft ? -wpn.shoulderX : wpn.shoulderX);
        const pivotY = (this.y - this.height * 0.48) + wpn.shoulderY;

        // Distância da empunhadura até a ponta do cano
        const barrelLength = wpn.width * (1 - wpn.gripRatioX);
        const muzzleX = pivotX + Math.cos(this.aimAngle) * barrelLength;
        const muzzleY = pivotY + Math.sin(this.aimAngle) * barrelLength + (wpn.muzzleOffsetY || 0);

        return {
            wpn,
            isFacingLeft,
            pivotX,
            pivotY,
            muzzleX,
            muzzleY
        };
    }

    update(dt, map, bullets, enemies) {
        if (this.hp <= 0) return;

        if (this.fireCooldown > 0) this.fireCooldown -= dt;
        if (this.swingTimer > 0) this.swingTimer -= dt;

        // IA simples para bots (mira no jogador mais próximo)
        if (this.isBot && enemies.length > 0) {
            const target = enemies[0];
            const dx = target.x - this.x;
            const dy = (target.y - target.height * 0.5) - (this.y - this.height * 0.5);
            this.aimAngle = Math.atan2(dy, dx);

            const dist = Math.hypot(dx, dy);
            if (dist > 340) {
                this.vx = Math.sign(dx) * this.speed * 0.65;
            } else if (dist < 220) {
                this.vx = -Math.sign(dx) * this.speed * 0.5;
            } else {
                this.vx = 0;
            }

            if (this.fireCooldown <= 0) {
                this.attack(bullets, enemies);
            }
        }

        // Física e gravidade
        this.vy += 1350 * dt;
        const prevY = this.y;
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        // Limites laterais
        this.x = Math.max(30, Math.min(map.width - 30, this.x));
        this.onGround = false;

        // Colisão com plataformas (somente descendo)
        if (this.vy >= 0) {
            for (const p of map.platforms) {
                if (
                    this.x >= p.x &&
                    this.x <= p.x + p.w &&
                    prevY <= p.y &&
                    this.y >= p.y
                ) {
                    this.y = p.y;
                    this.vy = 0;
                    this.onGround = true;
                }
            }
        }

        // Colisão com chão destrutível
        const groundY = map.getGroundY(this.x);
        if (this.y >= groundY) {
            this.y = groundY;
            this.vy = 0;
            this.onGround = true;
        }

        // Atualiza animação
        if (!this.onGround) {
            this.animState = 'JUMP';
        } else if (Math.abs(this.vx) > 15) {
            this.animState = 'RUN';
        } else {
            this.animState = 'IDLE';
        }

        const anim = SPRITE_GRID.animations[this.animState];
        this.animTimer += dt;
        if (this.animTimer >= 1 / anim.fps) {
            this.animTimer = 0;
            this.animFrame = (this.animFrame + 1) % anim.frames;
        }
    }

    attack(bullets, enemies) {
        if (this.fireCooldown > 0 || this.hp <= 0) return;

        const { wpn, muzzleX, muzzleY } = this.getWeaponTransform();
        this.fireCooldown = wpn.fireRate;
        this.swingTimer = 0.14;

        if (wpn.meleeRange) {
            // Ataque corpo a corpo (Guerreiro / Assassino)
            enemies.forEach(enemy => {
                if (enemy.id === this.id || enemy.hp <= 0) return;
                const dist = Math.hypot(enemy.x - this.x, (enemy.y - 32) - (this.y - 32));
                if (dist <= wpn.meleeRange) {
                    enemy.hp = Math.max(0, enemy.hp - wpn.damage);
                }
            });
        } else {
            // Disparo de projétil saindo da boca do cano
            bullets.push({
                ownerId: this.id,
                x: muzzleX,
                y: muzzleY,
                vx: Math.cos(this.aimAngle) * wpn.bulletSpeed,
                vy: Math.sin(this.aimAngle) * wpn.bulletSpeed,
                damage: wpn.damage,
                color: wpn.color,
                radius: 6
            });
        }
    }

    drawCharacter(ctx) {
        const sprite = AssetLoader.images['char_' + this.classId];
        const drawW = 84;
        const drawH = 84;
        const isFacingLeft = Math.cos(this.aimAngle) < 0;

        ctx.save();
        ctx.translate(this.x, this.y - drawH * 0.46);
        if (isFacingLeft) {
            ctx.scale(-1, 1);
        }

        if (sprite && sprite.complete && sprite.naturalWidth > 0) {
            const anim = SPRITE_GRID.animations[this.animState];
            const sx = this.animFrame * SPRITE_GRID.cellW;
            const sy = anim.row * SPRITE_GRID.cellH;
            ctx.drawImage(
                sprite,
                sx, sy, SPRITE_GRID.cellW, SPRITE_GRID.cellH,
                -drawW / 2, -drawH / 2, drawW, drawH
            );
        } else {
            // Fallback estilizado caso o PNG ainda não esteja na pasta
            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            ctx.roundRect(-20, -34, 40, 62, 12);
            ctx.fill();
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Visor
            ctx.fillStyle = '#f59e0b';
            ctx.fillRect(2, -24, 14, 10);
        }

        ctx.restore();
    }

    // ========================================================================
    // RENDERIZAÇÃO CORRIGIDA DA ARMA (SEM INVERSÃO OU ENTRA-NO-PEITO)
    // ========================================================================
    drawWeapon(ctx) {
        const { wpn, isFacingLeft, pivotX, pivotY } = this.getWeaponTransform();
        const weaponImg = AssetLoader.images['wpn_' + wpn.id];

        ctx.save();
        ctx.translate(pivotX, pivotY);

        // Animação extra de golpe para armas brancas
        let meleeSwingOffset = 0;
        if (wpn.meleeRange && this.swingTimer > 0) {
            meleeSwingOffset = (0.14 - this.swingTimer) * 7.5;
        }

        if (isFacingLeft) {
            // Espelha verticalmente e inverte o ângulo para manter o carregador para baixo
            // e o cano perfeitamente alinhado com a mira à esquerda
            ctx.scale(1, -1);
            ctx.rotate(-this.aimAngle + meleeSwingOffset);
        } else {
            ctx.rotate(this.aimAngle + meleeSwingOffset);
        }

        // Desenha ancorado exatamente no ponto da empunhadura (gripRatioX, gripRatioY)
        const offsetX = -wpn.width * wpn.gripRatioX;
        const offsetY = -wpn.height * wpn.gripRatioY;

        if (weaponImg && weaponImg.complete && weaponImg.naturalWidth > 0) {
            ctx.drawImage(weaponImg, offsetX, offsetY, wpn.width, wpn.height);
        } else {
            // Fallback visual caso o PNG da arma não carregue
            ctx.fillStyle = '#334155';
            ctx.fillRect(offsetX, offsetY + wpn.height * 0.25, wpn.width, wpn.height * 0.45);
            ctx.fillStyle = wpn.color;
            ctx.fillRect(offsetX + wpn.width * 0.7, offsetY + wpn.height * 0.3, wpn.width * 0.28, wpn.height * 0.35);
        }

        ctx.restore();
    }

    drawHUD(ctx) {
        const barW = 64;
        const barH = 7;
        const topY = this.y - this.height - 22;

        // Nome + Classe
        ctx.font = 'bold 12px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = this.isBot ? '#fca5a5' : '#fde047';
        ctx.fillText(this.name, this.x, topY - 6);

        // Fundo da barra de vida
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(this.x - barW / 2 - 1, topY - 1, barW + 2, barH + 2);

        // Vida atual
        const hpRatio = Math.max(0, this.hp / this.maxHp);
        ctx.fillStyle = this.isBot ? '#f87171' : '#4ade80';
        ctx.fillRect(this.x - barW / 2, topY, barW * hpRatio, barH);
    }

    draw(ctx) {
        if (this.hp <= 0) return;
        this.drawCharacter(ctx);
        this.drawWeapon(ctx);
        this.drawHUD(ctx);
    }
}

// ============================================================================
// 5. LOOP PRINCIPAL E CONTROLES (MOUSE + TECLADO + JOYSTICK MOBILE)
// ============================================================================

const ArenaGame = {
    map: null,
    player: null,
    bot: null,
    bullets: [],
    keys: {},
    mouse: { x: 0, y: 0, down: false },
    lastTime: 0,

    init() {
        if (!canvas || !ctx) return;
        this.resize();
        window.addEventListener('resize', () => this.resize());

        this.map = new ArenaMap(Math.max(1280, canvas.width), canvas.height);

        this.player = new Fighter({
            id: 'p1',
            name: 'VOCÊ (Tank)',
            classId: 'tank',
            x: 240,
            y: 200,
            isBot: false
        });

        this.bot = new Fighter({
            id: 'bot1',
            name: 'MagoSupremo',
            classId: 'mago',
            x: 780,
            y: 200,
            isBot: true
        });

        this.bindInputs();
        this.lastTime = performance.now();
        requestAnimationFrame(t => this.loop(t));
    },

    resize() {
        if (!canvas) return;
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    },

    bindInputs() {
        window.addEventListener('keydown', e => {
            this.keys[e.code] = true;
            if (e.code === 'Digit1') this.player.switchWeaponSlot(0);
            if (e.code === 'Digit2') this.player.switchWeaponSlot(1);
        });

        window.addEventListener('keyup', e => {
            this.keys[e.code] = false;
        });

        canvas.addEventListener('mousemove', e => {
            const rect = canvas.getBoundingClientRect();
            this.mouse.x = e.clientX - rect.left;
            this.mouse.y = e.clientY - rect.top;
        });

        canvas.addEventListener('mousedown', () => {
            this.mouse.down = true;
        });

        window.addEventListener('mouseup', () => {
            this.mouse.down = false;
        });
    },

    handlePlayerInput() {
        if (!this.player || this.player.hp <= 0) return;

        let moveX = 0;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;
        this.player.vx = moveX * this.player.speed;

        if ((this.keys['KeyW'] || this.keys['ArrowUp'] || this.keys['Space']) && this.player.onGround) {
            this.player.vy = this.player.jumpForce;
            this.player.onGround = false;
        }

        // Atualiza ângulo de mira em relação ao pivô do ombro do jogador
        const pivotY = this.player.y - this.player.height * 0.48;
        this.player.aimAngle = Math.atan2(this.mouse.y - pivotY, this.mouse.x - this.player.x);

        if (this.mouse.down) {
            this.player.attack(this.bullets, [this.bot]);
        }
    },

    updateBullets(dt) {
        const fighters = [this.player, this.bot];

        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            // Fora da tela
            if (b.x < 0 || b.x > this.map.width || b.y < -200 || b.y > this.map.height) {
                this.bullets.splice(i, 1);
                continue;
            }

            // Colisão com terreno destrutível
            if (b.y >= this.map.getGroundY(b.x)) {
                this.map.deformGround(b.x, 28, 16);
                this.bullets.splice(i, 1);
                continue;
            }

            // Colisão com lutadores
            for (const f of fighters) {
                if (f.id === b.ownerId || f.hp <= 0) continue;
                const centerY = f.y - f.height * 0.5;
                if (Math.hypot(b.x - f.x, b.y - centerY) <= f.radius + b.radius) {
                    f.hp = Math.max(0, f.hp - b.damage);
                    this.bullets.splice(i, 1);
                    break;
                }
            }
        }
    },

    drawBullets(ctx) {
        this.bullets.forEach(b => {
            const angle = Math.atan2(b.vy, b.vx);
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(angle);

            // Rastro luminoso
            ctx.shadowColor = b.color;
            ctx.shadowBlur = 12;
            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.roundRect(-14, -4, 24, 8, 4);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.fillRect(-4, -2, 12, 4);
            ctx.restore();
        });
    },

    loop(now) {
        const dt = Math.min(0.05, (now - this.lastTime) / 1000);
        this.lastTime = now;

        this.handlePlayerInput();
        this.player.update(dt, this.map, this.bullets, [this.bot]);
        this.bot.update(dt, this.map, this.bullets, [this.player]);
        this.updateBullets(dt);

        this.map.draw(ctx);
        this.player.draw(ctx);
        this.bot.draw(ctx);
        this.drawBullets(ctx);

        requestAnimationFrame(t => this.loop(t));
    }
};

window.addEventListener('DOMContentLoaded', () => ArenaGame.init());
