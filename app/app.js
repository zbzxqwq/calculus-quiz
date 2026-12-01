/* 高数题库 · 高等数学（上） */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const LET = ['A', 'B', 'C', 'D'];

const state = {
  chapters: [],
  sections: [],       // 扁平小节，带 chapterId
  index: new Map(),   // id -> question
  view: 'home',
  queue: [],
  pos: 0,
  mode: 'section',
  secId: null,
  startTs: 0,
  answers: {},        // id -> {c, ok}
  wrong: [],
  fav: [],
  open: new Set()     // 侧栏展开的章
};

/* ---------------- 数学渲染 ---------------- */
function renderMath(root) {
  if (!root || typeof katex === 'undefined') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (!n.nodeValue || n.nodeValue.indexOf('$') < 0) return NodeFilter.FILTER_REJECT;
      let p = n.parentElement;
      while (p && p !== root) {
        if (p.tagName === 'SCRIPT' || p.tagName === 'STYLE' ||
            (p.classList && (p.classList.contains('katex') || p.classList.contains('katex-display'))))
          return NodeFilter.FILTER_REJECT;
        p = p.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  const RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  for (const node of nodes) {
    const txt = node.nodeValue;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    RE.lastIndex = 0;
    while ((m = RE.exec(txt))) {
      if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
      const display = !!m[1];
      const tex = (m[1] || m[2] || '').trim();
      const span = document.createElement('span');
      try {
        span.innerHTML = katex.renderToString(tex, {
          displayMode: display, throwOnError: false, strict: false, trust: false
        });
      } catch (e) {
        span.textContent = m[0];
      }
      frag.appendChild(span);
      last = RE.lastIndex;
    }
    if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
    if (frag.childNodes.length) node.parentNode.replaceChild(frag, node);
  }
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function previewStem(stem) {
  let s = String(stem).replace(/\$\$[\s\S]*?\$\$/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > 110) {
    s = s.slice(0, 110);
    const d = (s.match(/\$/g) || []).length;
    if (d % 2 === 1) { const k = s.lastIndexOf('$'); if (k > 0) s = s.slice(0, k); }
  }
  return s;
}

/* ---------------- 持久化 ---------------- */
let saveTimer = null;
function persist() {
  const payload = {
    answers: state.answers, wrong: state.wrong, fav: state.fav,
    open: Array.from(state.open),
    session: { queue: state.queue, pos: state.pos, mode: state.mode, secId: state.secId }
  };
  try { localStorage.setItem('gaoshu_bank_v2', JSON.stringify(payload)); } catch (e) {}
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      if (window.pywebview && window.pywebview.api && window.pywebview.api.save_state) {
        window.pywebview.api.save_state(payload);
      }
    } catch (e) {}
  }, 350);
}

async function waitApi() {
  if (window.pywebview && window.pywebview.api && window.pywebview.api.load_state) return true;
  await Promise.race([
    new Promise(r => document.addEventListener('pywebviewready', r, { once: true })),
    new Promise(r => setTimeout(r, 800))
  ]);
  for (let i = 0; i < 20; i++) {
    if (window.pywebview && window.pywebview.api && window.pywebview.api.load_state) return true;
    await new Promise(r => setTimeout(r, 50));
  }
  return false;
}

async function restore() {
  await waitApi();
  let raw = null;
  try {
    if (window.pywebview && window.pywebview.api && window.pywebview.api.load_state) {
      raw = await window.pywebview.api.load_state();
    }
  } catch (e) {}
  if (!raw) { try { raw = localStorage.getItem('gaoshu_bank_v2'); } catch (e) {} }
  if (!raw) return;
  let d = raw;
  if (typeof raw === 'string') { try { d = JSON.parse(raw); } catch (e) { return; } }
  if (!d || typeof d !== 'object') return;
  state.answers = d.answers || {};
  state.wrong = Array.isArray(d.wrong) ? d.wrong : [];
  state.fav = Array.isArray(d.fav) ? d.fav : [];
  if (Array.isArray(d.open)) d.open.forEach(c => state.open.add(c));
  const s = d.session;
  if (s && Array.isArray(s.queue) && s.queue.length) {
    const q = s.queue.filter(id => state.index.has(id));
    if (q.length) {
      state.queue = q;
      state.pos = Math.min(Math.max(0, s.pos | 0), q.length - 1);
      state.mode = s.mode || 'section';
      state.secId = s.secId || null;
    }
  }
}

