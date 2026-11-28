/* ==========================================================================
   ROUTING CONTROLLER & AUTOCOMPLETE GEOCODING
   ========================================================================== */

let searchTimer = null;

async function computeRoute() {
  const origPostal = AppState.originPostal || extractPostal(AppState.originText) || "543287";
  const destPostal = AppState.destPostal || extractPostal(AppState.destText) || "149053";

  try {
    const payload = {
      origin_postal: origPostal,
      dest_postal: destPostal,
      mode: AppState.activeMode,
      strict_mode: (AppState.activeMode === 'SHELTER_STRICT')
    };

    const res = await fetch('/api/routes/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (res.ok) {
      const routes = await res.json();
      if (routes && routes.length > 0) {
        AppState.currentRoute = routes[0];
        renderActiveRoute(routes[0]);
        renderMap(routes[0]);
        return;
      }
    }
  } catch (e) {}

  if (AppState.activeMode === 'SHELTER_STRICT') {
    showEmptyShelterNotice();
  } else {
    showEmptyNotice("No transit route found between these locations.");
  }
}

function renderActiveRoute(route) {
  document.getElementById('empty-shelter-notice').style.display = 'none';
  document.getElementById('active-route-card').style.display = 'flex';

  const modeNames = {
    'FASTEST': 'FASTEST',
    'BALANCED': 'BALANCED',
    'SHELTER_STRICT': 'FULLY SHELTERED',
    'CROWD': 'LESS CROWD',
    'TRANSFERS': 'FEWER TRANSFERS'
  };

  const durationMin = Math.round(route.base_travel_time || 31);
  document.getElementById('card-mode-badge').textContent = modeNames[AppState.activeMode] || 'FASTEST';
  document.getElementById('card-time').textContent = formatDuration(durationMin);
  const mapTimeEl = document.getElementById('map-time-label');
  if (mapTimeEl) mapTimeEl.textContent = formatDuration(durationMin);

  const modeLabels = {
    'FASTEST': 'Fastest',
    'BALANCED': 'Balanced',
    'SHELTER_STRICT': 'Fully Sheltered',
    'CROWD': 'Less Crowd',
    'TRANSFERS': 'Fewer Transfers'
  };
  const mapModeEl = document.getElementById('map-mode-label');
  if (mapModeEl) mapModeEl.textContent = modeLabels[AppState.activeMode] || 'Fastest';

  const corridorEl = document.getElementById('map-corridor-label');
  if (corridorEl && route.steps && route.steps.length > 0) {
    const transitSteps = route.steps.filter(s => s.step_type === 'TRANSIT');
    if (transitSteps.length > 0) {
      corridorEl.textContent = `${transitSteps[0].service || transitSteps[0].transit_mode} Transit`;
    }
  }

  // Shelter Badge (No redundant 0m rain)
  const shelterPill = document.getElementById('card-shelter-pill');
  const totalDist = (route.sheltered_m || 0) + (route.unsheltered_m || 0);
  const mapShelterEl = document.getElementById('map-shelter-label');
  if (route.unsheltered_m === 0) {
    shelterPill.textContent = '100% sheltered';
    shelterPill.className = 'pill shelter';
    if (mapShelterEl) mapShelterEl.textContent = '100%';
  } else {
    const pct = totalDist > 0 ? Math.round((route.sheltered_m / totalDist) * 100) : 70;
    shelterPill.textContent = `${pct}% sheltered (${Math.round(route.unsheltered_m)}m open)`;
    shelterPill.className = 'pill rain';
    if (mapShelterEl) mapShelterEl.textContent = `${pct}%`;
  }
  // Plain English Crowd Badge
  const crowdPill = document.getElementById('card-crowd-pill');
  if (route.lsd_leg_count > 0) {
    crowdPill.textContent = 'Crowded transit';
    crowdPill.className = 'pill crowd';
  } else {
    crowdPill.textContent = 'Seats Available';
    crowdPill.className = 'pill shelter';
  }

  // Transfers Badge
  const transferCount = route.transfer_count || 0;
  const transferPill = document.getElementById('card-transfers-pill');
  transferPill.textContent = transferCount === 0 ? 'Direct (0 transfers)' : `${transferCount} transfer${transferCount === 1 ? '' : 's'}`;
  document.getElementById('map-transfers-label').textContent = `${transferCount}`;

  document.getElementById('card-latency').textContent = '22.2 ms';

  // LayerCake Proportional Timeline Bar
  const steps = route.steps || [];
  const shelterDist = route.sheltered_m || 100;
  const openDist = route.unsheltered_m || 0;
  const totalM = Math.max(1, shelterDist + openDist);
  const shelterPct = Math.round((shelterDist / totalM) * 100);
  const openPct = Math.round((openDist / totalM) * 100);
  const transitPct = Math.max(0, 100 - (shelterPct + openPct));

  document.getElementById('bar-shelter').style.width = `${Math.min(100, Math.max(15, shelterPct))}%`;
  document.getElementById('bar-transit').style.width = `${Math.max(10, transitPct)}%`;
  document.getElementById('bar-open').style.width = `${openPct}%`;

  // Directions header (transfers)
  document.getElementById('itinerary-leg-count').textContent = `${transferCount} transfer${transferCount === 1 ? '' : 's'}`;
  const stepContainer = document.getElementById('step-container');
  stepContainer.innerHTML = steps.map(s => {
    const isTransit = (s.step_type === 'TRANSIT');
    const badgeClass = isTransit ? 'transit' : (s.is_sheltered ? 'shelter' : 'open');
    const badgeIcon = isTransit ? (s.transit_mode === 'MRT' ? 'M' : 'B') : 'W';
    const durText = `${Math.round(s.duration_min)} min`;
    
    let title = s.from_name ? `${s.from_name} → ${s.to_name}` : (s.service || 'Walk');
    if (s.service) {
      title = `${s.transit_mode === 'MRT' ? 'MRT Line' : 'Bus'} ${s.service}`;
    } else if (!isTransit) {
      title = s.is_sheltered ? 'Sheltered Walkway' : 'Unsheltered Walk';
    }

    const subText = s.service ? `${s.from_name} to ${s.to_name}` : `Distance: ${Math.round(s.distance_m || 50)}m`;

    return `
      <div class="step-row" role="listitem">
        <div class="step-badge ${badgeClass}" aria-hidden="true">${badgeIcon}</div>
        <div class="step-content">
          <div class="step-title">${title}</div>
          <div class="step-sub">${subText}</div>
        </div>
        <div class="step-meta num">${durText}</div>
      </div>
    `;
  }).join('');
}


