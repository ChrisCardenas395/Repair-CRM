// Customer page: load ONE repair using the secret code in the address.
const trackStatuses = ['Received', 'Under Review', 'Waiting for Parts', 'In Progress', 'Done', 'Shipped'];

async function loadTracking() {
  const token = window.location.pathname.split('/')[2];
  const sidebar = document.querySelector('.orders-sidebar');
  const summary = document.createElement('p');
  summary.className = 'tracking-summary';
  sidebar.prepend(summary);

  let repair;
  try {
    const response = await fetch(`/track/${token}/data`);
    if (!response.ok) throw new Error('not found');
    repair = await response.json();
  } catch (error) {
    summary.textContent = 'We could not find this repair. Please check your link.';
    document.querySelectorAll('.customer-request').forEach(card => { card.hidden = true; });
    return;
  }

  // Order summary in the sidebar
  const device = [repair.device.brand, repair.device.model].filter(Boolean).join(' ') || repair.device.type;
  summary.textContent = `Order #${repair.order_number} · ${device} · ${repair.status}`;

  // Show the details only in the column that matches the current status
  const index = trackStatuses.indexOf(repair.status);
  const columns = [...document.querySelectorAll('.work-column')];
  columns.forEach((column, position) => {
    const card = column.querySelector('.customer-request');
    card.hidden = position !== index;
    column.querySelectorAll('input[type="file"], .close-request').forEach(el => { el.hidden = true; });
    if (position !== index) return;

    const date = column.querySelector('input[type="date"]');
    date.readOnly = true;
    date.value = String(repair.last_updated || repair.date_created).slice(0, 10);

    const noteBox = column.querySelector('.note-box');
    noteBox.contentEditable = 'false';
    noteBox.textContent = repair.notes.map(note => note.body).join('\n\n') || 'No updates yet.';
    noteBox.style.whiteSpace = 'pre-line';

    const preview = column.querySelector('[id="photo-preview"]');
    preview.replaceChildren();
    for (const photo of repair.photos) {
      const image = document.createElement('img');
      image.src = photo.url;
      image.alt = 'Repair photo';
      image.style.width = '100px';
      image.style.height = '100px';
      image.style.objectFit = 'cover';
      preview.appendChild(image);
    }
    if (!column.classList.contains('expanded')) column.querySelector('.collapsible')?.click();
  });

  // Fill the tracker capsule up to the current step
  const capsule = document.querySelector('.orders-capsule');
  const dividers = [...document.querySelectorAll('.capsule-divider')];
  function fillTracker() {
    const end = index < dividers.length ? parseFloat(dividers[index].style.left) : capsule.clientWidth;
    capsule.style.background = `linear-gradient(to right, #5b80dd 0 ${end}px, #edf6fc ${end}px)`;
  }
  fillTracker();
  new ResizeObserver(fillTracker).observe(capsule);
}

loadTracking();
