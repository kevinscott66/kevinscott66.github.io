function validSettings(d) {
  const amount = n => Number.isSafeInteger(n) && n >= 0 && n <= 999999;
  return typeof d.master === "string" && amount(d.fee) && amount(d.deposit)
    && Array.isArray(d.services) && d.services.length > 0
    && d.services.every(s => Array.isArray(s) && typeof s[0] === "string" && amount(s[1]) && amount(s[2]))
    && Array.isArray(d.slots) && d.slots.every(s => Array.isArray(s)
      && typeof s[0] === "string" && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s[0])
      && Array.isArray(s[1]) && s[1].every(t => typeof t === "string" && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(t)));
}
const key = "lila.demo.v1";
function dateISO(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function defaults() {
  return ["Ника", "Лиза"].map((master, i) => ({
    master,
    fee: i ? 300 : 0,
    deposit: i ? 500 : 0,
    services: i
      ? [
          ["Однотонное покрытие", 2500, 90],
          ["С простым дизайном", 2800, 110],
        ]
      : [
          ["Консультация", 0, 30],
          ["Мини-тату", 5000, 90],
        ],
    slots: [1, 2, 3].map((n) => [dateISO(n), ["10:00", "14:00", "16:00"]]),
  }));
}
function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (!Array.isArray(saved) || saved.length !== 2 || !saved.every(validSettings)) return defaults();
    for (const d of saved)
      d.slots = d.slots
        .map(([date, ts]) => [
          date,
          ts.filter((t) => new Date(date + "T" + t) > new Date()),
        ])
        .filter((s) => s[1].length);
    return saved;
  } catch {
    return defaults();
  }
}
let data = loadData(),
  draft,
  idx = 0,
  selected = 0,
  slots;
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (v) => (v ? Number(v).toLocaleString("ru") + " ₽" : "Бесплатно");
const dateLabel = (s) =>
  new Date(s + "T12:00").toLocaleDateString("ru", {
    day: "numeric",
    month: "short",
  });
const label = (s) =>
  '<span class="service-name">' + esc(s[0]) + '</span> <small class="service-info">' + money(s[1]) + ", " + s[2] + " мин</small>";
