
import { updateStat, getStats } from '../saveManager.js';

// --- Input System ---
const KEYS = {
    ArrowUp: 'UP',
    ArrowDown: 'DOWN',
    ArrowLeft: 'LEFT',
    ArrowRight: 'RIGHT',
    z: 'PUNCH',
    x: 'KICK'
};

const NUMPAD = {
    'DOWN': 2,
    'DOWN+RIGHT': 3,
    'RIGHT': 6,
    'DOWN+LEFT': 1,
    'LEFT': 4,
    'UP': 8,
    'UP+RIGHT': 9,
    'UP+LEFT': 7,
    'NEUTRAL': 5
};

const LEVELS = [
    {
        id: 1,
        name: "Fireball",
        description: "The erratic projectile.",
        inputs: [2, 3, 6, 'P'],
        display: "⬇️ ↘️ ➡️ + P",
        icon: "🔥"
    },
    {
        id: 2,
        name: "Dragon Uppercut",
        description: "The anti-air staple.",
        inputs: [6, 2, 3, 'P'],
        display: "➡️ ⬇️ ↘️ + P",
        icon: "🐉"
    },
    {
        id: 3,
        name: "Hurricane Kick",
        description: "Spin to win.",
        inputs: [2, 1, 4, 'K'],
        display: "⬇️ ↙️ ⬅️ + K",
        icon: "🌪️"
    },
    {
        id: 4,
        name: "Target Combo",
        description: "A quick 1-2-3 punch.",
        inputs: ['P', 'P', 'K'],
        display: "P -> P -> K",
        icon: "👊"
    },
    {
        id: 5,
        name: "Super Art",
        description: "The ultimate technique.",
        inputs: [2, 3, 6, 2, 3, 6, 'P'],
        display: "⬇️ ↘️ ➡️ ⬇️ ↘️ ➡️ + P",
        icon: "✨"
    }
];

