document.addEventListener("click", event => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const [name, a, b] = button.dataset.action.split(":");
  switch (name) {
    case "start": return start(a === undefined ? -1 : Number(a), b === undefined ? -1 : Number(b));
    case "admin": location.hash = "admin"; return;
    case "move": return move(Number(a));
    case "pick": return pick(Number(a));
    case "hour":
      hour = a + ":" + b;
      return render();
    case "next": step++; return render();
    case "back": step--; return render();
    case "close": return dlg.close();
    case "selectPeriod": return selectPeriod(a === "true");
    case "applyPlan": return applyPlan(a === "true");
    case "clear": days.clear(); return refresh();
    case "saveInfo": return saveInfo();
    case "reset":
      if (confirm("Сбросить все настройки?")) {
        localStorage.removeItem("formaLiquid");
        data = structuredClone(defaults);
        admin();
      }
  }
});
document.addEventListener("change", ({target}) => {
  if (target.matches("select[data-change]")) {
    doc = Number(target.value);
    days.clear();
    refresh();
  }
});
document.addEventListener("input", ({target}) => {
  if (target.matches("input[data-compare]"))
    target.parentNode.style.setProperty("--x", target.valueAsNumber + "%");
});
