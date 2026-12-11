// Single-page UI. All data comes from the local API; nothing is hardcoded.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isUrl = (u) => /^https?:\/\/\S+$/i.test(String(u || '').trim());
const view = $('#view');

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}
let toastTimer;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 3200);
}
const link = (u, label) => (isUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(label || new URL(u).hostname.replace(/^www\./, ''))}</a>` : '<span class="muted">—</span>');
const badge = (text, kind) => `<span class="badge b-${kind}">${esc(text)}</span>`;
const trigKind = { Verified: 'ok', 'Single source': 'warn', Unverified: 'bad' };
const finKind = { Identified: 'ok', 'Aggregator only': 'warn', 'Founder only': 'warn', 'Unconfirmed role': 'warn', Unsourced: 'warn', 'Not found': 'bad' };
const fitKind = { in: 'ok', weak: 'warn', off: 'bad' };
const fitLabel = { in: 'Good fit', weak: 'Weak fit', off: 'Off-market' };
const outKind = { 'Not started': 'neutral', Drafted: 'info', Contacted: 'info', 'Follow-up due': 'warn', Replied: 'ok', 'Meeting booked': 'ok', 'Not a fit': 'neutral' };
const sevKind = { high: 'bad', medium: 'warn', low: 'neutral' };
const loading = () => (view.innerHTML = '<div class="loading">Loading…</div>');
const failed = (e) => { view.innerHTML = `<div class="banner bad"><strong>Something went wrong.</strong> ${esc(e.message)}<br><button class="btn sm" id="reload">Reload</button></div>`; $('#reload').onclick = () => location.reload(); };
const stageOf = (r) => { const s = String(r || ''); if (/pre-?series/i.test(s)) return 'Pre-Series A'; const m = s.match(/series ([a-z])/i); if (m) return m[1].toUpperCase() === 'A' ? 'Series A' : m[1].toUpperCase() === 'B' ? 'Series B' : 'Series C+'; if (/seed/i.test(s)) return 'Seed'; return 'Other / undisclosed'; };
const dateKey = (d) => { const m = String(d || '').match(/\d{4}-\d{2}(-\d{2})?/); return m ? (m[0].length === 7 ? m[0] + '-15' : m[0]) : ''; };
const trigText = (c) => [c.fundingRound, c.fundingAmount].filter(Boolean).join(' · ') || '—';
let META = null;
const meta = async () => (META ||= await api('/api/meta'));
const copy = async (text) => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy failed. Select the text and copy manually.', true); } };

/* ---------- Company form (add + edit) ---------- */
const FIELDS = [
  ['name', 'Company name', 'text'], ['website', 'Website', 'url'], ['industry', 'Industry', 'text'], ['hq', 'Headquarters', 'text'],
  ['fundingRound', 'Funding round', 'text'], ['fundingAmount', 'Funding amount', 'text'],
  ['fundingDate', 'Funding announcement date (YYYY-MM-DD or YYYY-MM)', 'text'], ['leadInvestor', 'Lead investor', 'text'],
  ['fundingSourceUrl', 'Funding source URL', 'url'], ['confirmationSourceUrl', 'Independent confirmation source URL (different website)', 'url'],
  ['expansion', 'Expansion activity', 'area', 'wide'], ['expansionHighlight', 'Expansion highlight (short phrase used in drafts)', 'text'],
  ['expansionTags', 'Expansion tags (comma separated: stores, outlets, offline, quick-commerce, manufacturing)', 'text'],
  ['expansionSourceUrl', 'Expansion source URL', 'url'], ['marketFit', 'Market fit', 'fit'],
  ['founder', 'Founder name(s)', 'text'], ['founderSourceUrl', 'Founder source URL', 'url'], ['financeName', 'CFO / finance head (leave blank if unknown)', 'text'],
  ['financeRole', 'Role and designation', 'text'], ['financeSourceUrl', 'Finance contact source URL', 'url'],
  ['linkedinUrl', 'LinkedIn URL (only if verified)', 'url'], ['whyNow', 'Why now?', 'area', 'wide'],
  ['relevance', 'Volopay relevance', 'area', 'wide'], ['channel', 'Recommended outreach channel', 'text'],
  ['fundingHistory', 'Funding history', 'area', 'wide'], ['notes', 'Notes', 'area', 'wide'],
  ['priority', 'Priority outreach target (keep exactly five)', 'prio'],
];
function formHtml(c = {}) {
  return `<div class="form-grid">${FIELDS.map(([k, label, type, wide]) => {
    let v = k === 'expansionTags' ? (c.expansionTags || []).join(', ') : (c[k] ?? '');
    if (k === 'financeName' && /^not found/i.test(v)) v = '';
    const id = `f_${k}`;
    let input;
    if (type === 'area') input = `<textarea id="${id}" name="${k}" rows="3">${esc(v)}</textarea>`;
    else if (type === 'fit') input = `<select id="${id}" name="${k}"><option value="">Auto (from expansion tags)</option>${['in', 'weak', 'off'].map((o) => `<option value="${o}" ${v === o ? 'selected' : ''}>${fitLabel[o]}</option>`).join('')}</select>`;
    else if (type === 'prio') input = `<select id="${id}" name="${k}"><option value="false" ${!c.priority ? 'selected' : ''}>No</option><option value="true" ${c.priority ? 'selected' : ''}>Yes</option></select>`;
    else input = `<input id="${id}" name="${k}" type="${type === 'url' ? 'url' : 'text'}" value="${esc(v)}" ${k === 'name' ? 'required' : ''}>`;
    return `<div class="field ${wide || ''}"><label for="${id}">${esc(label)}</label>${input}</div>`;
  }).join('')}</div>`;
}
function readForm(root) {
  const o = {};
  $$('[name]', root).forEach((el) => { o[el.name] = el.value; });
  return o;
}

/* ---------- Router ---------- */
const routes = { dashboard, discover, research, outreach, tracker, company };
async function render() {
  const [, name = 'dashboard', arg] = location.hash.replace(/^#/, '').split('/');
  const fn = routes[name] || dashboard;
  $$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.r === (name === 'company' ? 'discover' : name)));
  $('#crumb').textContent = ({ dashboard: 'Dashboard', discover: 'Company Discovery', research: 'Research Engine', outreach: 'Outreach', tracker: 'Lead Tracker', company: 'Company' })[name] || '';
  $('#sidebar').classList.remove('open');
  loading();
  try { await meta(); const sf = $('.side-foot'); if (sf && !sf.dataset.s) { sf.dataset.s = 1; sf.textContent += ` Storage: ${META.storage}.`; } await fn(arg); } catch (e) { failed(e); }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);
$('#menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));

/* ---------- Dashboard ---------- */
async function dashboard() {
  const m = await api('/api/metrics');
  const kpi = (n, l, h) => `<div class="card kpi"><div class="n">${n}</div><div class="l">${l}</div><div class="h">${h || ''}</div></div>`;
  const maxStatus = Math.max(1, ...Object.values(m.statusDistribution));
  view.innerHTML = `
  <div class="page-head"><div><h1>Dashboard</h1><p class="sub">Every number is computed from the stored research (${META.storage === 'file' ? 'data/db.json' : 'the database'}), seeded from data/targets.csv.</p></div>
    <div class="actions"><a class="btn" href="#/discover">View companies</a><a class="btn primary" href="#/research">Run research workflow</a></div></div>
  ${m.total === 0 ? `<div class="card empty"><strong>No companies yet</strong>Import a research CSV or add a company to get started.<br><br><a class="btn primary" href="#/research">Go to Research Engine</a></div>` : `
  <div class="grid kpis">
    ${kpi(m.total, 'Companies researched', `${m.outdated} outside date range`)}
    ${kpi(m.verifiedTriggers, 'Verified funding triggers', 'Two independent sources + date')}
    ${kpi(m.financeIdentified, 'Finance decision-maker identified', 'Sourced CFO / finance head')}
    ${kpi(m.readyForOutreach, 'Ready for outreach', `${m.readyToDraft} ready to draft`)}
    ${kpi(m.priorityTargets, 'Priority outreach targets', (m.priorityTargets === 5 ? '' : 'Expected exactly 5 · ') + `${m.candidatePool} candidates, ${m.watchlist} on watchlist`)}
    ${kpi(m.needsVerification, 'Need verification', 'Trigger or finance contact unconfirmed')}
    ${kpi(m.draftsGenerated, 'Outreach messages drafted', 'Not sent')}
    ${kpi(m.followUpsPending, 'Follow-ups pending', `${m.followUpsOverdue} overdue`)}
  </div>
  <div class="grid two">
    <div class="card"><h2>Lead status</h2>${Object.entries(m.statusDistribution).map(([k, v]) => `<div class="bar-row"><span>${esc(k)}</span><div class="bar"><i style="width:${(v / maxStatus) * 100}%"></i></div><b>${v}</b></div>`).join('')}</div>
    <div class="card"><h2>Research completeness <span class="muted small">avg ${m.completeness.average}%</span></h2>${m.completeness.byCompany.map((c) => `<div class="bar-row"><a href="#/company/${esc(c.id)}">${esc(c.name)}</a><div class="bar"><i style="width:${c.pct}%"></i></div><b>${c.pct}%</b></div>`).join('')}</div>
    <div class="card"><h2>Top opportunities</h2><ul class="list">${m.topOpportunities.map((o) => `<li><span><a href="#/company/${esc(o.id)}"><strong>${esc(o.name)}</strong></a><br><span class="muted small">Trigger: ${esc(o.trigger)} · Finance: ${esc(o.finance)}</span></span><span>${o.ready ? badge('Ready', 'ok') : ''} <strong>${o.score}</strong><span class="muted small">/100</span></span></li>`).join('')}</ul><p class="muted small">Score is transparent: see the breakdown on each company page.</p></div>
    <div class="card"><h2>Recent research activity</h2>${m.recentActivity.length ? `<ul class="list">${m.recentActivity.map((a) => `<li><span>${esc(a.text)}</span><span class="muted small">${esc(new Date(a.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }))}</span></li>`).join('')}</ul>` : '<div class="empty">No activity yet</div>'}</div>
  </div>`}`;
}

/* ---------- Discover ---------- */
const F = { pool: 'qualified', q: '', industry: '', stage: '', expansion: '', from: '', to: '', trig: '', fit: '' };
async function discover() {
  const list = await api('/api/companies');
  const industries = [...new Set(list.map((c) => c.industry).filter(Boolean))].sort();
  const stages = [...new Set(list.map((c) => stageOf(c.fundingRound)))].sort();
  const sel = (id, label, opts, val) => `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${opts.map(([v, t]) => `<option value="${esc(v)}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  view.innerHTML = `
  <div class="page-head"><div><h1>Company discovery</h1><p class="sub">Search, filter and add companies. Live web discovery is not built in; use the <a href="#/research">Research Engine</a> to generate a research prompt and import the results.</p></div>
    <div class="actions"><button class="btn" id="exp">Export CSV</button><a class="btn" href="#/research">Import research</a><button class="btn primary" id="add">Add company</button></div></div>
  <div class="filters">
    <input type="search" id="q" placeholder="Search by company name" value="${esc(F.q)}" aria-label="Search by company name">
    ${sel('industry', 'All industries', industries.map((i) => [i, i]), F.industry)}
    ${sel('stage', 'All funding stages', stages.map((s) => [s, s]), F.stage)}
    ${sel('expansion', 'Any expansion activity', [['stores', 'Stores'], ['outlets', 'Outlets'], ['offline', 'Offline retail'], ['quick-commerce', 'Quick commerce'], ['manufacturing', 'Manufacturing'], ['none', 'None confirmed']], F.expansion)}
    ${sel('trig', 'Any verification', [['Verified', 'Verified'], ['Single source', 'Single source'], ['Unverified', 'Unverified']], F.trig)}
    <select id="pool" aria-label="List"><option value="qualified" ${F.pool === 'qualified' ? 'selected' : ''}>Qualified list</option><option value="pool" ${F.pool === 'pool' ? 'selected' : ''}>Candidate pool</option><option value="watch" ${F.pool === 'watch' ? 'selected' : ''}>Watchlist</option><option value="all" ${F.pool === 'all' ? 'selected' : ''}>Everything</option></select>
    ${sel('fit', 'Any market fit', [['in', 'Good fit'], ['weak', 'Weak fit'], ['off', 'Off-market']], F.fit)}
    <label class="small" style="display:flex;gap:6px;align-items:center;margin:0">From <input type="date" id="from" value="${esc(F.from)}" style="width:auto"></label>
    <label class="small" style="display:flex;gap:6px;align-items:center;margin:0">To <input type="date" id="to" value="${esc(F.to)}" style="width:auto"></label>
    <button class="btn sm" id="clear">Clear</button>
  </div>
  <div id="results"></div>`;
  const draw = () => {
    const rows = list.filter((c) => {
      const rs = c.researchStatus;
      if (F.pool === 'qualified' && (rs === 'Candidate pool' || rs === 'Watchlist')) return false;
      if (F.pool === 'pool' && rs !== 'Candidate pool') return false;
      if (F.pool === 'watch' && rs !== 'Watchlist') return false;
      if (F.q && !c.name.toLowerCase().includes(F.q.toLowerCase())) return false;
      if (F.industry && c.industry !== F.industry) return false;
      if (F.stage && stageOf(c.fundingRound) !== F.stage) return false;
      if (F.expansion) { const t = c.expansionTags || []; if (F.expansion === 'none' ? t.length : !t.includes(F.expansion)) return false; }
      if (F.trig && c.audit.triggerStatus !== F.trig) return false;
      if (F.fit && c.audit.marketFit !== F.fit) return false;
      const d = dateKey(c.fundingDate);
      if ((F.from || F.to) && !d) return false;
      if (F.from && d < F.from) return false;
      if (F.to && d > F.to) return false;
      return true;
    });
    $('#results').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr><th>Company</th><th>Industry</th><th>Funding</th><th>Announced</th><th>Trigger</th><th>Finance contact</th><th>Market fit</th><th>Score</th></tr></thead><tbody>
      ${rows.map((c) => `<tr class="click" data-id="${esc(c.id)}"><td><a href="#/company/${esc(c.id)}"><strong>${esc(c.name)}</strong></a> ${c.priority ? badge('Priority', 'info') : ''}<br><span class="muted small">${esc(c.hq || '')}</span></td><td>${esc(c.industry)}</td><td>${esc(trigText(c))}</td><td>${esc(c.fundingDate || 'UNVERIFIED')}${c.audit.outdated ? '<br>' + badge('Outside date range', 'bad') : ''}</td><td>${badge(c.audit.triggerStatus, trigKind[c.audit.triggerStatus])}</td><td>${badge(c.audit.financeStatus, finKind[c.audit.financeStatus])}</td><td>${badge(fitLabel[c.audit.marketFit], fitKind[c.audit.marketFit])}</td><td><strong>${c.audit.score}</strong></td></tr>`).join('')}</tbody></table></div>
      <p class="muted small">${rows.length} of ${list.length} companies</p>`
      : `<div class="card empty"><strong>${list.length ? 'No companies match these filters' : 'No companies yet'}</strong>${list.length ? 'Try clearing a filter.' : 'Add a company or import a research CSV.'}</div>`;
    $$('#results tr.click').forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.tagName !== 'A') location.hash = '#/company/' + tr.dataset.id; }));
  };
  draw();
  const bind = (id, key) => $('#' + id).addEventListener(id === 'q' ? 'input' : 'change', (e) => { F[key] = e.target.value; draw(); });
  [['q', 'q'], ['pool', 'pool'], ['industry', 'industry'], ['stage', 'stage'], ['expansion', 'expansion'], ['trig', 'trig'], ['fit', 'fit'], ['from', 'from'], ['to', 'to']].forEach(([i, k]) => bind(i, k));
  $('#clear').addEventListener('click', () => { Object.keys(F).forEach((k) => (F[k] = k === 'pool' ? 'qualified' : '')); discover(); });
  $('#exp').addEventListener('click', () => (location.href = '/api/export/companies.csv'));
  $('#add').addEventListener('click', addModal);
}
function addModal() {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-bg"><form class="modal" id="addform"><h2>Add company</h2><p class="muted small">Only enter what you can source. Unknown finance contacts are saved as “NOT FOUND - verify on LinkedIn”. Verification status is computed from the source URLs you provide.</p>${formHtml()}<div class="actions"><button type="button" class="btn" id="cancel">Cancel</button><button class="btn primary">Save company</button></div></form></div>`;
  $('#cancel').onclick = () => (root.innerHTML = '');
  $('#addform').onsubmit = async (e) => {
    e.preventDefault();
    try { const c = await api('/api/companies', { method: 'POST', body: readForm(e.target) }); root.innerHTML = ''; toast('Company added'); location.hash = '#/company/' + c.id; }
    catch (err) { toast(err.message, true); }
  };
}

