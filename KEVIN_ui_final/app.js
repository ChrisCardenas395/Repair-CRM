const searchForm = document.querySelector('.search-form');
const searchInput = document.getElementById('workspace-search');
const columns = [...document.querySelectorAll('.work-column')];
const statuses = ['Received', 'Under Review', 'Waiting for Parts', 'In Progress', 'Done', 'Shipped'];
let repairs = [];
let selectedRepair = null;
let selectionVersion = 0;
let saving = false;

// Requests go to the Express server that serves this page.
async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' },
  });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok) throw new Error(result?.error || `Request failed (${response.status})`);
  return result;
}
function json(method, body) { return { method, body: JSON.stringify(body) }; }
function input(id) { return document.getElementById(id).value.trim(); }
function report(error) { alert(error.message || 'The request could not be completed.'); }

function renderOrders() {
  const query = searchInput.value.trim().toLowerCase();
  document.querySelectorAll('[data-repair-id]').forEach(card => card.remove());
  for (const repair of repairs) {
    if (!`${repair.repair_id} ${repair.customer} ${repair.model || ''} ${repair.status}`.toLowerCase().includes(query)) continue;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'order-card';
    card.dataset.repairId = repair.repair_id;
    card.textContent = repair.model || `Repair #${repair.repair_id}`;
    card.title = `Repair #${repair.repair_id} for ${repair.customer}`;
    card.addEventListener('click', () => selectRepair(repair.repair_id));
    document.querySelector('.orders-sidebar').insertBefore(card, document.querySelector('.create-order'));
  }
}
async function loadOrders() {
  repairs = await request('/repairs');
  renderOrders();
}
searchForm.addEventListener('submit', event => { event.preventDefault(); renderOrders(); });
searchInput.addEventListener('input', renderOrders);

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

// Keep the team's existing popup; this does not verify a password on the server.
document.getElementById('passwordForm').addEventListener('submit', event => {
  event.preventDefault();
  document.getElementById('passwordOverlay').style.display = 'none';
});
const partStatuses = ['Needed', 'Ordered', 'Received', 'Installed'];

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

document.getElementById('diagnosis-form').addEventListener('submit', event => {
  event.preventDefault();
  const diagnosis = document.getElementById('diagnosis').value.trim() || null;
  saveDetails(async repair => {
    await request(`/repairs/${repair.repair_id}/diagnosis`, json('PATCH', { diagnosis }));
    repair.diagnosis = diagnosis;
  });
});
document.getElementById('part-form').addEventListener('submit', event => {
  event.preventDefault();
  const fields = { part_name: input('part-name'), quantity: Number(input('part-quantity')), status: input('part-status') };
  saveDetails(async repair => {
    await request(`/repairs/${repair.repair_id}/parts`, json('POST', fields));
    event.target.reset();
  }, refreshParts);
});

loadOrders().catch(report);
