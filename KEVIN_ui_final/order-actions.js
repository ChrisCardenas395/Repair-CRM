// Edit and Delete buttons for the Order Details pop-up.
// Uses selectedRepair, request, json, report, loadOrders, selectRepair,
// showOrderDetails and closeDetails from app.js, so load this file after app.js.

const editableFields = [
  ['detailName', 'Name', repair => repair.customer_name],
  ['detailEmail', 'Email', repair => repair.email],
  ['detailPhone', 'Phone', repair => repair.phone],
  ['detailBrand', 'Brand', repair => repair.brand],
  ['detailModel', 'Model', repair => repair.model],
  ['detailDeviceID', 'Device ID', repair => repair.model_number],
  ['detailSerial', 'Serial number', repair => repair.serial_number],
  ['detailComplaint', 'Complaint', repair => repair.customer_comments],
];

function makeButton(label, id) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  if (id) button.id = id;
  return button;
}

// Edit and Cancel edit go on the right, above the save message in the pop-up.
const editButton = makeButton('Edit', 'editDetailsBtn');
const cancelEditButton = makeButton('Cancel edit');
cancelEditButton.hidden = true;
const actionRow = document.createElement('div');
actionRow.className = 'form_actions';
actionRow.style.justifyContent = 'flex-end';
actionRow.append(cancelEditButton, editButton);
document.getElementById('details-save-message').before(actionRow);

// Delete goes in the bottom row of the pop-up, to the right of Close.
const deleteButton = makeButton('Delete order', 'deleteDetailsBtn');
const closeButton = document.querySelector('#detailsOverlay button[onclick="closeDetails()"]');
closeButton.parentElement.append(deleteButton);

let editing = false;

function startEditing() {
  editing = true;
  for (const [id, label, valueFrom] of editableFields) {
    const field = document.createElement('input');
    field.className = 'inline-edit-input';
    field.dataset.field = id;
    field.setAttribute('aria-label', label);
    field.value = valueFrom(selectedRepair) || '';
    document.getElementById(id).replaceChildren(field);
  }
  editButton.textContent = 'Save';
  cancelEditButton.hidden = false;
}

function stopEditing() {
  editing = false;
  editButton.textContent = 'Edit';
  cancelEditButton.hidden = true;
}

function editedValue(id) {
  return document.querySelector(`[data-field="${id}"]`).value.trim();
}

// Opening a different order always leaves edit mode.
const showDetailsWithoutEditing = showOrderDetails;
showOrderDetails = function (repair) {
  stopEditing();
  showDetailsWithoutEditing(repair);
};

editButton.addEventListener('click', async () => {
  if (!selectedRepair) return;
  if (!editing) return startEditing();

  const id = selectedRepair.repair_id;
  const changes = {
    customer: { name: editedValue('detailName'), email: editedValue('detailEmail'), phone: editedValue('detailPhone') },
    device: {
      brand: editedValue('detailBrand'),
      model: editedValue('detailModel'),
      model_number: editedValue('detailDeviceID'),
      serial_number: editedValue('detailSerial'),
    },
    customer_comments: editedValue('detailComplaint'),
  };
  if (!changes.customer.name || !changes.customer.email) {
    return report(new Error('Name and email are required.'));
  }

  editButton.disabled = true;
  try {
    await request(`/repairs/${id}`, json('PATCH', changes));
    await loadOrders();
    await selectRepair(id);
  } catch (error) {
    report(error);
  } finally {
    editButton.disabled = false;
  }
});

cancelEditButton.addEventListener('click', () => {
  if (selectedRepair) showOrderDetails(selectedRepair);
});

deleteButton.addEventListener('click', async () => {
  if (!selectedRepair) return;
  const id = selectedRepair.repair_id;
  if (!confirm(`Delete order #${id}? Its notes, parts, photos and history are deleted too. This cannot be undone.`)) return;

  deleteButton.disabled = true;
  try {
    await request(`/repairs/${id}`, { method: 'DELETE' });
    stopEditing();
    selectedRepair = null;
    closeDetails();
    await loadOrders();
  } catch (error) {
    report(error);
  } finally {
    deleteButton.disabled = false;
  }
});
