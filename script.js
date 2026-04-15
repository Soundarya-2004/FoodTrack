/* ============================================
   FoodTrack – Blockchain Simulation Engine
   A playful blockchain explorer for food journeys
   ============================================ */

// ─── Simple Hash Function ───────────────────────
// A deterministic hash producing hex-like strings (educational, not cryptographic)
function simpleHash(str) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return combined.toString(16).padStart(12, '0');
}

// ─── Block Class ────────────────────────────────
class Block {
  constructor(index, data, prevHash = '0') {
    this.index = index;
    this.timestamp = new Date().toISOString();
    this.data = data;
    this.prevHash = prevHash;
    this.nonce = 0;
    this.hash = this.calculateHash();
  }

  calculateHash() {
    const content = this.index + this.timestamp + JSON.stringify(this.data) + this.prevHash + this.nonce;
    return simpleHash(content);
  }
}

// ─── Blockchain Class ───────────────────────────
class Blockchain {
  constructor() {
    this.chain = [];
    this.loadFromLocalStorage();
    if (this.chain.length === 0) {
      this.chain = [this.createGenesisBlock()];
      this.saveToLocalStorage();
    }
  }

  createGenesisBlock() {
    const genesis = new Block(0, { type: 'genesis', message: 'The food journey begins! 🌱', batch_id: 'GENESIS', details: 'Origin of the FoodTrack chain' }, '0');
    return genesis;
  }

  getLatestBlock() {
    return this.chain[this.chain.length - 1];
  }

  addBlock(newData) {
    const prevBlock = this.getLatestBlock();
    const newBlock = new Block(this.chain.length, newData, prevBlock.hash);
    this.chain.push(newBlock);
    this.saveToLocalStorage();
  }

  editBlock(index, newData) {
    if (index > 0 && index < this.chain.length) {
      this.chain[index].data = newData;
      this.chain[index].timestamp = new Date().toISOString();
      this.chain[index].hash = this.chain[index].calculateHash();
      // Hash changed → chain is now broken from this point forward
      this.saveToLocalStorage();
    }
  }

  deleteBlock(index) {
    if (index > 0 && index < this.chain.length) {
      this.chain.splice(index, 1);
      // Re-index remaining blocks
      for (let i = 1; i < this.chain.length; i++) {
        this.chain[i].index = i;
      }
      this.saveToLocalStorage();
    }
  }

  // Mine: recalculate all hashes and re-link the chain
  mineChain(onProgress) {
    return new Promise((resolve) => {
      const steps = [];
      let i = 1;

      const mineNext = () => {
        if (i >= this.chain.length) {
          this.saveToLocalStorage();
          resolve(steps);
          return;
        }

        const block = this.chain[i];
        const oldHash = block.hash;
        block.prevHash = this.chain[i - 1].hash;
        block.nonce++;
        block.hash = block.calculateHash();

        steps.push({
          index: i,
          type: block.data.type || 'genesis',
          oldHash: oldHash,
          newHash: block.hash
        });

        if (onProgress) {
          onProgress(i, this.chain.length - 1, block);
        }

        i++;
        // Simulate mining delay (200-500ms per block)
        const delay = 300 + Math.random() * 400;
        setTimeout(mineNext, delay);
      };

      mineNext();
    });
  }

  verifyChain() {
    for (let i = 1; i < this.chain.length; i++) {
      const current = this.chain[i];
      const prev = this.chain[i - 1];

      // Check if prevHash link is intact
      if (current.prevHash !== prev.hash) {
        return { valid: false, brokenAt: i, reason: 'prevHash mismatch' };
      }

      // Check if hash is correct for current data
      if (current.hash !== current.calculateHash()) {
        return { valid: false, brokenAt: i, reason: 'hash mismatch' };
      }
    }
    return { valid: true };
  }

  // Check if a specific block is broken
  isBlockBroken(index) {
    if (index === 0) return false;
    const block = this.chain[index];
    const prev = this.chain[index - 1];
    if (!block || !prev) return false;
    return block.prevHash !== prev.hash || block.hash !== block.calculateHash();
  }

  saveToLocalStorage() {
    localStorage.setItem('foodtrackLedger', JSON.stringify(this.chain));
  }

  loadFromLocalStorage() {
    const data = localStorage.getItem('foodtrackLedger');
    if (data) {
      try {
        const parsed = JSON.parse(data);
        // Restore Block prototypes so calculateHash works
        this.chain = parsed.map(b => {
          const block = Object.assign(new Block(0, {}, '0'), b);
          return block;
        });
      } catch (e) {
        this.chain = [];
      }
    }
  }
}

// ─── App State ──────────────────────────────────
const ledger = new Blockchain();
let currentTab = 'add';
let isMining = false;

// ─── Tab Navigation ─────────────────────────────
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    switchTab(tab);
  });
});

