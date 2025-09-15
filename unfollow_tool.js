// Twitter Smart Unfollow - content script for the Following tab
(function () {
  if (!(location.host.includes('twitter.com') || location.host.includes('x.com'))) return;
  const isFollowingPage = /\/following$/.test(location.pathname);
  if (!isFollowingPage) return;

  class TwitterSmartUnfollow {
    constructor() {
      this.BATCH_SIZE = 20;
      this.queue = [];
      this.processed = new Set();
      this.requests = []; // {req, res}
      this.categoryMap = new Map(); // cat -> [{handle, name, bio}]
      this.handleToCell = new Map();
      this.selected = new Set();
      this.init();
    }

    init() {
      this.observe();
      this.scan();
      console.log('CondomX: Smart Unfollow initialized');
    }

    observe() {
      const mo = new MutationObserver((mutations) => {
        let found = false;
        for (const m of mutations) {
          for (const n of m.addedNodes) {
            if (n.nodeType === 1 && (n.matches?.('[data-testid="UserCell"]') || n.querySelector?.('[data-testid="UserCell"]'))) {
              found = true; break;
            }
          }
          if (found) break;
        }
        if (found) setTimeout(() => this.scan(), 300);
      });
      mo.observe(document.body, { subtree: true, childList: true });
      window.addEventListener('scroll', this.debounce(() => this.scan(), 300), { passive: true });
    }

    debounce(fn, wait) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), wait); }; }

    scan() {
      const cells = document.querySelectorAll('[data-testid="UserCell"]');
      cells.forEach(cell => {
        const profile = this.extractProfile(cell);
        if (!profile) return;
        if (this.processed.has(profile.handle)) return;
        this.processed.add(profile.handle);
        this.handleToCell.set(profile.handle, cell);
        this.queue.push(profile);
        this.appendProcessed(profile);
      });
      this.updateCounts();
    }

    extractProfile(cell) {
      // handle
      let handle = null;
      const spans = Array.from(cell.querySelectorAll('span'));
      for (const s of spans) {
        const t = (s.textContent || '').trim();
        if (t.startsWith('@') && t.length > 1) { handle = t.slice(1); break; }
      }
      if (!handle) {
        const a = cell.querySelector('a[href^="/"]:not([href*="/status/"])');
        if (a) {
          const m = a.getAttribute('href').match(/^\/([^/]+)/);
          if (m) handle = m[1];
        }
      }
      if (!handle) return null;
      // name
      let name = '';
      const nameEl = cell.querySelector('[data-testid="User-Name"] span') || spans.find(s => !s.textContent.includes('@'));
      if (nameEl) name = nameEl.textContent.trim();
      // bio
      const bioEl = cell.querySelector('[data-testid="UserDescription"]');
      const bio = bioEl ? bioEl.innerText.trim() : '';
      return { id: handle, handle, name, bio };
    }

    async processQueue() {
      if (this.queue.length === 0) return;
      const batch = this.queue.splice(0, this.BATCH_SIZE);
      const req = { users: batch, platform: 'twitter' };
      this.appendRequest(req);
      // try {
      //   const res = await fetch(`${this.API_BASE}/categorize-users`, {
      //     method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req)
      //   });
      //   const data = await res.json();
      //   this.appendResponse(data);
      //   this.ingestCategories(batch, data.results || []);
      // } catch (e) {
      //   console.error('CondomX: categorize-users error', e);
      // }
    }

    appendProcessed(p) {
      const list = document.getElementById('cxu-processed-list');
      if (!list) return;
      const li = document.createElement('li');
      li.textContent = `${p.name || p.handle} (@${p.handle})`;
      list.appendChild(li);
    }

    appendRequest(req) {
      const cont = document.getElementById('cxu-requests');
      if (!cont) return;
      const pre = document.createElement('pre');
      pre.className = 'cxu-pre';
      pre.textContent = JSON.stringify(req, null, 2);
      cont.appendChild(pre);
      cont.scrollTop = cont.scrollHeight;
    }

    appendResponse(res) {
      const cont = document.getElementById('cxu-requests');
      if (!cont) return;
      const pre = document.createElement('pre');
      pre.className = 'cxu-pre cxu-pre-res';
      pre.textContent = JSON.stringify(res, null, 2);
      cont.appendChild(pre);
      cont.scrollTop = cont.scrollHeight;
    }

    renderCategories() {
      const root = document.getElementById('cxu-categories');
      if (!root) return;
      root.innerHTML = '';
      const cats = Array.from(this.categoryMap.keys()).sort();
      cats.forEach(cat => {
        const items = this.categoryMap.get(cat) || [];
        const wrap = document.createElement('details');
        wrap.open = false;
        wrap.className = 'cxu-cat';
        const sum = document.createElement('summary');
        sum.innerHTML = `${cat} <span class="cxu-chip">${items.length}</span> <button class="cxu-mini" data-cat="${cat}" data-act="all">Select</button> <button class="cxu-mini" data-cat="${cat}" data-act="none">Clear</button>`;
        wrap.appendChild(sum);
        const ul = document.createElement('ul');
        ul.className = 'cxu-list';
        items.forEach(p => {
          const li = document.createElement('li');
          li.innerHTML = `
            <label>
              <input type="checkbox" class="cxu-select" data-handle="${p.handle}">
              <span>${(p.name || p.handle)} (@${p.handle})</span>
            </label>`;
          ul.appendChild(li);
        });
        wrap.appendChild(ul);
        root.appendChild(wrap);
      });
      // Bind events
      root.querySelectorAll('.cxu-select').forEach(cb => {
        cb.addEventListener('change', (e) => {
          const h = e.target.getAttribute('data-handle');
          if (e.target.checked) this.selected.add(h); else this.selected.delete(h);
          this.updateSelectedCount();
        });
      });
      root.querySelectorAll('button.cxu-mini[data-act="all"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const details = btn.closest('details');
          details.open = true;
          details.querySelectorAll('input.cxu-select').forEach(cb => { cb.checked = true; this.selected.add(cb.getAttribute('data-handle')); });
          this.updateSelectedCount();
        });
      });
      root.querySelectorAll('button.cxu-mini[data-act="none"]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const details = btn.closest('details');
          details.querySelectorAll('input.cxu-select').forEach(cb => { cb.checked = false; this.selected.delete(cb.getAttribute('data-handle')); });
          this.updateSelectedCount();
        });
      });
    }

    updateCounts() {
      const pc = document.getElementById('cxu-processed-count');
      const cc = document.getElementById('cxu-cats-count');
      if (pc) pc.textContent = this.processed.size.toString();
      if (cc) cc.textContent = this.categoryMap.size.toString();
      this.updateSelectedCount();
    }

    updateSelectedCount() {
      const btn = document.getElementById('cxu-unfollow');
      if (!btn) return;
      const n = this.selected.size;
      btn.textContent = n > 0 ? `Unfollow Selected (${n})` : 'Unfollow Selected';
    }

    async unfollowSelected() {
      const handles = Array.from(this.selected);
      if (handles.length === 0) {
        alert('Select at least one profile to unfollow.');
        return;
      }
      for (const h of handles) {
        try {
          await this.unfollowHandle(h);
          // unselect after success
          this.selected.delete(h);
          const cb = document.querySelector(`input.cxu-select[data-handle="${CSS.escape(h)}"]`);
          if (cb) cb.checked = false;
          this.updateSelectedCount();
        } catch (e) {
          console.warn('Failed to unfollow', h, e);
        }
        // small delay to avoid rate limits / modal overlapping
        await this.sleep(700);
      }
    }

    async unfollowHandle(handle) {
      let cell = this.handleToCell.get(handle);
      if (!cell) {
        // try to find on the page
        cell = Array.from(document.querySelectorAll('[data-testid="UserCell"]')).find(c => c.innerText.includes(`@${handle}`));
        if (!cell) throw new Error('Profile cell not found in DOM');
      }
      // Click the Following button inside the cell
      const btn = this.findFollowingButton(cell);
      if (!btn) throw new Error('Following button not found');
      btn.click();
      // Wait for confirmation sheet and click Unfollow
      const confirmBtn = await this.waitFor(() => document.querySelector('[data-testid="confirmationSheetConfirm"]'), 2000);
      if (confirmBtn) {
        confirmBtn.click();
      } else {
        // fallback: find any button text exactly 'Unfollow'
        const alt = Array.from(document.querySelectorAll('div[role="button"],button')).find(b => (b.textContent || '').trim().toLowerCase() === 'unfollow');
        if (alt) alt.click();
      }
      // Wait until button turns into Follow
      await this.waitFor(() => {
        const b = this.findFollowingButton(cell);
        return b && /follow$/i.test((b.textContent || '').trim());
      }, 2500);
    }

    findFollowingButton(scope) {
      const buttons = Array.from(scope.querySelectorAll('div[role="button"],button'));
      // prefer visible buttons
      const visible = buttons.filter(b => !!(b.offsetWidth || b.offsetHeight || b.getClientRects().length));
      return visible.find(b => /following/i.test((b.textContent || '').trim())) ||
             visible.find(b => /unfollow/i.test((b.textContent || '').trim())) ||
             buttons.find(b => /following/i.test((b.textContent || '').trim()));
    }

    waitFor(checkFn, timeout = 3000, interval = 100) {
      const start = Date.now();
      return new Promise(resolve => {
        const tick = () => {
          const el = checkFn();
          if (el) return resolve(el);
          if (Date.now() - start >= timeout) return resolve(null);
          setTimeout(tick, interval);
        };
        tick();
      });
    }

    sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  }

  // Initialize
  try {
    window.__condomxUnfollow = new TwitterSmartUnfollow();
  } catch (e) {
    console.error('CondomX: failed to init Smart Unfollow', e);
  }
})();

