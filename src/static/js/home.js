const search = document.getElementById("search");
const items = [...document.querySelectorAll("[data-search]")];
const sections = [...document.querySelectorAll("[data-category]")];
const nothing = document.getElementById("nothing");

function filter() {
  const words = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  for (const item of items) item.hidden = !words.every((word) => item.dataset.search.includes(word));
  for (const section of sections) section.hidden = !section.querySelector("li:not([hidden])");
  nothing.hidden = sections.some((section) => !section.hidden);
}

search.addEventListener("input", filter);
search.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  const first = items.find((item) => !item.hidden);
  if (first) location.href = first.querySelector("a").href;
});
filter();
