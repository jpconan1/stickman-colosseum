import { updateStat } from '../saveManager.js';

export function initDefendGame(app, onExit) {
  app.innerHTML = `
    <div class="game-container defend-game fade-in">
      <div class="ui-layer">
        <div class="score">Score: <span id="score-val">0</span></div>
        <button id="exit-btn" class="btn small">Exit</button>
      </div>
      
      <div class="game-area">
        <div class="enemy left-side" id="enemy-left">
          <div class="weapon"></div>
        </div>
        <div class="player" id="player">
          <div class="body"></div>
          <div class="shield"></div>
        </div>
        <div class="enemy" id="enemy-right">
          <div class="weapon"></div>
        </div>
      </div>
      

      
      <div id="message-overlay" class="hidden">
        <h2 id="message-text"></h2>
        <button id="retry-btn" class="btn">Retry</button>
      </div>

      <div id="tutorial-overlay" class="hidden">
        <div class="tutorial-content">
          <h2 id="tutorial-text"></h2>
        </div>
      </div>
    </div>
  `;

  // Game State
  let score = 0;
  let isGameOver = false;
  let isReady = false;
  let tutorialTeleportDone = false;
  let dualEnemyMode = false;
  let attackTimer = null;
  let currentAttack = null;
  let currentAttackingSide = null;
  let enemySide = 'right';
  let inputState = { left: false, right: false, down: false };
  let blockStartTime = 0;

  // Tutorial state
  let tutorialMode = false;
  let tutorialStep = 0;
  let tutorialPaused = false;

  // Elements
  const player = document.getElementById('player');
  const enemyRight = document.getElementById('enemy-right');
  const enemyLeft = document.getElementById('enemy-left');
  const scoreEl = document.getElementById('score-val');
  const msgOverlay = document.getElementById('message-overlay');
  const msgText = document.getElementById('message-text');

  // Hide left enemy initially
  enemyLeft.style.display = 'none';

  // Input Handling
  const handleKeyDown = (e) => {
    // Tutorial text box: space to continue
    if (tutorialPaused && e.key === ' ') {
      e.preventDefault();
      hideTutorialText();
      continueTutorial();
      return;
    }

    // Track block timing
    const wasBlocking = inputState.left || inputState.right;
    const wasDown = inputState.down;

    if (e.key === 'ArrowLeft') inputState.left = true;
    if (e.key === 'ArrowRight') inputState.right = true;
    if (e.key === 'ArrowDown') inputState.down = true;

    // Record when player started blocking OR changed stance
    if (!wasBlocking && (inputState.left || inputState.right)) {
      blockStartTime = Date.now();
    } else if ((inputState.left || inputState.right) && wasDown !== inputState.down) {
      blockStartTime = Date.now();
    }

    // Cheat code for testing: 'c' gives 25 points
    if (e.key === 'c' || e.key === 'C') {
      score += 25;
      scoreEl.textContent = score;

      if (score >= 55 && !dualEnemyMode) {
        activateDualEnemyMode();
      }
    }

    updatePlayerStance();

    // Start tutorial when player holds RIGHT arrow
    if (!isReady && !isGameOver && inputState.right && !tutorialMode) {
      tutorialMode = true;
      isReady = true;
      msgOverlay.classList.add('hidden');
      startTutorial();
      return;
    }

    // Start game when player holds LEFT arrow
    if (!isReady && !isGameOver && inputState.left && enemySide === 'right' && !tutorialMode) {
      isReady = true;
      msgOverlay.classList.add('hidden');
      startGameLoop();
    }
  };

  const handleKeyUp = (e) => {
    const wasDown = inputState.down;

    if (e.key === 'ArrowLeft') inputState.left = false;
    if (e.key === 'ArrowRight') inputState.right = false;
    if (e.key === 'ArrowDown') inputState.down = false;

    // Reset block time if no longer blocking
    if (!inputState.left && !inputState.right) {
      blockStartTime = 0;
    }
    // Track stance change on key release (down released = switched to high)
    else if ((inputState.left || inputState.right) && wasDown !== inputState.down) {
      blockStartTime = Date.now();
    }

    updatePlayerStance();
  };

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);

  document.getElementById('exit-btn').addEventListener('click', cleanup);
  document.getElementById('retry-btn').addEventListener('click', resetGame);

  function updatePlayerStance() {
    player.classList.remove('blocking-high', 'blocking-low');

    if (dualEnemyMode) {
      // In dual mode, check if blocking either direction
      const holdingLeft = inputState.right; // Right arrow blocks left enemy
      const holdingRight = inputState.left; // Left arrow blocks right enemy

      if ((holdingLeft || holdingRight) && inputState.down) {
        player.classList.add('blocking-low');
      } else if (holdingLeft || holdingRight) {
        player.classList.add('blocking-high');
      }

      // Face the direction being blocked
      if (holdingLeft) {
        // Blocking left enemy, face left
        player.style.transform = 'scaleX(-1)';
        if (!inputState.down) player.style.transform = 'scaleX(-1) skewX(5deg)';
      } else if (holdingRight) {
        // Blocking right enemy, face right
        player.style.transform = 'scaleX(1)';
        if (!inputState.down) player.style.transform = 'scaleX(1) skewX(5deg)';
      } else {
        // Not blocking, face forward
        player.style.transform = 'scaleX(1)';
      }
    } else {
      // Single enemy mode
      const holdingBack = (enemySide === 'right' && inputState.left) || (enemySide === 'left' && inputState.right);

      if (holdingBack && inputState.down) {
        player.classList.add('blocking-low');
      } else if (holdingBack) {
        player.classList.add('blocking-high');
      }

      // Face the enemy
      if (enemySide === 'left') {
        player.style.transform = 'scaleX(-1)';
        if (holdingBack && !inputState.down) player.style.transform = 'scaleX(-1) skewX(5deg)';
      } else {
        player.style.transform = 'scaleX(1)';
        if (holdingBack && !inputState.down) player.style.transform = 'scaleX(1) skewX(5deg)';
      }
    }
  }

  function activateDualEnemyMode() {
    dualEnemyMode = true;

    // Show both enemies
    enemyLeft.style.display = 'block';
    enemyRight.style.display = 'block';

    // Reset enemy positions
    enemyLeft.classList.add('left-side');
    enemyRight.classList.remove('left-side');

    // Player faces forward
    player.style.transform = 'scaleX(1)';
  }

  function startGameLoop() {
    if (isGameOver || !isReady) return;

    // Activate dual enemy mode at score 55
    if (score >= 55 && !dualEnemyMode) {
      activateDualEnemyMode();
    }

    // Ramp up difficulty
    const baseDelay = Math.max(300, 1500 - (score * 50));
    const delay = Math.random() * baseDelay + 500;

    attackTimer = setTimeout(() => {
      launchAttack();
    }, delay);
  }

  function launchAttack() {
    if (isGameOver || !isReady) return;

    const turnNumber = score + 1;
    const rand = Math.random();

    // Dual enemy mode: no teleports, alternating attacks
    if (dualEnemyMode) {
      // Alternate which enemy attacks (or random with slight offset)
      currentAttackingSide = turnNumber % 2 === 0 ? 'left' : 'right';

      // Only high and low attacks in dual mode (no fast mid attacks)
      currentAttack = rand < 0.5 ? 'high' : 'low';

      // Progressive speed increase: start +300ms slower, increase by 10ms every point
      const pointsSince55 = score - 55;
      const timeBonus = Math.max(0, 300 - (pointsSince55 * 10));

      const enemy = currentAttackingSide === 'left' ? enemyLeft : enemyRight;
      enemy.classList.add(`attacking-${currentAttack}`);

      let delay = currentAttack === 'high' ? 600 + timeBonus : 500 + timeBonus;

      setTimeout(() => {
        checkBlock();
      }, delay);
      return;
    }

    // Single enemy mode (original logic)
    if (score >= 5 && !tutorialTeleportDone) {
      tutorialTeleportDone = true;
      performTeleport();
      return;
    }

    if (tutorialTeleportDone && turnNumber > 6 && rand < 0.2) {
      performTeleport();
      return;
    }

    // Tutorial attack sequence
    if (turnNumber === 1) {
      currentAttack = rand < 0.5 ? 'high' : 'mid';
    } else if (turnNumber <= 5) {
      if (!window.attackHistory) window.attackHistory = [];

      const remaining = 5 - turnNumber + 1;
      const needHigh = !window.attackHistory.includes('high');
      const needMid = !window.attackHistory.includes('mid');
      const needLow = !window.attackHistory.includes('low');
      const needCount = [needHigh, needMid, needLow].filter(Boolean).length;

      if (needCount >= remaining) {
        if (needHigh) currentAttack = 'high';
        else if (needMid) currentAttack = 'mid';
        else if (needLow) currentAttack = 'low';
      } else {
        const available = [];
        if (needHigh) available.push('high');
        if (needMid) available.push('mid');
        if (needLow) available.push('low');

        if (available.length === 0) {
          available.push('high', 'mid', 'low');
        }

        currentAttack = available[Math.floor(Math.random() * available.length)];
      }

      window.attackHistory.push(currentAttack);
    } else {
      if (rand < 0.33) currentAttack = 'high';
      else if (rand < 0.66) currentAttack = 'mid';
      else currentAttack = 'low';
    }

    const enemy = enemySide === 'left' ? enemyLeft : enemyRight;
    enemy.classList.add(`attacking-${currentAttack}`);

    let delay = 600;
    if (currentAttack === 'mid') delay = 50;
    if (currentAttack === 'low') delay = 500;

    setTimeout(() => {
      checkBlock();
    }, delay);
  }

  function performTeleport() {
    const sinkDuration = 300;
    const offscreenPause = 800; // Longer pause offscreen
    const enemy = enemySide === 'right' ? enemyRight : enemyLeft;

    // Set the attack type immediately when sinking
    currentAttack = 'teleport-uppercut';

    enemy.classList.add('teleport-out');
    enemy.style.animationDuration = `${sinkDuration}ms`;

    setTimeout(() => {
      enemySide = enemySide === 'right' ? 'left' : 'right';

      if (enemySide === 'left') {
        enemyRight.style.display = 'none';
        enemyLeft.style.display = 'block';
      } else {
        enemyLeft.style.display = 'none';
        enemyRight.style.display = 'block';
      }

      updatePlayerStance();

      enemy.classList.remove('teleport-out');
      const newEnemy = enemySide === 'right' ? enemyRight : enemyLeft;

      // Add attack class BEFORE teleport-in
      newEnemy.classList.add('attacking-teleport-uppercut');
      newEnemy.classList.add('teleport-in');

      const moveDuration = 800;
      newEnemy.style.animationDuration = `${moveDuration}ms`;

      // Hit logic: Hit when rising (approx 30-40% of animation)
      // Player must have blocked by now
      setTimeout(() => {
        checkBlock();
      }, 300);

      // Cleanup animation
      setTimeout(() => {
        newEnemy.classList.remove('attacking-teleport-uppercut');
        newEnemy.classList.remove('teleport-in');
        newEnemy.style.animationDuration = '';
      }, moveDuration);

    }, sinkDuration + offscreenPause);
  }

  function checkBlock() {
    if (isGameOver || !isReady) return;

    let blocked = false;

    if (dualEnemyMode) {
      // Check if blocking the correct side
      const blockingLeft = inputState.right;
      const blockingRight = inputState.left;
      const correctSide = (currentAttackingSide === 'left' && blockingLeft) ||
        (currentAttackingSide === 'right' && blockingRight);

      if (currentAttack === 'high') {
        if (correctSide && !inputState.down) blocked = true;
      } else if (currentAttack === 'mid') {
        if (correctSide) blocked = true;
      } else if (currentAttack === 'low') {
        if (correctSide && inputState.down) blocked = true;
      }
    } else {
      // Single enemy logic
      const holdingBack = (enemySide === 'right' && inputState.left) || (enemySide === 'left' && inputState.right);

      if (currentAttack === 'teleport-uppercut') {
        // Teleport uppercut can be blocked high or low
        if (holdingBack) blocked = true;
      } else if (currentAttack === 'high') {
        if (holdingBack && !inputState.down) blocked = true;
      } else if (currentAttack === 'mid') {
        if (holdingBack) blocked = true;
      } else if (currentAttack === 'low') {
        if (holdingBack && inputState.down) blocked = true;
      }
    }

    if (blocked) {
      // Check for perfect block (started blocking within 150ms of attack landing)
      const timeSinceBlockStart = Date.now() - blockStartTime;
      const isPerfectBlock = blockStartTime > 0 && timeSinceBlockStart <= 150;

      if (isPerfectBlock) {
        // Perfect block: 3 points
        score += 3;
        scoreEl.textContent = score;

        // Preserve facing direction during perfect block animation
        const currentTransform = player.style.transform;
        player.classList.add('perfect-block');
        player.style.transform = currentTransform; // Maintain facing

        setTimeout(() => {
          player.classList.remove('perfect-block');
          updatePlayerStance(); // Restore proper facing
        }, 400);

        // Show perfect text
        showPerfectText();
      } else {
        // Normal block: 1 point
        score++;
        scoreEl.textContent = score;
        player.classList.add('block-success');
        setTimeout(() => player.classList.remove('block-success'), 200);
      }

      if (dualEnemyMode) {
        const enemy = currentAttackingSide === 'left' ? enemyLeft : enemyRight;
        if (currentAttack === 'mid') {
          // Delay removal for fade-out animation
          setTimeout(() => enemy.classList.remove(`attacking-${currentAttack}`), 500);
        } else {
          enemy.classList.remove(`attacking-${currentAttack}`);
        }
      } else {
        const enemy = enemySide === 'left' ? enemyLeft : enemyRight;
        // Don't remove attacking-teleport-uppercut here immediately if it's the teleport attack,
        // let the timeout in performTeleport handle it for the visual effect.
        if (currentAttack === 'teleport-uppercut') {
          // Handled by performTeleport timeout
        } else if (currentAttack === 'mid') {
          // Delay removal for fade-out animation
          setTimeout(() => enemy.classList.remove(`attacking-${currentAttack}`), 500);
        } else {
          enemy.classList.remove(`attacking-${currentAttack}`);
        }
      }

      startGameLoop();
    } else {
      gameOver();
    }
  }

  function showPerfectText() {
    // Create floating "PERFECT!" text
    const perfect = document.createElement('div');
    perfect.className = 'perfect-text';
    perfect.textContent = 'PERFECT!';
    perfect.style.left = '50%';
    perfect.style.top = '40%';
    document.querySelector('.game-area').appendChild(perfect);

    setTimeout(() => {
      perfect.remove();
    }, 1000);
  }

  function gameOver() {
    isGameOver = true;
    isReady = false;
    player.classList.add('hit');

    // Save score and check if it's a new high score
    const isNewHighScore = updateStat('defend', score);

    if (isNewHighScore) {
      msgText.innerHTML = `<div style="color: var(--accent-color); font-size: 0.8em; margin-bottom: 0.5rem;">NEW HIGH SCORE!</div>YOU DIED<div style="font-size: 0.6em; margin-top: 0.5rem;">Score: ${score}</div>`;
    } else {
      msgText.innerHTML = `YOU DIED<div style="font-size: 0.6em; margin-top: 0.5rem;">Score: ${score}</div>`;
    }

    msgOverlay.querySelector('#retry-btn').style.display = 'block';
    msgOverlay.classList.remove('hidden');
  }

  // Tutorial System
  let tutorialSubStep = 0;

  function startTutorial() {
    tutorialStep = 0;
    tutorialSubStep = 0;
    enemySide = 'right';
    launchTutorialSequence();
  }

  function launchTutorialSequence() {
    if (tutorialStep === 0) {
      // Part 1: Teleport to Left (Player holds Right to block)
      performTutorialTeleport();
    } else if (tutorialStep === 2) {
      // Part 2: Teleport to Right, High Attack
      performTutorialTeleport();
    } else if (tutorialStep === 4) {
      // Part 3: Low Attack (Right)
      currentAttack = 'low';
      enemyRight.classList.add('attacking-low');
      setTimeout(() => {
        checkTutorialBlock();
      }, 600);
    } else if (tutorialStep === 6) {
      // Part 4: Dual Mode Sequence
      setupDualTutorial();
    }
  }

  function performTutorialTeleport() {
    const sinkDuration = 300;
    const offscreenPause = 800;
    const isGoingLeft = enemySide === 'right';
    const enemy = isGoingLeft ? enemyRight : enemyLeft;

    enemy.classList.add('teleport-out');
    enemy.style.animationDuration = `${sinkDuration}ms`;

    setTimeout(() => {
      enemySide = isGoingLeft ? 'left' : 'right';

      if (enemySide === 'left') {
        enemyRight.style.display = 'none';
        enemyLeft.style.display = 'block';
      } else {
        enemyLeft.style.display = 'none';
        enemyRight.style.display = 'block';
      }

      updatePlayerStance();

      enemy.classList.remove('teleport-out');
      const newEnemy = enemySide === 'left' ? enemyLeft : enemyRight;

      currentAttack = 'teleport-uppercut';
      newEnemy.classList.add('attacking-teleport-uppercut');
      newEnemy.classList.add('teleport-in');

      const moveDuration = 800;
      newEnemy.style.animationDuration = `${moveDuration}ms`;

      // Hit logic
      setTimeout(() => {
        checkTutorialBlock();
      }, 300);

      // Cleanup
      setTimeout(() => {
        newEnemy.classList.remove('attacking-teleport-uppercut');
        newEnemy.classList.remove('teleport-in');
        newEnemy.style.animationDuration = '';
      }, moveDuration);

    }, sinkDuration + offscreenPause);
  }

  function setupDualTutorial() {
    // Show both enemies
    enemyLeft.style.display = 'block';
    enemyRight.style.display = 'block';
    enemyLeft.classList.add('left-side');
    enemyRight.classList.remove('left-side');
    player.style.transform = 'scaleX(1)';
    dualEnemyMode = true; // Enable dual blocking logic

    runDualTutorialStep();
  }

  function runDualTutorialStep() {
    // 4 attacks: high left, high right, low left, low right
    const sequence = [
      { side: 'left', type: 'high' },
      { side: 'right', type: 'high' },
      { side: 'left', type: 'low' },
      { side: 'right', type: 'low' }
    ];

    const move = sequence[tutorialSubStep];
    currentAttackingSide = move.side;
    currentAttack = move.type;

    const enemy = move.side === 'left' ? enemyLeft : enemyRight;
    enemy.classList.add(`attacking-${move.type}`);
    // Slow swing for tutorial
    enemy.querySelector('.weapon').style.animationDuration = '1.5s';

    setTimeout(() => {
      checkTutorialBlock();
      // Reset animation speed
      setTimeout(() => {
        enemy.querySelector('.weapon').style.animationDuration = '';
      }, 200);
    }, 1500);
  }

  function checkTutorialBlock() {
    let blocked = false;

    if (tutorialStep === 6) {
      // Dual mode check
      const blockingLeft = inputState.right;
      const blockingRight = inputState.left;
      const correctSide = (currentAttackingSide === 'left' && blockingLeft) ||
        (currentAttackingSide === 'right' && blockingRight);

      if (currentAttack === 'high') {
        if (correctSide && !inputState.down) blocked = true;
      } else if (currentAttack === 'low') {
        if (correctSide && inputState.down) blocked = true;
      }

      // Clear attack
      const enemy = currentAttackingSide === 'left' ? enemyLeft : enemyRight;
      enemy.classList.remove(`attacking-${currentAttack}`);

    } else {
      // Single mode check
      const holdingBack = (enemySide === 'right' && inputState.left) || (enemySide === 'left' && inputState.right);

      if (currentAttack === 'teleport-uppercut') {
        if (holdingBack) blocked = true;
      } else if (currentAttack === 'high') {
        if (holdingBack && !inputState.down) blocked = true;
      } else if (currentAttack === 'low') {
        if (holdingBack && inputState.down) blocked = true;
      }

      // Clear attack
      if (enemySide === 'right') {
        // Don't remove immediately for teleport attack to allow visual finish
        if (currentAttack !== 'teleport-uppercut') {
          enemyRight.classList.remove(`attacking-${currentAttack}`);
        }
      } else {
        if (currentAttack !== 'teleport-uppercut') {
          enemyLeft.classList.remove(`attacking-${currentAttack}`);
        }
      }
    }

    if (blocked) {
      if (tutorialStep === 6) {
        // Dual mode progress
        tutorialSubStep++;
        if (tutorialSubStep >= 4) {
          // Finished dual sequence
          tutorialStep++;
          showTutorialText();
        } else {
          // Next dual move
          setTimeout(runDualTutorialStep, 500);
        }
      } else {
        // Normal progress
        tutorialStep++;
        showTutorialText();
      }
    } else {
      // Failed
      if (tutorialStep === 6) {
        tutorialSubStep = 0; // Restart dual sequence
      }
      showTutorialRetry();
    }
  }

  function showTutorialText() {
    tutorialPaused = true;
    const tutorialOverlay = document.getElementById('tutorial-overlay');
    const tutorialTextEl = document.getElementById('tutorial-text');

    if (tutorialStep === 1) {
      tutorialTextEl.innerHTML = 'Survive as long as you can! Try to get 100!<br>Hold the arrow key AWAY from attackers!<br><br>[space to continue]';
    } else if (tutorialStep === 3) {
      tutorialTextEl.innerHTML = 'Watch your ankles!!<br>Hold DOWN and AWAY to block LOW!<br><br>[space to continue]';
    } else if (tutorialStep === 5) {
      tutorialTextEl.innerHTML = 'Defend ALL FOUR DIRECTIONS!<br><br>[space to continue]';
    } else if (tutorialStep === 7) {
      tutorialTextEl.innerHTML = 'Move right before a hit for extra points!<br>Good Luck!<br><br>[space to continue]';
    }

    tutorialOverlay.classList.remove('hidden');
  }

  function showTutorialRetry() {
    tutorialPaused = true;
    const tutorialOverlay = document.getElementById('tutorial-overlay');
    const tutorialTextEl = document.getElementById('tutorial-text');

    tutorialTextEl.innerHTML = 'Try Again!<br><br>[press space]';
    tutorialOverlay.classList.remove('hidden');
  }

  function hideTutorialText() {
    tutorialPaused = false;
    const tutorialOverlay = document.getElementById('tutorial-overlay');
    tutorialOverlay.classList.add('hidden');
  }

  function continueTutorial() {
    // If we are on a gameplay step (even numbers), it means we failed and are retrying
    if (tutorialStep % 2 === 0) {
      if (tutorialStep === 6) {
        // Restart dual sequence
        setupDualTutorial();
      } else {
        launchTutorialSequence();
      }
      return;
    }

    // If we are on a text step (odd numbers), advance to next
    if (tutorialStep === 7) {
      // End of tutorial
      resetGame();
    } else {
      tutorialStep++;
      launchTutorialSequence();
    }
  }

  function resetGame() {
    isGameOver = false;
    isReady = false;
    tutorialTeleportDone = false;
    dualEnemyMode = false;

    // Reset tutorial state
    tutorialMode = false;
    tutorialStep = 0;
    tutorialPaused = false;
    hideTutorialText();

    score = 0;
    scoreEl.textContent = '0';
    player.classList.remove('hit');
    player.style.transform = 'scaleX(1)';

    // Reset to single enemy on right
    enemySide = 'right';
    enemyLeft.style.display = 'none';
    enemyRight.style.display = 'block';
    enemyLeft.className = 'enemy left-side';
    enemyRight.className = 'enemy';

    // Reset tutorial tracking
    window.attackHistory = [];

    // Show ready message with both options
    msgText.innerHTML = 'HOLD <span style="color:var(--accent-color)">←</span> TO PLAY<br><span style="font-size:0.6em">HOLD <span style="color:var(--accent-color)">→</span> FOR TUTORIAL</span>';
    msgOverlay.querySelector('#retry-btn').style.display = 'none';
    msgOverlay.classList.remove('hidden');
  }

  function cleanup() {
    window.removeEventListener('keydown', handleKeyDown);
    window.removeEventListener('keyup', handleKeyUp);
    clearTimeout(attackTimer);
    onExit();
  }

  // Initial setup: Show ready message
  resetGame();
}