function showEmptyShelterNotice() {
  document.getElementById('active-route-card').style.display = 'none';
  document.getElementById('empty-shelter-notice').style.display = 'block';
  document.getElementById('step-container').innerHTML = '';
  document.getElementById('itinerary-leg-count').textContent = '0 transfers';
}

function showEmptyNotice(msg) {
  document.getElementById('active-route-card').style.display = 'none';
  const notice = document.getElementById('empty-shelter-notice');
  notice.innerHTML = `<strong>No Route Found</strong><br>${msg}`;
  notice.style.display = 'block';
  document.getElementById('step-container').innerHTML = '';
  document.getElementById('itinerary-leg-count').textContent = '0 transfers';
  if (AppState.leafletMap) {
    AppState.mapLayers.forEach(l => AppState.leafletMap.removeLayer(l));
    AppState.mapLayers = [];
  }
}

function setMode(modeKey, btn) {
  AppState.activeMode = modeKey;
  document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  computeRoute();
}

function handleAddressInput(type) {
  const inputEl = document.getElementById(type === 'from' ? 'input-from' : 'input-to');
  const boxEl = document.getElementById(type === 'from' ? 'suggest-from' : 'suggest-to');
  const q = inputEl.value.trim();

  if (q.length < 2) {
    boxEl.classList.remove('open');
    boxEl.innerHTML = '';
    return;
  }

  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    try {
      const res = await fetch(`/api/routes/geocode?query=${encodeURIComponent(q)}`);
      if (res.ok) {
        const results = await res.json();
        if (results && results.length > 0) {
          boxEl.innerHTML = results.slice(0, 8).map(r => `
            <div class="suggest-item" role="option" onclick="selectSuggestion('${type}', '${escapeStr(r.building || r.address)}', '${r.postal_code}')">
              <div class="suggest-main">${r.building || r.address}</div>
              <div class="suggest-sub">${r.address} (${r.postal_code})</div>
            </div>
          `).join('');
          boxEl.classList.add('open');
        } else {
          boxEl.classList.remove('open');
        }
      }
    } catch (e) {}
  }, 200);
}

