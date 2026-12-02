const policySearch = document.querySelector(".policy-index-search");
const policySearchInput = document.querySelector("#policy-index-search");
const policyTopics = document.querySelectorAll(".policy-index-sidebar li");
const policyEmptyState = document.querySelector(".policy-index-empty");

function filterPolicyTopics() {
  const query = policySearchInput.value.trim().toLowerCase();
  let visibleCount = 0;

  policyTopics.forEach((topic) => {
    const matches = topic.textContent.toLowerCase().includes(query);
    topic.hidden = !matches;
    if (matches) visibleCount += 1;
  });

  policyEmptyState.hidden = visibleCount > 0;
}

policySearch.addEventListener("submit", (event) => {
  event.preventDefault();
  filterPolicyTopics();
});

policySearchInput.addEventListener("input", filterPolicyTopics);
