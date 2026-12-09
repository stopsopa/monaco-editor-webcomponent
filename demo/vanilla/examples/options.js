const el = document.getElementById("diff");
const language = document.getElementById("language");
const theme = document.getElementById("theme");

function apply() {
  // attributes can be changed at any time
  el.setAttribute("language", language.value);

  // one theme per page: Monaco changes every editor on the page
  el.setAttribute("theme", theme.value);
}

language.addEventListener("change", apply);
theme.addEventListener("change", apply);

apply();