function menu() {
  selected = 0;
  return data[k].services.map((s) => "<p>" + label(s) + "</p>").join("");
}
function price() {
  return data[k].services[selected][1] + (extra ? data[k].fee : 0);
}
function book() {
  const d = data[k];
  slots = d.slots.filter((s) => s[0] >= dateISO() && s[1].length);
  show(
    '<button class="link" data-action="profile">← ' +
      names[k] +
      "</button><h1>Выберите услугу</h1><p>Мастер: " +
      esc(d.master) +
      "</p>" +
      d.services
        .map(
          (s, i) =>
            '<button class="opt svc" data-action="select:' + i + '">' +
            label(s) +
            "</button>",
        )
        .join("") +
      (t
        ? '<h2>Выберите эскиз</h2><div class="three">' +
          [275, 350, 425]
            .map(
              (x, i) =>
                '<button aria-label="' +
                ["Бабочка", "Змея", "Роза"][i] +
                '" class="opt service" data-action="sketch:' + i + '">' +
                pic([x, 434, 60, 60]) +
                "</button>",
            )
            .join("") +
          '</div><button class="opt service" data-action="sketch:3">Своя идея</button><div id="own"><label>Рисунок или фото<input type="file" accept="image/*"></label></div><textarea aria-label="Пожелания" placeholder="Размер, место на теле и пожелания"></textarea>'
        : '<label><input type="checkbox" ' +
          (extra ? "checked" : "") +
          ' data-change="choice"> Снятие покрытия за ' +
          money(d.fee) +
          "</label>") +
      "<h2>Дата и время</h2>" +
      (slots.length
        ? '<button class="opt" id="pick" data-action="openCalendar:false"></button>'
        : "<p>Свободных окон пока нет</p>") +
      '<button class="link" data-action="contact:true">Не подходит время? В лист ожидания</button><div class="bar"><button id="next" class="cta" data-action="contact:false"></button></div>',
  );
  update();
}
function update() {
  if (t) document.querySelector("#own").hidden = service !== 3;
  const pick = document.querySelector("#pick");
  if (pick)
    pick.textContent =
      time < 0 ? "Выбрать дату и время →" : when() + "   Изменить";
  Object.entries({ svc: selected, service }).forEach(([c, v]) =>
    document.querySelectorAll("." + c).forEach((b, i) => {
      b.classList.toggle("sel", v === i);
      b.setAttribute("aria-pressed", v === i);
    }),
  );
  const b = document.querySelector("#next");
  b.disabled = day < 0 || time < 0;
  b.textContent =
    (b.disabled ? "Выберите дату и время" : "Продолжить") +
    (price() ? " за " + money(price()) : "");
}
function when() {
  return dateLabel(slots[day][0]) + ", " + slots[day][1][time];
}
function contact(wait) {
  const d = data[k],
    sum = price(),
    dep = Math.min(sum, d.deposit);
  show(
    '<button class="link" data-action="book">← Назад</button><h1>' +
      (wait ? "Лист ожидания" : "Проверьте запись") +
      "</h1><p>" +
      esc(d.master) +
      ", " +
      esc(d.services[selected][0]) +
      (extra ? ", со снятием" : "") +
      "</p><h2>" +
      (wait ? "Когда вам удобно?" : when()) +
      "</h2>" +
      (wait
        ? '<textarea aria-label="Когда вам удобно" placeholder="Удобные дни и время"></textarea>'
        : "<p>" +
          money(sum) +
          (dep
            ? "<br>Предоплата " +
              money(dep) +
              "<br>Остаток " +
              (sum - dep) +
              " ₽"
            : "") +
          "<br>Бесплатная отмена за 24 часа</p>") +
      '<label>Имя<input autocomplete="off"></label><label>Телефон<input type="tel" autocomplete="off"></label><small>Это макет. Используйте вымышленные данные. Данные не отправляются, оплата не проводится.</small><button class="cta" data-action="done:' + wait + '">' +
      (wait ? "Встать в лист ожидания" : "Подтвердить запись") +
      "</button>",
  );
}
function done(wait) {
  show(
    "<small>Предпросмотр подтверждения</small><h1>" +
      (wait ? "Вы в листе ожидания" : "Вы записаны") +
      "</h1><p>" +
      names[k] +
      "</p><h2>" +
      (wait ? "Сообщим, когда появится место" : when()) +
      '</h2><button class="cta" data-action="book">Изменить выбор</button>',
  );
}

