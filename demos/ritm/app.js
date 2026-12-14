document.querySelectorAll(".question").forEach(
  (btn) =>
    (btn.onclick = () => {
      const answer = document.getElementById(btn.getAttribute("aria-controls"));
      answer.hidden = !answer.hidden;
      btn.setAttribute("aria-expanded", String(!answer.hidden));
    }),
);
const programs = [
  [
    "Старт",
    "Для новичков",
    "2294361.webp",
    "Коврик",
    "20–30 минут",
    "Начнёшь с приседаний и ягодичного моста. В течение недели добавишь планку и выпады. На первое занятие хватит 20 минут.",
  ],
  [
    "Силовые",
    "Гантели и штанга",
    "1552106.webp",
    "Гантели, штанга",
    "40–50 минут",
    "В разные дни ты работаешь над ногами, спиной и плечами. Записывай вес и число повторений, чтобы отслеживать прогресс.",
  ],
  [
    "Кардио",
    "Без прыжков дома",
    "1552108.webp",
    "Коврик или канаты в зале",
    "25–35 минут",
    "После каждой короткой серии упражнений будет передышка. Дома можно заниматься без прыжков, а в зале попробовать упражнения с канатами.",
  ],
  [
    "С тренером",
    "Разбор техники",
    "1552242.webp",
    "Инвентарь подберёте вместе",
    "Свой график",
    "Расскажи тренеру, где будешь заниматься и сколько времени у тебя есть. Он составит план, а потом каждую неделю будет смотреть твои видео и корректировать упражнения.",
  ],
];
const icons = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M231.16,166.63l-28.63-14.31A47.74,47.74,0,0,1,176,109.39V80a8,8,0,0,0-8-8,48.05,48.05,0,0,1-48-48,8,8,0,0,0-12.83-6.37L30.13,76l-.2.16a16,16,0,0,0-1.24,23.75L142.4,213.66a8,8,0,0,0,5.66,2.34H224a16,16,0,0,0,16-16V180.94A15.92,15.92,0,0,0,231.16,166.63ZM224,200H151.37L40,88.63l12.87-9.76,38.79,38.79A8,8,0,0,0,103,106.34L65.74,69.11l40-30.31A64.15,64.15,0,0,0,160,87.5v21.89a63.65,63.65,0,0,0,35.38,57.24L224,180.94ZM70.8,184H32a8,8,0,0,1,0-16H70.8a8,8,0,1,1,0,16Zm40,24a8,8,0,0,1-8,8H48a8,8,0,0,1,0-16h54.8A8,8,0,0,1,110.8,208Z"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M248,120h-8V88a16,16,0,0,0-16-16H208V64a16,16,0,0,0-16-16H168a16,16,0,0,0-16,16v56H104V64A16,16,0,0,0,88,48H64A16,16,0,0,0,48,64v8H32A16,16,0,0,0,16,88v32H8a8,8,0,0,0,0,16h8v32a16,16,0,0,0,16,16H48v8a16,16,0,0,0,16,16H88a16,16,0,0,0,16-16V136h48v56a16,16,0,0,0,16,16h24a16,16,0,0,0,16-16v-8h16a16,16,0,0,0,16-16V136h8a8,8,0,0,0,0-16ZM32,168V88H48v80Zm56,24H64V64H88V192Zm104,0H168V64h24V175.82c0,.06,0,.12,0,.18s0,.12,0,.18V192Zm32-24H208V88h16Z"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M128,40a96,96,0,1,0,96,96A96.11,96.11,0,0,0,128,40Zm0,176a80,80,0,1,1,80-80A80.09,80.09,0,0,1,128,216ZM173.66,90.34a8,8,0,0,1,0,11.32l-40,40a8,8,0,0,1-11.32-11.32l40-40A8,8,0,0,1,173.66,90.34ZM96,16a8,8,0,0,1,8-8h48a8,8,0,0,1,0,16H104A8,8,0,0,1,96,16Z"/></svg>',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M117.25,157.92a60,60,0,1,0-66.5,0A95.83,95.83,0,0,0,3.53,195.63a8,8,0,1,0,13.4,8.74,80,80,0,0,1,134.14,0,8,8,0,0,0,13.4-8.74A95.83,95.83,0,0,0,117.25,157.92ZM40,108a44,44,0,1,1,44,44A44.05,44.05,0,0,1,40,108Zm210.14,98.7a8,8,0,0,1-11.07-2.33A79.83,79.83,0,0,0,172,168a8,8,0,0,1,0-16,44,44,0,1,0-16.34-84.87,8,8,0,1,1-5.94-14.85,60,60,0,0,1,55.53,105.64,95.83,95.83,0,0,1,47.22,37.71A8,8,0,0,1,250.14,206.7Z"/></svg>',
];
const $ = (s) => document.querySelector(s);
programs.forEach(([name, desc], i) => {
  $("#cards").insertAdjacentHTML(
    "beforeend",
    '<a href="#program-' +
      i +
      '"><footer>' +
      icons[i] +
      "</footer><h3>" +
      name +
      "</h3><p>" +
      desc +
      "</p><small>" +
      programs[i][4] +
      "</small></a>",
  );
  $("#choice").insertAdjacentHTML(
    "beforeend",
    '<label><input type=radio name=program value="' +
      i +
      '" ' +
      (i === 0 ? "checked" : "") +
      ">" +
      name +
      "</label>",
  );
});
const price = (i) => (i === 3 ? "7 900 ₽" : "2 490 ₽");
for (let i of [0, 3])
  $("#plans").insertAdjacentHTML(
    "beforeend",
    "<article><h3>" +
      (i ? "С тренером" : "Самостоятельно") +
      "</h3><div class=price>" +
      price(i) +
      "</div><p>" +
      (i
        ? "Персональный план и четыре разбора техники по видео."
        : "12 занятий по одной программе. Три тренировки в неделю.") +
      '</p><br><a class=cta href="' +
      (i ? "#join-coach" : "#join-solo") +
      '">' +
      (i ? "Хочу с тренером" : "Выбрать программу") +
      "</a></article>",
  );

