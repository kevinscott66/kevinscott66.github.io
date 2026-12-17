'use strict';
const $ = selector => document.querySelector(selector);
const goods = [
  ['Перчатки рабочие','Хозтовары','пар',12,10],
  ['Крупа гречневая','Продукты','кг',4,5],
  ['Мыло хозяйственное','Хозтовары','шт.',24,8],
  ['Фонарь налобный','Инструменты','шт.',3,3],
  ['Чай чёрный','Продукты','уп.',15,4],
  ['Рулетка 5 м','Инструменты','шт.',6,2]
];
const tasks = ['Сверить остатки с журналом','Собрать заявку на пополнение','Передать инструменты следующей смене'];
let stock, historyRows, completed, limited, operation, timer;
const search = $('input[type=search]');
const category = $('select');
const dialog = $('dialog');
const amount = $('#amount');

function notify(message) {
  clearTimeout(timer);
  $('#status').textContent = message;
  timer = setTimeout(() => $('#status').textContent = '', 3200);
}
function showPage(id) {
  for (const section of document.querySelectorAll('main section')) section.hidden = section.id !== id;
  for (const button of document.querySelectorAll('nav button')) button.setAttribute('aria-pressed', button.dataset.page === id);
}
function render() {
  const low = goods.filter((g,i) => stock[i] <= g[4]).length;
  $('#low').textContent = 'Пополнить: ' + low;
  $('#low').setAttribute('aria-pressed', limited);
  const items = $('#items');
  items.replaceChildren();
  goods.forEach(([name,group,unit,,min],i) => {
    if (limited && stock[i] > min) return;
    if (category.selectedIndex && category.value !== group) return;
    if (!name.toLowerCase().includes(search.value.trim().toLowerCase())) return;
    const card = document.createElement('article');
    card.innerHTML = `<small>${group}</small>
      <div class="line"><h3>${name}</h3><b class="${stock[i]<=min?'warn':''}">${stock[i]} ${unit}</b></div>
      <p>${stock[i]<=min?'Пора пополнить · ':''}Минимум: ${min} ${unit}</p>
      <div class="actions"><button>Приход</button><button>Выдача</button></div>`;
    card.querySelectorAll('button').forEach((b,j) => {
      b.disabled = j ? !stock[i] : stock[i] >= 999999;
      b.setAttribute('aria-label', b.textContent + ' · ' + name);
      b.onclick = () => {
        operation = {i, sign:j ? -1 : 1};
        $('#heading').textContent = b.textContent + ' · ' + name;
        $('#available').textContent = 'На складе: ' + stock[i] + ' ' + unit;
        amount.max = j ? stock[i] : 999999 - stock[i];
        amount.value = '1';
        preview();
        dialog.showModal();
        amount.select();
      };
    });
    items.append(card);
  });
  $('#count').textContent = 'Позиций: ' + items.childElementCount;
  if (!items.childElementCount) items.innerHTML = '<p>Нет совпадений. Измените поиск или фильтр.</p>';
  $('#events').innerHTML = historyRows.map(({i,delta,balance,time}) =>
    `<article><div class="line"><h3>${goods[i][0]}</h3><b>${delta>0?'+':''}${delta} ${goods[i][2]}</b></div>
    <p>${time} · ${delta>0?'Приход':'Выдача бригаде'} · Остаток: ${balance} ${goods[i][2]}</p></article>`
  ).join('') || '<p>Здесь появятся операции с запасами. Начните с прихода или выдачи.</p>';
}
function preview() {
  const {i,sign} = operation;
  $('#submit').disabled = !amount.validity.valid;
  $('#after').textContent = amount.validity.valid
    ? 'Остаток после операции: ' + (stock[i]+sign*amount.valueAsNumber) + ' ' + goods[i][2]
    : 'Введите целое число от 1 до ' + amount.max;
}
amount.oninput = preview;
$('#cancel').onclick = () => dialog.close();
$('form').onsubmit = event => {
  event.preventDefault();
  if (!dialog.open || !amount.validity.valid) return;
  const {i,sign} = operation;
  const delta = sign*amount.valueAsNumber;
  stock[i] += delta;
  historyRows.unshift({i,delta,balance:stock[i],time:new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'})});
  dialog.close();
  render();
  notify(goods[i][0] + ' · Остаток: ' + stock[i] + ' ' + goods[i][2]);
};
function progress() {
  $('#progress').textContent = 'Выполнено: ' + completed.size + ' из ' + tasks.length;
}
function reset() {
  stock = goods.map(g=>g[3]);
  historyRows = [];
  limited = false;
  completed = new Set();
  search.value = '';
  category.selectedIndex = 0;
  $('#checks').innerHTML = tasks.map(t=>`<label><input type="checkbox">${t}</label>`).join('');
  $('#checks').onchange = e => {
    if (e.target.checked) completed.add(e.target);
    else completed.delete(e.target);
    progress();
  };
  progress();
  showPage('stock');
  render();
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => showPage(b.dataset.page);
search.oninput = category.onchange = render;
$('#low').onclick = () => {limited = !limited;render()};
$('#reset').onclick = () => {reset();notify('Демо сброшено')};
reset();