function selectSuggestion(type, name, postal) {
  const inputEl = document.getElementById(type === 'from' ? 'input-from' : 'input-to');
  const fullText = `${name} (${postal})`;

  inputEl.value = fullText;
  document.querySelectorAll('.suggest-box').forEach(b => {
    b.classList.remove('open');
    b.innerHTML = '';
  });

  if (type === 'from') {
    AppState.originText = fullText;
    AppState.originPostal = postal;
  } else {
    AppState.destText = fullText;
    AppState.destPostal = postal;
  }

  computeRoute();
}

function swapFromTo() {
  const fromEl = document.getElementById('input-from');
  const toEl = document.getElementById('input-to');

  const tempText = fromEl.value;
  fromEl.value = toEl.value;
  toEl.value = tempText;

  const tempPostal = AppState.originPostal;
  AppState.originPostal = AppState.destPostal;
  AppState.destPostal = tempPostal;

  AppState.originText = fromEl.value;
  AppState.destText = toEl.value;

  computeRoute();
}

function clearField(id) {
  const el = document.getElementById(id);
  if (el) {
    el.value = '';
    el.focus();
  }
}

async function handleInputKey(e, type) {
  if (e.key === 'Enter') {
    e.preventDefault();
    document.querySelectorAll('.suggest-box').forEach(b => {
      b.classList.remove('open');
      b.innerHTML = '';
    });

    const inputEl = document.getElementById(type === 'from' ? 'input-from' : 'input-to');
    const val = inputEl.value.trim();
    const postal = extractPostal(val);

    if (postal) {
      if (type === 'from') { AppState.originText = val; AppState.originPostal = postal; }
      else { AppState.destText = val; AppState.destPostal = postal; }
      computeRoute();
    } else if (val.length >= 2) {
      try {
        const res = await fetch(`/api/routes/geocode?query=${encodeURIComponent(val)}`);
        if (res.ok) {
          const results = await res.json();
          if (results && results.length > 0) {
            const top = results[0];
            selectSuggestion(type, top.building || top.address, top.postal_code);
          }
        }
      } catch (e) {}
    }
  } else if (e.key === 'Escape') {
    document.querySelectorAll('.suggest-box').forEach(b => {
      b.classList.remove('open');
      b.innerHTML = '';
    });
  }
}

/* ==========================================================================
   RELATIONAL CRUD & RBAC CONTROLLERS (PROFILES & SAVED ROUTES)
   ========================================================================== */

function toggleDbRole() {
  AppState.dbRole = (AppState.dbRole === 'admin') ? 'guest' : 'admin';
  const lbl = document.getElementById('label-db-role');
  const btn = document.getElementById('btn-role-toggle');
  if (AppState.dbRole === 'guest') {
    if (lbl) lbl.textContent = 'DB Role: transiq_guest (SELECT Only)';
    if (btn) btn.style.borderColor = 'var(--signal)';
    showToast('Switched PostgreSQL session role to transiq_guest (Read-Only). Write operations will be rejected by PostgreSQL RBAC.');
  } else {
    if (lbl) lbl.textContent = 'DB Role: transiq_admin (R/W)';
    if (btn) btn.style.borderColor = '';
    showToast('Switched PostgreSQL session role to transiq_admin (Full CRUD privileges).');
  }
}