const days = document.querySelectorAll("#week button");
days.forEach(
  (b, i) =>
    (b.onclick = () => {
      days.forEach((x) => x.setAttribute("aria-pressed", x === b));
      $("#day").textContent = [
        "20 минут. Разминка, приседания и ягодичный мост. В конце лёгкая растяжка.",
        "25 минут. Упражнения на мышцы корпуса и планка с опорой на колени.",
        "30 минут. Шаги в сторону, выпады и повторение движений недели.",
      ][i];
    }),
);
days[0].click();
const menu = () =>
  $(".menu").setAttribute("aria-expanded", $("nav").classList.toggle("open"));
$(".menu").onclick = menu;
document.addEventListener("click", (e) => {
  if (!e.target.closest(".menu") && $("nav.open")) menu();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("nav.open")) menu();
});
$("form").oninput = () => ($("output").textContent = "");
$("form").onsubmit = (e) => {
  e.preventDefault();
  $("output").textContent =
    "Форма заполнена верно. Выбрана программа «" +
    programs[$("#choice input:checked").value][0] +
    "». Это демо, запись не создана.";
};
function updateTotal() {
  const i = Number($("#choice input:checked").value);
  $("#total").textContent =
    programs[i][0] + " за 4 недели (демо) — " + price(i);
}
$("#choice").onchange = updateTotal;
function selectedPlan(id) {
  if (id === "join-coach") return 3;
  const current = Number($("#choice input:checked").value);
  return current === 3 ? 0 : current;
}
function route() {
  let id = location.hash.slice(1),
    inner = $("#inner"),
    match = /^program-([0-3])$/.exec(id);
  $("#home").hidden = !!match;
  inner.hidden = !match;
  if (match) {
    let i = +match[1],
      [name, desc, pic, gear, time, intro] = programs[i];
    inner.innerHTML =
      '<a href="#programs">Все программы</a><div class=split><div><small>' +
      desc +
      "</small><h1>" +
      name +
      "</h1><p>" +
      intro +
      "</p><ul><li>" +
      gear +
      "</li><li>" +
      time +
      "</li><li>" +
      (i === 3 ? "4 разбора видео за 4 недели" : "12 тренировок за 4 недели") +
      "</li></ul><p>Цена за 4 недели (демо) " +
      price(i) +
      '</p><a class=cta href="#join">Записаться</a></div><img class=photo alt="" src="' +
      pic +
      '"></div>';
  }
  document.title = match
    ? programs[+match[1]][0] + " | RITM FIT"
    : "RITM FIT | Онлайн-тренировки";
  const options = document.querySelectorAll("#choice input");
  if (match || id === "join-coach" || id === "join-solo") {
    const selected = match ? Number(match[1]) : selectedPlan(id);
    options[selected].checked = true;
    $("output").textContent = "";
  }
  updateTotal();
  let target = document.getElementById(
    id === "join-coach" || id === "join-solo" ? "join" : id,
  );
  const destination = match
    ? inner
    : target?.tagName === "SECTION"
      ? target
      : null;
  if (destination) {
    destination.setAttribute("tabindex", "-1");
    destination.focus({ preventScroll: true });
  }
  if (!match && destination) destination.scrollIntoView();
  else scrollTo(0, 0);
}
document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (
    !link ||
    event.defaultPrevented ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  if (link.hash && link.hash === location.hash) {
    event.preventDefault();
    route();
  }
});
window.onhashchange = route;
route();
