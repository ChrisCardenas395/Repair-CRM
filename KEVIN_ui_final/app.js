const searchForm = document.querySelector('.search-form');
const searchInput = document.getElementById('workspace-search');
const columns = [...document.querySelectorAll('.work-column')];
const statuses = ['Received', 'Under Review', 'Waiting for Parts', 'In Progress', 'Done', 'Shipped'];
let repairs = [];
let selectedRepair = null;
let selectionVersion = 0;
let saving = false;
const newRepairs = new Set();

// Requests go to the Express server that serves this page.
async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
  });
  const result = response.status === 204 ? null : await response.json();
  if (response.status === 401 && !url.startsWith('/auth/')) {
    document.getElementById('passwordOverlay').style.display = 'flex';
    document.getElementById('password').focus();
  }
  if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
  return result;
}
function json(method, body) { return { method, body: JSON.stringify(body) }; }
function input(id) { return document.getElementById(id).value.trim(); }
function report(error) { alert(error.message || 'The request could not be completed.'); }

// Orders: show the repairs returned by the backend.
function renderOrders() {
  const query = searchInput.value.trim().toLowerCase();
  document.querySelectorAll('[data-repair-id]').forEach(card => card.remove());
  for (const repair of repairs) {
    if (!`${repair.repair_id} ${repair.customer} ${repair.model || ''} ${repair.status}`.toLowerCase().includes(query)) continue;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'order-card';
    card.id = `order-${repair.repair_id}`;
    card.draggable = true;
    card.dataset.repairId = repair.repair_id;
    card.textContent = repair.model || `Repair #${repair.repair_id}`;
    card.title = `Repair #${repair.repair_id} for ${repair.customer}`;
    card.addEventListener('click', () => selectRepair(repair.repair_id));
    // Use Chris's drag handlers with the saved repair ID.
    card.addEventListener('dragstart', event => {
      if (saving) return event.preventDefault();
      selectionVersion++;
      event.dataTransfer.setData('text/plain', card.id);
      event.dataTransfer.effectAllowed = 'move';
      card.style.opacity = '0.4';
    });
    card.addEventListener('dragend', () => { card.style.opacity = '1'; });
    const column = columns[statuses.indexOf(repair.status)];
    if (column && !newRepairs.has(repair.repair_id)) {
      placeCard(card, column);
    } else {
      document.querySelector('.orders-sidebar').insertBefore(card, document.querySelector('.create-order'));
    }
  }
  if (!selectedRepair) columns.forEach(column => { column.querySelector('.customer-request').hidden = true; });
}
async function loadOrders() {
  repairs = await request('/repairs');
  renderOrders();
}
searchForm.addEventListener('submit', event => { event.preventDefault(); renderOrders(); });
searchInput.addEventListener('input', renderOrders);

// Put the saved card in its status column and open that column.
function placeCard(card, column) {
  const previousColumn = card.closest('.work-column');
  column.querySelector('.content').insertBefore(card, column.querySelector('.customer-request'));
  column.classList.remove('collapsed');
  column.classList.add('expanded');
  column.querySelector('.collapsible').style.display = 'none';
  column.querySelector('.expand-button').style.display = 'block';
  // Close the previous column if there are no orders left in it.
  if (previousColumn && previousColumn !== column && !previousColumn.querySelector('.order-card')) {
    previousColumn.classList.remove('expanded');
    previousColumn.classList.add('collapsed');
    previousColumn.querySelector('.collapsible').style.display = 'block';
    previousColumn.querySelector('.expand-button').style.display = 'none';
  }
}

