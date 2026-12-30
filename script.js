
const API = "https://www.wikidata.org/w/api.php";
const PAGE_SIZE = 20;
const SEARCH_LIMIT = 50;

const searches = [
  { text: "фильм", lang: "ru" },
  { text: "кинофильм", lang: "ru" },
  { text: "film", lang: "en" },
  { text: "movie", lang: "en" },
  { text: "feature film", lang: "en" }
];

let movies = [];
let loading = false;
let hasMore = true;
let limit = 20;
let searchIndex = 0;
let searchContinue = null;
const seen = new Set();

const el = id => document.getElementById(id);

function safe(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function posterUrl(file) {
  return "https://commons.wikimedia.org/wiki/Special:FilePath/" +
    encodeURIComponent(file.replaceAll(" ", "_")) + "?width=500";
}

async function apiRequest(params) {
  const url = new URL(API);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined) {
      url.searchParams.set(key, value);
    }
  });

  url.searchParams.set("origin", "*");

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error("Ошибка Wikidata: " + response.status);
  }

  const data = await response.json();

  if (data.error) {
    throw new Error(data.error.info || "Ошибка API");
  }

  return data;
}

function claimValue(entity, property) {
  const claims = entity.claims?.[property] || [];
  for (const claim of claims) {
    const value = claim.mainsnak?.datavalue?.value;
    if (value !== undefined) return value;
  }
  return null;
}

function getYear(entity) {
  const date = claimValue(entity, "P577");
  if (!date?.time) return "";
  const match = date.time.match(/[+-]?(\d{4})-/);
  return match ? match[1] : "";
}

function isFilm(entity) {
  const claims = entity.claims?.P31 || [];
  return claims.some(claim =>
    claim.mainsnak?.datavalue?.value?.id === "Q11424"
  );
}

function convertFilm(entity) {
  const ru = entity.labels?.ru?.value || "";
  const en = entity.labels?.en?.value || "";
  const original = claimValue(entity, "P1476");
  const poster = claimValue(entity, "P18");

  return {
    id: entity.id,
    title: ru || en || entity.id,
    original: original?.text || en || "",
    year: getYear(entity),
    poster: typeof poster === "string" ? poster : "",
    genres: []
  };
}

async function getNextCandidates() {
  let attempts = 0;

  while (searchIndex < searches.length && attempts < 8) {
    const current = searches[searchIndex];

    const params = {
      action: "wbsearchentities",
      search: current.text,
      language: current.lang,
      uselang: current.lang,
      type: "item",
      limit: SEARCH_LIMIT,
      format: "json"
    };

    if (searchContinue !== null) {
      params.continue = searchContinue;
    }

    const result = await apiRequest(params);
    const ids = (result.search || []).map(item => item.id);

    searchContinue = result["search-continue"] ?? null;

    if (searchContinue === null) {
      searchIndex++;
    }

    attempts++;

    if (!ids.length) continue;

    const details = await apiRequest({
      action: "wbgetentities",
      ids: ids.join("|"),
      props: "labels|claims",
      languages: "ru|en",
      languagefallback: "1",
      format: "json"
    });

    const found = Object.values(details.entities || {})
      .filter(entity => entity && entity.id && isFilm(entity))
      .map(convertFilm)
      .filter(movie => !seen.has(movie.id));

    for (const movie of found) {
      seen.add(movie.id);
    }

    if (found.length) return found;
  }

  return [];
}

async function loadMore() {
  if (loading || !hasMore) return;

  loading = true;
  el("more").disabled = true;
  el("more").textContent = "Загружаем…";
  el("status").textContent = "Ищем фильмы в Wikidata…";

  try {
    let added = 0;
    let attempts = 0;

    while (added < PAGE_SIZE && attempts < 15) {
      const batch = await getNextCandidates();
      attempts++;

      if (!batch.length) {
        if (searchIndex >= searches.length) break;
        continue;
      }

      movies.push(...batch);
      added += batch.length;
    }

    hasMore = searchIndex < searches.length || added > 0;

    updateFilters();
    render();

    if (!added && movies.length === 0) {
      el("status").textContent =
        "Фильмы не найдены. Попробуй обновить страницу.";
    }

  } catch (error) {
    console.error("Gradsinema:", error);
    el("status").textContent =
      "Не удалось загрузить фильмы: " + error.message;
    el("more").textContent = "Повторить загрузку";
    el("more").hidden = false;

  } finally {
    loading = false;
    el("more").disabled = false;

    if (hasMore) {
      el("more").textContent = "Показать ещё";
      el("more").hidden = false;
    } else {
      el("more").hidden = true;
    }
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
}

el("grid").addEventListener("click", event => {
  const button = event.target.closest("[data-id]");
  if (!button) return;

  const movie = movies.find(item => item.id === button.dataset.id);
  if (!movie) return;

  const kinopoiskUrl =
    "https://www.kinopoisk.ru/index.php?kp_query=" +
    encodeURIComponent(movie.title);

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
          Информация из Wikidata. Видео предоставляется через легальные источники.
        </p>

        <a
          href="${kinopoiskUrl}"
          target="_blank"
          rel="noopener noreferrer"
          style="
            display:inline-block;
            margin-top:15px;
            padding:12px 18px;
            background:#e50914;
            color:white;
            border-radius:8px;
            text-decoration:none;
            font-weight:bold;
          "
        >
          ▶ Смотреть на Кинопоиске
        </a>
      </div>
    </div>
  `;

  el("dlg").showModal();
});

el("more").onclick = async () => {
  if (movies.length < limit || movies.length === 0) {
    await loadMore();
  } else {
    limit += PAGE_SIZE;
    render();

    if (limit > movies.length && hasMore) {
      await loadMore();
    }
  }
};

el("q").addEventListener("input", () => {
  limit = 20;
  render();
});

el("year").addEventListener("change", () => {
  limit = 20;
  render();
});

el("genre").addEventListener("change", render);

el("close").onclick = () => el("dlg").close();
el("menu").onclick = () => el("nav").classList.toggle("open");

loadMore();
