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
    if (!saved) return defaults();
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
  esc(s[0]) + "<small>" + money(s[1]) + ", " + s[2] + " мин</small>";
function menu() {
  selected = 0;
  return data[k].services.map((s) => "<p>" + label(s) + "</p>").join("");
}
function price() {
  return data[k].services[selected][1] + (extra ? data[k].fee : 0);
}
function buttons(list, group) {
  return (
    '<div class="three">' +
    list
      .map(
        (v, i) =>
          '<button class="opt g' +
          group +
          '" onclick="' +
          (group ? "time=" + i : "day=" + i + ";time=-1") +
          ';update()">' +
          v +
          "</button>",
      )
      .join("") +
    "</div>"
  );
}
function book() {
  const d = data[k];
  slots = d.slots.filter((s) => s[0] >= dateISO() && s[1].length);
  show(
    '<button class="link" onclick="profile()">← ' +
      names[k] +
      "</button><h1>Выберите услугу</h1><p>Мастер: " +
      esc(d.master) +
      "</p>" +
      d.services
        .map(
          (s, i) =>
            '<button class="opt svc" onclick="selected=' +
            i +
            ';update()">' +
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
                '" class="opt service" onclick="service=' +
                i +
                ';update()">' +
                pic([x, 434, 60, 60]) +
                "</button>",
            )
            .join("") +
          '</div><button class="opt service" onclick="service=3;update()">Своя идея</button><div id="own"><label>Рисунок или фото<input type="file" accept="image/*"></label></div><textarea aria-label="Пожелания" placeholder="Размер, место на теле и пожелания"></textarea>'
        : '<label><input type="checkbox" ' +
          (extra ? "checked" : "") +
          ' onchange="extra=this.checked;update()"> Снятие покрытия за ' +
          money(d.fee) +
          "</label>") +
      "<h2>Дата и время</h2>" +
      (slots.length
        ? buttons(
            slots.map((s) => dateLabel(s[0])),
            0,
          )
        : "<p>Свободных окон пока нет</p>") +
      '<div id="times"></div><button class="link" onclick="contact(true)">Не подходит время? В лист ожидания</button><div class="bar"><button id="next" class="cta" onclick="contact(false)"></button></div>',
  );
  update();
}
function update() {
  if (t) document.querySelector("#own").hidden = service !== 3;
  document.querySelector("#times").innerHTML =
    day < 0 ? "" : buttons(slots[day][1], 1);
  Object.entries({ svc: selected, service, g0: day, g1: time }).forEach(
    ([c, v]) =>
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
    '<button class="link" onclick="book()">← Назад</button><h1>' +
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
      '<label>Имя<input autocomplete="off"></label><label>Телефон<input type="tel" autocomplete="off"></label><small>Это макет. Используйте вымышленные данные. Данные не отправляются, оплата не проводится.</small><button class="cta" onclick="done(' +
      wait +
      ')">' +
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
      '</h2><button class="cta" onclick="book()">Изменить выбор</button>',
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
    '" oninput="draft[idx].' +
    bind +
    "=this." +
    (attrs.includes("number") ? "valueAsNumber" : "value") +
    ';dirty=true"></label>'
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
function addDate() {
  edit((d) => {
    let i = 1;
    while (d.slots.some((s) => s[0] === dateISO(i))) i++;
    d.slots.push([dateISO(i), ["12:00"]]);
  });
}
function panel(message = "") {
  const d = draft[idx],
    num = 'type="number" min="0" max="999999"';
  main.innerHTML =
    '<div class="admin"><header><strong>Лила</strong><button class="link" onclick="leave()">На сайт ↗</button></header><h1>Кабинет мастера</h1><p>Демо. Настройки сохраняются только в этом браузере.</p><div class="tabs">' +
    names
      .map(
        (n, i) =>
          '<button class="opt ' +
          (i === idx ? "sel" : "") +
          '" onclick="idx=' +
          i +
          ';panel()">' +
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
            ? '<button class="danger" onclick="edit(d=>d.services.splice(' +
              i +
              ',1))">Удалить услугу</button>'
            : "") +
          "</article>"
        );
      })
      .join("") +
    '<button class="link" onclick="addService()">+ Добавить услугу</button><div class="row">' +
    field("Предоплата, ₽", d.deposit, "deposit", num) +
    (idx ? field("Снятие, ₽", d.fee, "fee", num) : "") +
    "</div><h2>Свободные окна</h2><small>Укажите время начала каждого визита. Удалите дату, чтобы закрыть день.</small>" +
    d.slots
      .map(
        ([date, ts], i) =>
          "<article>" +
          field(
            "Дата",
            date,
            "slots[" + i + "][0]",
            'type="date" min="' + dateISO() + '"',
          ) +
          ts
            .map(
              (v, j) =>
                '<div class="row">' +
                field(
                  "Начало",
                  v,
                  "slots[" + i + "][1][" + j + "]",
                  'type="time"',
                ) +
                '<button class="danger" onclick="edit(d=>d.slots[' +
                i +
                "][1].splice(" +
                j +
                ',1))">Убрать</button></div>',
            )
            .join("") +
          '<div class="row"><button class="link" onclick="addTime(' +
          i +
          ')">+ Время</button><button class="danger" onclick="edit(d=>d.slots.splice(' +
          i +
          ',1))">Удалить дату</button></div></article>',
      )
      .join("") +
    '<button class="link" onclick="addDate()">+ Добавить дату</button><p><button class="danger" onclick="resetDemo()">Вернуть исходный макет</button></p><div class="bar"><small id="status" role="status">' +
    message +
    '</small><button class="cta" onclick="save()">Сохранить изменения</button></div></div>';
}
function addService() {
  edit((d) => d.services.push(["", 0, 60]));
  document
    .querySelectorAll("article input[maxlength]")
    .item(draft[idx].services.length - 1)
    .focus();
}
function addTime(i) {
  edit((d) => d.slots[i][1].push(""));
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
  if (location.hash === "#admin") {
    draft = structuredClone(data);
    panel();
    scrollTo(0, 0);
  } else home();
}
addEventListener("hashchange", route);
route();