// Drag and drop: save the status before moving the card on the page.
columns.forEach((column, index) => {
  column.addEventListener('dragover', event => { event.preventDefault(); });
  column.addEventListener('drop', async event => {
    event.preventDefault();
    if (saving) return;
    const card = document.getElementById(event.dataTransfer.getData('text/plain'));
    if (!card || !card.matches('.order-card[data-repair-id]')) return;
    const repair = repairs.find(repair => repair.repair_id === Number(card.dataset.repairId));
    if (!repair) return;
    const status = statuses[index];
    if (repair.status === status) {
      newRepairs.delete(repair.repair_id);
      placeCard(card, column);
      return;
    }
    saving = true;
    let saved = false;
    try {
      await request(`/repairs/${repair.repair_id}/status`, json('PATCH', { status }));
      saved = true;
      repair.status = status;
      newRepairs.delete(repair.repair_id);
      placeCard(card, column);
      if (selectedRepair?.repair_id === repair.repair_id) {
        const [updated, history] = await Promise.all([request(`/repairs/${repair.repair_id}`), request(`/repairs/${repair.repair_id}/history`)]);
        selectedRepair = updated;
        fillWorkspace(updated, history);
        renderHistory(history);
      }
    } catch (error) {
      report(new Error(saved ? `Status saved, but the details could not refresh. Reopen the repair. ${error.message}` : `Could not move the order. ${error.message}`));
    } finally { saving = false; }
  });
});

// Keep the team's existing expand and collapse behavior.
for (const column of columns) {
  column.querySelector('.collapsible').addEventListener('click', function () {
    column.classList.remove('collapsed');
    column.classList.add('expanded');
    this.style.display = 'none';
    column.querySelector('.expand-button').style.display = 'block';
  });
  column.querySelector('.expand-button').addEventListener('click', function () {
    column.classList.remove('expanded');
    column.classList.add('collapsed');
    this.style.display = 'none';
    column.querySelector('.collapsible').style.display = 'block';
  });
  column.querySelector('.close-request').addEventListener('click', () => {
    if (saving) return;
    column.querySelector('.customer-request').hidden = true;
  });
}

function openForm() { document.getElementById('popupOverlay').style.display = 'flex'; }
function closeForm() { if (!saving) document.getElementById('popupOverlay').style.display = 'none'; }
function closeDetails() { document.getElementById('detailsOverlay').style.display = 'none'; }

// Order details: fill the existing popup with saved customer and device information.
function showOrderDetails(repair) {
  const fields = {
    detailHeader: `${repair.type} for ${repair.customer_name}`,
    detailSubHeader: `Order #${repair.repair_id}`,
    detailPLink: 'Personalized Link:',
    detailName: repair.customer_name, detailEmail: repair.email, detailPhone: repair.phone,
    detailDeviceType: repair.type, detailBrand: repair.brand, detailModel: repair.model,
    detailDeviceID: repair.model_number, detailSerial: repair.serial_number, detailComplaint: repair.customer_comments,
  };
  for (const [id, value] of Object.entries(fields)) document.getElementById(id).textContent = value || '';
  const linkSpot = document.getElementById('detailPLink');
  linkSpot.textContent = 'Personalized Link: ';
  const link = document.createElement('a');
  link.href = `/track/${repair.link_token}`;
  link.target = '_blank';
  link.textContent = `${location.origin}/track/${repair.link_token}`;
  link.style.wordBreak = 'break-all';
  linkSpot.appendChild(link);
  document.getElementById('diagnosis').value = repair.diagnosis || '';
  document.getElementById('part-form').reset();
  document.getElementById('details-save-message').textContent = '';
  renderParts(repair.parts);
  document.getElementById('detailsOverlay').style.display = 'flex';
}

function fillWorkspace(repair, history) {
  const index = statuses.indexOf(repair.status);
  for (const [position, column] of columns.entries()) {
    const article = column.querySelector('.customer-request');
    const note = column.querySelector('.note-box');
    const date = column.querySelector('input[type="date"]');
    article.hidden = position !== index;
    note.textContent = position === index ? repair.notes.at(-1)?.body || '' : '';
    note.contentEditable = position === index ? 'true' : 'false';
    const latest = history.at(-1)?.changed_at || repair.date_created;
    // This date comes from saved history; typing a date would not update the database.
    date.readOnly = true;
    date.value = position === index && latest ? String(latest).slice(0, 10) : '';
    const fileInput = column.querySelector('input[type="file"]');
    fileInput.value = '';
    fileInput.disabled = position !== index;
    const preview = column.querySelector('[id="photo-preview"]');
    preview.replaceChildren();
    if (position === index) showPhotos(preview, repair.photos);
  }
  document.querySelector('.empty-state').hidden = true;
}

