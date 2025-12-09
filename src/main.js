import './style.css';
import { supabase } from './supabaseClient.js';

import { initDefendGame } from './games/defend.js';
import { initComboGame } from './games/combo.js';
import { initStrikeGame } from './games/strike.js';
import { initArenaGame } from './games/arena.js';
import './games/strike.css';
import { loadSaveData, getTotalPower, resetSaveData, syncSaveData } from './saveManager.js';

const app = document.querySelector('#app');

// State
let currentState = 'title'; // title, menu, game

// Background Particles
function createParticles() {
  const particleCount = 30;
  for (let i = 0; i < particleCount; i++) {
    const particle = document.createElement('div');
    particle.classList.add('particle');

    const size = Math.random() * 4 + 2; // Square particles
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;

    particle.style.left = `${Math.random() * 100}vw`;
    // Fall animation
    particle.style.animationDuration = `${Math.random() * 3 + 2}s`;
    particle.style.animationDelay = `${Math.random() * 5}s`;

    // Colors: Red variants and dark grey
    const colors = ['#ff0000', '#cc0000', '#990000', '#333'];
    particle.style.background = colors[Math.floor(Math.random() * colors.length)];

    document.body.appendChild(particle);
  }
}

function renderTitleScreen() {
  app.innerHTML = `
    <div class="title-screen fade-in">
      <h1 style="color: #fff;">STICKMAN<br><span style="color: var(--primary-color);">COLOSSEUM</span></h1>
      <button id="start-btn" class="btn">ENTER THE ARENA</button>
    </div>
  `;

  document.getElementById('start-btn').addEventListener('click', () => {
    transitionToMenu();
  });
}

function transitionToMenu() {
  const titleScreen = document.querySelector('.title-screen');
  titleScreen.style.opacity = '0';
  titleScreen.style.transform = 'scale(1.2)'; // Zoom in effect
  titleScreen.style.transition = 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';

  setTimeout(() => {
    renderMenu();
  }, 300);
}

// Auth Helper
async function getProfile() {
  if (!supabase) return null;
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}


// Sign In with Magic Link
async function signInWithEmail(email) {
  if (!supabase) {
    alert("Cloud features are disabled. Please check your configuration.");
    return;
  }
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) {
    alert('Error logging in: ' + error.message);
  } else {
    alert('Magic Link sent to ' + email + '! Check your inbox.');
  }
}


// Sign Out
async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (!error) {
    window.location.reload();
  }
}


function renderLoginModal() {
  const modal = document.createElement('div');
  modal.className = 'modal-overlay fade-in';
  modal.innerHTML = `
    <div class="modal-content">
      <span class="close-modal">&times;</span>
      <h2>PILOT LOGIN</h2>
      <p style="margin-bottom: 2rem; color: #aaa;">Enter your email to receive a Magic Link.</p>
      <input type="email" id="email-input" class="auth-input" placeholder="pilot@example.com">
      <button id="send-magic-link" class="btn">SEND LINK</button>
    </div>
  `;

  document.body.appendChild(modal);

  modal.querySelector('.close-modal').addEventListener('click', () => {
    modal.remove();
  });

  modal.querySelector('#send-magic-link').addEventListener('click', () => {
    const email = document.getElementById('email-input').value;
    if (email) {
      signInWithEmail(email);
      modal.remove();
    }
  });
}


async function renderMenu() {
  const user = await getProfile();

  if (user) {
    // Try to sync with cloud
    await syncSaveData();
  }

  const saveData = loadSaveData();


  const stats = saveData.stats;
  const totalPower = getTotalPower();

  app.innerHTML = `
    <div class="menu-screen fade-in">
      <div class="character-stats">
        <h2>FIGHTER: ${saveData.characterName}</h2>
        <div class="power-level">BATTLE POWER: ${totalPower}</div>
        <div class="stats-grid">
          <div class="stat-item">
            <span class="stat-name">DEFENSE</span>
            <span class="stat-value">${stats.defend}</span>
          </div>
          <div class="stat-item">
            <span class="stat-name">TECHNIQUE</span>
            <span class="stat-value">${stats.attack || 0}</span>
          </div>
        </div>
      </div>
      
      <h2>TRAINING GROUNDS</h2>
      <div class="game-list">
        <button id="defend-btn" class="btn game-btn">
          <span class="game-title">IRON GUARD</span>
          <span class="game-desc">Block the onslaught</span>
          <span class="high-score">High Score: ${stats.defend}</span>
        </button>
        
        <button id="combo-btn" class="btn game-btn">
          <span class="game-title">COMBO BREAKER</span>
          <span class="game-desc">Master the inputs</span>
          <span class="high-score">Level: ${stats.attack || 0}</span>
        </button>

        <button id="strike-btn" class="btn game-btn">
          <span class="game-title">FLASH STRIKE</span>
          <span class="game-desc">Test your reflexes</span>
          <span class="high-score">Score: ${stats.strike || 0}</span>
        </button>

        <hr style="border-color: #333; margin: 2rem 0; width: 80%;">

        <h2>THE COLOSSEUM</h2>
        <button id="arena-btn" class="btn game-btn" style="border-color: var(--primary-color);">
          <span class="game-title" style="color: var(--primary-color);">🏆 GLADIATOR BATTLE</span>
          <span class="game-desc">Auto-Battle to the Death!</span>
          <span class="high-score">Rank: ${stats.arenaRank || 1} (W:${stats.arenaWins || 0}/L:${stats.arenaLosses || 0})</span>
        </button>
        
        <div class="auth-section" style="margin-top: 2rem; display: flex; gap: 1rem;">
           ${user ? `<button id="logout-btn" class="btn danger" style="font-size: 1rem; padding: 0.5rem 1rem;">LOGOUT (${user.email})</button>`
      : `<button id="login-btn" class="btn" style="font-size: 1rem; padding: 0.5rem 1rem;">LOGIN / SYNC</button>`}
           <button id="back-btn" class="btn" style="font-size: 1rem; padding: 0.5rem 1rem;">TITLE</button>
           <button id="reset-btn" class="btn danger" style="font-size: 0.8rem; padding: 0.5rem 1rem;">WIPE DATA</button>
        </div>
      </div>
    </div>
  `;


  document.getElementById('defend-btn').addEventListener('click', () => {
    initDefendGame(app, renderMenu);
  });

  document.getElementById('combo-btn').addEventListener('click', () => {
    initComboGame(app, renderMenu);
  });

  document.getElementById('strike-btn').addEventListener('click', () => {
    initStrikeGame(app, renderMenu);
  });

  document.getElementById('arena-btn').addEventListener('click', () => {
    initArenaGame(app, renderMenu);
  });

  document.getElementById('back-btn').addEventListener('click', () => {
    renderTitleScreen();
  });

  if (document.getElementById('login-btn')) {
    document.getElementById('login-btn').addEventListener('click', () => {
      renderLoginModal();
    });
  }

  if (document.getElementById('logout-btn')) {
    document.getElementById('logout-btn').addEventListener('click', () => {
      signOut();
    });
  }


  document.getElementById('reset-btn').addEventListener('click', () => {
    if (confirm('Are you sure you want to WIPE all progress? This cannot be undone.')) {
      resetSaveData();
      renderMenu(); // Refresh to show cleared stats
    }
  });
}

// Init
createParticles();
renderTitleScreen();
