
import { loadSaveData, updateStat, saveSaveData } from '../saveManager.js';

let animationId;
let ctx;
let canvas;
let playerFighter;
let enemyFighter;
let particles = [];
let gameActive = false;
let returnCallback;
let rnd;

// Simple Seeded RNG (Linear Congruential Generator)
class Random {
    constructor(seed) {
        this.seed = seed % 2147483647;
        if (this.seed <= 0) this.seed += 2147483646;
    }

    next() {
        this.seed = (this.seed * 16807) % 2147483647;
        return (this.seed - 1) / 2147483646;
    }

    nextFloat(min, max) {
        if (typeof min === 'undefined') return this.next();
        if (typeof max === 'undefined') return this.next() * min;
        return min + (max - min) * this.next();
    }
}

// Constants
const GROUND_Y = 400;
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;

// Fighter States
const STATES = {
    IDLE: 'IDLE',
    MOVE_FWD: 'MOVE_FWD',
    MOVE_BACK: 'MOVE_BACK',
    ATTACK: 'ATTACK',
    BLOCK: 'BLOCK',
    HIT: 'HIT',
    WIN: 'WIN',
    LOSE: 'LOSE'
};

class Fighter {
    constructor(isPlayer, stats, name, rnd) {
        this.isPlayer = isPlayer;
        this.name = name;
        this.rnd = rnd;

        // Base Stats derived from inputs
        // HP: Base 100 + Defend Score * 2
        this.maxHp = 100 + (stats.defend || 0) * 2;
        this.hp = this.maxHp;

        // Attack: Base 10 + Combo Score * 1.5
        this.attackPower = 10 + (stats.attack || 0) * 1.5;

        // Speed: Base 3 + Strike Score * 0.05
        this.speed = 3 + (stats.strike || 0) * 0.05;

        // Block Chance: Base 10% + Defend Score * 0.5%
        this.blockChance = 0.1 + ((stats.defend || 0) * 0.005);
        if (this.blockChance > 0.8) this.blockChance = 0.8; // Cap at 80%

        // Physics & State
        this.width = 50;
        this.height = 100;
        this.x = isPlayer ? 100 : CANVAS_WIDTH - 150;
        this.y = GROUND_Y - this.height;
        this.vx = 0;
        this.color = isPlayer ? '#4caf50' : '#f44336'; // Green vs Red
        this.state = STATES.IDLE;
        this.stateTimer = 0;
        this.facing = isPlayer ? 1 : -1; // 1 = right, -1 = left

        // Combat Cooldowns
        this.attackCooldown = 0;
        this.stunTime = 0;
    }

    update(dt, opponent) {
        this.stateTimer -= dt;
        this.attackCooldown -= dt;
        this.stunTime -= dt;

        // Gravity / Ground Check (simple)
        this.y = GROUND_Y - this.height;

        if (this.state === STATES.HIT || this.state === STATES.LOSE || this.state === STATES.WIN) {
            if (this.stunTime <= 0 && this.state === STATES.HIT) {
                this.state = STATES.IDLE;
            }
            return; // Can't control char in these states
        }

        // AI Decision Tick (every 0.5s or so randomize)
        // For Player, since it's an autobattler, we also use AI.
        // But we can make the "Player AI" slightly smarter or just pure stats based.
        // Let's keep them symmetric for now.

        const dist = Math.abs((this.x + this.width / 2) - (opponent.x + opponent.width / 2));
        const attackRange = 80;

        if (this.stateTimer <= 0) {
            this.decideMove(dist, opponent);
        }

        // Execute State Actions
        if (this.state === STATES.MOVE_FWD) {
            this.x += this.speed * this.facing;
        } else if (this.state === STATES.MOVE_BACK) {
            this.x -= (this.speed * 0.7) * this.facing;
        } else if (this.state === STATES.ATTACK) {
            // Attack logic handled in state transition usually, 
            // but we can hold the pose here.
        }

        // Bounds Checking
        if (this.x < 0) this.x = 0;
        if (this.x > CANVAS_WIDTH - this.width) this.x = CANVAS_WIDTH - this.width;

        // Don't cross opponent
        if (this.isPlayer && this.x + this.width > opponent.x) {
            this.x = opponent.x - this.width;
        } else if (!this.isPlayer && this.x < opponent.x + opponent.width) {
            this.x = opponent.x + opponent.width;
        }
    }

    decideMove(dist, opponent) {
        // Simple AI
        const attackRange = 80;
        const roll = this.rnd.next();

        // If close enough to attack
        if (dist <= attackRange) {
            if (this.attackCooldown <= 0) {
                this.setState(STATES.ATTACK);
                this.tryAttack(opponent);
            } else {
                // Determine if we should block or back off
                if (roll < 0.5 && opponent.state === STATES.ATTACK) {
                    this.setState(STATES.BLOCK);
                } else {
                    this.setState(STATES.IDLE); // Wait for cooldown
                }
            }
        } else {
            // Move closer
            if (roll < 0.7) {
                this.setState(STATES.MOVE_FWD, 0.5 + this.rnd.next() * 0.5);
            } else if (roll < 0.9) {
                this.setState(STATES.IDLE, 0.3);
            } else {
                this.setState(STATES.MOVE_BACK, 0.3); // Baiting
            }
        }
    }