/* ---------------- 统计 ---------------- */
function allIds() { return state.sections.flatMap(s => s.questions.map(q => q.id)); }
function answeredCount(ids) { return ids.filter(id => state.answers[id]).length; }
function correctCount(ids) { return ids.filter(id => state.answers[id] && state.answers[id].ok).length; }
function secIds(sec) { return sec.questions.map(q => q.id); }
function chapIds(ch) { return ch.sections.flatMap(secIds); }

/* ---------------- 侧栏 ---------------- */
function renderSidebar() {
  const cur = state.view === 'quiz' && state.mode === 'section' ? state.secId : null;
  if (cur) {
    const sec = state.sections.find(s => s.id === cur);
    if (sec) state.open.add(sec.chapterId);
  }
  $('#section-list').innerHTML = state.chapters.map(ch => {
    const ids = chapIds(ch);
    const done = answeredCount(ids);
    const open = state.open.has(ch.id);
    return `<div class="chap ${open ? '' : 'collapsed'}" data-chap="${ch.id}">
      <button class="chap-head" data-toggle="${ch.id}">
        <i class="caret">▾</i><span>${esc(ch.title)}</span>
        <em>${done}/${ids.length}</em>
      </button>
      <div class="chap-body">
        ${ch.sections.map(sec => {
          const sids = secIds(sec);
          const d = answeredCount(sids);
          const pct = sids.length ? Math.round(d / sids.length * 100) : 0;
          return `<button class="side-item sec-item ${cur === sec.id ? 'active' : ''}" data-sec="${sec.id}">
            <div class="txt" style="flex:1">
              <span class="nm">${esc(sec.badge)} ${esc(sec.title)}</span>
              <span class="mini"><i style="width:${pct}%"></i></span>
            </div>
            <em>${d}/${sids.length}</em>
          </button>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');

  if (cur) {
    const sb = $('.sidebar'), act = $('#section-list .sec-item.active');
    if (sb && act) {
      const r = act.getBoundingClientRect(), sr = sb.getBoundingClientRect();
      if (r.top < sr.top + 70 || r.bottom > sr.bottom - 12) sb.scrollTop += (r.top - sr.top - 140);
    }
  }

  const total = allIds().length;
  $('#badge-all').textContent = total;
  $('#badge-wrong').textContent = state.wrong.length;
  $('#badge-fav').textContent = state.fav.length;

  $$('.side-item.action').forEach(b => b.classList.toggle('active',
    (b.dataset.act === 'all' && state.view === 'quiz' && state.mode === 'all') ||
    (b.dataset.act === 'random' && state.view === 'quiz' && state.mode === 'random') ||
    (b.dataset.act === 'wrong' && state.view === 'quiz' && state.mode === 'wrong') ||
    (b.dataset.act === 'fav' && state.view === 'quiz' && state.mode === 'fav') ||
    (b.dataset.act === 'stats' && state.view === 'stats')
  ));
}

function renderTopStats() {
  const ids = allIds();
  const done = answeredCount(ids), ok = correctCount(ids);
  const rate = done ? Math.round(ok / done * 100) : 0;
  $('#top-stats').innerHTML =
    `<span>已练 <b>${done}</b>/${ids.length}</span>
     <span>正确率 <b class="${rate >= 60 ? 'ok' : 'bad'}">${rate}%</b></span>
     <span>错题 <b>${state.wrong.length}</b></span>`;
}

/* ---------------- 首页 ---------------- */
function homeView() {
  state.view = 'home';
  const ids = allIds();
  const done = answeredCount(ids), ok = correctCount(ids);
  const rate = done ? Math.round(ok / done * 100) : 0;
  const resume = state.queue.length && state.pos < state.queue.length ? state.pos : -1;

  $('#crumbs').textContent = '高等数学（上） · 共 ' + ids.length + ' 题 · ' + state.sections.length + ' 个小节';
  $('#view').innerHTML = `<div class="wrap">
    <div class="hero">
      <div>
        <h2>高等数学（上）题库</h2>
        <p>《高等数学》第八版上册 习题全解指导 · 第一至七章 + 考研真题选解 · ${ids.length} 道选择题<br/>
        原书的计算、证明、判断、填空全部改写为四选一，题意与原书一致，每题附出处与解析。</p>
      </div>
      <button class="btn-light" id="hero-go">${resume > 0 ? '继续上次练习 →' : '开始练习 →'}</button>
    </div>

    <div class="cards">
      <div class="card"><div class="k">已练习题</div><div class="v">${done}<small> / ${ids.length}</small></div></div>
      <div class="card"><div class="k">正确率</div><div class="v">${rate}<small>%</small></div></div>
      <div class="card"><div class="k">错题待复习</div><div class="v">${state.wrong.length}<small> 题</small></div></div>
      <div class="card"><div class="k">我的收藏</div><div class="v">${state.fav.length}<small> 题</small></div></div>
    </div>

    ${state.chapters.map(ch => {
      const cids = chapIds(ch);
      const cd = answeredCount(cids);
      const pct = Math.round(cd / cids.length * 100);
      return `<div class="chap-block">
        <h3>${esc(ch.title)}<span style="font-size:11.5px;color:var(--muted);font-weight:400">${cids.length} 题 · ${ch.sections.length} 节</span></h3>
        <div class="meta-line">
          <div class="bar"><i style="width:${pct}%"></i></div>
          <span>已练 ${cd}/${cids.length}（${pct}%）</span>
          <button class="mini-btn" data-chap-start="${ch.id}">练本章 →</button>
        </div>
        <div class="sec-chips">
          ${ch.sections.map(sec => {
            const sids = secIds(sec);
            const sd = answeredCount(sids);
            return `<button class="sec-chip" data-sec="${sec.id}">
              <span class="b">${esc(sec.badge)}</span>
              <span class="t">${esc(sec.title)}</span>
              <span class="m"><span>${sids.length} 题</span><span>${sd ? sd + '/' + sids.length : ''}</span></span>
            </button>`;
          }).join('')}
        </div>
      </div>`;
    }).join('')}
  </div>`;

  $('#hero-go').onclick = () => {
    if (resume > 0) renderQuiz(); else startQueue('all');
  };
  $$('[data-sec]', $('#view')).forEach(el => el.onclick = () => goSection(el.dataset.sec));
  $$('[data-chap-start]', $('#view')).forEach(el => el.onclick = () => startQueue('chapter', el.dataset.chapStart));
  renderSidebar(); renderTopStats();
}

/* ---------------- 队列 ---------------- */
function startQueue(mode, id) {
  let ids = [];
  if (mode === 'section') {
    const s = state.sections.find(x => x.id === id);
    if (!s) return;
    ids = secIds(s); state.secId = id;
  } else if (mode === 'chapter') {
    const c = state.chapters.find(x => x.id === id);
    if (!c) return;
    ids = chapIds(c); state.secId = null;
  } else if (mode === 'all') {
    ids = allIds(); state.secId = null;
  } else if (mode === 'random') {
    ids = shuffle(allIds()).slice(0, 30); state.secId = null;
  } else if (mode === 'wrong') {
    ids = state.wrong.slice(); state.secId = null;
  } else if (mode === 'fav') {
    ids = state.fav.slice(); state.secId = null;
  }
  if (!ids.length) {
    toast(mode === 'wrong' ? '还没有错题，先去练习吧' : '还没有收藏题目');
    return;
  }
  state.queue = ids;
  state.pos = 0;
  state.mode = mode;
  state.startTs = Date.now();
  renderQuiz();
  persist();
}

function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* 点击小节：跳转到该小节的题目 */
function goSection(secId) {
  const s = state.sections.find(x => x.id === secId);
  if (!s) return;
  state.open.add(s.chapterId);

  if (state.mode === 'section' && state.secId === secId && state.queue.length) {
    state.pos = Math.min(state.pos, state.queue.length - 1);
    renderQuiz();
    return;
  }
  if (state.view === 'quiz' && state.queue.length && state.mode !== 'section') {
    const idx = state.queue.findIndex(id => {
      const q = state.index.get(id);
      return q && q.sectionId === secId;
    });
    if (idx >= 0) {
      state.pos = idx;
      renderQuiz();
      persist();
      toast('已跳到本组练习里的「' + s.badge + ' ' + s.title + '」');
      return;
    }
  }
  startQueue('section', secId);
}

/* ---------------- 答题 ---------------- */
function renderQuiz(scrollTop = true) {
  if (!state.queue.length) { homeView(); return; }
  state.view = 'quiz';
  if (state.pos >= state.queue.length) { resultView(); return; }
  const q = state.index.get(state.queue[state.pos]);
  if (!q) { state.pos = 0; return renderQuiz(); }

  const sec = state.sections.find(s => s.id === q.sectionId);
  const ch = state.chapters.find(c => c.id === q.chapterId);
  const ans = state.answers[q.id];
  const isFav = state.fav.includes(q.id);
  const done = ans ? 1 : 0;

  $('#crumbs').textContent = (ch ? ch.short + ' · ' : '') + (sec ? sec.badge + ' ' + sec.title : '练习') +
    ' · 第 ' + (state.pos + 1) + '/' + state.queue.length + ' 题';
  $('#view').innerHTML = `<div class="wrap">
    <div class="quiz-head">
      <div class="q-meta">
        <span class="chip blue">${esc(sec ? sec.badge : '')} ${esc(sec ? sec.title : '')}</span>
        <span class="chip">${esc(q.source || '')}</span>
        <span class="chip star">${'★'.repeat(q.difficulty || 1)}${'☆'.repeat(3 - (q.difficulty || 1))}</span>
      </div>
      <div class="q-nav">
        <button class="icon-btn ${isFav ? 'on' : ''}" id="fav-btn" title="收藏（F）">★</button>
      </div>
    </div>
    <div class="progress-line"><i style="width:${Math.round((state.pos + done) / state.queue.length * 100)}%"></i></div>

    <div class="qcard">
      <div class="stem" id="stem"></div>
      <div class="qid">题号 ${esc(q.id)}</div>
      <div class="opts" id="opts"></div>
      <div id="explain-slot"></div>
      <div class="q-foot">
        <button class="btn ghost" id="prev" ${state.pos === 0 ? 'disabled' : ''}>← 上一题</button>
        <span class="hint">键盘 1-4 / A-D 选择，Enter 下一题</span>
        <button class="btn primary" id="next">${state.pos === state.queue.length - 1 ? '完成练习' : '下一题 →'}</button>
      </div>
    </div>
  </div>`;

  $('#stem').innerHTML = esc(q.stem);
  const opts = $('#opts');
  opts.innerHTML = q.options.map((o, i) =>
    `<div class="opt" data-i="${i}"><span class="tag">${LET[i]}</span><span class="txt">${esc(o)}</span><span class="mark"></span></div>`
  ).join('');

  renderMath($('#stem'));
  $$('.opt .txt', opts).forEach(el => renderMath(el));

  if (ans) paintAnswer(q, ans.c, false);
  $$('.opt', opts).forEach(el => {
    el.onclick = () => choose(q, +el.dataset.i);
  });

  $('#prev').onclick = () => { if (state.pos > 0) { state.pos--; renderQuiz(); } };
  $('#next').onclick = () => nextQ();
  $('#fav-btn').onclick = () => toggleFav(q.id);

  if (scrollTop) $('#view').scrollTop = 0;
  renderSidebar(); renderTopStats();
}

function choose(q, i) {
  if (state.answers[q.id]) return;
  const ok = i === q.answer;
  state.answers[q.id] = { c: i, ok };
  if (!ok && !state.wrong.includes(q.id)) state.wrong.push(q.id);
  paintAnswer(q, i, true);
  persist();
  renderSidebar(); renderTopStats();
}

function paintAnswer(q, choice) {
  const opts = $$('#opts .opt');
  opts.forEach(el => {
    const i = +el.dataset.i;
    el.classList.add('locked');
    el.onclick = null;
    if (i === q.answer) { el.classList.add('correct'); $('.mark', el).textContent = '✓'; }
    else if (i === choice) { el.classList.add('wrong'); $('.mark', el).textContent = '✕'; }
    else el.classList.add('dim');
  });
  const right = choice === q.answer;
  $('#explain-slot').innerHTML = `<div class="explain">
     <div class="h">${right ? '✓ 回答正确' : '✕ 回答错误'} · 正确答案 ${LET[q.answer]}</div>
     <div class="b">${esc(q.explain || '')}</div>
   </div>`;
  renderMath($('#explain-slot .b'));
  const bar = $('.progress-line i');
  if (bar) bar.style.width = Math.round((state.pos + 1) / state.queue.length * 100) + '%';
}

function nextQ() {
  if (state.pos < state.queue.length - 1) { state.pos++; renderQuiz(); persist(); }
  else resultView();
}

function toggleFav(id) {
  const i = state.fav.indexOf(id);
  if (i >= 0) state.fav.splice(i, 1); else state.fav.push(id);
  persist();
  const b = $('#fav-btn'); if (b) b.classList.toggle('on', state.fav.includes(id));
  renderSidebar();
}

/* ---------------- 成绩 ---------------- */
function resultView() {
  state.view = 'result';
  const ids = state.queue;
  const done = answeredCount(ids);
  const ok = correctCount(ids);
  const rate = done ? Math.round(ok / done * 100) : 0;
  const wrongIds = ids.filter(id => state.answers[id] && !state.answers[id].ok);
  const secs = Math.max(1, Math.round((Date.now() - (state.startTs || Date.now())) / 1000));
  const mm = Math.floor(secs / 60), ss = secs % 60;
  const C = 2 * Math.PI * 66;

  $('#crumbs').textContent = '练习结果';
  $('#view').innerHTML = `<div class="wrap">
    <div class="result-card">
      <div class="ring">
        <svg width="148" height="148">
          <circle cx="74" cy="74" r="66" fill="none" stroke="#eef1f7" stroke-width="11"/>
          <circle cx="74" cy="74" r="66" fill="none" stroke="${rate >= 80 ? '#12885a' : rate >= 60 ? '#2f6bff' : '#d92d20'}"
            stroke-width="11" stroke-linecap="round"
            stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - rate / 100)}"/>
        </svg>
        <div class="num"><b>${rate}%</b><span>正确率</span></div>
      </div>
      <h2>${rate >= 90 ? '掌握得很扎实' : rate >= 75 ? '基本掌握，继续巩固' : rate >= 60 ? '还有薄弱点，建议二刷' : '这部分需要重新过一遍'}</h2>
      <div class="sub">共 ${ids.length} 题，作答 ${done} 题</div>
      <div class="res-stats">
        <div><b style="color:var(--ok)">${ok}</b><span>答对</span></div>
        <div><b style="color:var(--bad)">${wrongIds.length}</b><span>答错</span></div>
        <div><b>${mm}′${String(ss).padStart(2, '0')}″</b><span>用时</span></div>
      </div>
      <div class="res-actions">
        <button class="btn primary" id="again">再练一遍</button>
        <button class="btn" id="redo-wrong" ${wrongIds.length ? '' : 'disabled'}>只练错题（${wrongIds.length}）</button>
        <button class="btn ghost" id="back">返回首页</button>
      </div>
    </div>
    ${wrongIds.length ? `<div class="section-title"><h2>错题回顾</h2><span>点击可查看原题与解析</span></div>
    <div class="wrong-list">
      ${wrongIds.map((id, k) => {
        const q = state.index.get(id);
        return `<div class="wrong-item" data-id="${id}">
          <span class="no">${k + 1}</span>
          <div class="bd"><div class="cut">${esc(previewStem(q.stem))}…</div></div>
        </div>`;
      }).join('')}
    </div>` : ''}
  </div>`;

  $('#again').onclick = () => { state.pos = 0; for (const id of ids) delete state.answers[id]; persist(); renderQuiz(); };
  const rw = $('#redo-wrong');
  if (rw) rw.onclick = () => { state.queue = wrongIds.slice(); state.pos = 0; state.mode = 'wrong'; state.startTs = Date.now(); renderQuiz(); };
  $('#back').onclick = () => { state.queue = []; state.pos = 0; homeView(); };
  $$('.wrong-item .cut').forEach(el => renderMath(el));
  $$('.wrong-item').forEach(el => el.onclick = () => {
    const i = state.queue.indexOf(el.dataset.id);
    if (i >= 0) { state.pos = i; renderQuiz(); }
  });
  renderSidebar(); renderTopStats();
}

/* ---------------- 统计 ---------------- */
function statsView() {
  state.view = 'stats';
  const ids = allIds();
  const done = answeredCount(ids), ok = correctCount(ids);
  const rate = done ? Math.round(ok / done * 100) : 0;

  $('#crumbs').textContent = '学习统计';
  $('#view').innerHTML = `<div class="wrap">
    <div class="stat-grid">
      <div class="stat-box"><div class="k">总题量</div><div class="v">${ids.length}<small> 题</small></div></div>
      <div class="stat-box"><div class="k">已作答</div><div class="v">${done}<small> 题</small></div></div>
      <div class="stat-box"><div class="k">总体正确率</div><div class="v">${rate}<small>%</small></div></div>
    </div>

    ${state.chapters.map(ch => {
      const cids = chapIds(ch);
      const cd = answeredCount(cids), cc = correctCount(cids);
      const cp = cd ? Math.round(cc / cd * 100) : 0;
      return `<div class="panel">
        <h3>${esc(ch.title)}<span style="font-weight:400;color:var(--muted);margin-left:8px;font-size:11.5px">
          已练 ${cd}/${cids.length} · 正确率 ${cd ? cp + '%' : '—'}</span></h3>
        <table class="tbl">
          <thead><tr><th>小节</th><th>题量</th><th>已练</th><th>答对</th><th>正确率</th></tr></thead>
          <tbody>
          ${ch.sections.map(sec => {
            const sids = secIds(sec);
            const d = answeredCount(sids), c = correctCount(sids);
            const p = d ? Math.round(c / d * 100) : 0;
            return `<tr>
              <td>${esc(sec.badge)} ${esc(sec.title)}</td>
              <td class="num">${sids.length}</td>
              <td class="num">${d}</td>
              <td class="num">${c}</td>
              <td><div style="display:flex;align-items:center;gap:9px">
                <div class="bar"><i style="width:${p}%"></i></div>
                <span style="font-size:12px;color:var(--muted);width:34px">${d ? p + '%' : '—'}</span></div></td>
            </tr>`;
          }).join('')}
          </tbody>
        </table>
      </div>`;
    }).join('')}

    <div style="margin-top:18px;display:flex;gap:10px;justify-content:flex-end">
      <button class="btn" id="reset">清空学习记录</button>
      <button class="btn primary" id="go-home">返回首页</button>
    </div>
  </div>`;

  $('#go-home').onclick = () => homeView();
  $('#reset').onclick = () => {
    if (!confirm('将清空所有答题记录、错题与收藏，确定吗？')) return;
    state.answers = {}; state.wrong = []; state.fav = []; state.queue = []; state.pos = 0;
    persist(); statsView(); renderSidebar(); renderTopStats();
  };
  renderSidebar(); renderTopStats();
}

/* ---------------- 提示 ---------------- */
let toastTimer = null;
function toast(msg) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.style.cssText = 'position:fixed;left:50%;bottom:38px;transform:translateX(-50%);background:#1b1f2a;color:#fff;' +
      'padding:10px 20px;border-radius:10px;font-size:13px;z-index:99;opacity:0;transition:opacity .25s,transform .25s;pointer-events:none;box-shadow:0 8px 24px rgba(0,0,0,.2)';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.opacity = '1';
  el.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; el.style.transform = 'translateX(-50%) translateY(6px)'; }, 1800);
}