function field(text, v, bind, attrs = 'maxlength="55"') {
  return (
    "<label>" +
    text +
    "<input required " +
    attrs +
    ' value="' +
    esc(v) +
    '" data-field="' + bind + '"></label>'
  );
}
let dirty = false;
function edit(action) {
  const y = scrollY;
  action(draft[idx]);
  dirty = true;
  panel();
  scrollTo(0, y);
}
function panel(message = "") {
  const d = draft[idx],
    num = 'type="number" min="0" max="999999"';
  main.innerHTML =
    '<div class="admin"><header><strong>Лила</strong><button class="link" data-action="leave">На сайт ↗</button></header><h1>Кабинет мастера</h1><p>Демо. Настройки сохраняются только в этом браузере.</p><div class="tabs">' +
    names.slice(0,1)
      .map(
        (n, i) =>
          '<button class="opt ' +
          (i === idx ? "sel" : "") +
          '" data-action="direction:' + i + '">' +
          n +
          "</button>",
      )
      .join("") +
    "</div>" +
    field("Имя мастера", d.master, "master") +
    "<h2>Услуги</h2>" +
    d.services
      .map(([name, p, m], i) => {
        const path = "services[" + i + "]";
        return (
          "<article>" +
          field("Название услуги", name, path + "[0]") +
          '<div class="row">' +
          field("Цена, ₽", p, path + "[1]", num) +
          field("Минуты", m, path + "[2]", 'type="number" min="5" max="720"') +
          "</div>" +
          (d.services.length > 1
            ? '<button class="danger" data-action="removeService:' + i + '">Удалить услугу</button>'
            : "") +
          "</article>"
        );
      })
      .join("") +
    '<button class="link" data-action="addService">+ Добавить услугу</button><div class="row">' +
    field("Предоплата, ₽", d.deposit, "deposit", num) +
    (idx ? field("Снятие, ₽", d.fee, "fee", num) : "") +
    "</div><h2>Свободные окна</h2><small>Дней в расписании: " +
    d.slots.length +
    ". Свободных окон: " +
    d.slots.reduce((a, s) => a + s[1].length, 0) +
    '</small><button class="opt" data-action="openCalendar:true">Открыть календарь →</button><p><button class="danger" data-action="resetDemo">Вернуть исходный макет</button></p><div class="bar"><small id="status" role="status">' +
    message +
    '</small><button class="cta" data-action="save">Сохранить изменения</button></div></div>';
}
function addService() {
  edit((d) => d.services.push(["", 0, 60]));
  document
    .querySelectorAll("article input[maxlength]")
    .item(draft[idx].services.length - 1)
    .focus();
}
function leave() {
  if (!dirty || confirm("Выйти без сохранения?")) location.hash = "";
}
function save() {
  for (let n = 0; n < 2; n++) {
    const d = draft[n];
    let err = "";
    if (
      !d.master.trim() ||
      d.services.some(
        ([s, p, m]) =>
          !s.trim() ||
          !Number.isInteger(p) ||
          p < 0 ||
          p > 999999 ||
          !Number.isInteger(m) ||
          m < 5 ||
          m > 720,
      )
    )
      err = "Проверьте имя, услуги, цены и длительность от 5 до 720 минут.";
    if (
      ![d.deposit, d.fee].every(
        (x) => Number.isInteger(x) && x >= 0 && x <= 999999,
      )
    )
      err = "Проверьте суммы в рублях.";
    if (new Set(d.slots.map((s) => s[0])).size !== d.slots.length)
      err = "Дата повторяется. Добавьте время в одну карточку.";
    for (const [date, ts] of d.slots) {
      if (
        !date ||
        date < dateISO() ||
        !ts.length ||
        ts.some((x) => !x || new Date(date + "T" + x) <= new Date())
      )
        err = "Укажите будущие даты и время или удалите пустой день.";
      if (new Set(ts).size !== ts.length)
        err = "Время повторяется. Уберите лишнее окно.";
    }
    if (err) {
      idx = n;
      panel(err);
      return;
    }
    d.slots.sort((a, b) => a[0].localeCompare(b[0]));
    d.slots.forEach((s) => s[1].sort());
  }
  try {
    localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    panel("Браузер заблокировал сохранение.");
    return;
  }
  data = structuredClone(draft);
  dirty = false;
  panel("Сохранено в этом браузере");
  scrollTo(0, 0);
}
function resetDemo() {
  if (confirm("Вернуть стандартные услуги и расписание обоих направлений?")) {
    draft = defaults();
    save();
  }
}
function route() {
  dirty = false;
  data = loadData();
  const master = location.hash === "#master";
  const live = master || location.hash === "#nails";
  main.classList.toggle("live", live);
  if (live) {
    main.innerHTML = '<nav><a href="#home">К направлениям</a>' +
      (master ? '<a href="#nails">Маникюр</a>' : '<a href="#master">Кабинет мастера</a>') +
      '</nav>';
    const frame = document.createElement('iframe');
    frame.title = master ? "Кабинет мастера" : "Маникюр";
    frame.src = "https://lila-68180109.dobropalm.workers.dev/" + (master ? "admin" : "");
    main.append(frame);
    scrollTo(0,0);
    return;
  }
  if (location.hash === "#admin") {
    idx = 0;
    draft = structuredClone(data);
    panel();
    scrollTo(0, 0);
  } else home();
}
addEventListener("hashchange", route);
route();