// Photos: display the images saved for the selected repair.
function showPhotos(preview, photos) {
  preview.replaceChildren();
  for (const photo of photos) {
    // Use only the backend's managed photo URLs.
    if (!/^\/photos\/files\/[a-f0-9]{48}\.webp$/.test(photo.image_url)) continue;
    const image = document.createElement('img');
    image.src = photo.image_url;
    image.alt = `Repair photo ${photo.photo_id}`;
    image.style.width = '100%';
    image.style.height = '100%';
    image.style.objectFit = 'cover';
    preview.appendChild(image);
  }
}

async function selectRepair(id) {
  if (saving) return;
  const version = ++selectionVersion;
  selectedRepair = null;
  try {
    const [repair, history] = await Promise.all([request(`/repairs/${id}`), request(`/repairs/${id}/history`)]);
    if (version !== selectionVersion) return;
    selectedRepair = repair;
    document.querySelectorAll('[data-repair-id]').forEach(card => card.classList.toggle('active', Number(card.dataset.repairId) === id));
    fillWorkspace(repair, history);
    showOrderDetails(repair);
    renderHistory(history);
  } catch (error) {
    if (version === selectionVersion) report(error);
  }
}

// The existing note box saves when the technician clicks out of it.
for (const [index, column] of columns.entries()) {
  const noteBox = column.querySelector('.note-box');
  noteBox.contentEditable = 'false';
  noteBox.addEventListener('blur', async () => {
    if (!selectedRepair || selectedRepair.status !== statuses[index]) return;
    const repair = selectedRepair;
    const body = noteBox.textContent.trim();
    const note = repair.notes.at(-1);
    if (body === (note?.body || '')) return;
    if (!body) return report(new Error('A note cannot be blank. The previous saved note has not been changed.'));
    if (saving) return;
    saving = true;
    noteBox.contentEditable = 'false';
    try {
      if (note) {
        const updated = await request(`/notes/${note.note_id}`, json('PATCH', { body }));
        Object.assign(note, updated);
      } else {
        const added = await request(`/repairs/${repair.repair_id}/notes`, json('POST', { body }));
        repair.notes.push(added);
      }
      // Keep the displayed date tied to a confirmed save.
      const history = await request(`/repairs/${repair.repair_id}/history`);
      renderHistory(history);
      const latest = history.at(-1)?.changed_at;
      if (latest) column.querySelector('input[type="date"]').value = String(latest).slice(0, 10);
    } catch (error) { report(error); }
    finally { saving = false; noteBox.contentEditable = 'true'; }
  });

  const photoInput = column.querySelector('input[type="file"]');
  photoInput.disabled = true;
  photoInput.addEventListener('change', async () => {
    if (!selectedRepair || saving || selectedRepair.status !== statuses[index]) return;
    const files = [...photoInput.files];
    if (!files.length) return;
    if (files.some(file => file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      return report(new Error('Choose JPEG, PNG, or WebP photos under 5 MB each.'));
    }
    const repair = selectedRepair;
    let uploaded = 0;
    saving = true;
    photoInput.disabled = true;
    noteBox.contentEditable = 'false';
    try {
      for (const file of files) {
        const body = new FormData();
        body.append('photo', file);
        await request(`/repairs/${repair.repair_id}/photos`, { method: 'POST', body });
        uploaded++;
      }
    } catch (error) {
      report(new Error(`${uploaded} of ${files.length} photos uploaded. ${error.message}`));
    } finally {
      // Reload server records even if only some of the selected photos were accepted.
      try {
        repair.photos = await request(`/repairs/${repair.repair_id}/photos`);
        showPhotos(column.querySelector('[id="photo-preview"]'), repair.photos);
        renderHistory(await request(`/repairs/${repair.repair_id}/history`));
      } catch (error) { report(new Error(`Could not refresh saved photos: ${error.message}`)); }
      saving = false;
      photoInput.disabled = false;
      photoInput.value = '';
      noteBox.contentEditable = 'true';
    }
  });
}

// Create order: save the form to MySQL before adding it to the page.
document.getElementById('repairOrderForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (saving) return;
  const deviceType = validDeviceType(input('deviceType'));
  if (!deviceType) return report(new Error('Device Type must be Handheld, Home Console, Controller, Accessory, or Other.'));
  saving = true;
  const submit = event.target.querySelector('button[type="submit"]');
  submit.disabled = true;
  let created = false;
  try {
    const result = await request('/repairs', json('POST', {
      customer: { name: `${input('first_name')} ${input('last_name')}`, email: input('email'), phone: input('phone'),
        ship_address1: null, ship_address2: null, ship_city: null, ship_state: null, ship_zip: null, ship_country: null },
      device: { type: deviceType, brand: input('brand'), model: input('model'), model_number: input('deviceID'), serial_number: input('serialNumber'),
        region: null, color_edition: null, accessories_in: null, condition: null },
      customer_comments: input('complaint'),
    }));
    created = true;
    newRepairs.add(result.repair_id);
    event.target.reset();
    document.getElementById('popupOverlay').style.display = 'none';
    await loadOrders();
    saving = false;
    await selectRepair(result.repair_id);
  } catch (error) {
    report(new Error(created ? `Repair saved, but its display could not refresh. Reload the page. ${error.message}` : error.message));
  } finally { saving = false; submit.disabled = false; }
});

