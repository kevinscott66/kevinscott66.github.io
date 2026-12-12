const modal = document.querySelector("#calendar");
let editing, bulk, month, chosen, hours, schedule;
function openCalendar(admin) {
  editing = admin;
  modal.classList.toggle("client", !admin);
  bulk = false;
  schedule = new Map(admin ? draft[idx].slots : slots);
  const start = admin ? dateISO() : slots[Math.max(day, 0)][0];
  month = new Date(start.slice(0, 7) + "-01T12:00");
  chosen = new Set(admin || day >= 0 ? [start] : []);
  hours = admin ? [...(schedule.get(start) || [])] : [];
  draw();
  modal.showModal();
  modal.scrollTop = 0;
}
function changeMonth(offset) {
  month.setMonth(month.getMonth() + offset);
  if (editing && !bulk) {
    const prefix = iso(month).slice(0, 7);
    const first = Array.from(schedule.keys())
      .sort()
      .find((d) => d.startsWith(prefix));
    chosen = new Set(first ? [first] : []);
    hours = first && editing ? [...schedule.get(first)] : [];
  }
  draw();
}
function iso(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function monthDays() {
  const date = new Date(month),
    list = [];
  while (date.getMonth() === month.getMonth()) {
    list.push(iso(date));
    date.setDate(date.getDate() + 1);
  }
  return list;
}
function setBulk() {
  bulk = !bulk;
  hours = [];
  chosen.clear();
  draw();
}
function selectDays(weekdays) {
  for (const d of monthDays())
    if (
      d >= dateISO() &&
      (!weekdays || ![0, 6].includes(new Date(d + "T12:00").getDay()))
    )
      chosen.add(d);
  draw();
}
function selectDate(d) {
  if (bulk) {
    if (chosen.has(d)) chosen.delete(d);
    else chosen.add(d);
  } else {
    chosen = new Set([d]);
    hours = editing ? [...(schedule.get(d) || [])] : [];
  }
  draw();
}
function draw() {
  const label = month.toLocaleDateString("ru", {
    month: "long",
    year: "numeric",
  });
  const days = monthDays();
  const date = editing ? [...chosen][0] : days.find(d => chosen.has(d));
  const grid = days
    .map((d, i) => {
      const active = schedule.has(d);
      return `<button data-day="${d}" aria-label="${dateLabel(d)}${active ? ", есть окна" : ""}" class="${active ? "available" : ""}" aria-pressed="${chosen.has(d)}" ${d < dateISO() || (!editing && !active) ? "disabled" : ""} style="${i ? "" : "grid-column:" + (((month.getDay() + 6) % 7) + 1)}" onclick="selectDate('${d}')">${i + 1}</button>`;
    })
    .join("");
  modal.innerHTML = `<div class="top row"><h2 id="heading">${editing ? "Расписание" : "Дата и время"}</h2><button class="link" onclick="modal.close()">Закрыть</button></div>
 ${editing ? '<div class="tabs"><button class="opt" aria-pressed="' + !bulk + '" onclick="if(bulk)setBulk()">Один день</button><button class="opt" aria-pressed="' + bulk + '" onclick="if(!bulk)setBulk()">Несколько дней</button></div>' : ""}
 <div class="row"><button aria-label="Предыдущий месяц" ${iso(month).slice(0, 7) <= dateISO().slice(0, 7) ? "disabled" : ""} onclick="changeMonth(-1)">‹</button><b>${label}</b><button aria-label="Следующий месяц" onclick="changeMonth(1)">›</button></div>
 <div class="grid7">${"Пн Вт Ср Чт Пт Сб Вс"
   .split(" ")
   .map((s) => "<small>" + s + "</small>")
   .join("")}${grid}</div>
 ${bulk ? '<div class="row"><button class="link" onclick="selectDays(true)">Будни</button><button class="link" onclick="selectDays(false)">Весь месяц</button><button class="link" onclick="chosen.clear();draw()">Снять выбор</button></div>' : !editing ? "<small>Точки показывают свободные дни. Выбранная дата выделена светлым.</small>" : "<small>Точкой отмечены дни со свободным временем</small>"}
 <p>${bulk ? "Выбрано дней: " + chosen.size : date ? dateLabel(date) : editing || days.some(d => schedule.has(d)) ? "Выберите день" : "В этом месяце свободных окон нет"}</p>
 <div id="options"></div>`;
  renderHours(date);
}
function renderHours(date) {
  const options = modal.querySelector("#options");
  if (!editing) {
    options.innerHTML =
      '<div class="three">' +
      (schedule.get(date) || [])
        .map(
          (v, i) =>
            `<button class="opt clock" aria-pressed="${slots[day]?.[0] === date && time === i}" onclick="chooseHour(${i})">${v}</button>`,
        )
        .join("") +
      "</div>";
    return;
  }
  if (!bulk && !date) return;
  options.innerHTML = `<div class="three">${hours.map((v, i) => `<button class="opt" aria-label="Убрать ${v}" onclick="hours.splice(${i},1);renderHours()">${v} ×</button>`).join("")}</div>
 <div class="row"><input type="time" aria-label="Время начала" id="startTime"><button class="link" onclick="insertHour()">+ Добавить</button></div>
 <div id="error" role="alert"></div>
 <small>${bulk ? "Часы добавятся к существующим окнам без повторов." : "Нажмите на время, чтобы убрать его."}</small>
 <button class="cta" onclick="applyHours()">${bulk ? "Добавить окна" : hours.length ? "Применить к дате" : "Закрыть день"}</button>
 ${bulk && chosen.size ? '<button class="danger" onclick="clearDays()">Закрыть выбранные дни</button>' : ""}`;
}
function chooseHour(i) {
  day = slots.findIndex((s) => chosen.has(s[0]));
  time = i;
  modal.close();
  update();
}
function report(text) {
  modal.querySelector("#error").textContent = text;
}
function insertHour() {
  const v = modal.querySelector("#startTime").value;
  if (!v) return report("Укажите время начала");
  if (hours.includes(v)) return report("Это время уже добавлено");
  hours.push(v);
  hours.sort();
  renderHours();
  return true;
}
function clearDays() {
  if (confirm("Удалить все окна за выбранные дни?")) finishHours(true);
}
function applyHours() {
  if (!chosen.size) return report("Выберите даты");
  if (modal.querySelector("#startTime").value && !insertHour()) return;
  if (bulk && !hours.length) return report("Добавьте время");
  if (
    chosen.has(dateISO()) &&
    hours.some((v) => new Date(dateISO() + "T" + v) <= new Date())
  )
    return report(
      "Для сегодняшнего дня выберите будущее время или уберите сегодня из выбора",
    );
  finishHours(false);
}
function finishHours(clear) {
  for (const d of chosen) {
    if (clear || !hours.length) schedule.delete(d);
    else
      schedule.set(
        d,
        [...new Set([...(bulk ? schedule.get(d) || [] : []), ...hours])].sort(),
      );
  }
  modal.close();
  edit((d) => (d.slots = [...schedule].sort(([a], [b]) => a.localeCompare(b))));
  document.querySelector("#status").textContent =
    "Расписание изменено. Сохраните изменения.";
}
addEventListener("hashchange", () => modal.close());