    setState(newState, duration = 0.5) {
        this.state = newState;
        this.stateTimer = duration;

        // Visual flair for attack
        if (newState === STATES.ATTACK) {
            this.stateTimer = 0.3; // Attack animation length
        }
    }

    tryAttack(opponent) {
        this.attackCooldown = 1.0; // Seconds between attacks

        // Delay damage slightly to match "animation"
        setTimeout(() => {
            if (this.state !== STATES.ATTACK) return; // Interrupted

            // Check Hit
            const dist = Math.abs((this.x + this.width / 2) - (opponent.x + opponent.width / 2));
            if (dist <= 100) { // Hitbox
                opponent.takeDamage(this.attackPower);
                createImpact(opponent.x + opponent.width / 2, opponent.y + 30);
            }
        }, 150);
    }

    takeDamage(amount) {
        if (this.state === STATES.BLOCK) {
            // Block Logic
            if (this.rnd.next() < this.blockChance) {
                // Perfect Block
                createFloatingText("BLOCK!", this.x, this.y - 20, '#fff');
                amount = 0;
            } else {
                // Chip Damage
                amount *= 0.2;
                createFloatingText("CHIP", this.x, this.y - 20, '#aaa');
            }
        } else {
            // Full Hit
            this.state = STATES.HIT;
            this.stunTime = 0.4;
            createFloatingText("-" + Math.floor(amount), this.x, this.y - 20, '#ff0000');
        }

        this.hp -= amount;
        if (this.hp <= 0) {
            this.hp = 0;
            this.state = STATES.LOSE;
        }
    }