function validDeviceType(value) {
  return ['Handheld', 'Home Console', 'Controller', 'Accessory', 'Other'].find(type => type.toLowerCase() === value.toLowerCase());
}

// The popup only closes after the server accepts the password.
let signingIn = false;
document.getElementById('passwordForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (signingIn) return;
  signingIn = true;
  const password = document.getElementById('password');
  password.disabled = true;
  try {
    await request('/auth/login', json('POST', { password: password.value }));
    password.value = '';
    document.getElementById('passwordOverlay').style.display = 'none';
    try { await loadOrders(); } catch (error) { report(new Error(`Signed in, but could not load repairs. Reload to try again. ${error.message}`)); }
  } catch (error) {
    password.value = '';
    report(error);
  } finally { password.disabled = false; signingIn = false; password.focus(); }
});
const partStatuses = ['Needed', 'Ordered', 'Received', 'Installed'];

// Edit history: list the changes recorded for this repair.
function renderHistory(history) {
  const list = document.getElementById('edit-history');
  list.replaceChildren();
  for (const entry of history) {
    const item = document.createElement('li');
    const date = new Date(entry.changed_at).toLocaleString();
    item.textContent = `${date} — ${entry.change_type}: ${entry.details}`;
    list.appendChild(item);
  }
  if (!history.length) {
    const item = document.createElement('li');
    item.textContent = 'No changes recorded.';
    list.appendChild(item);
  }
}

