const ways = [
  [
    "Что нужно мастерской",
    "Готовим материалы на месяц. Можно передать часть списка. Согласуйте количество с координатором до покупки.",
    [
      "Альбомы А4, 12 шт.",
      "Цветные карандаши, 8 наборов",
      "Кисти для рисования, 15 шт.",
    ],
    "Согласовать передачу",
  ],
  [
    "Поделитесь своим умением",
    "Предложите занятие на 40 минут. Воспитатель поможет подобрать формат для группы и будет рядом на встрече.",
    [
      "Опишите тему занятия",
      "Перечислите материалы",
      "Предложите удобный день",
    ],
    "Предложить занятие",
  ],
  [
    "Приходите регулярно",
    "Для книжного клуба ищем человека, готового встречаться с группой по вторникам. Начните со знакомства с командой.",
    [
      "Беседа с координатором",
      "Вводная встреча с воспитателем",
      "Согласование расписания",
    ],
    "Познакомиться с командой",
  ],
];
const $ = (s) => document.querySelector(s),
  buttons = [...document.querySelectorAll(".options button")];
function select(i) {
  buttons.forEach((b, j) => b.setAttribute("aria-pressed", j === i));
  const [title, body, items, cta] = ways[i];
  const section = $(".help article");
  const left = document.createElement("div"),
    right = document.createElement("div");
  function add(parent, tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    parent.append(el);
    return el;
  }
  add(left, "h3", title);
  add(left, "p", body);
  const ul = add(right, "ul", "");
  items.forEach((v) => add(ul, "li", v));
  const btn = add(right, "button", cta);
  btn.className = "btn";
  section.replaceChildren(left, right);
  btn.onclick = () => openForm(buttons[i].textContent);
}
function openForm(topic) {
  $("#topic").textContent = topic;
  $("#result").textContent = "";
  $("textarea").value = "";
  $("dialog").showModal();
}
$(".close").onclick = () => $("dialog").close();
if (buttons.length) {
  $("#ask").onclick = () => openForm("Вопрос координатору");
  buttons.forEach((b, i) => (b.onclick = () => select(i)));
  function route() {
    select(
      location.hash === "#volunteer" ? 2 : location.hash === "#lesson" ? 1 : 0,
    );
  }
  route();
  addEventListener("hashchange", route);
  $("#preview").onclick = () => {
    $("#result").textContent = [
      $("#topic").textContent,
      $("input").value.trim(),
      $("textarea").value.trim(),
      "Предпросмотр. Ничего не отправлено.",
    ]
      .filter(Boolean)
      .join("\n");
    $("#result").scrollIntoView({ block: "nearest" });
  };
}

document.querySelectorAll(".album button").forEach(
  (button) =>
    (button.onclick = () => {
      const img = button.querySelector("img");
      $(".gallery img").src = img.src;
      $(".gallery h3").textContent = img.alt;
      $(".gallery").showModal();
    }),
);
if (buttons.length) {
  const clear = () => {
    $("input").value = "";
    $("textarea").value = "";
    $("#result").textContent = "";
  };
  $("dialog").addEventListener("close", clear);
  addEventListener("pagehide", clear);
}