    draw(ctx) {
        ctx.save();

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(this.x + this.width / 2, GROUND_Y, this.width / 1.5, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Main Body (Squash and Stretch)
        let drawH = this.height;
        let drawW = this.width;
        let drawX = this.x;
        let drawY = this.y;

        if (this.state === STATES.ATTACK) {
            drawW += 20; // Lunge
            if (this.facing === 1) drawX += 10;
            else drawX -= 30;
        } else if (this.state === STATES.HIT) {
            drawH -= 10; // Squash
            drawY += 10;
        }

        ctx.fillStyle = this.color;
        // Glow effect
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;

        ctx.fillRect(drawX, drawY, drawW, drawH);

        // Eyes / Headband (Direction indicator)
        ctx.fillStyle = 'white';
        if (this.facing === 1) {
            ctx.fillRect(drawX + drawW - 15, drawY + 20, 10, 10);
        } else {
            ctx.fillRect(drawX + 5, drawY + 20, 10, 10);
        }

        // Block Shield Visual
        if (this.state === STATES.BLOCK) {
            ctx.strokeStyle = '#00ffff';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(this.x + this.width / 2, this.y + this.height / 2, 60, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }
}

function createFloatingText(text, x, y, color) {
    particles.push({
        type: 'text',
        text: text,
        x: x,
        y: y,
        vx: rnd.nextFloat(-1, 1),
        vy: -2,
        life: 1.0,
        color: color
    });
}

function createImpact(x, y) {
    // Flash
    particles.push({
        type: 'flash',
        x: x,
        y: y,
        life: 0.1
    });

    // Sparks
    for (let i = 0; i < 5; i++) {
        particles.push({
            type: 'spark',
            x: x,
            y: y,
            vx: rnd.nextFloat(-5, 5),
            vy: rnd.nextFloat(-5, 5),
            life: 0.5,
            color: '#ffff00'
        });
    }
}

function drawUI() {
    // Health Bars
    const barWidth = 300;
    const barHeight = 30;

    // Player HUD
    ctx.fillStyle = '#333';
    ctx.fillRect(20, 20, barWidth, barHeight);
    const playerPct = Math.max(0, playerFighter.hp / playerFighter.maxHp);
    ctx.fillStyle = playerFighter.state === STATES.HIT ? '#fff' : '#4caf50';
    ctx.fillRect(20, 20, barWidth * playerPct, barHeight);

    ctx.font = '20px "Courier New"';
    ctx.fillStyle = '#fff';
    ctx.fillText(playerFighter.name, 20, 70);
    ctx.fillText(`${Math.ceil(playerFighter.hp)}`, 20 + barWidth * playerPct, 45);

    // Enemy HUD
    ctx.fillStyle = '#333';
    ctx.fillRect(CANVAS_WIDTH - 20 - barWidth, 20, barWidth, barHeight);
    const enemyPct = Math.max(0, enemyFighter.hp / enemyFighter.maxHp);
    ctx.fillStyle = enemyFighter.state === STATES.HIT ? '#fff' : '#f44336';
    ctx.fillRect(CANVAS_WIDTH - 20 - (barWidth * enemyPct), 20, barWidth * enemyPct, barHeight);

    ctx.fillStyle = '#fff';
    ctx.textAlign = 'right';
    ctx.fillText(enemyFighter.name, CANVAS_WIDTH - 20, 70);
    ctx.textAlign = 'left';
}

function gameLoop() {
    if (!gameActive) return;

    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Floor
    ctx.fillStyle = '#222';
    ctx.fillRect(0, GROUND_Y, CANVAS_WIDTH, CANVAS_HEIGHT - GROUND_Y);

    // Fixed Timestep Loop
    const TARGET_FPS = 60;
    const dt = 1 / TARGET_FPS;

    // We update logic once per frame (simple lockstep)
    // To be perfectly robust across varied refresh rates, we'd use an accumulator, 
    // but for "Deterministic given inputs", locking logic to 1 update/render is easiest for now
    // as long as we treat "time" as "frames".

    if (playerFighter.hp > 0 && enemyFighter.hp > 0) {
        playerFighter.update(dt, enemyFighter);
        enemyFighter.update(dt, playerFighter);
    } else {
        // Game Over Logic
        if (playerFighter.state !== STATES.WIN && playerFighter.state !== STATES.LOSE &&
            enemyFighter.state !== STATES.WIN && enemyFighter.state !== STATES.LOSE) {

            if (playerFighter.hp <= 0) {
                playerFighter.state = STATES.LOSE;
                enemyFighter.state = STATES.WIN;
                handleMatchEnd(false);
            } else {
                playerFighter.state = STATES.WIN;
                enemyFighter.state = STATES.LOSE;
                handleMatchEnd(true);
            }
        }
    }

    playerFighter.draw(ctx);
    enemyFighter.draw(ctx);
    drawUI();

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;

        if (p.type === 'text') {
            p.x += p.vx;
            p.y += p.vy;
            ctx.font = '24px Arial';
            ctx.fillStyle = p.color;
            ctx.fillText(p.text, p.x, p.y);
        } else if (p.type === 'flash') {
            ctx.fillStyle = `rgba(255, 255, 255, ${p.life * 5})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 50, 0, Math.PI * 2);
            ctx.fill();
        } else if (p.type === 'spark') {
            p.x += p.vx;
            p.y += p.vy;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x, p.y, 4, 4);
        }

        if (p.life <= 0) particles.splice(i, 1);
    }

    animationId = requestAnimationFrame(gameLoop);
}

function handleMatchEnd(playerWon) {
    gameActive = false;

    // Save results
    const saveData = loadSaveData();
    if (playerWon) {
        saveData.stats.arenaWins = (saveData.stats.arenaWins || 0) + 1;
        saveData.stats.arenaRank = (saveData.stats.arenaRank || 1) + 1;
        saveSaveData(saveData);
        createFloatingText("YOU WIN!", CANVAS_WIDTH / 2 - 50, CANVAS_HEIGHT / 2, '#4caf50');
    } else {
        saveData.stats.arenaLosses = (saveData.stats.arenaLosses || 0) + 1;
        // Rank down? Maybe not for now to be nice.
        saveSaveData(saveData);
        createFloatingText("DEFEAT...", CANVAS_WIDTH / 2 - 50, CANVAS_HEIGHT / 2, '#f44336');
    }

    // Show return button after delay
    setTimeout(() => {
        const btn = document.createElement('button');
        btn.innerHTML = "Return to Locker Room";
        btn.className = "btn";
        btn.style.position = 'absolute';
        btn.style.top = '60%';
        btn.style.left = '50%';
        btn.style.transform = 'translate(-50%, -50%)';
        btn.onclick = () => {
            cancelAnimationFrame(animationId);
            returnCallback();
        };
        document.getElementById('arena-container').appendChild(btn);
    }, 2000);
}

export function initArenaGame(appContainer, onExit, seed) {
    returnCallback = onExit;

    // Seed Generation
    const gameSeed = seed || Date.now();
    console.log("Arena Match Seed:", gameSeed);
    rnd = new Random(gameSeed);

    const saveData = loadSaveData();
    const stats = saveData.stats;

    // Scale enemy based on rank
    const rank = stats.arenaRank || 1;
    const enemyStats = {
        defend: (rank * 10) + rnd.nextFloat(0, 20),
        attack: (rank * 10) + rnd.nextFloat(0, 20),
        strike: (rank * 10) + rnd.nextFloat(0, 20)
    };

    // Enemy Names
    const names = ["Scrap Bot", "Practice Dummy", "Iron Jaw", "The Crusher", "Mecha-Ryu", "Cyber-Ken"];
    const enemyName = names[Math.min(names.length - 1, Math.floor((rank - 1) / 5))] + " MK." + rank;

    playerFighter = new Fighter(true, stats, saveData.characterName, rnd);
    enemyFighter = new Fighter(false, enemyStats, enemyName, rnd);

    appContainer.innerHTML = `
        <div id="arena-container" class="fade-in" style="position: relative;">
            <canvas id="arenaCanvas" width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}"></canvas>
            <div style="position: absolute; top: 10px; width: 100%; text-align: center; color: #fff; font-family: monospace;">
                RANK ${rank} BOUT
            </div>
        </div>
    `;

    canvas = document.getElementById('arenaCanvas');
    ctx = canvas.getContext('2d');

    gameActive = true;
    particles = [];

    gameLoop();
}
