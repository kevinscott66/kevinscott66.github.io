document.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const [name, arg] = button.dataset.action.split(":");
  const i = Number(arg);
  switch (name) {
    case "home": return home();
    case "openDir": return openDir(i);
    case "profile": return profile();
    case "book": return book();
    case "contact": return contact(arg === "true");
    case "done": return done(arg === "true");
    case "select": selected = i; return update();
    case "sketch": service = i; return update();
    case "leave": return leave();
    case "direction": idx = i; return panel();
    case "save": return save();
    case "resetDemo": return resetDemo();
    case "addService": return addService();
    case "removeService": return edit(d => d.services.splice(i, 1));
    case "openCalendar": return openCalendar(arg === "true");
    case "changeMonth": return changeMonth(i);
    case "close": return modal.close();
    case "date": return selectDate(button.dataset.day);
    case "chooseHour": return chooseHour(i);
    case "selectDays": return selectDays(arg === "true");
    case "clear": chosen.clear(); return draw();
    case "many": if (!bulk) setBulk(); return;
    case "one": if (bulk) setBulk(); return;
    case "insertHour": return insertHour();
    case "removeHour": hours.splice(i,1); return renderHours();
    case "applyHours": return applyHours();
    case "clearDays": return clearDays();
  }
});
document.addEventListener("change", ({target}) => {
  if (target.matches("input[data-change]")) {
    extra = target.checked;
    update();
  }
});
document.addEventListener("input", ({target}) => {
  if (!target.matches("input[data-field]")) return;
  const field = target.dataset.field;
  const value = target.type === "number" ? target.valueAsNumber : target.value;
  const match = /^services\[(\d+)\]\[([012])\]$/.exec(field);
  if (match) draft[idx].services[match[1]][match[2]] = value;
  else if (["master", "deposit", "fee"].includes(field)) draft[idx][field] = value;
  else return;
  dirty = true;
});
