const searchForm = document.querySelector(".search-form");
const searchInput = document.querySelector("#workspace-search");
const customerRequest = document.querySelector(".customer-request");
const emptyState = document.querySelector(".empty-state");
const closeRequestButton = document.querySelector(".close-request");
const createOrderButton = document.querySelector(".create-order");
const workColumnButtons = document.querySelectorAll(".add-work-item");

function updateSearchResults(query) {
  const normalizedQuery = query.trim().toLowerCase();
  const searchableText = customerRequest.dataset.searchable || "";
  const isMatch = !normalizedQuery || searchableText.includes(normalizedQuery);

  customerRequest.hidden = !isMatch;
  if (emptyState) emptyState.hidden = isMatch;

  console.log("__ANIMA_DBG__ Search state updated", {
    query: normalizedQuery,
    isMatch,
  });
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  console.log("__ANIMA_DBG__ Search submitted", {
    query: searchInput.value,
  });
  updateSearchResults(searchInput.value);
});

searchInput.addEventListener("input", () => {
  updateSearchResults(searchInput.value);
});

closeRequestButton.addEventListener("click", () => {
  customerRequest.hidden = true;
  if (emptyState) {
    emptyState.textContent = "No customer requests available.";
    emptyState.hidden = false;
  }
  console.log("__ANIMA_DBG__ Customer request closed");
});

createOrderButton.addEventListener("click", () => {
  console.log("__ANIMA_DBG__ Create order selected");
});

workColumnButtons.forEach((button, index) => {
  button.addEventListener("click", () => {
    const column = button.closest(".work-column");

    if (column.querySelector(".work-item")) {
      console.log("__ANIMA_DBG__ Workspace item already exists", {
        column: index + 1,
      });
      return;
    }

    const item = document.createElement("div");
    item.className = "work-item";
    item.textContent = "New Work Item";
    column.appendChild(item);

    console.log("__ANIMA_DBG__ Workspace item added", {
      column: index + 1,
    });
  });
});

// --------------------------COLLAPSE----------------------------- */
var coll = document.getElementsByClassName("collapsible");
var i;

for (i = 0; i < coll.length; i++) {
  coll[i].addEventListener("click", function() {
    this.classList.toggle("active");
    var content = this.nextElementSibling;
    var column = this.closest(".work-column");
    if (content.style.display === "block") {
      content.style.display = "none";
      column.classList.remove("expanded");
      column.classList.add("collapsed");
    } else {
      content.style.display = "block";
      column.classList.remove("collapsed");
      column.classList.add("expanded");
    }
  });
}
// --------------------------COLLAPSE----------------------------- */

// ----------------------------PHOTO----------------------------- */

const input = document.getElementById('photo-input');
const preview = document.getElementById('photo-preview');

input.addEventListener('change', function() {
  preview.innerHTML = '';

  const files = this.files;

  Array.from(files).forEach(file => {
    if (file.type.startsWith('image/')) {
      const img = document.createElement('img');

      img.src = URL.createObjectURL(file);
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.objectFit = 'cover';

      preview.appendChild(img);
    }
  });
});
// ----------------------------PHOTO----------------------------- */

// --------------------------POP UP MENU------------------------- */
document.getElementById("date-picker").valueAsDate = new Date();

// Track active order data and card element for inline editing & deletion
let activeOrderData = null;
let activeOrderCard = null;
let isEditingDetails = false;

// Create Order & Order Details Pop up Menu
function openForm() {
  document.getElementById("popupOverlay").style.display = "flex";
}

function closeForm() {
  document.getElementById("popupOverlay").style.display = "none";
}

function closeDetails() {
  // Reset back to read-only spans if closed while editing
  if (isEditingDetails && activeOrderData) {
    renderDetailsReadOnly(activeOrderData);
  }
  document.getElementById("detailsOverlay").style.display = "none";
}

function renderDetailsReadOnly(orderData) {
  isEditingDetails = false;

  const editBtn = document.getElementById("editDetailsBtn");
  if (editBtn) {
    editBtn.textContent = "Edit";
    editBtn.classList.remove("is-saving");
  }

  document.getElementById("detailHeader").textContent = `${orderData.deviceType} for ${orderData.firstName}`;
  document.getElementById("detailSubHeader").textContent = `Order #${orderData.deviceID}`;
  document.getElementById("detailPLink").textContent = `Personalized Link: `;

  const fieldMap = {
    detailFirstName: orderData.firstName,
    detailLastName: orderData.lastName,
    detailEmail: orderData.email,
    detailPhone: orderData.phone,
    detailDeviceType: orderData.deviceType,
    detailBrand: orderData.brand,
    detailModel: orderData.model,
    detailDeviceID: orderData.deviceID,
    detailSerial: orderData.serialNumber,
    detailComplaint: orderData.complaint,
  };

  Object.entries(fieldMap).forEach(([id, value]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  });
}