function switchTab(tab) {
  currentTab = tab;
  // Toggle tab buttons
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-tab="${tab}"]`).classList.add('active');
  // Toggle panels
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById(`panel-${tab}`).classList.add('active');

  // Render chain view whenever switching to it
  if (tab === 'chain') {
    renderBlockchain();
  }
}

// ─── Add Event Form ─────────────────────────────
document.getElementById('eventForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const data = {
    type: form.type.value,
    batch_id: form.batch_id.value.trim(),
    details: form.details.value.trim()
  };

  ledger.addBlock(data);
  form.reset();

  // Show success feedback
  const success = document.getElementById('addSuccess');
  success.classList.remove('hidden');
  setTimeout(() => success.classList.add('hidden'), 3000);
});

// ─── Blockchain Rendering ───────────────────────
const TYPE_ICONS = {
  genesis: '🌱',
  farm: '🌾',
  transport: '🚚',
  store: '🏬'
};

const TYPE_LABELS = {
  genesis: 'Genesis',
  farm: 'Farm',
  transport: 'Transport',
  store: 'Store'
};

function renderBlockchain() {
  const container = document.getElementById('blockchain-timeline');
  const emptyMsg = document.getElementById('emptyChainMsg');

  // Only genesis block
  if (ledger.chain.length <= 1) {
    emptyMsg.classList.remove('hidden');
  } else {
    emptyMsg.classList.add('hidden');
  }

  container.innerHTML = '';

  ledger.chain.forEach((block, i) => {
    const type = block.data.type || 'genesis';
    const isBroken = ledger.isBlockBroken(i);

    // Block card
    const card = document.createElement('div');
    card.className = `block-card type-${type} ${isBroken ? 'chain-broken' : ''}`;
    card.style.animationDelay = `${i * 0.08}s`;

    const icon = TYPE_ICONS[type] || '📦';
    const label = TYPE_LABELS[type] || type;

    card.innerHTML = `
      <div class="block-card-header">
        <div class="block-type-badge">
          <span>${icon}</span>
          <span>${label}</span>
        </div>
        <span class="block-index">Block #${block.index}</span>
      </div>

      <div class="block-card-body">
        <div class="block-detail">
          <span class="block-detail-label">Batch:</span>
          <span class="block-detail-value">${block.data.batch_id || '—'}</span>
        </div>
        <div class="block-detail">
          <span class="block-detail-label">Details:</span>
          <span class="block-detail-value">${block.data.details || block.data.message || '—'}</span>
        </div>
      </div>

      <div class="block-timestamp">🕐 ${formatTimestamp(block.timestamp)}</div>

      <div class="block-hashes">
        <div class="hash-row">
          <span class="hash-label">Hash</span>
          <span class="hash-value">${block.hash}</span>
        </div>
        <div class="hash-row">
          <span class="hash-label">Prev Hash</span>
          <span class="hash-value">${block.prevHash}</span>
        </div>
        ${block.nonce > 0 ? `
        <div class="hash-row">
          <span class="hash-label">Nonce</span>
          <span class="hash-value">${block.nonce}</span>
        </div>` : ''}
      </div>

      ${isBroken ? '<div class="chain-broken-banner">⚠️ Chain broken here — hash doesn\'t match previous block. Mine to fix!</div>' : ''}

      ${i > 0 ? `
      <div class="block-actions">
        <button class="btn-edit" onclick="openEditModal(${i})">✏️ Edit</button>
        <button class="btn-delete" onclick="deleteBlock(${i})">🗑️ Delete</button>
      </div>` : ''}
    `;

    container.appendChild(card);

    // Add arrow between blocks (except after last)
    if (i < ledger.chain.length - 1) {
      const arrow = document.createElement('div');
      arrow.className = 'timeline-arrow';
      const nextType = ledger.chain[i + 1].data.type || 'genesis';
      const nextIcon = TYPE_ICONS[nextType] || '📦';
      arrow.innerHTML = `<span>⬇️</span>`;
      container.appendChild(arrow);
    }
  });
}

function formatTimestamp(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  } catch {
    return iso;
  }
}

// ─── Edit Modal ─────────────────────────────────
function openEditModal(index) {
  const block = ledger.chain[index];
  if (!block) return;

  document.getElementById('editIndex').value = index;
  document.getElementById('editType').value = block.data.type || 'farm';
  document.getElementById('editBatch').value = block.data.batch_id || '';
  document.getElementById('editDetails').value = block.data.details || '';

  document.getElementById('editModal').classList.remove('hidden');
}

function closeEditModal() {
  document.getElementById('editModal').classList.add('hidden');
}

document.getElementById('editForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const index = parseInt(document.getElementById('editIndex').value);
  const newData = {
    type: document.getElementById('editType').value,
    batch_id: document.getElementById('editBatch').value.trim(),
    details: document.getElementById('editDetails').value.trim()
  };

  ledger.editBlock(index, newData);
  closeEditModal();
  renderBlockchain();
});

// Close modal on overlay click
document.getElementById('editModal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('editModal')) {
    closeEditModal();
  }
});

// ─── Delete Block ───────────────────────────────
function deleteBlock(index) {
  if (!confirm(`Delete Block #${index}? This will re-link the chain.`)) return;
  ledger.deleteBlock(index);
  renderBlockchain();
}