// Refresh the saved section and history without clearing other unfinished fields.
async function saveDetails(change, refresh = async () => {}) {
  if (!selectedRepair || saving) return;
  const repair = selectedRepair;
  const message = document.getElementById('details-save-message');
  const controls = () => document.querySelectorAll('#diagnosis-form button, #parts-list button, #part-form button');
  saving = true;
  controls().forEach(button => { button.disabled = true; });
  message.textContent = 'Saving…';
  let saved = false;
  try {
    await change(repair);
    saved = true;
    await refresh(repair);
    const history = await request(`/repairs/${repair.repair_id}/history`);
    renderHistory(history);
    const column = columns[statuses.indexOf(repair.status)];
    if (column && history.length) column.querySelector('input[type="date"]').value = String(history.at(-1).changed_at).slice(0, 10);
    message.textContent = 'Saved.';
  } catch (error) {
    message.textContent = saved ? `Saved, but could not refresh the display. Reopen the repair. ${error.message}` : `Could not save: ${error.message}`;
  } finally {
    saving = false;
    controls().forEach(button => { button.disabled = false; });
  }
}

function label(text, control) {
  const label = document.createElement('label');
  label.textContent = text;
  label.appendChild(control);
  return label;
}

// Parts: show saved parts with their edit and delete buttons.
function renderParts(parts) {
  const list = document.getElementById('parts-list');
  list.replaceChildren();
  for (const part of parts) {
    const form = document.createElement('form');
    const name = document.createElement('input');
    name.value = part.part_name;
    name.required = true;
    name.maxLength = 100;
    const quantity = document.createElement('input');
    quantity.type = 'number';
    quantity.min = '1';
    quantity.max = '2147483647';
    quantity.step = '1';
    quantity.required = true;
    quantity.value = part.quantity;
    const status = document.createElement('select');
    for (const value of partStatuses) {
      const option = document.createElement('option');
      option.textContent = value;
      option.value = value;
      option.selected = value === part.status;
      status.appendChild(option);
    }
    const save = document.createElement('button');
    save.type = 'submit';
    save.textContent = 'Save part';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete part';
    remove.addEventListener('click', () => {
      if (confirm(`Delete ${part.part_name}?`)) saveDetails(() => request(`/parts/${part.part_id}`, { method: 'DELETE' }), refreshParts);
    });
    form.append(label('Part name', name), label('Quantity', quantity), label('Status', status), save, remove);
    form.addEventListener('submit', event => {
      event.preventDefault();
      saveDetails(() => request(`/parts/${part.part_id}`, json('PATCH', { part_name: name.value, quantity: Number(quantity.value), status: status.value })), refreshParts);
    });
    list.appendChild(form);
  }
  if (!parts.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No parts added.';
    list.appendChild(empty);
  }
}

async function refreshParts(repair) {
  repair.parts = await request(`/repairs/${repair.repair_id}/parts`);
  renderParts(repair.parts);
}

// Diagnosis: send the updated text to the backend.
document.getElementById('diagnosis-form').addEventListener('submit', event => {
  event.preventDefault();
  const diagnosis = document.getElementById('diagnosis').value.trim() || null;
  saveDetails(async repair => {
    await request(`/repairs/${repair.repair_id}/diagnosis`, json('PATCH', { diagnosis }));
    repair.diagnosis = diagnosis;
  });
});
// Add part: save its name, quantity, and status.
document.getElementById('part-form').addEventListener('submit', event => {
  event.preventDefault();
  const fields = { part_name: input('part-name'), quantity: Number(input('part-quantity')), status: input('part-status') };
  saveDetails(async repair => {
    await request(`/repairs/${repair.repair_id}/parts`, json('POST', fields));
    event.target.reset();
  }, refreshParts);
});

// Reuse an existing session on refresh, and otherwise wait for the password.
request('/auth/session').then(async session => {
  if (session.authenticated && !signingIn) {
    document.getElementById('passwordOverlay').style.display = 'none';
    await loadOrders();
  }
}).catch(report);

// ---------------------------------FAQ PAGE (Problem for later) ------------------------------------ //
// const policiesLink = document.querySelector(".navigation-policies");
// const homeLink = document.querySelector(".navigation-home");

// const policiesPage = document.getElementById("policies");
// const workspaceTitle = document.getElementById("workspace-title");
// const workColumns = document.querySelector(".work-columns");

// policiesLink.addEventListener("click", function (event) {
//   event.preventDefault();

