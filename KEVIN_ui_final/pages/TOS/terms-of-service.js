const termsArticle = document.querySelector("#terms-article");
const termsContent = document.querySelector(".terms-content");
const termsSearchForm = document.querySelector("#terms-search-form");
const termsSearch = document.querySelector("#terms-search");
const termsSearchStatus = document.querySelector(".terms-search-status");
const termsNavigation = document.querySelector("#terms-navigation");

fetch("./terms-source.txt")
  .then((response) => {
    if (!response.ok) throw new Error("Unable to load terms");
    return response.text();
  })
  .then((source) => {
    const match = source.match(/const termsText = `([\s\S]*?)`;/);
    if (!match) throw new Error("Unable to read terms");

    const blocks = match[1].trim().split(/\n\s*\n/);
    blocks.shift();
    const fragment = document.createDocumentFragment();

    blocks.forEach((block, index) => {
      const lines = block.split("\n");
      const section = document.createElement("section");
      const heading = document.createElement("h2");
      heading.textContent = lines.shift();
      section.id = index === 0 ? "overview" : `section-${index}`;
      section.appendChild(heading);

      if (index > 0) {
        const link = document.createElement("a");
        link.href = `#${section.id}`;
        link.textContent = `Section ${index}`;
        link.setAttribute("aria-label", heading.textContent);
        termsNavigation.appendChild(link);
      }

      lines.forEach((line) => {
        if (!line.trim()) return;
        const paragraph = document.createElement("p");
        paragraph.textContent = line;
        section.appendChild(paragraph);
      });

      fragment.appendChild(section);
    });

    termsArticle.replaceChildren(fragment);
    if (window.location.hash) {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) target.scrollIntoView();
    }
  })
  .catch(() => {
    termsArticle.textContent =
      "The terms could not be loaded. Please refresh the page and try again.";
  });

termsSearchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = termsSearch.value.trim().toLowerCase();
  if (!query) {
    termsSearchStatus.hidden = true;
    termsContent.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  const match = Array.from(termsArticle.querySelectorAll("h2, p")).find(
    (element) => element.textContent.toLowerCase().includes(query),
  );
  termsSearchStatus.hidden = false;
  termsSearchStatus.textContent = match
    ? "First matching section shown below."
    : "No matching terms found.";
  if (match) match.scrollIntoView({ block: "start", behavior: "smooth" });
});
