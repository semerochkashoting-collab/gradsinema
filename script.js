
const API = "https://query.wikidata.org/sparql";
const PAGE_SIZE = 50;

let movies = [];
let offset = 0;
let loading = false;
let hasMore = true;
let limit = 20;

const el = id => document.getElementById(id);

const safe = value => String(value || "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

function posterUrl(file) {
  return "https://commons.wikimedia.org/wiki/Special:FilePath/" +
    encodeURIComponent(file.replaceAll(" ", "_")) + "?width=500";
}

function makeQuery() {
  return `
SELECT ?film ?filmLabel
       (SAMPLE(?dateValue) AS ?date)
       (SAMPLE(?posterValue) AS ?poster)
       (GROUP_CONCAT(DISTINCT ?genreName; SEPARATOR="|||") AS ?genres)
       (SAMPLE(?originalValue) AS ?originalTitle)
       (SAMPLE(?links) AS ?sitelinks)
WHERE {
  ?film wdt:P31/wdt:P279* wd:Q11424.

  OPTIONAL { ?film wdt:P577 ?dateValue. }
  OPTIONAL { ?film wdt:P18 ?posterValue. }
  OPTIONAL {
    ?film wdt:P136 ?genre.
    ?genre rdfs:label ?genreName.
    FILTER(LANG(?genreName) = "ru" || LANG(?genreName) = "en")
  }
  OPTIONAL { ?film wdt:P1476 ?originalValue. }

  ?film wikibase:sitelinks ?links.

  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "ru,en".
  }
}
GROUP BY ?film ?filmLabel
ORDER BY DESC(?sitelinks) DESC(?date) STR(?film)
LIMIT ${PAGE_SIZE}
OFFSET ${offset}
`;
}

async function loadMore() {
  if (loading || !hasMore) return;

  loading = true;
  el("status").textContent = "Загружаем фильмы…";
  el("more").disabled = true;

  try {
    const response = await fetch(
      API + "?query=" + encodeURIComponent(makeQuery()) + "&format=json",
      {
        headers: {
          Accept: "application/sparql-results+json"
        }
      }
    );

    if (!response.ok) {
      throw new Error("Ошибка сервера: " + response.status);
    }

    const data = await response.json();
    const batch = new Map();

    for (const item of data.results.bindings) {
      const id = item.film.value.split("/").pop();

      if (!batch.has(id)) {
        batch.set(id, {
          id,
          title: item.filmLabel?.value || "Без названия",
          original: item.originalTitle?.value || "",
          year: item.date?.value?.slice(0, 4) || "",
          poster: item.poster?.value || "",
          popularity: Number(item.sitelinks?.value || 0),
          genres: (item.genres?.value || "")
            .split("|||")
            .filter(Boolean)
        });
      }
    }

    const existing = new Set(movies.map(movie => movie.id));

    for (const movie of batch.values()) {
      if (!existing.has(movie.id)) {
        movies.push(movie);
      }
    }

    offset += PAGE_SIZE;
    hasMore = data.results.bindings.length >= PAGE_SIZE;

    updateFilters();
    render();

  } catch (error) {
    console.error("Ошибка загрузки каталога:", error);
    el("status").textContent =
      "Не удалось загрузить фильмы. Попробуй ещё раз. " +
      error.message;

  } finally {
    loading = false;
    el("more").disabled = !hasMore;
    el("more").hidden = !hasMore;
  }
}

function updateFilters() {
  const genres = [...new Set(
    movies.flatMap(movie => movie.genres)
  )].sort();

  const years = [...new Set(
    movies.map(movie => movie.year).filter(Boolean)
  )].sort().reverse();

  const oldGenre = el("genre").value;
  const oldYear = el("year").value;

  el("genre").innerHTML =
    '<option value="">Все жанры</option>' +
    genres.map(g => `<option value="${safe(g)}">${safe(g)}</option>`).join("");

  el("year").innerHTML =
    '<option value="">Все годы</option>' +
    years.map(y => `<option value="${safe(y)}">${safe(y)}</option>`).join("");

  el("genre").value = oldGenre;
  el("year").value = oldYear;
}

function render() {
  const query = el("q").value.toLowerCase().trim();
  const genre = el("genre").value;
  const year = el("year").value;

  const filtered = movies.filter(movie => {
    const names = (
      movie.title + " " + movie.original
    ).toLowerCase();

    return (
      (!query || names.includes(query)) &&
      (!genre || movie.genres.includes(genre)) &&
      (!year || movie.year === year)
    );
  });

  el("status").textContent =
    `Найдено ${filtered.length} из ${movies.length} загруженных фильмов`;

  el("grid").innerHTML = filtered.slice(0, limit).map(movie => `
    <button class="card" data-id="${safe(movie.id)}">
      ${
        movie.poster
          ? `<img class="poster" loading="lazy"
              src="${posterUrl(movie.poster)}"
              alt=""
              onerror="this.outerHTML='<div class=&quot;placeholder&quot;>G</div>'">`
          : '<div class="placeholder">G</div>'
      }
      <span class="title">${safe(movie.title)}</span>
      <span class="meta">${safe(movie.year || "Год не указан")}</span>
      ${
        movie.original &&
        movie.original.toLowerCase() !== movie.title.toLowerCase()
          ? `<span class="meta">${safe(movie.original)}</span>`
          : ""
      }
    </button>
  `).join("") || "<p>Ничего не найдено.</p>";

  el("more").hidden = !hasMore;
}

el("grid").addEventListener("click", event => {
  const button = event.target.closest("[data-id]");
  if (!button) return;

  const movie = movies.find(m => m.id === button.dataset.id);
  if (!movie) return;

  el("details").innerHTML = `
    <div class="detail">
      ${
        movie.poster
          ? `<img src="${posterUrl(movie.poster)}" alt="">`
          : '<div class="placeholder">G</div>'
      }
      <div>
        <small>GRADSINEMA</small>
        <h2>${safe(movie.title)}</h2>
        <p>Оригинальное название: ${safe(movie.original || "Не указано")}</p>
        <p>Год: ${safe(movie.year || "Не указан")}</p>
        <p>Жанры: ${safe(movie.genres.join(", ") || "Не указаны")}</p>
        <p class="note">
          Информация из Wikidata. Видео предоставляется только
          через легальные источники.
        </p>
      </div>
    </div>
  `;

  el("dlg").showModal();
});

["q", "genre", "year"].forEach(id => {
  el(id).addEventListener(
    id === "q" ? "input" : "change",
    () => {
      limit = 20;
      render();
    }
  );
});

el("more").onclick = async () => {
  limit += 20;

  if (limit > movies.length && hasMore) {
    await loadMore();
  } else {
    render();
  }
};

el("close").onclick = () => el("dlg").close();
el("menu").onclick = () => el("nav").classList.toggle("open");

loadMore();