// ─── Mine Blocks ────────────────────────────────
async function mineBlocks() {
  if (isMining) return;
  if (ledger.chain.length <= 1) {
    showMineResult('No blocks to mine! Add some food events first.', 'info');
    return;
  }

  isMining = true;
  const btn = document.getElementById('mineBtn');
  const icon = document.getElementById('mineStatusIcon');
  const statusText = document.getElementById('mineStatusText');
  const progressFill = document.getElementById('mineProgressFill');
  const logContainer = document.getElementById('mineLog');
  const logList = document.getElementById('mineLogList');

  btn.disabled = true;
  icon.textContent = '⛏️';
  icon.classList.add('mining');
  progressFill.style.width = '0%';
  logContainer.classList.remove('hidden');
  logList.innerHTML = '';
  hideMineResult();

  statusText.textContent = 'Mining in progress…';

  const steps = await ledger.mineChain((current, total, block) => {
    const pct = Math.round((current / total) * 100);
    progressFill.style.width = pct + '%';
    statusText.textContent = `Mining block ${current} of ${total}…`;

    // Add log entry
    const li = document.createElement('li');
    const typeIcon = TYPE_ICONS[block.data.type] || '📦';
    li.innerHTML = `<span class="log-icon">${typeIcon}</span> Block #${block.index} mined → <span class="log-hash">${block.hash}</span>`;
    logList.appendChild(li);

    // Trigger sparkles
    spawnSparkles(5);
  });

  // Mining complete
  icon.classList.remove('mining');
  icon.textContent = '✅';
  icon.classList.add('done');
  setTimeout(() => icon.classList.remove('done'), 600);
  progressFill.style.width = '100%';
  statusText.textContent = 'Mining complete!';

  spawnSparkles(20);
  showMineResult(`✨ Successfully mined ${steps.length} block${steps.length !== 1 ? 's' : ''}! The chain is now valid.`, 'success');

  setTimeout(() => {
    btn.disabled = false;
    isMining = false;
    icon.textContent = '⛏️';
    statusText.textContent = 'Ready to mine';
    progressFill.style.width = '0%';
  }, 2000);
}

function showMineResult(msg, type) {
  const el = document.getElementById('mineResult');
  el.textContent = msg;
  el.className = `mine-result ${type}`;
}

function hideMineResult() {
  document.getElementById('mineResult').className = 'mine-result hidden';
}

// ─── Verify Blockchain ──────────────────────────
function verifyBlockchain() {
  const result = ledger.verifyChain();
  const toast = document.getElementById('verifyToast');
  const icon = document.getElementById('verifyToastIcon');
  const msg = document.getElementById('verifyToastMsg');

  // Remove previous classes
  toast.classList.remove('hidden', 'show', 'valid', 'broken');

  if (result.valid) {
    toast.classList.add('valid');
    icon.textContent = '✅';
    msg.textContent = 'Blockchain is valid! All links intact.';
    spawnSparkles(12);
  } else {
    toast.classList.add('broken');
    icon.textContent = '❌';
    msg.textContent = `Chain broken at Block #${result.brokenAt}! Mine to fix.`;
  }

  // Show with animation
  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  // Auto-hide
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.classList.add('hidden'), 500);
  }, 3500);
}

// ─── Sparkle Effects ────────────────────────────
const canvas = document.getElementById('sparkleCanvas');
const ctx = canvas.getContext('2d');
let sparkles = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

class Sparkle {
  constructor(x, y) {
    this.x = x || Math.random() * canvas.width;
    this.y = y || Math.random() * canvas.height;
    this.size = Math.random() * 6 + 2;
    this.speedX = (Math.random() - 0.5) * 4;
    this.speedY = (Math.random() - 0.5) * 4 - 2;
    this.life = 1;
    this.decay = Math.random() * 0.02 + 0.01;
    this.color = [
      '#ff9a76', '#ffc4a3', '#81c784', '#64b5f6',
      '#ce93d8', '#f48fb1', '#ffd54f', '#fff176'
    ][Math.floor(Math.random() * 8)];
    this.rotation = Math.random() * Math.PI * 2;
    this.rotationSpeed = (Math.random() - 0.5) * 0.2;
  }

  update() {
    this.x += this.speedX;
    this.y += this.speedY;
    this.speedY += 0.05; // gravity
    this.life -= this.decay;
    this.rotation += this.rotationSpeed;
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.globalAlpha = this.life;
    ctx.fillStyle = this.color;
    // Draw a star shape
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(
        Math.cos(angle) * this.size,
        Math.sin(angle) * this.size
      );
    }
    ctx.fill();
    // Center glow
    ctx.beginPath();
    ctx.arc(0, 0, this.size * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }
}

function spawnSparkles(count = 10) {
  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  for (let i = 0; i < count; i++) {
    sparkles.push(new Sparkle(
      centerX + (Math.random() - 0.5) * 300,
      centerY + (Math.random() - 0.5) * 200
    ));
  }
}

function animateSparkles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  sparkles = sparkles.filter(s => s.life > 0);
  sparkles.forEach(s => {
    s.update();
    s.draw();
  });
  requestAnimationFrame(animateSparkles);
}
animateSparkles();

// ─── Initialize ─────────────────────────────────
// Render initial view
renderBlockchain();
