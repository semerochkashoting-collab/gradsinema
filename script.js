// Демонстрационные карточки. Замените названия и ссылки на материалы, которыми вы вправе делиться.
const movies = [
 {title:"Красная линия",year:"2025",genre:"action",genreName:"Боевик",desc:"Динамичная история о выборе, смелости и последствиях.",style:"p1"},
 {title:"За горизонтом",year:"2024",genre:"drama",genreName:"Драма",desc:"История о мечтах и втором шансе.",style:"p2"},
 {title:"План на вечер",year:"2025",genre:"comedy",genreName:"Комедия",desc:"Лёгкая комедия для хорошего настроения.",style:"p3"},
 {title:"Тёмный город",year:"2023",genre:"action",genreName:"Боевик",desc:"Город скрывает больше тайн, чем кажется.",style:"p4"},
 {title:"Новый рассвет",year:"2024",genre:"drama",genreName:"Драма",desc:"Трогательная история о семье и надежде.",style:"p5"},
 {title:"Последний поворот",year:"2025",genre:"action",genreName:"Боевик",desc:"Когда времени почти не осталось, важен каждый шаг.",style:"p6"},
 {title:"Соседи сверху",year:"2024",genre:"comedy",genreName:"Комедия",desc:"Неожиданные соседи и ещё более неожиданные события.",style:"p7"},
 {title:"Золотой билет",year:"2023",genre:"drama",genreName:"Драма",desc:"Одна возможность может изменить всё.",style:"p8"}
];
let currentFilter="all";
const grid=document.getElementById("movieGrid"), search=document.getElementById("search");
function render(){
 const q=search.value.trim().toLowerCase();
 const shown=movies.filter(m=>(currentFilter==="all"||m.genre===currentFilter)&&m.title.toLowerCase().includes(q));
 grid.innerHTML=shown.map(m=>`<article class="movie-card" data-title="${m.title}"><div class="poster ${m.style}"><span>${m.genreName.toUpperCase()} · ${m.year}</span></div><h3>${m.title}</h3><p>${m.genreName} · ${m.year}</p></article>`).join("");
 document.getElementById("empty").classList.toggle("hidden",shown.length!==0);
 grid.querySelectorAll(".movie-card").forEach(card=>card.addEventListener("click",()=>openMovie(movies.find(m=>m.title===card.dataset.title))));
}
function openMovie(m){
 document.getElementById("modalTitle").textContent=m.title;
 document.getElementById("modalDesc").textContent=m.desc;
 document.getElementById("modalArt").textContent="G";
 document.getElementById("modal").classList.remove("hidden");
}
document.getElementById("filters").addEventListener("click",e=>{
 const b=e.target.closest("button[data-filter]");if(!b)return;
 currentFilter=b.dataset.filter;
 document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));render();
});
search.addEventListener("input",render);
document.getElementById("closeModal").addEventListener("click",()=>document.getElementById("modal").classList.add("hidden"));
document.getElementById("modal").addEventListener("click",e=>{if(e.target.id==="modal")e.currentTarget.classList.add("hidden")});
document.getElementById("menuBtn").addEventListener("click",()=>document.getElementById("nav").classList.toggle("open"));
document.querySelectorAll("#nav a").forEach(a=>a.addEventListener("click",()=>document.getElementById("nav").classList.remove("open")));
render();