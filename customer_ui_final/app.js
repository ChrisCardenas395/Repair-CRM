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
  emptyState.hidden = isMatch;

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
  emptyState.textContent = "No customer requests available.";
  emptyState.hidden = false;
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

// -------------------------- ORDER TRACKER ------------------------- */
const workColumns = document.querySelector(".work-columns");
const ordersStrip = document.querySelector(".orders-strip");

const dividers = [
  document.querySelector(".capsule-divider-one"),
  document.querySelector(".capsule-divider-two"),
  document.querySelector(".capsule-divider-three"),
  document.querySelector(".capsule-divider-four"),
  document.querySelector(".capsule-divider-five")
];

function updateOrdersLayout() {
  const columns = [...workColumns.querySelectorAll(".work-column")];

  let currentWidth = 20;

  columns.forEach((column, index) => {
    currentWidth += column.getBoundingClientRect().width;

    if (index < dividers.length) {
      dividers[index].style.left = `${currentWidth}px`;
    }

    currentWidth += 18; // Column gap
  });

  const totalWidth = columns.reduce(
    (sum, column) => sum + column.getBoundingClientRect().width,
    0
  );

  ordersStrip.style.width = `${totalWidth + (columns.length - 1) * 18}px`;
}

const observer = new ResizeObserver(updateOrdersLayout);

workColumns.querySelectorAll(".work-column").forEach(column => {
  observer.observe(column);
});

updateOrdersLayout();
// -------------------------- ORDER TRACKER ------------------------- */


// ---------------------------------FAQ PAGE (Problem for later) ------------------------------------ //
// const policiesLink = document.querySelector(".navigation-policies");
// const homeLink = document.querySelector(".navigation-home");

// const policiesPage = document.getElementById("policies");
// const workspaceTitle = document.getElementById("workspace-title");

// function showPoliciesPage(event) {
//   event.preventDefault();

//   if (!policiesPage) {
//     console.error("Policies page element not found!");
//     return;
//   }

//   policiesPage.hidden = false;

//   if (workspaceTitle) workspaceTitle.hidden = true;
//   if (workColumns) workColumns.hidden = true;
// }

// function showHomePage(event) {
//   event.preventDefault();

//   if (policiesPage) policiesPage.hidden = true;
//   if (workspaceTitle) workspaceTitle.hidden = false;
//   if (workColumns) workColumns.hidden = false;
// }

// if (policiesLink) {
//   policiesLink.addEventListener("click", showPoliciesPage);
// } else {
//   console.error("Policies navigation link not found!");
// }

// if (homeLink) {
//   homeLink.addEventListener("click", showHomePage);
// } else {
//   console.error("Home navigation link not found!");
// }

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
