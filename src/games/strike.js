import { updateStat } from '../saveManager.js';

export function initStrikeGame(app, onExit) {
    app.innerHTML = `
    <div class="game-container strike-game fade-in">
      <div class="ui-layer">
        <div class="score">Score: <span id="score-val">0</span></div>
        <div class="combo-counter hidden" id="combo-display">Combo: <span id="combo-val">0</span></div>
        <button id="exit-btn" class="btn small">Exit</button>
      </div>

      <div class="strike-lanes">
        <div class="lane left-lane" id="lane-left">
          <div class="lane-indicator"></div>
          <div class="hit-zone"></div>
          <div class="key-hint">
            <div class="hint-arrow">←</div>
            <div class="hint-action">Z / X</div>
          </div>
        </div>
        <div class="lane right-lane" id="lane-right">
          <div class="lane-indicator"></div>
          <div class="hit-zone"></div>
          <div class="key-hint">
             <div class="hint-arrow">→</div>
             <div class="hint-action">Z / X</div>
          </div>
        </div>
      </div>

      <div id="target-container"></div>
      
      <div id="feedback-layer"></div>

      <div id="message-overlay" class="hidden">
        <h2 id="message-text"></h2>
        <button id="retry-btn" class="btn">Retry</button>
      </div>

      <div id="tutorial-overlay" class="hidden">
        <div class="tutorial-content">
          <div class="tutorial-step" id="tutorial-text"></div>
          <div class="controls-guide">
            <div class="control-row">
              <span class="key">←</span> / <span class="key">→</span> Select Side
            </div>
            <div class="control-row">
              <span class="key">Z</span> = PUNCH (High)
            </div>
            <div class="control-row">
              <span class="key">X</span> = KICK (Low)
            </div>
            <div class="control-row">
              <span class="key">↓</span> + <span class="key">Z/X</span> = DOWN STRIKE
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

    // Game Constants
    const HIT_ZONE_START = 40; // Start of gradient (extended generous)
    const PERFECT_Y = 100; // Bottom of screen is best
    const SPAWN_RATE_INITIAL = 1500;
    const MIN_SPAWN_RATE = 400;

    // State
    let score = 0;
    let combo = 0;
    let isGameOver = false;
    let isRunning = false;
    let spawnTimer = null;
    let gameLoopFrame = null;
    let targets = []; // Array of target objects { id, el, side, type, y, speed }
    let lastSpawnTime = 0;
    let spawnRate = SPAWN_RATE_INITIAL;

    // Tutorial State
    let isTutorial = false;
    let tutorialStep = 0;

    // Elements
    const scoreEl = document.getElementById('score-val');
    const comboEl = document.getElementById('combo-display');
    const comboValEl = document.getElementById('combo-val');
    const targetContainer = document.getElementById('target-container');
    const feedbackLayer = document.getElementById('feedback-layer');
    const msgOverlay = document.getElementById('message-overlay');
    const msgText = document.getElementById('message-text');
    const laneLeft = document.getElementById('lane-left');
    const laneRight = document.getElementById('lane-right');

    // Input Handling
    const inputState = {
        left: false,
        right: false,
        up: false,
        down: false,
        z: false,
        x: false
    };

    const handleKeyDown = (e) => {
        if (e.key === 'ArrowLeft') inputState.left = true;
        if (e.key === 'ArrowRight') inputState.right = true;
        if (e.key === 'ArrowDown') inputState.down = true;

        if (e.key.toLowerCase() === 'z') {
            inputState.z = true;
            checkHit(inputState.down ? 'down-z' : 'high');
        }
        if (e.key.toLowerCase() === 'x') {
            inputState.x = true;
            checkHit(inputState.down ? 'down-x' : 'low');
        }
        if (e.key.toLowerCase() === 'c') {
            cheatHit();
        }

        updateLaneVisuals();

        // Start Game / Tutorial
        if (!isRunning && !isGameOver) {
            if (e.key.toLowerCase() === ' ') {
                // Space to continue tutorial text
                if (isTutorial && document.getElementById('tutorial-overlay').style.display !== 'none') {
                    advanceTutorial();
                }
            } else if (inputState.z || inputState.x) {
                // Prevent accidental starts if just pressing buttons
            } else {
                // Start normal game on Left/Right hold? 
                // Let's use menu selection logic similar to Defend
            }
        }
    };

    function getFmt(type) {
        if (!type) return 'NONE';
        if (type === 'high') return 'Z';
        if (type === 'low') return 'X';
        if (type === 'down-z') return 'DOWN+Z';
        if (type === 'down-x') return 'DOWN+X';
        return type.toUpperCase();
    }

    const handleKeyUp = (e) => {
        if (e.key === 'ArrowLeft') inputState.left = false;
        if (e.key === 'ArrowRight') inputState.right = false;
        if (e.key === 'ArrowDown') inputState.down = false;
        if (e.key.toLowerCase() === 'z') inputState.z = false;
        if (e.key.toLowerCase() === 'x') inputState.x = false;
        updateLaneVisuals();
    };

    function updateLaneVisuals() {
        laneLeft.classList.toggle('active', inputState.left);
        laneRight.classList.toggle('active', inputState.right);

        // Visual feedback for presses
        if (inputState.left && inputState.z) laneLeft.classList.add('punching');
        else laneLeft.classList.remove('punching');

        if (inputState.left && inputState.x) laneLeft.classList.add('kicking');
        else laneLeft.classList.remove('kicking');

        if (inputState.right && inputState.z) laneRight.classList.add('punching');
        else laneRight.classList.remove('punching');

        if (inputState.right && inputState.x) laneRight.classList.add('kicking');
        else laneRight.classList.remove('kicking');
    }

    function checkHit(type) {
        if (!isRunning || isGameOver) return;

        // Determine side based on held arrow keys
        let side = null;
        if (inputState.left && !inputState.right) side = 'left';
        if (inputState.right && !inputState.left) side = 'right';

        if (!side) return; // Must hold a direction

        // Find closest target in that lane
        const hitTargetIndex = targets.findIndex(t => t.side === side && !t.hit);

        if (hitTargetIndex !== -1) {
            const target = targets[hitTargetIndex];

            // Check if in gradient zone
            if (target.y > HIT_ZONE_START && target.y < 110) {
                // Hit in window! Check type
                if (target.type === type) {
                    // Success!
                    registerHit(target);
                } else {
                    // Wrong move
                    registerMiss(target, 'Wrong Move!', type);
                }
            } else if (target.y >= 110) {
                // Late hit (already passed) handled by loop usually, but if they try to hit it late:
                registerMiss(target, 'Too Late!', type);
            } else {
                // Too early
                // Optional: penalty? For now just visual whiff
                showFeedback(side, 'Too Early', 'bad');
                combo = 0;
                updateCombo();
            }
        } else {
            // Whiff (no target)
            // showFeedback(side, 'Whiff', 'neutral');
        }
    }

    function cheatHit() {
        if (!isRunning || isGameOver) return;

        // Find best target in zone
        // Sort by Y desc (closest to bottom first)
        const hitCandidates = targets
            .filter(t => !t.hit && t.y > HIT_ZONE_START && t.y < 110)
            .sort((a, b) => b.y - a.y);

        if (hitCandidates.length > 0) {
            registerHit(hitCandidates[0]);
        }
    }

    function registerHit(target) {
        target.hit = true;
        target.el.classList.add('hit-anim');

        // Score calc - closer to 95-100 is better
        // Zone starts at 75. 
        let points = 10;
        let label = 'GOOD';
        let style = 'good';

        if (target.y > 90) {
            points = 25;
            label = 'PERFECT!';
            style = 'perfect';
        } else if (target.y > 75) {
            points = 15;
            label = 'GREAT';
            style = 'great';
        }

        score += points;
        combo++;
        scoreEl.textContent = score;
        updateCombo();

        showFeedback(target.side, label, style);

        // Remove element after anim
        setTimeout(() => {
            if (target.el.parentNode) target.el.remove();
        }, 200);

        // Remove from array immediately so we don't hit it again
        targets = targets.filter(t => t !== target);

        // Ramp up difficulty - faster ramp up
        if (score % 100 === 0) {
            spawnRate = Math.max(MIN_SPAWN_RATE, spawnRate * 0.9);
        }
    }

    function registerMiss(target, reason, attemptedType) {
        target.hit = true; // Mark as processed
        target.el.classList.add('miss-anim');
        combo = 0;
        updateCombo();

        // Build detailed reason
        let detailedReason = reason;
        if (attemptedType) {
            detailedReason = `<div style="font-size:0.6em; line-height:1.2; margin-top:5px;">YOU: ${getFmt(attemptedType)}<br>REQ: ${getFmt(target.type)}</div>`;
        } else {
            detailedReason = `${reason}<div style="font-size:0.6em; margin-top:5px;">REQ: ${getFmt(target.type)}</div>`;
        }

        showFeedback(target.side, reason || 'MISS', 'bad');
        playerDamage(detailedReason);
    }

    function showFeedback(side, text, type) {
        const el = document.createElement('div');
        el.className = `feedback-text ${type}`;
        el.innerText = text;
        el.style.left = side === 'left' ? '25%' : '75%';
        el.style.top = '70%';
        feedbackLayer.appendChild(el);

        setTimeout(() => el.remove(), 800);
    }

    function updateCombo() {
        if (combo > 1) {
            comboEl.classList.remove('hidden');
            comboValEl.textContent = combo;

            // Pulse anim
            comboEl.classList.remove('pulse');
            void comboEl.offsetWidth;
            comboEl.classList.add('pulse');
        } else {
            comboEl.classList.add('hidden');
        }
    }

    function playerDamage(reason) {
        // Screen shake or red flash
        const container = document.querySelector('.game-container');
        container.classList.add('shake');
        setTimeout(() => container.classList.remove('shake'), 400);

        // For now, strict game over on miss? Or lives?
        // "Defend" is survive as long as possible. Let's do 3 strikes or score penalty?
        // Let's go with immediate Game Over for high stakes to match existing difficulty curves.
        gameOver(reason);
    }

    function gameOver(reason) {
        isGameOver = true;
        isRunning = false;
        cancelAnimationFrame(gameLoopFrame);
        clearTimeout(spawnTimer);

        const isNewHigh = updateStat('strike', score);

        let msg = `GAME OVER<div class="death-reason">${reason}</div><div class="score-final">Score: ${score}</div>`;
        if (isNewHigh) msg = `<span class="new-record">NEW RECORD!</span><br>` + msg;

        msgText.innerHTML = msg;
        msgOverlay.classList.remove('hidden');
        document.getElementById('retry-btn').style.display = 'block';
    }

    function spawnTarget() {
        if (!isRunning) return;

        const side = Math.random() < 0.5 ? 'left' : 'right';
        let type = Math.random() < 0.5 ? 'high' : 'low';

        // 20% chance for a DOWN target, increasing with score
        if (Math.random() < 0.2 + (score / 2000)) {
            // Randomly choose Z or X for the down target
            type = Math.random() < 0.5 ? 'down-z' : 'down-x';
        }

        const el = document.createElement('div');
        el.className = `target target-${type} ${side}`;
        // Icon/Content
        if (type.startsWith('down')) {
            const letter = type === 'down-z' ? 'Z' : 'X';
            el.innerHTML = `<div class="icon icon-letter">${letter}</div>`;
            // Add a specialized class for styling if needed, e.g. .target-down-arrow
            el.classList.add('target-down-arrow');
        } else {
            el.innerHTML = type === 'high' ? '<div class="icon icon-z">Z</div>' : '<div class="icon icon-x">X</div>';
        }

        targetContainer.appendChild(el);

        targets.push({
            id: Date.now() + Math.random(),
            el: el,
            side: side,
            type: type,
            y: -10, // Start just above
            speed: 0.4 + (score / 500) // Speed up over time (faster now)
        });

        const nextSpawn = Math.max(MIN_SPAWN_RATE, spawnRate - (Math.random() * 200));
        spawnTimer = setTimeout(spawnTarget, nextSpawn);
    }

    function gameLoop() {
        if (!isRunning) return;

        // Update targets
        const toRemove = [];

        targets.forEach(target => {
            target.y += target.speed;
            target.el.style.top = `${target.y}%`;

            // Check if passed hit line without hit (generous miss line)
            if (target.y > 110 && !target.hit) {
                registerMiss(target, 'Missed!');
            }

            // Cleanup off screen
            if (target.y > 110) {
                toRemove.push(target);
            }
        });

        // Clean array
        if (toRemove.length > 0) {
            toRemove.forEach(t => {
                if (t.el.parentNode) t.el.remove();
            });
            targets = targets.filter(t => !toRemove.includes(t));
        }

        // Clean array
        if (toRemove.length > 0) {
            toRemove.forEach(t => {
                if (t.el.parentNode) t.el.remove();
            });
            targets = targets.filter(t => !toRemove.includes(t));
        }

        gameLoopFrame = requestAnimationFrame(gameLoop);
    }

    function startGame() {
        if (isRunning) return;

        // Cleanup existing
        targetContainer.innerHTML = '';
        targets = [];
        score = 0;
        combo = 0;
        spawnRate = SPAWN_RATE_INITIAL;
        scoreEl.textContent = '0';
        updateCombo();
        isGameOver = false;
        isRunning = true;
        msgOverlay.classList.add('hidden');

        spawnTarget();
        gameLoop();
    }

    // -- Setup & Event Listeners --
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    document.getElementById('exit-btn').addEventListener('click', cleanup);
    document.getElementById('retry-btn').addEventListener('click', startGame);

    // Show Start Screen overlay initially
    msgOverlay.classList.remove('hidden');
    msgText.innerHTML = `
    <div class="strike-title">STRIKE!</div>
    <div class="instructions">
      <p>Hold <span class="key">←</span> / <span class="key">→</span> to choose side</p>
      <p>Press <span class="key">Z</span> for HIGH (Z)</p>
      <p>Press <span class="key">X</span> for LOW (X)</p>
      <p>Hold <span class="key">↓</span> + <span class="key">Z/X</span> for DOWN</p>
    </div>
    <div class="start-prompt">Press Arrow Key to Start</div>
  `;
    document.getElementById('retry-btn').style.display = 'none'; // Hide retry button on start

    // Start Trigger (Left or Right arrow)
    const startListener = (e) => {
        if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !isRunning && !isGameOver) {
            startGame();
            window.removeEventListener('keydown', startListener); // remove self
        }
    };
    window.addEventListener('keydown', startListener);

    function cleanup() {
        isRunning = false;
        isGameOver = true;
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        window.removeEventListener('keydown', startListener);
        cancelAnimationFrame(gameLoopFrame);
        clearTimeout(spawnTimer);
        onExit();
    }
}