/* ---------- Company detail ---------- */
async function company(id) {
  const c = await api('/api/companies/' + encodeURIComponent(id));
  const a = c.audit;
  const fact = (k, v) => `<dt>${k}</dt><dd>${v || '<span class="muted">—</span>'}</dd>`;
  const missingTxt = (v) => (!v || /^not found/i.test(v) ? '<span class="muted">NOT FOUND - verify on LinkedIn</span>' : esc(v));
  view.innerHTML = `
  <p class="small"><a href="#/discover">← Companies</a></p>
  <div class="page-head"><div><h1>${esc(c.name)}</h1><p class="sub">${esc(c.industry || 'Industry not recorded')}${c.hq ? ' · ' + esc(c.hq) : ''}</p>
    <div class="actions">${badge('Trigger: ' + a.triggerStatus, trigKind[a.triggerStatus])}${badge('Finance: ' + a.financeStatus, finKind[a.financeStatus])}${badge(fitLabel[a.marketFit], fitKind[a.marketFit])}${a.outdated ? badge('Outside date range', 'bad') : ''}${c.priority ? badge('Priority target', 'info') : ''}${c.researchStatus === 'Candidate pool' ? badge('Candidate pool', 'warn') : ''}${c.researchStatus === 'Watchlist' ? badge('Watchlist: no recent trigger', 'warn') : ''}</div></div>
    <div class="actions"><a class="btn" href="#/outreach/${esc(c.id)}">Draft outreach</a><button class="btn" id="edit">Edit research</button><button class="btn danger" id="del">Delete</button></div></div>
  <div class="grid detail" id="body">
    <div class="grid">
      <div class="card"><h2>Company overview</h2><dl class="facts">${fact('Website', c.website ? link(c.website, c.website) : '')}${fact('Industry', esc(c.industry))}${fact('Headquarters', esc(c.hq))}${fact('Founder(s)', esc(c.founder))}${fact('Research status', esc(c.researchStatus))}</dl></div>
      <div class="card"><h2>Funding</h2><dl class="facts">${fact('Round', esc(c.fundingRound))}${fact('Amount', esc(c.fundingAmount))}${fact('Lead investor', esc(c.leadInvestor))}${fact('Announced', esc(c.fundingDate || 'UNVERIFIED') + (a.ageDays != null ? ` <span class="muted small">(${a.ageDays} days ago)</span>` : ''))}${fact('Funding history', esc(c.fundingHistory) || '<span class="muted">Not recorded</span>')}</dl></div>
      <div class="card"><h2>Expansion signals</h2><dl class="facts">${fact('Activity', esc(c.expansion))}${fact('Tags', (c.expansionTags || []).map((t) => badge(t, 'info')).join(' '))}${fact('Source', link(c.expansionSourceUrl))}</dl></div>
      <div class="card"><h2>Decision-maker</h2><dl class="facts">${fact('CFO / finance head', missingTxt(c.financeName))}${fact('Role', esc(c.financeRole) || esc(c.targetRole ? 'Target: ' + c.targetRole : ''))}${fact('Source', link(c.financeSourceUrl))}${fact('LinkedIn', link(c.linkedinUrl, 'Profile'))}${fact('Founder (not a CFO)', esc(c.founder) + (c.founderSourceUrl ? ' · ' + link(c.founderSourceUrl, 'source') : ''))}</dl>${a.financeStatus !== 'Identified' ? '<p class="banner warn small">No sourced finance decision-maker. Find them on LinkedIn and add the name, role and source URL before outreach.</p>' : ''}</div>
      <div class="card"><h2>Why now</h2><p>${esc(c.whyNow) || '<span class="muted">Not recorded</span>'}</p>
        <h3>Potential financial pain points <span class="badge b-neutral">Hypothesis, not verified</span></h3>${(c.painPoints ? [c.painPoints] : c.hypotheses).map((h) => `<div class="hyp">${esc(h)}</div>`).join('')}
        <h3 style="margin-top:14px">Why Volopay could be relevant</h3><p>${esc(c.relevance) || '<span class="muted">Hypothesis: finance needs card limits, approvals and vendor-payment visibility as spend spreads across more people and locations.</span>'}</p>
        <h3>Suggested outreach strategy</h3><p>${esc(c.strategy || c.suggestedStrategy)}</p><p class="muted small">Recommended channel: ${esc(c.channel || '—')}</p></div>
      <div class="card"><h2>Notes</h2><p>${esc(c.notes) || '<span class="muted">None</span>'}</p></div>
    </div>
    <div class="grid">
      <div class="card"><h2>Source links</h2><ul class="list"><li><span>Funding source</span>${link(c.fundingSourceUrl)}</li><li><span>Independent confirmation</span>${link(c.confirmationSourceUrl)}</li><li><span>Expansion source</span>${link(c.expansionSourceUrl)}</li><li><span>Finance contact source</span>${link(c.financeSourceUrl)}</li></ul></div>
      <div class="card"><h2>Verification audit</h2>${a.flags.length ? `<ul class="flags">${a.flags.map((f) => `<li>${badge(f.severity, sevKind[f.severity])}<span>${esc(f.msg)}</span></li>`).join('')}</ul>` : '<p class="muted">No issues found.</p>'}<p class="muted small">Status is computed from sources: two independent websites plus a confirmed date = Verified.</p></div>
      <div class="card"><h2>Opportunity score <span class="muted">${a.score}/100</span></h2><ul class="list">${a.breakdown.map((b) => `<li><span>${esc(b.label)}</span><strong>${b.points}</strong></li>`).join('')}</ul>${a.outdated ? '<p class="muted small">−10 for being outside the date range.</p>' : ''}</div>
      <div class="card"><h2>Completeness <span class="muted">${a.completeness}%</span></h2>${a.missing.length ? `<p class="small muted">Missing: ${a.missing.map(esc).join(', ')}</p>` : '<p class="muted">All fields filled.</p>'}</div>
    </div>
  </div>`;
  $('#del').onclick = async () => { if (!confirm(`Delete ${c.name}? This cannot be undone.`)) return; try { await api('/api/companies/' + c.id, { method: 'DELETE' }); toast('Deleted'); location.hash = '#/discover'; } catch (e) { toast(e.message, true); } };
  $('#edit').onclick = () => {
    $('#body').outerHTML = `<form class="card" id="editform"><h2>Edit research</h2>${formHtml(c)}<div class="field"><label for="rs">Research status</label><select id="rs" name="researchStatus">${(await_meta.researchStatuses).map((s) => `<option ${s === c.researchStatus ? 'selected' : ''}>${s}</option>`).join('')}</select></div><div class="actions"><button type="button" class="btn" id="cx">Cancel</button><button class="btn primary">Save changes</button></div></form>`;
    $('#cx').onclick = () => company(id);
    $('#editform').onsubmit = async (e) => { e.preventDefault(); try { await api('/api/companies/' + c.id, { method: 'PUT', body: readForm(e.target) }); toast('Saved'); company(id); } catch (err) { toast(err.message, true); } };
  };
}
const await_meta = new Proxy({}, { get: (_, k) => (META && META[k]) || [] });