function showOrderDetails(orderData, cardElement) {
  activeOrderData = orderData;
  activeOrderCard = cardElement;
  renderDetailsReadOnly(orderData);
  document.getElementById("detailsOverlay").style.display = "flex";
}

function toggleEditDetails() {
  if (!activeOrderData) return;

  const editBtn = document.getElementById("editDetailsBtn");
  const fieldSpans = document.querySelectorAll("#detailsOverlay [data-field]");

  // First click: turn read-only spans into editable inputs
  if (!isEditingDetails) {
    isEditingDetails = true;
    editBtn.textContent = "Save";
    editBtn.classList.add("is-saving");

    fieldSpans.forEach((span) => {
      const key = span.dataset.field;
      const input = document.createElement("input");
      input.type = key === "email" ? "email" : "text";
      input.className = "inline-edit-input";
      input.value = activeOrderData[key] || "";
      input.required = true;

      span.textContent = "";
      span.appendChild(input);
    });

    const firstInput = document.querySelector("#detailsOverlay .inline-edit-input");
    if (firstInput) firstInput.focus();
    return;
  }

  // Second click: validate inputs, save changes, and return to read-only view
  const inputs = document.querySelectorAll("#detailsOverlay .inline-edit-input");
  for (const input of inputs) {
    if (!input.reportValidity()) return;
  }

  fieldSpans.forEach((span) => {
    const key = span.dataset.field;
    const input = span.querySelector("input");
    if (input) {
      activeOrderData[key] = input.value.trim();
    }
  });

  // Update the card label on the board
  if (activeOrderCard) {
    activeOrderCard.innerHTML = `<strong>${activeOrderData.deviceType}</strong><br>`;
  }

  renderDetailsReadOnly(activeOrderData);
}

function deleteActiveOrder() {
  if (!activeOrderCard) return;

  const confirmDelete = confirm(
    `Are you sure you want to delete Order #${activeOrderData.deviceID} (${activeOrderData.deviceType})?`
  );
  if (!confirmDelete) return;

  // Remove the card from whichever column or sidebar it currently sits in
  activeOrderCard.remove();

  // Clear active references and close the modal
  activeOrderData = null;
  activeOrderCard = null;
  isEditingDetails = false;
  document.getElementById("detailsOverlay").style.display = "none";
}

//Prevent the form from refreshing the page
document.getElementById("repairOrderForm").addEventListener("submit", function (event) {
  event.preventDefault();

  const orderData = {
    firstName: document.getElementById("first_name").value.trim(),
    lastName: document.getElementById("last_name").value.trim(),
    email: document.getElementById("email").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    deviceType: document.getElementById("deviceType").value.trim(),
    brand: document.getElementById("brand").value.trim(),
    deviceID: document.getElementById("deviceID").value.trim(),
    model: document.getElementById("model").value.trim(),
    serialNumber: document.getElementById("serialNumber").value.trim(),
    complaint: document.getElementById("complaint").value.trim(),
  };

  // Create the new order card element
  const newCard = document.createElement("button");
  newCard.type = "button";
  newCard.draggable = true;
  newCard.className = "order-card"; // Uses your existing .order-card styling
  newCard.id = "order-" + Date.now(); // Unique ID for drag referencing

  // Order Cards display name
  newCard.innerHTML = `
    <strong>${orderData.deviceType}</strong><br>
  `;

  // Set up the drag start event
  newCard.addEventListener("dragstart", function (event) {
    event.dataTransfer.setData("text/plain", event.target.id);
    event.target.style.opacity = "0.4";
  });

  newCard.addEventListener("dragend", function (event) {
    event.target.style.opacity = "1";
  });

  //Display full details when clicked
  newCard.addEventListener("click", function () {
    // Highlight the active card in the sidebar
    document.querySelectorAll(".orders-sidebar .order-card").forEach((card) => {
      card.classList.remove("active");
    });
    newCard.classList.add("active");

    // Populate and open the details pop-up
    showOrderDetails(orderData, newCard);
  });

  // Insert the new card directly above the "Create New Order" button
  // Because it inserts right before the button, older cards stay above it and get pushed to the top
  const sidebar = document.querySelector(".orders-sidebar");
  const createBtn = document.querySelector(".create-order");
  sidebar.insertBefore(newCard, createBtn);

  // Clear the form fields and close the pop-up
  event.target.reset();
  closeForm();
});
// Create Order & Order Details Pop up Menu End
// --------------------------POP UP MENU------------------------- */

// -------------------------- DRAG AND DROP for Columns -----------------------------
const workColumns = document.querySelectorAll(".work-column");

workColumns.forEach((column) => {
  column.addEventListener("dragover", function (event) {
    event.preventDefault(); // Necessary to allow dropping
  });

  column.addEventListener("drop", function (event) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain");
    const draggableElement = document.getElementById(id);
    
    // Find the .content container inside the target column
    const dropZone = column.querySelector(".content");
    if (draggableElement && dropZone) {
      dropZone.appendChild(draggableElement);
    }
  });
});
// -------------------------- DRAG AND DROP for Columns -----------------------------
