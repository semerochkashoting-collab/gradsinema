
const API = "https://query-next.wikidata.org/sparql";
const PAGE_SIZE = 20;
const TIMEOUT = 25000;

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
SELECT DISTINCT ?film ?filmLabel ?date ?poster ?originalTitle ?sitelinks
WHERE {
  ?film wdt:P31 wd:Q11424;
        wikibase:sitelinks ?sitelinks.

  OPTIONAL { ?film wdt:P577 ?date. }
  OPTIONAL { ?film wdt:P18 ?poster. }
  OPTIONAL {
    ?film wdt:P1476 ?originalTitle.
    FILTER(LANG(?originalTitle) = "en" || LANG(?originalTitle) = "ru")
  }

  SERVICE wikibase:label {
    bd:serviceParam wikibase:language "ru,en".
  }
}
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
  el("more").hidden = false;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);

  try {
    const response = await fetch(
      API + "?query=" + encodeURIComponent(makeQuery()) + "&format=json",
      {
        headers: {
          Accept: "application/sparql-results+json"
        },
        signal: controller.signal
      }
    );

    if (!response.ok) {
      throw new Error("Ошибка сервера: " + response.status);
    }

    const data = await response.json();
    const rows = data.results.bindings;
    const existing = new Set(movies.map(movie => movie.id));

    for (const item of rows) {
      const id = item.film.value.split("/").pop();

      if (existing.has(id)) continue;
      existing.add(id);

      movies.push({
        id,
        title: item.filmLabel?.value || "Без названия",
        original: item.originalTitle?.value || "",
        year: item.date?.value?.slice(0, 4) || "",
        poster: item.poster?.value || "",
        popularity: Number(item.sitelinks?.value || 0),
        genres: []
      });
    }

    offset += PAGE_SIZE;
    hasMore = rows.length === PAGE_SIZE;

    updateFilters();
    render();

  } catch (error) {
    console.error("Ошибка Wikidata:", error);

    if (error.name === "AbortError") {
      el("status").textContent =
        "Wikidata отвечает слишком долго. Нажми «Повторить загрузку».";
    } else {
      el("status").textContent =
        "Не удалось загрузить фильмы. Нажми «Повторить загрузку».";
    }

    el("more").textContent = "Повторить загрузку";
    el("more").hidden = false;

  } finally {
    clearTimeout(timer);
    loading = false;
    el("more").disabled = false;
  }
}

function updateFilters() {
  const years = [...new Set(
    movies.map(movie => movie.year).filter(Boolean)
  )].sort().reverse();

  const oldYear = el("year").value;

  el("year").innerHTML =
    '<option value="">Все годы</option>' +
    years.map(year =>
      `<option value="${safe(year)}">${safe(year)}</option>`
    ).join("");

  el("year").value = oldYear;

  el("genre").innerHTML =
    '<option value="">Все жанры</option>';
}

function render() {
  const query = el("q").value.toLowerCase().trim();
  const year = el("year").value;

  const filtered = movies.filter(movie => {
    const names = (
      movie.title + " " + movie.original
    ).toLowerCase();

    return (!query || names.includes(query)) &&
           (!year || movie.year === year);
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
  el("more").textContent = "Показать ещё";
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
        <p class="note">
          Информация из Wikidata. Видео доступно только через легальные источники.
        </p>
      </div>
    </div>
  `;

  el("dlg").showModal();
});

["q", "year"].forEach(id => {
  el(id).addEventListener(
    id === "q" ? "input" : "change",
    () => {
      limit = 20;
      render();
    }
  );
});

el("genre").addEventListener("change", render);

el("more").onclick = async () => {
  if (hasMore && movies.length <= limit) {
    await loadMore();
  } else {
    limit += 20;
    render();
  }
};

el("close").onclick = () => el("dlg").close();
el("menu").onclick = () => el("nav").classList.toggle("open");

loadMore();