/* ---------- Outreach ---------- */
const DRAFT_LABEL = { firstEmail: 'First-touch email', liConnect: 'LinkedIn connection message', liFollowup: 'LinkedIn follow-up', followupEmail: 'Five-day follow-up email' };
async function outreach(id) {
  const [list, objections] = await Promise.all([api('/api/companies'), api('/api/objections')]);
  if (!list.length) { view.innerHTML = '<div class="card empty"><strong>No companies to draft for</strong><a class="btn primary" href="#/discover">Add a company</a></div>'; return; }
  const cur = list.find((c) => c.id === id) || list.find((c) => c.audit.draftable) || list[0];
  const c = await api('/api/companies/' + cur.id);
  const draftWarn = (c.audit.draftable ? [] : ['Trigger is not verified, is outdated or is off-market. Do not send until fixed.']).concat(
    /^not found/i.test(c.financeName || 'not found') && !c.contactName ? ['No verified finance contact. Replace [Name] after finding the right person on LinkedIn.'] : [],
    c.expansionHighlight ? [] : ['No sourced expansion detail, so drafts only reference the funding round.']);
  view.innerHTML = `
  <div class="page-head"><div><h1>Outreach</h1><p class="sub">Drafts are built only from fields on the company page. Edit freely. Nothing is sent from this tool.</p></div></div>
  <div class="split">
    <div class="card"><h3>Companies</h3><ul class="pick">${list.map((x) => `<li><a href="#/outreach/${esc(x.id)}" class="${x.id === c.id ? 'on' : ''}"><span>${esc(x.name)}</span>${x.audit.draftable ? badge('Verified', 'ok') : badge('Check', 'warn')}</a></li>`).join('')}</ul></div>
    <div>
      <div class="card" style="margin-bottom:14px"><div class="page-head"><div><h2>${esc(c.name)}</h2><span class="muted small">${esc(trigText(c))} · ${esc(c.fundingDate || 'date UNVERIFIED')} · Outreach: ${esc(c.outreachStatus)}</span></div>
        <div class="actions"><button class="btn" id="genall">Generate all drafts</button><button class="btn primary" id="save">Save drafts</button></div></div>
        ${draftWarn.map((w) => `<div class="banner warn small">${esc(w)}</div>`).join('')}
        <div class="actions"><label class="small" style="margin:0">Status</label><select id="ostat" style="width:auto">${await_meta.outreachStatuses.map((s) => `<option ${s === c.outreachStatus ? 'selected' : ''}>${s}</option>`).join('')}</select><span class="muted small">Set to “Contacted” after you send a message yourself; a day-5 follow-up date is added.</span></div></div>
      ${Object.keys(DRAFT_LABEL).map((k) => `<div class="card draft-card"><div class="head"><h2 style="margin:0">${DRAFT_LABEL[k]}</h2><div class="actions"><span class="muted small" data-count="${k}"></span><button class="btn sm" data-regen="${k}">Regenerate</button><button class="btn sm" data-copy="${k}">Copy</button></div></div><textarea data-draft="${k}" rows="${k === 'liConnect' ? 4 : 9}" aria-label="${DRAFT_LABEL[k]}">${esc(c.drafts[k])}</textarea></div>`).join('')}
    </div>
  </div>
  <div class="card" style="margin-top:16px"><h2>Objection replies</h2>${objections.length ? objections.map((o) => `<h3>${esc(o.title)}</h3><p>${esc(o.reply)}</p><button class="btn sm" data-copytext="${esc(o.reply)}">Copy reply</button>`).join('') : '<p class="muted">No objection replies stored. Add one to OUTREACH.md under “## Task 3”.</p>'}</div>`;
  const counts = () => $$('[data-draft]').forEach((t) => { const n = $(`[data-count="${t.dataset.draft}"]`); if (n) n.textContent = t.value.length + (t.dataset.draft === 'liConnect' ? '/300' : '') + ' chars'; });
  counts(); $$('[data-draft]').forEach((t) => t.addEventListener('input', counts));
  const collect = () => Object.fromEntries($$('[data-draft]').map((t) => [t.dataset.draft, t.value]));
  $('#save').onclick = async () => { try { await api('/api/companies/' + c.id, { method: 'PUT', body: { drafts: collect() } }); toast('Drafts saved'); } catch (e) { toast(e.message, true); } };
  $('#genall').onclick = async () => { if ($$('[data-draft]').some((t) => t.value.trim()) && !confirm('Replace the current drafts for this company with freshly generated ones?')) return; try { await api(`/api/companies/${c.id}/drafts`, { method: 'POST', body: {} }); toast('Drafts generated'); outreach(c.id); } catch (e) { toast(e.message, true); } };
  $$('[data-regen]').forEach((b) => (b.onclick = async () => { try { const r = await api(`/api/companies/${c.id}/drafts`, { method: 'POST', body: { kinds: [b.dataset.regen] } }); $(`[data-draft="${b.dataset.regen}"]`).value = r.company.drafts[b.dataset.regen]; counts(); toast('Regenerated'); } catch (e) { toast(e.message, true); } }));
  $$('[data-copy]').forEach((b) => (b.onclick = () => copy($(`[data-draft="${b.dataset.copy}"]`).value)));
  $$('[data-copytext]').forEach((b) => (b.onclick = () => copy(b.dataset.copytext)));
  $('#ostat').onchange = async (e) => { try { await api('/api/companies/' + c.id, { method: 'PUT', body: { outreachStatus: e.target.value } }); toast('Status updated'); } catch (err) { toast(err.message, true); } };
}

