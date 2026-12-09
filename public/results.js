const root = document.getElementById('reportRoot');
const params = new URLSearchParams(window.location.search);
const reportId = params.get('report');

if (reportId) {
  fetch(`/api/reports/${reportId}`)
    .then((res) => {
      if (!res.ok) throw new Error('not found');
      return res.json();
    })
    .then(render)
    .catch(() => {
      root.innerHTML = `
        <div class="report-section">
          <p>That report couldn't be found.</p>
          <div class="report-actions">
            <a href="dashboard.html">Back to dashboard</a>
          </div>
        </div>
      `;
    });
} else {
  const raw = sessionStorage.getItem('fitscore_report');
  if (!raw) {
    root.innerHTML = `
      <div class="report-section">
        <p>No report found — it looks like you navigated here directly.</p>
        <div class="report-actions">
          <a href="index.html">Analyze a resume</a>
        </div>
      </div>
    `;
  } else {
    const data = JSON.parse(raw);
    render(data);
  }
}

function verdictClass(verdict) {
  if (!verdict) return 'moderate';
  const v = verdict.toLowerCase();
  if (v.includes('strong')) return 'strong';
  if (v.includes('good')) return 'good';
  if (v.includes('weak')) return 'weak';
  return 'moderate';
}

function scoreTier(score) {
  if (score >= 75) return 'tier-high';
  if (score >= 50) return 'tier-mid';
  return 'tier-low';
}

function listItems(items) {
  if (!items || items.length === 0) {
    return '<li>Nothing to report here.</li>';
  }
  return items.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function render(data) {
  const hasScore = typeof data.score === 'number' && data.score !== null;

  root.innerHTML = `
    <div class="report-header">
      <div>
        <p class="kicker">Report for ${escapeHtml(data.filename || sessionStorage.getItem('fitscore_filename') || 'your resume')}</p>
        <h1>${escapeHtml(data.verdict || 'Analysis complete')}</h1>
        <p class="summary">${escapeHtml(data.summary || '')}</p>
      </div>
      ${hasScore ? `
      <div class="score-readout">
        <div class="score-ring-wrap">
          <svg width="128" height="128" viewBox="0 0 128 128">
            <circle class="track" cx="64" cy="64" r="56"></circle>
            <circle class="fill ${scoreTier(data.score)}" cx="64" cy="64" r="56"
              stroke-dasharray="${2 * Math.PI * 56}"
              stroke-dashoffset="${2 * Math.PI * 56}"></circle>
          </svg>
          <div class="score-ring-center">
            <span class="number">${data.score}</span>
            <span class="out-of">/ 100</span>
          </div>
        </div>
        <span class="verdict ${verdictClass(data.verdict)}">${escapeHtml(data.verdict || '')}</span>
      </div>
      ` : ''}
    </div>

    ${data.raw ? `
    <div class="report-section">
      <p style="white-space: pre-wrap; font-size: 14.5px; color: var(--ink-soft);">${escapeHtml(data.raw)}</p>
    </div>
    ` : `
    <div class="report-section strengths">
      <h2>What's working</h2>
      <ul class="report-list">${listItems(data.strengths)}</ul>
    </div>

    <div class="report-section gaps">
      <h2>What's missing</h2>
      <ul class="report-list">${listItems(data.gaps)}</ul>
    </div>

    <div class="report-section suggestions">
      <h2>What to do next</h2>
      <ul class="report-list">${listItems(data.suggestions)}</ul>
    </div>
    `}

    <div class="report-actions">
      <a href="index.html">Analyze another resume</a>
      <a href="dashboard.html">Back to dashboard</a>
      <button id="printBtn" type="button">Print report</button>
    </div>

    <div class="chat-panel">
      <h2>Ask about your report</h2>
      <p class="chat-sub">Confused by a suggestion? Ask here — the assistant can see your resume and this report.</p>
      <div class="chat-messages" id="chatMessages"></div>
      <form class="chat-input-row" id="chatForm">
        <input type="text" id="chatInput" placeholder="e.g. Why is my score not higher?" autocomplete="off">
        <button type="submit" id="chatSendBtn">Ask</button>
      </form>
    </div>
  `;

  document.getElementById('printBtn').addEventListener('click', () => window.print());

  const currentReportId = data.reportId || reportId;
  if (currentReportId) {
    initChat(currentReportId);
  } else {
    document.querySelector('.chat-panel').style.display = 'none';
  }

  if (hasScore) {
    const ringFill = root.querySelector('.score-ring-wrap .fill');
    const circumference = 2 * Math.PI * 56;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        ringFill.setAttribute('stroke-dashoffset', circumference * (1 - data.score / 100));
      });
    });
  }
}

function initChat(reportId) {
  const messagesEl = document.getElementById('chatMessages');
  const form = document.getElementById('chatForm');
  const input = document.getElementById('chatInput');
  const sendBtn = document.getElementById('chatSendBtn');
  const history = [];

  function addBubble(role, text) {
    const bubble = document.createElement('div');
    bubble.className = `chat-bubble ${role}`;
    bubble.textContent = text;
    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const question = input.value.trim();
    if (!question) return;

    addBubble('user', question);
    history.push({ role: 'user', text: question });
    input.value = '';
    input.disabled = true;
    sendBtn.disabled = true;

    const thinkingBubble = addBubble('ai', 'Thinking…');
    thinkingBubble.classList.add('thinking');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId, message: question, history }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');

      thinkingBubble.textContent = data.reply;
      thinkingBubble.classList.remove('thinking');
      history.push({ role: 'ai', text: data.reply });
    } catch (err) {
      thinkingBubble.textContent = err.message;
      thinkingBubble.classList.remove('thinking');
      thinkingBubble.classList.add('error');
    } finally {
      input.disabled = false;
      sendBtn.disabled = false;
      input.focus();
    }
  });
}