//   policiesPage.hidden = false;
//   workspaceTitle.hidden = true;
//   workColumns.hidden = true;
// });

// homeLink.addEventListener("click", function (event) {
//   event.preventDefault();

//   policiesPage.hidden = true;
//   workspaceTitle.hidden = false;
//   workColumns.hidden = false;
// });
// ---------------------------------FAQ PAGE (Problem for later) ------------------------------------ //

// ---------------------------- TERMS OF SERVICE ---------------------------------
const mainPage = document.querySelector(".workspace");
const termsPage = document.querySelector("#terms-page");

const termsLink = document.querySelector("#terms-footer-link");
const homeLink = document.querySelector("#terms-home-link");

const termsArticle = document.querySelector("#terms-article");
const termsContent = document.querySelector(".terms-content");
const termsSearchForm = document.querySelector("#terms-search-form");
const termsSearch = document.querySelector("#terms-search");
const termsSearchStatus = document.querySelector(".terms-search-status");

function showTerms() {
  mainPage.hidden = true;
  termsPage.hidden = false;

  history.pushState({ page: "terms" }, "", "#terms");

  window.scrollTo(0, 0);
}

function showWorkspace() {
  termsPage.hidden = true;
  mainPage.hidden = false;

  history.pushState({ page: "workspace" }, "", "#home");

  window.scrollTo(0, 0);
}

termsLink?.addEventListener("click", (event) => {
  event.preventDefault();
  showTerms();
});

homeLink?.addEventListener("click", (event) => {
  event.preventDefault();
  showWorkspace();
});

function updatePage() {
  const showTermsPage = window.location.hash === "#terms";

  mainPage.hidden = showTermsPage;
  termsPage.hidden = !showTermsPage;

  window.scrollTo(0, 0);
}

window.addEventListener("popstate", updatePage);

updatePage();

async function loadTerms() {
  try {
    const response = await fetch("./terms-source.txt");

    if (!response.ok) {
      throw new Error(`Unable to load terms: ${response.status}`);
    }

    const source = await response.text();

    if (!source.trim()) {
      throw new Error("Terms file is empty");
    }

    const fragment = document.createDocumentFragment();

    const blocks = source.trim().split(/\n\s*\n/);

    blocks.forEach((block) => {
      const lines = block.trim().split(/\r?\n/);

      const section = document.createElement("section");

      lines.forEach((line, index) => {
        const text = line.trim();

        if (!text) return;

        const isHeading =
          index === 0 &&
          (text.toUpperCase() === text ||
            /^SECTION \d+/i.test(text) ||
            text.toLowerCase() === "terms of service");

        if (isHeading) {
          const heading = document.createElement(
            text.toLowerCase() === "terms of service" ? "h1" : "h2"
          );

          heading.textContent = text;
          section.appendChild(heading);
        } else {
          const paragraph = document.createElement("p");

          paragraph.textContent = text;
          section.appendChild(paragraph);
        }
      });

      fragment.appendChild(section);
    });

    termsArticle.replaceChildren(fragment);

  } catch (error) {
    console.error("Terms loading error:", error);

    termsArticle.textContent =
      "The terms could not be loaded. Please refresh the page and try again.";
  }
}

loadTerms();

termsSearchForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  const query = termsSearch.value.trim().toLowerCase();

  if (!query) {
    termsSearchStatus.hidden = true;

    termsContent.scrollTo({
      top: 0,
      behavior: "smooth",
    });

    return;
  }

  const elements = Array.from(
    termsArticle.querySelectorAll("h1, h2, p")
  );

  const match = elements.find((element) =>
    element.textContent.toLowerCase().includes(query)
  );

  termsSearchStatus.hidden = false;

  termsSearchStatus.textContent = match
    ? "First matching section shown below."
    : "No matching terms found.";

  if (match) {
    match.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }
});
// ---------------------------- TERMS OF SERVICE ---------------------------------