/* ---------- Lead tracker ---------- */
const T = { q: '', ostat: '', rstat: '', trig: '', key: 'name', dir: 1 };
async function tracker() {
  const [list, m] = await Promise.all([api('/api/companies'), meta()]);
  const cols = [['name', 'Company'], ['contactName', 'Contact person'], ['contactDesignation', 'Designation'], ['trigger', 'Funding trigger'], ['trig', 'Verification'], ['researchStatus', 'Research status'], ['outreachStatus', 'Outreach status'], ['lastContacted', 'Last contacted'], ['followUpDate', 'Follow-up date'], ['notes', 'Notes']];
  const val = (c, k) => (k === 'trigger' ? dateKey(c.fundingDate) : k === 'trig' ? c.audit.triggerStatus : c[k] || '');
  view.innerHTML = `
  <div class="page-head"><div><h1>Lead tracker</h1><p class="sub">Edits save automatically and persist across refreshes.</p></div><div class="actions"><a class="btn" href="/api/export/leads.csv" download>Export CSV</a></div></div>
  <div class="filters"><input type="search" id="tq" placeholder="Search company, contact or notes" value="${esc(T.q)}" aria-label="Search leads">
    <select id="to"><option value="">All outreach statuses</option>${m.outreachStatuses.map((s) => `<option ${T.ostat === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <select id="tr"><option value="">All research statuses</option>${m.researchStatuses.map((s) => `<option ${T.rstat === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
    <select id="tv"><option value="">All verification</option>${['Verified', 'Single source', 'Unverified'].map((s) => `<option ${T.trig === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
  <div id="tbl"></div>`;
  const draw = () => {
    let rows = list.filter((c) => (!T.q || [c.name, c.contactName, c.notes].join(' ').toLowerCase().includes(T.q.toLowerCase())) && (!T.ostat || c.outreachStatus === T.ostat) && (!T.rstat || c.researchStatus === T.rstat) && (!T.trig || c.audit.triggerStatus === T.trig));
    rows.sort((a, b) => String(val(a, T.key)).localeCompare(String(val(b, T.key)), undefined, { sensitivity: 'base' }) * T.dir);
    const sel = (c, f, opts) => `<select data-id="${esc(c.id)}" data-f="${f}">${opts.map((s) => `<option ${s === c[f] ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
    $('#tbl').innerHTML = rows.length ? `<div class="table-wrap"><table><thead><tr>${cols.map(([k, l]) => `<th class="sortable" data-k="${k}" aria-sort="${T.key === k ? (T.dir > 0 ? 'ascending' : 'descending') : 'none'}">${l}${T.key === k ? (T.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((c) => `<tr><td><a href="#/company/${esc(c.id)}"><strong>${esc(c.name)}</strong></a></td>
      <td><input data-id="${esc(c.id)}" data-f="contactName" value="${esc(c.contactName)}" aria-label="Contact person for ${esc(c.name)}"></td>
      <td><input data-id="${esc(c.id)}" data-f="contactDesignation" value="${esc(c.contactDesignation)}" aria-label="Designation"></td>
      <td>${esc(trigText(c))}<br><span class="muted small">${esc(c.fundingDate || 'UNVERIFIED')}</span></td>
      <td>${badge(c.audit.triggerStatus, trigKind[c.audit.triggerStatus])}</td>
      <td>${sel(c, 'researchStatus', m.researchStatuses)}</td><td>${sel(c, 'outreachStatus', m.outreachStatuses)}</td>
      <td><input type="date" data-id="${esc(c.id)}" data-f="lastContacted" value="${esc(c.lastContacted)}" aria-label="Last contacted"></td>
      <td><input type="date" data-id="${esc(c.id)}" data-f="followUpDate" value="${esc(c.followUpDate)}" aria-label="Follow-up date"></td>
      <td class="notes"><input data-id="${esc(c.id)}" data-f="notes" value="${esc(c.notes)}" aria-label="Notes"></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="card empty"><strong>No leads match</strong>Clear a filter to see all companies.</div>';
    $$('th.sortable').forEach((th) => (th.onclick = () => { T.dir = T.key === th.dataset.k ? -T.dir : 1; T.key = th.dataset.k; draw(); }));
    $$('#tbl [data-f]').forEach((el) => el.addEventListener('change', async () => {
      try {
        const upd = await api('/api/companies/' + el.dataset.id, { method: 'PUT', body: { [el.dataset.f]: el.value } });
        const i = list.findIndex((x) => x.id === upd.id); list[i] = upd; toast('Saved');
        if (el.dataset.f === 'outreachStatus') draw();
      } catch (e) { toast(e.message, true); }
    }));
  };
  draw();
  [['tq', 'q', 'input'], ['to', 'ostat', 'change'], ['tr', 'rstat', 'change'], ['tv', 'trig', 'change']].forEach(([i, k, ev]) => $('#' + i).addEventListener(ev, (e) => { T[k] = e.target.value; draw(); }));
}

/* ---------- Research engine ---------- */
async function research() {
  const [cfg, p] = await Promise.all([api('/api/config'), api('/api/research/prompt')]);
  const stagesAll = ['Seed', 'Pre-Series A', 'Series A', 'Series B', 'Series C'];
  const lines = (a) => esc((a || []).join('\n'));
  view.innerHTML = `
  <div class="page-head"><div><h1>Research engine</h1><p class="sub">Change the market, stages or dates here and the prompt updates. No code edits needed to rerun next month.</p></div></div>
  <div class="banner warn"><strong>Live research is not built into this app.</strong> It would need a paid search or model API key, which has not been configured. Instead: generate the prompt below, run it in Claude (Claude Code or Claude.ai with web search), then import the CSV it returns. Every imported row is audited and nothing is marked verified without sources.</div>
  <div class="tabs"><button class="on" data-tab="cfg">1. Configure</button><button data-tab="prompt">2. Research prompt</button><button data-tab="import">3. Import results</button></div>
  <section data-pane="cfg"><form class="card" id="cfgform"><div class="form-grid">
    <div class="field wide"><label for="marketName">Market name</label><input id="marketName" value="${esc(cfg.marketName)}"></div>
    <div class="field wide"><label for="description">Market description</label><textarea id="description" rows="2">${esc(cfg.description)}</textarea></div>
    <div class="field"><label for="geography">Geography</label><input id="geography" value="${esc(cfg.geography)}"></div>
    <div class="field"><label for="industries">Industries (one per line)</label><textarea id="industries" rows="4">${lines(cfg.industries)}</textarea></div>
    <div class="field wide"><label>Funding stages</label><div class="checks">${stagesAll.map((s) => `<label><input type="checkbox" name="stage" value="${s}" ${cfg.stages.includes(s) ? 'checked' : ''}>${s}</label>`).join('')}</div></div>
    <div class="field"><label for="dateStart">Announcement window: start</label><input type="date" id="dateStart" value="${esc(cfg.dateStart)}"></div>
    <div class="field"><label for="dateEnd">Announcement window: end</label><input type="date" id="dateEnd" value="${esc(cfg.dateEnd)}"></div>
    <div class="field"><label for="minCompanies">Minimum companies</label><input type="number" min="1" id="minCompanies" value="${cfg.minCompanies}"></div>
    <div class="field"><label for="maxCompanies">Maximum companies</label><input type="number" min="1" id="maxCompanies" value="${cfg.maxCompanies}"></div>
    <div class="field"><label for="expansionSignals">Expansion signals (one per line)</label><textarea id="expansionSignals" rows="4">${lines(cfg.expansionSignals)}</textarea></div>
    <div class="field"><label for="financeRoles">Finance roles to find (one per line)</label><textarea id="financeRoles" rows="4">${lines(cfg.financeRoles)}</textarea></div>
    <div class="field wide"><label for="verificationRules">Verification rules (one per line)</label><textarea id="verificationRules" rows="7">${lines(cfg.verificationRules)}</textarea></div>
    <div class="field wide"><label class="checks"><input type="checkbox" id="requireTwoSources" ${cfg.requireTwoSources ? 'checked' : ''}> Require two independent sources for “Verified”</label></div>
    <div class="field wide"><label for="extraInstructions">Extra instructions</label><textarea id="extraInstructions" rows="3">${esc(cfg.extraInstructions)}</textarea></div>
  </div><div class="actions"><button class="btn primary">Save configuration</button></div></form>
  <p class="muted small">The date window also drives the “outside date range” audit on every company.</p></section>
  <section data-pane="prompt" hidden><div class="card"><div class="page-head"><h2>Generated research prompt</h2><div class="actions"><button class="btn" id="cp">Copy prompt</button><a class="btn" href="/api/research/prompt.md" download>Download .md</a>${META.canWriteFiles ? '<button class="btn" id="sp">Save to prompts/generated-research.md</button>' : ''}</div></div><pre class="prompt" id="promptText">${esc(p.prompt)}</pre>
    <p class="muted small">Paste into Claude, or run <code>claude</code> in this folder and paste it. Save the CSV it returns, then import on the next tab.</p></div></section>
  <section data-pane="import" hidden><div class="card"><h2>Import research CSV</h2><p class="muted small">Accepts the columns in the template or the original data/targets.csv format. Existing companies keep their current values; only blank fields are filled and differences are logged in notes.</p>
    <div class="actions" style="margin-bottom:10px"><a class="btn sm" href="/api/export/template.csv" download>Download CSV template</a><input type="file" id="csvfile" accept=".csv,text/csv" style="width:auto"></div>
    <textarea id="csvtext" rows="9" placeholder="Paste CSV here…" aria-label="CSV text"></textarea>
    <div class="actions" style="margin-top:10px"><button class="btn primary" id="imp">Import and audit</button></div><div id="impres"></div></div></section>`;
  $$('.tabs button').forEach((b) => (b.onclick = () => { $$('.tabs button').forEach((x) => x.classList.toggle('on', x === b)); $$('[data-pane]').forEach((s) => (s.hidden = s.dataset.pane !== b.dataset.tab)); }));
  const lines2 = (id) => $('#' + id).value.split('\n').map((s) => s.trim()).filter(Boolean);
  $('#cfgform').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/api/config', { method: 'PUT', body: { marketName: $('#marketName').value, description: $('#description').value, geography: $('#geography').value, industries: lines2('industries'), stages: $$('[name=stage]:checked').map((x) => x.value), dateStart: $('#dateStart').value, dateEnd: $('#dateEnd').value, minCompanies: $('#minCompanies').value, maxCompanies: $('#maxCompanies').value, expansionSignals: lines2('expansionSignals'), financeRoles: lines2('financeRoles'), verificationRules: lines2('verificationRules'), requireTwoSources: $('#requireTwoSources').checked, extraInstructions: $('#extraInstructions').value } });
      const np = await api('/api/research/prompt'); $('#promptText').textContent = np.prompt; toast('Configuration saved; prompt updated');
    } catch (err) { toast(err.message, true); }
  };
  $('#cp').onclick = () => copy($('#promptText').textContent);
  if ($('#sp')) $('#sp').onclick = async () => { try { const r = await api('/api/research/prompt/save', { method: 'POST', body: {} }); toast('Saved to ' + r.path); } catch (e) { toast(e.message, true); } };
  $('#csvfile').onchange = async (e) => { const f = e.target.files[0]; if (f) $('#csvtext').value = await f.text(); };
  $('#imp').onclick = async () => {
    const csv = $('#csvtext').value.trim(); if (!csv) return toast('Paste or choose a CSV first', true);
    try {
      const r = await api('/api/research/import', { method: 'POST', body: { csv } });
      $('#impres').innerHTML = `<div class="banner"><strong>${r.added} added, ${r.updated} merged.</strong> New rows are marked “Needs verification”. ${r.changed.filter((x) => x.conflicts.length).map((x) => `<br>${esc(x.name)}: kept existing values for ${esc(x.conflicts.join(', '))}`).join('')}${r.skipped ? `<br>${r.skipped} row(s) skipped.` : ''}${r.warnings.length ? `<br><strong>Values dropped:</strong><br>${r.warnings.map(esc).join('<br>')}` : ''}<br><a href="#/discover">Review companies →</a></div>`;
      toast('Import complete');
    } catch (e) { $('#impres').innerHTML = `<div class="banner bad">${esc(e.message)}</div>`; }
  };
}

if (!location.hash) location.hash = '#/dashboard'; else render();
