const root = document.querySelector("main"),
  dlg = document.querySelector("dialog"),
  glass = document.body.classList.contains("glass");
const defaults = {
  docs: ["Анна Волкова", "Илья Орлов"],
  services: ["Консультация", "Гигиена", "Лечение", "Имплантация"],
  prices: [1500, 5000, 6000, 45000],
  plans: [{}, {}],
};
let data = structuredClone(defaults);
try {
  const saved = JSON.parse(localStorage.getItem("formaLiquid"));
  const list = (a, size, check) => Array.isArray(a) && a.length === size && a.every(check);
  const text = v => typeof v === "string";
  const validPlan = plan => plan && typeof plan === "object" && !Array.isArray(plan)
    && Object.entries(plan).every(([date, times]) => /^[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}$/.test(date)
      && Array.isArray(times) && times.every(t => text(t) && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(t)));
  if (saved && list(saved.docs,2,text) && list(saved.services,4,text) &&
      list(saved.prices,4,v=>Number.isFinite(v) && v>=0) && list(saved.plans,2,validPlan)) data=saved;
} catch {}
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const photo = (coords) =>
  '<svg viewBox="' +
  coords +
  '" aria-hidden="true"><image href="art.webp" width="586" height="1050" preserveAspectRatio="none"/></svg>';
const logo = '<a class="logo" href="#home">ФОРМА</a>',
  portrait = (i) => photo(i ? "381 561 150 102" : "216 561 148 102");
const spec = ["Стоматолог-терапевт", "Стоматолог-хирург"];
function price(i) {
  return (i ? "от " : "") + data.prices[i].toLocaleString("ru") + " ₽";
}
function site() {
  root.innerHTML = `<section class="hero" id="home"><div class="wrap"><header>${logo}<nav><a href="#prices">Услуги и цены</a><a href="#team">Врачи</a><a href="#work">Работы</a><a href="#location">Контакты</a></nav><button class="primary mini" data-action="start">Записаться</button></header>
<div class="lead"><h1>Стоматология<br>в Москве</h1><p>Выберите врача и удобное время.<br>Если пока не знаете, с чего начать,<br>запишитесь на консультацию.</p><div class="actions"><button class="primary" data-action="start:0">На консультацию</button><a href="#prices">Все цены ↓</a></div></div></div>
<div class="wrap bottom row"><span>м. Белорусская</span><span>Ежедневно с 9:00 до 20:00</span><span class="note">Демо клиники</span></div></section>
<section class="paper" id="prices"><div class="wrap block split"><div class="pane"><h2>Услуги и цены</h2>${data.services.map((s, i) => `<button class="line go" data-action="start:${i}">${esc(s)}<span>${price(i)}</span></button>`).join("")}<small class="muted">Выберите услугу, чтобы увидеть свободное время.</small></div><div>${photo("302 362 228 143")}</div></div></section>
<section id="team" class="wrap doctors block"><div><h2>Наши врачи</h2><p class="muted">На первый приём можно записаться к любому из двух специалистов.</p></div>${data.docs.map((d, i) => `<article class="person">${portrait(i)}<div class="info"><h3>${esc(d)}</h3><p>${spec[i]}<br>Стаж ${i ? 12 : 9} лет</p><button data-action="start:0:${i}">Выбрать время</button></div></article>`).join("")}</section>
<section id="work" class="paper"><div class="wrap block split"><div><h2>До и после</h2><div class="compare"><i></i><input aria-label="Сравнить улыбку" type="range" min="0" max="100" data-compare></div><p class="muted">Передвиньте ползунок. Изображения созданы для демо.</p></div><div class="pane"><h2>Отзыв пациента</h2><p>«На консультации мне показали снимки и объяснили, как будет проходить лечение. Я заранее знала стоимость каждого этапа».</p><p class="muted">Мария, пример отзыва</p></div></div></section>
<section class="wrap block split"><div><h2>Первый визит</h2><details><summary>Как выбрать врача?</summary><p class="muted">В форме выберите консультацию. Посмотреть часы приёма можно у каждого врача.</p></details><details><summary>Можно ли изменить время?</summary><p class="muted">До подтверждения вернитесь к календарю и выберите новое окно.</p></details><details><summary>Нужна ли предоплата?</summary><p class="muted">Демонстрационная запись проходит без оплаты.</p></details></div><div id="location" class="pane">${photo("56 930 228 90")}<h3 style="margin-top:20px">Москва, ул. Лесная, 8</h3><p class="muted">Пример адреса, м. Белорусская</p><div class="actions"><button class="primary" data-action="start">Записаться</button><a href="https://yandex.ru/maps/?text=Москва%20Лесная%208" target="_blank" rel="noopener">Открыть карту</a></div></div></section>
<footer class="wrap row">${logo}<small class="note">Вымышленная клиника. Заявки не отправляются.</small><button data-action="admin">Кабинет персонала</button></footer>`;
}
let svc,
  doc,
  step,
  day,
  hour,
  month,
  days = new Set();
