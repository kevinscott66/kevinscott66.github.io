import { products as catalog } from "./catalog.js";
import { money, escapeHTML as esc } from "./format.js";
import { bindProductSwipe } from "./swipe.js";
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
let selected = 0, quantity = 1, cart = {}, toastTimer, colorLayer = 0, swipeDirection = 1;
const narrow = matchMedia("(width < 860px)");
function updateLayout() {
  const layout = narrow.matches ? "mobile" : "desktop";
  document.body.dataset.layout = layout;
  document.body.classList.toggle("layout-mobile", layout === "mobile");
  document.body.classList.toggle("layout-desktop", layout === "desktop");
}
updateLayout();
narrow.addEventListener("change", updateLayout);

function toast(message) {
  $("#toast").textContent = message;
  $("#toast").classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("visible"), 2500);
}
function saveCart() {
  $("#cart-count").textContent = Object.values(cart).reduce((n, q) => n + q, 0);
}
function showDialog(dialog) {
  if (!dialog.open) dialog.showModal();
}
$$("[data-close]").forEach((b) =>
  b.addEventListener("click", () => b.closest("dialog").close()),
);
$$("dialog").forEach((d) =>
  d.addEventListener("click", (e) => {
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        d.close();
    }
  }),
);
const worlds = {
  berry: "linear-gradient(160deg,#faeee6 0%,#e0c8f2 38%,#a887ed 100%)",
  classic: "linear-gradient(160deg,#fff8ef 0%,#e8e4ef 43%,#b5c5df 100%)",
  vanilla: "linear-gradient(160deg,#fff7e5 0%,#f7e5a9 43%,#e6b86a 100%)",
  chocolate: "linear-gradient(160deg,#fcf0e3 0%,#e9c4b0 48%,#bc8b7e 100%)",
  caramel: "linear-gradient(160deg,#eef5e8 0%,#c4e5de 45%,#78b8c1 100%)",
};
function settleProduct() {
  $$(".departing-product").forEach((e) => e.remove());
  $("#hero-product")
    .getAnimations()
    .forEach((a) => a.cancel());
}
function pick(index, animate = true) {
  if (!catalog.length) return;
  settleProduct();
  const old = selected;
  selected = (index + catalog.length) % catalog.length;
  const p = catalog[selected],
    img = $("#hero-product");
  swipeDirection = index > old ? 1 : -1;
  $("#flavor-stage").className = "flavor-stage shop-stage flavor-" + p.id;
  document.body.className =
    "storefront " +
    (document.body.dataset.layout
      ? "layout-" + document.body.dataset.layout + " "
      : "") +
    "flavor-" +
    p.id;
  quantity = 1;
  $("#selected-quantity").textContent = "1";
  $("#selected-counter").textContent =
    String(selected + 1).padStart(2, "0") +
    " / " +
    String(catalog.length).padStart(2, "0");
  $("#selected-name").textContent = p.name;
  $("#selected-description").textContent = p.description;
  $("#selected-weight").textContent = p.weight;

  $("#selected-price").textContent = money(p.price);
  $("#price-note").textContent = "Пример цены";
  const angle =
    Number.parseFloat(
      getComputedStyle(img).getPropertyValue("--product-angle"),
    ) || 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (animate && !reduced) {
    const ghost = img.cloneNode();
    ghost.removeAttribute("id");
    ghost.setAttribute("aria-hidden", "true");
    ghost.alt = "";
    ghost.className = "departing-product";
    img.parentElement.append(ghost);
    ghost
      .animate(
        [
          {
            opacity: 1,
            transform: `translateX(0) rotate(${angle}deg) scale(1)`,
          },
          {
            opacity: 0,
            transform: `translateX(${-swipeDirection * 85}%) rotate(${angle - swipeDirection * 20}deg) scale(.65)`,
          },
        ],
        { duration: 620, easing: "cubic-bezier(.22,.7,.2,1)" },
      )
      .finished.then(() => ghost.remove())
      .catch(() => ghost.remove());
  }
  img.src = p.image;
  img.alt = p.name + ". Изображение мороженого.";
  $("#previous-product").src =
    catalog[(selected - 1 + catalog.length) % catalog.length].image;
  $("#next-product").src = catalog[(selected + 1) % catalog.length].image;
  if (animate && !reduced) {
    img.animate(
      [
        {
          opacity: 0,
          transform: `translateX(${swipeDirection * 85}%) rotate(${angle + swipeDirection * 24}deg) scale(.65)`,
        },
        { opacity: 1, transform: `translateX(0) rotate(${angle}deg) scale(1)` },
      ],
      { duration: 780, easing: "cubic-bezier(.16,1,.3,1)" },
    );
    $("#selected-name").animate(
      [
        { opacity: 0, transform: "translateY(16px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 580, easing: "cubic-bezier(.16,1,.3,1)" },
    );
  }
  const layer = colorLayer ? "#color-a" : "#color-b",
    previous = colorLayer ? "#color-b" : "#color-a";
  $(layer).style.background = worlds[p.id] || worlds.berry;
  $(layer).classList.add("active");
  $(previous).classList.remove("active");
  colorLayer = 1 - colorLayer;
  $("#add-hero").disabled = !p.available;
  $("#add-hero").innerHTML =
    (p.available ? "В корзину" : "Недоступно") +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
  $("#composition-link").onclick = () => details(p.id);
  $$("#flavor-switcher button").forEach((b, i) =>
    b.setAttribute("aria-pressed", String(i === selected)),
  );
}
function add(id, amount = 1) {
  const p = catalog.find((p) => p.id === id);
  if (!p?.available) return false;
  if ((cart[id] || 0) + amount > 20) {
    toast("Максимум 20 единиц одного варианта.");
    return false;
  }
  cart[id] = (cart[id] || 0) + amount;
  saveCart();
  return true;
}
function details(id) {
  const p = catalog.find((p) => p.id === id);
  if (!p) return;
  const photo = p.sourcePhoto
    ? `<details class="source-photo"><summary>Реальное фото образца</summary><img src="${esc(p.sourcePhoto)}" alt="Исходная фотография мороженого" loading="lazy"></details>`
    : '<p class="detail-note">Стилизованное изображение образца.</p>';
  $("#product-details").innerHTML = `
    <div class="demo-product-intro">
      <img class="demo-detail-image demo-detail-${esc(p.id)}" src="${esc(p.image)}" alt="${esc(p.name)}">
      <div><h2>${esc(p.name)}</h2><p>${esc(p.description)}</p><p><strong>${money(p.price)}</strong> · ${esc(p.weight)}</p></div>
    </div>
    ${photo}
    <p class="detail-note">Вес и цена указаны для примера.</p>`;
  showDialog($("#product-dialog"));
}
function renderCatalogue() {
  $("#flavor-switcher").innerHTML = catalog
    .map(
      (p, i) =>
        `<button class="flavor-choice" data-pick="${i}" aria-pressed="${i === selected}" aria-label="${esc(p.name)}"><span></span></button>`,
    )
    .join("");
  $$("[data-pick]").forEach((b) =>
    b.addEventListener("click", () => pick(Number(b.dataset.pick))),
  );
  for (const p of catalog) {
    const preload = new Image();
    preload.src = p.image;
  }
}
function cartItems() {
  return catalog
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({ ...p, quantity: cart[p.id] }));
}
function total() {
  return cartItems().reduce((n, p) => n + p.price * p.quantity, 0);
}
function renderCart() {
  $("#cart-dialog .drawer-head h2").textContent = "Ваш предзаказ";
  const items = cartItems();
  $("#checkout-content").hidden = true;
  $("#cart-content").hidden = false;
  if (!items.length) {
    $("#cart-content").innerHTML =
      '<div class="empty-cart"><img draggable="false" src="./favicon.svg" width="75" height="75" alt=""><h3>Корзина пока пуста</h3><p>Добавьте один или несколько видов мороженого, затем выберите дату.</p><button class="checkout-btn" id="empty-back">Выбрать мороженое</button></div>';
    $("#empty-back").onclick = () => {
      $("#cart-dialog").close();
      $("#flavor-stage").scrollIntoView();
    };
    return;
  }
  $("#cart-content").innerHTML =
    items
      .map(
        (p) =>
          `<div class="cart-line"><img draggable="false" src="${esc(p.image)}" alt="" width="75" height="75"><div><h3>${esc(p.name)}</h3><p>${money(p.price)} за единицу</p><div class="qty"><button data-qty="${esc(p.id)}" data-delta="-1" aria-label="Уменьшить ${esc(p.name)}">−</button><output>${p.quantity}</output><button data-qty="${esc(p.id)}" data-delta="1" aria-label="Увеличить ${esc(p.name)}">+</button></div></div><div><b>${money(p.price * p.quantity)}</b><button class="remove-item" data-remove="${esc(p.id)}">Убрать</button></div></div>`,
      )
      .join("") +
    `<div class="cart-total"><span>Тестовая сумма</span><b>${money(total())}</b></div><button class="checkout-btn" id="go-checkout">Перейти к оформлению</button>`;

  $$("[data-qty]").forEach(
    (b) =>
      (b.onclick = () => {
        const q = cart[b.dataset.qty] + Number(b.dataset.delta);
        if (q > 20) return toast("Максимум 20 единиц.");
        if (q <= 0) delete cart[b.dataset.qty];
        else cart[b.dataset.qty] = q;
        saveCart();
        renderCart();
      }),
  );
  $$("[data-remove]").forEach(
    (b) =>
      (b.onclick = () => {
        delete cart[b.dataset.remove];
        saveCart();
        renderCart();
      }),
  );
  $("#go-checkout").onclick = checkout;
}
function addSelected() {
  const product = catalog[selected],
    amount = quantity;
  if (product && add(product.id, amount))
    toast(product.name + " × " + amount + " — в корзине");
}
$("#peek-prev").onclick = () => pick(selected - 1);
$("#peek-next").onclick = () => pick(selected + 1);
$("#back-to-cart").onclick = renderCart;
$("#open-cart").onclick = () => {
  renderCart();
  showDialog($("#cart-dialog"));
};
$("#prev-flavor").onclick = () => pick(selected - 1);
$("#next-flavor").onclick = () => pick(selected + 1);
$("#add-hero").onclick = addSelected;
$("#composition-link").onclick = () => {
  if (catalog[selected]) details(catalog[selected].id);
};
$("#open-how").onclick = () => showDialog($("#how-dialog"));
$("[data-how]").onclick = () => showDialog($("#how-dialog"));
$$("[data-delivery]").forEach(button => {
  button.onclick = () => showDialog($("#delivery-dialog"));
});

$("#selected-minus").onclick = () => {
  quantity = Math.max(1, quantity - 1);
  $("#selected-quantity").textContent = quantity;
};
$("#selected-plus").onclick = () => {
  quantity = Math.min(20, quantity + 1);
  $("#selected-quantity").textContent = quantity;
};
$("#flavor-switcher").addEventListener("keydown", (e) => {
  if (!e.target.closest("[data-pick]")) return;
  const next =
    e.key === "ArrowRight"
      ? selected + 1
      : e.key === "ArrowLeft"
        ? selected - 1
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? catalog.length - 1
            : null;
  if (next === null) return;
  e.preventDefault();
  pick(next);
  $("#flavor-switcher")
    .querySelectorAll("button")
    [selected]?.focus({ preventScroll: true });
});
bindProductSwipe(
  $("#product-scene"),
  (step) => pick(selected + step),
  settleProduct,
);

function checkout() {
  $("#cart-dialog").scrollTop = 0;
  $("#cart-content").hidden = true;
  $("#checkout-content").hidden = false;
  $("#checkout-total").textContent = money(total());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const localDate = [tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate()]
    .map(part => String(part).padStart(2, "0")).join("-");
  const date = $("#desired-date");
  date.min = localDate;
  if (!date.value || date.value < localDate) date.value = localDate;
}
$("#checkout-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!cartItems().length || !event.currentTarget.reportValidity()) return;
  const items = cartItems();
  const method = $("#receiving").selectedOptions[0].textContent;
  const date = $("#desired-date").value.split("-").reverse().join(".");
  const amount = money(total());
  cart = {};
  saveCart();
  $("#checkout-content").hidden = true;
  $("#cart-content").hidden = false;
  $("#cart-content").innerHTML = `<div class="empty-cart receipt-card">
    <h3>Демозаказ готов</h3>
    <p>${esc(date)} · ${esc(method)}</p>
    <ul>${items.map(item => `<li>${esc(item.name)} × ${item.quantity}</li>`).join("")}</ul>
    <p>Тестовая сумма: <strong>${amount}</strong></p>
    <p>Заказ не отправлен.</p>
    <button class="checkout-btn" id="complete-close">Вернуться к витрине</button></div>`;
  $("#complete-close").onclick = () => $("#cart-dialog").close();
});
renderCatalogue();
pick(0, false);
saveCart();