export function initComboGame(app, onExit) {
    // State
    let currentLevelIdx = 0;
    let inputHistory = [];
    let heldKeys = new Set();
    let lastDirection = 5;
    let gameLoopId = null;

    // Get high score (representing highest level beaten)
    const stats = getStats();
    let highestLevelBeaten = stats.attack || 0;

    let comboState = {
        step: 0,
        lastInputTime: 0
    };

    // Setup UI
    app.innerHTML = `
    <div class="combo-game fade-in">
      <div class="game-header">
        <div class="header-left">
           <button id="exit-btn" class="btn small">Exit</button>
        </div>
        <div class="score-display">Level Beat: <span id="score-val">${highestLevelBeaten}</span></div>
      </div>

      <div class="main-content">
        <div class="level-select">
          <h3>Techniques</h3>
          <div class="level-list" id="level-list"></div>
        </div>

        <div class="training-stage">
          <div class="stage-overlay">
            <h2 id="technique-name">Select a Technique</h2>
            <div class="input-display" id="target-display"></div>
            <div class="feedback" id="feedback-text"></div>
          </div>
          
          <div class="character-container">
             <div class="character" id="player-char">
               <div class="fx-container"></div>
             </div>
          </div>

          <div class="controls-guide">
            <div class="key-hint"><span class="key">Arrows</span> Move</div>
            <div class="key-hint"><span class="key">Z</span> Punch</div>
            <div class="key-hint"><span class="key">X</span> Kick</div>
          </div>
        </div>

        <div class="input-history-panel">
          <h3>Input History</h3>
          <div id="input-log" class="input-log"></div>
        </div>
      </div>
    </div>
  `;

    // --- Render Levels ---
    function renderLevelList() {
        const levelList = document.getElementById('level-list');
        levelList.innerHTML = '';

        LEVELS.forEach((level, idx) => {
            const isLocked = idx > highestLevelBeaten;
            const btn = document.createElement('div');

            let className = 'level-item';
            if (idx === currentLevelIdx) className += ' active';
            if (isLocked) className += ' locked';

            btn.className = className;
            btn.innerHTML = `
                <span class="icon">${isLocked ? '🔒' : level.icon}</span>
                <div class="info">
                    <span class="name">${level.name}</span>
                    <span class="desc">${isLocked ? 'Locked' : level.description}</span>
                </div>
            `;

            if (!isLocked) {
                btn.addEventListener('click', () => selectLevel(idx));
            }

            levelList.appendChild(btn);
        });
    }

    // --- Select Level ---
    function selectLevel(idx) {
        if (idx > highestLevelBeaten && idx !== 0) return; // Allow 0 always, but generally guarded by UI

        currentLevelIdx = idx;
        renderLevelList(); // Re-render to update active state

        const level = LEVELS[idx];
        document.getElementById('technique-name').textContent = level.name;
        document.getElementById('target-display').textContent = level.display;
        document.getElementById('feedback-text').textContent = "Ready!";
        document.getElementById('feedback-text').className = 'feedback';

        resetComboState();
    }

    function resetComboState() {
        comboState = {
            step: 0, // How many inputs matched so far
            buffer: [] // Sliding window for motion detection
        };
    }

    // --- Input Handling Logic ---

    function getDirection() {
        const up = heldKeys.has('ArrowUp');
        const down = heldKeys.has('ArrowDown');
        const left = heldKeys.has('ArrowLeft');
        const right = heldKeys.has('ArrowRight');

        let x = 0;
        let y = 0;

        if (up) y = 1;
        if (down) y = -1;
        if (right) x = 1;
        if (left) x = -1;

        // Numpad notation
        // 7 8 9
        // 4 5 6
        // 1 2 3

        if (x === 0 && y === 0) return 5;
        if (x === 0 && y === 1) return 8;
        if (x === 0 && y === -1) return 2;
        if (x === -1 && y === 0) return 4;
        if (x === 1 && y === 0) return 6;
        if (x === -1 && y === 1) return 7;
        if (x === 1 && y === 1) return 9;
        if (x === -1 && y === -1) return 1;
        if (x === 1 && y === -1) return 3;

        return 5;
    }

    function logInput(val) {
        if (!val) return;
        inputHistory.unshift(val);
        if (inputHistory.length > 15) inputHistory.pop();

        renderInputHistory();
        checkCombo(val);
    }

    function renderInputHistory() {
        const container = document.getElementById('input-log');
        container.innerHTML = inputHistory.map(input => {
            let icon = input;
            // Convert numpad to arrows
            const arrows = {
                2: '⬇️', 3: '↘️', 6: '➡️', 1: '↙️', 4: '⬅️', 8: '⬆️', 9: '↗️', 7: '↖️', 5: '•',
                'P': '👊', 'K': '🦵'
            };
            if (arrows[input]) icon = arrows[input];

            return `<div class="input-entry fade-in-entry">${icon}</div>`;
        }).join('');
    }

    // --- Combo Detection Engine ---
    // This is a simplified version. A real fighting game uses a buffer and checks for patterns.
    // Here we will try to match the sequence step by step, with some loose timing for motions.

    function checkCombo(paramInput) {
        const level = LEVELS[currentLevelIdx];
        const targetInv = level.inputs; // e.g. [2, 3, 6, 'P']

        // We maintain a "Combo Buffer" of recent inputs to pattern match
        // BUT since we have distinct 'motion' and 'button' inputs, we can try a rolling window approach.

        // Strategy: Append input to a local buffer.
        // Check if the END of the buffer matches the target sequence.
        // Allow '5' (neutral) to be skipped in matching motion inputs like 2->3->6.

        // Actually, let's keep it simple: 
        // Just maintain an input history array of size N (e.g. 10).
        // On every new input, check if the suffix matches the target.

        // NOTE: paramInput is the single input event (direction change or button press).

        // We need a cleaner history for matching that ignores repeated holds but we are event based.
        // Let's use `inputHistory` which we just updated.

        // Normalize history for matching (remove neutrals if we want, or handle them)
        // For 236P: History should look like [..., 2, 3, 6, P]
        // But user might do 2, 3, 6, 6, P. Or 2, 5, 3, 6, P? 
        // Let's trying strict suffix matching first, but filtering out 5s for motions?
        // No, 5 is important for "release" detection if needed, but for 236 it's noise usually.

        // Let's try to match from the set of recent inputs.
        // Take last 20 inputs.
        const recent = inputHistory.slice(0, 10).reverse(); // Oldest to newest

        // Try to find the subsequence
        let matchIdx = 0;
        let matchCount = 0;

        // We want to match `targetInv` sequence inside `recent`, allowing gaps?
        // "Buffer" style: precise sequence must exist in the buffer, but allows noise in between?
        // Fighting games usually allow minimal noise.
        // Let's use a pointer to the target.

        // If strict:
        // User types: 2, 3, 6, P.
        // Recent: [2, 3, 6, P] -> Match!

        // User types: 2, 3, 5, 6, P.
        // Recent: [2, 3, 5, 6, P]. If target is [2,3,6,P], we fail if strict.

        // Implementation: simple state machine.
        // We track `comboState.step`.
        // If paramInput matches targetInv[step], we advance.
        // If timed out, reset.
        // If wrong input... that's the tricky part. 2->3->4 (oops) -> 6?

        // Let's go with the Buffer Suffix Match.
        // It is robust. checking if filter(recent) ends with target.

        // Filter noise: maybe ignore 5s?
        const cleanHistory = recent.filter(x => x !== 5);

        if (isSubsequenceEnd(cleanHistory, targetInv)) {
            success();
        }
    }

    function isSubsequenceEnd(history, target) {
        if (history.length < target.length) return false;

        // Check if the LAST items of history match target exactly
        // history: [A, B, C, D, E]
        // target: [D, E]
        // slice(-2) -> [D, E] == target

        const relevant = history.slice(-target.length);
        for (let i = 0; i < target.length; i++) {
            if (relevant[i] != target[i]) return false;
        }
        return true;
    }

    function success() {
        const feedback = document.getElementById('feedback-text');
        feedback.textContent = "PERFECT!";
        feedback.className = 'feedback success pop-anim';

        // Visual FX
        const player = document.getElementById('player-char');
        player.classList.add('action-anim');
        setTimeout(() => player.classList.remove('action-anim'), 500);

        // Score
        // Update Progress
        // currentLevelIdx is 0-indexed. Level 1 is idx 0.
        // If we beat level idx 0, we have beaten 1 level.
        // So we want to unlock idx 1 (level 2).
        // highestLevelBeaten should be max(highestLevelBeaten, currentLevelIdx + 1)

        const levelsCompleted = currentLevelIdx + 1;

        if (levelsCompleted > highestLevelBeaten) {
            highestLevelBeaten = levelsCompleted;
            updateStat('attack', highestLevelBeaten);
            document.getElementById('score-val').textContent = highestLevelBeaten;

            // Visual notification of unlock?
            const feedback = document.getElementById('feedback-text');
            feedback.textContent = "LEVEL UNLOCKED!";
        }

        // Update list to show new unlocks
        renderLevelList();

        // Clear history to prevent double triggering?
        // yes, or force a pause
        inputHistory = [];
        renderInputHistory();
    }

    // --- Loop ---
    function loop() {
        // Poll Direction
        const dir = getDirection();
        if (dir !== lastDirection) {
            lastDirection = dir;
            logInput(dir);
        }

        gameLoopId = requestAnimationFrame(loop);
    }

    // --- Event Listeners ---
    const handleKeyDown = (e) => {
        if (e.repeat) return;
        if (KEYS[e.key]) {
            heldKeys.add(e.key);

            // If it's an action button, log it immediately
            if (e.key === 'z') logInput('P');
            if (e.key === 'x') logInput('K');
        }
    };

    const handleKeyUp = (e) => {
        if (KEYS[e.key]) {
            heldKeys.delete(e.key);
        }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Start
    renderLevelList();
    selectLevel(0);
    loop();

    // Exit
    document.getElementById('exit-btn').onclick = () => {
        cancelAnimationFrame(gameLoopId);
        window.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('keyup', handleKeyUp);
        onExit();
    };
}