function firstMonth() {
  let d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1, 12);
}
function key(d) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
}
function dates() {
  let a = [],
    d = new Date(month);
  while (d.getMonth() === month.getMonth()) {
    a.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return a;
}
function hours(d) {
  return (
    data.plans[doc][key(d)] ??
    (d.getDay() === 0
      ? []
      : doc
        ? ["11:30", "15:00", "18:00"]
        : ["10:00", "14:00", "17:30"])
  ).filter((t) => {
    let x = new Date(d);
    x.setHours(...t.split(":").map(Number));
    return x > new Date();
  });
}
function calendar(admin) {
  let a = dates();
  return `<div class="row"><button aria-label="Предыдущий месяц" ${month <= firstMonth() ? "disabled" : ""} data-action="move:-1">←</button><b class="month">${month.toLocaleDateString("ru", { month: "long", year: "numeric" })}</b><button aria-label="Следующий месяц" data-action="move:1">→</button></div><div class="cal">${"Пн Вт Ср Чт Пт Сб Вс"
    .split(" ")
    .map((v) => "<small>" + v + "</small>")
    .join("")}${a
    .map((d, i) => {
      const available = hours(d).length > 0;
      const active = admin ? days.has(i) : day === i;
      const disabled = admin ? d < new Date().setHours(0, 0, 0, 0) : !available;
      const title =
        d.toLocaleDateString("ru", { day: "numeric", month: "long" }) +
        (available ? ", есть свободное время" : ", нет свободного времени");
      return `<button data-num="${i}" aria-label="${title}" aria-pressed="${active}" style="${i ? "" : "grid-column:" + (((d.getDay() + 6) % 7) + 1)}" ${disabled ? "disabled" : ""} class="${active ? "on" : ""}" data-action="pick:${i}"><span>${i + 1}</span><i aria-hidden="true" class="${available ? "dot" : ""}"></i></button>`;
    })
    .join(
      "",
    )}</div><div class="legend"><i class="dot"></i>Есть свободное время</div>`;
}
function move(n) {
  month.setMonth(month.getMonth() + n);
  day = null;
  hour = "";
  days.clear();
  refresh();
}
function pick(i) {
  if (dlg.open) {
    day = i;
    hour = "";
  } else if (days.has(i)) days.delete(i);
  else days.add(i);
  refresh();
}
function refresh() {
  if (dlg.open) render();
  else document.querySelector("#dates").innerHTML = calendar(true);
}
function start(s = -1, d = -1) {
  svc = s;
  doc = d;
  step = s < 0 ? 0 : d < 0 ? 1 : 2;
  month = firstMonth();
  day = null;
  hour = "";
  dlg.showModal();
  render();
}
function summary() {
  return `<div class="summary"><b>${esc(data.services[svc])}</b> <span style="float:right">${price(svc)}</span><br>${esc(data.docs[doc])}${day != null ? "<br>" + dates()[day].toLocaleDateString("ru", { day: "numeric", month: "long" }) + " в " + hour : ""}</div>`;
}
function render() {
  let html = "";
  if (step === 0)
    html = data.services
      .map(
        (s, i) =>
          `<button class="choice" data-action="start:${i}">${esc(s)}<small>${price(i)}</small></button>`,
      )
      .join("");
  if (step === 1)
    html = data.docs
      .map((d, i) =>
        svc && i !== Number(svc === 3)
          ? ""
          : `<button class="choice row" data-action="start:${svc}:${i}"><span class="avatar">${portrait(i)}</span><span>${esc(d)}<small>${spec[i]}</small></span></button>`,
      )
      .join("");
  if (step === 2)
    html = `<div class="muted">${esc(data.docs[doc])}<br>${esc(data.services[svc])}, ${price(svc)}</div>${calendar(false)}<div class="times">${
      day == null
        ? ""
        : hours(dates()[day])
            .map(
              (t) =>
                `<button class="${hour === t ? "on" : ""}" data-action="hour:${t}">${t}</button>`,
            )
            .join("")
    }</div>${hour ? '<button class="primary" data-action="next">Продолжить</button>' : '<small class="muted">' + (day == null ? "Выберите день с точкой" : "Выберите время") + "</small>"}`;
  if (step === 3)
    html =
      summary() +
      '<label>Имя<input class="field" placeholder="Например, Анна" autocomplete="off"></label><label>Телефон<input class="field" type="tel" placeholder="+7 (000) 000 00 00" autocomplete="off"></label><small class="muted">Это демо. Поля можно оставить пустыми.</small><button class="primary" data-action="next">Подтвердить запись</button>';
  if (step === 4)
    html =
      summary() +
      '<p>Пример подтверждения. Запись в клинику не создавалась.</p><button class="primary" data-action="close">Готово</button>';
  dlg.innerHTML = `<div class="row">${step && step < 4 ? '<button data-action="back">← Назад</button>' : "<b>ФОРМА</b>"}<small>${step < 4 ? "Шаг " + (step + 1) + " из 4" : "Демо"}</small><button data-action="close">Закрыть</button></div><h2>${["Выберите услугу", "Выберите врача", "Дата и время", "Проверьте запись", "Всё готово"][step]}</h2>${html}`;
}

function admin() {
  doc = 0;
  month = firstMonth();
  days.clear();
  root.innerHTML = `<section class="admin paper"><div class="wrap"><div class="row">${logo}<a href="#home">Вернуться на сайт</a></div><h2>Расписание врачей</h2><p class="muted">Демо. Настройки сохраняются в этом браузере.</p><div class="split"><div class="panel"><label>Врач<select class="field" data-change="choice">${data.docs.map((d, i) => '<option value="' + i + '">' + esc(d) + "</option>").join("")}</select></label><div id="dates">${calendar(true)}</div><div class="times"><button data-action="selectPeriod:true">Будни</button><button data-action="selectPeriod:false">Весь месяц</button></div><button data-action="clear">Снять выбор</button></div><div class="panel"><h3>Часы приёма</h3><p class="muted">Отметьте один или несколько дней в календаре. Новые часы заменят прежние.</p><div class="row hours-range"><label>Начало<input class="field" id="from" type="time" value="10:00"></label><label>Конец<input class="field" id="to" type="time" value="18:00"></label></div><label>Интервал<select class="field" id="period"><option value="30">30 минут</option><option value="60">1 час</option></select></label><button class="primary" data-action="applyPlan:false">Сохранить расписание</button><p style="margin-top:18px"><button data-action="applyPlan:true">Закрыть выбранные дни</button></p><p id="status" role="status"></p></div></div><h2>Врачи и услуги</h2><div class="panel">${data.docs.map((v, i) => `<label>${spec[i]}<input class="field name" maxlength="40" value="${esc(v)}"></label>`).join("")}${data.services.map((s, i) => `<div class="row"><label>Услуга<input class="field service" maxlength="45" value="${esc(s)}"></label><label>Цена, ₽<input class="field price" type="number" min="0" value="${data.prices[i]}"></label></div>`).join("")}<div class="row"><button class="primary" data-action="saveInfo">Сохранить и посмотреть</button><button data-action="reset">Сбросить демо</button></div></div></div></section>`;
}
function selectPeriod(work) {
  days.clear();
  dates().forEach((d, i) => {
    if (d >= new Date().setHours(0, 0, 0, 0) && (!work || d.getDay() % 6))
      days.add(i);
  });
  refresh();
}
function applyPlan(closed) {
  const msg = document.querySelector("#status"),
    a = document.querySelector("#from").valueAsNumber,
    b = document.querySelector("#to").valueAsNumber,
    inc = +document.querySelector("#period").value * 60000,
    ts = [];
  if (!days.size) {
    msg.textContent = "Выберите дни в календаре";
    return;
  }
  if (!closed) {
    if (!(a + inc <= b)) {
      msg.textContent = "Проверьте время начала и конца";
      return;
    }
    for (let n = a; n + inc <= b; n += inc)
      ts.push(new Date(n).toISOString().slice(11, 16));
  }
  for (const i of days) data.plans[doc][key(dates()[i])] = ts;
  localStorage.formaLiquid = JSON.stringify(data);
  refresh();
  msg.textContent = "Сохранено дней: " + days.size;
}
function saveInfo() {
  const vals = (c) =>
      Array.from(document.querySelectorAll("." + c), (e) => e.value.trim()),
    names = vals("name"),
    sv = vals("service"),
    pr = vals("price");
  if ([...names, ...sv, ...pr].includes("") || pr.some((n) => +n < 0))
    return alert("Проверьте названия и цены");
  Object.assign(data, { docs: names, services: sv, prices: pr.map(Number) });
  localStorage.formaLiquid = JSON.stringify(data);
  location.hash = "home";
}
function route() {
  if (dlg.open) dlg.close();
  if (location.hash === "#admin") {
    admin();
    scrollTo(0, 0);
  } else if (!root.querySelector(".hero")) {
    site();
    scrollTo(0, 0);
  }
}
addEventListener("hashchange", route);
route();