/* ---------------- 事件 ---------------- */
function bindGlobal() {
  const secList = $('#section-list');
  if (secList && !secList.dataset.bound) {
    secList.dataset.bound = '1';
    secList.addEventListener('click', e => {
      const tg = e.target.closest('[data-toggle]');
      if (tg) {
        const id = tg.dataset.toggle;
        if (state.open.has(id)) state.open.delete(id); else state.open.add(id);
        renderSidebar(); persist();
        return;
      }
      const item = e.target.closest('[data-sec]');
      if (item) goSection(item.dataset.sec);
    });
  }

  $$('.side-item.action').forEach(b => {
    b.onclick = () => {
      const a = b.dataset.act;
      if (a === 'stats') statsView();
      else if (a === 'all' || a === 'random' || a === 'wrong' || a === 'fav') startQueue(a);
    };
  });

  document.addEventListener('keydown', e => {
    if (state.view !== 'quiz') return;
    const q = state.index.get(state.queue[state.pos]);
    if (!q) return;
    const k = e.key.toUpperCase();
    let idx = -1;
    if ('1234'.includes(k)) idx = +k - 1;
    else if ('ABCD'.includes(k)) idx = LET.indexOf(k);
    if (idx >= 0 && !state.answers[q.id]) { e.preventDefault(); choose(q, idx); return; }
    if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); nextQ(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); if (state.pos > 0) { state.pos--; renderQuiz(); } }
    if (k === 'F') { e.preventDefault(); toggleFav(q.id); }
  });
}