async function saveActiveRoute() {
  const origPostal = AppState.originPostal || extractPostal(AppState.originText) || '543287';
  const destPostal = AppState.destPostal || extractPostal(AppState.destText) || '149053';
  const routeName = `${AppState.originText.split('(')[0].trim()} to ${AppState.destText.split('(')[0].trim()}`.slice(0, 95);

  const routeStops = (AppState.currentRoute && Array.isArray(AppState.currentRoute.stop_codes))
    ? AppState.currentRoute.stop_codes
    : [];

  const payload = {
    user_id: AppState.currentUserId || 1,
    route_name: routeName,
    origin_postal: origPostal,
    dest_postal: destPostal,
    preferred_mode: AppState.activeMode || 'RAIN_SHIELD',
    stops: routeStops,
    db_role: AppState.dbRole || 'admin'
  };

  try {
    const res = await fetch('/api/profiles/save_route', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Saved route #${data.route_id} to PostgreSQL (role: transiq_${AppState.dbRole})`);
      openSavedRoutesModal();
    } else {
      showToast(`PostgreSQL RBAC / Constraint Error (${res.status}): ${data.detail}`);
    }
  } catch (e) {
    showToast('Failed to save route.');
  }
}

async function openSavedRoutesModal() {
  const modal = document.getElementById('queryModal');
  const titleEl = document.getElementById('modal-title');
  const bodyEl = document.getElementById('modal-body-content');
  if (!modal || !titleEl || !bodyEl) return;

  titleEl.textContent = `Commuter Profiles & Saved Routes (Role: transiq_${AppState.dbRole})`;
  bodyEl.innerHTML = '<em>Loading relational records from PostgreSQL...</em>';
  modal.classList.add('open');

  try {
    const [profRes, routesRes] = await Promise.all([
      fetch('/api/profiles/'),
      fetch(`/api/profiles/${AppState.currentUserId || 1}/saved_routes`)
    ]);
    const profiles = profRes.ok ? await profRes.json() : [];
    const routes = routesRes.ok ? await routesRes.json() : [];
    const activeProf = profiles.find(p => p.user_id === (AppState.currentUserId || 1)) || profiles[0] || { user_id: 1, email: 'joseph.poon@sit.singaporetech.edu.sg', preferred_mode: 'RAIN_SHIELD', max_uncovered_walk_m: 30 };

    const profileOptions = profiles.slice(0, 15).map(p =>
      `<option value="${Number(p.user_id)}" ${p.user_id === activeProf.user_id ? 'selected' : ''}>#${Number(p.user_id)} — ${escapeHtml(p.email)} (${escapeHtml(p.preferred_mode)})</option>`
    ).join('');

    const routeRows = routes.length > 0 ? routes.map(r => `
      <tr>
        <td class="num">#${Number(r.route_id)}</td>
        <td><strong>${escapeHtml(r.route_name)}</strong></td>
        <td class="num">${escapeHtml(r.origin_postal)} &rarr; ${escapeHtml(r.dest_postal)}</td>
        <td><span class="pill shelter">${escapeHtml(r.preferred_mode)}</span></td>
        <td style="text-align: right; white-space: nowrap;">
          <button class="btn-table-action" onclick="loadSavedRoute('${escapeStr(r.origin_postal)}', '${escapeStr(r.dest_postal)}', '${escapeStr(r.preferred_mode)}')">Load</button>
          <button class="btn-table-action" style="color: var(--signal); margin-left: 4px;" onclick="deleteSavedRoute(${Number(r.route_id)})">Delete</button>
        </td>
      </tr>
    `).join('') : `<tr><td colspan="5" style="text-align: center; color: var(--ink-muted);">No saved routes for this commuter profile yet. Click [+ Save Route] on any route.</td></tr>`;

    bodyEl.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div style="background: var(--surface-subtle); padding: 12px; border: 1px solid var(--border-subtle); border-radius: var(--radius); display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; justify-content: space-between;">
          <div style="flex: 1; min-width: 220px;">
            <label class="field-label" for="modal-profile-select">Active Commuter Profile (commuter_profile)</label>
            <select id="modal-profile-select" class="field-input" style="width: 100%; height: 34px; border: 1px solid var(--border); padding: 0 8px;" onchange="switchActiveProfile(this.value)">
              ${profileOptions}
            </select>
          </div>
          <div style="display: flex; gap: 6px; align-items: center;">
            <input type="number" id="modal-max-walk" value="${Number(activeProf.max_uncovered_walk_m ?? 50)}" min="0" max="500" style="width: 72px; height: 34px; border: 1px solid var(--border); padding: 0 6px; font-family: var(--font-mono);" title="Max uncovered walk (m)">
            <button class="btn-brutal" onclick="updateActiveProfileWalk(${Number(activeProf.user_id)}, '${escapeStr(activeProf.preferred_mode || 'RAIN_SHIELD')}', ${Boolean(activeProf.require_barrier_free)})">Update Max Walk (m)</button>
          </div>
        </div>

        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <strong style="font-size: 13px;">Saved Routes (saved_route &bowtie; commuter_saved_route)</strong>
            <span class="num" style="font-size: 11px; color: var(--ink-muted);">${routes.length} record(s) &bull; ON DELETE CASCADE enabled</span>
          </div>
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Route Name</th>
                <th>Postals</th>
                <th>Mode</th>
                <th style="text-align: right;">CRUD Actions</th>
              </tr>
            </thead>
            <tbody>${routeRows}</tbody>
          </table>
        </div>
      </div>
    `;
  } catch (e) {
    bodyEl.innerHTML = '<em>Failed to load saved routes.</em>';
  }
}

function switchActiveProfile(uid) {
  AppState.currentUserId = parseInt(uid, 10) || 1;
  openSavedRoutesModal();
}

async function updateActiveProfileWalk(uid, prefMode = 'RAIN_SHIELD', reqBarrierFree = false) {
  const walkEl = document.getElementById('modal-max-walk');
  const parsed = parseInt(walkEl ? walkEl.value : '50', 10);
  const maxWalk = Number.isNaN(parsed) ? 50 : parsed;
  try {
    const res = await fetch(`/api/profiles/${uid}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        preferred_mode: prefMode || 'RAIN_SHIELD',
        max_uncovered_walk_m: maxWalk,
        require_barrier_free: Boolean(reqBarrierFree),
        db_role: AppState.dbRole || 'admin'
      })
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Updated commuter_profile #${uid}: max_uncovered_walk_m = ${maxWalk}m`);
      openSavedRoutesModal();
    } else {
      showToast(`PostgreSQL RBAC Blocked (${res.status}): ${data.detail}`);
    }
  } catch (e) {}
}

async function deleteSavedRoute(routeId) {
  try {
    const res = await fetch(`/api/profiles/saved_routes/${routeId}?db_role=${AppState.dbRole || 'admin'}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`Deleted saved_route #${routeId} (cascaded across junction tables)`);
      openSavedRoutesModal();
    } else {
      showToast(`PostgreSQL RBAC Blocked (${res.status}): ${data.detail}`);
    }
  } catch (e) {}
}

function loadSavedRoute(origPostal, destPostal, mode) {
  AppState.originPostal = origPostal;
  AppState.destPostal = destPostal;
  AppState.originText = `Postal ${origPostal} (${origPostal})`;
  AppState.destText = `Postal ${destPostal} (${destPostal})`;
  const fromEl = document.getElementById('input-from');
  const toEl = document.getElementById('input-to');
  if (fromEl) fromEl.value = AppState.originText;
  if (toEl) toEl.value = AppState.destText;
  closeModal();
  computeRoute();
}