/* ---------------- 启动 ---------------- */
async function boot() {
  const res = await fetch('bank.json');
  const data = await res.json();
  let n = 0;
  state.chapters = data.chapters.map(ch => ({
    ...ch,
    sections: ch.sections.map(sec => {
      n++;
      return { ...sec, id: 's' + n, chapterId: ch.id };
    })
  }));
  state.sections = state.chapters.flatMap(c => c.sections);
  state.sections.forEach(sec => sec.questions.forEach(q => {
    q.sectionId = sec.id; q.chapterId = sec.chapterId;
    state.index.set(q.id, q);
  }));
  if (!state.open.size) state.open.add(state.chapters[0].id);

  await restore();
  bindGlobal();
  window.APP = state;
  const qp = new URLSearchParams(location.search);
  const deep = qp.get('qid') && state.index.get(qp.get('qid'));
  if (deep) {
    const sec = state.sections.find(s => s.id === deep.sectionId);
    state.queue = sec ? secIds(sec) : [deep.id];
    state.mode = 'section'; state.secId = sec ? sec.id : null;
    state.pos = Math.max(0, state.queue.indexOf(deep.id));
    renderQuiz();
  } else if (qp.get('sec')) goSection(qp.get('sec'));
  else homeView();
  if (qp.get('pick') !== null && state.view === 'quiz') {
    const q = state.index.get(state.queue[state.pos]);
    if (q && !state.answers[q.id]) choose(q, Math.min(3, +qp.get('pick') || 0));
  }
  window.__booted = true;
}

boot();
