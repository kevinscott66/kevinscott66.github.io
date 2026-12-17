/* ============================================================
   ВахтаХоз — офлайн PWA планировщик и склад
   Хранение: localStorage
   ============================================================ */

/* Полифилл structuredClone для старых iOS Safari (<15.4) — иначе loadState()
   падает с ReferenceError на старте и приложение не грузится (белый экран).
   Состояние полностью JSON-сериализуемо (даты — строки), поэтому JSON-клон корректен. */
if(typeof structuredClone!=="function"){
  window.structuredClone = (o)=>(o===undefined?undefined:JSON.parse(JSON.stringify(o)));
}

/* ---------- Storage ---------- */
/* Изоляция беты от стабильной: origin у них ОБЩИЙ (vahta.example.invalid), а localStorage — per-origin,
   не per-path. Без префикса бета и стабильная делили бы ключ сессии (vahtahoz_sess/vahtahoz_auth) и данные →
   ротация refresh-токена в одной копии роняла сессию другой («refresh_token_not_found» → «вход устарел»).
   На стабильной NS="" (ключи не меняются, данные целы); на бете NS="beta_" (полностью отдельный инстанс). */
const NS = (location.pathname.indexOf("/beta/") !== -1) ? "beta_" : "";
// 3-стороннее слияние количества склада при конкурентной правке одной позиции с двух устройств
// (merged = local + cloud − снимок, CRDT-счётчик). Только для позиций БЕЗ партий (у партийных qty = сумма партий,
// слепое слияние сломало бы инвариант). ПОКА только на бете — включить в стабильной после теста на двух устройствах.
const STOCK_MERGE = (NS === "beta_");
/* ЯВНЫЕ флаги каналов для путей, которые МАССОВО ПЕРЕПИСЫВАЮТ данные в общей БД.
   Раньше такие решения были неявными (вычислялись из NS) — и при переносе беты в корень
   молча меняли поведение: 3-way merge выключался, а авто-сверка, наоборот, впервые включалась
   на данных, которые с журналом никогда не сверялись.

   AUTO_RECONCILE — авто-сверка склада по журналу (подъём qty к ledger + создание карточек
   из orphan-записей + relink) на старте и после каждого pull. На стабильной этого кода
   НИКОГДА не было: накопленное за всю историю расхождение вылилось бы в правку тысяч строк
   у всех участников без подтверждения. Включать в стабильной ТОЛЬКО после ручного прогона
   «Сверки» владельцем по каждой базе с разбором «было → стало» и при живом stock_history
   (иначе откатывать нечем). Ручная «Сверка» из меню работает в обоих каналах — она под явным
   нажатием и показывает отчёт.

   STOCK_MERGE — 3-way слияние количеств. На стабильной остаётся ВЫКЛЮЧЕННЫМ (как и сейчас):
   это не регрессия, но и аудит бета-пути на прод не переносится. Включать отдельным релизом. */
const AUTO_RECONCILE = (NS === "beta_");
/* ЕДИНЫЙ источник версии сборки. Меняется В ОДНОМ месте (+ CACHE в sw.js).
   Было 3 независимых ярлыка, и «О программе» отстал на v168 при сборке v202 —
   теперь все надписи берутся отсюда, разъехаться не могут.
   При PROMOTE beta→стабильная правится только APP_BUILD (и канал вычисляется из NS). */
const APP_BUILD = "v261";
const APP_IS_BETA = (NS === "beta_");
const APP_BUILD_LABEL = APP_BUILD + (APP_IS_BETA ? " · БЕТА" : "");
// ярлык на экране входа — из той же константы (div выше в разметке, уже в DOM)
try{ const _bl=document.getElementById("buildLabel"); if(_bl) _bl.textContent = "сборка " + APP_BUILD_LABEL; }catch(_){}
const STORE_KEY = NS+"vahtahoz:v1";
const JOURNAL_KEYS = ["receipt","issue","writeoff","order"];
/* Верхняя граница локального журнала НА ВИД. Это страховка от неограниченного роста памяти на
   очень старой базе, а НЕ рабочее усечение: раньше pull резал журнал до 500 записей ВСЕГДА, и
   «главный страховочный бэкап» (экспорт всех баз) содержал лишь хвост истории. Теперь держим всё,
   что пришло из облака, а выбрасывает записи только тот, у кого кончилась память
   (_saveStateTrimmed), либо этот предел — и оба честно ставят state.journalsTrunc. */
const JOURNAL_LOCAL_CAP = 5000;
/* ОБЪЯВЛЕНИЕ ПОДНЯТО СЮДА (было ниже, рядом с формой позиции). Причина — реальный краш:
   boot-цикл нормализации склада на верхнем уровне вызывает normalizeStockItem → _impUnitKey →
   _impMapUnit, а тот на единице вне ранних правил доходит до UNITS.includes(). При объявлении ниже
   это TDZ: «ReferenceError: Cannot access 'UNITS' before initialization», исполнение верхнего уровня
   обрывается, экран остаётся пустой оболочкой без данных.
   unit в БД — свободный текст (rowToStock: r.unit||"шт"), поэтому достаточно ОДНОЙ нестандартной
   единицы («ящик», «банка», «компл», «паллета») в общей базе, чтобы приложение легло у всех,
   кто эту базу открыл. Воспроизведено в браузере. */
const UNITS = ["шт","кг","г","л","мл","уп","пачка","рулон","метр","кор","меш"];   // «упаковка» → «уп» через _impMapUnit  // виды журналов движений
// onclick выбора чипа: снять active со всех соседних чипов и подсветить нажатый (был продублирован 7×)
const CHIP_PICK = "this.parentNode.querySelectorAll('.chip').forEach(x=>x.classList.remove('active'));this.classList.add('active');";
const CHIP_TOGGLE = "this.classList.toggle('active');";   // множественный выбор (фильтр по нескольким категориям)
// бейдж количества партии (повторялся дословно в stockRow и openStockEdit)
const batchQtyBadge = (b, it) => `<span class="badge badge-green">${fmtQty(b.qty)} ${esc(it.unit||"")}</span>`;
// свежий пустой набор журналов (каждый вызов — новый объект, безопасно для присваивания в state)
function emptyJournals(){ return Object.fromEntries(JOURNAL_KEYS.map(k=>[k,[]])); }
/* Задачи/планы — ОБЩИЕ для всех баз устройства (у хоза одно расписание на обе базы).
   Храним отдельно от per-base состояния и накладываем на state.tasks при загрузке. */
const TASKS_KEY = NS+"vahtahoz:tasks";
function loadGlobalTasks(){
  try{ const raw=localStorage.getItem(TASKS_KEY); if(raw){ const t=JSON.parse(raw); if(Array.isArray(t)) state.tasks=t; } }catch(e){}
}
function saveGlobalTasks(){
  try{ localStorage.setItem(TASKS_KEY, JSON.stringify(Array.isArray(state.tasks)?state.tasks:[])); }
  catch(e){ if(e && (e.name==="QuotaExceededError" || e.code===22)) _quotaBlock(); else console.error("saveGlobalTasks", e); }
  // задачи изменились → отложенная выгрузка в облако (функция сама проверит, реально ли менялись)
  try{ if(typeof cloudMaybePushTasks==="function") cloudMaybePushTasks(); }catch(e){}
}
const defaultState = {
  theme: "dark",
  stock: [],
  tasks: [],
  log: [],
  categories: {
    product: [
      "Закуски и консервы","Крупы","Макаронные изделия","Молочные продукты",
      "Мясо, рыба и мясные продукты","Напитки и ингредиенты для напитков",
      "Овощи и фрукты","Приправы, специи и кондитерские ингредиенты",
      "Прочие продукты","Сахар, соль, мучное","Сладости и десерты",
      "Соусы и заправки","Сухофрукты и орехи","Колбасные изделия и копчёности","Заморозка"
    ],
    household: ["Химия","Уборка","Расходники","Прочее"],
    tool: ["Электроинструмент","Ручной инструмент","Крепёж и метизы","Сантехника","Электрика","Спецодежда и СИЗ","Прочее"]
  },
  checklists: {
    kitchen: [
      { id:"k1", text:"Проверить температуру холодильников", done:false },
      { id:"k2", text:"Вымыть полы на кухне", done:false },
      { id:"k3", text:"Протереть столы и плиту", done:false },
      { id:"k4", text:"Вынести мусор", done:false },
      { id:"k5", text:"Разморозить морозилку (при необходимости)", done:false }
    ]
  },
  journals: emptyJournals(),
  journalsTrunc: false,   // «часть истории движений выброшена» — ставится ТОЛЬКО при реальном усечении (память/предел)
  locations: { product: [], household: [], tool: [] },   // места ПРИВЯЗАНЫ К БАЗЕ и у всех разные — стартуем пусто, добавляет пользователь (форма позиции → «＋ Место»)
  lastExpiryNoticeDate: null
};

function loadState(){
  try{
    const raw = localStorage.getItem(STORE_KEY);
    if(!raw) return structuredClone(defaultState);
    const s = JSON.parse(raw);
    const base = structuredClone(defaultState);
    const merged = { ...base, ...s };
    merged.categories = { ...base.categories, ...(s.categories||{}) };
    merged.checklists = { ...base.checklists, ...(s.checklists||{}) };
    merged.journals = { ...base.journals, ...(s.journals||{}) };
    return merged;
  }catch(e){ return structuredClone(defaultState); }
}
/* Переполнение хранилища у браузеров названо по-разному: WebKit/Blink бросают
   QuotaExceededError (code 22), Firefox — NS_ERROR_DOM_QUOTA_REACHED (code 1014).
   Проверка только по WebKit-именам уводила Firefox в ветку «прочая ошибка»:
   ни усечения, ни тоста, ни модала — полностью молчаливая потеря записи. */
function isQuotaErr(e){
  if(!e) return false;
  return e.name==="QuotaExceededError" || e.name==="NS_ERROR_DOM_QUOTA_REACHED"
      || e.code===22 || e.code===1014;
}
let _quotaBlocked=false;   // показали ли блокирующее предупреждение о переполнении памяти (чтобы не спамить каждым saveState)
function _quotaBlock(msg){
  if(_quotaBlocked) return; _quotaBlocked=true;
  const short = msg || "⛔ Память демо переполнена — последние записи НЕ сохранены!";
  const long  = msg
    ? (msg + "\n\nСделайте резервную копию (экспорт), пока данные ещё в памяти приложения.")
    : "Память демо переполнена — последние операции могут НЕ сохраниться при перезагрузке.\n\nСделайте резервную копию (экспорт), затем удалите ненужные базы или очистите старые журналы.";
  try{ toast(short); }catch(_){}
  // блокирующий модал с предложением экспорта — через setTimeout, чтобы не мешать текущему кадру render/сохранения
  setTimeout(async()=>{
    try{
      const go = await confirmSheet(long, { yes:"Экспорт данных", no:"Позже", title:"⛔ Данные не сохранены" });
      // localOnly: память переполнена, последняя операция могла не сохраниться — файл пишем СРАЗУ,
      // не откладывая на загрузку облачного журнала (до 120 с)
      if(go && typeof exportData==="function") exportData({localOnly:true});
    }catch(_){}
  }, 50);
}
/* Уже выгруженные в облако id журнала: их усечение безвозвратной потерей не является
   (архив лежит в облаке). Всё остальное — единственная копия. Обёрнуто целиком:
   на раннем старте `profiles` может быть ещё в TDZ, а saveState вызываться уже может.
   КЭШ. Снимок подписей журнала — это объект на все записи базы (на старой базе — десятки тысяч
   ключей, около мегабайта JSON). Теперь его читает КАЖДОЕ сохранение состояния, поэтому парсить
   его каждый раз нельзя. Меняется он ровно в двух местах — saveSyncSig(cid,"jr") и
   clearBaseSyncKeys, — оба сбрасывают кэш. var, а не let: сохранение может случиться раньше
   объявления по ходу верхнего уровня, и TDZ уронил бы старт. */
var _jrSigCache = null;   // {cid, map}
function _uploadedJrIds(){
  try{
    const cid = (typeof activeCloudId==="function") ? activeCloudId() : null;
    if(!cid) return null;
    if(_jrSigCache && _jrSigCache.cid===cid) return _jrSigCache.map;
    const sig = loadSyncSig(cid, "jr");
    const map = (sig && Object.keys(sig).length) ? sig : null;
    _jrSigCache = { cid, map };
    return map;
  }catch(_){ return null; }
}
/* Усечение журнала до `limit`, но НЕ за счёт записей, которых в облаке нет.
   Порядок в журнале — новые в начале (unshift), поэтому «свежие» = меньшие индексы.
   «УЖЕ ВЫГРУЖЕНО» — ЭТО СОВПАДЕНИЕ СОДЕРЖИМОГО, А НЕ ЗНАКОМЫЙ id. Снимок подписей хранит
   id→подпись ровно для этого. Правка записи (количество, дата, примечание, привязка к товару)
   id не меняет, поэтому проверка «id есть в снимке» считала отредактированную запись выгруженной
   и выбрасывала её с диска, хотя в облаке лежала ЕЁ СТАРАЯ ВЕРСИЯ. Работа без связи (норма на
   вахте) плюс перезапуск до первой синхронизации — и правка исчезала молча, а поднятый остаток
   склада оставался: журнал и склад расходились навсегда, поймать это было нечем (для облачной
   базы журнал всегда «неполный», сверка вниз запрещена). Сравниваем подпись: разошлась — значит
   эта версия записи существует только здесь, и трогать её нельзя.
   Если одних таких больше лимита — возвращаем их все: пусть запись упадёт и пользователь получит
   честный отказ с предложением экспорта, а не тихую потерю движений склада, которых нет больше
   нигде (остатки уже подняты applyStockDelta).
   ЦЕНА. Подпись считается только когда журнал ДЛИННЕЕ лимита (иначе выход первой строкой) и только
   у записей, чей id есть в снимке. Это в разы дешевле полной сериализации состояния, ради ухода от
   которой хвост на диске и вводили (замер: 8000 записей — 26 мс против 4 мс без проверки). */
function _trimJournalKeepPending(arr, limit, uploaded, kind){
  if(!Array.isArray(arr) || arr.length<=limit) return arr;
  if(!uploaded) return arr.slice(0, limit);
  const keep = new Set();
  for(let i=0;i<arr.length;i++){
    const r=arr[i]; if(!r) continue;
    const sig = r.id ? uploaded[r.id] : undefined;
    if(sig===undefined){ keep.add(i); continue; }              // в облаке такой записи нет вовсе
    if(kind && sig!==_sigOf({kind, data:r})) keep.add(i);      // выгружалась, но с тех пор изменена
  }
  for(let i=0;i<arr.length && keep.size<limit;i++){ if(arr[i]) keep.add(i); }
  return arr.filter((_,i)=>keep.has(i));
}
/* Аварийное сохранение при переполнении. КЛЮЧЕВОЕ: `state` не мутируется до успешной
   записи. Иначе при провале всех уровней на диске оставался ПОЛНЫЙ журнал (от прошлого
   успешного сохранения), а в памяти — усечённый, и аварийный экспорт, который тут же
   предлагает _quotaBlock(), отдавал бы неполный файл. */
function _saveStateTrimmed(){
  const uploaded = _uploadedJrIds();
  const cut = (logLimit, jrLimit) => {
    const j = { ...(state.journals || {}) };
    let dropped = false;
    for(const k of JOURNAL_KEYS){
      const wasLen = (state.journals?.[k] || []).length;
      j[k] = _trimJournalKeepPending(state.journals?.[k], jrLimit, uploaded, k);
      if((j[k] || []).length < wasLen) dropped = true;   // записи реально выброшены — бэкап больше не полный
    }
    const lg = (Array.isArray(state.log) && state.log.length>logLimit) ? state.log.slice(0,logLimit) : state.log;
    return { ...state, log: lg, journals: j, journalsTrunc: !!(state.journalsTrunc || dropped) };
  };
  const commit = (snap) => { state.log = snap.log; state.journals = snap.journals; state.journalsTrunc = snap.journalsTrunc; _quotaBlocked=false; };
  // Уровень 1: лог до 200, журналы до 2000 (архив есть в облаке при синке; новые — в начале)
  const lvl1 = cut(200, 2000);
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(lvl1)); commit(lvl1);
       try{ toast("Память демо заполнена — старые записи журнала удалены"); }catch(_){}
       return; }catch(_){}
  // Уровень 2: журналы ЖЁСТКО до 500, лог почти полностью — только бы сохранить текущие остатки
  const lvl2 = cut(50, 500);
  try{ localStorage.setItem(STORE_KEY, JSON.stringify(lvl2)); commit(lvl2);
       try{ toast("Память почти заполнена — часть старых записей удалена. Сделайте экспорт"); }catch(_){}
       return; }catch(e3){
    // Последняя операция НЕ легла на диск → потеряется при перезагрузке. НЕ молчим —
    // блокирующее предупреждение + экспорт. state остался ПОЛНЫМ: экспорт отдаст всё.
    console.error("saveState escalated failure:", e3);
    _quotaBlock();
  }
}
/* СКОЛЬКО ХВОСТА ЖУРНАЛА ДЕРЖИМ НА ДИСКЕ у ОБЛАЧНОЙ базы (на вид движения). В памяти журнал полный —
   до JOURNAL_LOCAL_CAP; это про то, что пишется в localStorage при каждом сохранении. Значение —
   ровно то, с которым приложение прожило до снятия потолка, то есть заведомо достаточное для
   офлайн-работы на вахте. */
const JOURNAL_STORE_SOFT_CAP = 500;
/* ЧТО ИМЕННО ЛОЖИТСЯ НА ДИСК.
   Снятие потолка журнала (было 500 записей на вид, стало 5000) сделали ради полноты резервной
   копии — и это правильно. Но полный журнал попал ещё и в КАЖДОЕ сохранение состояния, а оно
   случается на каждый плюс-минус на карточке: 5000 записей на вид — это 4 МБ строки и 283 мс на
   десктопе, то есть полторы-три секунды замершего экрана на вахтовом телефоне. Когда хранилище
   близко к пределу, к этому добавлялась вторая, аварийная сериализация: 624 мс против 8-10 мс.
   Цену убираем там, где записи существуют НЕ ТОЛЬКО ЗДЕСЬ. У облачной базы всё, что уже выгружено
   И С ТЕХ ПОР НЕ ПРАВИЛОСЬ (подпись записи совпадает со снимком подписей), хранится в облаке, и
   вторая полная копия в localStorage не даёт ничего: pull вернёт историю при первой связи. Поэтому
   на диск идёт хвост из JOURNAL_STORE_SOFT_CAP свежих записей на вид ПЛЮС ВСЁ, ЧЕГО В ОБЛАКЕ НЕТ, —
   и невыгруженные, и отредактированные после выгрузки (в облаке лежит их старая версия). Такие
   записи существуют в одном экземпляре; их не трогаем никогда (общий помощник с аварийным урезанием).
   Локальная база без облака не урезается вовсе — там диск и есть единственная копия.
   ЧЕСТНОСТЬ. Урезанный снимок помечается journalsTrunc — он действительно неполон, и после
   перезагрузки приложение об этом знает (бэкап назовёт себя неполным, сверка «вниз» останется
   запрещённой). В ПАМЯТИ не меняется ничего: ни state.journals, ни state.journalsTrunc.
   ЧЕГО ЭТО НЕ ДАЁТ — и раньше тут было написано неправду. «Полную историю отдаёт экспорт, потому
   что берёт базу из памяти» верно ровно до первой перезагрузки: после неё в память читается тот же
   урезанный снимок (замер: посев 3000 записей → после перезагрузки в памяти 500, «Резервная копия
   всех баз» содержит 500). Молчаливой потери тут нет — journalsTrunc переживает перезагрузку, файл
   называет себя неполным и тост об этом говорит, — но обещать полноту нельзя.
   ЧТО В ФАЙЛЕ ЕСТЬ ВСЕГДА: всё, чего нет в облаке (см. выше). Недостающее — это ровно облачный
   архив, и он возвращается сам при первой же синхронизации (cloudPull переписывает журнал целиком
   и снимает journalsTrunc). То есть данные не теряются нигде: файл + облако = вся история.
   СОВМЕСТИМОСТЬ. Ключ тот же (STORE_KEY), поля те же, новых нет. Старая версия, поднятая из кэша,
   читает такой снимок как свой и ведёт себя ровно как раньше. */
function _stateStorageJSON(){
  const uploaded = _uploadedJrIds();
  if(!uploaded) return JSON.stringify(state);        // единственная копия — пишем целиком
  const j = { ...(state.journals || {}) };
  let dropped = false;
  for(const k of JOURNAL_KEYS){
    const arr = state.journals?.[k] || [];
    const cut = _trimJournalKeepPending(arr, JOURNAL_STORE_SOFT_CAP, uploaded, k);
    if(cut.length < arr.length) dropped = true;
    j[k] = cut;
  }
  if(!dropped) return JSON.stringify(state);
  return JSON.stringify({ ...state, journals: j, journalsTrunc: true });
}
function saveState(){
  try { localStorage.setItem(STORE_KEY, _stateStorageJSON()); _quotaBlocked=false; }   // успех — снимаем флаг переполнения (память освободилась)
  catch(e){
    if(isQuotaErr(e)) _saveStateTrimmed();
    else {
      // Любой сбой setItem означает, что данных на диске нет (приватный режим, отключённое
      // хранилище, SecurityError). Молчать здесь нельзя — потеря так же реальна, как при квоте.
      console.error("saveState error:", e);
      _quotaBlock("⛔ Не удалось сохранить данные на устройстве — последние записи НЕ сохранены!");
    }
  }
  // задачи — общие для всех баз: дублируем в отдельный ключ
  try{ if(typeof saveGlobalTasks==="function") saveGlobalTasks(); }catch(_){}
  // если активная база связана с облаком и есть вход — отложенно отправляем изменения
  try{ if(typeof cloudMaybePush==="function") cloudMaybePush(); }catch(_){}
}

seedDemo();
let state = loadState();

const cloud = {
  sb:null, session:null, profile:null, members:[], bases:{},
  orgRoles:[], _baseParty:{},   // МОИ территориальные/глобальные роли + карта база→партия (RBAC v2)
  /* Управляющие орг-роли, какие RLS согласилась показать: владельцу (is_admin) — все, остальным —
     только свои. Отдельно от orgRoles, потому что orgRoles везде читается как «мои права»
     (myRank/isAccountant/canEditStock), и чужие строки в нём исказили бы их. Нужен ровно для одного:
     чтобы предупреждение «база останется без управляющего» не срабатывало впустую (_orgManagesBase). */
  orgManagers:[],
  /* Полон ли срез выше. org_roles_select отдаёт ЧУЖИЕ строки только владельцу (is_admin), поэтому
     «загружено» ещё не значит «видно всё»: см. _orgManagersKnown(). Флаг нужен, чтобы точный отказ
     давался ровно там, где клиент знает правду, а не «на всякий случай». */
  orgManagersLoaded:false,
  channel:null, subscribedBase:null,
  pushTimer:null, pullTimer:null, applying:false, ready:false, busy:false,
  pushPending:false, retryTimer:null, pullRetryT:null, baseMembers:[], basesLoaded:false, membersLoaded:false,
  // синк задач (scope по владельцу): отдельные таймеры/канал/флаги
  tasksTimer:null, tasksRetry:null, tasksPullTimer:null, tasksChannel:null, tasksSubUid:null, tasksBusy:false,
  _remoteMissed:false,          // чужая правка прилетела, пока шли push/pull → добрать ОДИН pull после (см. cloudOnRemote)
  // защита от порчи склада (suspectWipe): cid базы, чья выгрузка остановлена, и ОДНОРАЗОВОЕ разрешение
  // пользователя «это я удалил намеренно» (снимается сразу после выгрузки — иначе защита выключилась
  // бы навсегда, и следующая настоящая порча слота уехала бы в облако молча).
  _wipePending:null, _wipeOverride:null,
};

/* ---------- Utils ---------- */
const uid = () => (crypto?.randomUUID?.() || (Date.now()+"_"+Math.random().toString(16).slice(2)));

/* ============================================================
   ПРОФИЛИ БАЗ (мультибаза)
   ------------------------------------------------------------
   У каждой базы — полностью изолированное состояние: склад, партии,
   журналы, задачи, категории и СВОИ места хранения.

   Модель хранения:
   - STORE_KEY ("vahtahoz:v1") всегда хранит ЖИВЫЕ данные АКТИВНОЙ базы
     (поэтому весь старый код, SW и экспорт работают без изменений,
      а существующие данные автоматически становятся «Базой 1»).
   - PROFILES_KEY хранит метаданные: { activeId, list:[{id,name}] }.
   - Снимок каждой НЕактивной базы лежит в slotKey(id) = "vahtahoz:v1::<id>".
   Переключение: снимок активной → её слот, слот целевой → STORE_KEY, reload.
   ============================================================ */
const PROFILES_KEY = NS+"vahtahoz:profiles";
const slotKey = (id) => `${STORE_KEY}::${id}`;
function loadProfiles(){
  try{
    const raw = localStorage.getItem(PROFILES_KEY);
    if(raw){
      const p = JSON.parse(raw);
      if(p && Array.isArray(p.list) && p.list.length && p.activeId &&
         p.list.some(x=>x.id===p.activeId)) return p;
    }
  }catch(e){ console.warn("loadProfiles", e); }
  return null;
}
/* Возвращает УСПЕХ записи. Раньше сбой глотался, а вызывающие продолжали работу:
   переключение баз перезагружало страницу с activeId от одной базы и данными другой,
   а полное восстановление удаляло старые слоты, не зафиксировав новый список. */
function saveProfiles(p){
  try{ localStorage.setItem(PROFILES_KEY, JSON.stringify(p)); return true; }
  catch(e){
    if(isQuotaErr(e)) _quotaBlock();
    else { console.error("saveProfiles", e); _quotaBlock("⛔ Не удалось сохранить список баз на устройстве"); }
    return false;
  }
}
function ensureProfiles(){
  let p = loadProfiles();
  if(!p){
    // первый запуск с профилями: текущие данные (STORE_KEY) становятся «Базой 1»
    const id = uid();
    p = { activeId: id, list: [{ id, name: "База 1" }] };
    saveProfiles(p);
  }
  return p;
}
let profiles = ensureProfiles();
/* Дубликат слота активной базы, оставшийся от прежних сборок, здесь НЕ удаляем: если предыдущее
   переключение оборвалось между записью STORE_KEY и saveProfiles, этот слот — единственная копия
   данных, а STORE_KEY уже содержит чужие. Он рассосётся сам: switchProfile перезапишет его при
   уходе с базы и убирает слот той базы, на которую перешли. */
const activeProfile = () => profiles.list.find(x=>x.id===profiles.activeId) || profiles.list[0];
const activeProfileName = () => (activeProfile()?.name || "База");

/* свежее состояние для новой базы: пустой склад и журналы, категории по умолчанию.
   Раньше здесь выставлялся `seededAt` — оберег от зашитого списка продуктов, чтобы новая
   база не получила позиции первой. Сам список и всё, что его грузило, убраны в v259,
   поэтому оберегать больше не от чего, и поле не выставляется. */
function freshProfileState(opts){
  const s = structuredClone(defaultState);
  if(opts && opts.copyFrom){
    // копируем КАТЕГОРИИ (универсальны для всех баз), но НЕ места хранения —
    // места физические/базо-специфичные (свой склад/кунг), пусть остаются дефолтными.
    s.categories = structuredClone(opts.copyFrom.categories || defaultState.categories);
  }
  return s;
}
function switchProfile(toId, fromAutoLink){
  if(!toId || toId===profiles.activeId) return;
  if(!profiles.list.some(x=>x.id===toId)) return;
  // авто-привязка к облаку при входе = ИНИЦИАЛИЗАЦИЯ (вход в свою базу), не «смена базы пользователем» → роль-гард не применяем.
  // Пользовательское переключение — под гардом (явно, без завязки на тайминг activeCloudId).
  if(!fromAutoLink && roleBaseLocked()){ toast("Переключение баз недоступно для вашей роли"); return; }
  const prevActive = profiles.activeId;
  const prevLive = (()=>{ try{ return localStorage.getItem(STORE_KEY); }catch(_){ return null; } })();
  /* Байты ЦЕЛЕВОЙ базы читаем ПЕРВЫМИ и держим в памяти. Дальше её слот можно временно удалить,
     чтобы освободить место, и в любой момент вернуть на диск. Это и есть лечение жалобы
     «перешёл на 3 Западную, обратно — „Не удалось переключить базу“»: на телефоне localStorage
     обычно 5 МБ на весь origin, а хранили мы каждую базу ДВАЖДЫ — живой STORE_KEY плюс её же
     слот, который прежний код после переключения не убирал. Две базы среднего размера упирались
     в потолок ровно на обратном переключении, quota-ошибка падала в общий catch, и человек
     получал безымянное «Не удалось» без единой подсказки, что делать. */
  let raw = null;
  try{ raw = localStorage.getItem(slotKey(toId)); }catch(_){}
  const snap = (()=>{ try{ return JSON.stringify(state); }catch(e){ console.error("switchProfile: снимок", e); return null; } })();
  if(snap === null){ toast("Не удалось переключить базу"); return; }

  let freedTarget = false;                                   // сняли ли слот целевой базы ради места
  /* Вернуть снятый слот на место. По байтам это всегда возможно — мы пишем ровно то, что только что
     удалили. Но если запись всё-таки не прошла, единственная копия целевой базы остаётся в памяти
     переменной raw, и молчать тут нельзя: заводим повторные попытки, пока вкладка жива. */
  const restoreTarget = ()=>{
    if(!freedTarget || raw == null) return true;
    for(let i=0;i<3;i++){ try{ localStorage.setItem(slotKey(toId), raw); return true; }catch(_){} }
    const bytes = raw, key = slotKey(toId);
    let left = 20;
    const t = setInterval(()=>{
      try{ localStorage.setItem(key, bytes); clearInterval(t); toast("Данные базы восстановлены в памяти телефона"); }
      catch(_){ if(--left<=0) clearInterval(t); }
    }, 3000);
    _quotaBlock("⛔ На телефоне нет места: данные второй базы держатся только в оперативной памяти. НЕ закрывайте приложение — сделайте экспорт прямо сейчас");
    return false;
  };

  // 1) снимок активной базы (самые свежие данные — из памяти) в её слот
  try{
    localStorage.setItem(slotKey(prevActive), snap);
  }catch(e){
    if(!isQuotaErr(e)){ console.error("switchProfile: слот активной", e); toast("Не удалось переключить базу"); return; }
    // места нет: слот целевой базы всё равно станет живым — освобождаем его и пробуем снова
    try{ localStorage.removeItem(slotKey(toId)); freedTarget = true; }catch(_){}
    try{
      localStorage.setItem(slotKey(prevActive), snap);
    }catch(e2){
      restoreTarget();
      _quotaBlock("⛔ Не хватило места на телефоне — база НЕ переключена, данные обеих баз целы");
      return;
    }
  }
  // 2) целевую базу делаем «живой» (STORE_KEY)
  try{
    localStorage.setItem(STORE_KEY, raw || JSON.stringify(freshProfileState()));
  }catch(e){
    restoreTarget();
    if(isQuotaErr(e)) _quotaBlock("⛔ Не хватило места на телефоне — база НЕ переключена, данные обеих баз целы");
    else { console.error("switchProfile: STORE_KEY", e); toast("Не удалось переключить базу — данные не тронуты"); }
    return;
  }
  // 3) фиксируем активную и перезагружаемся — нормализация прогонится на новых данных
  profiles.activeId = toId;
  if(!saveProfiles(profiles)){
    // PROFILES_KEY не записан: activeId остался СТАРЫМ, а STORE_KEY уже содержит данные
    // ЦЕЛЕВОЙ базы. Без отката после reload старая база показывала бы чужие данные, а если
    // она облачная — отправила бы их в push под своим cloudId. Возвращаем как было.
    profiles.activeId = prevActive;
    if(prevLive != null){ try{ localStorage.setItem(STORE_KEY, prevLive); }catch(_){} }
    restoreTarget();
    try{ toast("Не удалось переключить базу — данные не тронуты"); }catch(_){}
    return;
  }
  /* Слот целевой базы больше не нужен: её данные теперь ЖИВЫЕ в STORE_KEY, а по модели хранения
     слот держит только НЕактивные базы. Убираем дубликат — это половина занимаемого базой места,
     и именно она возвращается человеку на следующем переключении. Делаем последним шагом, после
     удачного saveProfiles: до него слот ещё нужен для отката. */
  try{ localStorage.removeItem(slotKey(toId)); }catch(_){}
  reloadDemo();
}
async function addProfile(){
  if(roleBaseLocked()){ toast("Создание баз недоступно для вашей роли"); return; }
  const name = await promptSheet("Название новой базы", "", {title:"Новая база"});
  if(name===null) return;
  const nm = cleanName40(name);
  if(!nm){ toast("Пустое название"); return; }
  if(profiles.list.some(x=>x.name.toLowerCase()===nm.toLowerCase())){ toast("База с таким именем уже есть"); return; }
  const init = await chooseSheet(
    `«${nm}»\nС чего начать?`,
    [
      { label:"Пустая база (свои места и категории)", value:"fresh",  color:"btn-primary" },
      { label:"Скопировать категории и места текущей", value:"copy", color:"btn-ghost"   },
    ]
  );
  if(!init) return;
  const id = uid();
  const newState = init==="copy" ? freshProfileState({copyFrom: state}) : freshProfileState();
  try{ localStorage.setItem(slotKey(id), JSON.stringify(newState)); }
  catch(e){ console.error(e); toast("Не удалось создать базу"); return; }
  profiles.list.push({ id, name: nm });
  saveProfiles(profiles);
  logOp("PROFILE_ADD", `База «${nm}»`);
  const go = await confirmSheet(`База «${nm}» создана. Переключиться на неё сейчас?`, {yes:"Переключиться", no:"Остаться"});
  if(go) switchProfile(id);
  else { saveState(); render(); openProfilesSheet(); }
}
/* ПЕРЕИМЕНОВАНИЕ БАЗЫ. Имя ОБЩЕЙ базы живёт в облаке и оттуда же подтягивается (cloudAutoLink):
   это единственный способ, чтобы «открой базу такую-то» значило одно и то же на всех телефонах.
   Отсюда всё остальное:
     • у ОБЩЕЙ базы имя правится ТОЛЬКО в облаке и ТОЛЬКО владельцем (is_admin). Политика
       bases_update в проде — `has_perm(id,'edit_stock')`, то есть сервер пустил бы и повара; это
       как раз случай, когда клиент обязан быть строже сервера: переименование общей базы — не
       «правка склада»;
     • СНАЧАЛА облако, потом телефон. Раньше локальное имя менялось первым, и при отказе сервера
       человек видел тост «повторите при связи», а имя тут же откатывалось ближайшей привязкой к
       облаку — повторять было нечего, объяснения не было. Теперь при отказе имя просто не
       меняется, и тост говорит именно это;
     • не-владельцу кнопка больше не притворяется. Прежний текст обещал «имя изменится только на
       этом телефоне», а первый же вход/возврат сети/обновление членства возвращали облачное имя:
       кнопка была пустышкой, которая ещё и врала. Теперь отказ звучит сразу, до ввода;
     • «вы не владелец» говорим ТОЛЬКО когда это ЗНАЕМ. Права живут в облачном профиле, а на
       холодном старте без связи он пуст — и владелец, открыв приложение на вахте, получал
       «Имя общей базы меняет владелец»: приложение сообщало ему, что он не он. Ветка «нет связи,
       повторите» при этом была недостижима ровно тогда, когда была нужна. Профиль не загружен —
       это не отказ в правах, это отсутствие связи, так и говорим;
     • локальная (не привязанная) база — как была: имя устройства, меняется без облака. */
async function renameProfile(id){
  const p = profiles.list.find(x=>x.id===id); if(!p) return;
  const linked = !!p.cloudId;
  const roleKnown = !!cloud.profile;                                    // профиль облака загружен — права известны
  const isOwner = !!(cloud.profile && cloud.profile.is_admin);
  const hasTok  = !!(cloud.session && cloud.session.access_token);
  if(linked && !(isOwner && cloud.ready && hasTok)){
    toast(roleKnown && !isOwner
      ? "Имя общей базы меняет владелец. На этом телефоне оно подтягивается из облака"
      : "Имя общей базы хранится в облаке — нет связи. Повторите при связи");
    return;
  }
  const hint = linked
    ? "База общая: имя хранится в облаке, новое увидит вся бригада."
    : "База локальная — имя хранится на этом устройстве.";
  const name = await promptSheet(`Переименовать «${p.name}»\n${hint}`, p.name, {title:"Переименовать базу"});
  if(name===null) return;
  const nm = cleanName40(name);
  if(!nm || nm===p.name) return;
  if(profiles.list.some(x=>x.id!==id && x.name.toLowerCase()===nm.toLowerCase())){ toast("Имя занято"); return; }
  if(linked){
    // облако — источник истины: не приняло, значит имя не менялось нигде (иначе будет откат без объяснений)
    try{
      const tok = cloud.session && cloud.session.access_token;
      await cloudRest(`bases?id=eq.${encodeURIComponent(p.cloudId)}`, tok, { method:"PATCH", returnResponse:true,
        headers:{ "Content-Type":"application/json", "Prefer":"return=minimal" },
        body: JSON.stringify({ name: nm }) });
      if(cloud.bases) cloud.bases[p.cloudId] = nm;   // локальный снимок имён — чтобы cloudAutoLink не «вернул» старое
    }catch(e){
      console.warn("rename push", e);
      toast("Имя не изменено: общая база переименовывается в облаке, а связи нет. Повторите при связи");
      return;
    }
  }
  p.name = nm;
  saveProfiles(profiles);
  logOp("PROFILE_RENAME", `→ «${nm}»`);
  renderHeader(); openProfilesSheet();
  toast(linked ? "Переименовано — новое имя ушло бригаде" : "База переименована");
}
async function deleteProfile(id){
  if(profiles.list.length<=1){ toast("Нельзя удалить единственную базу"); return; }
  if(id===profiles.activeId){ toast("Сначала переключитесь на другую базу"); return; }
  const p = profiles.list.find(x=>x.id===id); if(!p) return;
  const ok = await confirmSheet(`Удалить базу «${p.name}» со всеми её складами и журналами? Это НЕЛЬЗЯ отменить.`,{danger:true,yes:"Удалить базу"});
  if(!ok) return;
  // двойное подтверждение для необратимого действия
  const ok2 = await confirmSheet(`Точно удалить «${p.name}»? Данные этой базы будут стёрты навсегда.`,{danger:true,yes:"Да, удалить"});
  if(!ok2) return;
  try{ localStorage.removeItem(slotKey(id)); }catch(e){ console.error(e); }
  if(p.cloudId) clearBaseSyncKeys(p.cloudId);   // чистим осиротевшие маркеры синка (dirty + снимки подписей)
  profiles.list = profiles.list.filter(x=>x.id!==id);
  saveProfiles(profiles);
  logOp("PROFILE_DEL", `База «${p.name}»`);
  renderHeader(); openProfilesSheet();
  toast("База удалена");
}
// базы, которые ПОКАЗЫВАЕМ пользователю: при входе в облако прячем НЕпривязанные локальные базы
// (фантомный дефолт «База 1» при установке), если есть хотя бы одна облачная — иначе участник одной базы
// видел бы чужой/пустой локальный дефолт. Офлайн (без облака) — показываем всё как есть.
function visibleProfiles(){
  if(cloud.ready && profiles.list.some(x=>x.cloudId)) return profiles.list.filter(x=>x.cloudId || x.id===profiles.activeId);
  return profiles.list;
}
// Порядок баз в списке «Базы»: регион (Западная→Восточная→Рудная) → номер отряда → имя.
function baseRank(name){
  const s = String(name||"");
  const num = parseInt((s.match(/^\s*(\d+)/)||[])[1] || "999", 10);
  let region = 9;
  if(/западн/i.test(s)) region = 1; else if(/восточн/i.test(s)) region = 2; else if(/ругрп|рудн/i.test(s)) region = 3;
  return { region, num };
}
function sortBases(a, b){
  const ra = baseRank(a.name), rb = baseRank(b.name);
  return (ra.region - rb.region) || (ra.num - rb.num) || String(a.name||"").localeCompare(String(b.name||""), "ru");
}
// «Новая база» = локальная, без синхронизации. Уместна вне облака или у владельца; облачному работнику её прячем,
// иначе он создаст непривязанную базу, которую никто не увидит (и visibleProfiles её потом спрячет).
function canAddLocalBase(){ return !cloud.ready || !!(cloud.profile && cloud.profile.is_admin); }
function openProfilesSheet(){
  if(roleBaseLocked()){ toast("Переключение и управление базами недоступно для вашей роли"); return; }   // начальник заперт на своей базе (+ защита от гонки роли)
  const rows = visibleProfiles().slice().sort(sortBases).map(p=>{
    const isActive = p.id===profiles.activeId;
    return `<div class="flex items-center gap-2 text-sm py-2 border-b border-gray-800" data-profid="${esc(p.id)}">
      <span class="flex-1 min-w-0 truncate ${isActive?"font-bold":""}">${isActive?ico("check",16)+" ":""}${esc(p.name)}</span>
      ${isActive
        ? `<span class="badge badge-green">текущая</span>`
        : `<button class="btn btn-primary text-xs" data-profact="switch">Открыть</button>`}
      <button class="btn btn-ghost text-xs" data-profact="rename" aria-label="Переименовать базу" title="Переименовать">${ico("edit")}</button>
      ${isActive?"":`<button class="btn btn-ghost text-xs" data-profact="delete" aria-label="Удалить базу" title="Удалить">${ico("trash")}</button>`}
    </div>`;
  }).join("");
  openSheet(`
    <div class="font-bold text-xl mb-1">${ico("home",20)} Базы</div>
    <div class="text-xs opacity-70 mb-3">У каждой базы свой склад, журналы и места хранения. Переключение сохраняет текущую базу и открывает выбранную.</div>
    <div class="space-y-1 max-h-72 overflow-y-auto" id="profList">${rows||`<div class="opacity-70 text-sm py-2">Баз пока нет</div>`}</div>
    <div class="flex gap-2 pt-3">
      ${canAddLocalBase()?`<button class="btn btn-primary flex-1" id="profAddBtn">${ico("plus",18)} Новая база</button>`:""}
      <button class="btn btn-ghost ${canAddLocalBase()?"":"flex-1"}" data-close>Закрыть</button>
    </div>
  `);
  const body = document.getElementById("sheetBody");
  const addBtn = body.querySelector("#profAddBtn"); if(addBtn) addBtn.addEventListener("click", ()=>addProfile());
  body.querySelector("#profList").addEventListener("click", e=>{
    const btn = e.target.closest("[data-profact]"); if(!btn) return;
    const row = btn.closest("[data-profid]"); if(!row) return;
    const pid = row.dataset.profid;
    const act = btn.dataset.profact;
    if(act==="switch") switchProfile(pid);
    else if(act==="rename") renameProfile(pid);
    else if(act==="delete") deleteProfile(pid);
  });
}
const todayStr = () => {
  // локальная дата пользователя в формате YYYY-MM-DD (не UTC: иначе вечером/утром daysLeft ошибается на ±1 день)
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
/* СТРОГО валидируем формат: результат подставляется в innerHTML в 20+ местах, а на вход
   приходят и облачные строки от других участников (journal_entries.data.batchExpiry, tasks.data.due —
   на pull санитайзятся только id). Прежняя версия на строке без «-» возвращала её ЦЕЛИКОМ
   ("undefined.undefined.<img onerror=...>") → stored-XSS у любого, кто открыл журнал/задачи.
   Мусор больше не попадает в разметку — показываем «—». */
const fmtDate = (s) => {
  if(!s) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if(!m) return "—";
  return `${m[3]}.${m[2]}.${m[1]}`;
};
const daysLeft = (s) => { if(!s) return null; const a=new Date(s+"T00:00:00"); const b=new Date(todayStr()+"T00:00:00"); if(isNaN(a)||isNaN(b)) return null; return Math.round((a-b)/86400000); };
// сортировка партий «по ближайшему сроку»: пустой срок уходит в конец
const byExpiry = (a,b)=>(a.expiry||"9999").localeCompare(b.expiry||"9999");
/* Разбор числа. ЕДИНСТВЕННЫЙ разделитель — ВСЕГДА десятичный, даже если после него ровно три
   цифры: «0,532» → 0.532, «1,250» → 1.25, «12,345» → 12.345. Прежняя эвристика считала одну
   группу из трёх цифр тысячами: шаблон ^\d{1,3}(,\d{3})+$ совпадал с «0,532» (начало съедало
   «0», группа — «,532») и давал 532. Выдача мяса 0,532 кг молча не проходила проверку «Не
   хватает на складе» и не применялась вовсе, тогда как 0,53 кг применялась.
   Группировку тысяч признаём только там, где она однозначна:
     • пробел/nbsp — «1 234,5» → 1234.5 (разделитель снимается первой строкой функции);
     • ДВЕ и более групп по три цифры — «1,234,567» / «1.234.567» → 1234567;
     • оба разделителя сразу — «1.234,5» / «1,234.5» → 1234.5 (последний из них десятичный).
   Целая часть у группировки не может начинаться с нуля ([1-9]), поэтому ведущий ноль перед
   разделителем — всегда десятичная дробь.
   КОМПРОМИСС: «1,000» теперь 1, а не 1000. Это осознанно: приложение — склад кухни, где ручной
   ввод веса с тремя знаками (мясо, рыба, сыр) основной сценарий, а настоящая тысяча набирается
   «1000» или «1 000». Разбор накладных не страдает: в xlsx числовые ячейки приходят ЧИСЛАМИ и
   в эту ветку не заходят, а CSV читается с raw:true и здесь как раз нуждается в десятичной
   запятой («Мясо;0,532;кг» → 0.532). */
function parseNum(v){
  let s = String(v==null?"":v).replace(/[\s\u00A0]/g,"").trim();
  if(!s) return 0;
  const hasDot = s.includes("."), hasComma = s.includes(",");
  if(hasDot && hasComma){
    // последний разделитель — десятичный, остальные — тысячи
    if(s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g,"").replace(",", ".");
    else s = s.replace(/,/g,"");
  } else if(hasComma){
    if(/^[1-9]\d{0,2}(,\d{3}){2,}$/.test(s)) s = s.replace(/,/g,""); // «1,234,567» → 1234567
    else s = s.replace(",", ".");                                    // «0,532» → 0.532, «1,250» → 1.25
  } else if(hasDot){
    if(/^[1-9]\d{0,2}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g,""); // EU «1.234.567» → 1234567
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}
// тег движения для журнала операций (logOp)
const opTag = k => k==="receipt"?"IN":(k==="issue"?"OUT":"WRITEOFF");
// примечание для записи/партии, созданной из заказа (было продублировано 4×)
const orderNote = (op, suffix="") => `Из заказа${op&&op.note?": "+op.note:""}`+(suffix?" "+suffix:"");
const esc = (s) =>(s??"").toString().replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* Округление количеств: устраняет накопление ошибок плавающей точки (0.1+0.2=0.30000000000000004).
   3 знака достаточно для кг/л (граммы/мл), для шт/кор/уп/меш — фактически целое число. */
const roundQty = (n) => {
  /* Строку разбираем ТЕМ ЖЕ parseNum, что и поля ввода. «7,5» приходит не только из формы: так
     пишут количество в JSON-бэкапе, в CSV-накладной (читается raw:true, запятая остаётся) и в
     облачных данных, набранных на другом устройстве. Number("7,5") = NaN → функция возвращала 0,
     то есть 7,5 кг молча превращались в НОЛЬ при импорте и при нормализации на старте. */
  const x = (typeof n === "number") ? n : parseNum(n);
  if(!Number.isFinite(x)) return 0;
  return Math.round(x*1000)/1000;
};
/* Остаток на складе отрицательным не бывает, но roundQty намеренно оставлен ЗНАКОВЫМ: на нём
   считается ledger по журналу (выдач больше приходов — законный минус), разности вида
   `b.qty - amount` и `it.qty + sign*n`, которые проверяются на «< 0» уже ПОСЛЕ округления, и
   3-way слияние остатков. Клампим поэтому не внутри roundQty, а точечно — там, где число
   становится ХРАНИМЫМ остатком карточки или партии: импорт файла, pull из облака, нормализация
   на старте. Файл с "qty": -5 иначе оседал в базе минусом и уезжал всей бригаде. */
const stockQty = (n) => Math.max(0, roundQty(n));
/* Форматирование qty для UI/экспорта: убирает хвостовые нули, оставляя «человеческое» представление. */
const fmtQty = (n) => {
  const x = roundQty(n);
  return Number.isInteger(x) ? String(x) : x.toFixed(3).replace(/0+$/,"").replace(/\.$/,"");
};

/* ---------- Партии (batches) ----------
   Модель: stockItem.batches = [{id, qty, expiry, location, note, createdAt}]
   - Если batches пуст/нет — карточка работает в legacy режиме (qty/expiry/location напрямую).
   - Если batches непустой — qty/expiry/location становятся ПРОИЗВОДНЫМИ (агрегатами).
   syncItemFromBatches() пересчитывает агрегаты после любой мутации партий. */
function batchesOf(it){ return Array.isArray(it?.batches) ? it.batches : []; }
function hasBatches(it){ return batchesOf(it).length > 0; }
function totalQtyOf(it){
  const b = batchesOf(it);
  if(b.length===0) return roundQty(it?.qty || 0);
  return roundQty(b.reduce((s,x)=> s + roundQty(x.qty||0), 0));
}
function locationsOf(it){
  const b = batchesOf(it);
  if(b.length===0) return it?.location ? [it.location] : [];
  const set = new Set(b.map(x=>x.location||"").filter(Boolean));
  return [...set].sort();
}
function nearestExpiryOf(it){
  const b = batchesOf(it);
  const list = b.length ? b.map(x=>x.expiry).filter(Boolean) : (it?.expiry?[it.expiry]:[]);
  if(!list.length) return "";
  return list.slice().sort()[0]; // YYYY-MM-DD сортируется лексикографически
}
function expiringBatchOf(it){
  // партия с ближайшим сроком — используется для подсветки «срок Y в месте Z»
  const b = batchesOf(it);
  if(!b.length) return null;
  const withExp = b.filter(x=>x.expiry);
  if(!withExp.length) return null;
  return withExp.slice().sort((a,b)=>a.expiry.localeCompare(b.expiry))[0];
}
function syncItemFromBatches(it){
  if(!hasBatches(it)) return; // legacy режим — ничего не делаем
  // нормализуем qty в каждой партии и считаем агрегаты
  for(const x of it.batches){ if(x.qty!=null) x.qty = roundQty(x.qty); }
  it.qty = totalQtyOf(it);
  it.expiry = nearestExpiryOf(it);
  const locs = locationsOf(it);
  it.location = locs.length===1 ? locs[0] : ""; // при нескольких — карточный location пустой, UI показывает «N мест»
  it.updatedAt = new Date().toISOString();
}
/* Финализация после мутации партий: если партий не осталось — карточка возвращается
   в legacy-режим с ОБНУЛЁННЫМИ агрегатами (иначе фантомный остаток/просрочка от старых значений). */
function finalizeBatchMutation(it){
  if(!Array.isArray(it.batches)) return;
  if(it.batches.length===0){
    it.qty = 0; it.expiry = ""; it.location = "";
    it.updatedAt = new Date().toISOString();
    delete it.batches;
  } else {
    syncItemFromBatches(it);
  }
}
/* ОСТАТОК КОНЧИЛСЯ — СРОК И МЕСТО КОНЧИЛИСЬ ВМЕСТЕ С НИМ. У карточки С ПАРТИЯМИ это делает
   finalizeBatchMutation: пустой список партий обнуляет агрегаты. У карточки БЕЗ партий (а это
   большинство — всё, что заведено через «＋ Продукт») расход до нуля оставлял expiry/location как
   есть. На экране их не видно — карточка прячет срок при нулевом остатке, — но данные никуда не
   девались, и СЛЕДУЮЩИЙ ПРИХОД поднимал остаток вместе со старым сроком: человек оприходовал
   свежую партию, а приложение показывало ему срок давно съеденной. Особенно вредно после списания
   по сроку: просроченная дата возвращалась вместе с новым приходом и позиция снова горела красным.
   Чистим ТОЛЬКО ПЕРЕХОД в ноль (было >0, стало 0): карточку каталога, заведённую с нулём и заранее
   проставленным сроком, никто не трогает. */
function clearExpiryOnZero(it, hadQty){
  if(!it || hasBatches(it)) return false;
  if(!(Number(hadQty||0) > 0)) return false;
  if(roundQty(Number(it.qty||0)) > 0) return false;
  if(!it.expiry && !it.location) return false;
  it.expiry = ""; it.location = ""; it.updatedAt = new Date().toISOString();
  return true;
}

/* ---------- Input sanitization ---------- */
const SAFE_ID = /^[A-Za-z0-9_\-]{1,64}$/;
const safeId = (v) => (typeof v==="string" && SAFE_ID.test(v)) ? v : uid();
const cleanCatName = (s) => (typeof s==="string") ? s.replace(/[<>'"\\\r\n]/g,"").slice(0,40).trim() : "";
// единый санитайзер коротких имён (места хранения, имена баз и т.п.): убираем опасные символы, ≤40
function cleanName40(s){ return String(s).replace(/[<>'"\\&\r\n]/g,"").trim().slice(0,40); }
// уникальные очищенные имена (часто повторяющийся паттерн); union-вариант для двух списков
const uniqClean = arr => [...new Set((arr||[]).map(cleanName40).filter(Boolean))];
const unionClean = (a,b) => uniqClean([...(a||[]), ...(b||[])]);
const applyTomb = (names, tomb) => (names||[]).filter(n=>!(tomb||[]).includes(n));   // вычесть надгробия из списка имён
function hasBadChars(s){ return /[<>'"\\&\r\n]/.test(String(s)); }
// проверка короткого имени (место/категория): ≤40 символов и без опасных символов.
// показывает тост и возвращает false, если не прошло; true — если ОК (было продублировано 3×)
function validShortName(s){
  if(String(s).length>40){ toast("Слишком длинно (≤40 символов)"); return false; }
  if(hasBadChars(s)){ toast("Нельзя символы < > ' \" \\ &"); return false; }
  return true;
}
function sanitizeIds(arr){
  if(!Array.isArray(arr)) return [];
  for(const it of arr){ if(it && typeof it==="object") it.id = safeId(it.id); }
  return arr;
}
/* Единая санитизация id и чек-листов: id уходят в inline-onclick, поэтому её обязаны пройти
   ВСЕ пути появления данных — старт, импорт и storage-событие с другого устройства. Раньше
   это было только в стартовом блоке, и normalizeState() после слияния/перечитывания состояния
   форму чинил, а id — нет. safeId идемпотентен, повторный вызов ничего не портит. */
function sanitizeStateIds(){
  sanitizeIds(state.stock);
  sanitizeIds(state.tasks);
  sanitizeIds(state.log);
  if(state.journals) for(const k of JOURNAL_KEYS) sanitizeIds(state.journals[k]);
  if(Array.isArray(state.tasks)) for(const t of state.tasks){
    if(t && Array.isArray(t.items)){
      t.items = t.items.filter(i=>i && typeof i==="object").map(i=>({
        id: safeId(i.id), text: typeof i.text==="string" ? i.text.slice(0,200) : "", done: !!i.done
      })).filter(i=>i.text);
      if(t.items.length===0) delete t.items;
    }
  }
}
/* --- per-field валидаторы импорта (структура + нормализация); поведение идентично исходному validateImport --- */
function validateArrayField(obj, field){
  if(obj[field]!==undefined && !Array.isArray(obj[field])) throw new Error(`поле ${field} не массив`);
  // Не-объекты внутри массива ("stock":[null] / ["Мука"]) выбрасываем СРАЗУ: иначе битое
  // состояние успевает записаться в localStorage, а renderDashboard падает на старте —
  // приложение не открывается и само не восстанавливается.
  if(Array.isArray(obj[field])) obj[field] = obj[field].filter(x=>x && typeof x==="object" && !Array.isArray(x));
}
function validateJournalsField(obj){
  if(obj.journals!==undefined){
    if(typeof obj.journals!=="object" || Array.isArray(obj.journals)) throw new Error("journals не объект");
    for(const k of JOURNAL_KEYS){
      if(obj.journals[k]!==undefined && !Array.isArray(obj.journals[k])) throw new Error(`journals.${k} не массив`);
      if(obj.journals[k]===undefined) obj.journals[k] = [];
      obj.journals[k] = obj.journals[k].filter(x=>x && typeof x==="object" && !Array.isArray(x));
    }
  }
}
function validateCategoriesField(obj){
  if(obj.categories!==undefined){
    if(typeof obj.categories!=="object" || Array.isArray(obj.categories)) throw new Error("categories не объект");
    for(const k of STOCK_TYPE_KEYS){
      if(obj.categories[k]!==undefined && !Array.isArray(obj.categories[k])) throw new Error(`categories.${k} не массив`);
      if(Array.isArray(obj.categories[k])) obj.categories[k] = obj.categories[k].map(cleanCatName).filter(Boolean);
    }
  }
}
function validateLocationsField(obj){
  if(obj.locations!==undefined){
    if(typeof obj.locations!=="object" || Array.isArray(obj.locations)) throw new Error("locations не объект");
    for(const k of STOCK_TYPE_KEYS){
      if(obj.locations[k]!==undefined && !Array.isArray(obj.locations[k])) throw new Error(`locations.${k} не массив`);
      if(Array.isArray(obj.locations[k])) obj.locations[k] = uniqClean(obj.locations[k]);
    }
  }
}
function validateChecklistsField(obj){
  if(obj.checklists!==undefined){
    if(typeof obj.checklists!=="object" || Array.isArray(obj.checklists)) throw new Error("checklists не объект");
    if(obj.checklists.kitchen!==undefined && !Array.isArray(obj.checklists.kitchen)) throw new Error("checklists.kitchen не массив");
    if(Array.isArray(obj.checklists.kitchen)){
      obj.checklists.kitchen = obj.checklists.kitchen
        .filter(c=>c && typeof c==="object")
        .map(c=>({ id: safeId(c.id), text: String(c.text||"").slice(0,200), done: !!c.done }));
    }
  }
}
// нормализуем id у всех записей
function normalizeImportIds(obj){
  if(obj.stock) sanitizeIds(obj.stock);
  if(obj.tasks){
    sanitizeIds(obj.tasks);
    // чек-листы задач: id пунктов идут в inline-onclick → санитизируем при импорте (XSS)
    for(const t of obj.tasks){
      if(!t || typeof t!=="object") continue;
      if(Array.isArray(t.items)){
        t.items = t.items.filter(i=>i&&typeof i==="object")
          .map(i=>({ id:safeId(i.id), text:String(i.text||"").slice(0,200), done:!!i.done }))
          .filter(i=>i.text);
      }
      // поля задачи идут в HTML формы редактирования (due/time — в value атрибута) → валидируем при импорте,
      // иначе мусорная/вредоносная строка в due/time = XSS и ломает daysLeft/сортировку
      t.due  = (typeof t.due==="string"  && /^\d{4}-\d{2}-\d{2}$/.test(t.due))  ? t.due  : "";
      t.time = (typeof t.time==="string" && /^\d{2}:\d{2}$/.test(t.time))       ? t.time : "";
      t.title    = typeof t.title==="string" ? t.title.slice(0,200) : "";
      t.category = typeof t.category==="string" ? cleanCatName(t.category) : "";
      t.priority = TASK_PRIOS.includes(t.priority) ? t.priority : "Средний";
      t.repeat   = ["Нет","День","Неделя","Месяц"].includes(t.repeat) ? t.repeat : "Нет";
    }
  }
  if(obj.log)   sanitizeIds(obj.log);
  if(obj.journals){
    for(const k of JOURNAL_KEYS){
      if(obj.journals[k]) sanitizeIds(obj.journals[k]);
    }
  }
}
// нормализуем ОДНУ позицию склада. Применяется И при импорте, И при загрузке из облака:
// в облако данные мог записать любой участник с edit_stock, поэтому доверять им нельзя так же, как файлу.
// - type идёт в inline-onclick без esc() → только известные ключи (иначе XSS из облака/импорта);
// - qty/партии гасим от float-эпсилонов и мусора; невалидный srок карточки сбрасываем (иначе ломает fmtDate/daysLeft);
// - после чистки партий пересчитываем qty/срок карточки из партий (иначе остаток и сумма партий расходятся).
/* Санитайз массива партий, пришедшего ИЗ ОБЛАКА (jsonb пишет любой участник с edit_stock).
   Обязателен ВЕЗДЕ, где облачные партии попадают в state.stock: b.id подставляется в
   inline-onclick (deleteBatch/openMove/openBatchEdit), поэтому без safeId это XSS;
   плюс фильтр qty>0 (иначе фантомные место/срок при нулевом остатке) и валидация срока.
   Раньше блок жил только внутри normalizeStockItem, а 3-way merge писал cr.batches сырыми. */
function sanitizeBatches(arr){
  if(!Array.isArray(arr)) return [];
  return arr.filter(b => b && typeof b==="object").map(b => ({
    id: safeId(b.id),
    qty: stockQty(b.qty||0),   // остаток партии из файла/облака: минус — не «долг», а порча данных (ниже отсеивается фильтром qty>0)
    expiry: (typeof b.expiry==="string" && /^\d{4}-\d{2}-\d{2}$/.test(b.expiry)) ? b.expiry : "",
    location: typeof b.location==="string" ? cleanName40(b.location) : "",   // defense-in-depth поверх esc на рендере
    note: typeof b.note==="string" ? b.note.slice(0,200) : "",
    createdAt: typeof b.createdAt==="string" ? b.createdAt : new Date().toISOString(),
  })).filter(b => b.qty>0);
}
function normalizeStockItem(s){
  if(!s || typeof s!=="object") return s;
  if(!STOCK_TYPE_KEYS.includes(s.type)) s.type = "product";
  if(s.qty!=="" && s.qty!=null) s.qty = stockQty(s.qty);   // хранимый остаток карточки: не ниже нуля, «7,5» — не ноль
  // канон ед.: пустая→шт, упаковка→уп (иначе unit-aware match плодит дубли)
  if(typeof _impUnitKey==="function"){
    const uk = _impUnitKey(s.unit);
    if(uk) s.unit = uk;
    else if(!String(s.unit||"").trim()) s.unit = "шт";
  } else if(!String(s.unit||"").trim()) s.unit = "шт";
  /* Срок карточки: гасим не только «строку не того вида». JSON из облака и из файла бэкапа даёт
     и числа, и массивы, а проверка была только для строк — значение уезжало в разметку как есть.
     `["\" onfocus=… x=\""]` в шаблоне `value="${vExp}"` разрывает атрибут: то же самое, что уже
     ловили на fmtDate. Трогаем ТОЛЬКО присутствующее поле — иначе у каждой карточки без срока
     появлялся бы новый ключ и уезжал в облако пустой правкой. */
  if(s.expiry!=null && (typeof s.expiry!=="string" || (s.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(s.expiry)))) s.expiry = "";
  /* Мин. запас не проверялся вообще НИГДЕ, кроме формы: из облака и бэкапа сюда попадала любая
     строка, и она же рисовалась в value="…" без экранирования. Оставляем ровно то, что пишет
     saveStock: пусто или число. «abc» → пусто, а НЕ ноль: ноль зажёг бы «низкий запас» на всём
     складе (та же ловушка описана в saveStock). */
  if(s.minStock!=null && s.minStock!==""){
    const _ms = s.minStock;
    const ok = (typeof _ms==="number" && Number.isFinite(_ms))
            || (typeof _ms==="string" && /^[0-9 \u00A0.,]+$/.test(_ms) && /\d/.test(_ms));
    s.minStock = ok ? Math.max(0, roundQty(_ms)) : "";
  }
  if(Array.isArray(s.batches)){
    s.batches = sanitizeBatches(s.batches);
    if(s.batches.length===0) delete s.batches;
    else syncItemFromBatches(s);   // остаток/срок карточки = из партий
  }
  return s;
}
// гасим float-эпсилоны на входе, чтобы не тащить мусор из старых экспортов
function normalizeImportStockQty(obj){
  if(Array.isArray(obj.stock)) for(const s of obj.stock) normalizeStockItem(s);
}
function normalizeImportJournalsQty(obj){
  if(obj.journals){
    for(const k of JOURNAL_KEYS){
      if(Array.isArray(obj.journals[k])){
        for(const op of obj.journals[k]){ if(op && op.qty!=null) op.qty = roundQty(op.qty); }
      }
    }
  }
}
function validateImport(obj){
  if(!obj || typeof obj!=="object" || Array.isArray(obj)) throw new Error("корневой объект некорректен");
  validateArrayField(obj, "stock");
  validateArrayField(obj, "tasks");
  validateArrayField(obj, "log");
  validateJournalsField(obj);
  validateCategoriesField(obj);
  validateLocationsField(obj);
  validateChecklistsField(obj);
  normalizeImportIds(obj);
  normalizeImportStockQty(obj);
  normalizeImportJournalsQty(obj);
  return obj;
}

/* пост-загрузочная нормализация (loadState() выполнился до объявления хелперов) */
if(!Array.isArray(state.stock)) state.stock = [];
if(!Array.isArray(state.tasks)) state.tasks = [];
if(!Array.isArray(state.log))   state.log   = [];
if(!state.journals || typeof state.journals!=="object" || Array.isArray(state.journals))
  state.journals = emptyJournals();
for(const k of JOURNAL_KEYS){
  if(!Array.isArray(state.journals[k])) state.journals[k] = [];
}
/* Типы склада: продукты / хозтовары / инструменты. Единый источник для UI и данных. */
const STOCK_TYPES = [
  { key:"product",   icon:"leaf", label:"Продукты",   addLabel:"Продукт",    short:"Продукты"   },
  { key:"household", icon:"bottle", label:"Хозтовары",   addLabel:"Хозтовар",   short:"Хозка"      },
  { key:"tool",      icon:"wrench", label:"Инструменты", addLabel:"Инструмент", short:"Инструменты"},
];
const STOCK_TYPE_KEYS = STOCK_TYPES.map(t=>t.key);
const typeMeta = (k) => STOCK_TYPES.find(t=>t.key===k) || STOCK_TYPES[0];
// доступные типы склада для роли: Механик/Электрик — только инструменты; Повар — без инструментов; остальные — все.
// (activeMember определён ниже, но объявления функций подняты — на момент рендера всё готово)
function allowedTypeKeys(){
  // выравнивание с серверным can_see_type: владелец и любая орг-роль (директор/бухгалтер/нач.партии) → все типы.
  if(typeof cloud!=="undefined"){
    if(cloud.profile && cloud.profile.is_admin) return STOCK_TYPE_KEYS.slice();
    if((cloud.orgRoles||[]).some(o=>o.active!==false)) return STOCK_TYPE_KEYS.slice();
  }
  const m = (typeof activeMember==="function") ? activeMember() : null;
  const role = m && m.role;
  if(role==="mechanic") return ["tool"];
  if(role==="cook") return ["product","household"];
  return STOCK_TYPE_KEYS.slice();
}
function visibleStockTypes(){ const a=allowedTypeKeys(); return STOCK_TYPES.filter(t=>a.includes(t.key)); }
const DEFAULT_CATEGORIES = {
  household: ["Химия","Уборка","Расходники","Прочее"],
  tool: ["Электроинструмент","Ручной инструмент","Крепёж и метизы","Сантехника","Электрика","Спецодежда и СИЗ","Прочее"],
};
if(!state.categories || typeof state.categories!=="object"){
  state.categories = { product: [], household: [], tool: [] };
}
for(const k of STOCK_TYPE_KEYS){
  if(!Array.isArray(state.categories[k])){
    state.categories[k] = DEFAULT_CATEGORIES[k] ? DEFAULT_CATEGORIES[k].slice() : [];
  }
}
/* Дефолтные места — seed для state.locations при первом запуске и фолбэк, если массив пуст. */
// Места хранения ПРИВЯЗАНЫ К БАЗЕ и у всех разные — поэтому НЕТ глобальных дефолтов (раньше сюда были зашиты
// реальные места одной базы и засеивались во все → чужие «Серый склад/Морозильная камера» появлялись везде).
// Новая база стартует с пустым списком; пользователь добавляет свои места (в форме позиции есть «＋ Новое место»).
const DEFAULT_LOCATIONS = { product: [], household: [], tool: [] };
function getLocations(type){
  const arr = state.locations?.[type];
  return Array.isArray(arr) ? arr.slice() : [];
}
/* Список мест для формы редактирования — включает orphan-значение (которое есть у записи,
   но было удалено из state.locations), чтобы при сохранении не стереть его молча. */
function getLocationsWithOrphan(type, orphanValues){
  const base = getLocations(type);
  const set = new Set(base);
  const orphans = (Array.isArray(orphanValues) ? orphanValues : [orphanValues])
    .map(v => (v||"").toString().trim())
    .filter(v => v && !set.has(v));
  return [...orphans, ...base];
}
// места для выбора партии: дефолтные места типа + «осиротевшие» (фактически используемые в позиции/её партиях)
function batchLocs(it){ return getLocationsWithOrphan(it.type, (it.batches||[]).map(b=>b.location).concat([it.location])); }
// «Надгробия» (tombstones) удалённых мест/категорий — чтобы удаление РАСПРОСТРАНЯЛОСЬ на устройства,
// а union-слияние настроек не возвращало удалённое имя обратно. Хранятся в settings и синкаются.
function ensureTomb(){
  if(!state.delLoc || typeof state.delLoc!=="object" || Array.isArray(state.delLoc)) state.delLoc={};
  if(!state.delCat || typeof state.delCat!=="object" || Array.isArray(state.delCat)) state.delCat={};
  for(const k of STOCK_TYPE_KEYS){ if(!Array.isArray(state.delLoc[k])) state.delLoc[k]=[]; if(!Array.isArray(state.delCat[k])) state.delCat[k]=[]; }
  if(!Array.isArray(state.delJr)) state.delJr=[];   // надгробия ЯВНО удалённых журнальных записей (id) — чтобы удаление доехало до облака и не воскресало pull-ом
}
// пометить журнальную запись удалённой (append-only облако удаляет только помеченные — усечение квоты надгробий НЕ ставит)
// Кап — АВАРИЙНЫЙ клапан от неограниченного роста (высокий: доставленные надгробия снимаются на синке, см. dropDeliveredTombstones,
// поэтому в норме delJr держит лишь НЕдоставленные — их дропать нельзя, иначе удалённая запись воскреснет на pull).
function tombJr(id){
  if(!id) return; ensureTomb();
  if(!state.delJr.includes(id)) state.delJr.push(id);
  /* Облачная база: НЕ срезаем хвост — недоставленное надгробие терять нельзя, иначе pull
     воскресит запись. Доставленные снимает dropDeliveredTombstones после успешного DELETE.
     ЛОКАЛЬНАЯ база (нет cloudId): тянуть записи неоткуда и воскрешать некому, а снимать
     надгробия тоже некому (dropDeliveredTombstones живёт только на синке) — список рос бы
     вечно и молча съедал квоту телефона у тех, кто облаком не пользуется. Держим хвост. */
  let linked = true;
  try{ linked = !!(typeof activeCloudId==="function" && activeCloudId()); }catch(_){ linked = true; }
  if(!linked){
    if(state.delJr.length>500) state.delJr.splice(0, state.delJr.length-500);
    return;
  }
  if(state.delJr.length>20000) console.warn("delJr oversized", state.delJr.length);
}
// после ПОДТВЕРЖДЁННОГО удаления из облака надгробие больше не нужно (запись там уже мертва и на pull не придёт) —
// убираем из delJr, чтобы он не рос и слепой кап не выбросил ЕЩЁ НЕ доставленные надгробия.
function dropDeliveredTombstones(ids){
  if(!Array.isArray(state.delJr) || !ids || !ids.length) return;
  const done=new Set(ids); const before=state.delJr.length;
  state.delJr = state.delJr.filter(id=>!done.has(id));
  if(state.delJr.length!==before){ const _w=cloud.applying; cloud.applying=true; try{ saveState(); }finally{ cloud.applying=_w; } }
}
function tombAdd(map,type,name){ ensureTomb(); const a=map[type]; if(name && !a.includes(name)) a.push(name); }      // удалили имя → в надгробия
function tombRevive(map,type,name){ ensureTomb(); const i=(map[type]||[]).indexOf(name); if(i>=0) map[type].splice(i,1); } // снова добавили/переименовали в это имя → снимаем надгробие
/* state.locations — пользовательские места хранения. При первом запуске сидим из дефолтов.
   Поля внутри: product[], household[], tool[]. */
if(!state.locations || typeof state.locations!=="object" || Array.isArray(state.locations)){
  state.locations = {};
  for(const k of STOCK_TYPE_KEYS) state.locations[k] = DEFAULT_LOCATIONS[k].slice();
}
for(const k of STOCK_TYPE_KEYS){
  if(!Array.isArray(state.locations[k])) state.locations[k] = [];   // пустой список мест — валиден (места добавляет пользователь под свою базу)
}
// чистим дубликаты, пустоты и опасные символы (XSS-страховка для inline-onclick)
for(const k of STOCK_TYPE_KEYS){
  state.locations[k] = uniqClean(state.locations[k]);
}
ensureTomb();   // инициализируем надгробия удалённых мест/категорий
// если место/категория были удалены (надгробие), не воскрешаем их при ре-сидировании дефолтов выше
for(const k of STOCK_TYPE_KEYS){
  if(state.delLoc[k].length) state.locations[k] = applyTomb(state.locations[k], state.delLoc[k]);
  if(state.delCat[k].length && Array.isArray(state.categories[k])) state.categories[k] = applyTomb(state.categories[k], state.delCat[k]);
}
// общие задачи накладываем ДО санитизации — чтобы их id/чек-листы тоже прошли проверку
loadGlobalTasks();
// id записей и чек-листы задач идут в inline-onclick → защита от XSS из импорта
sanitizeStateIds();

/* нормализация существующих количеств: схлопывает накопленные float-эпсилоны
   (91.54999999999998 → 91.55, 12.620000000000001 → 12.62) и заполняет пустую категорию у продуктов */
for(const s of state.stock){
  if(s.type==="product" && !s.category){
    s.category = (state.categories.product||[]).includes("Прочие продукты") ? "Прочие продукты" : "";
  }
  // ЕДИНАЯ строгая чистка (как при импорте/загрузке из облака): type-whitelist (иначе битый type из старого
  // слота → XSS/краш рендера), float-эпсилоны qty, валидация срока, выкидывание зомби-партий qty≤0
  // (иначе фантомные «место/срок» при нулевом остатке), пересчёт агрегатов из партий.
  normalizeStockItem(s);
}

/* МИГРАЦИЯ ЛЕГАСИ: схлопывание "X (до DATE)"-дубликатов в одну карточку с массивом batches.
   Старая реализация saveBatch() создавала отдельную позицию с суффиксом — теперь группируем их обратно. */
(function migrateLegacyBatchSuffix(){
  const RE = /^(.+?)\s*\(до\s+([^)]+)\)\s*$/;
  // строим индекс по type|category|baseName
  const groups = new Map();
  for(const s of state.stock){
    const m = (s.name||"").match(RE);
    if(!m) continue;
    const baseName = m[1].trim();
    const key = `${s.type}|${s.category||""}|${baseName.toLowerCase()}`;
    if(!groups.has(key)) groups.set(key, { baseName, members: [] });
    groups.get(key).members.push(s);
  }
  if(groups.size===0) return;
  let merged = 0, changed = false;
  for(const {baseName, members} of groups.values()){
    if(members.length<1) continue;
    // ищем «родительскую» карточку — та, у кого имя без суффикса; если нет — берём первый member
    const parent = state.stock.find(x =>
      x.type===members[0].type &&
      (x.category||"")===(members[0].category||"") &&
      (x.name||"").toLowerCase() === baseName.toLowerCase() &&
      !RE.test(x.name||"")
    ) || members[0];
    if(parent.name!==baseName){ parent.name = baseName; changed = true; }
    parent.batches = parent.batches || [];
    // если у parent был свой qty>0 без батча — превращаем в первую партию.
    // ВАЖНО: и для случая parent===members[0] (имя уже переименовано выше,
    // цикл ниже его пропустит — без этого блока собственный остаток терялся бы)
    if(parent.batches.length===0 && roundQty(parent.qty||0) > 0){
      parent.batches.push({
        id: uid(), qty: roundQty(parent.qty||0),
        expiry: parent.expiry||"", location: parent.location||"",
        note: "Слияние при миграции", createdAt: parent.createdAt||new Date().toISOString(),
      });
      changed = true;
    }
    // переносим все members в parent.batches
    for(const m of members){
      if(m===parent) continue; // parent уже учтён блоком выше
      if(roundQty(m.qty||0) > 0 || m.expiry){
        parent.batches.push({
          id: uid(), qty: roundQty(m.qty||0),
          expiry: m.expiry||"", location: m.location||"",
          note: "Из «(до …)»", createdAt: m.createdAt||new Date().toISOString(),
        });
        merged++;
      }
      // удаляем дубликат и переадресуем productId в журналах на parent.id
      if(state.journals){
        for(const k of JOURNAL_KEYS){
          for(const op of (state.journals[k]||[])){
            if(op && op.productId===m.id){ op.productId = parent.id; op.productName = baseName; changed = true; }
          }
        }
      }
      state.stock = state.stock.filter(x=>x.id!==m.id);
      changed = true;
    }
    if(parent.batches.length===0) delete parent.batches;
    else syncItemFromBatches(parent);
  }
  if(merged>0 || changed){ saveState(); console.info(`Миграция партий: схлопнуто ${merged} партий "(до …)"`); }
})();
for(const k of JOURNAL_KEYS){
  for(const op of state.journals[k]){
    if(op && op.qty!=null) op.qty = roundQty(op.qty);
  }
}
// Поступление с ручным названием (до v179) попадало только в журнал — полная сверка v2 (дубли + остатки по журналу).
if(AUTO_RECONCILE) setTimeout(()=>{ try{ runAutoStockJournalReconcile(); }catch(e){ console.warn("stock reconcile", e); } }, 300);

function toast(msg){
  const t=document.getElementById("toast");
  t.textContent=msg; t.classList.remove("hidden");
  clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.add("hidden"),1800);
}
function logOp(action, detail){
  state.log.unshift({ ts:new Date().toISOString(), action, detail });
  state.log = state.log.slice(0,500);
  saveState();
}

/* ---------- Theme ---------- */
// тема индивидуальна у пользователя: 'light' | 'dark' | 'system' (по настройке телефона). Хранится локально.
function themeIsLight(){
  if(state.theme==="light") return true;
  if(state.theme==="dark") return false;
  return !(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);   // system
}
function applyTheme(){
  const light = themeIsLight();
  document.documentElement.classList.toggle("light", light);
  document.body.classList.toggle("bg-gray-950", !light);
  document.body.classList.toggle("text-gray-100", !light);
  document.body.classList.toggle("bg-gray-50", light);
  document.body.classList.toggle("text-gray-900", light);
  document.getElementById("navbar").classList.toggle("bg-gray-950/95", !light);
  document.getElementById("navbar").classList.toggle("bg-white/95", light);
  const _tb=document.getElementById("themeBtn"); if(_tb) _tb.innerHTML = cleanView(light ? ico("sun",20) : ico("moon",20));   // кнопка темы убрана из шапки (тема — в «Внешний вид»); гард на случай отсутствия
  document.querySelector('meta[name="theme-color"]').setAttribute("content", light?"#f9fafb":"#111827");
}

/* ---------- Navigation ---------- */
let currentView = "dashboard";
/* ПЕРЕХОД НА СКЛАД С ДАШБОРДА. Плитка обещает конкретное число, а склад помнит фильтры с прошлого
   захода: вкладку типа, категорию, строку поиска и даже режим журнала. Обычный nav('stock') их не
   трогал — человек с плитки «Сроки истекают (3)» попадал в «Выдачу» или в пустой список по чужой
   категории и читал это как «товары пропали». Сбрасываем всё, что сужает выдачу, и включаем ровно
   тот фильтр, которому плитка соответствует. */
function navStock(expiryFilter){
  stockMode = "stock";
  stockTab = "all";
  stockCat = "";
  stockSearch = "";
  stockLimit = 100;
  stockExpiryFilter = expiryFilter || "all";
  // отложенный обработчик поиска держит ссылку на СТАРОЕ поле ввода и через 250 мс вернул бы
  // набранный текст обратно в stockSearch — сброс отменялся бы сам собой
  clearTimeout(stockSearchT);
  nav("stock");
}
// «Склад» нажали, уже находясь на складе, — это просьба вернуться к чистому списку.
// Единственный способ снять всё разом: фильтры живут в трёх местах (шит фильтров, чипы сроков,
// поиск), и человек искал кнопку «сбросить». Ничего не активно — просто прокрутка наверх.
function navStockOrReset(){
  if(currentView!=="stock"){ nav("stock"); return; }
  const dirty = stockTab!=="all" || stockCat!=="" || stockSearch.trim()!=="" ||
                stockExpiryFilter!=="all" || stockMode!=="stock";
  navStock();
  _scrollTop();
  if(dirty) toast("Фильтры сброшены");
}
function _scrollTop(){ try{ scrollTo({ top:0, behavior:"smooth" }); }catch(_){ scrollTo(0,0); } }
// То же самое на «Задачах»: у них свой лист фильтров (категория + «показывать выполненные»),
// и та же беда — сбросить всё разом было нечем.
function navTasksOrReset(){
  if(currentView!=="tasks"){ nav("tasks"); return; }
  const dirty = taskFilter.cat!=="Все" || taskFilter.showDone;
  taskFilter.cat="Все"; taskFilter.showDone=false;
  render(); _scrollTop();
  if(dirty) toast("Фильтры сброшены");
}
// «Журнал» отдельной кнопки в панели не имеет, поэтому здесь только «Кухня» и «Дашборд» —
// у них фильтров нет, повторное нажатие просто возвращает наверх (привычное поведение вкладок).
function nav(view){
  currentView = view;
  document.querySelectorAll("#views > section").forEach(s=>{
    s.classList.toggle("hidden", s.dataset.view!==view);
  });
  document.querySelectorAll("#navbar .nav-btn").forEach(b=>{
    b.classList.toggle("active", b.dataset.nav===view);
  });
  if(view==="more" && cloud.session?.access_token){
    cloudRefreshRecoveryProfile().finally(()=>render());
  } else render();
}

/* ---------- Экран загрузки ----------
   Убирается ровно там, где дальше показывать уже нечего лишнего: либо человек видит вход, либо роли
   с сервера получены и состав кнопок окончателен. Предохранитель на 7 секунд обязателен: на вахте
   интернета может не быть вовсе, а бэкенд на холодную просыпается десятками секунд — без него
   приложение вставало бы намертво на заставке при живых локальных данных. */
let _splashTimer = null;
function hideSplash(){
  const s = document.getElementById("splash"); if(!s) return;
  clearTimeout(_splashTimer); _splashTimer = null;
  s.style.opacity = "0"; s.style.pointerEvents = "none";
  setTimeout(()=>{ try{ s.remove(); }catch(_){} }, 220);
}
_splashTimer = setTimeout(hideSplash, 7000);

/* Подсказка о составе кнопок с прошлого запуска. Роли живут только в памяти и приезжают по сети,
   поэтому офлайн и на медленной связи их «ещё нет» — а показывать в это время лишние разделы нельзя.
   Это ТОЛЬКО про внешний вид: данные закрыты политиками на сервере, и как только настоящие роли
   приходят, cloudGateTasks пересчитывает всё заново. Помним вместе с id пользователя — телефон
   передают следующей смене, и чужой раскладке тут делать нечего. */
const GATES_KEY = NS+"vahtahoz_gates";
function saveGateHints(t,k){
  try{
    const s = loadCloudSess(); const u = s && s.user && s.user.id; if(!u) return;
    localStorage.setItem(GATES_KEY, JSON.stringify({u, t:!!t, k:!!k}));
  }catch(_){}
}
function loadGateHints(){
  try{
    const h = JSON.parse(localStorage.getItem(GATES_KEY)||"null"); if(!h) return null;
    const s = loadCloudSess(); const u = s && s.user && s.user.id;
    return (u && h.u===u) ? h : null;
  }catch(_){ return null; }
}

/* ---------- Sheet ---------- */
let _sheetOnClose = null;
/* Видим ли экран входа. Разметка гейта несёт инлайновый display:flex И класс hidden,
   поэтому судим по классу — он единственный признак, верный во всех трёх состояниях. */
function gateOpen(){ const g=document.getElementById("loginGate"); return !!g && !g.classList.contains("hidden"); }
let _overGateOnce = false;    // разовое разрешение открыть лист поверх гейта (юр-страницы, смена пароля)
let _sheetRefused = false;    // последний openSheet отказал — промис-обёртки должны разрешиться сразу
function openSheetOverGate(html){ _overGateOnce = true; openSheet(html); }
function openSheet(html){
  /* Лист лежит ВЫШЕ гейта (z-index 100 против 90 — намеренно, ради юр-страниц до входа).
     showLoginGate закрывает уже открытый лист, но не мог помешать листу, который открывается
     ПОЗЖЕ: openMembersSheet и подобные делают openSheet("Загрузка…") → await → openSheet(данные).
     Если во время await сессия отвергнута, завершившийся await показывал логины, роли и «на смене»
     поверх экрана входа. Пускаем поверх гейта только то, что открыто с самого гейта. */
  const over = _overGateOnce; _overGateOnce = false;
  if(gateOpen() && !over){ _sheetRefused = true; return; }
  // предыдущий sheet принудительно закрываем с резолвом null, чтобы await не висел
  // (обнуляем ДО вызова: колбэк может сам звать closeSheet, и тот выполнил бы его повторно)
  if(_sheetOnClose){ const _cb=_sheetOnClose; _sheetOnClose=null; try{ _cb(); }catch(e){} }
  /* Колбэк выше сам может показать экран входа — реальный случай: openSetNewPassword ставит
     _sheetOnClose = exitRecoveryMode. Гейт проверялся ТОЛЬКО до него, поэтому содержимое нового
     листа (склад, логины участников) оказывалось видно ПОВЕРХ логина. Проверяем ещё раз. */
  if(gateOpen() && !over){ _sheetRefused = true; return; }
  _sheetRefused = false;
  const s=document.getElementById("sheet");
  // Заменяем sheetBody на свежий клон, чтобы сбросить все старые addEventListener
  const oldBody = document.getElementById("sheetBody");
  const freshBody = oldBody.cloneNode(false);
  oldBody.replaceWith(freshBody);
  freshBody.innerHTML = cleanView(html);
  s.classList.add("open");
  // Клавиатура телефона перекрывает нижние поля листа (100vh не уменьшается на iOS) — подтягиваем
  // активный инпут к центру. Задержка: анимация появления клавиатуры.
  freshBody.addEventListener("focusin", (e)=>{
    if(e.target && e.target.matches && e.target.matches("input,select,textarea")){
      setTimeout(()=>{ try{ e.target.scrollIntoView({block:"center"}); }catch(_){} }, 250);
    }
  });
  _sheetOpener = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : null;
  document.addEventListener("keydown", _sheetEsc);
}
let _sheetOpener = null;
function _sheetEsc(e){ if(e.key==="Escape") closeSheet(); }   // лист закрывался только тапом по фону
function closeSheet(){
  document.getElementById("sheet").classList.remove("open");
  document.removeEventListener("keydown", _sheetEsc);
  // возвращаем фокус тому, кто открыл лист (иначе после закрытия фокус улетает в начало документа).
  // НО не под гейт: при принудительном разлогине фокус уезжал на кнопку склада за экраном входа.
  if(_sheetOpener){ const el=_sheetOpener; _sheetOpener=null; if(!gateOpen()){ try{ el.focus({preventScroll:true}); }catch(_){} } }
  if(_sheetOnClose){ const cb=_sheetOnClose; _sheetOnClose=null; try{ cb(); }catch(e){} }
}

/* промис-обёртки вместо нативных confirm/prompt */
function confirmSheet(msg, opts={}){
  return new Promise(resolve=>{
    openSheet(`
      <div class="font-bold text-lg mb-3">${esc(opts.title||"Подтверждение")}</div>
      <div class="mb-4 opacity-80 whitespace-pre-line">${esc(msg)}</div>
      <div class="flex gap-2">
        <button class="btn btn-ghost flex-1" id="_confNo">${esc(opts.no||"Отмена")}</button>
        <button class="btn ${opts.danger?"btn-danger":"btn-primary"} flex-1" id="_confYes">${esc(opts.yes||"Ок")}</button>
      </div>
    `);
    // openSheet мог отказать (виден экран входа): элементов в DOM нет, обращение к ним бросило бы
    // TypeError внутрь промиса. Разрешаем тем же исходом, что и закрытие без выбора.
    if(_sheetRefused){ resolve(false); return; }
    _sheetOnClose = ()=>resolve(false);
    document.getElementById("_confNo").onclick = ()=>{ closeSheet(); };
    document.getElementById("_confYes").onclick = ()=>{ _sheetOnClose=null; closeSheet(); resolve(true); };
  });
}
function promptSheet(msg, def="", opts={}){
  return new Promise(resolve=>{
    openSheet(`
      <div class="font-bold text-lg mb-3">${esc(opts.title||"Ввод")}</div>
      <div class="mb-2 opacity-80 whitespace-pre-line">${esc(msg)}</div>
      <input class="input mb-3" id="_promptInp" value="${esc(def)}" ${opts.numeric?'type="text" inputmode="decimal"':''} />
      <div class="flex gap-2">
        <button class="btn btn-ghost flex-1" id="_pNo">Отмена</button>
        <button class="btn btn-primary flex-1" id="_pYes">Ок</button>
      </div>
    `);
    if(_sheetRefused){ resolve(null); return; }   // отказ openSheet (виден гейт) — как отмена
    const inp = document.getElementById("_promptInp");
    setTimeout(()=>{ inp.focus(); inp.select?.(); },50);
    _sheetOnClose = ()=>resolve(null);
    const ok = ()=>{ const v=inp.value; _sheetOnClose=null; closeSheet(); resolve(v); };
    inp.addEventListener("keydown", e=>{ if(e.key==="Enter") ok(); });
    document.getElementById("_pNo").onclick = ()=>{ closeSheet(); };
    document.getElementById("_pYes").onclick = ok;
  });
}
function chooseSheet(msg, options){
  // options: [{label, value, color?}]
  return new Promise(resolve=>{
    openSheet(`
      <!-- whitespace-pre-line: почти все вызовы шлют двустрочный текст («Что делаем?\nПодробность»),
           а без класса он склеивался в одну строку — как в confirmSheet/promptSheet, там класс был -->
      <div class="font-bold text-lg mb-3 whitespace-pre-line">${esc(msg)}</div>
      <div class="space-y-2">
        ${options.map((o,i)=>`<button class="btn ${o.color||"btn-primary"} w-full" data-choice="${i}">${esc(o.label)}</button>`).join("")}
        <button class="btn btn-ghost w-full" data-choice="-1">Отмена</button>
      </div>
    `);
    if(_sheetRefused){ resolve(null); return; }   // отказ openSheet (виден гейт) — как отмена
    _sheetOnClose = ()=>resolve(null);
    document.getElementById("sheetBody").addEventListener("click", e=>{
      const t = e.target.closest("[data-choice]"); if(!t) return;
      const i = Number(t.dataset.choice);
      _sheetOnClose = null;
      closeSheet();
      resolve(i<0 ? null : options[i].value);
    });
  });
}
document.getElementById("sheet").addEventListener("click", e=>{
  /* closest, а не сам e.target: крестик в шапке листа фильтров — это <div data-close> с ИКОНКОЙ
     внутри, и палец почти всегда попадает по <svg>/<path>, у которых своего data-close нет.
     Проверка «e.target.dataset.close» на них молча давала undefined, и крестик не закрывал лист.
     Подъём вверх безопасен: единственный внешний data-close — .sheet-bg, он лежит РЯДОМ
     с #sheetBody (сосед, не предок), так что клики внутри листа его не заденут. */
  if(e.target.closest && e.target.closest("[data-close]")) closeSheet();
});
// role="button" + tabindex у крестика обещают клавиатуру — держим обещание
document.getElementById("sheet").addEventListener("keydown", e=>{
  if(e.key!=="Enter" && e.key!==" ") return;
  const t = e.target.closest && e.target.closest(".sh-x[data-close]");
  if(!t) return;
  e.preventDefault(); closeSheet();
});

/* ---------- Stock helpers ---------- */
const inStock = (it) => totalQtyOf(it) > 0;
function stockStatus(it){
  // позиции без остатка ("архивные") — отдельный спокойный статус, всегда в конце списка
  if(!inStock(it)) return { color:"gray", text:"Нет в наличии", rank:99, out:true };
  const tq = totalQtyOf(it);
  const low = (it.minStock!==""&&it.minStock!=null && tq <= Number(it.minStock));
  // для подсветки срока — берём «ближайший» по всем партиям; если партий нет — it.expiry
  const expiry = nearestExpiryOf(it);
  const expBatch = expiringBatchOf(it);
  // суффикс «в Морозильной» включается только когда мест ≥ 2 (иначе и так понятно из карточки)
  const locSuffix = (expBatch && locationsOf(it).length>=2 && expBatch.location)
    ? ` · ${expBatch.location}` : "";
  // срок/гарантия подсвечивается у ЛЮБОГО типа, если он указан (хозхимия, гарантия инструмента) —
  // так бейдж карточки согласован с фильтром «Просрочка/Скоро», который тоже идёт по s.expiry
  if(expiry){
    const d = daysLeft(expiry);
    if(d<0)  return { color:"red",    text:`Просрочено (${-d} дн.)${locSuffix}`, rank:0, expiry, expBatch };
    if(d<=3) return { color:"red",    text:`Срок ≤ ${d} дн.${locSuffix}`,         rank:1, expiry, expBatch };
    if(d<=14)return { color:"yellow", text:`Срок ${d} дн.${locSuffix}`,           rank:2, expiry, expBatch };
  }
  if(low) return { color:"yellow", text:`Низкий запас`, rank:3 };
  return { color:null, text:"", rank:9 };
}
function sortedStock(items){
  // мемоизируем rank: stockStatus()→totalQtyOf() делает reduce по партиям, а компаратор
  // вызывал бы его O(n log n) раз. Кешируем по одному вызову на элемент.
  const rankOf = new Map();
  const rank = it => { let r = rankOf.get(it); if(r===undefined){ r = stockStatus(it).rank; rankOf.set(it, r); } return r; };
  return [...items].sort((a,b)=>{
    const ra=rank(a), rb=rank(b);
    if(ra!==rb) return ra-rb;
    const ea=a.expiry||"9999-12-31", eb=b.expiry||"9999-12-31";
    if(ea!==eb) return ea.localeCompare(eb);
    return (a.name||"").localeCompare(b.name||"","ru");
  });
}

/* ============================================================
   RENDER
   ============================================================ */
function render(){
  renderHeader();
  try{ if(typeof cloudGateTasks==="function") cloudGateTasks(); }catch(_){}
  if(currentView==="dashboard") renderDashboard();
  if(currentView==="tasks") renderTasks();
  if(currentView==="stock") renderStock();
  if(currentView==="kitchen") renderKitchen();
  if(currentView==="more") renderMore();
  if(currentView==="notifs") renderNotifs();
  if(currentView==="files") renderFiles();
  syncNavbarBottom();   // высота полотна поменялась → могло поменяться и место нижней панели
}

/* НИЖНЯЯ ПАНЕЛЬ НЕ НА НИЗУ ЭКРАНА (жалоба владельца, Android, установленное приложение).
   На «Задачах» без задач панель стояла на ~130px выше настоящего низа, а на «Складе» с длинным
   списком — вплотную. Само не исправлялось: ни прокруткой, ни уходом в другой раздел и обратно.
   position:fixed привязан к малому вьюпорту, и на экране, который нечего прокручивать, панель
   так и парковалась по его нижнему краю.

   Почему не правкой CSS: `min-height:100svh` у body стоит осознанно — на iOS `100vh` создавал
   лишнюю прокрутку, Safari дёргал свою панель и навигация на миг вставала посреди экрана
   (см. комментарий у правила). Менять высоту вьюпорта ради Android значит вернуть ту болячку.

   Поэтому меряем факт: где низ панели и где низ видимой области. Разницу гасим сдвигом. Способ
   не зависит от причины (малый вьюпорт, полоса жестов, панель браузера) и сам себя исправляет —
   смещение накапливается относительно текущего, а не пересчитывается от нуля. Где разницы нет
   (iOS, десктоп) сдвиг остаётся нулевым и поведение прежнее. */
let _navShift = 0, _navPending = null;

/* Одно измерение разницы. null — «сейчас мерить нельзя»: в этот момент визуальный вьюпорт и
   прямоугольник панели заведомо рассинхронизированы, и разница получится ложной.
   Отсюда и жалоба «быстро свайпаешь вверх-вниз — кнопки смещаются»: при резком свайпе документ
   уходит в резинку (scrollTop < 0 или больше максимума), панель на своём слое композитора уже
   уехала с содержимым, а visualViewport ещё нет. Разовая ложная разница d прибавлялась к
   _navShift НАВСЕГДА — панель так и оставалась выше низа экрана, с полоской содержимого под ней. */
let _navTouching = false;   // палец на экране: пока он там, панель не двигаем вообще
function _navDelta(){
  const nb = document.getElementById("navbar"); if(!nb) return null;
  /* Пока идёт сам свайп, любое измерение — на движущемся полотне. Это и есть жалоба
     «быстро листаешь туда-обратно — кнопки прыгают»: правка прилетала прямо под пальцем.
     Ждать конца жеста ничего не стоит: настоящий перекос статичен и никуда не денется. */
  if(_navTouching) return null;
  const vv = window.visualViewport;
  // клавиатура: вьюпорт временно короче окна — панель трогать нельзя, иначе она прыгнет на клавиатуру
  if(vv && (window.innerHeight - vv.height) > 150) return null;
  const se = document.scrollingElement || document.documentElement;
  const max = Math.max(0, se.scrollHeight - se.clientHeight);
  if(se.scrollTop < -1 || se.scrollTop > max + 1) return null;   // резинка/оверскролл
  const visBottom = vv ? (vv.offsetTop + vv.height) : window.innerHeight;
  const d = visBottom - nb.getBoundingClientRect().bottom;
  /* Правим ТОЛЬКО «панель выше низа» (d > 0) — ради этого перекоса всё и затевалось.
     Отрицательная разница означает противоположное: низ видимой области ВЫШЕ панели, то есть
     панель чем-то накрыта снизу. Это не перекос, а накладка, и сдвигать под неё панель нельзя.

     Именно так «прыгала нижняя панель» в установленном приложении на iPhone (воспроизведено на
     симуляторе, iOS 26.4): в поле ввода поднимается полоса автозаполнения высотой 68 точек,
     visualViewport становится 744 при окне 812. Порога «клавиатура > 150» такая полоса не
     достигает, разница −68 проходила как настоящая, и панель НАВСЕГДА уезжала на 68 точек вверх,
     оставляя под собой полосу содержимого. Когда полоса убиралась, разница становилась +68 и
     панель прыгала обратно — те самые скачки. С проверкой знака _navShift на этом сценарии
     остаётся 0, а лечение перекоса (d > 0) работает как прежде. */
  return d > 0 ? d : null;
}
// Позиция прокрутки на момент измерения: два замера считаются одним и тем же состоянием,
// только если между ними полотно стояло. Прежняя проверка сравнивала лишь сами разницы,
// а на инерции и на «резинке» Android (там scrollTop остаётся в пределах и прежний
// предохранитель не срабатывает) две подряд ложные разницы легко совпадают.
function _navScrollPos(){ const se = document.scrollingElement || document.documentElement; return Math.round(se.scrollTop); }

function syncNavbarBottom(){
  clearTimeout(_navPending);
  const d1 = _navDelta();
  if(d1 === null || Math.abs(d1) < 1) return;
  const pos1 = _navScrollPos();
  /* ВТОРОЕ измерение через 150 мс, и правим, только если оно совпало с первым. Настоящая причина
     сдвига (панель припаркована по краю малого вьюпорта) статична — устойчивое измерение её
     покажет. Всё, что за 150 мс изменилось, — инерция или дёрганье панели браузера, и трогать
     из-за этого панель нельзя. Повод померить ещё раз придёт со следующим scroll/resize/render. */
  _navPending = setTimeout(()=>{
    const d2 = _navDelta();
    if(d2 === null || Math.abs(d2) < 1) return;
    if(_navScrollPos() !== pos1) return;                         // полотно ехало — измерение не о том
    if(Math.abs(d2 - d1) > 1) return;                            // ещё не устоялось
    const nb = document.getElementById("navbar"); if(!nb) return;
    const next = Math.max(-300, Math.min(300, _navShift + d2));  // предохранитель от разгона при странных вьюпортах
    if(Math.round(next) === Math.round(_navShift)) return;
    _navShift = next;
    nb.style.transform = `translateY(${_navShift.toFixed(1)}px) translateZ(0)`;
  }, 150);
}
(function wireNavbarBottom(){
  const run = ()=>{ try{ syncNavbarBottom(); }catch(_){} };
  const vv = window.visualViewport;
  if(vv){ vv.addEventListener("resize", run); }
  addEventListener("resize", run);
  addEventListener("orientationchange", ()=>setTimeout(run, 250));
  /* прокрутку слушаем с задержкой и только по её окончании: на iOS панель во время инерции двигает
     сам движок, и правка на каждом кадре — это ровно те рывки, из-за которых панель вынесена на
     отдельный слой композитора. */
  let t = null;
  addEventListener("scroll", ()=>{ clearTimeout(t); t = setTimeout(run, 200); }, {passive:true});
  addEventListener("load", ()=>setTimeout(run, 60));
  /* Пока палец на экране — измерять нечего (см. _navDelta), а как только он снят, меряем
     обычным порядком: отложенный запуск сам придёт по scroll, плюс один явный на случай
     жеста без прокрутки. touchcancel обязателен — иначе флаг залипнет и панель замрёт. */
  addEventListener("touchstart", ()=>{ _navTouching = true; }, {passive:true});
  const release = ()=>{ _navTouching = false; setTimeout(run, 220); };
  addEventListener("touchend", release, {passive:true});
  addEventListener("touchcancel", release, {passive:true});
})();

// Короткая надпись базы ТОЛЬКО для кнопки переключения в шапке (полное имя — в шите выбора базы).
// Регион без «отряд/РоГРП/РуГРП» и без скобок: «1 отряд РоГРП «Западная»»→«1 Западная»,
// «2 …«Западная»(Детрин)»→«2 Западная», «1 отряд РуГРП»→«1 Рудная» (РуГРП = рудная ГРП).
function shortBaseName(name){
  const s = String(name||"").trim();
  const num = (s.match(/^\s*(\d+)/)||[])[1] || "";
  let region = "";
  if(/восточн/i.test(s)) region = "Восточная";
  else if(/западн/i.test(s)) region = "Западная";
  else if(/ругрп|рудн/i.test(s)) region = "Рудная";
  if(region) return (num ? num+" " : "") + region;
  const plain = s.replace(/\(.*?\)/g,"").replace(/[«»"]/g,"").trim();   // фолбэк: без скобок/кавычек
  return plain.length>16 ? plain.slice(0,15)+"…" : plain;
}
/* КНОПКА ФИЛЬТРОВ В ШАПКЕ (справа вверху, где когда-то переключали тему).
   Ленты чипов жили на полотне и ничем не были закреплены: при длинном списке они уезжали вверх —
   чтобы сменить фильтр, приходилось прокручивать наверх, — а часть ленты пряталась за правым краем
   без единого намёка («Показывать выполненные» на «Задачах», хвост категорий на «Складе»). На
   «Складе» таких лент было три подряд, и они съедали экран.
   Кнопка ПОКАЗЫВАЕТ СОСТОЯНИЕ, а не только открывает список: подпись — активный фильтр, вид
   меняется на акцентный. Иначе человек на смене гадает, почему список короткий.
   Счётчик просрочки со «Склада» не потерян: ради него на чипы и смотрели, поэтому он остался
   видимым без открытия — красным бейджем прямо на кнопке (в том же срезе, что и раньше на чипе).
   Состояние у экранов своё: ушёл со «Склада» на «Задачи» и вернулся — выбор на складе прежний. */
function stockExpScope(){
  const allowed = allowedTypeKeys();
  const base = state.stock.filter(s=> STOCK_TYPE_KEYS.includes(stockTab) ? s.type===stockTab : allowed.includes(s.type));
  // тот же срез, что считали чипы сроков: категория + ТОТ ЖЕ поиск, что и в renderStockList
  const terms = searchTerms(stockSearch);
  const scope = base.filter(s=> (!stockCat || s.category===stockCat) && stockMatches(s, terms));
  let expired=0, soon=0;
  for(const s of scope){
    if(!inStock(s) || !s.expiry) continue;
    const d = daysLeft(s.expiry);
    if(d===null) continue;
    if(d<0) expired++; else if(d<=14) soon++;
  }
  return { allowed, base, scope, expired, soon };
}
function filterChipState(){
  if(currentView==="tasks"){
    const n = (taskFilter.cat!=="Все"?1:0) + (taskFilter.showDone?1:0);
    return { on:n>0, n,
             aria:`Фильтр задач: ${taskFilter.cat}${taskFilter.showDone?", показывать выполненные":""}` };
  }
  if(currentView==="stock" && stockMode==="stock"){
    const c = stockExpScope();
    const parts = [];
    // exp14 — приход с плитки «Сроки истекают»: просрочка И «скоро» одновременно, одно значение
    if(stockExpiryFilter==="expired") parts.push("Просрочка");
    else if(stockExpiryFilter==="soon") parts.push("Скоро");
    else if(stockExpiryFilter==="exp14") parts.push("Сроки ≤14 дн.");
    if(STOCK_TYPE_KEYS.includes(stockTab)){
      const _vt = visibleStockTypes();
      const t = _vt.find(x=>x.key===stockTab);
      if(t && _vt.length>1) parts.push(t.short);   // роль с одним типом — это не «фильтр»
    }
    if(stockCat) parts.push(stockCat);
    return { on:parts.length>0, n:parts.length, red:c.expired,
      aria:`Фильтры склада${parts.length?": "+parts.join(", "):""}${c.expired?`. Просрочено позиций: ${c.expired}`:""}` };
  }
  /* Журналы. Кнопка фильтра в шапке одна на весь склад, и в режимах истории она раньше просто
     пропадала — при том что фильтр там есть (месяц), просто был вынесен лентой чипов в тело
     экрана. Теперь месяц и статус заказа живут там же, где остальные фильтры, а лента чипов
     не отъедает высоту у самой истории. «Свежий месяц» — состояние по умолчанию, оно фильтром
     не считается; «весь архив» и выбор старого месяца — считаются. */
  if(currentView==="stock" && JOURNAL_META[stockMode]){
    const months = journalMonths();
    const sel = journalSelMonth(months);
    const parts = [];
    if(sel === null && months.length) parts.push("весь архив");
    else if(sel && months[0] && sel !== months[0]) parts.push(monthLabel(sel));
    if(stockMode==="order" && journalStatus!=="all") parts.push(journalStatus==="received" ? "принятые" : "ожидающие");
    return { on:parts.length>0, n:parts.length,
      aria:`Фильтр журнала «${JOURNAL_META[stockMode].label}»${parts.length?": "+parts.join(", "):""}` };
  }
  return null;   // дашборд, кухня, «ещё» — фильтровать нечего
}
/* Воронка — общепринятый значок фильтра (тот же силуэт в Excel, 1С, Госуслугах). Обводка
   currentColor, поэтому на залитой кнопке (btn-primary) значок сам становится контрастным. */
/* Линейные значки для кнопок действий — рисуются так же, как значки нижней панели (см. .ico).
   Держим их в одном месте: они встречаются в семи разных списках, и раньше каждый раз это был
   эмодзи, который на части телефонов подменялся своим начертанием. */
const ICON_PATHS = {
  edit:  '<path d="M4 20h4L18.5 9.5a2.12 2.12 0 10-3-3L5 17v3z"/><path d="M13.5 6.5l4 4"/>',
  pin:   '<path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  trash: '<path d="M4 7h16"/><path d="M10 4h4a1 1 0 011 1v2H9V5a1 1 0 011-1z"/><path d="M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12"/><path d="M10 11v6M14 11v6"/>',
  box:   '<path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3.3 7.7L12 12l8.7-4.3M12 22V12"/>',
  home:  '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z"/>',
  plus:  '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.6 2.6L16 9.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  alert: '<path d="M12 3.4L2.2 20.6h19.6z"/><path d="M12 9.6v4.6"/><path d="M12 17.4h.01"/>',
  ban:   '<circle cx="12" cy="12" r="8.6"/><path d="M5.9 5.9l12.2 12.2"/>',
  list:  '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  repeat:'<path d="M16.5 2.5l3 3-3 3"/><path d="M4 12v-1.5a4 4 0 014-4h11.5"/><path d="M7.5 21.5l-3-3 3-3"/><path d="M20 12v1.5a4 4 0 01-4 4H4.5"/>',
  chevUp:'<path d="M6 15l6-6 6 6"/>',
  chevDown:'<path d="M6 9l6 6 6-6"/>',
  inbox: '<path d="M12 3v9"/><path d="M8 8.5l4 4 4-4"/><path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4"/>',
  outbox:'<path d="M12 12V3"/><path d="M8 7l4-4 4 4"/><path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4"/>',
  chart: '<path d="M3 21h18"/><path d="M6.5 21v-6M11 21V5M15.5 21v-9M20 21v-4"/>',
  users: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20a6.5 6.5 0 0113 0"/><path d="M16 5.3a3.6 3.6 0 010 5.4"/><path d="M17.6 14.5A6.5 6.5 0 0121.5 20"/>',
  key:   '<circle cx="8" cy="15" r="4"/><path d="M10.9 12.1L20 3"/><path d="M17 6l2 2"/><path d="M14.6 8.4l2 2"/>',
  map:   '<path d="M9 4L3 6.5v14L9 18l6 2.5 6-2.5v-14L15 6.5 9 4z"/><path d="M9 4v14M15 6.5v14"/>',
  calc:  '<rect x="4.5" y="3" width="15" height="18" rx="2.5"/><path d="M8 7.5h8"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01"/>',
  refresh:'<path d="M20.5 12a8.5 8.5 0 11-2.5-6"/><path d="M20.5 3.5v5h-5"/>',
  cloud: '<path d="M17.5 19.5H7a4.5 4.5 0 01-.7-8.95A6 6 0 0117.9 11a4.25 4.25 0 01-.4 8.5z"/>',
  cloudOff:'<path d="M3 3l18 18"/><path d="M17.5 19.5H7a4.5 4.5 0 01-1.2-8.84"/><path d="M9.2 6.5A6 6 0 0117.9 11a4.25 4.25 0 013 6.6"/>',
  sun:   '<circle cx="12" cy="12" r="4.4"/><path d="M12 2v2.2M12 19.8V22M4.2 4.2l1.6 1.6M18.2 18.2l1.6 1.6M2 12h2.2M19.8 12H22M4.2 19.8l1.6-1.6M18.2 5.8l1.6-1.6"/>',
  moon:  '<path d="M20.5 14.6A8.6 8.6 0 019.4 3.5a8.6 8.6 0 1011.1 11.1z"/>',
  kitchen:'<path d="M4 3v5a3.5 3.5 0 007 0V3"/><path d="M7.5 3v5"/><path d="M7.5 11.5v9.5"/><path d="M20 12V3a5 5 0 00-4 4.9V12z"/><path d="M18 12v9"/>',
  move:  '<path d="M4 9h16l-4.5-4.5"/><path d="M20 15H4l4.5 4.5"/>',
  cart:  '<circle cx="9.5" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M2.5 3.5h2.6l2.4 11.5h10.4l2.1-8.4H6.1"/>',
  leaf:  '<path d="M4.5 19.5C3 12 8 4 20 4c0 12-8 16.8-15.5 15.5z"/><path d="M9 15c2-3.2 5-5.3 8.5-6.3"/>',
  bottle:'<path d="M9.8 3h4.4v3H9.8z"/><path d="M8 9.5A3.5 3.5 0 0111.5 6h1A3.5 3.5 0 0116 9.5V19a2 2 0 01-2 2h-4a2 2 0 01-2-2z"/><path d="M8.5 12.5h7"/>',
  wrench:'<path d="M14.7 6.3a4 4 0 00-5.6 5.6L3 18v3h3l6.1-6.1a4 4 0 005.6-5.6l-2.8 2.8-2.1-2.1 2.8-2.8z"/>',
  info:  '<circle cx="12" cy="12" r="9"/><path d="M12 11.2v5"/><path d="M12 8h.01"/>',
  bell:  '<path d="M18 8.8a6 6 0 10-12 0c0 5.2-2 6.7-2 6.7h16s-2-1.5-2-6.7z"/><path d="M13.7 19.4a2 2 0 01-3.4 0"/>',
  bellOff:'<path d="M3 3l18 18"/><path d="M18 8.8c0 5.2 2 6.7 2 6.7H7.4"/><path d="M6.1 10.3C6 9.8 6 9.3 6 8.8a6 6 0 019.4-4.9"/><path d="M13.7 19.4a2 2 0 01-3.4 0"/>',
  dot:   '<circle cx="12" cy="12" r="5.5" fill="currentColor" stroke="none"/>'
};
const ico = (name, size)=> `<svg class="ico" viewBox="0 0 24 24" width="${size||20}" height="${size||20}" aria-hidden="true">${ICON_PATHS[name]||""}</svg>`;
const FUNNEL_SVG ='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18l-7 8.2V20l-4 1.5v-8.3z"/></svg>';
function renderFilterChip(){
  const fc = document.getElementById("filterChip");
  if(!fc) return;
  let st = null;
  try{ st = filterChipState(); }catch(e){ console.warn("filterChip", e); }
  if(!st){ fc.style.display = "none"; return; }
  fc.style.display = "flex";
  /* Бейдж один, не два: на 44-пиксельной кнопке два кружка сливаются в кашу. Приоритет у красного
     счётчика просрочки — он про товар, который уже нельзя выдавать, и он важнее того, сколько
     условий выбрано. Когда просрочки нет, тот же угол занимает счётчик включённых фильтров;
     сам факт «фильтр включён» дублируется заливкой кнопки, так что при просрочке он не теряется.
     Значок вставляем разметкой (он константа в коде), число — только textContent. */
  fc.replaceChildren();
  fc.insertAdjacentHTML("afterbegin", cleanView(FUNNEL_SVG));
  const num = st.red || st.n || 0;
  if(num){
    const b = document.createElement("span");
    b.className = "chip-badge" + (st.red ? " red" : "");
    b.textContent = num>99 ? "99+" : String(num);
    fc.appendChild(b);
  }
  fc.className = "btn " + (st.on ? "btn-primary" : "btn-ghost");
  fc.title = st.aria;
  fc.setAttribute("aria-label", st.aria);
}
function openFilterSheet(){
  if(currentView==="tasks") openTaskFilterSheet();
  else if(currentView==="stock" && stockMode==="stock") openStockFilterSheet();
  else if(currentView==="stock" && JOURNAL_META[stockMode]) openJournalFilterSheet();
}
/* ЛИСТ ФИЛЬТРОВ ПОСЛЕ ВЫБОРА. Обработчик перерисовывает экран и открывает лист заново — иначе
   галочка осталась бы на прежнем пункте, а счётчики («Просрочка (N)», числа по категориям) не
   обновились бы. Но openSheet подставляет свежую разметку в свежий #sheetBody (клон нужен, чтобы
   сбросить старые слушатели), и прокрутка обнулялась: замер — 622 → 0 при двенадцати категориях.
   На базе с десятком категорий человек после каждого тапа листал список заново; в v219, где
   обработчик только переключал классы на ленте чипов, прокрутка не трогалась вовсе.
   Возвращаем положение: содержимое листа то же самое, меняются только галочка и числа. Если
   разметка стала короче, браузер сам подрежет scrollTop до максимума. */
function reopenFilterSheet(open){
  const prev = document.getElementById("sheetBody");
  const top = prev ? prev.scrollTop : 0;
  open();
  const now = document.getElementById("sheetBody");
  if(now && top) now.scrollTop = top;
}
/* ПУНКТ ВЫБОРА — ЧИП В СТРОКУ, А НЕ ПОЛОСА ВО ВСЮ ШИРИНУ.
   Полоса на пункт давала лист высотой в экран: двенадцать категорий склада — это двенадцать
   строк по 44px плюс типы и сроки, лист упирался в свои 92svh и закрывал собой ровно тот
   список, ради которого его открыли. Чипы переносятся по строке: то же содержимое занимает
   треть высоты, за листом виден склад, и видно, что фильтр делает с выдачей.
   44px под палец сохранены (min-height), длинные названия категорий не режем — чип просто
   переносится целиком. Галочку у выбранного оставляем: заливка на светлой теме и на цветных
   чипах читается слабее, чем явный знак. */
const _fChip = (active, label, attrs) =>
  `<button class="btn ${active?"btn-primary":"btn-ghost"} text-sm" style="min-height:44px;padding:8px 12px;white-space:normal;text-align:left" ${attrs}>${active?ico("check",15)+" ":""}${label}</button>`;
const _fRow  = (html) => `<div class="flex flex-wrap gap-2">${html}</div>`;
/* Шапка листа фильтров: заголовок, «Сбросить» (когда есть что сбрасывать) и крестик. Липкая —
   см. .sheet-head: до неё не нужно прокручивать список обратно вверх. */
/* Лист фильтров ниже прочих: 92svh — это весь экран, и человек выбирает фильтр вслепую, не видя,
   что происходит со списком. 72svh оставляет сверху пару карточек — видно, что выборка изменилась,
   и понятно, что список никуда не делся. Ставим стилем, а не классом: openSheet каждый раз меняет
   #sheetBody на свежий клон, так что на остальные листы (правка позиции, экспорт) это не налипает. */
function _fCompact(){
  const sb = document.getElementById("sheetBody");
  if(!sb) return;
  sb.style.maxHeight = "72vh";     // запас для движков без svh
  sb.style.maxHeight = "72svh";
}
const _fHead = (title, resetAttr) =>
  `<div class="sheet-head">
     <div class="sh-t">${title}</div>
     ${resetAttr?`<button class="btn btn-ghost text-sm" style="min-height:44px;padding:8px 12px;flex:none" ${resetAttr}>Сбросить</button>`:""}
     <div class="sh-x tap" data-close role="button" tabindex="0" aria-label="Закрыть фильтры">${ico("close",20)}</div>
   </div>`;
function openTaskFilterSheet(){
  const dirty = taskFilter.cat!=="Все" || taskFilter.showDone;
  openSheet(`
    ${_fHead("Фильтр задач", dirty?`data-ftaskreset="1"`:"")}
    <div class="text-sm opacity-70 mb-2">Раздел</div>
    ${_fRow(TASK_CATS.map(c=>_fChip(taskFilter.cat===c, esc(c), `data-ftaskcat="${esc(c)}"`)).join(""))}
    <div class="text-sm opacity-70 mt-4 mb-2">Показ</div>
    ${_fRow(_fChip(taskFilter.showDone, "Показывать выполненные", `data-ftaskdone="1"`))}
    <button class="btn btn-ghost w-full mt-4" data-close>Готово</button>`);
  _fCompact();
}
function openStockFilterSheet(){
  const _vis = visibleStockTypes();
  const c = stockExpScope();
  let cats = [];
  if(STOCK_TYPE_KEYS.includes(stockTab)) cats = state.categories[stockTab] || [];
  else cats = [...new Set(c.allowed.flatMap(k=>state.categories[k]||[]))];
  const countByCat = {};
  c.base.forEach(s=>{ if(s.category && inStock(s)){ countByCat[s.category]=(countByCat[s.category]||0)+1; } });
  /* СРОКИ. «Просрочка + скоро» (exp14) — это ПОЛНОЦЕННОЕ значение фильтра, а не пара одиночных:
     ровно его включает плитка дашборда «Сроки истекают», и человек, пришедший оттуда, должен
     увидеть и просроченное, и истекающее. Поэтому оба пункта отмечаются ОДНОВРЕМЕННО (как раньше
     подсвечивались оба чипа), а нажатие на любой из них сужает выборку до него одного. */
  const expBad  = stockExpiryFilter==="expired" || stockExpiryFilter==="exp14";
  const expSoon = stockExpiryFilter==="soon"    || stockExpiryFilter==="exp14";
  const dirty = stockTab!=="all" || stockExpiryFilter!=="all" || !!stockCat;
  openSheet(`
    ${_fHead("Фильтры склада", dirty?`data-fstockreset="1"`:"")}
    ${_vis.length>1 ? `<div class="text-sm opacity-70 mb-2">Тип</div>
      ${_fRow(
        _fChip(stockTab==="all", `Все (${state.stock.filter(s=>inStock(s)&&c.allowed.includes(s.type)).length})`, `data-ftab="all"`)
        + _vis.map(t=>_fChip(stockTab===t.key, `${ico(t.icon,15)} ${esc(t.short)} (${state.stock.filter(s=>s.type===t.key&&inStock(s)).length})`, `data-ftab="${t.key}"`)).join("")
      )}` : ""}
    <div class="text-sm opacity-70 mt-4 mb-2">Сроки${stockExpiryFilter==="exp14"?' · выбрано «просрочка + скоро»':""}</div>
    ${_fRow(
      _fChip(stockExpiryFilter==="all", "Все сроки", `data-fexp="all"`)
      + _fChip(expBad,  `${ico("ban",15)} Просрочка (${c.expired})`, `data-fexp="expired"`)
      + _fChip(expSoon, `${ico("clock",15)} Скоро, до 14 дней (${c.soon})`, `data-fexp="soon"`)
    )}
    ${cats.length ? `<div class="text-sm opacity-70 mt-4 mb-2">Категория</div>
    ${_fRow(
      _fChip(stockCat==="", "Все категории", `data-fcat=""`)
      + cats.map(cc=>_fChip(stockCat===cc, `${esc(cc)}${countByCat[cc]?` (${countByCat[cc]})`:""}`, `data-fcat="${esc(cc)}"`)).join("")
    )}` : ""}
    <button class="btn btn-ghost w-full mt-4" data-close>Готово</button>`);
  _fCompact();
}
/* ФИЛЬТР ЖУРНАЛА. Месяцы были лентой чипов в теле экрана: на базе с историей за полтора года это
   восемнадцать чипов в горизонтальной прокрутке — и они же занимали строку над каждой записью.
   Здесь они переносятся по строке и не мешают истории. «Весь архив» — новый пункт: до него
   посмотреть историю целиком (и искать по ней) было нельзя вовсе, месяц выбирался всегда. */
function openJournalFilterSheet(){
  const kind = stockMode;
  const m = JOURNAL_META[kind];
  if(!m) return;
  const months = journalMonths();
  const sel = journalSelMonth(months);
  // счётчик записей по месяцам — того же журнала, что открыт: цифра на чипе должна совпасть со
  // списком, а не с суммой по всем четырём журналам (месяцы-то общие)
  const perMonth = {};
  for(const op of (state.journals[kind]||[])){ const mk = monthKeyOf(op.ts); if(mk) perMonth[mk] = (perMonth[mk]||0)+1; }
  const dirty = (sel===null && months.length) || (sel && months[0] && sel!==months[0]) || journalStatus!=="all";
  openSheet(`
    ${_fHead(`${ico(m.icon,17)} ${m.label}`, dirty?`data-jrreset="1"`:"")}
    ${kind==="order" ? `<div class="text-sm opacity-70 mb-2">Статус</div>
      ${_fRow(
        _fChip(journalStatus==="all", "Все", `data-jrstatus="all"`)
        + _fChip(journalStatus==="pending",  "Ожидают", `data-jrstatus="pending"`)
        + _fChip(journalStatus==="received", "Приняты", `data-jrstatus="received"`)
      )}` : ""}
    ${months.length ? `<div class="text-sm opacity-70 ${kind==="order"?"mt-4":""} mb-2">Месяц</div>
      ${_fRow(
        _fChip(sel===null, "Весь архив", `data-jrmonth="all"`)
        + months.map(ym=>_fChip(sel===ym, `${monthLabel(ym)}${perMonth[ym]?` (${perMonth[ym]})`:""}`, `data-jrmonth="${ym}"`)).join("")
      )}` : `<div class="text-sm opacity-70">Записей пока нет — фильтровать нечего.</div>`}
    <button class="btn btn-ghost w-full mt-4" data-close>Готово</button>`);
  _fCompact();
}
/* ПРИВЕТСТВИЕ И ДАТА В ШАПКЕ — ПО ЗАМЕРУ, А НЕ ПО ШИРИНЕ ЭКРАНА.
   Место в шапке отнимает не ширина телефона, а кнопка фильтра (только «Склад» и «Задачи») и длина
   имени базы, поэтому любой порог в media-запросе врал: на 390/412 он прятал приветствие и дату там,
   где до появления кнопки фильтра они помещались целиком, а на 430 возвращал их вместе с обрубком
   «Доб…». Показываем ровно то, что влезает ЦЕЛИКОМ, и по ступеням — вместо «всё или ничего»:
     • приветствие: «Добрый день 👋» → «Добрый день» (машущая рука — чистое украшение) → убрать;
     • дата: «пятница, 31 июля» → «31 июля» → убрать.
   Дата важнее приветствия: приветствие ничего не сообщает, дата сообщает. Поэтому судьба у них
   раздельная — на 430 «Складе» остаётся «31 июля», хотя приветствие уже не влезает. Прежнее
   обоснование «дата и так на дашборде» неверно: текущей даты на дашборде нет.
   Ширина колонки приветствия от её содержимого не зависит (flex:1 1 0% — она получает ОСТАТОК),
   поэтому ступени можно мерить по очереди, не пересчитывая соседей; один принудительный layout
   на перерисовку шапки. */
function headerTexts(){
  const now = new Date(), h = now.getHours();
  return {
    greet: h<5?"Доброй ночи":(h<12?"Доброе утро":(h<18?"Добрый день":"Добрый вечер")),
    dateFull: now.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"}),
    dateShort: now.toLocaleDateString("ru-RU",{day:"numeric",month:"long"})
  };
}
function fitHeaderGreeting(){
  const box = document.getElementById("hdrGreet");
  const g = document.getElementById("greeting"), d = document.getElementById("dateStr");
  if(!box || !g || !d) return;
  const t = headerTexts();
  box.style.display = ""; g.style.display = ""; d.style.display = "";   // меряем в показанном виде
  const fits = el => el.scrollWidth <= el.clientWidth + 1;              // .truncate: не влезло → scrollWidth больше
  // у приветствия короткого варианта нет (в отличие от даты) — не влезло, значит прячем
  g.textContent = t.greet;
  if(!fits(g)) g.style.display = "none";
  d.textContent = t.dateFull;
  if(!fits(d)){ d.textContent = t.dateShort; if(!fits(d)) d.style.display = "none"; }
  if(g.style.display==="none" && d.style.display==="none") box.style.display = "none";
}
function renderHeader(){
  const bc = document.getElementById("baseChip");
  if(bc){
    // показываем чип только когда баз больше одной и роль позволяет переключение (начальник/роль-неизвестна — скрыт)
    if(visibleProfiles().length>1 && !roleBaseLocked()){ bc.innerHTML = cleanView(ico("home",14) + " " + esc(shortBaseName(activeProfileName()))); bc.style.display=""; }
    else { bc.style.display="none"; }
  }
  renderFilterChip();
  // колокольчик рисуем ДО замера приветствия: он занимает 44px строки, и мерить остаток
  // раньше него значит померить не ту ширину (см. fitHeaderGreeting в конце функции)
  try{ renderBell(); }catch(e){ console.warn("bell", e); }
  // статус-бар/чип облака скрываем, если активная база не связана с облаком или нет входа
  if(typeof cloud!=="undefined" && (!cloud.ready || !activeCloudId())){
    const sc=document.getElementById("syncChip"), sb=document.getElementById("syncBar");
    if(sc) sc.classList.add("hidden"); if(sb) sb.classList.add("hidden");
  }
  // ПОСЛЕДНИМ: приветствие занимает остаток строки, поэтому мерить его можно только когда чип базы
  // и кнопка фильтра уже приняли свой окончательный вид.
  try{ fitHeaderGreeting(); }catch(_){}
}
// поворот экрана / изменение окна меняют остаток строки — перемеряем (render() тут звать не нужно)
/* Через rAF: на Android появление экранной клавиатуры сыплет resize пачками, а внутри
   fitHeaderGreeting чередуются запись стилей и чтение scrollWidth — каждый такой замер
   заставляет браузер пересчитывать раскладку. Схлопываем пачку в один замер за кадр. */
let _fitHdrPending = false;
try{ window.addEventListener("resize", ()=>{
  if(_fitHdrPending) return; _fitHdrPending = true;
  requestAnimationFrame(()=>{ _fitHdrPending = false; try{ fitHeaderGreeting(); }catch(_){} });
}); }catch(_){}

/* ---------- Dashboard ---------- */
function dismissOnboarding(){ try{ localStorage.setItem(NS+"vahtahoz_onboarded","1"); }catch(_){} render(); }
/* Четыре набора, по которым живёт дашборд. Вынесены из renderDashboard, потому что ровно эти же
   числа называют уведомления, а расхождение счётчика с экраном тут уже случалось дважды (плитка
   «5», список «3» — см. комментарии про allowedTypeKeys ниже). Одно определение — расходиться нечему. */
function dashSets(){
  const today = todayStr();
  const todayTasks = state.tasks.filter(t=>!t.done && t.due===today);
  const overdueTasks = state.tasks.filter(t=>!t.done && t.due && t.due<today);
  // считаем ОДИН раз до фильтра: allowedTypeKeys() внутри дёргает activeMember() → поиски по
  // profiles.list и cloud.members, а тут это выполнялось на каждую позицию склада (см. _lowAllowed ниже)
  const _expAllowed = allowedTypeKeys();
  const expiringSoon = state.stock.filter(s=>{
    // ВСЕ доступные роли типы, а не только продукты: плитка ведёт на список склада, где чипы
    // «⛔ Просрочка»/«⏰ Скоро» считают все типы, и подсветка срока в stockRow тоже.
    // Просроченная хозхимия давала плитку 0 при чипе «Просрочка (2)» — счётчик противоречил экрану,
    // на который сам же ведёт, и по нему принимают решения.
    if(!_expAllowed.includes(s.type) || !s.expiry) return false;
    if(!inStock(s)) return false; // позиции без остатка не считаем «истекающими»
    // окно ≤14 дней (включая просрочку) — единое со списком склада (фильтры «Просрочка»+«Скоро»)
    const d = daysLeft(s.expiry); return d!==null && d<=14;
  });
  /* Только типы, доступные роли. Повар не видит инструменты нигде на складе, но счётчик «Низкий
     запас» считал их наравне со своими: плитка показывала 5, а в списке находилось 3, и разницу
     объяснить было нечем. Тот же allowedTypeKeys(), что у плитки сроков и у чипов на складе. */
  const _lowAllowed = allowedTypeKeys();
  const lowStock = state.stock.filter(s=> _lowAllowed.includes(s.type) && inStock(s) && s.minStock!=="" && s.minStock!=null && totalQtyOf(s) <= Number(s.minStock));
  return { today, todayTasks, overdueTasks, expiringSoon, lowStock };
}
function renderDashboard(){
  const v = document.querySelector('[data-view="dashboard"]');
  const { today, todayTasks, overdueTasks, expiringSoon, lowStock } = dashSets();
  // роль: у начальника (нет права на задачи) дашборд складской — задачные блоки скрываем
  const _m = activeMember();
  const showTasks = !isRestrictedUser();
  const canEditTasks = !_m || _m.can_edit_tasks;

  const showOnboarding = !state.stock.length && !(state.tasks||[]).length && !localStorage.getItem(NS+"vahtahoz_onboarded");
  v.innerHTML = cleanView(`
    ${showOnboarding?`<div class="card" style="border:1px solid var(--accent-weak)">
      <div class="font-bold mb-1">${ico("info",18)} С чего начать</div>
      <div class="text-sm opacity-80" style="line-height:1.6">
        1. Откройте <b>«${ico("box",15)} Склад»</b> внизу и нажмите <b>＋</b> — добавьте первую позицию (название, количество, срок годности).<br>
        2. Приход и расход отмечайте кнопками <b>＋ / −</b> на карточке.<br>
        ${showTasks?`3. На вкладке <b>«${ico("check",15)} Задачи»</b> ведите дела по смене.<br>`:""}
        Учебные данные сбросятся при обновлении страницы.
      </div>
      <button class="btn btn-ghost w-full mt-2 text-sm" data-vh-click="1">Понятно</button>
    </div>`:""}
    <div class="grid grid-cols-2 gap-3">
      ${showTasks?`<button class="card tap text-left" data-vh-click="2">
        <div style="color:#16a34a">${ico("checkCircle",30)}</div>
        <div class="text-2xl font-bold mt-1">${todayTasks.length}</div>
        <div class="text-sm opacity-70">Задачи сегодня</div>
        ${overdueTasks.length?`<div class="mt-1 badge badge-red">Просрочено: ${overdueTasks.length}</div>`:""}
      </button>`:""}
      <button class="card tap text-left" data-vh-click="3">
        <div style="color:#d97706">${ico("clock",30)}</div>
        <div class="text-2xl font-bold mt-1">${expiringSoon.length}</div>
        <div class="text-sm opacity-70">Сроки истекают</div>
      </button>
      <button class="card tap text-left" data-vh-click="4">
        <div style="color:#dc2626">${ico("alert",30)}</div>
        <div class="text-2xl font-bold mt-1">${lowStock.length}</div>
        <div class="text-sm opacity-70">Низкий запас</div>
      </button>
      ${canSeeKitchen()?`<button class="card tap text-left" data-vh-click="5">
        <div style="color:var(--accent)">${ico("kitchen",30)}</div>
        <div class="text-2xl font-bold mt-1">${state.stock.filter(s=>s.type==="product" && inStock(s)).length}</div>
        <div class="text-sm opacity-70">Продуктов в наличии</div>
      </button>`:""}
    </div>

    ${canEditTasks?`<button class="btn btn-primary w-full mt-2" data-vh-click="6">＋ Задача</button>`:""}
    <div class="grid grid-cols-3 gap-2 mt-2">
      ${visibleStockTypes().map(t=>`<button class="btn ${t.key==='product'?'btn-success':(t.key==='household'?'btn-warn':'btn-ghost')}" data-vh-click="7" data-click-0="${esc(String(t.key))}">＋ ${t.short}</button>`).join("")}
    </div>

    ${showTasks && todayTasks.length?`
      <div class="card">
        <div class="font-bold mb-2">Задачи на сегодня</div>
        <div class="space-y-2">${todayTasks.map(t=>taskRow(t,{showMove:false})).join("")}</div>
      </div>`:""}

    ${expiringSoon.length?`
      <div class="card">
        <div class="font-bold mb-2">Сроки истекают</div>
        <div class="space-y-2">${sortedStock(expiringSoon).slice(0,5).map(stockRow).join("")}</div>
      </div>`:""}

    ${lowStock.length?`
      <div class="card">
        <div class="font-bold mb-2">Надо докупить</div>
        <div class="space-y-2">${lowStock.slice(0,5).map(stockRow).join("")}</div>
      </div>`:""}
  `);
}

/* ---------- Tasks ---------- */
const TASK_CATS = ["Все","Склад","Кухня","База","Баня","Общее"];
const TASK_PRIOS = ["Низкий","Средний","Высокий"];
let taskFilter = { cat:"Все", showDone:false };

// порядок задач: дата (daysLeft) → время-якорь → ручной order (стрелки ↑/↓) → приоритет
function taskCompare(a,b){
  // невалидная/пустая дата → в конец (999), чтобы da-db не давало NaN и сортировка была стабильной
  const da = (a.due && daysLeft(a.due)!=null)?daysLeft(a.due):999, db=(b.due && daysLeft(b.due)!=null)?daysLeft(b.due):999;
  if(da!==db) return da-db;
  const ta = a.time||"99:99", tb = b.time||"99:99";
  if(ta!==tb) return ta<tb?-1:1;
  const oa = Number(a.order||0), ob = Number(b.order||0);
  if(oa!==ob) return oa-ob;
  return TASK_PRIOS.indexOf(b.priority)-TASK_PRIOS.indexOf(a.priority);
}
function renderTasks(){
  const v = document.querySelector('[data-view="tasks"]');
  let list = state.tasks.slice();
  if(taskFilter.cat!=="Все") list = list.filter(t=>t.category===taskFilter.cat);
  if(!taskFilter.showDone) list = list.filter(t=>!t.done);
  list.sort(taskCompare);

  // лента фильтров переехала в кнопку шапки (см. renderFilterChip): на полотне её больше нет
  v.innerHTML = cleanView(`
    <button class="btn btn-primary w-full" data-vh-click="6">＋ Новая задача</button>

    ${list.length
      ? `<div class="space-y-2">${list.map(taskRow).join("")}</div>`
      : `<div class="card text-center opacity-70">${ico("checkCircle",20)} Задач нет</div>`}
  `);
}

function taskRow(t, opts){
  const showMove = !opts || opts.showMove!==false;
  const d = t.due?daysLeft(t.due):null;
  let dueBadge="";
  if(t.due){
    if(d<0) dueBadge=`<span class="badge badge-red">Просрочено ${-d} дн.</span>`;
    else if(d===0) dueBadge=`<span class="badge badge-yellow">Сегодня</span>`;
    else dueBadge=`<span class="badge badge-gray">${fmtDate(t.due)}</span>`;
  }
  const timeBadge = t.time?`<span class="badge badge-gray">${ico("clock",13)} ${esc(t.time)}</span>`:"";
  const prioBadge = t.priority==="Высокий"?`<span class="badge badge-red">!</span>`
                  : t.priority==="Средний"?`<span class="badge badge-yellow">~</span>`:"";
  // чек-лист задачи (напр. «что принести со склада») — отдельный блок под карточкой
  const items = Array.isArray(t.items) ? t.items : [];
  const doneCnt = items.filter(i=>i.done).length;
  const listBadge = items.length ? `<span class="badge badge-gray">${ico("list",13)} ${doneCnt}/${items.length}</span>` : "";
  const listBlock = items.length ? `
    <div class="mt-2 pl-10 space-y-1">
      ${items.map(i=>`
        <div class="flex items-center gap-2 text-sm py-2" role="checkbox" aria-checked="${i.done?"true":"false"}" tabindex="0" data-vh-click="8" data-click-0="${esc(String(t.id))}" data-click-1="${esc(String(i.id))}" data-vh-keydown="9" data-keydown-0="${esc(String(t.id))}" data-keydown-1="${esc(String(i.id))}">
          <span class="w-5 h-5 shrink-0 rounded border-2 ${i.done?"bg-green-600 border-green-600":"border-gray-500"}" style="display:inline-flex;align-items:center;justify-content:center;color:#fff">${i.done?ico("check",13):""}</span>
          <span class="${i.done?"line-through opacity-60":""}">${esc(i.text)}</span>
        </div>`).join("")}
    </div>` : "";
  return `
    <div class="card ${t.done?"opacity-60":""}">
      <div class="flex items-start gap-2">
        <button class="mt-1" style="min-width:44px;min-height:44px;display:flex;align-items:center;justify-content:center" data-vh-click="10" data-click-0="${esc(String(t.id))}" aria-label="Отметить выполненной">
          <span class="inline-block w-8 h-8 rounded-full border-2 ${t.done?"bg-green-600 border-green-600":"border-gray-500"}">
            ${t.done?`<span style="display:flex;align-items:center;justify-content:center;height:100%;color:#fff">${ico("check",18)}</span>`:""}
          </span>
        </button>
        <div class="flex-1 min-w-0" data-vh-click="11" data-click-0="${esc(String(t.id))}">
          <div class="font-semibold ${t.done?"line-through":""}">${esc(t.title)}</div>
          <div class="text-xs opacity-70 mt-1 flex flex-wrap gap-2 items-center">
            <span class="badge badge-gray">${esc(t.category||"Общее")}</span>
            ${prioBadge} ${dueBadge} ${timeBadge}
            ${t.repeat&&t.repeat!=="Нет"?`<span class="badge badge-gray">${ico("repeat",13)} ${esc(t.repeat)}</span>`:""}
            ${listBadge}
          </div>
        </div>
        ${showMove?`<div class="flex flex-col gap-1">
          <button class="btn btn-ghost px-2 py-0" data-vh-click="12" data-click-0="${esc(String(t.id))}" aria-label="Поднять выше">${ico("chevUp",18)}</button>
          <button class="btn btn-ghost px-2 py-0" data-vh-click="13" data-click-0="${esc(String(t.id))}" aria-label="Опустить ниже">${ico("chevDown",18)}</button>
        </div>`:""}
      </div>
      ${listBlock}
    </div>`;
}
function toggleTaskItem(taskId, itemId){
  const t = state.tasks.find(x=>x.id===taskId); if(!t || !Array.isArray(t.items)) return;
  const it = t.items.find(i=>i.id===itemId); if(!it) return;
  it.done = !it.done;
  saveState(); render();
}

function moveTask(id, dir){
  // ручной порядок имеет смысл ТОЛЬКО внутри группы с одинаковыми daysLeft и time —
  // иначе сортировка по дате/времени всё равно перетасует независимо от order.
  let list = state.tasks.slice().filter(t=>!t.done);
  if(taskFilter.cat!=="Все") list = list.filter(t=>t.category===taskFilter.cat);
  list.sort(taskCompare);
  const i = list.findIndex(x=>x.id===id);
  const j = i + (dir<0?-1:1);
  if(i<0 || j<0 || j>=list.length){ toast("Дальше двигать некуда"); return; }
  const a = list[i], b = list[j];
  const dueA = a.due?daysLeft(a.due):999, dueB = b.due?daysLeft(b.due):999;
  const timeA = a.time||"99:99", timeB = b.time||"99:99";
  if(dueA!==dueB || timeA!==timeB){
    toast("Порядок задаётся датой/временем — измените их у задачи");
    return;
  }
  // нормализуем order внутри одной группы, чтобы свап давал детерминированный результат
  const group = list.filter(x=>{
    const dx = x.due?daysLeft(x.due):999;
    const tx = x.time||"99:99";
    return dx===dueA && tx===timeA;
  });
  group.forEach((x,idx)=>{ x.order = idx; });
  const tmp = a.order; a.order = b.order; b.order = tmp;
  saveState(); render();
}

function toggleTask(id){
  const t = state.tasks.find(x=>x.id===id); if(!t) return;
  t.done = !t.done;
  if(t.done){
    logOp("TASK_DONE", t.title);
    if(t.repeat && t.repeat!=="Нет" && t.due){
      const today = todayStr();
      const next = new Date(t.due+"T00:00:00");
      const origDay = next.getDate();
      const step = () => {
        if(t.repeat==="День")   next.setDate(next.getDate()+1);
        if(t.repeat==="Неделя") next.setDate(next.getDate()+7);
        if(t.repeat==="Месяц"){
          // защита от переполнения: 31.01 + 1 мес = 03.03 в JS; нормализуем к последнему дню целевого месяца
          const targetMonth = next.getMonth()+1;
          next.setDate(1);
          next.setMonth(targetMonth);
          // ставим оригинальный день, либо последний день месяца, если оригинального нет (29-31 фев и т.п.)
          const lastDay = new Date(next.getFullYear(), next.getMonth()+1, 0).getDate();
          next.setDate(Math.min(origDay, lastDay));
        }
      };
      step();
      // если задача была сильно просрочена (вплоть до ~10 лет), перематываем строго в будущее
      const localDateStr = (d) => new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10);
      let guard = 0;
      while(localDateStr(next) <= today && guard++ < 3650) step();
      const nextDue = localDateStr(next);
      // корневой id серии: если t уже копия — берём её parentId, чтобы цепочка оставалась плоской
      const rootId = t.parentId || t.id;
      // дубликат — только незавершённая копия с тем же rootId серии.
      // (эвристику по названию/дате убрали: две независимые серии с одинаковым названием
      //  и совпавшей следующей датой ложно подавляли создание копии второй серии)
      const exists = state.tasks.some(x=> !x.done && (x.parentId||x.id)===rootId);
      if(!exists){
        // order сбрасываем — ручной порядок не имеет смысла переносить на новую дату
        // список (items) переносим с обнулёнными галочками и новыми id (чтобы завтра собирать заново)
        const nextItems = Array.isArray(t.items) ? t.items.map(i=>({ id:uid(), text:i.text, done:false })) : undefined;
        const nextTask = {...t, id:uid(), parentId:rootId, order:undefined, done:false, due:nextDue, createdAt:new Date().toISOString()};
        if(nextItems) nextTask.items = nextItems;
        state.tasks.push(nextTask);
        toast(`✓ Готово · следующая ${fmtDate(nextDue)}`);
      } else {
        toast("✓ Готово");
      }
    } else {
      toast("✓ Готово");
    }
  } else {
    // откат: удаляем автоматически созданную следующую копию по корневому id серии (только незавершённую)
    const rootId = t.parentId || t.id;
    const dropped = state.tasks.filter(x=> (x.parentId||"")===rootId && x.id!==t.id && !x.done).map(x=>x.id);
    state.tasks = state.tasks.filter(x=> !((x.parentId||"")===rootId && x.id!==t.id && !x.done));
    tombTask(dropped);   // как и в deleteTask: удаление копии повтора должно доехать до облака
    toast("Снято");
  }
  saveState(); render();
}

function openTaskEdit(id){
  const t = id?state.tasks.find(x=>x.id===id):{ id:"", title:"", category:"Общее", priority:"Средний", due:todayStr(), time:"", repeat:"Нет", done:false };
  if(id && !t){ toast("Задача изменилась на другом устройстве"); render(); return; }   // удалена/синкнута до открытия формы → не падаем на t.title
  openSheet(`
    <div class="font-bold text-xl mb-3">${id?"Редактировать":"Новая"} задача</div>
    <div class="space-y-3">
      <input class="input" id="tt" placeholder="Что сделать?" value="${esc(t.title)}" />
      <div>
        <div class="text-sm opacity-70 mb-1">Категория</div>
        <div class="scroll-x flex gap-2">${["Склад","Кухня","База","Баня","Общее"].map(c=>`<button class="chip ${t.category===c?"active":""}" data-vh-click="14" data-cat="${c}">${c}</button>`).join("")}</div>
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Приоритет</div>
        <div class="scroll-x flex gap-2">${TASK_PRIOS.map(p=>`<button class="chip ${t.priority===p?"active":""}" data-prio="${p}" data-vh-click="14">${p}</button>`).join("")}</div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div>
          <div class="text-sm opacity-70 mb-1">Дедлайн</div>
          <input type="date" class="input" id="td" value="${esc(t.due||"")}" />
        </div>
        <div>
          <div class="text-sm opacity-70 mb-1">Время (опц.)</div>
          <input type="time" class="input" id="ttime" value="${esc(t.time||"")}" />
        </div>
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Повтор</div>
        <div class="scroll-x flex gap-2">${["Нет","День","Неделя","Месяц"].map(r=>`<button class="chip ${t.repeat===r?"active":""}" data-rep="${r}" data-vh-click="14">${r}</button>`).join("")}</div>
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Список (по одной позиции в строке) — напр. что принести со склада</div>
        <textarea class="input" id="titems" rows="4" placeholder="Картофель 2 мешка&#10;Масло 1 кор&#10;Сахар 1 мешок">${esc((Array.isArray(t.items)?t.items:[]).map(i=>i.text).join("\n"))}</textarea>
        <div class="text-xs opacity-60 mt-1">Для повторяющейся задачи список переносится на следующий день с обнулёнными галочками.</div>
      </div>
      <div class="flex gap-2 pt-2 sheet-actions">
        ${id?`<button class="btn btn-danger" data-vh-click="15" data-click-0="${esc(String(id))}">Удалить</button>`:""}
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="16" data-click-0="${esc(String(id||""))}">Сохранить</button>
      </div>
    </div>
  `);
}
// парсинг textarea списка → items[], сохраняя галочки по совпадению текста со старым списком
function parseTaskItems(raw, oldItems){
  // каждый старый пункт матчим не более одного раза — иначе дубль-строки получат общий id
  const old = (Array.isArray(oldItems) ? oldItems : []).slice();
  return String(raw||"").split("\n").map(s=>s.trim()).filter(Boolean).slice(0,100).map(text=>{
    const t = text.slice(0,200);
    const idx = old.findIndex(o=>o.text===t);
    if(idx>=0){ const prev = old.splice(idx,1)[0]; return { id: prev.id, text: t, done: !!prev.done }; }
    return { id: uid(), text: t, done: false };
  });
}
function saveTask(id){
  const body = document.getElementById("sheetBody");
  const title = body.querySelector("#tt").value.trim();
  if(!title){ toast("Название обязательно"); return; }
  const cat = body.querySelector(".chip.active[data-cat]")?.dataset.cat || "Общее";
  const prio = body.querySelector(".chip.active[data-prio]")?.dataset.prio || "Средний";
  const rep = body.querySelector(".chip.active[data-rep]")?.dataset.rep || "Нет";
  const due = body.querySelector("#td").value;
  const time = (body.querySelector("#ttime")?.value || "").trim();
  const itemsRaw = body.querySelector("#titems")?.value || "";
  if(id){
    const t = state.tasks.find(x=>x.id===id);
    if(!t){ toast("Задача изменилась на другом устройстве"); closeSheet(); render(); return; }   // удалена/синкнута между открытием формы и сохранением → не падаем на t.due
    // если поменялась дата/время — старый order относится к другой группе, сбросим
    const groupChanged = t.due!==due || (t.time||"")!==time;
    const items = parseTaskItems(itemsRaw, t.items);
    Object.assign(t,{title,category:cat,priority:prio,repeat:rep,due,time});
    if(items.length) t.items = items; else delete t.items;
    if(groupChanged){
      const sameGroup = state.tasks.filter(x=> x!==t && x.due===due && (x.time||"")===time);
      const maxOrder = sameGroup.reduce((m,x)=> Math.max(m, Number(x.order||0)), -1);
      t.order = maxOrder+1;
    }
    logOp("TASK_EDIT", title);
  } else {
    // order = max(существующих в той же дате/времени) + 1, чтобы новая задача попадала в конец группы,
    // а не выше задач, которые пользователь уже ручную опустил вниз
    const sameGroup = state.tasks.filter(x=> x.due===due && (x.time||"")===time);
    const maxOrder = sameGroup.reduce((m,x)=> Math.max(m, Number(x.order||0)), -1);
    const items = parseTaskItems(itemsRaw, []);
    const nt = {id:uid(), title, category:cat, priority:prio, repeat:rep, due, time, order:maxOrder+1, done:false, createdAt:new Date().toISOString()};
    if(items.length) nt.items = items;
    state.tasks.push(nt);
    logOp("TASK_ADD", title);
  }
  saveState(); closeSheet(); render();
}
async function deleteTask(id){
  if(!await confirmSheet("Удалить задачу?",{danger:true,yes:"Удалить"})) return;
  const t = state.tasks.find(x=>x.id===id);
  // удаляем саму задачу + всю forward-цепочку повторов (parentId-наследников), чтобы не оставались зомби-копии
  const toRemove = new Set([id]);
  let grew = true;
  while(grew){
    grew = false;
    for(const x of state.tasks){
      if(x.parentId && toRemove.has(x.parentId) && !toRemove.has(x.id)){
        toRemove.add(x.id); grew = true;
      }
    }
  }
  state.tasks = state.tasks.filter(x=>!toRemove.has(x.id));
  tombTask([...toRemove]);   // удаление должно доехать до облака, даже если это была последняя задача
  logOp("TASK_DEL", (t?.title||"") + (toRemove.size>1?` (+${toRemove.size-1} повторов)`:""));
  saveState(); closeSheet(); render();
}

/* ---------- Stock ---------- */
let stockTab = "all";
let stockSearch = "";
let stockCat = ""; // фильтр по категории ("" = все)
let stockMode = "stock"; // stock | receipt | issue | writeoff | order
let stockLimit = 100;    // сколько карточек показываем (чанкинг)
let stockSearchT = null; // debounce таймер
let stockExpiryFilter = "all"; // all | expired | soon (≤14дн) | exp14 (просрочка + скоро, приход с плитки дашборда)

/* ПОИСК ПО СКЛАДУ — одна реализация на список и на счётчики чипов сроков. Раньше их было две:
   список искал по имени, месту карточки и местам/примечаниям партий, а счётчик на чипе — только
   по s.name. Цифра на чипе не сходилась с тем, что человек видел, перейдя по нему: ищешь «иванова»
   (примечание партии) — в списке позиция с просроченной партией есть, а чип «⛔ Просрочка» показывает 0.
   Плюс две вещи, которых не было ни там, ни там:
     • ё ≡ е — «Гречневая» и «Гречнёвая» набирают вперемешку, и позиция «пропадала» из поиска;
     • И по словам — «масло слив» и «слив масло» одинаково находят «Масло сливочное» (раньше
       работала только подстрока целиком, то есть строго в порядке написания). */
const searchNorm = (s) => String(s==null?"":s).toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim();
const searchTerms = (q) => searchNorm(q).split(" ").filter(Boolean);
function stockMatches(s, terms){
  if(!terms || !terms.length) return true;
  let hay = searchNorm(s && s.name) + " " + searchNorm(s && s.location);
  for(const b of ((s && s.batches) || [])) hay += " " + searchNorm(b && b.location) + " " + searchNorm(b && b.note);
  return terms.every(t => hay.includes(t));
}

const JOURNAL_META = {
  receipt:  { label:"Поступление", icon:"inbox", color:"btn-success", sign:+1, verb:"Пришло" },
  issue:    { label:"Выдача",      icon:"outbox", color:"btn-warn",    sign:-1, verb:"Выдано" },
  writeoff: { label:"Списание",    icon:"trash",  color:"btn-danger",  sign:-1, verb:"Списано" },
  order:    { label:"Заказы",      icon:"cart", color:"btn-primary", sign: 0, verb:"Заказано" },
};

/* Лента режимов («Остатки · Поступление · Выдача · Списание · Заказы») прокручиваемая, и на узком
   экране активный режим оказывался за правым краем: человек нажал «Выдачу», а на виду остались
   «Остатки» и «Поступление» — не видно, где ты. Подтягиваем активный чип к левому краю ленты.
   Двигаем scrollLeft у самой ленты, а не scrollIntoView: тот дёргает и страницу по вертикали. */
function scrollModeTabIntoView(v){
  const act = v.querySelector(".scroll-x .chip.active");
  const lane = act && act.parentElement;
  if(!lane) return;
  // Подвигаем НА МИНИМУМ: если активный чип и так виден целиком, лента не трогается. Иначе
  // подтягиваем его к ближней кромке — соседние режимы остаются на виду, и понятно, что лента
  // прокручивается дальше. Полное «к левому краю» прятало «Остатки» без нужды.
  const right = act.offsetLeft + act.offsetWidth;
  if(right > lane.scrollLeft + lane.clientWidth) lane.scrollLeft = right - lane.clientWidth + 12;
  else if(act.offsetLeft < lane.scrollLeft) lane.scrollLeft = Math.max(0, act.offsetLeft - 12);
}
function renderStock(){
  const v = document.querySelector('[data-view="stock"]');
  if(STOCK_TYPE_KEYS.includes(stockTab) && !allowedTypeKeys().includes(stockTab)) stockTab="all";   // роль потеряла доступ к типу
  const _visTypes = visibleStockTypes();
  if(_visTypes.length===1) stockTab=_visTypes[0].key;   // один тип (Механик/Электрик) → сразу он, без лишнего чипа «Все»
  const modeTabs = `
    <div class="scroll-x flex gap-2">
      <button class="chip ${stockMode==='stock'?'active':''}" data-stockmode="stock">${ico("box",15)} Остатки</button>
      ${Object.entries(JOURNAL_META).map(([k,m])=>`<button class="chip ${stockMode===k?'active':''}" data-stockmode="${k}">${ico(m.icon,15)} ${m.label} (${(state.journals[k]||[]).length})</button>`).join("")}
    </div>`;
  if(stockMode!=="stock"){
    v.innerHTML = cleanView(modeTabs + renderJournal(stockMode));
    wireJournalSearch();
    renderJournalList();
    scrollModeTabIntoView(v);
    return;
  }

  /* Три ленты чипов (тип, сроки, категории) переехали в кнопку фильтра в шапке — см.
     openStockFilterSheet. Счётчики никуда не делись: они внутри листа, а самый дежурный из них —
     просрочка — виден на самой кнопке красным бейджем. «⚙️ Категории» и «📍 Места» из ряда
     категорий убраны совсем: это не фильтры, а переходы в редакторы, и они уже есть в
     «Ещё» → «Данные» (там же, где ими и пользуются). */
  v.innerHTML = cleanView(`
    ${modeTabs}
    <div class="grid grid-cols-3 gap-2">
      ${_visTypes.map(t=>`<button class="btn btn-ghost" data-vh-click="7" data-click-0="${esc(String(t.key))}">＋ ${t.addLabel}</button>`).join("")}
    </div>

    <input class="input" id="stockSearchInp" placeholder="Поиск по складу…" value="${esc(stockSearch)}" autocomplete="off" />

    <div id="stockListBox"></div>
  `);
  // Привязываем поиск с debounce и частичным ререндером (фокус не теряется)
  const inp = document.getElementById("stockSearchInp");
  inp.addEventListener("input", ()=>{
    clearTimeout(stockSearchT);
    stockSearchT = setTimeout(()=>{
      stockSearch = inp.value;
      // Начал искать — фильтр сроков снимаем: он выставляется шитом «Сроки» и жил всю сессию,
      // из-за чего позиция В НАЛИЧИИ «пропадала» из поиска (искали по всему складу, а фильтр
      // молча показывал только просрочку). Ищут всегда по всему складу.
      if(stockExpiryFilter!=="all" && inp.value.trim()){
        stockExpiryFilter = "all";
        renderStock(); renderFilterChip();   // кнопку фильтра тоже обновить, иначе она врёт про сроки
        // renderStock пересоздал input — вернуть фокус и каретку, чтобы набор не прервался
        const ni = document.getElementById("stockSearchInp");
        if(ni){ ni.focus(); try{ ni.setSelectionRange(ni.value.length, ni.value.length); }catch(_){} }
        return;
      }
      stockLimit = 100;
      renderStockList();
      renderFilterChip();   // бейдж просрочки считается в срезе с учётом поиска
    }, 150);
  });
  scrollModeTabIntoView(v);
  renderStockList();
}

function renderStockList(){
  const box = document.getElementById("stockListBox");
  if(!box) return;
  let list = state.stock.slice();
  if(STOCK_TYPE_KEYS.includes(stockTab)) list = list.filter(s=>s.type===stockTab);
  // allowedTypeKeys() считаем ДО фильтра: этот рендер идёт на каждый набранный в поиске символ,
  // а внутри функции — аллокация массива и два линейных поиска (профиль + участник базы)
  else { const _at = allowedTypeKeys(); list = list.filter(s=>_at.includes(s.type)); }   // «Все» = только типы, доступные роли
  if(stockCat) list = list.filter(s=>s.category===stockCat);
  if(stockExpiryFilter==="expired") list = list.filter(s=>inStock(s) && s.expiry && daysLeft(s.expiry)<0);
  else if(stockExpiryFilter==="soon") list = list.filter(s=>{ if(!inStock(s)) return false; const d=s.expiry?daysLeft(s.expiry):null; return d!==null && d>=0 && d<=14; });
  // exp14 = ровно то, что считает плитка «Сроки истекают» на дашборде: просрочка И «скоро» одним
  // списком (окно ≤14 дней вместе с минусом). Отдельного чипа не заводим — подсвечиваем оба
  // существующих, а нажатие на любой из них сужает выборку до него одного.
  else if(stockExpiryFilter==="exp14") list = list.filter(s=>{ if(!inStock(s)) return false; const d=s.expiry?daysLeft(s.expiry):null; return d!==null && d<=14; });
  if(stockSearch.trim()){
    const _terms = searchTerms(stockSearch);   // общая с чипами сроков реализация: имя + место карточки + места/примечания партий, ё≡е, И по словам
    list = list.filter(s=> stockMatches(s, _terms));
  }
  list = sortedStock(list);
  const total = list.length;
  const outCount = list.filter(s=>!inStock(s)).length;
  const inCount  = total - outCount;
  const shown = list.slice(0, stockLimit);
  if(!total){
    const noFilters = !stockSearch.trim() && !stockCat && stockExpiryFilter==="all";
    // Пустой список обязан НАЗВАТЬ активные фильтры: «Ничего не найдено» при включённой
    // «Просрочке» читалось как «товары пропали», хотя они просто отфильтрованы.
    const parts = [];
    if(stockExpiryFilter==="expired") parts.push("фильтр «Просрочка»");
    if(stockExpiryFilter==="soon") parts.push("фильтр «Скоро»");
    if(stockExpiryFilter==="exp14") parts.push("фильтр «сроки ≤ 14 дней»");
    if(stockCat) parts.push(`категория «${esc(stockCat)}»`);
    const hint = parts.length ? `<div class="text-xs opacity-60 mt-1">Активен ${parts.join(" и ")} — снимите, чтобы увидеть весь склад</div>` : "";
    box.innerHTML = cleanView(`<div class="card text-center opacity-70">${noFilters
      ? "Склад пуст. Нажмите «＋» вверху, чтобы добавить первую позицию."
      : "Ничего не найдено"+hint}</div>`);
    return;
  }
  const more = total > shown.length
    ? `<button class="btn btn-ghost w-full mt-2" id="stockMore">Показать ещё (${total - shown.length})</button>`
    : `<div class="text-center text-xs opacity-60 mt-2">В наличии: ${inCount}${outCount?` · нет в наличии: ${outCount}`:""}</div>`;
  // визуальный разделитель перед блоком «нет в наличии» (только если он попадает в показанный срез)
  let html = "";
  let firstOutSeen = false;
  for(const it of shown){
    if(!firstOutSeen && !inStock(it) && inCount>0){
      firstOutSeen = true;
      html += `<div class="text-xs opacity-60 mt-3 mb-1 uppercase tracking-wide">— Нет в наличии (${outCount}) —</div>`;
    }
    html += stockRow(it);
  }
  box.innerHTML = cleanView(`<div class="space-y-2">${html}</div>${more}`);
  const moreBtn = document.getElementById("stockMore");
  if(moreBtn) moreBtn.addEventListener("click", ()=>{ stockLimit += 200; renderStockList(); });
}

/* ---------- Journals (операции) + помесячный архив ---------- */
let journalMonth = null;   // выбранный месяц архива (YYYY-MM); "all" → все месяцы; null → последний
let journalSearch = "";    // строка поиска по журналу (общая на все четыре — см. renderJournal)
let journalSearchT = null; // debounce таймер
let journalStatus = "all"; // только «Заказы»: all | pending | received
let journalLimit = 200;    // сколько записей показываем (чанкинг, как на складе)

/* ПОИСК ПО ЖУРНАЛУ. Раньше история листалась только глазами: «когда в последний раз выдавали
   сахар» на базе с четырьмя сотнями записей в месяц — это прокрутка вручную, и человек шёл
   за ответом в Excel-выгрузку. Ищем по тому же принципу, что и склад (searchNorm: ё≡е и И по
   словам), но по полям записи: наименование, примечание, место партии, дата операции и срок
   партии. Дата — в том же виде, в каком она в карточке (01.08.2026), чтобы «01.08» находило
   день, а не заставляло вспоминать ISO. */
const opDateText = (ts)=>{
  const d = new Date(String(ts||""));
  if(isNaN(d)) return "";
  return String(d.getDate()).padStart(2,"0")+"."+String(d.getMonth()+1).padStart(2,"0")+"."+d.getFullYear();
};
function journalMatches(op, terms){
  if(!terms || !terms.length) return true;
  if(!op) return false;
  const hay = searchNorm(op.productName) + " " + searchNorm(op.note) + " " + searchNorm(op.batchLocation)
            + " " + opDateText(op.ts) + " " + (op.batchExpiry ? fmtDate(op.batchExpiry) : "");
  return terms.every(t => hay.includes(t));
}
/* Выбранный месяц: "all" — весь архив, иначе выбранный (если он ещё есть в данных), иначе свежий.
   Отдельная функция, потому что то же самое нужно и кнопке фильтра в шапке, и листу фильтров. */
function journalSelMonth(months){
  if(journalMonth === "all") return null;
  return (journalMonth && months.includes(journalMonth)) ? journalMonth : (months[0] || null);
}
/* Срез журнала после ВСЕХ условий (месяц → статус → поиск), свежие сверху. Один источник и для
   списка, и для итогов, и для подсказки «найдено в других месяцах»: пока их было два, счётчик
   на экране расходился со списком (это уже ловили на складе — см. stockExpScope). */
function journalScope(kind, opts){
  const months = journalMonths();
  const selMonth = (opts && "month" in opts) ? opts.month : journalSelMonth(months);
  let list = [...(state.journals[kind]||[])].sort((a,b)=> (b.ts||"").localeCompare(a.ts||""));
  if(selMonth) list = list.filter(op=>monthKeyOf(op.ts)===selMonth);
  if(kind==="order" && journalStatus!=="all"){
    list = list.filter(op => journalStatus==="received" ? op.status==="received" : op.status!=="received");
  }
  const terms = searchTerms(journalSearch);
  if(terms.length) list = list.filter(op => journalMatches(op, terms));
  return { months, selMonth, list };
}
const RU_MONTHS3=["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
/* ISO → YYYY-MM, СТРОГО. Ключ месяца подставляется в data-атрибут чипа и внутрь
   data-vh-click="17", а op.ts приходит из облака (journal_entries.data.ts)
   и на pull не валидируется. Сырой slice(0,7) пускал туда произвольную строку → инъекция.
   Невалидное → "" (journalMonths такие отбрасывает, чип не создаётся). */
/* Ключ месяца по ЛОКАЛЬНОМУ времени — тому же, которое показывает toLocaleString в списке.
   ts хранится в UTC, поэтому срез строки давал расхождение: в UTC+7..+11 (Восточная, Рудная —
   Якутия/Магадан) операция «1 августа 05:00 местного» = «2026-07-31T22:00Z» попадала в ИЮЛЬСКИЙ
   чип и июльский экспорт, хотя в журнале на экране стоит 01.08. Каждый месяц первые 7–11 часов
   операций уезжали в отчёт предыдущего месяца, и оба отчёта не сходились с журналом.
   Формат результата остаётся строго ^\d{4}-\d{2}$ — это же защита data-jrmonth и inline-onclick.
   Строка без времени («2026-07-15», legacy/импорт) — берём срез, без сдвига в чужой месяц. */
const monthKeyOf = (ts)=>{
  const s = String(ts||"");
  if(!/^\d{4}-\d{2}/.test(s)) return "";
  if(s.indexOf("T") === -1) return s.slice(0,7);
  const d = new Date(s);
  if(isNaN(d)) return "";
  return String(d.getFullYear()).padStart(4,"0") + "-" + String(d.getMonth()+1).padStart(2,"0");
};
// соседние месяцы по UTC, которые могут содержать записи ЛОКАЛЬНОГО месяца ym (сдвиг ±1 сутки)
function monthKeysToFetch(ym){
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym||"")); if(!m) return [];
  const y=+m[1], mo=+m[2];
  const prev = mo===1  ? `${y-1}-12` : `${y}-${String(mo-1).padStart(2,"0")}`;
  const next = mo===12 ? `${y+1}-01` : `${y}-${String(mo+1).padStart(2,"0")}`;
  return [prev, `${y}-${String(mo).padStart(2,"0")}`, next];
}
function monthLabel(ym){
  if(!/^\d{4}-\d{2}$/.test(String(ym||""))) return "";
  const p=String(ym).split("-");
  return `${RU_MONTHS3[(+p[1])-1]||p[1]} ${p[0]}`;
}
function journalMonths(){   // все месяцы с записями по всем 4 журналам, свежие сверху
  const set=new Set();
  for(const k of JOURNAL_KEYS) for(const op of (state.journals[k]||[])){ const mk=monthKeyOf(op.ts); if(mk) set.add(mk); }
  return [...set].sort().reverse();
}
// экспорт всех журналов за выбранный месяц (архив) — 4 листа
async function exportJournalsMonth(ym){
  toast("Подготовка файла…");
  let XLSX; try{ XLSX=await ensureXlsx(); }catch(e){ toast("Не удалось сделать Excel — сохраняем в простом виде"); return; }
  // Источник: ОБЛАКО (полный архив за месяц), если онлайн и база облачная — локально журнал усечён до 500 на вид,
  // а в облаке архив полный. Фолбэк на локальное при офлайне/сбое/локальной базе.
  let byKind = null; const cid = activeCloudId();
  if(cid && cloud.ready && cloudOnline() && cloud.session && cloud.session.access_token){
    try{
      // Тянем ТРИ месяца по UTC (предыдущий/целевой/следующий) и дорезаем клиентом по локальному
      // ключу: границы локального месяца лежат внутри соседних UTC-месяцев. Форму запроса не меняем —
      // это тот же проверенный like-фильтр, а не непроверенный диапазон по data->>ts.
      const rows = [];
      for(const mk of monthKeysToFetch(ym)){
        const part = await cloudRestAll(`journal_entries?select=kind,data&base_id=eq.${encodeURIComponent(cid)}&data->>ts=like.${encodeURIComponent(mk)}*&order=id`, cloud.session.access_token, {timeout:90000});
        if(Array.isArray(part)) rows.push(...part);
      }
      if(Array.isArray(rows)){
        byKind={}; for(const k of JOURNAL_KEYS) byKind[k]=[];
        rows.forEach(r=>{ if(r && r.data && byKind[r.kind]) byKind[r.kind].push(r.data); });
      }
    }catch(e){ console.warn("export month cloud → фолбэк на локальное", e); byKind=null; }
  }
  const wb=XLSX.utils.book_new();
  let total=0;   // сколько записей реально попало в книгу — пустой файл не сохраняем
  for(const k of JOURNAL_KEYS){
    const meta=JOURNAL_META[k];
    const src = byKind ? byKind[k] : (state.journals[k]||[]);
    const rows=(src||[]).filter(op=>monthKeyOf(op.ts)===ym).sort((a,b)=>(a.ts||"").localeCompare(b.ts||"")).map(op=>{
      const row={ "Дата": op.ts?new Date(op.ts).toLocaleString("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"",
        "Наименование": op.productName||"", "Количество": roundQty(op.qty||0), "Ед. изм.": op.unit||"",
        "Место": op.batchLocation||"", "Срок": op.batchExpiry?fmtDate(op.batchExpiry):"" };
      if(k==="order") row["Статус"]=op.status==="received"?"Принят":"Ожидает";
      row["Примечание"]=op.note||""; return row;
    });
    total += rows.length;
    const ws=XLSX.utils.json_to_sheet(rows.length?rows:[{"Дата":"","Наименование":""}]);
    ws["!cols"]=[{wch:16},{wch:34},{wch:11},{wch:9},{wch:16},{wch:12},{wch:10},{wch:24}];
    XLSX.utils.book_append_sheet(wb, ws, meta.label.slice(0,28));
  }
  if(!total){ toast(`За ${monthLabel(ym)||ym} записей нет — сохранять нечего`); return; }
  saveXlsx(wb, `vahtahoz-журналы-${ym}-${_fileSafe(activeProfileName())}.xlsx`, `Журналы за ${monthLabel(ym)||ym} сохранены`);
}
/* Оболочка журнала: кнопки, поиск и пустой контейнер списка. Сам список рисует renderJournalList —
   иначе при каждом наборе буквы пересоздавался бы <input>, и фокус с кареткой слетали бы на
   каждой букве (той же болезнью болел поиск по складу, там это уже разведено). */
function renderJournal(kind){
  const m = JOURNAL_META[kind];
  const months = journalMonths();
  const selMonth = journalSelMonth(months);
  return `
    <button class="btn ${m.color} w-full mt-3" data-vh-click="18" data-click-0="${esc(String(kind))}">＋ ${m.label}</button>
    ${kind==="receipt" ? `<button class="btn btn-ghost w-full mt-2" data-vh-click="19">${ico("inbox",18)} Импорт поступления из Excel</button>` : ""}
    <input class="input mt-2" id="jrSearchInp" placeholder="Поиск по истории…" value="${esc(journalSearch)}" autocomplete="off" />
    ${selMonth
      // подпись в одну строку: «всех журналов» переносило кнопку на две и растягивало шапку раздела
      ? `<button class="btn btn-ghost w-full mt-2" title="Все четыре журнала за месяц одним файлом" data-vh-click="20" data-click-0="${esc(String(selMonth))}">${ico("chart",18)} Экспорт журналов за ${monthLabel(selMonth)}</button>`
      /* Выгрузка всегда помесячная (четыре листа за месяц) — при «всём архиве» экспортировать
         нечего, но и молча прятать кнопку нельзя: человек решит, что выгрузка пропала. Ведём
         в тот же лист фильтров, где месяц и выбирается. */
      : (months.length ? `<button class="btn btn-ghost w-full mt-2" data-vh-click="21">${ico("chart",18)} Экспорт за месяц — выберите месяц</button>` : "")}
    <div id="jrListBox"></div>`;
}
/* Поиск с задержкой 150 мс и частичной перерисовкой — ровно как на складе. */
function wireJournalSearch(){
  const inp = document.getElementById("jrSearchInp");
  if(!inp) return;
  inp.addEventListener("input", ()=>{
    clearTimeout(journalSearchT);
    journalSearchT = setTimeout(()=>{
      journalSearch = inp.value;
      journalLimit = 200;
      renderJournalList();
    }, 150);
  });
}
function renderJournalList(){
  const box = document.getElementById("jrListBox");
  if(!box) return;
  const kind = stockMode;
  const m = JOURNAL_META[kind];
  if(!m) return;
  const { selMonth, list } = journalScope(kind);
  const shown = list.slice(0, journalLimit);
  const rows = shown.map(op=>{
    const _dWhen = new Date(op.ts);
    const when = isNaN(_dWhen) ? "—" : _dWhen.toLocaleString("ru-RU",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
    const status = kind==="order"
      ? (op.status==="received"
          ? `<span class="badge badge-green">Принят</span>`
          : `<span class="badge badge-yellow">Ожидает</span>`)
      : "";
    const qtyBadge = `<span class="badge badge-gray">${fmtQty(op.qty)} ${esc(op.unit||"")}</span>`;
    const locBadge = op.batchLocation ? `<span class="badge badge-gray">${ico("pin",13)} ${esc(op.batchLocation)}</span>` : "";
    const expBadge = op.batchExpiry ? `<span class="badge badge-gray">${ico("clock",13)} ${fmtDate(op.batchExpiry)}</span>` : "";
    // зеркальные записи из принятого заказа: редактировать нельзя — это рассинхронизирует с order; удалять можно (deleteOp умеет)
    const linkedToOrder = kind==="receipt" && (state.journals.order||[]).some(o=>o.receiptId===op.id);
    const oid = safeId(op.id);
    const receiveBtn = (kind==="order" && op.status!=="received")
      ? `<button class="btn btn-success" data-vh-click="22" data-click-0="${esc(String(oid))}">Принять на склад</button>`
      : "";
    return `<div class="card">
      <div class="flex items-start gap-2">
        <div class="flex-1 min-w-0">
          <div class="font-semibold break-words">${esc(op.productName)}</div>
          <div class="text-xs opacity-70 mt-1 flex flex-wrap gap-2 items-center">
            ${qtyBadge}
            ${locBadge} ${expBadge}
            <span class="badge badge-gray">${when}</span>
            ${status}
          </div>
          ${op.note?`<div class="text-xs opacity-80 mt-1">${esc(op.note)}</div>`:""}
        </div>
        <!-- Кнопки В СТРОКУ, а не столбиком: два блока по 52px растягивали карточку до 110px при
             содержимом в две строки, и на экран влезало пять записей вместо восьми. Прокрутка
             истории — основное занятие в этом разделе. Размер кнопок не тронут (те же 52). -->
        <div class="flex gap-1">
          ${linkedToOrder ? `<button class="btn btn-ghost opacity-40" disabled title="Редактируйте исходный заказ" aria-label="Редактировать (через заказ)">${ico("edit")}</button>` : `<button class="btn btn-ghost" data-vh-click="23" data-click-0="${esc(String(kind))}" data-click-1="${esc(String(oid))}" aria-label="Редактировать запись">${ico("edit")}</button>`}
          <button class="btn btn-ghost" data-vh-click="24" data-click-0="${esc(String(kind))}" data-click-1="${esc(String(oid))}" aria-label="Удалить запись">${ico("trash")}</button>
        </div>
      </div>
      ${receiveBtn?`<div class="mt-2">${receiveBtn}</div>`:""}
    </div>`;
  }).join("");

  // группируем суммы по единицам (шт+кг смешивать нельзя). Считаем по ВСЕЙ выборке, а не по
  // показанному куску: иначе после «Показать ещё» итог менялся бы прямо на глазах.
  const byUnit = {};
  list.forEach(o=>{ const u = o.unit||"—"; byUnit[u] = roundQty((byUnit[u]||0) + Number(o.qty||0)); });
  const sumStr = Object.entries(byUnit)
    .map(([u,v])=>`${fmtQty(v)} ${esc(u)}`)
    .join(", ");

  /* ПУСТОЙ СПИСОК ОБЯЗАН НАЗВАТЬ ПРИЧИНУ. «Записей нет» при выбранном месяце и включённом поиске
     читается как «история пропала». Отдельно — самый частый случай: искали в текущем месяце, а
     запись прошлогодняя. Тогда сразу считаем, сколько совпадений во всём архиве, и предлагаем
     раскрыть его одним нажатием, а не подбирать месяц наугад. */
  let body;
  if(!shown.length){
    const hints = [];
    if(journalSearch.trim() && selMonth){
      const all = journalScope(kind, {month:null}).list.length;
      if(all) hints.push(`<button class="btn btn-ghost w-full mt-2" data-jrmonth="all">Найдено во всём архиве: ${all} — показать</button>`);
    }
    const parts = [];
    if(journalSearch.trim()) parts.push(`поиск «${esc(journalSearch.trim())}»`);
    if(selMonth) parts.push(`месяц ${monthLabel(selMonth)}`);
    if(kind==="order" && journalStatus!=="all") parts.push(journalStatus==="received"?"только принятые":"только ожидающие");
    body = `<div class="card text-center opacity-70">Записей нет${
      parts.length?`<div class="text-xs opacity-60 mt-1">Активно: ${parts.join(", ")}</div>`:""}</div>${hints.join("")}`;
  } else {
    const more = list.length > shown.length
      ? `<button class="btn btn-ghost w-full mt-2" id="jrMore">Показать ещё (${list.length - shown.length})</button>`
      : "";
    body = `<div class="space-y-2 mt-2">${rows}</div>${more}`;
  }

  box.innerHTML = cleanView(`
    <div class="text-xs opacity-70 mt-2">${selMonth?`Месяц ${monthLabel(selMonth)}`:"Весь архив"} · записей: ${list.length}${
      shown.length<list.length?` (показано ${shown.length})`:""}${sumStr?` · сумма по ед.: ${sumStr}`:""}</div>
    ${body}`);
  const moreBtn = document.getElementById("jrMore");
  if(moreBtn) moreBtn.addEventListener("click", ()=>{ journalLimit += 200; renderJournalList(); });
}

// Общий пикер «поиск позиции склада» для форм операций (openOpEdit/editOp).
// prefix — префикс id элементов (op/eop); тексты подсказок и поведение nameI на выборе отличаются → параметры.
function wireStockPicker({prefix, emptyHint, notFoundText, nameOnPick}){
  const input=document.getElementById(prefix+"Search");
  const list =document.getElementById(prefix+"List");
  const sel  =document.getElementById(prefix+"Sel");
  const hid  =document.getElementById(prefix+"ProdId");
  const unit =document.getElementById(prefix+"Unit");
  const nameI=document.getElementById(prefix+"Name");
  if(!input||!list) return;
  const PICK_CAP = 50;   // список прокручиваемый (max-h-60 overflow) — показываем больше, при переполнении подсказываем уточнить
  function renderList(q){
    const Q=q.trim().toLowerCase();
    if(!Q){ list.innerHTML=cleanView(`<div class="text-xs opacity-60 p-2">${emptyHint}</div>`); return; }
    const matched=state.stock.filter(s=>(s.name||"").toLowerCase().includes(Q));
    const found=matched.slice(0,PICK_CAP);
    if(!found.length){ list.innerHTML=cleanView(`<div class="text-xs opacity-60 p-2">${notFoundText}</div>`); return; }
    list.innerHTML = cleanView(found.map(s=>`<button type="button" class="w-full text-left p-2 rounded hover:bg-white/5" data-pick="${esc(s.id)}">${ico(typeMeta(s.type).icon,15)} ${esc(s.name)} <span class="opacity-60 text-xs">· ${fmtQty(s.qty)} ${esc(s.unit||"")}</span></button>`).join("")
      + (matched.length>PICK_CAP ? `<div class="text-xs opacity-60 p-2">Показаны первые ${PICK_CAP} из ${matched.length} — уточните запрос</div>` : ""));
  }
  renderList("");
  input.addEventListener("input", ()=>renderList(input.value));
  list.addEventListener("click", e=>{
    const b=e.target.closest("[data-pick]"); if(!b) return;
    const s=state.stock.find(x=>x.id===b.dataset.pick); if(!s) return;
    hid.value=s.id;
    sel.textContent=`Выбрано: ${s.name} (${fmtQty(s.qty)} ${s.unit||""})`;
    if(UNITS.includes(s.unit)) unit.value=s.unit;
    nameI.value = nameOnPick ? s.name : "";
  });
}

function openOpEdit(kind){
  const m = JOURNAL_META[kind];
  openSheet(`
    <div class="font-bold text-xl mb-3">${ico(m.icon,20)} ${m.label}</div>
    <div class="space-y-3">
      <div>
        <div class="text-sm opacity-70 mb-1">Поиск позиции на складе</div>
        <input class="input" id="opSearch" placeholder="Поиск по складу…" autocomplete="off" />
        <div id="opList" class="mt-2 space-y-1 max-h-60 overflow-y-auto list-box"></div>
        <div class="text-xs opacity-60 mt-1" id="opSel">Ничего не выбрано. Можно ввести название вручную ниже.</div>
        <input type="hidden" id="opProdId" value="" />
      </div>
      <input class="input" id="opName" placeholder="Название вручную (если нет на складе)" />
      <div class="grid grid-cols-2 gap-2">
        <input class="input" id="opQty" type="text" inputmode="decimal" placeholder="Количество" />
        <select class="input" id="opUnit">${UNITS.map(u=>`<option>${u}</option>`).join("")}</select>
      </div>
      <textarea class="input" id="opNote" rows="2" placeholder="${kind==='issue'?'Кому выдано':kind==='writeoff'?'Причина списания':kind==='order'?'Поставщик / комментарий':'Комментарий'}"></textarea>
      <div class="flex gap-2 pt-2 sheet-actions">
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="25" data-click-0="${esc(String(kind))}">Записать</button>
      </div>
    </div>
  `);
  wireStockPicker({ prefix:"op", emptyHint:"Введите название для поиска", notFoundText:"Не найдено. Можно ввести вручную.", nameOnPick:false });
}

const stockNormName = s => (s||"").trim().toLowerCase();
function defaultCategoryForType(type){
  if(type!=="product") return "";
  return (state.categories.product||[]).includes("Прочие продукты") ? "Прочие продукты" : ((state.categories.product||[])[0] || "");
}
/* Индекс склада «тип|имя». findStockByName фильтрует ВЕСЬ склад на каждый вызов, а зовут её из
   циклов по журналу и по ledger-ключам: на базе владельца это тысячи проходов по 3082 карточкам
   на КАЖДОМ pull. Порядок внутри корзины — порядок state.stock, поэтому pool[0]/same[0] те же. */
function buildStockNameIndex(){
  const m = new Map();
  for(const s of (state.stock||[])){
    const k = s.type+"|"+stockNormName(s.name);
    if(!m.has(k)) m.set(k, []);
    m.get(k).push(s);
  }
  return m;
}
function stockNameIndexAdd(idx, s){
  if(!idx || !s) return;
  const k = s.type+"|"+stockNormName(s.name);
  if(!idx.has(k)) idx.set(k, []);
  idx.get(k).push(s);
}
// idx (buildStockNameIndex) необязателен и работает только вместе с явным type — без него всё как раньше
function findStockByName(name, type, unit, idx){
  const n = stockNormName(name);
  if(!n) return null;
  const pool = (idx && type) ? (idx.get(type+"|"+n) || [])
    : type
    ? state.stock.filter(s=> s.type===type && stockNormName(s.name)===n)
    : state.stock.filter(s=> allowedTypeKeys().includes(s.type) && stockNormName(s.name)===n);
  if(!pool.length) return null;
  // unit передан (в т.ч. "") → строгий ключ; неизвестная ед. — не приклеиваем к pool[0]
  if(arguments.length >= 3){
    const wantU = _impUnitKey(unit);
    if(wantU==null) return null;
    const same = pool.filter(s=> _impUnitKey(s.unit)===wantU);
    return same[0] || null;
  }
  return pool[0];
}
function createCatalogStockItem(type, name, unit){
  return {
    id: uid(), type: type||"product", name: String(name||"").trim(),
    qty: 0, unit: unit||"шт", minStock:"", expiry:"", location:"",
    category: defaultCategoryForType(type||"product"),
    note:"", createdAt:new Date().toISOString(),
  };
}
// Приход: найти существующую позицию по имени или создать каталожную (qty=0).
// skipPropagate=true — для bulk-импорта (иначе O(N·баз) полных сериализаций localStorage)
function resolveIncomingProduct({ productId, manualName, unit, type, skipPropagate }){
  type = type || "product";
  let product = productId ? state.stock.find(s=>s.id===productId) : null;
  const name = String(product ? product.name : (manualName||"")).trim();
  if(!name) return null;
  if(!product) product = findStockByName(name, type, unit);
  if(!product){
    product = createCatalogStockItem(type, name, unit||"шт");
    state.stock.push(product);
    if(!skipPropagate){ try{ propagateName(type, name, product.unit); }catch(e){ console.warn("propagateName", e); } }
  }
  return product;
}
// Изменение остатка: для партийных карточек приход = новая партия (как при приёме заказа).
function applyStockDelta(product, sign, qty, note, op){
  if(!product || !sign) return;
  if(sign > 0 && hasBatches(product)){
    const newB = { id: uid(), qty: roundQty(qty), expiry:"", location:"", note: note||"Поступление", createdAt:new Date().toISOString() };
    product.batches = product.batches || [];
    product.batches.push(newB);
    if(op){ op.batchId = newB.id; op.batchLocation = ""; op.batchExpiry = ""; }
    syncItemFromBatches(product);
  } else {
    const _was = Number(product.qty||0);
    product.qty = roundQty(_was + sign*qty);
    clearExpiryOnZero(product, _was);   // расход в ноль — срок и место уходят вместе с остатком
  }
  product.updatedAt = new Date().toISOString();
}

function journalEffectSign(kind, op){
  if(kind==="receipt") return 1;
  if(kind==="issue" || kind==="writeoff") return -1;
  // Заказ НЕ учитывается в ledger: приём заказа (orderReceive) создаёт зеркальную запись
  // в "receipt", она и даёт +qty. Иначе принятый заказ считался бы дважды (раздувал остаток).
  return 0;
}
// Тип склада для RLS журнала (data.stockType). Денормализуем при записи — после удаления позиции тип не «сиротеет».
function journalStockType(product, fallback){
  const t = (product && product.type) || fallback || "product";
  return (typeof STOCK_TYPE_KEYS!=="undefined" && STOCK_TYPE_KEYS.includes(t)) ? t : "product";
}
// Сколько записей журнала ссылается на карточку. refs — необязательный готовый счётчик
// (buildJournalRefCounts): без него это полный проход по журналу на КАЖДЫЙ вызов, а вызывают
// из компаратора сортировки — на базе с сотнями дублей это те же миллионы итераций.
function journalRefScore(it, refs){
  if(refs) return refs.get(it.id) || 0;
  let n = 0;
  for(const kind of JOURNAL_KEYS){
    for(const op of (state.journals[kind]||[])) if(op && op.productId===it.id) n++;
  }
  return n;
}
function buildJournalRefCounts(){
  const m = new Map();
  for(const kind of JOURNAL_KEYS){
    for(const op of (state.journals[kind]||[])) if(op && op.productId) m.set(op.productId, (m.get(op.productId)||0) + 1);
  }
  return m;
}
/* Индекс журнала для сверки. Раньше ledgerQtyForProduct прогонял ВЕСЬ журнал по КАЖДОЙ позиции:
   на базе владельца это 3082 × 6000 ≈ 18 млн итераций — секунды на десктопе и замерший экран
   на телефоне. Один проход по журналу даёт те же суммы; правила совпадения ниже — дословно те же:
   - запись с productId и БЕЗ единицы вовсе (legacy-журнал) — совпадение по id авторитетно (byIdAny);
   - запись с productId и с ПОНЯТНОЙ единицей — совпадает, только если единица карточки та же
     (карточку перевели из «шт» в «кор» → 720 шт не должны лечь как 720 кор);
   - запись БЕЗ productId — только по нормализованному имени И совпадающей единице (иначе движение
     с чужим/удалённым productId приписалось бы не той карточке);
   - запись с непонятной единицей (_impUnitKey → null) не учитывается вовсе — fail-closed;
   - «[партия удалена]» пропускаем: qty уже снят с карточки, сверка не должна его поднимать. */
function buildLedgerIndex(){
  const byIdUnit = new Map(), byIdAny = new Map(), byName = new Map();
  for(const kind of JOURNAL_KEYS){
    for(const op of (state.journals[kind]||[])){
      if(!op) continue;
      const sign = journalEffectSign(kind, op);
      if(!sign) continue;
      if(/\[партия удалена\]/.test(op.note||"")) continue;
      const v = sign * Number(op.qty||0);
      const ou = _impUnitKey(op.unit);
      if(op.productId){
        if(!String(op.unit||"").trim()) byIdAny.set(op.productId, (byIdAny.get(op.productId)||0) + v);
        else if(ou){ const k = op.productId+"|"+ou; byIdUnit.set(k, (byIdUnit.get(k)||0) + v); }
      } else if(ou){
        const k = stockNormName(op.productName)+"|"+ou;
        byName.set(k, (byName.get(k)||0) + v);
      }
    }
  }
  return { byIdUnit, byIdAny, byName };
}
// idx необязателен: без него считаем как раньше — один проход на одну позицию.
function ledgerQtyForProduct(product, idx){
  if(!product) return 0;
  idx = idx || buildLedgerIndex();
  const pu = _impUnitKey(product.unit);
  let sum = idx.byIdAny.get(product.id) || 0;
  if(pu){
    sum += idx.byIdUnit.get(product.id+"|"+pu) || 0;
    sum += idx.byName.get(stockNormName(product.name)+"|"+pu) || 0;
  }
  return roundQty(sum);
}
function ledgerByNormName(){
  // ключ type::name — иначе одноимённые orphan product/tool сливаются в один ledger
  const m = new Map();
  const stockIds = new Set((state.stock||[]).map(s=>s.id));
  for(const kind of JOURNAL_KEYS){
    for(const op of (state.journals[kind]||[])){
      const sign = journalEffectSign(kind, op);
      if(!sign) continue;
      // с productId учитываем только orphan (id нет на складе) — иначе чужая живая карточка
      // «по имени» раздувала ledger и ensureProducts перепривязывал чужие ops
      if(op.productId && stockIds.has(op.productId)) continue;
      if(/\[партия удалена\]/.test(op.note||"")) continue;
      const n = stockNormName(op.productName);
      if(!n) continue;
      const typ = (op.stockType && STOCK_TYPE_KEYS.includes(op.stockType)) ? op.stockType : "product";
      const u = _impUnitKey(op.unit);
      if(!u) continue;   // неизвестная ед. — не создаём фантом «шт»
      const key = typ + "::" + n + "::" + u;
      m.set(key, roundQty((m.get(key)||0) + sign * Number(op.qty||0)));
    }
  }
  return m;
}
function relinkJournalOpsToCanonical(){
  let n = 0;
  // индекс по id вместо state.stock.find в цикле по журналу: было произведение «записи × позиции»
  // (на базе владельца — десятки миллионов сравнений), стало один проход по складу
  const byId = new Map();
  for(const s of (state.stock||[])) byId.set(s.id, s);
  const byName = buildStockNameIndex();   // тот же приём для поиска по имени: состав склада здесь не меняется
  for(const kind of JOURNAL_KEYS){
    for(const op of (state.journals[kind]||[])){
      const name = (op.productName||"").trim();
      if(!name) continue;
      let canon = op.productId ? (byId.get(op.productId) || null) : null;
      // без stockType — как ledger/ensure: «product» (не any-type → не цеплять tool и плодить product)
      const preferType = (op.stockType && STOCK_TYPE_KEYS.includes(op.stockType)) ? op.stockType : "product";
      if(!canon) canon = findStockByName(name, preferType, op.unit, byName);
      if(!canon) continue;
      if(op.productId!==canon.id || op.productName!==canon.name){
        op.productId = canon.id;
        op.productName = canon.name;
        if(canon.type) op.stockType = journalStockType(canon, op.stockType);
        n++;
      }
    }
  }
  return n;
}
function mergeDuplicateStockByName(){
  const groups = new Map();
  for(const s of (state.stock||[])){
    // unit в ключе: иначе «кг» и «шт» с одним именем схлопывались и суммировали qty
    const u = _impUnitKey(s.unit) || "шт";
    const key = `${s.type}|${stockNormName(s.name)}|${u}`;
    if(!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  let merged = 0;
  const _refs = buildJournalRefCounts();   // один проход по журналу на всё слияние, а не на каждое сравнение
  for(const items of groups.values()){
    if(items.length < 2) continue;
    items.sort((a,b)=> (journalRefScore(b,_refs)*1e6 + totalQtyOf(b)) - (journalRefScore(a,_refs)*1e6 + totalQtyOf(a)));
    const primary = items[0];
    for(const dup of items.slice(1)){
      if(hasBatches(dup)){
        // primary БЕЗ партий, но с остатком → сначала превращаем его qty в первую партию.
        // Иначе syncItemFromBatches ниже посчитает qty ТОЛЬКО по партиям дубля, и legacy-остаток
        // primary молча исчезнет (ветка else была недостижима: после push partий дубля
        // primary.batches всегда непуст). Приём тот же, что в зеркальной ветке ниже.
        if(!hasBatches(primary) && roundQty(primary.qty||0) > 0){
          primary.batches = [{ id:uid(), qty:roundQty(primary.qty||0), expiry:primary.expiry||"",
            location:primary.location||"", note:"Слияние дубля", createdAt:new Date().toISOString() }];
        }
        primary.batches = primary.batches || [];
        const usedIds = new Set(primary.batches.map(b=>b.id));
        for(const b of batchesOf(dup)){
          // СОХРАНЯЕМ b.id — иначе op.batchId в журнале осиротеет («партия не найдена»).
          // Новый id только при коллизии, с переносом ссылок в журнале.
          let bid = b.id;
          if(usedIds.has(bid)){
            const nid = uid();
            for(const kind of JOURNAL_KEYS) for(const op of (state.journals[kind]||[])){ if(op && op.batchId===bid && op.productId===dup.id) op.batchId = nid; }
            bid = nid;
          }
          usedIds.add(bid);
          primary.batches.push({ ...b, id: bid });
        }
        syncItemFromBatches(primary);   // qty = сумма ВСЕХ партий (включая перенесённый legacy-остаток)
      } else if(hasBatches(primary)){
        if(roundQty(dup.qty||0) > 0){
          primary.batches.push({ id:uid(), qty:roundQty(dup.qty||0), expiry:dup.expiry||"", location:dup.location||"", note:"Слияние дубля", createdAt:new Date().toISOString() });
          syncItemFromBatches(primary);
        }
      } else {
        primary.qty = roundQty(Number(primary.qty||0) + Number(dup.qty||0));
      }
      for(const kind of JOURNAL_KEYS){
        for(const op of (state.journals[kind]||[])){
          if(op && op.productId===dup.id){ op.productId = primary.id; op.productName = primary.name; }
        }
      }
      state.stock = state.stock.filter(x=>x.id!==dup.id);
      merged++;
    }
    primary.updatedAt = new Date().toISOString();
    if(hasBatches(primary)) syncItemFromBatches(primary);
  }
  return merged;
}
function ensureProductsFromJournalLedger(){
  let created = 0;
  const ledgers = ledgerByNormName();
  const stockIds = new Set((state.stock||[]).map(s=>s.id));
  const byName = buildStockNameIndex();   // созданные ниже карточки докладываем в индекс (stockNameIndexAdd)
  for(const [key, ledger] of ledgers){
    if(!(ledger > 0)) continue;
    // typ::name::unit — name может содержать «::», unit всегда последний сегмент
    const i1 = key.indexOf("::"), i2 = key.lastIndexOf("::");
    const typ = i1>=0 ? key.slice(0,i1) : "product";
    const wantU = (i2>i1) ? key.slice(i2+2) : "шт";
    const n = (i1>=0 && i2>i1) ? key.slice(i1+2, i2) : (i1>=0 ? key.slice(i1+2) : key);
    const type = STOCK_TYPE_KEYS.includes(typ) ? typ : "product";
    if(findStockByName(n, type, wantU, byName)) continue;
    let sampleName = "", sampleUnit = wantU;
    outer: for(const kind of JOURNAL_KEYS){
      for(const op of (state.journals[kind]||[])){
        if(stockNormName(op.productName)!==n) continue;
        const ot = (op.stockType && STOCK_TYPE_KEYS.includes(op.stockType)) ? op.stockType : "product";
        if(ot!==type) continue;
        if((_impUnitKey(op.unit)||"")!==wantU) continue;
        sampleName = op.productName.trim(); sampleUnit = _impUnitKey(op.unit)||wantU; break outer;
      }
    }
    if(!sampleName) continue;
    const p = createCatalogStockItem(type, sampleName, sampleUnit);
    p.qty = ledger;
    state.stock.push(p);
    stockIds.add(p.id);
    stockNameIndexAdd(byName, p);   // следующий ledger-ключ с тем же именем должен видеть созданную карточку
    try{ propagateName(type, p.name, p.unit); }catch(e){}
    for(const kind of JOURNAL_KEYS){
      for(const op of (state.journals[kind]||[])){
        if(stockNormName(op.productName)!==n) continue;
        const ot = (op.stockType && STOCK_TYPE_KEYS.includes(op.stockType)) ? op.stockType : "product";
        if(ot!==type) continue;
        if((_impUnitKey(op.unit)||"")!==wantU) continue;
        if(op.productId && stockIds.has(op.productId)) continue;
        op.productId = p.id; op.productName = p.name; op.stockType = type;
      }
    }
    created++;
  }
  return created;
}
// Сверка остатка с журналом. allowDown=false (по умолчанию) — только повышаем недосчитанные
// (безопасно: журнал мог не попасть в остаток). allowDown=true — приводим и завышенные к журналу
// (только по явному запросу пользователя: журнал не всегда полный, ручное занижение возможно).
function reconcileLegacyQtyFromJournal(allowDown, allowUp){
  if(allowUp==null) allowUp = true;
  /* НИ ВВЕРХ, НИ ВНИЗ — СЧИТАТЬ НЕЧЕГО. Именно так и вызывают на ОБЛАЧНОЙ базе: журнал там всегда
     считается неполным (другие участники дописывают движения между синхронизациями), поэтому обе
     коррекции отключены. А цикл ниже прогонял ВЕСЬ журнал по КАЖДОЙ позиции и выбрасывал результат:
     на базе владельца (3082 позиции × 6000 записей) это десять секунд на десктопе и до полуминуты
     замершего экрана на телефоне — без индикатора и без отмены, при гарантированно нулевом эффекте. */
  if(!allowUp && !allowDown) return { fixed:0, up:[], down:[] };
  const up = [], down = [];
  const _idx = buildLedgerIndex();   // один проход по журналу на всю сверку, а не на каждую позицию
  for(const s of (state.stock||[])){
    if(hasBatches(s)) continue;
    const ledger = ledgerQtyForProduct(s, _idx);
    const cur = totalQtyOf(s);
    if(ledger === cur) continue;
    if(ledger > cur){
      if(!allowUp) continue;   // усечённый/облачный локальный журнал — raise раздувает qty
      s.qty = ledger; s.updatedAt = new Date().toISOString();
      up.push({ name:s.name, was:cur, now:ledger });
    } else if(allowDown && ledger >= 0){
      s.qty = ledger; s.updatedAt = new Date().toISOString();
      down.push({ name:s.name, was:cur, now:ledger });
    }
  }
  return { fixed: up.length + down.length, up, down };
}
/* Можно ли доверять локальному журналу как ПОЛНОМУ ledger-у. Осторожность здесь намеренная: на
   этом ответе завязан рискованный подъём остатков по журналу, и ошибка в сторону «полный» дороже
   ошибки в сторону «неполный». Облачная база остаётся «неполной» даже после честного pull —
   другие участники дописывают движения между синхронизациями. Новое здесь одно: явный флаг
   journalsTrunc, который ставит тот, кто реально выбросил записи (память или JOURNAL_LOCAL_CAP). */
function journalLooksIncomplete(){
  if(state.journalsTrunc === true) return true;
  if(activeCloudId()) return true;
  const jrLen = JOURNAL_KEYS.reduce((n,k)=> n + ((state.journals[k]||[]).length), 0);
  return jrLen >= 500;
}
// список позиций, где остаток БОЛЬШЕ журнала (кандидаты на завышение, напр. старым багом сверки)
function overCountedVsJournal(){
  const over = [];
  const _idx = buildLedgerIndex();   // тот же один проход, что и в сверке
  for(const s of (state.stock||[])){
    if(hasBatches(s)) continue;
    const ledger = ledgerQtyForProduct(s, _idx);
    const cur = totalQtyOf(s);
    if(cur > ledger && ledger >= 0) over.push({ id:s.id, name:s.name, cur, ledger });
  }
  return over;
}
/* КОМУ ЭТО НУЖНО. Пункт стоял под одним лишь правом правки склада, то есть был виден обычному
   хозрабочему и повару. Он не для них: сверка сливает карточки склада и переписывает остатки по
   журналу — это разбор расхождений, работа того, кто за базу отвечает. Оставляем управляющим
   (начальник участка и выше, партийные/глобальные) и владельцу, а на локальной базе без облака —
   всем, кто её правит: там человек сам себе начальник. */
function canReconcileStock(){
  if(!canEditStock()) return false;
  if(!activeCloudId()) return true;
  return canManageBase();
}
function runStockJournalReconcile(allowDown, allowMerge){
  if(!canEditStock()) return { merged:0, relinked:0, created:0, fixed:0, up:[], down:[], skippedBatched:0, incomplete:false };
  const incomplete = journalLooksIncomplete();
  // merge дублей — только по явной «Сверке» (allowMerge). Авто/boot не сливает карточки.
  const merged = allowMerge ? mergeDuplicateStockByName() : 0;
  const relinked = relinkJournalOpsToCanonical();
  // create/raise по усечённому журналу раздувают остатки (нет выдач в хвосте) — только relink+merge
  const created = incomplete ? 0 : ensureProductsFromJournalLedger();
  const { fixed, up, down } = reconcileLegacyQtyFromJournal(!!allowDown && !incomplete, !incomplete);
  const skippedBatched = (state.stock||[]).filter(s=>hasBatches(s)).length;
  if(merged || relinked || created || fixed){
    saveState();
    try{ cloudMaybePush(); }catch(_){}
    try{ render(); }catch(_){}
  }
  return { merged, relinked, created, fixed, up, down, skippedBatched, incomplete };
}
function runAutoStockJournalReconcile(){
  // v5: при облаке/усечённом журнале raise отключён (post-pull сверка идёт по полному журналу).
  const key = NS + "vahtahoz_stock_reconcile_v5_" + (profiles.activeId || "default");
  if(localStorage.getItem(key)) return null;
  if(journalLooksIncomplete()){ localStorage.setItem(key, "1"); return null; }
  const r = runStockJournalReconcile(false, false);   // авто — только вверх, без merge; только полный локальный журнал
  localStorage.setItem(key, "1");
  const parts = [];
  if(r.created) parts.push(`новых поз.: ${r.created}`);
  if(r.fixed) parts.push(`остатков исправлено: ${r.fixed}`);
  if(parts.length) setTimeout(()=>toast(`Сверка склада: ${parts.join(", ")}`), 900);
  return r;
}
async function openStockReconcileSheet(){
  if(!ensureCanEdit()) return;
  if(!canReconcileStock()){ toast("Сверка склада доступна начальнику участка и выше"); return; }
  // локальный журнал усечён (pull держит хвост, другие участники дописывают) → и up, и down по нему опасны
  const jrTruncated = journalLooksIncomplete();
  openSheet(`
    <div class="font-bold text-xl mb-2">${jrTruncated?"Объединить дубли склада":"Сверка склада по журналу"}</div>
    ${jrTruncated
      ? `<div class="text-sm opacity-70 mb-3">Склеивает карточки с одинаковым названием и единицей в одну: количества складываются, партии и записи журнала переносятся. Остатки по журналу здесь НЕ правятся.</div>
         <div class="text-xs opacity-70 mb-3">${ico("alert",14)} Почему: журнал на этом телефоне неполный — у общей базы движения дописывают другие участники, и часть истории лежит только в облаке. Считать по нему остатки нельзя. Полный подъём остатков делается при загрузке из облака.</div>`
      : `<div class="text-sm opacity-70 mb-3">Сравнивает остатки с записями «Поступление», «Выдача» и «Списание». По кнопке ниже объединяет дубли по названию+единице. Автозапуск при входе дубли не сливает и не поднимает остатки по усечённому журналу. Заказы не учитываются.</div>
         <label class="flex items-center gap-2 text-sm mb-3"><input type="checkbox" id="reconcileDown" /> Приводить и завышенные остатки к журналу (если остаток больше, чем по движениям)</label>`}
    <div class="text-xs opacity-60 mb-3">Товары с партиями (срок годности) сверяются вручную — автоматом не трогаем.</div>
    <button class="btn btn-primary w-full" id="reconcileGo">${jrTruncated?"Объединить дубли":"Запустить сверку"}</button>
    <div id="reconcileOut" class="text-sm mt-3 whitespace-pre-line opacity-80"></div>
  `);
  document.getElementById("reconcileGo").onclick = ()=>{
    const downEl = document.getElementById("reconcileDown");
    const allowDown = !!(downEl && downEl.checked) && !jrTruncated;
    const r = runStockJournalReconcile(allowDown, true);
    const lines = [];
    if(r.merged) lines.push(`Объединено дублей: ${r.merged}`);
    if(r.relinked) lines.push(`Перепривязано записей журнала: ${r.relinked}`);
    if(r.created) lines.push(`Создано позиций на складе: ${r.created}`);
    if(r.fixed) lines.push(`Исправлено остатков: ${r.fixed}`);
    if(r.incomplete && !lines.length) lines.push("Одинаковых карточек не нашлось — склеивать нечего.");
    else if(r.incomplete) lines.push("", "Остатки по журналу не трогали — журнал на телефоне неполный.");
    const ex = [...(r.up||[]), ...(r.down||[])];
    if(ex.length){
      lines.push("", "Примеры (было → стало):");
      ex.slice(0,12).forEach(x=> lines.push(`• ${x.name}: ${fmtQty(x.was)} → ${fmtQty(x.now)}`));
      if(ex.length>12) lines.push(`… и ещё ${ex.length-12}`);
    }
    if(!allowDown && !jrTruncated){
      const over = overCountedVsJournal();
      if(over.length) lines.push("", `⚠ Остаток больше локального журнала у ${over.length} поз. — включите галочку выше, чтобы привести к журналу.`);
    }
    if(!lines.length) lines.push("Расхождений не найдено — склад совпадает с журналом.");
    document.getElementById("reconcileOut").textContent = lines.join("\n");
    toast(r.merged || r.relinked || r.fixed || r.created
      ? (jrTruncated ? "Готово" : "Сверка выполнена")
      : (jrTruncated ? "Дублей не найдено" : "Расхождений нет"));
  };
}

function saveOp(kind){
  if(!ensureCanEdit()) return;
  const m = JOURNAL_META[kind];
  const body = document.getElementById("sheetBody");
  const pid = body.querySelector("#opProdId").value;
  const manualName = body.querySelector("#opName").value.trim();
  const qty = roundQty(parseNum(body.querySelector("#opQty").value));   // округляем в источнике: op.qty, склад и лог единообразны (иначе float-хвост ломает авто-удаление орфана)
  const unit = body.querySelector("#opUnit").value;
  const note = body.querySelector("#opNote").value.trim();
  if(!qty || qty<=0){ toast("Укажите количество"); return; }
  let product = pid ? state.stock.find(s=>s.id===pid) : null;
  // тип с активной вкладки склада (household/tool), иначе product — не создаём «еду» с вкладки инструмента
  const defType = (STOCK_TYPE_KEYS.includes(stockTab) ? stockTab : "product");
  if(!product && m.sign>0) product = resolveIncomingProduct({ manualName, unit, type: defType });
  const name = product ? product.name : manualName;
  if(!name){ toast("Выберите товар или введите название"); return; }
  // Расход/списание с партиями — только через ＋/− на карточке (выбор партии)
  if(product && hasBatches(product) && m.sign<0){
    toast("У этой позиции есть партии — используйте ＋/− на карточке (выбор партии)");
    return;
  }
  if(product && m.sign<0 && Number(product.qty||0) < qty){ toast("Не хватает на складе"); return; }
  // Защита от «расхода в воздух»: если выбрали ручной ввод имени и это расход — не даём проводить движение
  if(!product && m.sign<0){
    toast("Для расхода выберите позицию со склада (поиск выше)");
    return;
  }

  const op = {
    id: uid(),
    ts: new Date().toISOString(),
    productId: product?.id || "",
    productName: name,
    qty,
    unit: product?.unit || unit,
    note,
    stockType: journalStockType(product, defType),
  };
  if(kind==="order") op.status = "pending";

  if(product && m.sign!==0) applyStockDelta(product, m.sign, qty, note, m.sign>0 ? op : null);
  state.journals[kind] = state.journals[kind] || [];
  state.journals[kind].unshift(op);
  logOp(kind.toUpperCase(), `${name} ${m.sign>0?"+":m.sign<0?"-":""}${qty} ${op.unit||""}`);
  saveState(); closeSheet(); render();
  toast(`${m.verb}: ${name}`);
}

/* ===================== ИМПОРТ ПОСТУПЛЕНИЯ ИЗ EXCEL =====================
   Два формата:
   1) Простой шаблон: первая строка — заголовки (Наименование | Количество | …)
   2) УПД / счёт-фактура (.xlsx от поставщика): строки товаров + дата «от ДД.ММ.ГГГГ»
   Каждая строка = поступление на склад + запись в журнал. */

// убираем из наименования прайс/логистический мусор поставщика
// (\b в JS не видит кириллицу)
function cleanNameImport(s){
  let t = String(s??"").replace(/[<>'"\\\r\n]/g,"").trim();
  t = t.replace(/^\*+\s*/, "").replace(/\s*\*+$/, "");
  // цена / прайс (без \b — иначе кириллица не матчится)
  t = t.replace(/цена\s*за\s*(штуку|шт\.?|блочок|блок|коробку|кор\.?|уп\.?|упаковку|\d+\s*листов?)/gi, " ");
  t = t.replace(/цена\s*[=:]\s*[\d.,]+\s*(руб\.?|₽|р\.?)?/gi, " ");
  t = t.replace(/по\s+цене\s+[\dхxХ]+/gi, " ");
  t = t.replace(/\d+[.,]\d{2}\s*(руб\.?|₽|р\.)(?![0-9A-Za-zА-Яа-яЁё])/gi, " ");
  t = t.replace(/(?<![0-9A-Za-zА-Яа-яЁё])\d+\s*(руб\.?|₽)(?![0-9A-Za-zА-Яа-яЁё])/gi, " ");
  // условия отгрузки / маркетинг (в т.ч. слитно: молочныеТОЛЬКО БЛОЧКАМИ)
  t = t.replace(/только\s+(блочками|местами|коробками|штуками|упаковками)/gi, " ");
  t = t.replace(/промо[- ]?пак/gi, " ");
  t = t.replace(/\(\s*\d+\s*\+\s*\d+\s*в\s+подарок[^)]*\)/gi, " ");
  t = t.replace(/\+\s*\d+\s*гр?\.?\s*в\s+подарок/gi, " ");
  t = t.replace(/\[\s*[дс]\s*\]/gi, " ");
  // хвост даты поставки из УПД: (23.06.2026, РОССИЯ) / * (04.06–06.06.2026, РОССИЯ)
  t = t.replace(/\s*\*?\s*\(\s*\d{1,2}[./]\d{1,2}[./]\d{2,4}(?:\s*[-–]\s*\d{1,2}[./]\d{1,2}[./]\d{2,4})?\s*,\s*[А-ЯA-ZЁ][^)]*\)\s*$/u, "");
  t = t.replace(/\s{2,}/g, " ").replace(/\s+([,.;])/g, "$1").replace(/[,\s.;\-–—*]+$/g, "").trim();
  return t.slice(0, 200);
}
const _impNormHeader = (h) => String(h||"").toLowerCase().replace(/ё/g,"е").replace(/[\s.\-_№#\/]+/g,"").trim();
const _IMP_HEADER_MAP = {
  name:     ["наименование","название","товар","номенклатура","name","item","product"],
  qty:      ["количество","колво","кол","qty","quantity","count","приход","поступило"],
  unit:     ["едизм","ед","единица","единицаизмерения","unit","uom"],
  category: ["категория","группа","category","group"],
  expiry:   ["срокгодности","срок","годендо","expiry","expirydate","bestbefore"],
  location: ["место","локация","склад","ячейка","location","place"],
  note:     ["примечание","коммент","комментарий","note","comment","поставщик","supplier"],
  date:     ["дата","датапоступления","датаприхода","date","receiptdate"],
};
function _impMapHeaders(headerRow){
  const map = {};
  for(const raw of headerRow){
    const n = _impNormHeader(raw);
    for(const field in _IMP_HEADER_MAP){
      if(_IMP_HEADER_MAP[field].includes(n)){ map[raw] = field; break; }
    }
  }
  return map;
}
function _excelSerialToISO(n){
  const ms = Math.round((Number(n) - 25569) * 86400 * 1000);
  const d = new Date(ms);
  return isNaN(d.getTime()) ? "" : d.toISOString().slice(0,10);
}
function _impParseDate(v){
  if(v==null || v==="") return "";
  if(v instanceof Date){
    if(isNaN(v.getTime())) return "";
    return new Date(v.getTime() - v.getTimezoneOffset()*60000).toISOString().slice(0,10);
  }
  if(typeof v==="number") return _excelSerialToISO(v);
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if(m) return `${m[1]}-${String(m[2]).padStart(2,"0")}-${String(m[3]).padStart(2,"0")}`;
  m = /^(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/.exec(s);
  if(m){
    let [,d,mo,y]=m;
    if(y.length===2){ const yy=+y; y = String((yy>=70?1900:2000)+yy); }
    return `${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  }
  return "";
}
function _impPad2(n){ return String(n).padStart(2,"0"); }
function _impExtractDocDate(text){
  const s = String(text||"");
  const m = s.match(/от\s+(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/i);
  if(!m) return "";
  let y = m[3];
  if(y.length===2){ const yy=+y; y = String((yy>=70?1900:2000)+yy); }
  return `${y}-${_impPad2(m[2])}-${_impPad2(m[1])}`;
}
function _impMapUnit(u){
  const raw = String(u||"").trim();
  if(!raw) return null;   // пустая из файла — fail-closed (import skip)
  const s = raw.toLowerCase().replace(/\.$/,"");
  const okei = { "796":"шт","778":"уп","625":"шт","168":"т","166":"кг","163":"г","112":"л","111":"мл","055":"м2","006":"метр","004":"шт","018":"метр" };
  if(/^\d{2,4}$/.test(s) && okei[s]) return okei[s];
  if(/^\d{2,4}$/.test(s)) return null;
  // ДО UNITS.includes: иначе «упаковка» из списка остаётся ≠ «уп» из импорта/ОКЕИ
  if(s==="упаковка"||s==="уп"||/^упаков/.test(s)) return "уп";
  if(s==="штука"||s==="штук"||s==="штуки"||s==="шт"||s==="ед"||s==="единица") return "шт";
  if(s==="килограмм"||s==="килограмма"||s==="кг") return "кг";
  if(s==="грамм"||s==="грамма"||s==="гр"||s==="г") return "г";
  if(s==="литр"||s==="литра"||s==="л") return "л";
  if(s==="миллилитр"||s==="мл") return "мл";
  if(/^короб/.test(s)||s==="кор") return "кор";
  if(/^пачк/.test(s)||s==="пачка") return "пачка";
  if(/^рулон/.test(s)||s==="рулон") return "рулон";
  if(/^меш/.test(s)||s==="меш") return "меш";
  if(/^метр/.test(s)||s==="м"||s==="метр") return "метр";
  if(UNITS.includes(s)) return s;
  return null;
}
// ключ ед. для СОПОСТАВЛЕНИЯ карточек: пустая ≈ «шт»; неизвестная → null (fail-closed)
function _impUnitKey(u){
  const m = _impMapUnit(u);
  if(m) return m;
  if(!String(u||"").trim()) return "шт";
  return null;
}
// эвристика категории продукта по имени — только из списка категорий базы
function guessProductCategory(name){
  const n = String(name||"").toLowerCase().replace(/ё/g,"е");
  // без \b/\w — в JS они не видят кириллицу
  const rules = [
    [/бульон|^приправ|приправ[аы]\s+для|специ|ванилин|корица|лавровый|укроп|петрушк|разрыхлител|желатин|лимонн[а-я]*\s*кислот|куркум/, "Приправы, специи и кондитерские ингредиенты"],
    [/наггетс|чебупел|чебупиц|горячая штучк|сытоедов|главобед|главсуп|кьюми|вязанк|стародвор|foodgital|суп[\s-]|плов\s|жюльен|зраза|азу\s|бефстроганов|гуляш|тефтел|фрикадельк|шницель|люля|бифштекс|котлет|курица в соусе|куриные крылья|лапша\s+(wok|по-|с\s)|паста\s+(с\s|том|болонь)|соба\s+с|слойк[аи]\s+с\s|блины?.{0,40}кур|пельмен|паэль|фондю|по-пекински|блюдо\s*\(|макароны по-фло|каша\s+(овсян|рисов|из\s)/, "Заморозка"],
    [/макарон|рожок|спагетт|каватапп|cavatappi|фарфалл|бабочк|вермишел|доширак|лапш/, "Макаронные изделия"],
    [/крупа|рис(?:\s|$|,|\.)|гречк|горох(?:\s|$|,|\.)|овсян|перлов|пшен|манк|чечевиц|киноа/, "Крупы"],
    [/консерв|тушен|горошек|кукуруз|ананас|сайт|шпрот|тунец|паштет|каша|ж\/б|жб(?:\s|$|,)|картофел[а-я]*\s*пюре|пюре\s*картоф|пюре\s*картофел|соломк[аи]\s*минтай|гренк/, "Закуски и консервы"],
    [/колбас|сардельк|сосиск|шпик|ветчин|карбонад|балык|ребер|рёбер|(?:^|[^а-я])копч/, "Колбасные изделия и копчёности"],
    [/сгущен|молоко|сыр(?:\s|$|,|\.)|творог|творож|сметан|кефир|ряженк|йогурт|масло сливоч|сливк/, "Молочные продукты"],
    [/варенье|джем|конфет|шоколад|вафл|печенье|пряник|зефир|мармелад|халва|торт|кекс|козинак|сушк|батончик|донат|пирожн|чоко\s*пай/, "Сладости и десерты"],
    [/сахар|соль(?:\s|$|,|\.)|мука|крахмал|пудра/, "Сахар, соль, мучное"],
    // соусы раньше мяса: иначе «для курицы» уводит в мясо
    [/соус|кетчуп|майонез|аджик|горчиц|уксус|масло подсолнеч|масло раст/, "Соусы и заправки"],
    [/бедро|грудк|крыл[оа]|голен|окороч|четвертин|желудк|сердце\s*кур|(?:^|[^а-я])кур(?:иц(?!н)|инн?[аыоея]|очк|ятин)|цыпл|индейк|говядин|свинин|мясо|окорок|сердце|печень(?!е)|фарш|стейк|отруб|минтай|скумбр|корюшк|форел|с[её]мг|горбуш|палтус|пангасиус|тилапи|кальмар|гребешок|филе|стейкбургер|вырезк|грудинк/, "Мясо, рыба и мясные продукты"],
    [/блин|вареник|смесь|замороз|(?<!вы)морож|морковь кубик|крабов/, "Заморозка"],
    [/сок(?:\s|$|,|\.)|чай(?:\s|$|,|\.)|кофе|напит|вода(?:\s|$|,|\.)|лимонад|компот|кисель|какао/, "Напитки и ингредиенты для напитков"],
    [/овощ|фрукт|яблок|капуст|картоф|лук(?:\s|$|,|\.)|чеснок|огурец|помидор|лимон(?!н)/, "Овощи и фрукты"],
    [/орех|изюм|курага|чернослив|сухофрукт|семечк|арахис/, "Сухофрукты и орехи"],
  ];
  const allowed = Array.isArray(state.categories?.product) ? state.categories.product : [];
  const pick = (want)=>{
    const hit = allowed.find(c=> _impNormHeader(c)===_impNormHeader(want) || String(c).toLowerCase().includes(want.toLowerCase().slice(0,12)));
    return hit || (allowed.includes(want) ? want : null);
  };
  for(const [re, cat] of rules){
    if(!re.test(n)) continue;
    const hit = pick(cat);
    if(hit) return hit;
  }
  return allowed.find(c=>/проч/i.test(c)) || allowed[0] || "Прочие продукты";
}
// ключ для сопоставления импорта с каталогом: бренд/% /вес/N×M; 1/N — в _impPackToken; порядок слов не важен
function stockKeyImport(s){
  let t = String(s||"").toLowerCase().replace(/ё/g,"е");
  let brand = "";
  const bm = t.match(/(?:^|[^а-яa-z0-9])т\.?\s*м\.?\s+([a-zа-я0-9][a-zа-я0-9\-\s]{1,40})\s*$/i)
          || t.match(/\(([a-zа-я0-9][^)]{1,40})\)\s*$/);
  if(bm) brand = bm[1].replace(/\s+/g," ").trim();
  t = t.replace(/[«»"'`]/g, " ");
  t = t.replace(/\([^)]*\)/g, " ");
  t = t.replace(/(^|[^а-яa-z0-9])т\.?\s*м\.?(?![а-яa-z0-9])/gi, " ");
  t = t.replace(/(^|[^а-яa-z0-9])(вес|зам\.?|с\/м|в\/к|в\/уп|ж\/б|ст\/б|м\/уп|полиамид|гост)(?![а-яa-z0-9])/gi, " ");
  t = t.replace(/(\d+),(\d+)/g, "$1.$2");   // 8,5% → 8.5% до чистки
  t = t.replace(/(\d+)\s*[xх*×]\s*(\d+(?:\.\d+)?)\s*(г|гр|кг|мл|л|шт)?(?![а-яa-z0-9])/gi, " $1x$2$3 ");
  // 1/N НЕ в ключе — иначе карточка без «1/45шт» не матчится с УПД; фильтр в _impSpecCompatible
  t = t.replace(/(\d+)\s*\/\s*(\d+)\s*(шт|кг|г|гр|мл|л|кор|уп)?(?![а-яa-z0-9])/gi, " ");
  t = t.replace(/(\d+(?:\.\d+)?)\s*%/g, " $1pct ");
  t = t.replace(/гр(?![а-яa-z])/g, "г");
  t = t.replace(/(\d+(?:\.\d+)?)\s+(кг|г|мл|л)(?![а-яa-z])/g, "$1$2");
  t = t.replace(/[^a-zа-я0-9.]+/g, " ");  // точка в 8.5pct / 12x1.5
  if(brand) t += " " + brand;
  const parts = t.replace(/\s+/g, " ").trim().split(" ").filter(w=> w.length>=2 || /^\d/.test(w));
  return [...new Set(parts)].sort().join(" ");
}
// нетто из имени: «180 г», «500гр», «720мл» — не путать с «1/24шт»
function _impSizeToken(name){
  let t = String(name||"").toLowerCase().replace(/ё/g,"е");
  t = t.replace(/1\s*\/\s*\d+\s*шт/g, " ");
  t = t.replace(/\d+\s*[xх*×]\s*\d+/g, " ");
  t = t.replace(/гр(?![а-яa-z])/g, "г");
  // без \b: в JS граница слова не видит кириллицу (180г ломалось)
  const ms = [...t.matchAll(/(\d+(?:[.,]\d+)?)\s*(кг|г|мл|л)(?![а-яa-z])/g)];
  if(!ms.length) return "";
  const m = ms[ms.length-1];
  return (m[1].replace(",", ".") + m[2]);
}
// коробочная фасовка: берём ПОСЛЕДНИЙ 1/N (SKU 1/250 + короб 1/24 → 1/24)
function _impPackToken(name){
  const ms = [...String(name||"").toLowerCase().replace(/ё/g,"е").matchAll(/1\s*\/\s*(\d+)(?:\s*шт)?/g)];
  if(!ms.length) return "";
  return "1/"+ms[ms.length-1][1];
}
// мультипак «12*100», «6x1л»
function _impMultiPackToken(name){
  const m = String(name||"").toLowerCase().replace(/ё/g,"е").match(/(\d+)\s*[xх*×]\s*(\d+(?:[.,]\d+)?)\s*(г|гр|кг|мл|л|шт)?/);
  if(!m) return "";
  const u = (m[3]||"").replace("гр","г");
  return m[1]+"x"+m[2].replace(",",".")+u;
}
function _impPctToken(name){
  const m = String(name||"").toLowerCase().replace(/ё/g,"е").match(/(\d+(?:[.,]\d+)?)\s*%/);
  return m ? (m[1].replace(",",".")+"%") : "";
}
// soft-match: конфликт только если ОБЕ стороны задали признак и он разный
function _impSpecCompatible(impName, catName){
  const sa = _impSizeToken(impName), sb = _impSizeToken(catName);
  if(sa && sb && sa !== sb) return false;
  const pa = _impPackToken(impName), pb = _impPackToken(catName);
  if(pa && pb && pa !== pb) return false;
  const ma = _impMultiPackToken(impName), mb = _impMultiPackToken(catName);
  if(ma && mb && ma !== mb) return false;
  const fa = _impPctToken(impName), fb = _impPctToken(catName);
  if(fa && fb && fa !== fb) return false;
  return true;
}
function _impTokens(s){
  return stockKeyImport(s).split(" ").filter(w=> w.length>=3 && !/^\d+$/.test(w) && !/^\d+\/\d+$/.test(w));
}
function _impTokenScore(a, b){
  const A = new Set(_impTokens(a)), B = new Set(_impTokens(b));
  if(!A.size || !B.size) return 0;
  let inter = 0;
  for(const x of A) if(B.has(x)) inter++;
  return inter / Math.max(A.size, B.size);
}
// импорт: сначала существующая карточка; новая — только если нет похожей
/* pool0 — необязательный «склад», по которому искать. Нужен сухому прогону перед диалогом
   импорта (_impPreflight): он считает, что получится, ещё не тронув state, и должен видеть
   карточки, которые заведут ПРЕДЫДУЩИЕ строки того же файла. Без параметра — обычный поиск
   по state.stock, поведение всех прежних вызовов не меняется. */
function findStockForImport(name, unit, pool0){
  const types = ["product"];
  const wantUnit = _impMapUnit(unit);   // import: пустая/unknown уже отсеяны в recordReceiptRow
  const exact = stockNormName(name);
  const key = stockKeyImport(name);
  const pool = (pool0 || state.stock).filter(s=> types.includes(s.type));
  const rank = (s)=>{
    const sameU = _impUnitKey(s.unit)===wantUnit ? 1 : 0;
    const sameSz = _impSizeToken(s.name)===_impSizeToken(name) ? 1 : 0;
    const samePk = _impPackToken(s.name)===_impPackToken(name) ? 1 : 0;
    const inSt = totalQtyOf(s)>0 ? 1 : 0;
    return sameU*50 + sameSz*20 + samePk*20 + inSt*10 + Math.min(totalQtyOf(s), 99)/100;
  };
  let hits = pool.filter(s=> stockNormName(s.name)===exact && (!wantUnit || _impUnitKey(s.unit)===wantUnit));
  if(hits.length) return hits.slice().sort((a,b)=> rank(b)-rank(a))[0];
  if(key.length >= 8){
    hits = pool.filter(s=> stockKeyImport(s.name)===key && (!wantUnit || _impUnitKey(s.unit)===wantUnit) && _impSpecCompatible(name, s.name));
    // голое имя vs несколько разных 1/N в каталоге — не угадываем
    if(!_impPackToken(name)){
      const packs = [...new Set(hits.map(s=>_impPackToken(s.name)).filter(Boolean))];
      if(packs.length > 1) hits = hits.filter(s=>!_impPackToken(s.name));
    }
    if(!_impSizeToken(name)){
      const sizes = [...new Set(hits.map(s=>_impSizeToken(s.name)).filter(Boolean))];
      if(sizes.length > 1) hits = hits.filter(s=>!_impSizeToken(s.name));
    }
    if(hits.length) return hits.slice().sort((a,b)=> rank(b)-rank(a))[0];
  }
  let best=null, bestScore=0;
  for(const s of pool){
    if(wantUnit && _impUnitKey(s.unit) !== wantUnit) continue;
    if(!_impSpecCompatible(name, s.name)) continue;   // 180г≠360г, 1/12≠1/24
    const sk = stockKeyImport(s.name);
    if(sk.length < 8 || key.length < 8) continue;
    let score = _impTokenScore(name, s.name);
    if(key.includes(sk) || sk.includes(key)){
      const cov = Math.min(key.length, sk.length) / Math.max(key.length, sk.length);
      score = Math.max(score, cov);
    }
    if(score > bestScore){ bestScore=score; best=s; }
  }
  // порог высокий: лучше создать новое, чем приклеить к чужой карточке
  if(best && bestScore >= 0.72) return best;
  return null;
}
// фасовка из имени «1/24шт», «1/360шт», «1/360»
function _impPackSize(name){
  const ms = [...String(name||"").toLowerCase().replace(/ё/g,"е").matchAll(/1\s*\/\s*(\d+)(?:\s*шт)?/g)];
  if(!ms.length) return 0;
  return +ms[ms.length-1][1]||0;
}
// яйца 1/360шт в УПД — штуки → коробки; иначе qty оставляем в шт
function _impNormalizePackQty(name, qty, unit){
  let q = roundQty(qty), u = _impMapUnit(unit);
  const n = String(name||"").toLowerCase().replace(/ё/g,"е");
  const pack = _impPackSize(n);
  if(/яйц/.test(n) && pack >= 30 && (u==="шт"||u==="штук") && q >= pack && Math.abs(q % pack) < 1e-6){
    q = roundQty(q / pack);
    u = "кор";
  }
  return { qty:q, unit:u };
}
// если карточка в других единицах — привести qty к unit карточки по фасовке
function _impAlignQtyToProduct(product, name, qty, unit){
  let q = roundQty(qty), u = _impMapUnit(unit);
  const pu = _impUnitKey(product?.unit);   // пустая карточка ≈ шт
  if(u==null || pu==null) return null;
  if(pu===u) return { qty:q, unit:pu };
  const packP = _impPackSize(product?.name), packN = _impPackSize(name);
  if(packP > 1 && packN > 1 && packP !== packN) return null;   // 1/30 ≠ 1/360
  const pack = packP || packN;
  if(pack > 1){
    if(pu==="кор" && u==="шт" && q >= pack && Math.abs(q % pack) < 1e-6) return { qty: roundQty(q/pack), unit:"кор" };
    if(pu==="шт" && u==="кор") return { qty: roundQty(q*pack), unit:"шт" };
    if(pu==="уп" && u==="шт" && q >= pack && Math.abs(q % pack) < 1e-6) return { qty: roundQty(q/pack), unit:"уп" };
    if(pu==="шт" && u==="уп") return { qty: roundQty(q*pack), unit:"шт" };
  }
  // нельзя молча сменить unit и оставить чужой qty — пропускаем строку
  return null;
}
/* СУХОЙ ПРОГОН ПЕРЕД ДИАЛОГОМ. Диалог обещал число строк, у которых есть наименование и
   количество > 0, а дальше recordReceiptRow молча отбрасывал ещё две категории — с неизвестной
   единицей и с единицей, не сводимой к карточке. Воспроизведено на v247: файл из 4 строк, диалог
   «Импортировать поступлений: 4», после подтверждения — «Импортировано: 3». Строка «Крупа
   гречневая — 4 ящик» стояла в превью как ни в чём не бывало.
   Здесь считаем ровно то же, что сделает боевой цикл, но ничего не меняя: все зовомые помощники
   (_impMapUnit / _impNormalizePackQty / findStockForImport / _impAlignQtyToProduct) — читающие.
   Порядок важен: строки обрабатываются по очереди, и строка, заводящая новую карточку, меняет
   то, что найдут следующие строки с тем же наименованием, — поэтому в pool кладётся заглушка
   (findStockForImport читает у карточки только type/name/unit/qty/batches).

   ОТДЕЛЬНАЯ КАРТОЧКА — не пропуск, а сюрприз. Если на складе «Сахар-песок» в кг, а в накладной
   он в шт, findStockForImport не сведёт их намеренно (кг и шт — разный товар), и строка заведёт
   ВТОРУЮ карточку с тем же именем. Импорт при этом отработает, поэтому в пропуски это не идёт,
   но кладовщик увидит «Сахар-песок» в списке дважды и решит, что приложение задвоило склад.
   Логику не трогаем (сливать кг со шт нельзя), а в диалоге предупреждаем — до подтверждения. */
function _impPreflight(rows){
  const pool = (state.stock||[]).slice();
  const ok = [], skipped = [], dups = [];
  for(const row of rows){
    const name = cleanNameImport(row.name);
    const qty0 = roundQty(parseNum(row.qty));
    if(!name || !(qty0 > 0)){
      skipped.push({ name: String(row.name||"").trim().slice(0,40) || "(без наименования)",
                     why: !name ? "нет наименования" : "количество не больше нуля" });
      continue;
    }
    const u0 = _impMapUnit(row.unit);
    if(u0 == null){
      skipped.push({ name: name.slice(0,40),
                     why: `непонятная единица «${String(row.unit||"").trim() || "пусто"}»` });
      continue;
    }
    const { qty, unit } = _impNormalizePackQty(name, qty0, u0);
    let product = findStockForImport(name, unit, pool);
    if(!product){
      const pack = _impPackSize(name);
      if(pack > 1){
        const alts = unit==="шт" ? ["кор","уп"] : (unit==="кор"||unit==="уп") ? ["шт"] : [];
        for(const au of alts){ const cand = findStockForImport(name, au, pool); if(cand){ product = cand; break; } }
      }
    }
    if(!product){
      const twin = pool.find(s=> s.type==="product" && stockNormName(s.name)===stockNormName(name)
                                 && _impUnitKey(s.unit) !== unit);
      if(twin) dups.push({ name: name.slice(0,40), unit, have: twin.unit||"шт" });
      pool.push({ id:"_pre_"+pool.length, type:"product", name, unit, qty:0, batches:[] });
      ok.push(row);
      continue;
    }
    if(!_impAlignQtyToProduct(product, name, qty, unit)){
      skipped.push({ name: name.slice(0,40),
                     why: `единица «${unit}» не сходится с карточкой «${product.unit||"шт"}»` });
      continue;
    }
    ok.push(row);
  }
  return { ok, skipped, dups };
}
// одна строка импорта → поступление (мутирует склад/журнал; saveState — у вызывающего через logOp/saveState)
// ВАЖНО: любой новый `return null` здесь надо повторить в _impPreflight, иначе диалог снова
// пообещает больше, чем импортируется.
function recordReceiptRow(row){
  const name = cleanNameImport(row.name);
  let qty = roundQty(parseNum(row.qty));
  if(!name || !(qty>0)) return null;
  let unit = _impMapUnit(row.unit);
  if(unit==null){ console.warn("import skip: неизвестная ед.", row.unit, name); return null; }
  ({ qty, unit } = _impNormalizePackQty(name, qty, unit));
  // только существующие; новое имя — лишь если в каталоге нет похожего
  // сначала same-unit; если нет — карточка с фасовкой (кор/уп↔шт), иначе align мёртв и плодятся дубли
  let product = findStockForImport(name, unit);
  if(!product){
    const pack = _impPackSize(name);
    if(pack > 1){
      const alts = unit==="шт" ? ["кор","уп"] : (unit==="кор"||unit==="уп") ? ["шт"] : [];
      for(const au of alts){ const cand = findStockForImport(name, au); if(cand){ product = cand; break; } }
    }
  }
  let created = false;
  if(!product){
    product = createCatalogStockItem("product", name, unit);
    state.stock.push(product);
    created = true;
    if(!row.skipPropagate){ try{ propagateName("product", name, product.unit); }catch(e){} }
  } else {
    const aligned = _impAlignQtyToProduct(product, name, qty, unit);
    if(!aligned){ console.warn("import skip: ед. не сходятся без фасовки", name, unit, "→", product.unit); return null; }
    ({ qty, unit } = aligned);
  }
  // категорию ставим только новой карточке или если у старой пусто/«Прочие»/ошибочные макароны у бульона
  const guessed = guessProductCategory(product.name || name);
  const curCat = String(product.category||"").trim();
  const weakCat = !curCat || /^проч/i.test(curCat) || (/макарон/i.test(curCat) && /бульон/i.test(product.name||name));
  const cat = cleanCatName(row.category) || (created || weakCat ? guessed : "");
  if(cat){
    state.categories.product = state.categories.product || [];
    if(!state.categories.product.includes(cat)) state.categories.product.push(cat);
    if(created || weakCat) product.category = cat;
  }
  const note = (typeof row.note==="string" ? row.note.slice(0,200) : "").trim();
  const expiry = _impParseDate(row.expiry);
  const location = cleanCatName(row.location);
  const day = _impParseDate(row.receiptDate) || "";
  const ts = day ? `${day}T09:00:00.000Z` : new Date().toISOString();
  const op = {
    id:uid(), ts, productId:product.id, productName:product.name, qty,
    unit:product.unit||unit, note: note||"Импорт поступления",
    stockType: journalStockType(product, "product"),
  };
  applyStockDelta(product, 1, qty, op.note, op);
  if(hasBatches(product) && op.batchId){
    const b = (product.batches||[]).find(x=>x.id===op.batchId);
    if(b){
      if(expiry) b.expiry=expiry;
      if(location) b.location=location;
      if(day) b.createdAt = ts;
      op.batchExpiry=b.expiry||""; op.batchLocation=b.location||"";
      syncItemFromBatches(product);
    }
  } else {
    if(expiry && !product.expiry) product.expiry = expiry;
    if(location && !product.location) product.location = location;
  }
  state.journals.receipt = state.journals.receipt || [];
  state.journals.receipt.unshift(op);
  return op;
}

const IMP_MAX_ROWS = 3000;
const IMP_MAX_BYTES = 8 * 1024 * 1024;
const IMP_MAX_FILES = 20;

// УПД / счёт-фактура: ищем шапку «Наименование товара» + № п/п + количество + ед.изм.
function _impParseUpdAoa(aoa, fileHint){
  let looksUpd = false, receiptDate = "";
  for(let r=0; r<Math.min(30, aoa.length); r++){
    for(const cell of (aoa[r]||[])){
      const s = String(cell||"");
      if(/УПД|счет[\s-]*фактур|счёт[\s-]*фактур/i.test(s)) looksUpd = true;
      if(/фактур|УПД|отгрузк/i.test(s)){
        const d = _impExtractDocDate(s);
        if(d) receiptDate = d;
      }
    }
  }
  if(!looksUpd) return null;
  let hdr = -1, idxName = -1, idxQty = -1, idxUnit = -1, idxNum = -1;
  for(let r=0; r<Math.min(45, aoa.length); r++){
    const row = aoa[r]||[];
    for(let c=0; c<row.length; c++){
      const n = _impNormHeader(row[c]);
      if(n.includes("наименованиетовара") || (n.includes("наименование") && n.includes("товар"))){
        hdr = r; idxName = c; break;
      }
    }
    if(hdr!==r) continue;
    for(let c=0; c<row.length; c++){
      const n = _impNormHeader(row[c]);
      const n2 = _impNormHeader((aoa[r+1]||[])[c]);
      if(n.includes("количество") || n2.includes("количество") || n.includes("объем") || n2.includes("объем")) idxQty = c;
      if(n.includes("условноеобозначение") || n2.includes("условноеобозначение") || n2.includes("национал")) idxUnit = c;
      else if(idxUnit<0 && (n.includes("единицаизмерения") || n2.includes("единица"))) idxUnit = c;
      if(n==="пп" || n.endsWith("пп") || n.includes("пп") && n.length<=4) idxNum = c;
    }
    const row2 = aoa[r+1]||[];
    for(let c=0; c<row2.length; c++){
      const n = _impNormHeader(row2[c]);
      if(idxQty<0 && (n.includes("количество")||n.includes("объем"))) idxQty = c;
      if(n.includes("условноеобозначение") || n.includes("национал")) idxUnit = c;
    }
    break;
  }
  if(idxName<0 || idxQty<0) return { rows:[], error:"Это похоже на УПД, но не найдены колонки «Наименование» / «Количество».", format:"upd" };
  const label = fileHint || "УПД";
  const rows = [];
  for(let r=hdr+1; r<aoa.length; r++){
    const arr = aoa[r]||[];
    const name = String(arr[idxName]??"").trim();
    if(!name || name==="-" || /^итого/i.test(name) || /наименование/i.test(name)) continue;
    if(idxNum>=0){
      const num = arr[idxNum];
      const okNum = typeof num==="number" || /^\d+$/.test(String(num??"").trim());
      if(!okNum) continue;
    }
    const qty = arr[idxQty];
    if(!(roundQty(parseNum(qty))>0)) continue;
    rows.push({
      name, qty, unit: idxUnit>=0 ? String(arr[idxUnit]??"").trim() : "",
      category:"", receiptDate, note:`Импорт УПД ${label}`, skipPropagate:true
    });
  }
  return { rows, format:"upd", receiptDate };
}

function _impParseTemplateAoa(aoa){
  const headerRow = (aoa[0]||[]).map(x=>String(x));
  const hmap = _impMapHeaders(headerRow);
  if(!Object.values(hmap).includes("name")) return { rows:[], error:"Не найден столбец «Наименование». Для УПД загрузите исходный .xlsx поставщика; для своего файла — скачайте шаблон." };
  const idxOf = {};
  headerRow.forEach((h,i)=>{ if(hmap[h]) idxOf[hmap[h]] = i; });
  const rows = [];
  for(let r=1; r<aoa.length; r++){
    const arr = aoa[r]; if(!arr || !arr.length) continue;
    const get = (f)=> idxOf[f]!=null ? arr[idxOf[f]] : "";
    const nm = String(get("name")||"").trim();
    if(!nm) continue;
    rows.push({
      name:nm, qty:get("qty"), unit:get("unit"), category:get("category"),
      expiry:get("expiry"), location:get("location"), note:get("note"),
      receiptDate:get("date"), skipPropagate:true
    });
  }
  return { rows, format:"template" };
}

/* CSV разбирается ОТДЕЛЬНО от xlsx: парсер CSV в xlsx.js трактует запятую как разделитель
   тысяч ДО того, как значение дойдёт до parseNum, и русская накладная тихо множит количество:
   проверено на нашей же сборке xlsx.js — «0,5» → 5, «1,25» → 125, «12,5» → 125, «10,00» → 1000.
   Повар при этом видел в диалоге подтверждения уже искажённое число, то есть сверить было нечем.
   `raw:true` на ЧТЕНИИ оставляет ячейки строками («0,5» так и остаётся «0,5»), а дальше их
   разбирает parseNum, который русскую запятую понимает правильно. Числа и даты от этого не
   страдают: и УПД-, и шаблонный разбор гоняют значения через parseNum/String. */
function _impParseWorkbook(XLSX, data, fileHint, fileName){
  // именно fileName, а не fileHint: _impFileHint срезает расширение (и часто оставляет только цифры)
  const isCsv = /\.(csv|tsv|txt)$/i.test(String(fileName||""));
  let wb;
  if(isCsv){
    let text = "";
    try{ text = new TextDecoder("utf-8").decode(data instanceof Uint8Array ? data : new Uint8Array(data)); }
    catch(_){ text = ""; }
    if(text.charCodeAt(0)===0xFEFF) text = text.slice(1);            // BOM из Excel
    if(!text) return { rows:[], error:"Не удалось прочитать CSV" };
    wb = XLSX.read(text, { type:"string", raw:true, sheetRows:IMP_MAX_ROWS+41, cellHTML:false });
  } else {
    wb = XLSX.read(data, { type:"array", sheetRows:IMP_MAX_ROWS+41, cellHTML:false });
  }
  const wsName = wb.SheetNames[0];
  if(!wsName) return { rows:[], error:"Файл пуст" };
  const ws = wb.Sheets[wsName];
  const aoa = XLSX.utils.sheet_to_json(ws, { header:1, raw:true, defval:"" });
  if(!aoa.length) return { rows:[], error:"Нет строк" };
  if(aoa.length > IMP_MAX_ROWS + 40) return { rows:[], error:`Слишком много строк (макс. ${IMP_MAX_ROWS}). Разбейте файл на части.` };
  const upd = _impParseUpdAoa(aoa, fileHint);
  if(upd) return upd;
  return _impParseTemplateAoa(aoa);
}

function openReceiptImportSheet(){
  if(!ensureCanEdit()) return;
  openSheet(`
    <div class="font-bold text-xl mb-2">${ico("inbox",20)} Импорт поступления</div>
    <div class="text-sm opacity-80 mb-2">Можно залить сразу несколько файлов УПД (счёт-фактура от поставщика) или свой Excel по шаблону.</div>
    <div class="text-xs opacity-70 mb-3">
      <b>УПД .xlsx</b> — как приходит от поставщика: наименование, количество, ед. изм. и дата «от …» подставятся сами.<br>
      <b>Шаблон</b> — столбцы: Наименование · Количество · Ед. изм. · Категория · Срок · Место · Примечание · Дата<br>
      До ${IMP_MAX_FILES} файлов · до ${IMP_MAX_ROWS} строк суммарно · до 8 МБ каждый
    </div>
    <button class="btn btn-ghost w-full mb-2" data-vh-click="26">${ico("inbox",18)} Скачать шаблон .xlsx</button>
    <label class="btn btn-primary w-full">Выбрать файл(ы)…<input type="file" multiple accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="hidden" data-vh-change="27"></label>
    <div id="impReceiptOut" class="text-sm mt-3 whitespace-pre-line opacity-80"></div>
  `);
}

async function downloadReceiptTemplate(){
  let XLSX; try{ XLSX = await ensureXlsx(); }catch(e){ toast("Не удалось загрузить Excel-модуль (нужна сеть в первый раз)"); return; }
  const sample = [
    { "Наименование":"Манная крупа", "Количество":7, "Ед. изм.":"кг", "Категория":"Крупы", "Срок годности":"", "Место":"Склад А", "Примечание":"", "Дата":"2026-07-22" },
    { "Наименование":"Молоко сгущённое", "Количество":24, "Ед. изм.":"шт", "Категория":"Молочные продукты", "Срок годности":"2027-01-15", "Место":"", "Примечание":"Поставщик X", "Дата":"2026-07-24" },
  ];
  const ws = XLSX.utils.json_to_sheet(sample);
  ws["!cols"] = [{wch:28},{wch:12},{wch:10},{wch:20},{wch:14},{wch:14},{wch:22},{wch:12}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Поступление");
  saveXlsx(wb, `vahtahoz-шаблон-поступление.xlsx`, "Шаблон сохранён");
}

function _impFileHint(name){
  const m = String(name||"").match(/(\d{4,})/);
  return m ? m[1] : String(name||"").replace(/\.[^.]+$/,"").slice(0,24);
}

async function importReceiptsExcel(ev){
  const list = ev.target.files ? Array.from(ev.target.files) : [];
  const inputEl = ev.target;
  if(!list.length) return;
  if(!ensureCanEdit()){ inputEl.value=""; return; }
  /* Точек вывода теперь ДВЕ: лист «Импорт поступления» («Склад» → «Поступление») и раздел
     «Файлы». Обе несут #impReceiptOut, а getElementById отдаёт первый по документу — им всегда
     оказывался бы раздел «Файлы» (он в #views, выше #sheet в разметке), и отчёт об импорте,
     запущенном из листа, уходил бы в скрытый экран. Берём ту, что сейчас на глазах: и лист
     (.sheet без .open), и раздел (.hidden) прячутся через display:none, поэтому offsetParent
     у невидимой копии === null. Сама операция от этого не меняется. */
  const out = ()=>{
    const all = document.querySelectorAll("#impReceiptOut");
    for(const el of all){ if(el.offsetParent !== null) return el; }
    return all[0] || null;
  };
  if(list.length > IMP_MAX_FILES){ if(out()) out().textContent=`Слишком много файлов (макс. ${IMP_MAX_FILES}).`; inputEl.value=""; return; }
  for(const f of list){
    if(f.size > IMP_MAX_BYTES){ if(out()) out().textContent=`«${f.name}» слишком большой (макс. ${Math.round(IMP_MAX_BYTES/1024/1024)} МБ).`; inputEl.value=""; return; }
  }
  if(out()) out().textContent = list.length>1 ? `Чтение ${list.length} файлов…` : "Чтение файла…";
  let XLSX;
  try{ XLSX = await ensureXlsx(); }
  catch(e){ if(out()) out().textContent="Не удалось загрузить Excel-модуль (нужна сеть в первый раз)."; inputEl.value=""; return; }

  const readOne = (f)=> new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(new Uint8Array(reader.result));
    reader.onerror = ()=>reject(new Error("read"));
    reader.readAsArrayBuffer(f);
  });

  const allRows = [];
  const meta = [];
  try{
    for(const f of list){
      const buf = await readOne(f);
      const hint = _impFileHint(f.name);
      let parsed;
      try{ parsed = _impParseWorkbook(XLSX, buf, hint, f.name); }
      catch(e){ console.warn("import parse", f.name, e); if(out()) out().textContent=`Не удалось прочитать «${f.name}».`; inputEl.value=""; return; }
      if(parsed.error){ if(out()) out().textContent = `${f.name}: ${parsed.error}`; inputEl.value=""; return; }
      const rows = parsed.rows||[];
      meta.push({ name:f.name, n:rows.length, format:parsed.format||"?", date:parsed.receiptDate||"" });
      allRows.push(...rows);
    }
  }catch(e){
    console.warn("import read", e);
    if(out()) out().textContent="Ошибка чтения файла.";
    inputEl.value=""; return;
  }
  inputEl.value = "";
  if(allRows.length > IMP_MAX_ROWS){ if(out()) out().textContent=`Слишком много строк суммарно (${allRows.length}, макс. ${IMP_MAX_ROWS}).`; return; }

  /* Число в диалоге считает СУХОЙ ПРОГОН, а не фильтр «есть имя и qty>0». Прежний фильтр знал
     только эти два условия, а recordReceiptRow отбрасывал строки ещё по двум — неизвестная
     единица и единица, не сводимая к карточке, — уже ПОСЛЕ подтверждения. Кладовщик видел
     «Импортировать поступлений: 4», строку «Крупа гречневая — 4 ящик» в превью, а потом тост
     «Импортировано: 3»: какая из четырёх не прошла — нигде. Теперь пропуски названы поимённо
     и до нажатия «Импортировать». */
  const pre = _impPreflight(allRows);
  const valid = pre.ok;
  if(!valid.length){
    const why = pre.skipped.length
      ? `Ни одна строка не подходит для импорта (всего: ${allRows.length}).\n` +
        pre.skipped.slice(0,8).map(s=>`• ${s.name} — ${s.why}`).join("\n") +
        (pre.skipped.length>8 ? `\n…и ещё ${pre.skipped.length-8}` : "")
      : `Не найдено строк с наименованием и количеством > 0 (всего: ${allRows.length}).`;
    if(out()) out().textContent = why; return;
  }

  const filesLine = meta.map(m=>{
    const d = m.date ? m.date.split("-").reverse().join(".") : "";
    const tag = m.format==="upd" ? ` (УПД${d?`, ${d}`:""})` : "";
    return `• ${m.name}: ${m.n} поз.${tag}`;
  }).join("\n");
  const preview = valid.slice(0,8).map(r=>{
    const u = _impMapUnit(r.unit) || (String(r.unit||"").trim() || "?");
    const d = _impParseDate(r.receiptDate);
    return `• ${cleanNameImport(r.name).slice(0,48)} — ${fmtQty(roundQty(parseNum(r.qty)))} ${u}${d?` · ${d.split("-").reverse().join(".")}`:""}`;
  }).join("\n");
  const skipLine = pre.skipped.length
    ? `\n\nНе пойдёт в импорт (${pre.skipped.length}):\n` +
      pre.skipped.slice(0,6).map(s=>`• ${s.name} — ${s.why}`).join("\n") +
      (pre.skipped.length>6 ? `\n…и ещё ${pre.skipped.length-6}` : "")
    : "";
  /* Предупреждение про вторую карточку с тем же именем. Сливать «Сахар-песок 20 кг» со строкой
     «Сахар-песок 5 шт» нельзя — это разный товар, — но и молчать нельзя: в списке склада имя
     задвоится, и это читается как ошибка приложения. */
  const dupLine = pre.dups.length
    ? `\n\nЗаведётся ОТДЕЛЬНАЯ карточка — на складе то же имя в других единицах (${pre.dups.length}):\n` +
      pre.dups.slice(0,6).map(d=>`• ${d.name} — в файле ${d.unit}, на складе ${d.have}`).join("\n") +
      (pre.dups.length>6 ? `\n…и ещё ${pre.dups.length-6}` : "")
    : "";
  const go = await confirmSheet(
    `Импортировать поступлений: ${valid.length}\n\nФайлы:\n${filesLine}\n\n${preview}${valid.length>8?`\n…и ещё ${valid.length-8}`:""}${skipLine}${dupLine}`,
    { yes:"Импортировать", no:"Отмена", title:"Подтверждение импорта" }
  );
  if(!go) return;
  let ok = 0, unitSkip = 0;
  for(const r of valid){
    try{
      const res = recordReceiptRow(r);
      if(res) ok++;
      /* Сухой прогон повторяет все отказы recordReceiptRow, поэтому здесь ждать нечего.
         Счётчик оставлен как сторож: если он вырос — прогон и боевой цикл разошлись
         (например, в recordReceiptRow добавили условие и забыли про _impPreflight). */
      else { unitSkip++; console.warn("import: строка отсеяна после сухого прогона", r); }
    }catch(e){ console.warn("recordReceiptRow", e); unitSkip++; }
  }
  /* Потолок журнала поступлений. Раньше здесь стоял голый `slice(0,3000)` — единственное
     усечение журнала во всём приложении, которое шло МИМО _trimJournalKeepPending. Три беды
     сразу: (1) выбрасывались и записи, которых в облаке ещё нет, — а это их единственная копия,
     и остаток склада их уже учёл (applyStockDelta), то есть склад и журнал расходились навсегда;
     (2) не ставился journalsTrunc, поэтому сверка продолжала считать журнал ПОЛНЫМ ledger-ом и
     правила остатки по обрезку, а бэкап называл себя полным; (3) всё это молча, а следом идущий
     logOp → saveState тут же клал обрезок на диск. Плюс свой потолок 3000 при общем 5000.
     Теперь — общее правило: тот же помощник, тот же предел, честный флаг и явное сообщение. */
  let jrTrimmed = 0;
  const _upl = _uploadedJrIds();   // null — облака нет либо снимок подписей ещё не собран
  /* Режем ТОЛЬКО когда архив заведомо лежит не только здесь. Без облака (или до первой
     синхронизации) телефон — единственная копия, и правило кодовой базы прямое: «Локальная
     база без облака не урезается вовсе». Переполнение памяти там разбирает _saveStateTrimmed,
     и разбирает громко. Усечение надгробий не ставит, значит из облака ничего не удаляется. */
  if(_upl && Array.isArray(state.journals.receipt) && state.journals.receipt.length > JOURNAL_LOCAL_CAP){
    const was = state.journals.receipt.length;
    state.journals.receipt = _trimJournalKeepPending(state.journals.receipt, JOURNAL_LOCAL_CAP, _upl, "receipt");
    jrTrimmed = was - state.journals.receipt.length;
    if(jrTrimmed) state.journalsTrunc = true;
  }
  logOp("IMPORT", `Поступление из Excel: ${ok} поз. (${list.length} файл.)${jrTrimmed?` · журнал урезан на ${jrTrimmed}`:""}`);
  try{ render(); }catch(_){}
  /* Пропуски уже перечислены поимённо в диалоге, до подтверждения, — в тосте хватит числа.
     unitSkip держим отдельной строкой: он теперь означает не «строка с плохой единицей»,
     а расхождение сухого прогона с боевым циклом, и молчать о нём нельзя. */
  const skipParts = [];
  if(pre.skipped.length) skipParts.push(`не подошло: ${pre.skipped.length}`);
  if(unitSkip) skipParts.push(`сбой: ${unitSkip}`);
  toast(`Импортировано: ${ok}${skipParts.length?` · ${skipParts.join(" · ")}`:""}`);
  // тост живёт 1.8 с и его перебьёт следующий — про урезание журнала говорим в самом листе, где текст остаётся
  if(jrTrimmed && out()) out().textContent =
    `Импортировано: ${ok}. В журнале поступлений накопилось больше ${JOURNAL_LOCAL_CAP} записей — ${jrTrimmed} самых старых убрано с телефона. Они уже в общей базе и вернутся при синхронизации.`;
}

function orderReceive(opId){
  if(!ensureCanEdit()) return;
  const op = state.journals.order.find(o=>o.id===opId); if(!op) return;
  if(op.status==="received") return;
  // СНАЧАЛА резолвим товар — иначе при сбое заказ останется «Принят» без поступления на склад
  let product = resolveIncomingProduct({ productId: op.productId, manualName: op.productName, unit: op.unit, type:"product" });
  if(!product){ toast("Не удалось определить товар заказа"); return; }
  op.status = "received";
  op.receivedAt = new Date().toISOString();
  op.productId = product.id;
  op.stockType = journalStockType(product, op.stockType || "product");
  const receiptId = uid();
  op.receiptId = receiptId;
  const _st = journalStockType(product, "product");
  if(hasBatches(product)){
    // приём в карточку с партиями — добавляем новую партию (без срока/места, можно отредактировать вручную)
    const newB = { id: uid(), qty: roundQty(op.qty||0), expiry:"", location:"", note: orderNote(op), createdAt:new Date().toISOString() };
    product.batches = product.batches || [];
    product.batches.push(newB);
    op.batchId = newB.id; // привязка заказа к созданной партии — иначе откат в deleteOp создаст вторую партию вместо снятия
    syncItemFromBatches(product);
    state.journals.receipt.unshift({
      id: receiptId, ts: new Date().toISOString(),
      productId: product.id, productName: op.productName,
      qty: op.qty, unit: op.unit, stockType: _st,
      batchId: newB.id, batchLocation: "", batchExpiry: "",
      note: orderNote(op, "(новая партия)"),
    });
  } else {
    product.qty = roundQty(Number(product.qty||0) + Number(op.qty||0));
    product.updatedAt = new Date().toISOString();
    state.journals.receipt.unshift({
      id: receiptId, ts: new Date().toISOString(),
      productId: product?.id || "", productName: op.productName,
      qty: op.qty, unit: op.unit, stockType: _st,
      note: orderNote(op),
    });
  }
  logOp("ORDER_RECEIVE", `${op.productName} +${fmtQty(op.qty)} ${op.unit||""}`);
  saveState(); render();
  toast("Принято на склад");
}

// позиция осиротела (qty=0 и нигде в журналах не упоминается, кроме записи exceptOpId) →
// спрашиваем удалить (тихо не удаляем — может быть каталожной: ценны minStock/категория).
// Был продублирован в deleteOp и saveOpEdit.
async function maybeDropOrphanProduct(prod, exceptOpId){
  if(!prod) return;
  const hasOther = JOURNAL_KEYS.some(k=>
    (state.journals[k]||[]).some(r=>r.productId===prod.id && r.id!==exceptOpId)
  );
  if(!hasOther && await confirmSheet(`«${prod.name}» на складе = 0 и больше не упоминается. Удалить позицию?`,{yes:"Удалить",no:"Оставить"})){
    state.stock = state.stock.filter(s=>s.id!==prod.id);
  }
}

async function deleteOp(kind, opId){
  if(!ensureCanEdit()) return;
  const op = (state.journals[kind]||[]).find(o=>o.id===opId);
  if(!op) return;
  // зеркальная receipt-запись принятого заказа: удалять только через сам заказ,
  // иначе двойной откат склада (здесь и потом при удалении заказа)
  if(kind==="receipt" && (state.journals.order||[]).some(o=>o.receiptId===opId)){
    toast("Эта запись из заказа — удаляйте сам заказ во вкладке «Заказы»");
    return;
  }
  const m = JOURNAL_META[kind];
  // эффективный знак для отката (order влияет на склад только при status==="received", знак +1)
  const effectiveSign = kind==="order"
    ? (op.status==="received" ? +1 : 0)
    : m.sign;
  let revert = false;
  const product = op.productId ? state.stock.find(s=>s.id===op.productId) : null;

  if(effectiveSign!==0 && product){
    const choice = await chooseSheet(
      `Удалить запись?\n${op.productName} — ${fmtQty(op.qty)} ${op.unit||""}`,
      [
        { label:"Удалить и ОТКАТИТЬ склад", value:"revert", color:"btn-warn" },
        { label:"Удалить только запись", value:"keep", color:"btn-danger" },
      ]
    );
    if(!choice) return;
    // другая вкладка могла подменить state во время await — перепроверяем по живым ссылкам,
    // иначе откат мутировал бы осиротевший объект, а saveState() записал бы новый state без него
    if(!(state.journals[kind]||[]).some(o=>o.id===opId)){ toast("Запись изменилась на другом устройстве"); return; }
    const liveProduct = op.productId ? state.stock.find(s=>s.id===op.productId) : null;
    if(liveProduct && liveProduct!==product){ toast("Данные обновились на другом устройстве — повторите"); return; }
    revert = choice==="revert";
    if(revert){
      // batches-режим: пытаемся вернуть/списать в исходную партию по batchId
      if(hasBatches(product)){
        const tb = op.batchId ? (product.batches||[]).find(b=>b.id===op.batchId) : null;
        if(tb){
          const next = roundQty(Number(tb.qty||0) - effectiveSign*Number(op.qty||0));
          if(next<0){ toast("Нельзя откатить: в партии меньше"); return; }
          tb.qty = next;
          // нулевую партию убираем при любом знаке отката — иначе остаётся фантомное место/срок
          if(next===0) product.batches = product.batches.filter(b=>b.id!==tb.id);
          finalizeBatchMutation(product);
        } else {
          // исходной партии нет (удалена/не привязана). Откат прихода = СНЯТЬ qty, но мы не знаем
          // из какой партии — а «восстановить» партию было бы двойным учётом (qty уже учтён где-то).
          toast("Партия этой записи не найдена — точный откат невозможен. Удалите запись без отката.");
          return;
        }
      } else {
        // карточка стала legacy. Если запись отвязана от удалённой партии — откат «в воздух» раздул бы qty
        if(/\[партия удалена\]/.test(op.note||"")){
          toast("Запись отвязана от удалённой партии — откат недоступен. Удалите запись без отката.");
          return;
        }
        const _wasQty = Number(product.qty||0);
        const next = _wasQty - effectiveSign*Number(op.qty||0);
        if(next<0){ toast("Нельзя откатить: на складе меньше"); return; }
        product.qty = roundQty(next); product.updatedAt = new Date().toISOString();
        clearExpiryOnZero(product, _wasQty);   // откат обнулил остаток — срок и место тоже
      }
      // если принятый заказ — удалить парную запись в Поступлении по точному id (fallback: по совпадению)
      if(kind==="order"){
        if(op.receiptId){
          tombJr(op.receiptId);   // надгробие парной записи «Поступление» — чтобы не воскресла pull-ом
          state.journals.receipt = (state.journals.receipt||[]).filter(r=>r.id!==op.receiptId);
        } else {
          // старые записи без receiptId — фолбэк на эвристику (снесёт только одну первую совпадающую)
          const arr = state.journals.receipt||[];
          const idx = arr.findIndex(r=>r.productId===product.id && Number(r.qty)===Number(op.qty) && (r.note||"").startsWith("Из заказа"));
          if(idx>=0){ tombJr(arr[idx].id); arr.splice(idx,1); }
        }
      }
      // если позиция была авто-создана (qty=0 и нет других журнальных записей) — предложить удалить.
      // saveState() ДО интерактивного подтверждения фиксирует откат склада и ставит dirty →
      // pull во время диалога заблокирован и не затрёт нашу правку «осиротевшим» объектом.
      if(product.qty===0){ saveState(); await maybeDropOrphanProduct(product, opId); }
    }
  } else {
    if(!await confirmSheet(`Удалить запись?\n${op.productName} — ${fmtQty(op.qty)} ${op.unit||""}`,{danger:true,yes:"Удалить"})) return;
  }
  tombJr(opId);   // надгробие удаляемой записи — удаление доедет до облака, pull её не вернёт
  state.journals[kind] = state.journals[kind].filter(o=>o.id!==opId);
  logOp("OP_DEL", `${kind} ${op.productName} ${fmtQty(op.qty)}${revert?" (откат)":""}`);
  saveState(); render();
}

/* Редактирование записи журнала: дата/время, продукт, количество, примечание.
   Откат старого эффекта на склад → применение нового. Для принятого заказа — синхронизация
   парной записи в receipt по receiptId. */
function editOp(kind, opId){
  const op = (state.journals[kind]||[]).find(o=>o.id===opId);
  if(!op) return;
  // блок: зеркальная запись принятого заказа — редактировать через order, иначе рассинхрон.
  // Определяем по связи receiptId (надёжно), а не по тексту примечания (его можно изменить).
  if(kind==="receipt" && (state.journals.order||[]).some(o=>o.receiptId===op.id)){
    toast("Эта запись из заказа — редактируйте сам заказ во вкладке «Заказы»");
    return;
  }
  const m = JOURNAL_META[kind];
  // dt-local: YYYY-MM-DDTHH:MM (без секунд, локальное время)
  let d = new Date(op.ts); if(isNaN(d)) d = new Date();   // битый ts → текущее время, чтобы форма не сломалась
  const pad = n=>String(n).padStart(2,"0");
  const dtLocal = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  openSheet(`
    <div class="font-bold text-xl mb-3">${ico("edit",20)} Изменить запись — ${m.label}</div>
    <div class="space-y-3">
      <div>
        <div class="text-sm opacity-70 mb-1">Дата и время</div>
        <input type="datetime-local" class="input" id="eopTs" value="${dtLocal}" />
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Сменить позицию (опц.)</div>
        <input class="input" id="eopSearch" placeholder="Поиск по складу…" autocomplete="off" />
        <div id="eopList" class="mt-2 space-y-1 max-h-72 overflow-y-auto list-box"></div>
        <div class="text-xs opacity-60 mt-1" id="eopSel">Текущая: ${esc(op.productName)}${op.productId?" (привязана к складу)":" (вручную)"}</div>
        <input type="hidden" id="eopProdId" value="${esc(op.productId||"")}" />
      </div>
      <input class="input" id="eopName" placeholder="Название вручную (если нет на складе)" value="${esc(op.productName||"")}" />
      <div class="grid grid-cols-2 gap-2">
        <input class="input" id="eopQty" type="text" inputmode="decimal" value="${esc(fmtQty(op.qty))}" />
        <select class="input" id="eopUnit">${UNITS.map(u=>`<option ${u===op.unit?"selected":""}>${u}</option>`).join("")}</select>
      </div>
      <textarea class="input" id="eopNote" rows="2">${esc(op.note||"")}</textarea>
      <div class="flex gap-2 pt-2 sheet-actions">
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="28" data-click-0="${esc(String(kind))}" data-click-1="${esc(String(opId))}">Сохранить</button>
      </div>
    </div>
  `);
  wireStockPicker({ prefix:"eop", emptyHint:"Введите 2+ символа", notFoundText:"Не найдено", nameOnPick:true });
}

async function saveOpEdit(kind, opId){
  if(!ensureCanEdit()) return;
  const op = (state.journals[kind]||[]).find(o=>o.id===opId); if(!op) return;
  const m = JOURNAL_META[kind];
  const body = document.getElementById("sheetBody");
  const dtVal = body.querySelector("#eopTs").value;
  const newProdId = body.querySelector("#eopProdId").value;
  const newName = body.querySelector("#eopName").value.trim();
  const newQty = parseNum(body.querySelector("#eopQty").value);
  const newUnit = body.querySelector("#eopUnit").value;
  const newNote = body.querySelector("#eopNote").value.trim();
  if(!Number.isFinite(newQty) || newQty<=0){ toast("Количество должно быть > 0"); return; }
  if(!newName && !newProdId){ toast("Укажите название или выберите товар"); return; }

  // эффективный знак (order влияет на склад только если received)
  const effSign = kind==="order" ? (op.status==="received" ? +1 : 0) : m.sign;

  const oldProd = op.productId ? state.stock.find(s=>s.id===op.productId) : null;
  let newProd = newProdId ? state.stock.find(s=>s.id===newProdId) : null;
  // приход по ручному имени без выбранной позиции: создаём/находим карточку, иначе поступление
  // осталось бы «в воздухе» (запись есть, остаток не вырос). Для расхода — нельзя (ниже отдельный гард).
  const _effSignEarly = kind==="order" ? (op.status==="received" ? +1 : 0) : m.sign;
  if(!newProd && _effSignEarly>0 && newName){
    newProd = resolveIncomingProduct({ manualName:newName, unit:newUnit, type:(oldProd?.type||"product") });
  }

  // если запись имела привязку к складу, но продукт удалён — нельзя корректно откатить старый эффект
  if(effSign!==0 && op.productId && !oldProd){
    toast("Привязанный продукт не найден на складе — откат невозможен");
    return;
  }
  // запрет редактирования количества для batches-карточек (рассинхрон с партиями)
  if(effSign!==0 && ((oldProd && hasBatches(oldProd)) || (newProd && hasBatches(newProd)))){
    toast("У позиции есть партии — отредактируйте/удалите запись и проведите движение через ＋/− на карточке");
    return;
  }
  // запись отвязана от удалённой партии: откат «в воздух» раздул бы qty legacy-карточки
  if(effSign!==0 && /\[партия удалена\]/.test(op.note||"")){
    toast("Запись отвязана от удалённой партии — правка склада недоступна. Удалите запись без отката.");
    return;
  }

  // блок будущей даты для движений склада (нельзя «выдать»/«принять» в будущем)
  const newTs = dtVal ? new Date(dtVal).toISOString() : op.ts;
  if(effSign!==0 && new Date(newTs).getTime() > Date.now() + 60_000){
    toast("Дата не может быть в будущем для движений склада");
    return;
  }

  // расход обязан быть привязан к складской позиции — иначе журнал скажет «выдано»,
  // а склад не уменьшится (рассинхрон)
  if(effSign<0 && !newProd){
    toast("Для расхода выберите позицию со склада");
    return;
  }

  // снимок qty ДО любых мутаций — для надёжного отката при ошибке
  const oldProdQtyBefore = oldProd ? Number(oldProd.qty||0) : null;
  const newProdQtyBefore = (newProd && newProd!==oldProd) ? Number(newProd.qty||0) : null;
  const restore = () => {
    if(oldProd && oldProdQtyBefore!==null) oldProd.qty = oldProdQtyBefore;
    if(newProd && newProd!==oldProd && newProdQtyBefore!==null) newProd.qty = newProdQtyBefore;
  };

  // 1) откатить старый эффект
  if(effSign!==0 && oldProd){
    const reverted = Number(oldProd.qty||0) - effSign*Number(op.qty||0);
    if(reverted < 0){ toast("Нельзя откатить: на складе меньше старого количества"); return; }
    oldProd.qty = roundQty(reverted); oldProd.updatedAt = new Date().toISOString();
  }
  // 2) применить новый эффект
  if(effSign!==0 && newProd){
    if(effSign<0 && Number(newProd.qty||0) < newQty){
      restore();
      toast("Не хватает на складе для нового количества"); return;
    }
    newProd.qty = roundQty(Number(newProd.qty||0) + effSign*newQty);
    newProd.updatedAt = new Date().toISOString();
  }
  // правка увела остаток в ноль — срок и место уходят вместе с ним (снимки qty сняты ДО мутаций;
  // если товар один и тот же, newProdQtyBefore===null и достаточно одной проверки по итогу)
  clearExpiryOnZero(oldProd, oldProdQtyBefore);
  if(newProd && newProd!==oldProd) clearExpiryOnZero(newProd, newProdQtyBefore);

  // 3) обновить саму запись
  op.ts = newTs;
  op.productId = newProd?.id || "";
  op.productName = newProd?.name || newName;
  op.qty = roundQty(newQty);
  op.unit = newProd?.unit || newUnit;
  op.note = newNote;
  op.stockType = journalStockType(newProd, op.stockType || "product");

  // 4) для принятого заказа — синхронизируем парную запись в receipt
  if(kind==="order" && op.status==="received" && op.receiptId){
    const r = (state.journals.receipt||[]).find(x=>x.id===op.receiptId);
    if(r){
      r.ts = newTs;
      r.productId = op.productId;
      r.productName = op.productName;
      r.qty = op.qty;
      r.unit = op.unit;
      r.note = orderNote(op);
      r.stockType = op.stockType;
    }
  }

  // если старый продукт после отвязки/перепривязки осиротел (qty=0 и больше нигде не упоминается) —
  // спрашиваем, а не удаляем тихо: позиция может быть каталожной (minStock/категория ценны)
  if(oldProd && oldProd!==newProd && Number(oldProd.qty||0)===0 && !hasBatches(oldProd)){
    saveState();   // фиксируем правки склада ДО интерактивного orphan-подтверждения (dirty блокирует pull в окне диалога)
    await maybeDropOrphanProduct(oldProd, op.id);
  }

  logOp("OP_EDIT", `${kind} ${op.productName} ${fmtQty(op.qty)} ${op.unit||""}`);
  saveState(); closeSheet(); render();
  toast("Запись обновлена");
}

function stockRow(it){
  const st = stockStatus(it);
  const out = !!st.out;
  const badge = out
    ? `<span class="badge badge-gray">${esc(st.text)}</span>`
    : st.color==="red" ? `<span class="badge badge-red">${esc(st.text)}</span>`
    : st.color==="yellow" ? `<span class="badge badge-yellow">${esc(st.text)}</span>` : "";
  const icon = ico(typeMeta(it.type).icon, 22);
  const totalQ = totalQtyOf(it);
  const left = `${fmtQty(totalQ)} ${esc(it.unit||"")}`;
  const qtyBadge = out ? `<span class="badge badge-gray">${left}</span>` : `<span class="badge badge-green">${left}</span>`;
  const locs = locationsOf(it);
  const loc = locs.length===0 ? ""
    : locs.length===1 ? `<span class="badge badge-gray">${ico("pin",13)} ${esc(locs[0])}</span>`
    : `<span class="badge badge-gray">${ico("pin",13)} ${locs.length} мест</span>`;
  const cat = it.category?`<span class="badge badge-gray">${esc(it.category)}</span>`:"";
  // показываем ближайший срок (агрегат по партиям); при нескольких партиях добавляем "+N"
  const bCnt = batchesOf(it).length;
  const nearestExp = nearestExpiryOf(it);
  const expExtra = bCnt>1 ? ` +${bCnt-1}` : "";
  // срок не показываем у позиции без остатка (qty=0): нет товара — нет срока
  const exp = (nearestExp && inStock(it))?`<span class="badge badge-gray">${ico("clock",13)} ${fmtDate(nearestExp)}${expExtra}</span>`:"";
  // раскрывающаяся панель партий — показывается, если их ≥ 2
  const batchPanel = bCnt>=2 ? `
    <details class="mt-2" data-vh-click="29">
      <summary class="text-xs opacity-70 cursor-pointer select-none">Партии (${bCnt}) ${ico("chevDown",13)}</summary>
      <div class="mt-2 space-y-1">
        ${batchesOf(it).slice().sort(byExpiry).map(b=>{
          const d = b.expiry?daysLeft(b.expiry):null;
          const cls = d===null?"badge-gray":(d<0?"badge-red":(d<=3?"badge-red":(d<=14?"badge-yellow":"badge-gray")));
          return `<div class="text-xs flex flex-wrap gap-1 items-center pl-2 border-l-2 border-gray-700">
            ${batchQtyBadge(b, it)}
            ${b.location?`<span class="badge badge-gray">${ico("pin",13)} ${esc(b.location)}</span>`:""}
            ${b.expiry?`<span class="badge ${cls}">${ico("clock",13)} ${fmtDate(b.expiry)}</span>`:""}
            ${b.note?`<span class="opacity-60">${esc(b.note)}</span>`:""}
          </div>`;
        }).join("")}
      </div>
    </details>` : "";
  return `
    <div class="card${out?" opacity-60":""}">
      <div class="flex items-start gap-3">
        <div class="${out?"opacity-40":""}">${icon}</div>
        <div class="flex-1 min-w-0" data-vh-click="30" data-click-0="${esc(String(it.id))}">
          <div class="font-semibold break-words${out?" line-through opacity-80":""}">${esc(it.name)}</div>
          <div class="text-xs opacity-70 mt-1 flex flex-wrap gap-2 items-center">
            ${qtyBadge}
            ${cat} ${loc} ${exp} ${badge}
          </div>
          ${batchPanel}
        </div>
      </div>
      <div class="grid ${out?"":"grid-cols-2"} gap-2 mt-3">
        <button class="btn btn-success" data-vh-click="31" data-click-0="${esc(String(it.id))}">＋ Приход${out?" (вернуть в наличие)":""}</button>
        ${out?"":`<button class="btn btn-danger" data-vh-click="32" data-click-0="${esc(String(it.id))}">− Расход…</button>`}
      </div>
    </div>`;
}

async function quickAdjust(id, sign){
  if(!ensureCanEdit()) return;
  const it = state.stock.find(s=>s.id===id); if(!it) return;
  // для расхода — спрашиваем тип движения: выдача персоналу или списание (порча/просрочка/бой)
  let kind, label, title, opNote;
  if(sign>0){
    kind = "receipt"; label = "Сколько пришло?"; title = "Приход"; opNote = "(быстрая правка)";
  } else {
    const choice = await chooseSheet(
      `${it.name}\nКуда списать?`,
      [
        { label:"Выдача (кому-то)",      value:"issue",    color:"btn-danger" },
        { label:"Списание (порча/срок)", value:"writeoff", color:"btn-warn"   },
      ]
    );
    if(!choice) return;
    kind = choice;
    label = kind==="issue" ? "Сколько выдано?" : "Сколько списать?";
    title = kind==="issue" ? "Выдача" : "Списание";
    opNote = kind==="issue" ? "(быстрая выдача)" : "(быстрое списание)";
  }

  // === МНОГО-ПАРТИЙНАЯ ВЕТКА ===
  if(hasBatches(it)){
    const batches = batchesOf(it);
    let targetBatch = null;

    if(sign>0){
      // приход: выбрать существующую партию или создать новую
      const opts = batches.slice().sort(byExpiry).map(b=>({
        label: `${fmtQty(b.qty)} ${it.unit||""}${b.location?" · 📍 "+b.location:""}${b.expiry?" · ⏰ "+fmtDate(b.expiry):""}`,
        value: b.id, color: "btn-success"
      }));
      opts.push({ label: "➕ Новая партия (свой срок/место)", value: "__new__", color: "btn-primary" });
      const choice = await chooseSheet(`${it.name}\nКуда добавить?`, opts);
      if(!choice) return;
      if(choice==="__new__"){
        // спросим срок/место (короткая форма через 2 prompts)
        const expVal = await promptSheet(`${it.name}\nСрок годности новой партии (ГГГГ-ММ-ДД, пусто — без срока)`, "", {title:"Новая партия"});
        if(expVal===null) return;
        // кривой формат сломал бы daysLeft() (NaN → партия не подсветится и не спишется по сроку)
        if(expVal.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(expVal.trim())){ toast("Срок: формат ГГГГ-ММ-ДД"); return; }
        const locVal = await promptSheet(`${it.name}\nМесто хранения (пусто — без места)`, locationsOf(it)[0]||"", {title:"Новая партия"});
        if(locVal===null) return;
        const val = await promptSheet(`${it.name}\n${label}`, "1", {numeric:true,title});
        if(val===null) return;
        const n = roundQty(parseNum(val));
        if(!Number.isFinite(n) || n<=0){ toast("Не число"); return; }
        if(state.stock.find(s=>s.id===id)!==it){ toast("Данные обновились — повторите операцию"); render(); return; }   // pull/смена базы во время диалога пересоздал объект → не теряем правку на «осиротевшем»
        const newB = { id:uid(), qty:n, expiry:expVal.trim(), location:cleanName40(locVal), note:"", createdAt:new Date().toISOString() };
        it.batches.push(newB);
        syncItemFromBatches(it);
        state.journals.receipt = state.journals.receipt || [];
        state.journals.receipt.unshift({ id:uid(), ts:new Date().toISOString(), productId:it.id, productName:it.name, qty:n, unit:it.unit||"", stockType:journalStockType(it), batchId:newB.id, batchLocation:newB.location||"", batchExpiry:newB.expiry||"", note:`Новая партия${newB.expiry?` (срок ${fmtDate(newB.expiry)})`:""}${newB.location?` в «${newB.location}»`:""}` });
        logOp("IN", `${it.name} +${fmtQty(n)} ${it.unit||""} [новая партия]`);
        saveState(); render(); return;
      }
      targetBatch = batches.find(b=>b.id===choice);
    } else {
      // расход: обязателен выбор партии
      const opts = batches.filter(b=>roundQty(b.qty||0)>0).slice().sort(byExpiry).map(b=>({
        label: `${fmtQty(b.qty)} ${it.unit||""}${b.location?" · 📍 "+b.location:""}${b.expiry?" · ⏰ "+fmtDate(b.expiry):""}`,
        value: b.id, color: kind==="issue"?"btn-danger":"btn-warn"
      }));
      if(!opts.length){ toast("Нет партий с остатком"); return; }
      const choice = await chooseSheet(`${it.name}\nС какой партии?`, opts);
      if(!choice) return;
      targetBatch = batches.find(b=>b.id===choice);
    }

    if(!targetBatch){ toast("Партия не найдена"); return; }
    const val = await promptSheet(`${it.name}\n${label}\n(в партии ${fmtQty(targetBatch.qty)} ${it.unit||""}${targetBatch.location?", 📍 "+targetBatch.location:""})`, "1", {numeric:true,title});
    if(val===null) return;
    const n = roundQty(parseNum(val));
    if(!Number.isFinite(n) || n<=0){ toast("Не число"); return; }
    if(state.stock.find(s=>s.id===id)!==it){ toast("Данные обновились — повторите операцию"); render(); return; }   // объект пересоздан pull-ом во время диалога → targetBatch тоже устарел, не мутируем
    const nextBatch = roundQty(Number(targetBatch.qty||0) + sign*n);
    if(nextBatch<0){ toast("Не хватает в этой партии"); return; }
    targetBatch.qty = nextBatch;
    // партию с qty=0 убираем (но только при расходе)
    if(sign<0 && nextBatch===0) it.batches = it.batches.filter(b=>b.id!==targetBatch.id);
    finalizeBatchMutation(it);

    state.journals[kind] = state.journals[kind]||[];
    const noteParts = [];
    if(targetBatch.location) noteParts.push(`📍 ${targetBatch.location}`);
    if(targetBatch.expiry)   noteParts.push(`⏰ ${fmtDate(targetBatch.expiry)}`);
    state.journals[kind].unshift({
      id:uid(), ts:new Date().toISOString(), productId:it.id, productName:it.name,
      qty:n, unit:it.unit||"", stockType: journalStockType(it),
      batchId: targetBatch.id, batchLocation: targetBatch.location||"", batchExpiry: targetBatch.expiry||"",
      note: opNote + (noteParts.length?` ${noteParts.join(" · ")}`:"")
    });
    const tag = opTag(kind);
    logOp(tag, `${it.name} ${sign>0?"+":"-"}${fmtQty(n)} ${it.unit||""}${noteParts.length?` [${noteParts.join(" · ")}]`:""}`);
    saveState(); render(); return;
  }

  // === LEGACY ВЕТКА (без партий) ===
  const val = await promptSheet(`${it.name}\n${label} (сейчас ${fmtQty(it.qty)} ${it.unit||""})`, "1", {numeric:true,title});
  if(val===null) return;
  const n = roundQty(parseNum(val));
  if(!Number.isFinite(n) || n<=0){ toast("Не число"); return; }
  if(state.stock.find(s=>s.id===id)!==it){ toast("Данные обновились — повторите операцию"); render(); return; }   // объект пересоздан pull-ом во время диалога → не теряем правку
  const next = roundQty(Number(it.qty||0) + sign*n);
  if(next<0){ toast("Не хватает на складе"); return; }
  const _wasQty = Number(it.qty||0);
  it.qty = next; it.updatedAt = new Date().toISOString();
  clearExpiryOnZero(it, _wasQty);   // «−» до нуля — срок и место уходят вместе с остатком
  state.journals[kind] = state.journals[kind]||[];
  state.journals[kind].unshift({
    id:uid(), ts:new Date().toISOString(), productId:it.id, productName:it.name,
    qty:n, unit:it.unit||"", stockType: journalStockType(it), note:opNote
  });
  const tag = opTag(kind);
  logOp(tag, `${it.name} ${sign>0?"+":"-"}${fmtQty(n)} ${it.unit||""}`);
  saveState(); render();
}


function openStockEdit(id, typeDefault){
  if(!id && typeDefault && !allowedTypeKeys().includes(typeDefault)) typeDefault = allowedTypeKeys()[0] || "product";   // роль не может создавать недоступный тип
  const it = id ? state.stock.find(s=>s.id===id)
               : { id:"", type:typeDefault||"product", name:"", qty:"", unit:"шт", minStock:"", expiry:"", location:"", category:"", note:"" };
  if(id && !it){ toast("Позиция изменилась на другом устройстве"); render(); return; }   // удалена/синкнута, пока вкладка была открыта → не падаем на it.type
  const tk = it.type;
  const isProd = tk==="product";
  const expiryLabel = isProd ? "Срок годности" : (tk==="tool" ? "Срок/гарантия (опц.)" : "Срок годности (опц.)");
  const bList = id ? batchesOf(it) : [];
  /* ФОРМА ОБЯЗАНА ПОКАЗЫВАТЬ ТО ЖЕ, ЧТО КАРТОЧКА СКЛАДА. Карточка рисуется агрегаторами
     (totalQtyOf / nearestExpiryOf / locationsOf), а форма читала СЫРЫЕ легаси-поля it.qty/it.expiry/
     it.location. Стоит им разойтись (слияние перед выгрузкой подменяло партии и количество,
     не пересчитывая агрегаты) — и человек видел на карточке «4 кг, до 02.08», а в форме правки той
     же позиции «6, до 04.08». Два разных числа за два тапа. Берём агрегаты. */
  const batched = bList.length>0;
  const vLocs = locationsOf(it);
  const vQty  = batched ? totalQtyOf(it) : it.qty;
  const vExp  = batched ? (nearestExpiryOf(it)||"") : (it.expiry||"");
  const vLoc  = batched ? (vLocs.length===1 ? vLocs[0] : "") : (it.location||"");
  /* И НЕ ПРИТВОРЯЕМСЯ, ЧТО ПОЛЕ РЕДАКТИРУЕТСЯ. У позиции с партиями saveStock эти три значения
     отбрасывает (они производные) — а поля выглядели рабочими: белый текст, курсор, календарь.
     Человек стирал дату системной кнопкой «Сбросить» в календаре телефона, жал «Сохранить»,
     получал подтверждение — и ничего не менялось. Теперь поля отключены и рядом написано, где
     срок и место правятся на самом деле. */
  const batchNote = batched
    ? `<div class="text-xs opacity-70" style="margin-top:-6px">Количество, срок и место у этой позиции считаются ПО ПАРТИЯМ. Правьте их в нужной партии — ${ico("edit",18)} в списке партий ниже.</div>`
    : "";
  const batchesSection = (id && bList.length>0) ? `
    <div class="border-t border-gray-700 pt-3">
      <div class="text-sm opacity-70 mb-2">Партии (${bList.length}) — qty/срок/место карточки считаются автоматически</div>
      <div class="space-y-1">
        ${bList.slice().sort(byExpiry).map(b=>`
          <div class="flex flex-wrap items-center gap-2 text-xs">
            ${batchQtyBadge(b, it)}
            ${b.location?`<span class="badge badge-gray">${ico("pin",13)} ${esc(b.location)}</span>`:`<span class="badge badge-gray opacity-50">без места</span>`}
            ${b.expiry?`<span class="badge badge-gray">${ico("clock",13)} ${fmtDate(b.expiry)}</span>`:`<span class="badge badge-gray opacity-50">без срока</span>`}
            <span class="flex-1"></span>
            <button class="btn btn-ghost text-xs px-2" data-vh-click="33" data-click-0="${esc(String(id))}" data-click-1="${esc(String(b.id))}" aria-label="Перенести партию на другое место">${ico("move",18)}</button>
            <button class="btn btn-ghost text-xs px-2" data-vh-click="34" data-click-0="${esc(String(id))}" data-click-1="${esc(String(b.id))}" aria-label="Редактировать партию">${ico("edit")}</button>
            <button class="btn btn-ghost text-xs px-2" data-vh-click="35" data-click-0="${esc(String(id))}" data-click-1="${esc(String(b.id))}" aria-label="Удалить партию">${ico("trash")}</button>
          </div>
        `).join("")}
      </div>
    </div>` : "";
  openSheet(`
    <div class="flex items-center justify-between gap-2 mb-3">
      <!-- min-w-0 + truncate: заголовок «Редактировать продукт» рядом с кнопкой «Партия» (shrink-0)
           не помещался на 360 px и выдавливал ряд за край листа -->
      <div class="font-bold text-xl min-w-0 truncate">${id?"Редактировать":"Новый"} ${esc(typeMeta(tk).addLabel.toLowerCase())}</div>
      ${id?`<div class="flex gap-2 shrink-0">
        ${(!hasBatches(it) && roundQty(it.qty||0)>0)?`<button class="btn btn-ghost" data-vh-click="36" data-click-0="${esc(String(id))}" aria-label="Перенести на другое место">${ico("move",18)}</button>`:""}
        <button class="btn btn-warn" data-vh-click="37" data-click-0="${esc(String(id))}">${ico("plus",18)} Партия</button>
      </div>`:""}
    </div>
    <div class="space-y-3">
      <input class="input" id="sn" placeholder="Название" value="${esc(it.name)}" autofocus />
      <div class="grid grid-cols-2 gap-2">
        <input class="input" id="sq" type="text" inputmode="decimal" placeholder="Количество" value="${vQty!==undefined&&vQty!==""?fmtQty(vQty):""}" ${batched?"disabled":""} />
        <select class="input" id="su">
          ${UNITS.map(u=>`<option ${it.unit===u?"selected":""}>${u}</option>`).join("")}
        </select>
      </div>
      <input class="input" id="sm" type="text" inputmode="decimal" placeholder="Мин. запас" value="${esc(it.minStock??"")}" />
      ${batchNote}

      <div>
        <div class="text-sm opacity-70 mb-1">Категория</div>
        <div class="scroll-x flex gap-2">${(state.categories[tk]||[]).map(c=>`<button class="chip ${it.category===c?"active":""}" data-cat="${esc(c)}" data-vh-click="14">${esc(c)}</button>`).join("")}</div>
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Место хранения${batched?" (из партий)":""}</div>
        ${batched
          ? `<div class="flex flex-wrap gap-2">${vLocs.length?vLocs.map(l=>`<span class="badge badge-gray">${ico("pin",13)} ${esc(l)}</span>`).join(""):`<span class="badge badge-gray opacity-50">без места</span>`}</div>`
          : `<div class="scroll-x flex gap-2"><button class="chip ${vLoc?"":"active"}" data-loc="" data-vh-click="14">без места</button>${getLocationsWithOrphan(tk, it.location).map(l=>`<button class="chip ${vLoc===l?"active":""}" data-loc="${esc(l)}" data-vh-click="14">${esc(l)}</button>`).join("")}<button type="button" class="chip chip-add" data-vh-click="38" data-click-0="${esc(String(tk))}" aria-label="Добавить место хранения">＋ Место</button></div>`}
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">${expiryLabel}${batched?" (из партий)":""}</div>
        <input class="input" id="se" type="date" value="${esc(vExp)}" ${batched?"disabled":""} />
      </div>
      <textarea class="input" id="sno" rows="2" placeholder="Примечание">${esc(it.note)}</textarea>

      ${batchesSection}

      <div class="flex gap-2 pt-2 sheet-actions">
        ${id?`<button class="btn btn-danger" data-vh-click="39" data-click-0="${esc(String(id))}">Удалить</button>`:""}
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="40" data-click-0="${esc(String(id||""))}" data-click-1="${esc(String(it.type))}">Сохранить</button>
      </div>
    </div>
  `);
}

function saveStock(id, type){
  if(!ensureCanEdit()) return;
  const body = document.getElementById("sheetBody");
  const name = body.querySelector("#sn").value.trim();
  if(!name){ toast("Название обязательно"); return; }
  const qty = Math.max(0, roundQty(parseNum(body.querySelector("#sq").value)));   // ручной ввод: отрицательное/мусор → 0 (нет смысла в минусовом остатке)
  const unit = body.querySelector("#su").value;
  const _smRaw = body.querySelector("#sm").value.trim(), _smN = parseNum(_smRaw);
  /* Поле стало type=text (у type=number desktop-Chrome вырезал запятую из «0,5»), и браузер больше НЕ
     подчищает мусор сам — раньше «abc» превращалось в value="" и minStock становился "". Повторяем это
     здесь явно: не-числовой ввод → "" (сравнение «низкий запас» выключено), а не 0.
     ЦИФРА ОБЯЗАТЕЛЬНА: фильтр по набору символов пропускал строку из одних разделителей («,,,,», «..»,
     « , . »), а parseNum для них возвращает 0 — получался minStock=0, и бейдж «низкий запас» загорался
     у позиции с нулевым остатком, то есть у любой пустой карточки. Проверка !Number.isFinite(_smN)
     тут была мёртвой: parseNum всегда возвращает число (мусор → 0). */
  const minStock = (_smRaw===""||!/^[0-9 \u00A0.,]+$/.test(_smRaw)||!/\d/.test(_smRaw)) ? "" : _smN;
  const expiry = body.querySelector("#se")?.value || "";
  const note = body.querySelector("#sno").value.trim();
  const category = body.querySelector(".chip.active[data-cat]")?.dataset.cat || "";
  const location = body.querySelector(".chip.active[data-loc]")?.dataset.loc || "";
  let propType=type, propOld=null;
  if(id){
    const it = state.stock.find(s=>s.id===id);
    if(!it){ toast("Позиция изменилась на другом устройстве"); closeSheet(); render(); return; }   // удалена/синкнута, пока форма была открыта → не падаем на Object.assign(undefined)
    const oldName = it.name;
    const _prevQty = Number(it.qty||0), _prevExpiry = it.expiry||"";   // снимки ДО Object.assign
    propType = it.type;
    if(hasBatches(it)){
      /* В режиме партий qty/expiry/location — производные, перезаписывать вручную нельзя. Форма их
         показывает отключёнными (см. openStockEdit), но лист мог быть открыт до обновления версии
         или значения подставит автозаполнение. МОЛЧА ОТБРАСЫВАТЬ НЕЛЬЗЯ: раньше человек стирал дату,
         жал «Сохранить», получал закрытый лист — и ничего не менялось. Место в сравнение не берём:
         у партийной карточки чипов мест в форме нет вовсе, и оно всегда придёт пустым. */
      const ignored = roundQty(qty)!==roundQty(totalQtyOf(it)) || (expiry||"")!==(nearestExpiryOf(it)||"");
      Object.assign(it,{name,unit,minStock,category,note,updatedAt:new Date().toISOString()});
      syncItemFromBatches(it);
      if(ignored) setTimeout(()=>toast("Количество, срок и место берутся из партий — измените их в нужной партии (карандаш в списке партий)"), 60);
    } else {
      Object.assign(it,{name,qty:roundQty(qty),unit,minStock,expiry,location,category,note,updatedAt:new Date().toISOString()});
      // остаток стал нулём вручную — срок и место уходят вместе с ним (см. clearExpiryOnZero).
      // НЕ трогаем, если человек в этом же сохранении задал НОВУЮ дату: это осознанный ввод.
      if((expiry||"")===_prevExpiry && clearExpiryOnZero(it, _prevQty)) setTimeout(()=>toast("Остаток 0 — срок и место очищены"), 60);
      /* ОТКАЧЕНО (было в v206): запись корректирующего списания в журнал при занижении остатка.
         Идея была закрыть «post-pull raise молча возвращает старый остаток», но реализация
         небезопасна принципиально, и адверсарная проверка это показала:
         1) Дельта считалась по ledgerQtyForProduct на ЛОКАЛЬНОМ журнале, а он после cloud pull —
            хвост ≤500 записей НА ВИД. journalLooksIncomplete() возвращает true для ЛЮБОЙ облачной
            базы, то есть проверять было нечего: на «Детрине» (issue>500) старые выдачи срезаны,
            ledger завышен, и правка 80→50 писала в ОБЩИЙ журнал фантомное списание на сотни единиц.
            Это ровно нарушение инварианта «при journalLooksIncomplete не верить ledger».
         2) Вместе с 3-way merge давало ДВОЙНОЕ списание: если второй телефон уже провёл выдачу,
            merged = local + cloud − snap и так занижает qty, а прежний raise это лечил; корректировка
            подгоняла ledger под занижение и лечение отключалось навсегда.
         3) После v207 (единица не обязательна для legacy-записей без unit) смена ед. вместе с qty
            писала фиктивную корректировку в новых единицах (718 «кор» вместо 718 шт).
         Условие корректности — ПОЛНЫЙ журнал локально (пункт Deferred «journal без усечения 500»).
         До этого проблема остаётся открытой в бэклоге: raise по-прежнему может вернуть остаток,
         но это предсказуемо и не портит общий журнал фантомными проводками. */
    }
    logOp("STOCK_EDIT", name);
    if(oldName && oldName!==name) propOld = oldName;   // переименование — распространим
  } else {
    state.stock.push({id:uid(),type,name,qty:roundQty(qty),unit,minStock,expiry,location,category,note,createdAt:new Date().toISOString()});
    logOp("STOCK_ADD", `${name} +${qty} ${unit}`);
  }
  // общий каталог: новое имя / переименование → в остальные базы (qty 0)
  try{ propagateName(propType, name, unit, propOld); }catch(e){ console.warn("propagateName", e); }
  saveState(); closeSheet(); render();
}
function openBatchAdd(id){
  const it = state.stock.find(s=>s.id===id); if(!it) return;
  // в форме партии включаем orphan-локации существующих партий, чтобы не «потерять» их при сохранении
  const LOCS = batchLocs(it);
  openSheet(`
    <div class="space-y-3">
      <div class="font-bold text-xl">Новая партия</div>
      <div class="text-sm opacity-70">«${esc(it.name)}» — партия со своим сроком и местом. Карточка одна, остатки и просрочка считаются по партии.</div>
      <div>
        <div class="text-sm opacity-70 mb-1">Количество (${esc(it.unit||"")})</div>
        <input class="input" id="bq" type="text" inputmode="decimal" value="" autofocus />
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Срок годности${it.type==="product"?"":" (опц.)"}</div>
        <input class="input" id="be" type="date" value="" />
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Место хранения</div>
        <div class="scroll-x flex gap-2">${LOCS.map(l=>`<button class="chip" data-loc="${esc(l)}" data-vh-click="14">${esc(l)}</button>`).join("")}</div>
      </div>
      <input class="input" id="bnote" placeholder="Примечание (опц.)" />
      <div class="flex gap-2 pt-2 sheet-actions">
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="41" data-click-0="${esc(String(id))}">Добавить</button>
      </div>
    </div>
  `);
}
function saveBatch(id){
  if(!ensureCanEdit()) return;
  const body = document.getElementById("sheetBody");
  const it = state.stock.find(s=>s.id===id); if(!it){ closeSheet(); return; }
  const qty = roundQty(parseNum(body.querySelector("#bq").value));
  const expiry = body.querySelector("#be").value || "";
  const location = body.querySelector(".chip.active[data-loc]")?.dataset.loc || "";
  const note = body.querySelector("#bnote")?.value.trim() || "";
  if(!(qty>0)){ toast("Количество должно быть > 0"); return; }
  it.batches = it.batches || [];
  // если у карточки был legacy qty без партий — конвертируем в первую партию
  if(it.batches.length===0 && roundQty(it.qty||0) > 0){
    it.batches.push({
      id: uid(), qty: roundQty(it.qty||0),
      expiry: it.expiry||"", location: it.location||"",
      note: "Перенос исходного остатка", createdAt: it.createdAt||new Date().toISOString()
    });
  }
  const newB = { id:uid(), qty, expiry, location, note, createdAt:new Date().toISOString() };
  it.batches.push(newB);
  syncItemFromBatches(it);
  state.journals = state.journals || emptyJournals();
  state.journals.receipt = state.journals.receipt || [];
  state.journals.receipt.unshift({
    id: uid(), ts: new Date().toISOString(), productId: it.id, productName: it.name,
    qty, unit: it.unit||"", stockType: journalStockType(it),
    batchId: newB.id, batchLocation: location, batchExpiry: expiry,
    note: `Новая партия${expiry?` (срок ${fmtDate(expiry)})`:""}${location?` в «${location}»`:""}`
  });
  logOp("BATCH_ADD", `${it.name} +${fmtQty(qty)} ${it.unit||""}${location?` в «${location}»`:""}${expiry?` до ${fmtDate(expiry)}`:""}`);
  saveState(); closeSheet(); render();
  toast("Партия добавлена");
}
function openBatchEdit(itemId, batchId){
  const it = state.stock.find(s=>s.id===itemId); if(!it) return;
  const b = (it.batches||[]).find(x=>x.id===batchId); if(!b) return;
  const LOCS = batchLocs(it);
  openSheet(`
    <div class="space-y-3">
      <div class="font-bold text-xl">Партия: ${esc(it.name)}</div>
      <div class="text-sm opacity-70">Количество (${fmtQty(b.qty)} ${esc(it.unit||"")}) меняется через ＋/− на карточке. Здесь — срок, место и примечание.</div>
      <div>
        <div class="text-sm opacity-70 mb-1">Срок годности</div>
        <input class="input" id="bee" type="date" value="${esc(b.expiry||"")}" />
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Место хранения</div>
        <div class="scroll-x flex gap-2">${LOCS.map(l=>`<button class="chip ${b.location===l?"active":""}" data-loc="${esc(l)}" data-vh-click="14">${esc(l)}</button>`).join("")}</div>
      </div>
      <input class="input" id="bnote2" placeholder="Примечание (опц.)" value="${esc(b.note||"")}" />
      <div class="flex gap-2 pt-2 sheet-actions">
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="42" data-click-0="${esc(String(itemId))}" data-click-1="${esc(String(batchId))}">Сохранить</button>
      </div>
    </div>
  `);
}
function saveBatchEdit(itemId, batchId){
  if(!ensureCanEdit()) return;
  const body = document.getElementById("sheetBody");
  const it = state.stock.find(s=>s.id===itemId); if(!it){ closeSheet(); return; }
  const b = (it.batches||[]).find(x=>x.id===batchId); if(!b){ closeSheet(); return; }
  b.expiry = body.querySelector("#bee").value || "";
  b.location = body.querySelector(".chip.active[data-loc]")?.dataset.loc || "";
  b.note = body.querySelector("#bnote2")?.value.trim() || "";
  syncItemFromBatches(it);
  logOp("BATCH_EDIT", `${it.name}: партия ${fmtQty(b.qty)} ${it.unit||""}${b.location?` 📍${b.location}`:""}${b.expiry?` ⏰${fmtDate(b.expiry)}`:""}`);
  saveState();
  openStockEdit(itemId); // вернуться в карточку с обновлённым списком партий
  toast("Партия обновлена");
}
async function deleteBatch(itemId, batchId){
  if(!ensureCanEdit()) return;
  const it = state.stock.find(s=>s.id===itemId); if(!it) return;
  const b = (it.batches||[]).find(x=>x.id===batchId); if(!b) return;
  if(!await confirmSheet(`Удалить партию ${fmtQty(b.qty)} ${it.unit||""}${b.location?` (📍 ${b.location})`:""}${b.expiry?` (⏰ ${fmtDate(b.expiry)})`:""}?`,{danger:true,yes:"Удалить"})) return;
  // ссылки it/b сняты ДО await — pull во время подтверждения мог пересоздать объекты склада.
  // Без перерезолва мутация легла бы на «осиротевший» объект, а журнал получил бы ложную пометку «[партия удалена]».
  if(state.stock.find(s=>s.id===itemId)!==it || !(it.batches||[]).some(x=>x.id===batchId)){ toast("Данные обновились — повторите операцию"); render(); return; }
  // помечаем осиротевшие журнальные записи — чтобы editOp по ним выдавал предупреждение
  let orphans = 0;
  for(const k of JOURNAL_KEYS){
    for(const op of (state.journals[k]||[])){
      if(op && op.batchId===batchId){
        op.batchId = ""; orphans++;
        if(!String(op.note||"").includes("[партия удалена]")) op.note = (op.note?op.note+" ":"") + "[партия удалена]";
      }
    }
  }
  it.batches = it.batches.filter(x=>x.id!==batchId);
  finalizeBatchMutation(it);
  logOp("BATCH_DEL", `${it.name}: партия ${fmtQty(b.qty)} ${it.unit||""}${orphans?` (отвязано ${orphans} записей)`:""}`);
  saveState(); render();
  toast("Партия удалена");
}

/* ---------- Перенос на другое место хранения (часть/целиком, по партии со своим сроком) ---------- */
// гарантируем партийную модель: legacy-остаток (qty/expiry/location) превращаем в одну партию.
function ensureBatchModel(it){
  if(hasBatches(it)) return;
  const q = roundQty(it.qty||0);
  it.batches = q>0 ? [{ id:uid(), qty:q, expiry:it.expiry||"", location:it.location||"", note:"", createdAt:it.createdAt||new Date().toISOString() }] : [];
}
// диалог переноса. batchId="" → переносим позицию целиком (legacy/одна партия); иначе конкретную партию со своим сроком.
function openMove(itemId, batchId){
  if(!ensureCanEdit()) return;
  const it = state.stock.find(s=>s.id===itemId);
  if(!it){ toast("Позиция изменилась на другом устройстве"); render(); return; }
  let srcQty, srcExpiry, srcLocation;
  if(batchId){
    const b=(it.batches||[]).find(x=>x.id===batchId);
    if(!b){ toast("Партия изменилась — повторите"); render(); return; }
    srcQty=roundQty(b.qty||0); srcExpiry=b.expiry||""; srcLocation=b.location||"";
  } else {
    srcQty=totalQtyOf(it); srcExpiry=it.expiry||""; srcLocation=it.location||"";
  }
  if(!(srcQty>0)){ toast("Нечего переносить — остаток 0"); return; }
  const LOCS = batchLocs(it).filter(l=>l && l!==srcLocation);   // куда переносим (исключаем текущее место)
  const q = fmtQty(srcQty);
  openSheet(`
    <div class="space-y-3">
      <div class="font-bold text-xl">Перенести на другое место</div>
      <div class="text-sm opacity-70">«${esc(it.name)}»${srcExpiry?` · срок ${fmtDate(srcExpiry)}`:""}${srcLocation?` · из «${esc(srcLocation)}»`:" · место не указано"}. Доступно: ${q} ${esc(it.unit||"")}.</div>
      <div>
        <div class="text-sm opacity-70 mb-1">Сколько перенести (${esc(it.unit||"")})</div>
        <input class="input" id="mvq" type="text" inputmode="decimal" value="${q}" />
        <button class="btn btn-ghost w-full mt-1 text-sm" data-vh-click="43" data-click-0="${esc(String(q))}">Перенести всё (${q})</button>
      </div>
      <div>
        <div class="text-sm opacity-70 mb-1">Куда (место хранения)</div>
        <div class="flex flex-wrap gap-2" id="mvLocs">${LOCS.length?LOCS.map(l=>`<button class="chip" data-loc="${esc(l)}" data-vh-click="14">${esc(l)}</button>`).join(""):'<span class="text-xs opacity-60">Других мест нет — добавьте место в «Места и категории»</span>'}</div>
      </div>
      <div class="flex gap-2 pt-2 sheet-actions">
        <button class="btn btn-ghost flex-1" data-close>Отмена</button>
        <button class="btn btn-primary flex-1" data-vh-click="44" data-click-0="${esc(String(itemId))}" data-click-1="${esc(String(batchId||""))}">Перенести</button>
      </div>
    </div>
  `);
}
function doMove(itemId, batchId){
  if(!ensureCanEdit()) return;
  const body = document.getElementById("sheetBody");
  const it = state.stock.find(s=>s.id===itemId);
  if(!it){ closeSheet(); return; }
  const dest = body.querySelector(".chip.active[data-loc]")?.dataset.loc || "";
  if(!dest){ toast("Выберите место назначения"); return; }
  const amount = roundQty(parseNum(body.querySelector("#mvq").value));
  if(!(amount>0)){ toast("Количество должно быть > 0"); return; }
  // источник и доступное — резолвим БЕЗ конвертации, чтобы при отказе legacy-позиция не стала зря «партийной»
  let srcExpiry, srcLocation, available;
  if(batchId){
    const b0=(it.batches||[]).find(x=>x.id===batchId);
    if(!b0){ toast("Партия изменилась — повторите"); render(); return; }
    srcExpiry=b0.expiry||""; srcLocation=b0.location||""; available=roundQty(b0.qty||0);
  } else {
    srcExpiry=it.expiry||""; srcLocation=it.location||""; available=totalQtyOf(it);
  }
  if(dest===srcLocation){ toast("Это то же место хранения"); return; }
  if(amount>available){ toast(`Доступно только ${fmtQty(available)} ${it.unit||""}`); return; }
  // простую (бес-партийную) позицию целиком — просто меняем место, не плодя «партийность»
  if(!batchId && !hasBatches(it) && amount>=available){
    it.location=dest; it.updatedAt=new Date().toISOString();
    logOp("MOVE", `${it.name}: ${fmtQty(amount)} ${it.unit||""} «${srcLocation||"—"}» → «${dest}»${srcExpiry?` (срок ${fmtDate(srcExpiry)})`:""}`);
    saveState(); closeSheet(); render(); toast(`Перенесено в «${dest}»`); return;
  }
  // частичный перенос или партия → переводим в партийную модель и мутируем (резолв источника заново — ссылки могли устареть от pull во время диалога)
  ensureBatchModel(it);
  const b = batchId ? it.batches.find(x=>x.id===batchId) : it.batches[0];
  if(!b){ toast("Источник изменился — повторите"); render(); return; }
  // списываем с источника
  b.qty = roundQty(b.qty - amount);
  // мерджим в партию назначения с ТЕМ ЖЕ сроком (чтобы не плодить дубли), иначе создаём новую
  let dst = it.batches.find(x=>x!==b && (x.location||"")===dest && (x.expiry||"")===srcExpiry);
  if(dst) dst.qty = roundQty(dst.qty + amount);
  else it.batches.push({ id:uid(), qty:amount, expiry:srcExpiry, location:dest, note:"", createdAt:new Date().toISOString() });
  if(roundQty(b.qty)<=0) it.batches = it.batches.filter(x=>x.id!==b.id);
  finalizeBatchMutation(it);   // пересчёт агрегатов; если партий не осталось — вернёт legacy-вид
  logOp("MOVE", `${it.name}: ${fmtQty(amount)} ${it.unit||""} «${srcLocation||"—"}» → «${dest}»${srcExpiry?` (срок ${fmtDate(srcExpiry)})`:""}`);
  saveState(); closeSheet(); render();
  toast(`Перенесено в «${dest}»`);
}

// сколько записей журнала ссылается на карточку (один проход по всем видам журнала)
function journalOpsForProduct(id){
  let n = 0;
  if(!id || !state.journals) return 0;
  for(const k of JOURNAL_KEYS){
    for(const op of (state.journals[k]||[])) if(op && op.productId===id) n++;
  }
  return n;
}

/* Удаление карточки склада.
   Раньше отсюда КАСКАДОМ вычищались записи журнала: tombJr на каждую найденную, а
   cloudPushNow превращает надгробия в настоящие DELETE в облаке. Но локально лежит лишь
   ХВОСТ журнала (см. journalLooksIncomplete: облачная база, усечение по памяти, кап) —
   то есть у ВСЕЙ бригады удалялась случайная его часть, а остальное возвращалось pull-ом
   уже без карточки. Движения — общая запись бригады, они карточку переживают.
   Связка разорвана: журнал по умолчанию остаётся. Удалить его можно, но только отдельным
   явным выбором и только там, где локальный журнал заведомо полон, — иначе выбор означал бы
   «удалить непредсказуемую часть чужих записей».
   Совместимость: ключи localStorage, формат бэкапа и облачный payload не тронуты. */
async function deleteStock(id){
  if(!ensureCanEdit()) return;
  const before = state.stock.find(s=>s.id===id);
  if(!before) return;
  const name = before.name || "";
  const linked = journalOpsForProduct(id);
  let dropJournal = false;
  if(linked > 0 && !journalLooksIncomplete()){
    const choice = await chooseSheet(
      `Удалить «${name}»?\nЗаписей в журналах: ${linked}`,
      [
        { label:"Удалить только карточку", value:"card", color:"btn-danger" },
        { label:`Удалить и записи журнала (${linked})`, value:"all", color:"btn-warn" },
      ]
    );
    if(!choice) return;
    dropJournal = choice==="all";
  } else {
    const tail = linked
      ? `\nЗаписей в журналах: ${linked} — они останутся: это общий учёт движений бригады.`
      : "";
    if(!await confirmSheet(`Удалить «${name}»?${tail}`,{danger:true,yes:"Удалить"})) return;
  }
  // ссылка снята ДО await — pull или другая вкладка могли удалить позицию, пока висел вопрос
  if(!state.stock.some(s=>s.id===id)){ toast("Позиция уже удалена"); closeSheet(); render(); return; }
  state.stock = state.stock.filter(s=>s.id!==id);
  let removed = 0;
  if(dropJournal && state.journals){
    JOURNAL_KEYS.forEach(k=>{
      if(Array.isArray(state.journals[k])){
        state.journals[k].forEach(op=>{ if(op.productId===id){ tombJr(op.id); removed++; } });   // надгробия — чтобы удалённые записи не воскресли pull-ом
        state.journals[k] = state.journals[k].filter(op=> op.productId!==id);
      }
    });
  }
  logOp("STOCK_DEL", name + (removed?` (и ${removed} в журналах)`:""));
  saveState(); closeSheet(); render();
}

/* ---------- Места хранения: управление ---------- */
function locationUsageCount(type, name){
  let n = 0;
  for(const s of state.stock){
    if(s.type!==type) continue;
    if((s.location||"")===name) n++;
    for(const b of (s.batches||[])) if((b.location||"")===name) n++;
  }
  return n;
}
/* Спросить и проверить имя нового места хранения. Возвращает готовое имя или null (отказ/невалидно).
   Пролог был продублирован дословно в addLocation и addLocChip. */
async function askNewLocationName(type){
  if(!ensureCanEdit()) return null;
  const val = await promptSheet(`Новое место хранения (${typeMeta(type).label})`, "", {title:"Добавить место"});
  if(val===null) return null;
  const name = String(val).trim();
  if(!name){ toast("Пустое название"); return null; }
  if(!validShortName(name)) return null;
  return name;
}
async function addLocation(type){
  const name = await askNewLocationName(type);
  if(name===null) return;
  const list = state.locations[type] || [];
  if(list.includes(name)){ toast("Уже есть"); return; }
  state.locations[type] = [...list, name];
  tombRevive(state.delLoc, type, name);   // снова добавили — снимаем надгробие, если было
  logOp("LOC_ADD", `${type}: «${name}»`);
  saveState(); render();
  toast("Место добавлено");
}
// «＋ Место» прямо в форме позиции: добавляет место под ТЕКУЩУЮ базу и выбирает его, НЕ пересобирая форму
// (иначе терялся бы уже введённый текст). Пустой список — норма: места у каждой базы свои, добавляются здесь.
async function addLocChip(btn, type){
  const name = await askNewLocationName(type);
  if(name===null) return;
  const list = state.locations[type] || [];
  if(!list.includes(name)){ state.locations[type] = [...list, name]; tombRevive(state.delLoc, type, name); logOp("LOC_ADD", `${type}: «${name}»`); saveState(); }
  const row = btn.parentNode; if(!row) return;
  let chip=null; row.querySelectorAll(".chip").forEach(c=>{ if(c.getAttribute("data-loc")===name) chip=c; });
  if(!chip){ chip = document.createElement("button"); chip.type="button"; chip.className="chip"; chip.setAttribute("data-loc", name); chip.setAttribute("onclick", CHIP_PICK); chip.textContent = name; row.insertBefore(chip, btn); }
  row.querySelectorAll(".chip").forEach(x=>x.classList.remove("active"));
  chip.classList.add("active");
}
async function renameLocation(type, oldName){
  if(!ensureCanEdit()) return;
  const val = await promptSheet(`Переименовать «${oldName}»`, oldName, {title:"Переименовать"});
  if(val===null) return;
  const newName = String(val).trim();
  if(!newName || newName===oldName) return;
  if(!validShortName(newName)) return;
  const list = state.locations[type] || [];
  if(list.includes(newName)){ toast("Такое место уже есть"); return; }
  state.locations[type] = list.map(x => x===oldName ? newName : x);
  tombRevive(state.delLoc, type, newName); tombAdd(state.delLoc, type, oldName);   // новое имя живо, старое — в надгробия (распространить переименование)
  // каскад: все карточки нужного типа + их партии + журнальные batchLocation
  let touched = 0;
  for(const s of state.stock){
    if(s.type!==type) continue;
    if((s.location||"")===oldName){ s.location = newName; touched++; }
    for(const b of (s.batches||[])) if((b.location||"")===oldName){ b.location = newName; touched++; }
    if(hasBatches(s)) syncItemFromBatches(s);
  }
  for(const k of JOURNAL_KEYS){
    for(const op of (state.journals[k]||[])){
      if(op && op.batchLocation===oldName){ op.batchLocation = newName; touched++; }
    }
  }
  logOp("LOC_RENAME", `${type}: «${oldName}» → «${newName}» (${touched} связей)`);
  saveState(); render();
  toast(`Переименовано (${touched} ссылок)`);
}
async function deleteLocation(type, name){
  if(!ensureCanEdit()) return;
  const cnt = locationUsageCount(type, name);
  if(cnt>0){
    const ok = await confirmSheet(
      `«${name}» используется в ${cnt} позициях/партиях. Удалить место и очистить ссылки (location станет пустым)?`,
      {danger:true,yes:"Удалить и очистить"}
    );
    if(!ok) return;
    for(const s of state.stock){
      if(s.type!==type) continue;
      if((s.location||"")===name) s.location = "";
      for(const b of (s.batches||[])) if((b.location||"")===name) b.location = "";
      if(hasBatches(s)) syncItemFromBatches(s);
    }
  } else {
    if(!await confirmSheet(`Удалить место «${name}»?`,{danger:true,yes:"Удалить"})) return;
  }
  state.locations[type] = (state.locations[type]||[]).filter(x=>x!==name);
  tombAdd(state.delLoc, type, name);   // надгробие → удаление распространится на устройства, union не вернёт обратно
  logOp("LOC_DEL", `${type}: «${name}» (${cnt} связей очищено)`);
  saveState(); render();
  toast("Место удалено");
}

/* ---------- Места: форма управления ---------- */
let locEditType = "product"; // sticky tab между перерисовками
function openLocationsEdit(){
  const type = locEditType;
  const list = getLocations(type);
  openSheet(`
    <div class="font-bold text-xl mb-3">${ico("pin",20)} Места хранения</div>
    <div class="flex gap-2 mb-3" id="locTabs">
      ${visibleStockTypes().map(t=>`<button class="chip ${type===t.key?'active':''}" data-loctab="${t.key}">${ico(t.icon,15)} ${t.label}</button>`).join("")}
    </div>
    <div class="space-y-1 max-h-72 overflow-y-auto" id="locList">
      ${list.length===0
        ? `<div class="text-sm opacity-60">Пусто. Добавьте первое место ниже.</div>`
        : list.map(name=>{
          const used = locationUsageCount(type, name);
          return `<div class="flex items-center gap-2 text-sm py-1 border-b border-gray-800" data-locname="${esc(name)}">
            <span class="flex-1 min-w-0 truncate">${esc(name)}</span>
            ${used?`<span class="badge badge-gray">${used}</span>`:`<span class="opacity-40 text-xs">не используется</span>`}
            <button class="btn btn-ghost text-xs" data-locact="rename" aria-label="Переименовать место хранения" title="Переименовать">${ico("edit")}</button>
            <button class="btn btn-ghost text-xs" data-locact="delete" aria-label="Удалить место хранения" title="Удалить">${ico("trash")}</button>
          </div>`;
        }).join("")}
    </div>
    <div class="flex gap-2 pt-3">
      <button class="btn btn-primary flex-1" id="locAddBtn">${ico("plus",18)} Добавить место</button>
      <button class="btn btn-ghost" data-close>Закрыть</button>
    </div>
  `);
  // делегирование событий — никаких inline-onclick с пользовательскими строками (защита от XSS)
  const body = document.getElementById("sheetBody");
  body.querySelector("#locTabs").addEventListener("click", e=>{
    const tab = e.target.closest("[data-loctab]"); if(!tab) return;
    locEditType = tab.dataset.loctab; openLocationsEdit();
  });
  body.querySelector("#locAddBtn").addEventListener("click", async ()=>{
    await addLocation(locEditType); openLocationsEdit();
  });
  body.querySelector("#locList").addEventListener("click", async e=>{
    const btn = e.target.closest("[data-locact]"); if(!btn) return;
    const row = btn.closest("[data-locname]"); if(!row) return;
    const name = row.dataset.locname;
    if(btn.dataset.locact==="rename") await renameLocation(locEditType, name);
    else if(btn.dataset.locact==="delete") await deleteLocation(locEditType, name);
    openLocationsEdit();
  });
}

/* ---------- Категории: управление ---------- */
function openCategoriesEdit(){
  const renderList = (type) => (state.categories[type]||[]).map(c=>{
    const cnt = state.stock.filter(s=>s.type===type && s.category===c).length;
    return `<div class="card flex items-center gap-2">
      <div class="flex-1 min-w-0">
        <div class="font-semibold truncate">${esc(c)}</div>
        <div class="text-xs opacity-70">${cnt} поз.</div>
      </div>
      <button class="btn btn-ghost" data-cat-action="rename" data-cat-type="${type}" data-cat-name="${esc(c)}" aria-label="Переименовать категорию" title="Переименовать">${ico("edit")}</button>
      <button class="btn btn-danger" data-cat-action="delete" data-cat-type="${type}" data-cat-name="${esc(c)}" aria-label="Удалить категорию" title="Удалить">${ico("trash")}</button>
    </div>`;
  }).join("") || `<div class="text-sm opacity-70">Нет категорий</div>`;

  openSheet(`
    <div class="font-bold text-xl mb-3">Категории</div>
    <div class="space-y-3">
      ${visibleStockTypes().map((t,i)=>`
        ${i>0?'<div class="divider"></div>':''}
        <div>
          <div class="text-sm opacity-70 mb-1">${ico(t.icon,15)} ${t.short} (${(state.categories[t.key]||[]).length})</div>
          <div class="space-y-2">${renderList(t.key)}</div>
          <div class="flex gap-2 mt-2">
            <input class="input" id="catNew_${t.key}" placeholder="Новая категория (${t.label.toLowerCase()})" />
            <button class="btn btn-primary" data-vh-click="45" data-click-0="${esc(String(t.key))}" aria-label="Добавить категорию" title="Добавить категорию">＋</button>
          </div>
        </div>`).join("")}
      <div class="flex gap-2 pt-2 sheet-actions">
        <button class="btn btn-ghost flex-1" data-close>Готово</button>
      </div>
    </div>
  `);
}
function addCategory(type){
  if(!ensureCanEdit()) return;
  const inp = document.getElementById(`catNew_${type}`);
  if(!inp) return;
  const v = inp.value.trim(); if(!v) return;
  if(!validShortName(v)) return;
  if(state.categories[type].includes(v)){ toast("Уже есть"); return; }
  state.categories[type].push(v);
  tombRevive(state.delCat, type, v);   // снова добавили категорию — снимаем надгробие
  saveState(); openCategoriesEdit(); render();
}
async function renameCategory(type, oldName){
  if(!ensureCanEdit()) return;
  const next = await promptSheet("Новое название:", oldName, {title:"Переименовать категорию"});
  if(next===null) return;
  const nextT = (next||"").trim(); if(!nextT || nextT===oldName) return;
  const arr = state.categories[type];
  const i = arr.indexOf(oldName); if(i<0) return;
  if(arr.includes(nextT) && nextT!==oldName){ toast("Уже есть"); return; }
  arr[i] = nextT;
  tombRevive(state.delCat, type, nextT); tombAdd(state.delCat, type, oldName);   // распространить переименование категории
  state.stock.forEach(s=>{ if(s.type===type && s.category===oldName) s.category=nextT; });
  logOp("CAT_RENAME", `${oldName} → ${nextT}`);
  saveState(); openCategoriesEdit(); render();
}
async function deleteCategory(type, name){
  if(!ensureCanEdit()) return;
  const cnt = state.stock.filter(s=>s.type===type && s.category===name).length;
  const msg = cnt>0
    ? `В категории «${name}» ${cnt} позиций. Перенести в «Прочее» и удалить?`
    : `Удалить пустую категорию «${name}»?`;
  if(!await confirmSheet(msg,{danger:true,yes:"Удалить"})) return;
  state.categories[type] = state.categories[type].filter(c=>c!==name);
  tombAdd(state.delCat, type, name);   // надгробие → удаление категории распространится, union не вернёт
  const fallback = type==="product" ? "Прочие продукты" : "Прочее";  // household/tool → «Прочее»
  if(!state.categories[type].includes(fallback)){ state.categories[type].push(fallback); tombRevive(state.delCat, type, fallback); }
  state.stock.forEach(s=>{ if(s.type===type && s.category===name) s.category=fallback; });
  if(stockCat===name) stockCat="";
  logOp("CAT_DEL", name);
  saveState(); openCategoriesEdit(); render();
}

/* ---------- Kitchen ---------- */
function renderKitchen(){
  ensureChecklist();
  // роль без права правки видит чек-лист, но не может его менять — иначе галочка «щёлкала» и тут же
  // откатывалась отказом, а это читается как поломка, а не как отсутствие прав
  const _chkRO = !canEditStock();
  const v = document.querySelector('[data-view="kitchen"]');
  const products = state.stock.filter(s=>s.type==="product");
  const sorted = sortedStock(products).filter(p=>{
    const st = stockStatus(p); return st.color==="red"||st.color==="yellow";
  });

  v.innerHTML = cleanView(`
    <div class="card">
      <div class="font-bold mb-2">Продукты под контроль</div>
      ${sorted.length?`<div class="space-y-2">${sorted.map(stockRow).join("")}</div>`
        :`<div class="opacity-70 text-sm">${ico("checkCircle",16)} Всё в порядке</div>`}
    </div>

    ${isRestrictedUser()?"":`<div class="card">
      <div class="flex items-center justify-between mb-2">
        <div class="font-bold">Чек-лист кухни</div>
        ${_chkRO?"":`<button class="btn btn-ghost" data-vh-click="46">Сбросить</button>`}
      </div>
      ${_chkRO?`<div class="text-xs opacity-70 mb-2">Только просмотр — отмечать пункты может тот, у кого есть право на правку.</div>`:""}
      <div class="space-y-2">
        ${state.checklists.kitchen.map(c=>`
          <label class="card flex items-center gap-3 ${_chkRO?"opacity-70":"tap"}">
            <input type="checkbox" class="w-6 h-6" ${c.done?"checked":""} ${_chkRO?"disabled":""} data-vh-change="47" data-change-0="${esc(String(c.id))}">
            <span class="flex-1 ${c.done?"line-through opacity-60":""}">${esc(c.text)}</span>
            ${_chkRO?"":`<button class="btn btn-ghost px-2 py-1" data-vh-click="48" data-click-0="${esc(String(c.id))}" aria-label="Удалить пункт">${ico("trash")}</button>`}
          </label>`).join("")}
      </div>
      ${_chkRO?"":`<div class="flex gap-2 mt-2">
        <input class="input" id="ckNew" placeholder="Новый пункт..." />
        <button class="btn btn-primary" data-vh-click="49" aria-label="Добавить пункт" title="Добавить пункт">＋</button>
      </div>`}
    </div>`}
  `);
}
function ensureChecklist(){
  if(!state.checklists || typeof state.checklists!=="object") state.checklists = { kitchen: [] };
  if(!Array.isArray(state.checklists.kitchen)) state.checklists.kitchen = [];
  for(const c of state.checklists.kitchen){ if(c && typeof c==="object") c.id = safeId(c.id); }
}
/* Чек-лист кухни правит state и уходит в общий бэкап базы, поэтому запирается тем же ensureCanEdit,
   что и склад. ВАЖНАЯ ОГОВОРКА, чтобы не выдавать желаемое за действительное: у чек-листа НЕТ
   серверной стороны — он не входит в блоб настроек базы (push шлёт только locations/categories и
   надгробия) и не синхронизируется вовсе. Значит, здесь клиентская проверка — единственная, и
   защищает она не общие данные бригады, а совпадение поведения с интерфейсом: ниже, в renderKitchen,
   роль без прав видит чек-лист только для чтения, и вызов из консоли теперь ведёт себя так же. */
function toggleCheck(id, done){
  if(!ensureCanEdit()){ render(); return; }   // render — вернуть галочке фактическое состояние, если её уже перещёлкнул браузер
  ensureChecklist();
  const c = state.checklists.kitchen.find(x=>x.id===id); if(!c) return;
  c.done = done; saveState();
}
function addCheck(){
  if(!ensureCanEdit()) return;
  ensureChecklist();
  const inp = document.getElementById("ckNew");
  const t = inp.value.trim(); if(!t) return;
  state.checklists.kitchen.push({id:uid(),text:t,done:false});
  saveState(); render();
}
function removeCheck(id){
  if(!ensureCanEdit()) return;
  ensureChecklist();
  state.checklists.kitchen = state.checklists.kitchen.filter(x=>x.id!==id);
  saveState(); render();
}
function resetChecklist(){
  if(!ensureCanEdit()) return;
  ensureChecklist();
  state.checklists.kitchen.forEach(c=>c.done=false);
  saveState(); render();
}

/* ---------- More ---------- */
// цвет статус-точки облака: зелёный=синхронизировано, янтарь=ждёт выгрузки, серый=офлайн/не подключено
function cloudStatusColor(){
  if(!activeCloudId()) return "#8a8a82";
  if(!cloudOnline()) return "#b45309";
  try{ if(localStorage.getItem(cloudDirtyKey(activeCloudId()))) return "#b45309"; }catch(_){}
  return cloud.ready ? "#15803d" : "#8a8a82";
}
function renderMore(){
  const v = document.querySelector('[data-view="more"]');
  const restricted = isRestrictedUser();
  const baseLocked = roleBaseLocked();
  const nBases = visibleProfiles().length;
  const isOwner = !!(cloud.profile && cloud.profile.is_admin);
  const bn = activeProfileName()||"База";
  const ch = '<span class="sr-ch">›</span>';
  const row = (title, action, opts) => { opts=opts||{}; return `<button class="set-row ${opts.cls||''}" data-vh-click="${action}">
      <span class="sr-t"><div>${esc(title)}</div>${opts.sub?`<div class="sr-sub">${esc(opts.sub)}</div>`:''}</span>
      ${opts.val?`<span class="sr-v">${esc(opts.val)}</span>`:''}${opts.right||ch}</button>`; };
  const group = (head, rows) => rows.length ? `<div class="set-group"><div class="set-head">${esc(head)}</div><div class="set-list">${rows.join("")}</div></div>` : "";

  const acc = [];
  if(!baseLocked && nBases>1) acc.push(row("Сменить базу",75,{val:String(nBases)}));
  acc.push(row("Синхронизация с облаком",76,{ right:`<span class="set-dot" style="background:${cloudStatusColor()}"></span>${ch}` }));
  // Второй вход в уведомления (первый — колокольчик в шапке). Настройки всплывашек живут
  // внутри самого раздела, и человек, который пошёл искать их в «Ещё», должен найти дорогу.
  { const _nu = notifUnread(); acc.push(row("Уведомления",77,{ val: _nu ? String(_nu) : "" })); }

  const data = [];
  if(canReconcileStock()){
    // на облачной базе (журнал заведомо неполный) остаётся ровно одно действие — склейка дублей;
    // называем строку по делу, чтобы человек не искал в ней исправление остатков
    const _jrInc = journalLooksIncomplete();
    data.push(_jrInc
      ? row("Объединить дубли склада",84,{ sub:"одинаковые карточки: имя + единица" })
      : row("Сверка склада по журналу",84,{ sub:"дубли и пропущенные поступления" }));
  }
  if(canEditStock()){
    data.push(row("Места хранения",85));
    data.push(row("Категории",86));
  }
  /* Обе строки ведут в ОДИН раздел «Файлы» — к своей группе внутри него. Названия оставлены
     прежними намеренно: владелец ищет глазами «Резервная копия», и переименовать её в «Файлы»
     значит отобрать у него привычный путь. Двух разных мест с одним смыслом при этом нет:
     прежние листы больше не открываются, openExportSheet/openBackupSheet — переходники сюда же. */
  data.push(row("Экспорт в Excel",87,{ sub:"выгрузить склад и историю в файл" }));
  data.push(row("Резервная копия",88,{ sub:"сохранить базу целиком и восстановить" }));
  if(canEditStock()) data.push(row("Загрузка накладной из Excel",89,{ sub:"приход по файлу вместо ручного ввода" }));
  if(profiles.list.length>1 && !restricted && isOwner) data.push(row("Общий каталог баз",90));
  data.push(row("Журнал операций",91));

  data.push(row("Память демо",92,{ sub:"сколько занимают базы" }));

  const about = [
    row("Проверить обновление",93,{ sub:"сборка "+APP_BUILD }),
    row("О программе",94),
    row("Памятка смены",95),
    row("Конфиденциальность",96),
    row("Условия использования",97),
    activeCloudId() ? row("Обновить базу из облака",98) : row("Сбросить все данные",98,{cls:"danger"}),
  ];

  v.innerHTML = cleanView(`
    <div class="prof-hd">
      <div class="prof-av">${esc((bn.trim()[0]||"Б").toUpperCase())}</div>
      <div style="min-width:0"><div class="font-bold text-lg truncate">${esc(bn)}</div>
      <div class="text-xs opacity-70">${baseLocked?"Ваша база":`Баз на устройстве: ${nBases}`}</div></div>
    </div>
    ${group("Аккаунт и база", acc)}
    ${group("Данные", data)}
    <div class="set-group"><div class="set-head">Внешний вид</div>
      <div class="grid grid-cols-3 gap-2">
        <button class="btn ${state.theme==="light"?"btn-primary":"btn-ghost"}" data-vh-click="50">Светлая</button>
        <button class="btn ${state.theme==="dark"?"btn-primary":"btn-ghost"}" data-vh-click="51">Тёмная</button>
        <button class="btn ${state.theme==="system"?"btn-primary":"btn-ghost"}" data-vh-click="52">Системная</button>
      </div>
    </div>
    ${group("О программе", about)}
    <div class="text-center opacity-50 text-xs py-4">${APP_IS_BETA ? `ВахтаХоз БЕТА · сборка ${APP_BUILD} · тестовый канал` : `ВахтаХоз · демо · сборка ${APP_BUILD}`}</div>
  `);
}

/* ---------- Экран «Ещё»: шиты разделов и официальные страницы ---------- */
function openCloudSheet(){ try{ openSheet(`<div class="font-bold text-xl mb-3">Облако и синхронизация</div>${(typeof cloudCardHtml==="function")?cloudCardHtml():""}`); }catch(_){ toast("Недоступно"); } }
/* ---------- Раздел «Файлы»: всё, что приходит файлом и уходит файлом ----------
   БЫЛО ТРИ РАЗНЫХ МЕСТА, и главное из них пряталось. «Импорт накладной» жил ВНУТРИ режима
   «Поступление» на «Складе»: переключи режим, промотай список вниз, нажми «Импорт поступления
   из Excel» — и только там, уже внутри листа, «Скачать шаблон .xlsx». Кто не знал, что импорт
   вообще существует, тот его не находил. «Экспорт в Excel» и «Резервная копия» были двумя
   отдельными листами в «Ещё», и связь между ними («и то и другое — работа с файлами») нигде
   не была видна. Теперь один экран, сгруппированный по смыслу: загрузить → выгрузить → копия.

   ОПЕРАЦИИ НЕ ПЕРЕПИСАНЫ. Экран зовёт ровно те же функции, что и прежние входы:
   downloadReceiptTemplate / importReceiptsExcel / exportXlsx / exportCsv / exportXlsxFiltered /
   exportData / exportAllProfiles / importData. Это новый вход, а не новая реализация.

   ПРАВА повторены с прежних входов один в один, ничего не ослаблено и не ужесточено:
     • группа «Загрузить из файла» рисуется при canEditStock() — это гейт openReceiptImportSheet
       (ensureCanEdit); сам importReceiptsExcel зовёт ensureCanEdit ещё раз, и это остаётся;
     • «Сохранить ВСЕ базы» — при !isRestrictedUser(), как в прежнем openBackupSheet;
     • «Восстановить из файла» показываем всем, как и было: кто что может, решает разбор внутри
       importData (isRestrictedUser для файла «все базы»; ensureCanEdit + canImportToBase для
       файла базы), и решает он там же и так же;
     • выгрузка не гейтится вовсе — как и в прежнем openExportSheet.
   Поэтому у роли без прав экран не пустой: она видит выгрузку и копию, а импорт просто не
   нарисован — заглушки «недоступно» на весь экран здесь нет намеренно.

   ВХОДЫ. Прежний «Импорт поступления из Excel» на «Складе» остался как был (владелец к нему
   привык). Строки в «Ещё» и кнопка в «Памяти телефона» больше не открывают старые листы, а
   ведут сюда — иначе получилось бы два разных места с одним смыслом. Сами openExportSheet /
   openBackupSheet оставлены переходниками: они экспортированы в window и вызываются из
   разметки, и тихо убрать их значит оставить в сборке мёртвые onclick. */
let _filesBack = "more";     // куда вернёт «‹»: откуда пришли, а не всегда на дашборд
let _filesAnchor = null;     // к какой группе подкрутить ПОСЛЕ отрисовки; расходуется один раз
/* anchor — "Import" | "Export" | "Backup" (кусок id группы) либо ничего (тогда наверх).
   Расходуется однократно: render() зовут и пул из облака, и сам импорт по завершении, и
   прокручивать экран под рукой у человека на каждый такой вызов нельзя. */
function openFiles(anchor){
  if(gateOpen()) return;
  if(currentView!=="files") _filesBack = currentView;
  _filesAnchor = anchor || "Top";
  nav("files");
}
function closeFiles(){ nav(_filesBack||"more"); }
/* Переходники со старых имён. Прежние листы удалены, но имена остались в window и в разметке
   («Память демо» → «Резервная копия»). Ведут туда же, куда строки в «Ещё». */
function openExportSheet(){ openFiles("Export"); }
function openBackupSheet(){ openFiles("Backup"); }

function renderFiles(){
  const v = document.querySelector('[data-view="files"]'); if(!v) return;
  const canEdit    = canEditStock();
  const restricted = isRestrictedUser();
  const canImp     = canImportToBase();
  const cloudBase  = !!activeCloudId();
  const mb = Math.round(IMP_MAX_BYTES/1024/1024);
  const grp = (id, head, body) => `<div class="set-group" id="filesGrp${id}"><div class="set-head">${esc(head)}</div><div class="card space-y-2">${body}</div></div>`;

  /* 1. ЗАГРУЗИТЬ. Тут же и бланк, и выбор файла: раньше бланк лежал внутри листа, который сам
     ещё надо было найти, — то есть чтобы скачать бланк, надо было уже знать про импорт. */
  const gImport = !canEdit ? "" : grp("Import", "Загрузить из файла", `
    <div class="text-sm opacity-80">Приход по накладной или по счёту от поставщика — Excel вместо ручного ввода. Приложение прочитает файл, покажет списком, что нашло, и спросит подтверждение.</div>
    <div class="text-sm"><b>Принятое ДОБАВИТСЯ к остаткам на складе.</b> Ничего не заменяется и не пропадает.</div>
    <button class="btn btn-ghost w-full" data-vh-click="26">${ico("inbox",18)} Скачать бланк .xlsx</button>
    <div class="text-xs opacity-70">Пустой файл Excel: заполните его на компьютере и вернитесь сюда. Столбцы: Наименование · Количество · Ед. изм. · Категория · Срок · Место · Примечание · Дата.</div>
    <label class="btn btn-primary w-full">${ico("outbox",18)} Выбрать файл<input type="file" multiple accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="hidden" data-vh-change="27"></label>
    <div id="impReceiptOut" class="text-sm whitespace-pre-line opacity-80"></div>
    <div class="text-xs opacity-70">Файл поставщика (УПД, счёт-фактура) подойдёт как есть, переделывать не нужно: наименование, количество, единицу и дату приложение возьмёт само. Можно выбрать сразу несколько файлов — до ${IMP_MAX_FILES}, всего до ${IMP_MAX_ROWS} строк, каждый до ${mb} МБ.</div>`);

  /* 2. ВЫГРУЗИТЬ. Прежний openExportSheet: те же три действия и тот же порядок. */
  const gExport = grp("Export", "Выгрузить в файл", `
    <div class="text-sm opacity-80">Файл сохранится на телефон: отправьте его в контору, откройте на компьютере или распечатайте. Интернет не нужен.</div>
    <button class="btn btn-success w-full" data-vh-click="53">${ico("chart",18)} Скачать всё — Excel</button>
    <div class="text-xs opacity-70">Один файл .xlsx: остатки склада и четыре журнала — поступление, выдача, списание, заказы. Каждый на своём листе.</div>
    <button class="btn btn-ghost w-full" data-vh-click="54">Только склад — .csv</button>
    <button class="btn btn-ghost w-full" data-vh-click="55">Часть склада — Excel…</button>
    <div class="text-xs opacity-70">«Часть» — срез по месту хранения, категории, сроку годности и наличию: например, только просроченное на складе А.</div>`);

  /* 3. КОПИЯ. Прежний openBackupSheet целиком, вместе с восстановлением и обеими подсказками
     про общую базу; текст переписан на человеческий, состав и права — прежние. */
  const gBackup = grp("Backup", "Резервная копия", `
    <div class="text-sm opacity-80">На случай, если телефон потеряют, разобьют или сбросят. Файл .json открывать не нужно — он только для восстановления. Делайте копию регулярно.</div>
    <button class="btn btn-primary w-full" data-vh-click="56">${ico("inbox",18)} Сохранить эту базу</button>
    ${restricted?"":`<button class="btn btn-success w-full" data-vh-click="57">${ico("box",18)} Сохранить ВСЕ базы</button>`}
    <div class="text-xs opacity-70">${restricted
      ? "Сохраняется ваша база — склад и вся история движений."
      : "«Эту базу» — только ту, что открыта сейчас. «Все базы» — один файл со всеми базами телефона: это главная страховка, с него восстанавливается всё."}</div>
    <label class="btn btn-ghost w-full">Восстановить из файла<input type="file" accept="application/json" class="hidden" data-vh-change="58"></label>
    <div class="text-xs opacity-70">${restricted
      ? "Приложение проверит файл и спросит подтверждение, прежде чем что-то менять."
      : "Подходит любой из этих двух файлов — приложение само разберётся, какой из них дали, и спросит подтверждение."}</div>
    ${cloudBase?`<div class="text-xs opacity-70">${canImp
      ? "База общая: то, что вы зальёте из файла, увидит вся бригада. Файл «все базы» остаётся на этом телефоне и в облако не уходит."
      : "Восстановить базу из файла в общую базу может начальник участка и выше — чтобы чужой файл не переписал работу бригады. Файл «все базы» на этом телефоне восстановить можно: в облако он не уходит."}</div>`:""}`);

  v.innerHTML = cleanView(`
    <div class="flex items-center gap-2">
      <!-- min-width:44 — тап-цель. Высоту 52 даёт .btn, а ширину задаёт содержимое: у одного
           знака «‹» с полями 12+12 выходило 30px, и попасть по кнопке большим пальцем в рукавице
           нельзя. Тот же промах есть у кнопки «Назад» в «Уведомлениях» (см. отчёт). -->
      <button class="btn btn-ghost" style="padding:8px 12px;min-width:44px;flex:0 0 auto" data-vh-click="59" aria-label="Назад">‹</button>
      <div class="font-bold text-xl" style="flex:1;min-width:0">Файлы</div>
    </div>
    <div class="text-sm opacity-70">Здесь всё, что приходит файлом и уходит файлом.</div>
    ${gImport}${gExport}${gBackup}`);

  /* Подкрутка к нужной группе — только когда пришли по строке, которая её и обещала («Резервная
     копия» лежит ниже сгиба на 320px, и человек, нажавший её, должен увидеть именно её).
     Группы может не быть (у роли без прав нет импорта) — тогда просто наверх. */
  if(_filesAnchor){
    const a = _filesAnchor; _filesAnchor = null;
    requestAnimationFrame(()=>{
      try{
        const el = a==="Top" ? null : document.getElementById("filesGrp"+a);
        if(el) el.scrollIntoView({ block:"start" }); else scrollTo(0,0);
      }catch(_){}
    });
  }
}
function openJournalSheet(){ const _log=(typeof visibleLog==="function")?visibleLog():[]; openSheet(`
  <div class="font-bold text-xl mb-3">Журнал операций</div>
  ${_log.length?`<div class="space-y-1" style="max-height:60vh;overflow-y:auto;padding-right:4px">${_log.slice(0,200).map(l=>`
    <div class="text-sm flex justify-between gap-2 py-1 border-b border-white/5">
      <span>${esc(l.action)} — ${esc(l.detail||"")}</span>
      <span class="opacity-60 shrink-0">${new Date(l.ts).toLocaleString("ru-RU",{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit"})}</span>
    </div>`).join("")}</div>
    <button class="btn btn-ghost w-full mt-3" data-vh-click="60">Очистить журнал</button>`
    :`<div class="opacity-70 text-sm">Пока пусто.</div>`}`); }
/* Сколько места занято на телефоне. Причина появления: у человека на вахте не переключалась база,
   и понять «почему» было нечем — сообщение про память есть, а цифр нет. Считаем по ключам:
   активная база (STORE_KEY), снимки остальных (slotKey), задачи и служебные ключи. */
/* РАЗБИВКА «служебных данных». Раньше это была одна строка с числом — на телефоне владельца
   она показывала 2.3 МБ из 5.5 занятых, и по ней нельзя было понять ни что это, ни что с этим
   делать. Считаем по группам, потому что группы ведут себя по-разному: снимки синхронизации
   восстанавливаются сами, «остатки удалённых баз» не восстанавливаются никогда и никому не
   видны, а сессия весит десятки байт и трогать её бессмысленно. */
function _knownCids(){
  const s = new Set();
  for(const p of profiles.list){ if(p.cloudId) s.add(p.cloudId); if(p.fromCloudId) s.add(p.fromCloudId); }
  return s;
}
function storageReport(){
  const out = { bases:[], groups:{sync:0,tasks:0,session:0,other:0}, junk:{slots:0,sync:0,dupe:0,keys:[]},
                service:0, total:0, live:0 };
  let keys=[]; try{ keys=Object.keys(localStorage); }catch(_){ return out; }
  const sizeOf = k => { try{ const v=localStorage.getItem(k); return v? (k.length+v.length)*2 : 0; }catch(_){ return 0; } };  // UTF-16: 2 байта на символ
  const slotIds = new Set(profiles.list.map(p=>p.id));
  const cids = _knownCids();
  const SIG = NS+"vahtahoz_sig_", DIRTY = NS+"vahtahoz_dirty_", SLOT = STORE_KEY+"::";
  const TASKS_SET = new Set([TASKS_KEY, TASKS_DIRTY, TASKS_OWNER]);
  const SESS_SET  = new Set([NS+"vahtahoz_sess", NS+"vahtahoz_auth", GATES_KEY,
                             NS+"vahtahoz_cloud_owner", NS+"vahtahoz_onboarded"]);
  for(const k of keys){
    const b = sizeOf(k); out.total += b;
    if(k===STORE_KEY) continue;                                  // активная база — отдельной строкой ниже
    if(k.startsWith(SLOT)){
      // Слот базы, которой нет в списке: открыть её нечем, выгрузить нечем — она недостижима.
      if(!slotIds.has(k.slice(SLOT.length))){ out.junk.slots += b; out.junk.keys.push(k); }
      continue;                                                  // свои слоты посчитаны как базы
    }
    if(k.startsWith(SIG) || k.startsWith(DIRTY)){
      const isSig = k.startsWith(SIG);
      const rest = isSig ? k.slice(SIG.length) : k.slice(DIRTY.length);
      const kind = isSig ? rest.slice(0, rest.indexOf("_")) : "";
      const cid  = isSig ? rest.slice(rest.indexOf("_")+1) : rest;
      if(kind==="tasks"){ out.groups.tasks += b; continue; }      // подписи задач — к задачам
      if(!cids.has(cid)){ out.junk.sync += b; out.junk.keys.push(k); continue; }
      if(_dupeAllowedKey(cid, kind)){ out.junk.dupe += b; out.junk.keys.push(k); continue; }
      out.groups.sync += b; continue;
    }
    if(TASKS_SET.has(k)){ out.groups.tasks += b; continue; }
    if(SESS_SET.has(k)){ out.groups.session += b; continue; }
    out.groups.other += b;                                       // список баз, флаги, всё прочее
  }
  out.live = sizeOf(STORE_KEY);
  for(const p of profiles.list){
    const isActive = p.id===profiles.activeId;
    out.bases.push({ name:p.name||"без имени", active:isActive, bytes: isActive ? out.live : sizeOf(slotKey(p.id)) });
  }
  out.service = out.groups.sync+out.groups.tasks+out.groups.session+out.groups.other
              + out.junk.slots+out.junk.sync+out.junk.dupe;
  return out;
}
// allowed-снимок, побайтово равный основному (наследство сборок до v245, см. saveAllowedSig).
// Читается только ограниченной по типам ролью, и там его отсутствие — штатное состояние.
function _dupeAllowedKey(cid, kind){
  const base = kind==="stockAllowed" ? "stock" : kind==="jrAllowed" ? "jr" : null;
  if(!base) return false;
  try{
    const a = localStorage.getItem(`${NS}vahtahoz_sig_${kind}_${cid}`);
    return !!a && a === localStorage.getItem(`${NS}vahtahoz_sig_${base}_${cid}`);
  }catch(_){ return false; }
}
function fmtBytes(n){ return n>=1048576 ? (n/1048576).toFixed(1)+" МБ" : Math.round(n/1024)+" КБ"; }
function openStorageSheet(){
  const r = storageReport();
  // Телефоны дают около 5 МБ на сайт — это не наш выбор, а ограничение браузера, поэтому и порог такой.
  const LIMIT = 5*1024*1024;
  const pct = Math.min(100, Math.round(r.total/LIMIT*100));
  const free = r.junk.slots + r.junk.sync + r.junk.dupe;
  // Строки внутри «служебных»: показываем только заметные (от 20 КБ) — иначе список из десятка
  // строк по 40 байт прячет ту единственную, из-за которой на телефоне кончилось место.
  const svc = [
    ["Снимки синхронизации", r.groups.sync, "нужны, чтобы в облако уходило только изменённое"],
    ["Задачи и расписание",  r.groups.tasks, ""],
    ["Вход и настройки",     r.groups.session + r.groups.other, ""],
    ["Остатки удалённых баз", r.junk.slots, "недоступны из приложения — можно удалить"],
    ["Лишние служебные снимки", r.junk.sync + r.junk.dupe, "восстановятся при синхронизации"],
  ].filter(x=>x[1] >= 20*1024).map(x=>`
    <div class="flex items-start justify-between py-1 pl-3 text-sm opacity-60">
      <div class="truncate">· ${x[0]}${x[2]?`<div class="text-xs opacity-70">${x[2]}</div>`:""}</div>
      <div style="white-space:nowrap">${fmtBytes(x[1])}</div>
    </div>`).join("");
  const rows = r.bases.sort((a,b)=>b.bytes-a.bytes).map(b=>`
    <div class="flex items-center justify-between py-1 border-b border-white/5">
      <div class="truncate">${esc(b.name)}${b.active?' <span class="text-xs opacity-60">(открыта)</span>':""}</div>
      <div class="text-sm opacity-80" style="white-space:nowrap">${fmtBytes(b.bytes)}</div>
    </div>`).join("");
  openSheet(`
    <div class="font-bold text-xl mb-3">Память демо</div>
    <div class="text-sm opacity-70 mb-2">Занято ${fmtBytes(r.total)} из примерно ${fmtBytes(LIMIT)} — это ${pct}%.
      Когда места не хватает, база не переключается и новые записи не сохраняются.</div>
    <div class="mb-3">${rows}
      <div class="flex items-center justify-between py-1 opacity-70 border-t border-white/10 mt-1 pt-2">
        <div>Служебные данные</div><div class="text-sm" style="white-space:nowrap">${fmtBytes(r.service)}</div>
      </div>
      ${svc}
    </div>
    ${free>0?`<div class="text-sm" style="margin-bottom:10px">Можно освободить <b>${fmtBytes(free)}</b> без потери рабочих данных.</div>
      <button class="btn btn-primary w-full mb-2" data-vh-click="62">Освободить ${fmtBytes(free)}</button>`:""}
    ${pct>=80?`<div class="text-sm" style="color:var(--danger);margin-bottom:10px">Места почти нет. Сделайте резервную копию и удалите базы, которые больше не нужны.</div>`:""}
    <div class="grid grid-cols-2 gap-2">
      <button class="btn btn-ghost" data-vh-click="63">Резервная копия</button>
      <button class="btn btn-ghost" data-vh-click="64">Базы на устройстве</button>
    </div>`);
}
/* Уборка. Удаляем ТОЛЬКО то, отсутствие чего доказуемо ничего не стоит:
   — снимки синхронизации баз, которых нет в списке (база удалена, снимки остались);
   — allowed-снимки, побайтово равные основным (см. saveAllowedSig);
   — слоты баз, которых нет в списке: открыть, переключить или выгрузить их нечем,
     они не видны ни в одном экране и не попадают в резервную копию.
   Слоты — единственное здесь, что не восстановится, поэтому про них спрашиваем отдельно
   и называем размер. Рабочие снимки живых баз не трогаем: без них следующая синхронизация
   гонит в облако весь склад и весь журнал — на вахтовом интернете это десятки минут. */
async function freeStorageJunk(){
  const r = storageReport();
  const cache = r.junk.sync + r.junk.dupe;
  if(r.junk.slots > 0){
    const ok = await confirmSheet(
      `Будет удалено ${fmtBytes(r.junk.slots)} остатков баз, которых больше нет в списке на этом телефоне. `+
      `Открыть или выгрузить их приложение не может — они не видны ни на одном экране и не входят в резервную копию. `+
      `Восстановить их после удаления будет нельзя.` +
      (cache ? `\n\nЗаодно уберём ${fmtBytes(cache)} служебных снимков — они восстановятся сами при следующей синхронизации.` : ""),
      { yes:"Удалить", no:"Отмена", title:"Освободить место" });
    if(!ok) return;
  }
  let freed = 0;
  for(const k of r.junk.keys){
    try{ const v = localStorage.getItem(k); localStorage.removeItem(k); freed += v ? (k.length+v.length)*2 : 0; }catch(_){}
  }
  _jrSigCache = null;                       // снимок журнала мог быть среди удалённых
  toast(freed ? `Освобождено ${fmtBytes(freed)}` : "Лишнего не нашлось");
  closeSheet(); openStorageSheet();
}
/* ---------- Excel / CSV экспорт ---------- */
function ensureXlsx(){
  if(window.XLSX) return Promise.resolve(window.XLSX);
  if(window._xlsxLoading) return window._xlsxLoading;
  // XLSX вынесен в отдельный файл, грузится ТОЛЬКО при экспорте Excel — главная страница вдвое легче
  window._xlsxLoading = new Promise((resolve,reject)=>{
    const s=document.createElement("script");
    s.src="xlsx.js?v=6dd1dc67c20e";
    s.onload=()=>{ window._xlsxLoading=null; window.XLSX ? resolve(window.XLSX) : reject(new Error("XLSX не инициализировался")); };
    s.onerror=()=>{ window._xlsxLoading=null; reject(new Error("Не удалось загрузить библиотеку Excel (нужна сеть)")); };
    document.head.appendChild(s);
  });
  return window._xlsxLoading;
}
// защита от инъекции формул в Excel: строковая ячейка, начинающаяся с = + - @ (tab/CR), исполнилась бы
// как формула при открытии файла (тот же риск, что в CSV). Числа хранятся типом "n" — их не трогаем.
// Данные могли прийти из общей облачной базы от другого участника → экранируем перед отдачей файла.
/* Число для ячейки xlsx или пустая строка. Number(undefined) и Number("нет") дают NaN,
   а json_to_sheet кладёт его как {t:"n"} — в sheet1.xml пишется NaN, что не является
   валидным xsd:double: Excel предлагает «восстановить файл», при обратном чтении «NAN».
   Ловилось на позиции без minStock (старый JSON-бэкап или ручная правка файла —
   validateImport это поле не создаёт). В runFilteredXlsx и _acctRow проверка уже была. */
function _xlNum(v){
  if(v===""||v==null) return "";
  let n = Number(v);
  // legacy-значение вроде "2,5" (ручная правка/старый бэкап): Number даёт NaN, но данные ронять
  // незачем — parseNum понимает и русскую запятую, и пробелы-разделители тысяч.
  // Только для ЧИСЛОВЫХ по виду строк: parseNum на мусоре («нет») возвращает 0, а ноль в колонке
  // «Мин. запас» читается как заданный минимум — это хуже пустой ячейки.
  if(!Number.isFinite(n) && typeof v==="string" && /^\s*-?[\d\s ]+[.,]?\d*\s*$/.test(v)
     && typeof parseNum==="function") n = parseNum(v);
  return Number.isFinite(n) ? n : "";
}
/* Анти-инъекции («формула из ячейки») в XLSX НЕ нужна и была вредна. В xlsx формула — это отдельный
   элемент <f> в XML, строковое значение ячейки формулой не становится ни при каких условиях (в отличие
   от CSV, где Excel парсит текст — там экранирование в exportCsv остаётся). А апостроф, который ставил
   бывший xlsxGuard, в xlsx НЕ съедается при открытии: он часть значения. Реальные данные («-» в
   примечании, «+7…» в телефоне, «=» в наименовании) уезжали в файл как «'-», «'+7…» — испорченный
   экспорт при нулевой пользе. Поэтому листы отдаём как есть. */
/* Флаг «экспорт уже идёт». ensureXlsx() тянет модуль по сети, и повторный тап по кнопке во время
   загрузки запускал ВТОРОЙ экспорт: оба вызова ждали общий промис _xlsxLoading, оба доходили до
   сохранения — получалось два одинаковых файла (а при сбое загрузки — два одинаковых CSV).
   Снимается ТОЛЬКО в finally: иначе одна ошибка залипла бы флагом навсегда и экспорт умер бы до
   перезагрузки страницы. */
let _exportBusy = false;
async function exportXlsx(){
  if(_exportBusy){ toast("Экспорт уже готовится…"); return; }
  _exportBusy = true;
  try{ await _exportXlsxRun(); }
  finally{ _exportBusy = false; }
}
async function _exportXlsxRun(){
  // пустая книга никому не нужна: раньше при пустой базе сохранялся файл из одних шапок листов
  if(!sortedStock(state.stock).length
     && !JOURNAL_KEYS.some(k=>(state.journals[k]||[]).length)
     && !(state.tasks||[]).length){
    toast("Нечего выгружать — склад, журналы и задачи пусты"); return;
  }
  toast("Подготовка файла…");
  let XLSX;
  try{ XLSX = await ensureXlsx(); }
  catch(e){
    /* Раньше тут был МОЛЧАЛИВЫЙ откат на CSV. Предупреждение не доходило: exportCsv в том же
       синхронном тике вызывает toast("CSV сохранён"), а toast — один элемент с textContent,
       поэтому пользователь видел только «CSV сохранён» и не понимал, почему вместо .xlsx
       пришёл текстовый .csv. Формат меняем только с явного согласия. */
    const go = await confirmSheet(
      "Excel недоступен — нужна сеть при первом использовании. Сохранить в простом формате CSV?",
      { title:"Excel недоступен", yes:"Сохранить CSV", no:"Отмена" });
    if(go) exportCsv();
    return;
  }
  const wb = XLSX.utils.book_new();
  const stockRows = sortedStock(state.stock).map(s=>({
    "Тип": typeMeta(s.type).addLabel,
    "Категория": s.category||"",
    "Наименование": s.name,
    /* Количество и срок — ЧЕРЕЗ АГРЕГАТОРЫ, как в exportCsv и runFilteredXlsx. Сырые s.qty/s.expiry
       врали, пока агрегаты карточки не пересчитаны (устаревшие legacy-поля у партийной позиции —
       например, сразу после слияния партий из облака, до полной перезагрузки страницы): позиция
       с партией на 40 шт до 2027-03-03 уходила в лист «Остатки» как «1 шт, 2020-01-01», хотя экран,
       CSV и «Склад (фильтр)» того же склада показывали 40 и 2027-03-03. Бухгалтер, сверяющий Excel
       с экраном, видел 1 вместо 40. */
    "Количество": totalQtyOf(s),
    "Ед. изм.": s.unit||"",
    "Мин. запас": _xlNum(s.minStock),   // NaN в числовой ячейке = «файл повреждён» в Excel
    "Срок годности": nearestExpiryOf(s)||"",
    "Место": locationsOf(s).join("; "),
    "Примечание": s.note||"",
  }));
  const ws = XLSX.utils.json_to_sheet(stockRows);
  ws["!cols"] = [{wch:10},{wch:22},{wch:40},{wch:10},{wch:10},{wch:10},{wch:14},{wch:16},{wch:30}];
  XLSX.utils.book_append_sheet(wb, ws, "Остатки");

  // лист «Партии»: по строке на каждую партию (срок/место/остаток) — полнота для многопартийных позиций
  const batchRows = [];
  for(const s of sortedStock(state.stock)){
    for(const b of (s.batches||[])){
      batchRows.push({
        "Наименование": s.name,
        "Категория": s.category||"",
        "Количество": roundQty(b.qty||0),
        "Ед. изм.": s.unit||"",
        "Срок годности": b.expiry||"",
        "Место": b.location||"",
        "Примечание": b.note||"",
      });
    }
  }
  if(batchRows.length){
    const wsB = XLSX.utils.json_to_sheet(batchRows);
    wsB["!cols"] = [{wch:40},{wch:22},{wch:10},{wch:10},{wch:14},{wch:18},{wch:30}];
    XLSX.utils.book_append_sheet(wb, wsB, "Партии");
  }

  const fmtTs = ts => { const d = ts?new Date(ts):null; return d && !isNaN(d) ? d.toLocaleString("ru-RU") : ""; };
  const jSheet = (kind, title) => {
    const rows = (state.journals[kind]||[]).slice().sort((a,b)=>(b.ts||"").localeCompare(a.ts||"")).map(op=>{
      const r = {
        "Дата": fmtTs(op.ts),
        "Наименование": op.productName,
        "Количество": roundQty(op.qty||0),
        "Ед. изм.": op.unit||"",
        "Примечание": op.note||"",
      };
      if(kind==="order"){
        r["Статус"] = op.status==="received"?"Принят":"Ожидает";
        r["Принят"] = fmtTs(op.receivedAt);
      }
      return r;
    });
    const sh = XLSX.utils.json_to_sheet(rows.length?rows:[{"Дата":"","Наименование":"","Количество":"","Ед. изм.":"","Примечание":""}]);
    sh["!cols"] = [{wch:18},{wch:40},{wch:10},{wch:10},{wch:30},{wch:12},{wch:18}];
    XLSX.utils.book_append_sheet(wb, sh, title);
  };
  jSheet("receipt","Поступление");
  jSheet("issue","Выдача");
  jSheet("writeoff","Списание");
  jSheet("order","Заказы");

  // лист с задачами — НЕ добавляем для ограниченного пользователя (начальник): у него вкладка задач скрыта
  if(!isRestrictedUser()){
    const taskRows = (state.tasks||[]).slice().sort((a,b)=>(a.due||"").localeCompare(b.due||"")).map(t=>({
      "Задача": t.title||"",
      "Категория": t.category||"",
      "Приоритет": t.priority||"",
      "Повтор": t.repeat||"Нет",
      "Срок": t.due||"",
      "Время": t.time||"",
      "Порядок": _xlNum(t.order),
      "Готово": t.done?"✓":"",
    }));
    const tsh = XLSX.utils.json_to_sheet(taskRows.length?taskRows:[{"Задача":"","Категория":"","Приоритет":"","Повтор":"","Срок":"","Время":"","Порядок":"","Готово":""}]);
    tsh["!cols"] = [{wch:40},{wch:16},{wch:12},{wch:10},{wch:12},{wch:8},{wch:8},{wch:10}];
    XLSX.utils.book_append_sheet(wb, tsh, "Задачи");
  }

  saveXlsx(wb, `vahtahoz-${todayStr()}.xlsx`, "Excel сохранён");
}
function exportCsv(){
  // без позиций получался файл из одной шапки (~165 байт) — сохранять его незачем
  const list = sortedStock(state.stock);
  if(!list.length){ toast("Склад пуст — сохранять нечего"); return; }
  const header = ["Тип","Категория","Наименование","Количество","Ед. изм.","Мин. запас","Срок годности","Место","Примечание"];
  const rows = [header];
  /* Десятичный разделитель — ЗАПЯТАЯ: файл открывают в русском Excel, где точка означает дату,
     и «1.5» превращалось в 01.05 (или в текст) — сумма по столбцу «Количество» не считалась.
     Разделитель полей у нас «;», поэтому запятая внутри числа ничего не ломает, а исключение
     анти-инъекции ниже уже допускает и точку, и запятую. XLSX этой проблемы не имеет. */
  const dec = (v) => String(v??"").replace(".", ",");
  list.forEach(s=>rows.push([
    typeMeta(s.type).addLabel,
    s.category||"", s.name, dec(fmtQty(totalQtyOf(s))), s.unit||"",
    /* Срок — ЧЕРЕЗ АГРЕГАТОР, как в exportXlsx и runFilteredXlsx. Сырой s.expiry врёт, пока агрегаты
       карточки не пересчитаны (устаревшее legacy-поле у партийной позиции): CSV показывал 2020-01-01
       там, где Excel того же склада — 2027-03-03, при одинаковом количестве. */
    dec(s.minStock??""), nearestExpiryOf(s)||"", locationsOf(s).join("; "), s.note||""
  ]));
  const csv = "\uFEFF" + rows.map(r=>r.map(v=>{
    let str = String(v??"");
    // Числа НЕ трогаем анти-инъекцией: «-3» — это значение, а не формула, и префикс ' уводил его
    // в Excel текстом (сумма по столбцу ломалась). Формулу опознаём только у НЕчисловых строк.
    if(!/^-?\d+(?:[.,]\d+)?$/.test(str) && /^[=+\-@\t\r]/.test(str)) str = "'" + str;
    return /[;"\n\r]/.test(str) ? `"${str.replace(/"/g,'""')}"` : str;
  }).join(";")).join("\r\n");
  triggerDownload(csv, `vahtahoz-sklad-${todayStr()}.csv`, "text/csv;charset=utf-8", "CSV сохранён");
}

/* ---------- Выгрузка в Excel ПО ФИЛЬТРАМ ---------- */
// статус срока позиции по ближайшей дате: "expired" (есть просрочка) > "soon" (≤14 дн) > "" (норма/без срока)
function _expiryStatus(it){
  const exps = (hasBatches(it) ? batchesOf(it).map(b=>b.expiry) : [it.expiry]).filter(Boolean);
  let st="";
  for(const e of exps){ const d=daysLeft(e); if(d===null) continue; if(d<0) return "expired"; if(d<=14) st="soon"; }
  return st;
}
function _hasAnyExpiry(it){ return (hasBatches(it) ? batchesOf(it).map(b=>b.expiry) : [it.expiry]).filter(Boolean).length>0; }
// пропускает позицию через выбранный фильтр
function _passExportFilter(s, f){
  if(f.type!=="all" && s.type!==f.type) return false;
  if(f.loc!=="all"  && !locationsOf(s).includes(f.loc)) return false;
  if(f.cats && f.cats.length && !f.cats.includes(s.category||"")) return false;
  const tq = totalQtyOf(s);
  if(f.stock==="in"   && !(tq>0)) return false;
  if(f.stock==="zero" && tq>0)    return false;
  if(f.stock==="low"){ const m=(s.minStock===""||s.minStock==null)?null:Number(s.minStock); if(m===null || !(tq<=m)) return false; }
  if(f.exp!=="all"){
    const st=_expiryStatus(s);
    if(f.exp==="expired" && st!=="expired") return false;     // только просрочка
    if(f.exp==="soon"    && st!=="soon")    return false;     // только «скоро» (просрочку не включаем — она в своём фильтре)
    if(f.exp==="valid"   && st==="expired") return false;     // без просрочки
    if(f.exp==="noexp"   && _hasAnyExpiry(s)) return false;   // без срока
  }
  return true;
}
// короткий человекочитаемый хвост для имени файла из выбранных фильтров
function _filterTag(f){
  const p=[];
  if(f.loc!=="all")  p.push(f.loc);
  if(f.type!=="all") p.push(typeMeta(f.type).short);
  if(f.cats && f.cats.length) p.push(f.cats.length<=2 ? f.cats.join(",") : `${f.cats.length} катег.`);
  if(f.exp==="expired") p.push("просрочка");
  else if(f.exp==="soon")  p.push("скоро");
  else if(f.exp==="valid") p.push("без просрочки");
  else if(f.exp==="noexp") p.push("без срока");
  if(f.stock==="in")   p.push("в наличии");
  else if(f.stock==="zero") p.push("нулевые");
  else if(f.stock==="low")  p.push("ниже минимума");
  return (p.join(" · ")||"склад").slice(0,80).replace(/[\/\\:*?"<>|]/g,"-");
}
// диалог выбора фильтров
function exportXlsxFiltered(){
  const locs = [...new Set(state.stock.flatMap(locationsOf))].filter(Boolean).sort((a,b)=>a.localeCompare(b,"ru"));
  const cats = [...new Set(state.stock.map(s=>s.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"ru"));
  const opt = (v,l)=>`<option value="${esc(v)}">${esc(l)}</option>`;
  const sel = (id,label,opts)=>`<label class="block text-sm mb-1 opacity-80">${label}</label><select id="${id}" class="input mb-3">${opts}</select>`;
  openSheet(`
    <div class="font-bold text-lg mb-3">${ico("chart",19)} Выгрузка в Excel по фильтрам</div>
    ${sel("_fType","Тип склада", opt("all","Все")+visibleStockTypes().map(t=>opt(t.key,t.label)).join(""))}
    ${sel("_fLoc","Место хранения", opt("all","Все места")+locs.map(l=>opt(l,l)).join(""))}
    <label class="block text-sm mb-1 opacity-80">Категории (можно несколько; пусто = все)</label>
    <div class="flex flex-wrap gap-2 mb-3" id="_fCats">${cats.length?cats.map(c=>`<button class="chip" data-cat="${esc(c)}" data-vh-click="65">${esc(c)}</button>`).join(""):'<span class="text-xs opacity-60">нет категорий</span>'}</div>
    ${sel("_fExp","Срок годности", opt("all","Все сроки")+opt("expired","Только просрочка")+opt("soon","Скоро (≤14 дней)")+opt("valid","Без просрочки")+opt("noexp","Без срока"))}
    ${sel("_fStock","Наличие", opt("all","Любой остаток")+opt("in","Только в наличии")+opt("zero","Только нулевые")+opt("low","Ниже минимума"))}
    <div class="flex gap-2 mt-2">
      <button class="btn btn-ghost flex-1" data-close>Отмена</button>
      <button class="btn btn-success flex-1" id="_fGo">Выгрузить</button>
    </div>
    <div class="text-xs opacity-60 mt-2">Лист со складом текущей базы по выбранным фильтрам. Работает офлайн (после первой загрузки Excel).</div>
  `);
  document.getElementById("_fGo").onclick = ()=>{ runFilteredXlsx(); };
}
// сборка и выгрузка отфильтрованного среза
async function runFilteredXlsx(){
  const val = id=>{ const e=document.getElementById(id); return e?e.value:"all"; };
  const cats = [...document.querySelectorAll("#_fCats .chip.active[data-cat]")].map(x=>x.dataset.cat);
  const f = { type:val("_fType"), loc:val("_fLoc"), cats, exp:val("_fExp"), stock:val("_fStock") };
  const list = sortedStock(state.stock).filter(s=>_passExportFilter(s,f));
  if(!list.length){ toast("Под фильтр ничего не попало"); return; }
  let XLSX;
  try{ XLSX = await ensureXlsx(); }
  catch(e){ toast(e.message||"Excel недоступен (нужна сеть в первый раз)"); return; }
  const rows = list.map(s=>{
    const st=_expiryStatus(s);
    return {
      "Тип": typeMeta(s.type).addLabel,
      "Категория": s.category||"",
      "Наименование": s.name,
      "Количество": totalQtyOf(s),
      "Ед. изм.": s.unit||"",
      "Мин. запас": _xlNum(s.minStock),
      "Срок годности": nearestExpiryOf(s)||"",
      "Состояние": st==="expired"?"просрочено":(st==="soon"?"скоро (≤14 дн)":""),
      "Место": locationsOf(s).join("; "),
      "Примечание": s.note||"",
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [{wch:10},{wch:22},{wch:40},{wch:10},{wch:8},{wch:10},{wch:14},{wch:16},{wch:18},{wch:30}];
  if(ws["!ref"]) ws["!autofilter"] = { ref: ws["!ref"] };   // автофильтр в Excel по шапке
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Склад (фильтр)");
  /* СНАЧАЛА закрываем лист фильтра, ПОТОМ сохраняем. Обратный порядок ломался с v250:
     saveXlsx при истёкшем жесте открывает лист «Файл готов», а идущий следом closeSheet()
     закрывал его же — вместе с _pendingSave (его чистит _sheetOnClose). Выгрузка по фильтру
     не давала ни файла, ни сообщения: человек жмёт «Выгрузить», и не происходит НИЧЕГО.
     Правило для новых вызовов: свой лист закрывать до save*, а не после. */
  closeSheet();
  saveXlsx(wb, `vahtahoz-${_filterTag(f)}-${todayStr()}.xlsx`, `Excel сохранён · ${list.length} поз.`);
}

// Универсальное сохранение файла. В НАТИВНЫХ обёртках (Capacitor iOS/Android WKWebView/WebView) обычный
// <a download>+Blob НЕ срабатывает (нет менеджера загрузок) → сначала пробуем Web Share API с файлом
// («Поделиться» → «Сохранить в Файлы»/отправить), и только затем классическое скачивание (браузеры/десктоп).
// ВАЖНО: вызывать синхронно из обработчика клика (без await до share) — иначе iOS снимет «жест» и share упадёт.
/* okMsg — тост об успехе печатает САМА функция, а не зовущий. Раньше зовущие делали
   `triggerDownload(...); toast("CSV сохранён")` в том же синхронном тике, то есть до того,
   как станет известно, чем кончился «Поделиться». Отмена шита («AbortError») приводила к
   `return true`, и человек читал «сохранён» про файл, которого нет, — а это ровно бэкап,
   на который потом рассчитывают. Теперь отмена говорит, что файл не сохранён.
   Про путь `<a download>` честнее сказать нельзя: браузер не сообщает, дошла ли запись,
   — там тост остаётся оптимистичным, как и был. */
// share нужен на МОБИЛЬНЫХ/тач (там download не работает в обёртках); на десктопе/Tauri оставляем обычное
// скачивание (иначе десктоп-веб получал бы лишний «Поделиться» вместо прямого сохранения).
function _saveMobileLike(){
  return (navigator.maxTouchPoints||0) > 0 || /iphone|ipad|ipod|android/i.test(navigator.userAgent||"");
}
async function saveBlob(blob, filename, okMsg){
  const mobileLike = _saveMobileLike();
  try{
    const file = new File([blob], filename, { type: blob.type || "application/octet-stream" });
    if(mobileLike && navigator.canShare && navigator.canShare({ files:[file] })){
      // Делимся ТОЛЬКО файлом. Вместе с title принимающее приложение получает ДВА объекта —
      // файл и текстовый элемент с заголовком, и «Сохранить в Файлы» кладёт оба: рядом с
      // накладной появлялся второй файл, в русской локали именованный «текст». Имя несёт сам
      // File, оно и так показывается в шите «Поделиться», так что ничего не теряем.
      await navigator.share({ files:[file] });
      if(okMsg) toast(okMsg);
      return true;   // пользователь сохранил/отправил — второй раз НЕ качаем
    }
  }catch(e){
    if(e && e.name==="AbortError"){
      // сам закрыл шит «Поделиться» — скачиванием НЕ дублируем и об успехе НЕ врём
      toast("Отменено — файл не сохранён");
      return false;
    }
    // иначе (не поддержано/не разрешено) — падаем на обычное скачивание
  }
  try{
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(()=>{ a.remove(); URL.revokeObjectURL(url); }, 1500);
    if(okMsg) toast(okMsg);
    return true;
  }catch(e){ toast("Не удалось сохранить файл на этом устройстве"); return false; }
}
function triggerDownload(text, filename, mime, okMsg){
  return saveBlob(new Blob([text],{type:mime||"application/json"}), filename, okMsg);
}
// Excel через универсальный сейв (не XLSX.writeFile — он делает тот же не-работающий в обёртках download)
// ВАЖНО для зовущих: если у вас открыт свой лист — закрывайте его ДО вызова. После вызова нельзя:
// при истёкшем жесте saveXlsx сам открывает лист «Файл готов», и ваш closeSheet() убьёт его вместе
// с отложенным файлом (см. runFilteredXlsx — на этом уже обожглись).
function saveXlsx(wb, filename, okMsg){
  try{
    const X = window.XLSX;   // вызывается ПОСЛЕ ensureXlsx() в экспорт-функции → уже загружен
    if(!X){ toast("Excel ещё грузится — повторите"); return; }
    const buf = X.write(wb, { type:"array", bookType:"xlsx" });
    const blob = new Blob([buf], { type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    /* ЖЕСТ МОГ УЖЕ ИСТЕЧЬ. Каждый экспорт в Excel идёт после `await ensureXlsx()`, и если
       xlsx.js пришлось тянуть по сети, к этому моменту transient user activation кончилась:
       `navigator.share` отвечает NotAllowedError, а фолбэк `<a download>` в Capacitor-обёртке
       молча ничего не делает — и раньше поверх этого печаталось «Excel сохранён». Это ровно
       та беда, которую для JSON-бэкапа уже закрыли шитом «Сохранить файл»: сохранение идёт
       СИНХРОННО из свежего клика по кнопке. Теперь тем же путём идёт и Excel.
       Окно узкое (xlsx.js лежит в PRECACHE сервис-воркера и со второго запуска берётся из
       кэша мгновенно, не теряя жест), поэтому и проверяем по факту, а не «на всякий случай»:
       жест жив — сохраняем сразу, как и прежде. */
    const gestureGone = !!(navigator.userActivation && navigator.userActivation.isActive === false);
    if(gestureGone && _saveMobileLike() && typeof navigator.share === "function"){
      offerFileSaveBlob(blob, filename, "Файл готов",
        "Excel собран. Нажмите «Сохранить файл» — иначе телефон не даст записать его на диск.", okMsg);
      return;
    }
    saveBlob(blob, filename, okMsg);
  }catch(e){ console.warn("saveXlsx", e); toast("Не удалось сформировать Excel"); }
}
/* ПОЛНЫЕ журналы базы из облака для бэкапа. Локальный state.journals после pull урезан до 500
   записей на вид (см. slice(0,500)), поэтому JSON-бэкап содержал лишь хвост истории движений —
   при этом «Все базы» подписан как «главный страховочный бэкап». Возвращает null, если облачного
   архива взять негде (локальная база / офлайн / сбой) — тогда зовущий предупреждает пользователя. */
async function fullCloudJournals(){
  const cid = activeCloudId();
  if(!(cid && cloud.ready && cloudOnline() && cloud.session && cloud.session.access_token)) return null;
  try{
    const rows = await cloudRestAll(`journal_entries?select=kind,data&base_id=eq.${encodeURIComponent(cid)}&order=id`, cloud.session.access_token, {timeout:120000});
    if(!Array.isArray(rows)) return null;
    const out = emptyJournals();
    rows.forEach(r=>{ if(r && r.data && out[r.kind]) out[r.kind].push(r.data); });
    for(const k in out) out[k].sort((a,b)=>(b.ts||"").localeCompare(a.ts||""));
    return out;
  }catch(e){ console.warn("fullCloudJournals → фолбэк на локальное", e); return null; }
}
/* Объединение журналов для бэкапа: локальные записи + облачный архив.
   ЗАМЕЩАТЬ облачным нельзя: если устройство неделю работало офлайн (или push упирался в 403),
   несинхронизированные движения в облаке отсутствуют — бэкап терял бы их ровно тогда, когда он нужнее
   всего. Приоритет у локальной версии записи (она может быть свежее), удалённые локально
   (state.delJr) не воскрешаем. */
function mergeJournalsForExport(cloudJ){
  const del = new Set(Array.isArray(state.delJr) ? state.delJr : []);
  const out = emptyJournals();
  for(const k of JOURNAL_KEYS){
    const seen = new Set();
    for(const op of (state.journals[k]||[])){ if(op){ if(op.id) seen.add(op.id); out[k].push(op); } }
    for(const op of (cloudJ[k]||[])){
      if(!op || !op.id || seen.has(op.id) || del.has(op.id)) continue;
      out[k].push(op);
    }
    out[k].sort((a,b)=>(b.ts||"").localeCompare(a.ts||""));
  }
  return out;
}
/* Сохранение файла ПОСЛЕ сетевого ожидания: transient user activation к этому моменту истекла,
   поэтому navigator.share даёт NotAllowedError, а фолбэк <a download> в Capacitor-обёртке молча
   ничего не делает — тост при этом говорил «сохранён». Ломался ровно главный страховочный бэкап.
   Решение: показываем шит с кнопкой, и сохранение идёт СИНХРОННО из её onclick — жест свежий. */
let _pendingSave = null;
function offerFileSave(text, filename, title, note){
  // «Файл сохранён», а не заголовок шита: «Бэкап готов» после записи читается как «ещё не записан».
  return offerFileSaveBlob(new Blob([text],{type:"application/json"}), filename, title, note, "Файл сохранён");
}
/* Тот же шит, но для готового Blob: XLSX собирается в двоичный буфер, текстом его не подсунешь.
   okMsg — что сказать, когда файл действительно уйдёт (печатает saveBlob). */
function offerFileSaveBlob(blob, filename, title, note, okMsg){
  _pendingSave = { blob, filename, okMsg: okMsg || title };
  openSheet(`
    <div class="font-bold text-xl mb-2">${esc(title)}</div>
    <div class="text-sm opacity-80 mb-4" style="line-height:1.5">${esc(note)}</div>
    <button class="btn btn-primary w-full" data-vh-click="66">Сохранить файл</button>
    <button class="btn btn-ghost w-full mt-2" data-vh-click="67">Отмена</button>`);
  /* Лист мог НЕ открыться: openSheet отказывает поверх экрана входа, а сюда мы приходим после
     ожидания облака (до 120 с) — за это время сессию могли отвергнуть. Тогда кнопки «Сохранить
     файл» нет, _pendingSave висит до конца сессии, файл не пишется и сообщения нет: владелец
     жмёт «Экспорт» и не получает НИЧЕГО. Ломался ровно главный страховочный бэкап (JSON).
     Сохраняем немедленно — жест уже потрачен, но это всё равно лучше молчания. */
  if(_sheetRefused){
    const p = _pendingSave; _pendingSave = null;
    if(p){ saveBlob(p.blob, p.filename, p.okMsg); }
    return false;
  }
  /* Лист закрывают не только кнопкой: тап по фону, Esc, следующий openSheet. Без этого содержимое
     файла висело в памяти до конца сессии, в том числе после АВАРИЙНОГО экспорта «по переполнению
     памяти», где лишние МБ особенно некстати. */
  _sheetOnClose = ()=>{ _pendingSave = null; };
  return true;
}
function doPendingSave(){
  const p = _pendingSave; _pendingSave = null;
  if(!p) return;
  closeSheet();
  // синхронно в обработчике клика → share/download работают; про исход говорит сам saveBlob
  saveBlob(p.blob, p.filename, p.okMsg);
}
/* opts.localOnly — писать файл СРАЗУ, без обращения к облаку. Нужно для аварийного экспорта при
   переполнении памяти: там последняя операция могла не лечь на диск, и откладывать запись файла
   на сетевой запрос (до 120 с) нельзя. */
async function exportData(opts){
  // экспорт ТОЛЬКО текущей базы (для обычного бэкапа/переноса одной базы)
  // у начальника (нет прав на задачи) «Задачи» не выгружаем
  const localOnly = !!(opts && opts.localOnly);
  const cid = activeCloudId();
  /* `_fileSafe`, а не голое имя базы. Локально имя проходит `cleanName40` и при создании, и при
     переименовании, так что практически сюда мусор не доезжает, — но имя базы приходит ещё и
     из облака (её мог назвать другой участник другой сборкой), а имя файла со слэшем или
     двоеточием часть систем режет молча: у человека вместо бэкапа не сохраняется ничего.
     Имена XLSX через `_fileSafe` шли давно, JSON-бэкап оставался единственным исключением. */
  const fname = `vahtahoz-${_fileSafe(activeProfileName())}-${todayStr()}.json`;
  const pack = (journals)=>{
    const base = journals ? { ...state, journals } : state;
    const out = isRestrictedUser() ? { ...base, tasks: [] } : base;
    return JSON.stringify(out,null,2);
  };
  // Локальная база или аварийный режим — жест жив, пишем немедленно.
  if(!cid || localOnly){
    triggerDownload(pack(null), fname, "application/json", localOnly && cid
      ? "Экспортировано БЕЗ облачного архива журнала (аварийный режим) — повторите онлайн для полной истории"
      : "Экспортировано (текущая база)");
    return;
  }
  toast("Подготовка бэкапа…");
  let full = await fullCloudJournals();                // полная история движений, а не хвост 500
  if(activeCloudId() !== cid) full = null;             // база сменилась за время загрузки
  const journals = full ? mergeJournalsForExport(full) : null;
  const cnt = journals ? JOURNAL_KEYS.reduce((n,k)=>n+(journals[k]||[]).length,0) : 0;
  offerFileSave(pack(journals), fname,
    full ? "Бэкап готов" : "Бэкап готов (журнал неполный)",
    full ? `База «${activeProfileName()}», записей журнала: ${cnt}. Нажмите «Сохранить файл».`
         : "Не удалось получить архив журнала из облака — в файле только последние записи. Для полной истории повторите при связи.");
}
function exportAllProfiles(){
  // полная резервная копия ВСЕХ баз в одном файле — главный страховочный бэкап
  // (iOS может очистить localStorage через ~7 дней простоя; этот файл восстанавливает всё)
  const damaged = [];
  const list = profiles.list.map(p=>{
    let st = null;
    if(p.id===profiles.activeId) st = state; // активная — из памяти (самое свежее)
    else {
      const raw = localStorage.getItem(slotKey(p.id));
      if(raw){ try{ st = JSON.parse(raw); }catch(e){ st = null; } }
    }
    if(st===null && p.id!==profiles.activeId) damaged.push(p.name);
    /* cloudId В ФАЙЛЕ. Без него полное восстановление давало базы, оторванные от облака: связь
       угадывалась только совпадением имени (cloudAutoLink), а после переименования не угадывалась
       вовсе — восстановленная база молча оставалась локальной. */
    return { id:p.id, name:p.name, cloudId: p.cloudId || null, state: st };
  });
  /* Признак неполноты теперь ФАКТИЧЕСКИЙ, а не «по виду». Раньше судили по длине (≥500 записей —
     значит, наверняка урезано), потому что pull всегда резал журнал до 500. Теперь pull держит всю
     историю, и «неполный» ставит ровно тот, кто реально что-то выбросил: аварийное сохранение при
     переполнении памяти или упор в JOURNAL_LOCAL_CAP. Ложных тревог на полном бэкапе больше нет,
     а настоящая неполнота по-прежнему названа вслух. */
  const truncNames = list.filter(x => x.state && x.state.journalsTrunc === true).map(x => x.name);
  const truncated = truncNames.length > 0;
  /* Задачи ОБЩИЕ для всех баз устройства (TASKS_KEY) и лежат ВНЕ слотов баз. Поэтому в файле им
     нужно отдельное поле: раньше они попадали в бэкап только «попутно», внутри state активной базы,
     а восстановление их не читало вовсе. version:2 — файл с полями cloudId и tasks; старые файлы
     (version:1) читаются по-прежнему, ветки восстановления это учитывают. */
  const payload = { __vahtahozProfiles:1, version:2, exportedAt:new Date().toISOString(), activeId: profiles.activeId,
    profiles:list, tasks: (isRestrictedUser() ? [] : (Array.isArray(state.tasks) ? state.tasks : [])),
    journalsMayBeTruncated: truncated };
  /* ОДНО сообщение, а не три подряд. #toast в приложении один, и toast() ЗАМЕЩАЕТ текст: прежние
     три вызова гасили друг друга в том же кадре, и предупреждение о неполном журнале не видел никто —
     на экране оставалось бодрое «Сохранены все базы». Здесь же названы КОНКРЕТНЫЕ базы: совет
     «сделайте экспорт текущей базы онлайн» чинил одну из восьми, а какую именно — не говорил.
     Обещания полноты не даём: в файле лежит всё, чего нет в облаке (см. _stateStorageJSON), а
     недостающий облачный архив возвращается сам при первой синхронизации. */
  const parts = [`Сохранены все базы (${list.length})`];
  if(damaged.length){ console.warn("Повреждённые/пустые базы:", damaged); parts.push(`без данных: ${damaged.join(", ")}`); }
  if(truncated) parts.push(`журнал на диске неполный (${truncNames.join(", ")}) — в файле есть всё, чего нет в облаке, а облачный архив вернётся при первой связи`);
  /* Сообщение собирается ДО сохранения и уходит в saveBlob: он печатает его, только если файл
     действительно ушёл. Отменили «Поделиться» — читаем «Отменено», а не «Сохранены все базы». */
  triggerDownload(JSON.stringify(payload,null,2), `vahtahoz-ВСЕ-БАЗЫ-${todayStr()}.json`,
                  "application/json", parts.join(". "));
}
/* ОБЩИЙ КАТАЛОГ: добавить во ВСЕ базы устройства те наименования (тип+имя+ед.), которых там нет,
   с количеством 0. Существующие позиции, остатки, места, сроки, партии НЕ трогаются. */
async function mergeCatalogs(){
  /* Права смотрим по АКТИВНОЙ базе — это приближение (функция дописывает наименования во все базы
     устройства), но совпадает с тем, что видит человек: кнопка живёт в настройках активной базы.
     Серверный рубеж на месте и здесь: каждая база уезжает в облако своим push-ом под RLS
     has_perm(base_id,'edit_stock'), поэтому без прав каталог не станет общим ни в одной базе. */
  if(!ensureCanEdit()) return;
  const bases = profiles.list.map(p=>({
    p, active: p.id===profiles.activeId,
    st: p.id===profiles.activeId ? state : (()=>{ try{ return JSON.parse(localStorage.getItem(slotKey(p.id))||"null"); }catch(_){ return null; } })()
  })).filter(b=> b.st && Array.isArray(b.st.stock));
  if(bases.length<2){ toast("Нужно минимум 2 базы на этом устройстве"); return; }
  const keyOf = s => `${s.type}|${(s.name||"").trim().toLowerCase()}`;
  const catalog = new Map();   // union: type|имя → {type,name,unit}
  for(const b of bases) for(const s of b.st.stock){
    const k = keyOf(s);
    if(s.name && !catalog.has(k)) catalog.set(k, { type:s.type, name:s.name, unit:s.unit||"шт" });
  }
  let willAdd = 0;
  for(const b of bases){
    const have = new Set(b.st.stock.map(keyOf));
    for(const k of catalog.keys()) if(!have.has(k)) willAdd++;
  }
  if(willAdd===0){ toast("Каталоги уже одинаковы"); return; }
  const ok = await confirmSheet(`Объединить наименования: добавить ${willAdd} позиций (с нулём) туда, где их нет? Остатки/места/сроки не меняются.`,{yes:"Объединить"});
  if(!ok) return;
  let added=0; const failed=[]; let quotaHit=false;
  for(const b of bases){
    if(b.active) b.st = state;   // снимок снят ДО await — за время диалога глобальный state мог быть переназначен (storage-событие); берём живой
    const have = new Set(b.st.stock.map(keyOf));
    for(const [k,c] of catalog){
      if(!have.has(k)){ b.st.stock.push(catalogItem(c.type, c.name, c.unit)); added++; }
    }
    /* Записалось ли на самом деле. Раньше сбой записи слота проглатывался пустым catch, а базу
       всё равно помечали dirty: тост рапортовал «добавлено N наименований», в базе не появлялось
       ничего, зато она значилась несинхронизированной и при открытии гнала полный push старых
       данных. Теперь считаем реально записанные и говорим правду. */
    let written = true;
    if(b.active) saveState();
    else {
      try{ localStorage.setItem(slotKey(b.p.id), JSON.stringify(b.st)); }
      catch(e){ written=false; failed.push(b.p.name||"без имени"); if(isQuotaErr(e)) quotaHit=true; }
    }
    if(written && b.p.cloudId){ markDirty(b.p.cloudId); }   // к выгрузке в облако
  }
  render();
  const cid = activeCloudId();
  if(cid && cloud.ready) setTimeout(()=>{ cloudActivate(cid).catch(e=>console.warn(e)); }, 50);   // активную — сразу в облако
  if(failed.length){
    toast(`Добавлено ${added} наименований, но не хватило места — базы не обновлены: ${failed.join(", ")}`);
    if(quotaHit) _quotaBlock("⛔ Не хватило места на телефоне — часть баз не обновлена");
  } else {
    toast(`Готово: добавлено ${added} наименований. Остальные базы обновятся при открытии.`);
  }
}
/* каталожная позиция-«заготовка» (только наименование, без остатка/мест/сроков) */
function catalogItem(type, name, unit){
  return { id:uid(), type, name, qty:0, unit:unit||"шт", minStock:"", expiry:"", location:"", category:"", note:"", createdAt:new Date().toISOString() };
}
/* АВТО-РАСПРОСТРАНЕНИЕ наименования на ОСТАЛЬНЫЕ базы (их слоты), с qty 0.
   add → добавить, если нет; rename (oldName→name) → переименовать совпадение (или добавить).
   Остатки/места/сроки других баз не трогаются. Базы помечаются к выгрузке в облако. */
function propagateName(type, name, unit, oldName){
  const norm = s => (s||"").trim().toLowerCase();
  for(const p of profiles.list){
    if(p.id===profiles.activeId) continue;          // активную уже изменили
    let st; try{ st = JSON.parse(localStorage.getItem(slotKey(p.id))||"null"); }catch(_){ st=null; }
    if(!st || !Array.isArray(st.stock)) continue;
    const exists = st.stock.some(s=>s.type===type && norm(s.name)===norm(name));
    let changed=false;
    if(oldName && norm(oldName)!==norm(name)){
      const it = st.stock.find(s=>s.type===type && norm(s.name)===norm(oldName));
      if(it && !exists){ it.name=name; changed=true; }       // переименовать совпадение
      else if(!exists){ st.stock.push(catalogItem(type,name,unit)); changed=true; }  // не нашли — добавить
    } else if(!exists){
      st.stock.push(catalogItem(type,name,unit)); changed=true;   // новое имя — добавить
    }
    if(changed){
      // dirty ставим ТОЛЬКО если слот действительно записался: иначе база числилась бы
      // несинхронизированной без единой новой правки и гнала бы полный push старых данных
      let ok=true;
      try{ localStorage.setItem(slotKey(p.id), JSON.stringify(st)); }
      catch(e){ ok=false; console.warn("propagateName: слот не записан", p.name, e); if(isQuotaErr(e)) _quotaBlock(); }
      if(ok && p.cloudId) markDirty(p.cloudId);
    }
  }
}
async function importAllProfiles(payload){
  const incoming = (payload.profiles||[]).filter(p=>p && p.state && typeof p.state==="object");
  if(!incoming.length){ toast("В файле нет баз"); return; }
  const mode = await chooseSheet(
    `Резервная копия: ${incoming.length} баз. Что сделать?`,
    [
      { label:"Заменить ВСЕ базы (полное восстановление)", value:"replace", color:"btn-danger" },
      { label:"Добавить как новые базы (к текущим)",        value:"append",  color:"btn-primary" },
    ]
  );
  if(!mode) return;
  // нормализуем (валидируем) состояние каждой базы — кривые пропускаем
  const norm = [];
  for(const p of incoming){
    let st;
    try{ st = validateImport(structuredClone(p.state)); }
    catch(e){ console.warn("Пропущена база", p.name, e); continue; }
    if(isRestrictedUser()) st.tasks = [];   // начальник: «Задачи» из файла не импортируем
    // cloudId несём через нормализацию: без него восстановленная база теряет связь с облаком
    norm.push({ name: cleanName40(p.name||"База") || "База", state: st,
                cloudId: (typeof p.cloudId==="string" && p.cloudId) ? p.cloudId : null });
  }
  if(!norm.length){ toast("Не удалось прочитать базы из файла"); return; }
  /* ЧУЖАЯ СВЯЗЬ С ОБЛАКОМ. Файл бэкапа — обычный JSON, его пришлют в мессенджере, скопируют с
     чужого телефона, подсунут по ошибке. Молча привязывать устройство к базе, которой этот
     пользователь вообще не видит, нельзя: RLS его туда не пустит, а человек получит базу, которая
     «вечно не синхронизируется», без единого объяснения. Сверяем со списком ВИДИМЫХ баз ровно там,
     где он достоверно загружен (cloud.basesLoaded); офлайн-восстановление на чистом телефоне — до
     входа — по-прежнему переносит связь, иначе главный сценарий («телефон утопили») перестанет
     работать. Данные баз при этом не выбрасываются: теряется только привязка. */
  if(cloud.ready && cloud.basesLoaded){
    const _seen = Object.assign({}, cloud.bases||{});
    (cloud.members||[]).forEach(m=>{ if(m && m.base_id) _seen[m.base_id]=_seen[m.base_id]||true; });
    const _dropped = [];
    for(const p of norm){
      if(p.cloudId && !(p.cloudId in _seen)){ _dropped.push(p.name); p.cloudId = null; }
    }
    if(_dropped.length) toast(`Связь с облаком не перенесена (нет доступа к этим базам): ${_dropped.join(", ")}. Данные восстановлены как локальные`);
  }

  if(mode==="replace"){
    /* ПОДТВЕРЖДЕНИЕ ГОВОРИТ ВСЮ ПРАВДУ. Раньше в нём были только «базы», а по факту операция меняет
       ещё и общие для устройства «Задачи» (они живут вне слотов баз) и запускает разговор с облаком.
       Человек нажимал «Заменить всё», думая про склад, и терял список задач без единого слова. */
    const _willTasks = !isRestrictedUser() && (Array.isArray(payload.tasks)
      ? payload.tasks.length > 0
      : incoming.some(p=>p && p.state && Array.isArray(p.state.tasks) && p.state.tasks.length));
    const _anyCloud = norm.some(p=>p.cloudId);
    const ok = await confirmSheet(
      `Заменить все текущие базы на ${norm.length} из файла? Текущие данные будут стёрты.`
      + (_willTasks ? `\n\n«Задачи» — они общие для всего телефона — тоже будут заменены списком из файла. Этот список уедет в облако и заменит задачи на других ваших устройствах.` : "")
      + (_anyCloud ? `\n\nПо общим (облачным) базам приложение спросит отдельно, чьи данные оставить главными — с телефона или из облака.` : ""),
      {danger:true,yes:"Заменить всё"});
    if(!ok) return;
    // АТОМАРНО: сначала пишем ВСЕ новые слоты (id свежие, со старыми не конфликтуют),
    // и только если все записи прошли — удаляем старые и фиксируем. Иначе откатываем
    // частично записанное, старые данные остаются нетронутыми (защита от QuotaExceeded).
    const newList = []; let activeId = null; const writtenKeys = [];
    const _seenCloud = new Set();   // один cloudId — одна база: два слота на одну облачную базу дают гонку push/pull
    try{
      norm.forEach((p,i)=>{
        const id = uid();
        if(i===0) activeId = id;
        const ent = { id, name: p.name };
        if(p.cloudId && !_seenCloud.has(p.cloudId)){ ent.cloudId = p.cloudId; _seenCloud.add(p.cloudId); }
        newList.push(ent);
        const key = slotKey(id);
        localStorage.setItem(key, JSON.stringify(p.state)); // бросит при переполнении
        writtenKeys.push(key);
      });
    }catch(e){
      console.error("importAllProfiles replace failed:", e);
      for(const k of writtenKeys){ try{ localStorage.removeItem(k); }catch(_){} } // откат
      toast("Не хватило места — восстановление отменено, старые базы целы");
      return;
    }
    // все новые слоты на месте — теперь безопасно удалить старые и переключить активную
    const oldProfs = profiles.list.slice();   // старые базы (с cloudId) — для чистки осиротевших sync-маркеров
    const oldIds = oldProfs.map(p=>p.id);
    // ПОРЯДОК ВАЖЕН: сначала перевести «живой» STORE_KEY и список баз, убедиться, что ОБЕ записи
    // прошли, и только потом удалять старые слоты. Раньше сбой записи STORE_KEY лишь печатался в
    // консоль: PROFILES_KEY указывал на восстановленную базу, а STORE_KEY содержал данные СТАРОЙ
    // активной — пользователь видел старую базу под новым именем, восстановленный слот сиротел,
    // а для облачной базы этот чужой state уходил в push под её cloudId (suspectWipe ловит только
    // усыхание >90%, при сопоставимом числе позиций молчит).
    const prevLive = (()=>{ try{ return localStorage.getItem(STORE_KEY); }catch(_){ return null; } })();
    let live = false, listed = false;
    try{
      const raw = localStorage.getItem(slotKey(activeId));
      if(raw != null){ localStorage.setItem(STORE_KEY, raw); live = true; }
    }catch(e){ console.error("restore: STORE_KEY", e); }
    if(live) listed = saveProfiles({ activeId, list: newList });
    if(!live || !listed){
      for(const k of writtenKeys){ try{ localStorage.removeItem(k); }catch(_){} }   // откат новых слотов
      if(prevLive != null){ try{ localStorage.setItem(STORE_KEY, prevLive); }catch(_){} }
      saveProfiles(profiles);                                                        // profiles ещё хранит СТАРЫЙ список
      toast("Не хватило места — восстановление отменено, старые базы целы");
      return;
    }
    for(const id of oldIds){ if(id!==activeId){ try{ localStorage.removeItem(slotKey(id)); }catch(_){} } }
    for(const op of oldProfs){ if(op.cloudId) clearBaseSyncKeys(op.cloudId); }   // dirty + снимки подписей старых баз не нужны
    /* ЗАДАЧИ. Они общие для устройства и живут в TASKS_KEY — вне слотов баз, которые мы только что
       переписали. Раньше их не трогали вообще: «полное восстановление» оставляло на телефоне
       задачи, которые были там ДО восстановления, а задачи из бэкапа исчезали без единого слова.
       Новые файлы (version:2) несут их отдельным полем; в старых берём задачи той базы, которая
       была активной при выгрузке, — именно туда TASKS_KEY попадал попутно. Сбой записи не
       откатывает восстановление склада (он уже успешен), но и не молчит. */
    let _tasks = null;
    if(Array.isArray(payload.tasks)) _tasks = payload.tasks;
    else {
      const _src = incoming.find(p=>p && p.id && payload.activeId && p.id===payload.activeId) || incoming[0];
      if(_src && _src.state && Array.isArray(_src.state.tasks)) _tasks = _src.state.tasks;
    }
    if(isRestrictedUser()) _tasks = null;   // начальник: «Задачи» из файла не восстанавливаем (как и при обычном импорте)
    /* ЧУЖИЕ ЗАДАЧИ — ПЕРВЫЙ РУБЕЖ. Задачи в облаке принадлежат аккаунту (RLS: owner_id=auth.uid()).
       Если на этом телефоне лежат задачи ДРУГОГО работника (TASKS_OWNER), то и файл, скорее всего,
       его — «восстановить» их под собой значит увести чужие задачи в свой аккаунт. Второй рубеж
       (cloudSyncTasks) на месте, но здесь дешевле: чужое просто не попадает в хранилище. */
    let _tasksSkipped = false;
    if(_tasks){
      const _me = (typeof activeUid==="function") ? activeUid() : null;
      let _own = null; try{ _own = localStorage.getItem(TASKS_OWNER); }catch(_){}
      if(_own && _me && _own!==_me){ _tasks = null; _tasksSkipped = true; }
    }
    let _tasksOk = true;
    if(_tasks){
      try{
        localStorage.setItem(TASKS_KEY, JSON.stringify(_tasks));
        /* СНИМОК ПОДПИСЕЙ ЗАДАЧ ОБНУЛЯЕМ. Выгрузка считает УДАЛЁННЫМИ те задачи, что есть в снимке,
           но отсутствуют локально. Снимок описывает облако на момент последнего синка, а в бэкапе
           задач заведомо меньше — он снят раньше. Без обнуления восстановление старого файла
           отправляло в облако `delete tasks` на всё, что появилось после его даты, и стирало это
           на ВСЕХ устройствах владельца. Пустой снимок = «дельта против пустоты»: выгружаем всё из
           файла, не удаляем ничего, остальное вернётся ближайшим pull (объединение, не замена).
           Важно: чиним именно СНИМКОМ, а не новым флагом, — тогда так же безопасно ведёт себя и
           старая версия приложения, если она поднимется из кэша раньше новой. */
        _clearTasksSig();
        /* Помечаем к выгрузке. Без dirty ближайший cloudSyncTasks увидел бы «локально грязного нет»
           и подтянул облачную версию поверх только что восстановленной — восстановление задач
           отменялось бы само собой. */
        try{ localStorage.setItem(TASKS_DIRTY, "1"); }catch(_){}
      }catch(e){ console.error("restore: TASKS_KEY", e); _tasksOk = false; }
    }
    toast(!_tasksOk    ? "Базы восстановлены, но задачи записать не удалось — не хватило места"
        : _tasksSkipped ? "Базы восстановлены. Задачи из файла НЕ восстановлены: на этом телефоне они закреплены за другим работником"
        : "Восстановлено. Перезагрузка…");
    setTimeout(()=>reloadDemo(), 600);
  } else {
    // Профиль попадает в список ТОЛЬКО после успешной записи слота. Раньше он добавлялся
    // безусловно, а сбой записи лишь печатался в консоль: тост рапортовал «Добавлено баз: N»,
    // а при переключении switchProfile видел отсутствующий слот и подставлял freshProfileState —
    // пустая база без предупреждения, к тому моменту файл бэкапа мог быть уже удалён.
    const failed = []; let added = 0;
    for(const p of norm){
      let nm = p.name, n = 2;
      while(profiles.list.some(x=>x.name.toLowerCase()===nm.toLowerCase())){ nm = `${p.name} (${n++})`; }
      const id = uid();
      try{
        localStorage.setItem(slotKey(id), JSON.stringify(p.state));
        // «Добавить как новые базы» — именно НОВЫЕ, локальные: cloudId из файла тут НЕ переносим,
        // иначе добавленная копия перехватила бы синхронизацию у уже привязанной базы бригады.
        profiles.list.push({ id, name: nm });
        added++;
      }catch(e){ console.error("import: слот базы не записан", e); failed.push(p.name); }
    }
    saveProfiles(profiles);
    if(failed.length) toast(`Добавлено баз: ${added}. НЕ хватило места: ${failed.join(", ")}`);
    else toast(`Добавлено баз: ${added}`);
    render(); openProfilesSheet();
  }
}
function importData(ev){
  /* КЛИЕНТСКАЯ проверка, и она НЕ заменяет серверную. Настоящий рубеж — RLS: stock_items и
     journal_entries принимают запись только под has_perm(base_id,'edit_stock'), а has_perm требует
     ещё и base_members.active — то есть снятый со смены не запишет ничего, даже позвав importData
     из консоли. Проверено по политикам в supabase/migrations (снимок RBAC + тело has_perm).
     Здесь проверка нужна за другим: чтобы не давать простого пути (локальные данные всё равно
     менялись, а участник бригады видел бы у себя чужой импорт до следующего pull) и чтобы поведение
     совпадало с интерфейсом, где у роли без прав правка недоступна. */
  /* ДВЕ РАЗНЫЕ ОПЕРАЦИИ — ДВА РАЗНЫХ ПРАВИЛА, поэтому проверка прав ушла внутрь, после разбора файла.
     • «накладная» (обычный файл) кладётся В АКТИВНУЮ базу и уезжает бригаде → право правки на базе;
     • «Заменить ВСЕ базы» переписывает ЛОКАЛЬНЫЕ базы устройства (в облако при этом ничего не
       выгружается: восстановленные базы не помечаются dirty, cloudActivate тянет облако или явно
       спрашивает). Это операция уровня телефона, а не облачной базы. Гейт по праву правки на
       АКТИВНОЙ облачной базе закрывал её ровно тогда, когда она и нужна: снятому со смены при
       пересменке, когда телефон и переставляют. Обходить его переключением на локальную базу
       человек не обязан. Остаётся ролевое ограничение (isRestrictedUser) — оно про роль, а не про
       смену, — и серверный рубеж RLS, который никуда не девается. */
  const f = ev.target.files[0]; if(!f){ try{ ev.target.value = ""; }catch(_){} return; }
  const inputEl = ev.target;
  if(f.size>IMP_MAX_BYTES){inputEl.value='';toast('Файл больше 8 МБ');return;} const r = new FileReader();
  r.onload = async () => {
    inputEl.value = ""; // чтобы можно было повторно выбрать тот же файл
    try{
      const parsed = parseBackup(r.result);
      // резервная копия ВСЕХ баз — отдельная ветка восстановления (право уровня телефона)
      if(parsed && parsed.__vahtahozProfiles && Array.isArray(parsed.profiles)){
        if(isRestrictedUser()){ toast("Восстановление всех баз недоступно для вашей роли"); return; }
        await importAllProfiles(parsed);
        return;
      }
      // всё остальное — правка АКТИВНОЙ базы: тут право на базе обязательно
      if(!ensureCanEdit()) return;
      if(!canImportToBase()){ toast("Восстановление из файла в общую базу — только у начальника участка и выше"); return; }
      const obj = validateImport(parsed);
      if(isRestrictedUser()) obj.tasks = [];   // начальник: «Задачи» из файла не импортируем
      /* «Заменить всё» на ОБЛАЧНОЙ базе убрано совсем. Это была единственная кнопка, которая
         молча удаляла у всей бригады позиции, которых нет в файле, — включая приходы, внесённые
         после даты файла, — и отменить это на сервере нечем (следующий push уже уехал). Отдельного
         сценария под неё нет: недостающее добирает «Объединить», лишнее удаляется по позициям, а
         восстановление базы целиком после аварии идёт через облако (см. cloudResolveWipe).
         На ЛОКАЛЬНОЙ базе замена осталась: там файл переписывает только этот телефон. */
      const _cloudBase = !!activeCloudId();
      const _opts = [{ label:"Объединить (без дублей)", value:"merge", color:"btn-primary" }];
      if(!_cloudBase) _opts.push({ label:"Заменить всё", value:"replace", color:"btn-danger" });
      const mode = await chooseSheet(
        _cloudBase
          ? `Найдено ${(obj.stock||[]).length} поз. Позиции из файла будут добавлены в общую базу; ничего не удаляется.`
          : `Найдено ${(obj.stock||[]).length} поз. Что делать?`,
        _opts
      );
      if(!mode) return;
      if(mode==="replace" && _cloudBase) return;   // страховка: в облаке замены нет
      const base = mode==="replace" ? structuredClone(defaultState) : state;
      const merged = mode==="replace" ? { ...base, ...obj } : structuredClone(state);
      // категории
      const catBase = base.categories || structuredClone(defaultState).categories;
      if(obj.categories){
        merged.categories = {};
        for(const k of STOCK_TYPE_KEYS){
          merged.categories[k] = Array.from(new Set([...(catBase[k]||[]), ...(obj.categories[k]||[])]));
        }
      } else {
        merged.categories = catBase;
      }
      // сток
      const norm = s => (s||"").toString().toLowerCase().replace(/\s+/g," ").trim();
      if(mode==="replace"){
        merged.stock = obj.stock||[];
      } else {
        // матчинг с unit: type|cat|name|unit, затем type|name|unit (не сливать кг+шт)
        const unitKey = (u)=> _impUnitKey(u) || "шт";
        const strict = new Map(); // type|cat|name|unit
        const loose  = new Map(); // type|name|unit -> массив кандидатов
        const looseAdd = (lk,it)=>{ if(!loose.has(lk)) loose.set(lk,[]); loose.get(lk).push(it); };
        (merged.stock||[]).forEach(it=>{
          const uk = unitKey(it.unit);
          strict.set(`${it.type}|${norm(it.category)}|${norm(it.name)}|${uk}`, it);
          looseAdd(`${it.type}|${norm(it.name)}|${uk}`, it);
        });
        let added=0, updated=0;
        /* Снимок карточки для ответа «а изменилось ли хоть что-нибудь». Нужен из-за правила
           «берём НАИБОЛЬШЕЕ количество» (см. ниже): попытка скорректировать остаток ВНИЗ стала
           пустой операцией, но всё равно попадала в счётчик — «Объединить» рапортовал
           «+0, обновлено: 1», не изменив ровным счётом ничего, и человек шёл искать несуществующую
           правку. Заодно не переписываем updatedAt впустую: неизменная позиция иначе выглядела
           тронутой и уезжала в облако при каждом импорте одного и того же файла. */
        const _mSnap = it => JSON.stringify([it.qty, it.expiry||"", it.location||"", it.unit||"",
          it.category||"", it.note||"", (it.batches||[]).map(b=>[b.id,b.qty,b.expiry||"",b.location||"",b.note||""])]);
        (obj.stock||[]).forEach(src=>{
          const t = src.type||"product";
          const uk = unitKey(src.unit);
          const key = `${t}|${norm(src.category)}|${norm(src.name)}|${uk}`;
          const looseKey = `${t}|${norm(src.name)}|${uk}`;
          let found = strict.get(key);
          if(!found){
            const cands = loose.get(looseKey) || [];
            found = cands.find(c=> !norm(c.category)) || (norm(src.category) ? null : cands[0]) || null;
          }
          if(found){
            const _mBefore = _mSnap(found);
            // Слияние batches: если у src есть партии — добавляем их к found с новыми id
            // (если у found ещё нет batches, но был qty>0 — остаток переносится партией ПОСЛЕ дедупа, см. ниже)
            if(Array.isArray(src.batches) && src.batches.length){
              if(!Array.isArray(found.batches)) found.batches = [];
              // локальный СКАЛЯРНЫЙ остаток (карточка без партий) — переносим его в партию не здесь, а после дедупа
              const _scalarBefore = found.batches.length===0 ? roundQty(found.qty||0) : 0;
              /* Дедуп партий в ДВА рубежа.
                 (1) по id — нормальный бэкап: id в файле есть и не меняется, повторный импорт узнаёт партию.
                 (2) СЧЁТНЫЙ по подписи (qty|expiry|location|note) — второй рубеж, обязателен.
                     Полагаться на один только id нельзя: validateImport → sanitizeBatches делает
                     id: safeId(b.id), а safeId при отсутствующем/битом id ЧЕКАНИТ НОВЫЙ uid при каждом
                     чтении файла. Значит для руками-правленого/очень старого/битого бэкапа id при
                     каждом импорте разный, дедуп по id мимо — и три «Объединить» подряд давали
                     2→4→6 партий, 50→100→150 кг, то есть склад раздувался без границы.
                     Но и безусловный дедуп по подписи (как было здесь) неверен: он склеивал ДВЕ
                     реально разные партии «25 кг, без срока, Склад А» (два мешка) в одну и молча терял
                     половину остатка. Поэтому СЧЁТ: сколько партий с такой подписью уже лежит
                     локально — ровно столько же одинаковых из файла пропускаем, остальные добавляем.
                     Первый импорт двух одинаковых мешков даёт оба; повторный не добавляет ничего.
                     В счёт идут ТОЛЬКО партии, которых нет в файле по id, иначе одна и та же локальная
                     партия расходует подпись дважды и съедает реально новую (локально два мешка по
                     25 кг, в файле те же два + третий с другого телефона → должно стать 75/3). */
              const sig = b => `${roundQty(b.qty||0)}|${b.expiry||""}|${b.location||""}|${b.note||""}`;
              const existingIds = new Set(found.batches.map(b=>b.id).filter(Boolean));
              const srcIds = new Set(src.batches.map(b=> b && b.id).filter(Boolean));
              const sigLeft = new Map();   // подпись -> сколько таких партий УЖЕ лежит локально и НЕ опознано по id
              found.batches.forEach(b=>{ if(b.id && srcIds.has(b.id)) return; const s=sig(b); sigLeft.set(s, (sigLeft.get(s)||0)+1); });
              for(const b of src.batches){
                if(b.id && existingIds.has(b.id)) continue;
                const s = sig(b);
                const n = sigLeft.get(s)||0;
                if(n>0){ sigLeft.set(s, n-1); continue; }   // такая партия уже есть — не двоим
                // id партии СОХРАНЯЕМ (если он есть) — иначе повторный импорт снова не узнает её
                found.batches.push({
                  id: b.id || uid(), qty: roundQty(b.qty||0),
                  expiry: b.expiry||"", location: b.location||"",
                  note: b.note||"", createdAt: b.createdAt||new Date().toISOString()
                });
                if(b.id) existingIds.add(b.id);
              }
              /* ЛОКАЛЬНЫЙ СКАЛЯР ПРОТИВ ПАРТИЙ ИЗ ФАЙЛА — ТОЖЕ СНИМОК, А НЕ ПРИХОД.
                 Раньше остаток карточки без партий (10 кг «Муки») переносился в партию БЕЗУСЛОВНО,
                 до слияния, и партии из файла добавлялись сверху: локально 10 + в файле партия
                 10 = 20 кг из воздуха. Воспроизведено на v246 (локальная база, «Объединить»):
                 qty 10 → 20, две партии по 10. Сценарий обыденный — на одном телефоне кладовщик
                 завёл партии, на другом та же позиция осталась скаляром, обменялись бэкапом.
                 Правило то же, что в соседних ветках: файл — СНИМОК склада. Партии из файла и есть
                 остаток этой позиции; локальный скаляр добирает только НЕДОСТАЧУ сверх них.
                 10 и 10 → 10; локально 40, в файле 25 → 40 (партии из файла + 15 остатком);
                 локально 5, в файле 25 → 25.
                 Перенос идёт ПОСЛЕ дедупа намеренно: пока он делался до, перенесённая партия
                 попадала в счёт подписей и могла съесть настоящую партию из файла с такой же
                 подписью (после обмена бэкапами «Перенос исходного остатка» лежит и в файле). */
              if(_scalarBefore > 0){
                const _fromFile = found.batches.reduce((a,b)=> a + roundQty(b.qty||0), 0);
                const need = roundQty(_scalarBefore - _fromFile);
                if(need > 0){
                  found.batches.push({
                    id: uid(), qty: need,
                    expiry: found.expiry||"", location: found.location||"",
                    note: "Перенос исходного остатка", createdAt: found.createdAt||new Date().toISOString()
                  });
                }
              }
              syncItemFromBatches(found);
            } else if(hasBatches(found)){
              /* src БЕЗ партий, а found уже партийный: прямая прибавка к qty была бы стёрта
                 syncItemFromBatches, поэтому остаток из файла клали отдельной партией — и он
                 добавлялся на КАЖДОМ импорте одного и того же файла (5 → 12 → 19 → 26 …).
                 Правило то же, что в соседней ветке без партий (см. её комментарий): файл —
                 СНИМОК, а не приход, поэтому добираем только НЕДОСТАЧУ до количества из файла.
                 Первый импорт «локально 5, в файле 7» даёт партию на 2 (итог 7), повторный — ничего. */
              const need = roundQty(roundQty(src.qty||0) - roundQty(totalQtyOf(found)));
              if(need > 0){
                found.batches.push({
                  id: uid(), qty: need,
                  expiry: src.expiry||"", location: src.location||"",
                  note: "Импорт (объединение)", createdAt: new Date().toISOString()
                });
                syncItemFromBatches(found);
              }
            } else {
              /* Обычное слияние. СКЛАДЫВАТЬ количество нельзя: JSON-бэкап — это СНИМОК склада, а не
                 накладная, и один и тот же файл, импортированный трижды, давал 10 → 20 → 30 кг у
                 карточки БЕЗ партий (то есть у всего, что заведено через «＋ Продукт» без «Новой
                 партии», — у основной массы базы). Дедуп выше прикрывает только партии, а тут
                 прикрывать нечем: у скалярного остатка нет ни id, ни подписи, по которым его можно
                 узнать во второй раз. Поэтому берём НАИБОЛЬШЕЕ известное количество: повторный
                 импорт ничего не меняет, «Объединить» по-прежнему ничего не удаляет, а склад не
                 раздувается без границы.
                 Настоящий ПРИХОД товара идёт другим путём — «Импорт накладной» (importReceiptFiles),
                 где сложение и есть правильная семантика; эта правка его не касается.
                 Цена решения: слияние ДВУХ РАЗНЫХ баз с одинаковыми наименованиями (10 кг + 4 кг)
                 даст 10, а не 14 — недосчёт виден на экране сразу, в отличие от тихого раздувания. */
              found.qty = Math.max(roundQty(found.qty||0), roundQty(src.qty||0));
              if(!found.expiry && src.expiry) found.expiry = src.expiry;
              if(!found.location && src.location) found.location = src.location;
            }
            if(!found.unit && src.unit) found.unit = src.unit;
            const catChanged = !found.category && src.category;
            if(catChanged) found.category = src.category;
            if(!found.note && src.note) found.note = src.note;
            // переиндексация strict, если категорию только что заполнили
            if(catChanged) strict.set(`${found.type}|${norm(found.category)}|${norm(found.name)}|${unitKey(found.unit)}`, found);
            if(_mSnap(found) !== _mBefore){ found.updatedAt = new Date().toISOString(); updated++; }
          } else {
            merged.stock.push({...src, id: src.id || uid()});
            const added_it = merged.stock[merged.stock.length-1];
            strict.set(key, added_it);
            looseAdd(looseKey, added_it);
            added++;
          }
        });
        toast(`+${added}, обновлено: ${updated}`);
      }
      if(mode==="replace"){
        // Задачи ОБЩИЕ для всех баз устройства (TASKS_KEY), а импортируется ОДНА база — заменять их
        // файлом нельзя: правки по другим базам исчезли бы локально и ушли в облако как удаление.
        // Диалог «Заменить всё» обещает замену данных БАЗЫ, про задачи в нём ничего нет.
        merged.tasks = Array.isArray(state.tasks) ? state.tasks : [];
        merged.log = obj.log||[];
        merged.journals = obj.journals || emptyJournals();
        merged.checklists = obj.checklists || merged.checklists;
        merged.theme = obj.theme || base.theme;
      } else {
        // merge: объединяем по id, без дублей
        const mergeById = (a=[], b=[]) => {
          const ids = new Set((a||[]).map(x=>x.id));
          return [...(a||[]), ...(b||[]).filter(x=>!ids.has(x.id))];
        };
        merged.tasks = mergeById(merged.tasks||[], obj.tasks||[]);
        merged.log   = mergeById(merged.log||[],   obj.log||[]);
        if(obj.journals){
          ensureTomb();
          /* Надгробия ЯВНО удалённых записей (state.delJr) тут игнорировались: запись, которую вахта
             удалила, возвращалась из старого бэкапа по id, и push делал ей re-upsert в облако —
             удаление отменялось у всех, а ledger снова считал списание/приход. Отсекаем ДО mergeById. */
          const _delJ = new Set(Array.isArray(state.delJr) ? state.delJr : []);
          merged.journals = merged.journals || emptyJournals();
          JOURNAL_KEYS.forEach(k=>{
            merged.journals[k] = mergeById(merged.journals[k]||[], (obj.journals[k]||[]).filter(x=> x && !_delJ.has(x.id)));
          });
        }
        // объединяем пользовательские места хранения (validateImport уже очистил строки)
        if(obj.locations){
          ensureTomb();
          merged.locations = merged.locations || {};
          for(const k of STOCK_TYPE_KEYS){
            // union со старым бэкапом возвращает удалённое место, и оно ушло бы в облако как revive;
            // normalizeState ниже вычитает надгробия вторым рубежом, но полагаться на него как на
            // единственный фильтр нельзя: он про форму состояния, а не про семантику импорта
            merged.locations[k] = applyTomb([...new Set([...(merged.locations[k]||[]), ...(obj.locations[k]||[])])], (state.delLoc&&state.delLoc[k])||[]);
          }
        }
      }
      state = merged; normalizeState();   // приводим форму к инвариантам (массивы/места/категории/партии) после слияния
      // сбрасываем фильтры, т.к. категории могли полностью смениться
      stockCat = ""; stockSearch = ""; stockLimit = 100; stockMode = "stock"; stockTab = "all"; stockExpiryFilter = "all";
      // журнал пришёл из файла целиком: месяцы и статусы теперь другие, старый выбор показал бы пустоту
      journalMonth = null; journalSearch = ""; journalStatus = "all"; journalLimit = 200;
      saveState(); applyTheme(); render();
      if(mode==="replace") toast(`Заменено: ${state.stock.length} поз.`);
    }catch(e){
      console.error("Import error:", e);
      toast("Не удалось прочитать файл — проверьте формат");
    }
  };
  /* Сбой чтения самого файла (файл удалён/переименован после выбора, нет прав, iCloud-файл не
     скачался, ошибка носителя) не вызывает onload вообще: раньше не было ни тоста, ни очистки
     input — экран просто не реагировал на «Импорт», и повторный выбор ТОГО ЖЕ файла тоже молчал
     (значение input не сброшено → событие change не срабатывает). */
  r.onerror = () => {
    inputEl.value = "";
    console.error("importData: FileReader", r.error);
    toast("Не удалось прочитать файл с устройства — скопируйте его в память телефона и повторите");
  };
  r.readAsText(f);
}
async function clearLog(){
  if(!await confirmSheet("Очистить журнал операций?",{danger:true,yes:"Очистить"})) return;
  state.log=[]; saveState(); render();
}
async function wipeAll(){
  const cid = activeCloudId();
  if(cid){
    if(!cloudOnline()){ toast("Обновление из облака доступно только онлайн"); return; }   // офлайн: не снимаем dirty и не врём «обновлено»
    // ОБЛАЧНАЯ база: стирать её локально и выгружать пустоту НЕЛЬЗЯ — это снесло бы общие данные
    // в облаке у всех участников (в т.ч. у начальника). «Сброс» здесь = заменить ЛОКАЛЬНУЮ копию
    // свежими данными из облака. Облако не трогаем.
    if(!await confirmSheet(`База «${activeProfileName()}» — облачная. Обновить локальную копию из облака? Несохранённые локальные правки заменятся облачными. Данные в облаке НЕ удаляются.`,{danger:true,yes:"Обновить из облака"})) return;
    /* Брат-близнец уже исправленного места в разборе подозрительного обнуления, и болезнь та же:
       метка несинхронизированного снималась БЕЗУСЛОВНО, потом шла загрузка, потом печатался
       БЕЗУСЛОВНЫЙ тост «Обновлено из облака». cloudPull возвращает true только когда облачные
       данные действительно применены — все ранние выходы (офлайн, снят со смены, гонка с чужой
       правкой, есть своё несинхронизированное) дают undefined и НЕ бросают. Значит человек мог
       увидеть «Обновлено», не получив ничего, и при этом уже лишиться метки своих правок:
       они не выгрузились бы никогда. Теперь метку возвращаем на место, а ответ соответствует факту. */
    const _hadDirty = !!localStorage.getItem(cloudDirtyKey(cid));
    try{ localStorage.removeItem(cloudDirtyKey(cid)); }catch(_){}   // отбрасываем несинхронизированное локальное (но НЕ снимок — иначе ложный конфликт при сбое)
    setSyncStatus("syncing","Обновление из облака…");
    let _ok = false;
    try{ _ok = (await cloudPull(cid)) === true; }
    catch(e){ console.warn("wipeAll pull", e); }
    if(_ok){ toast("Обновлено из облака"); }
    else{
      if(_hadDirty){ try{ markDirty(cid); }catch(_){} }   // загрузки не было — свои правки НЕ выбрасываем
      toast("Не удалось обновить из облака — данные на телефоне не тронуты. Проверьте связь и нажмите значок синхронизации вверху справа");
    }
    nav("dashboard");
    return;
  }
  // ЛОКАЛЬНАЯ база (без облака) — полный сброс именно этой базы (другие базы не затрагиваются)
  if(!await confirmSheet(`Стереть данные базы «${activeProfileName()}»? Другие базы не затрагиваются.`,{danger:true,yes:"Продолжить"})) return;
  if(!await confirmSheet("Точно? Сначала сохраните резервную копию.",{danger:true,yes:"Стереть базу"})) return;
  /* Здесь стоял третий вопрос — «Загрузить встроенный список продуктов (февраль 2026) заново?».
     Обещание было пустым: список грузил блок, который не выполнялся никогда (см. Boot ниже),
     поэтому ответ «Да, загрузить» давал ту же пустую базу, только с лишней перезагрузкой.
     Вопрос убран в v259 — сброс честно оставляет базу пустой, наполняется она импортом
     резервной копии, файлом Excel или вручную. */
  state = structuredClone(defaultState);
  saveState(); applyTheme();
  nav("dashboard");
}
// циклим: system → light → dark → system (кнопка в шапке); полный выбор — в Настройках.
function toggleTheme(){ const order=["system","light","dark"]; const i=order.indexOf(state.theme); state.theme = order[(i+1)%order.length]; saveState(); applyTheme(); render(); }
function setTheme(t){ state.theme=t; saveState(); applyTheme(); render(); }
// когда выбран режим «Системная» — реагируем на смену темы телефона на лету
try{ if(window.matchMedia){ window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", ()=>{ if(state.theme==="system") applyTheme(); }); } }catch(_){}

/* ---------- Системное уведомление телефона (срок годности и т.п.) ---------- */
/* ---------- Expiry notice on open ---------- */
function expiryNoticeOnOpen(){
  // не показываем поверх полноэкранного входа
  const gate=document.getElementById("loginGate"); if(gate && !gate.classList.contains("hidden")) return;
  if(state.lastExpiryNoticeDate===todayStr()) return;
  const expired = state.stock.filter(s=> s.type==="product" && s.expiry && daysLeft(s.expiry)<0 && Number(s.qty||0)>0);
  const soon    = state.stock.filter(s=>{ if(s.type!=="product"||!s.expiry||!inStock(s)) return false; const d=daysLeft(s.expiry); return d!==null && d>=0 && d<=3; });
  // число единиц для списания — по партиям (как в writeoffExpired), чтобы подпись кнопки совпадала с фактом
  const expiredTargets = state.stock.reduce((n,s)=>{
    if(s.type!=="product") return n;
    if(hasBatches(s)) return n + s.batches.filter(b=>b.expiry && daysLeft(b.expiry)<0 && roundQty(b.qty||0)>0).length;
    return n + ((s.expiry && daysLeft(s.expiry)<0 && Number(s.qty||0)>0)?1:0);
  },0);
  const any = expired.length || soon.length;
  if(any){
    // Системное уведомление (если разрешено), иначе запрос разрешения
    if(false){
      if(Notification.permission==="granted"){
        const parts = [];
        if(expired.length) parts.push(`Просрочено: ${expired.length}`);
        if(soon.length) parts.push(`Скоро истекает: ${soon.length}`);
        notify("⏰ ВахтаХоз", parts.join(" · "));
      } else if(Notification.permission==="default"){
        Notification.requestPermission().catch(()=>{});
      }
    }
    // qty/место для просрочки/скорых сроков с учётом партий
    const qtyFor = (s, predicate) => hasBatches(s)
      ? roundQty(s.batches.filter(b=>b.expiry && predicate(daysLeft(b.expiry))).reduce((a,x)=>a+roundQty(x.qty||0),0))
      : Number(s.qty||0);
    const locFor = (s, predicate) => {
      if(!hasBatches(s)) return s.location||"";
      const matched = s.batches.filter(b=>b.expiry && predicate(daysLeft(b.expiry)));
      const locs = [...new Set(matched.map(b=>b.location).filter(Boolean))];
      return locs.length===1 ? locs[0] : (locs.length>1 ? `${locs.length} мест` : "");
    };
    const html = `
      <button class="sheet-x" data-close aria-label="Закрыть напоминание о сроках годности">×</button>
      <div class="font-bold text-xl mb-3" style="padding-right:48px">${ico("clock",20)} Внимание! Сроки годности</div>
      ${expired.length?`<div class="text-sm opacity-70 mb-1">Просрочено (${expired.length})</div>
      <div class="space-y-2 mb-3">
        ${sortedStock(expired).map(s=>{const d=daysLeft(s.expiry);const q=qtyFor(s,dd=>dd<0);const loc=locFor(s,dd=>dd<0);return `<div class="card flex items-start justify-between gap-2"><span class="flex-1 min-w-0 break-words">${esc(s.name)} <span class="opacity-70">(${fmtQty(q)} ${esc(s.unit||"")}${loc?` · 📍 ${esc(loc)}`:""})</span></span><span class="badge badge-red">Просрочено ${-d} дн.</span></div>`;}).join("")}
      </div>`:""}
      ${soon.length?`<div class="text-sm opacity-70 mb-1">Истекает в ближайшие 3 дня (${soon.length})</div>
      <div class="space-y-2 mb-3">
        ${sortedStock(soon).map(s=>{const d=daysLeft(s.expiry);const txt=d===0?"Сегодня":`${d} дн.`;const q=qtyFor(s,dd=>dd>=0&&dd<=3);const loc=locFor(s,dd=>dd>=0&&dd<=3);return `<div class="card flex items-start justify-between gap-2"><span class="flex-1 min-w-0 break-words">${esc(s.name)} <span class="opacity-70">(${fmtQty(q)} ${esc(s.unit||"")}${loc?` · 📍 ${esc(loc)}`:""})</span></span><span class="badge badge-yellow">${txt}</span></div>`;}).join("")}
      </div>`:""}
      ${expired.length?`<button class="btn btn-danger w-full" data-vh-click="68">${ico("trash")} Списать всю просрочку (${expiredTargets})</button>`:""}
      <button class="btn btn-primary w-full mt-2" data-vh-click="69">Перейти к складу</button>
      <button class="btn btn-ghost w-full mt-2" data-close>Позже</button>
    `;
    openSheet(html);
  }
  state.lastExpiryNoticeDate = todayStr();
  saveState();
}

/* ============================================================
   УВЕДОМЛЕНИЯ: колокольчик в шапке, свой раздел и всплывашки
   ------------------------------------------------------------
   ЧТО ЭТО. Единственное место, где видно «что случилось, пока меня не было»: напоминания
   по задачам, срокам годности и остаткам, а также сообщения о смене, роли и доступе к базам.
   Раньше такого места не было вовсе — разовый toast исчезал через 1,8 секунды и не оставлял
   следа, а модалка про сроки годности показывается один раз в сутки и только про продукты.

   ОТКУДА БЕРУТСЯ ЧИСЛА. Из dashSets() — того же расчёта, что рисует плитки на дашборде.
   Ровно поэтому он и вынесен в отдельную функцию: расхождение «в колокольчике 5, на плитке 3»
   объяснить человеку нечем, а в этом приложении такое уже случалось дважды (см. комментарии
   про allowedTypeKeys в dashSets).

   ЧТО ВСПЛЫВАЕТ, А ЧТО ПРОСТО ЛОЖИТСЯ В СПИСОК. Всплывашка — это «произошло прямо сейчас»:
   поставили на смену, сменили роль, открыли базу, наступил новый день с задачами. Разбор при
   запуске идёт МОЛЧА: иначе каждое открытие приложения встречало бы человека пачкой карточек
   поверх шапки, да ещё и вперемешку с модалкой про сроки годности, которая показывается там же.
   Накопленное видно по цифре на колокольчике — за этим он и нужен.

   ЧЕГО ЗДЕСЬ НЕТ. Фоновой доставки (push) нет: сервер уведомлений не поднят, а обещать
   «придёт на телефон» и не прислать — хуже, чем не обещать. Системные уведомления телефона
   поэтому выключены по умолчанию и работают только пока приложение запущено; так и написано
   в самой настройке.

   СОВМЕСТИМОСТЬ. Ключи localStorage НОВЫЕ (vahtahoz_notifs, vahtahoz_notif_mem) и с NS-префиксом
   канала. Старые сборки их не читают и не пишут, в облачную выгрузку и в резервную копию они не
   попадают — уведомления живут на том телефоне, где произошли, и переносить их некуда.
   ============================================================ */
const NOTIF_KEY = NS+"vahtahoz_notifs";
const NOTIF_MEM_KEY = NS+"vahtahoz_notif_mem";
const NOTIF_MAX = 60;          // дальше не листают; хвост занимает место в localStorage без пользы
let _notifs = null;
let _notifBack = "dashboard";  // куда вернуть по «Назад»: раздел открывают из любого места

function notifLoad(){
  if(_notifs) return _notifs;
  let o = null;
  try{ o = JSON.parse(localStorage.getItem(NOTIF_KEY)||"null"); }catch(_){}
  if(!o || typeof o!=="object" || Array.isArray(o)) o = {};
  // Форму восстанавливаем целиком: битый ключ (чужая запись, оборванная запись при нехватке
  // места) не должен ронять шапку — колокольчик рисуется на каждом render.
  _notifs = {
    v: 1,
    uid: typeof o.uid==="string" ? o.uid : "",
    list: Array.isArray(o.list) ? o.list.filter(n=>n && typeof n==="object" && typeof n.id==="string" && typeof n.k==="string").slice(0,NOTIF_MAX) : [],
    cfg: { pop: !(o.cfg && o.cfg.pop===false), sys: !!(o.cfg && o.cfg.sys) },
  };
  return _notifs;
}
function notifSave(){
  try{ localStorage.setItem(NOTIF_KEY, JSON.stringify(notifLoad())); }
  catch(_){ /* переполнение хранилища: уведомления — расходный материал, теряем молча */ }
}
function notifUnread(){ return notifLoad().list.reduce((n,x)=>n+(x.read?0:1),0); }

/* На телефоне сменился человек — чужие уведомления показывать нельзя (в них имена баз и роли).
   Зовётся перед каждым разбором; пока uid неизвестен (холодный старт, офлайн) не трогаем
   ничего: иначе список стирался бы при каждом запуске без сети. */
function notifOwnerCheck(){
  const u = (typeof cloud!=="undefined" && cloud.profile && cloud.profile.id) || "";
  if(!u) return;
  const s = notifLoad();
  if(s.uid===u) return;
  if(s.uid) s.list = [];
  s.uid = u; notifSave();
}

/* n = {k, t, b, go, ic}. k — ключ повтора: одно и то же событие не должно появляться дважды
   (сводка по задачам за день, повторный разбор через пять минут). Возвращает true, если
   уведомление действительно новое. */
function notifAdd(n, opts){
  opts = opts||{};
  const s = notifLoad();
  if(s.list.some(x=>x.k===n.k)) return false;
  const item = { id: uid(), k: n.k, t: n.t, b: n.b||"", ic: n.ic||"bell", go: n.go||"", ts: new Date().toISOString(), read:false };
  s.list.unshift(item);
  if(s.list.length>NOTIF_MAX) s.list.length = NOTIF_MAX;
  notifSave();
  if(opts.popup){
    // Приложение свёрнуто — карточку внутри него никто не увидит; тогда (и только тогда)
    // отдаём событие системе, если человек это разрешил.
    if(document.hidden){ if(s.cfg.sys) notify("ВахтаХоз · "+item.t, item.b); }
    else if(s.cfg.pop) popupShow(item);
  }
  try{ renderBell(); if(currentView==="notifs") renderNotifs(); }catch(_){}
  return true;
}

/* ---------- колокольчик в шапке ---------- */
function renderBell(){
  const el = document.getElementById("bellChip"); if(!el) return;
  const s = notifLoad();
  const n = notifUnread();
  /* Значок — разметкой (константа в коде), число — только textContent: в счётчик попадает
     произвольная длина, и собирать его склейкой HTML незачем. Тот же приём, что в
     renderFilterChip. */
  el.replaceChildren();
  el.insertAdjacentHTML("afterbegin", cleanView(ico(s.cfg.pop ? "bell" : "bellOff", 21)));
  if(n){
    const b = document.createElement("span");
    b.className = "bell-badge";
    b.textContent = n>99 ? "99+" : String(n);
    el.appendChild(b);
  }
  const open = currentView==="notifs";
  el.className = "btn " + (open ? "btn-primary" : "btn-ghost");
  // Пока раздел открыт, кнопка закрывает его — подпись должна говорить именно это,
  // иначе с озвучкой экрана человек второй раз жмёт «Уведомления» и попадает обратно.
  const aria = open ? "Закрыть уведомления" : (n ? `Уведомления, непрочитанных: ${n}` : "Уведомления");
  el.title = aria; el.setAttribute("aria-label", aria);
}

/* ---------- всплывашки ---------- */
const POPUP_MAX = 3, POPUP_MS = 7000;
function popupShow(item){
  const host = document.getElementById("popups"); if(!host) return;
  if(gateOpen()) return;   // поверх полноэкранного входа всплывашкам делать нечего
  // Больше трёх карточек закрывают собой шапку целиком; старые уходят первыми.
  while(host.children.length >= POPUP_MAX && host.firstElementChild) host.firstElementChild.remove();
  const el = document.createElement("div");
  el.className = "popup";
  // Всё подставляемое — либо константа кода (ico), либо через esc: item.t/item.b собирает
  // только этот файл, но в них попадают имена баз, а их вводит человек.
  el.innerHTML = cleanView(`<span style="flex:none;margin-top:1px;color:var(--accent)">${ico(item.ic||"bell",18)}</span>`
    + `<span style="flex:1;min-width:0"><span class="pu-t" style="display:block">${esc(item.t)}</span>${item.b?`<span class="pu-b">${esc(item.b)}</span>`:""}</span>`
    + `<button class="pu-x" aria-label="Закрыть уведомление">×</button>`);
  let tid = 0;
  const close = ()=>{ clearTimeout(tid); el.remove(); };
  el.querySelector(".pu-x").addEventListener("click", e=>{ e.stopPropagation(); close(); });
  el.addEventListener("click", ()=>{ close(); notifOpenItem(item.id); });
  host.appendChild(el);
  tid = setTimeout(close, POPUP_MS);
}

/* ---------- раздел «Уведомления» ---------- */
function openNotifs(){
  if(gateOpen()) return;
  if(currentView!=="notifs") _notifBack = currentView;
  nav("notifs");
}
function closeNotifs(){ nav(_notifBack||"dashboard"); }
/* Колокольчик — переключатель, а не только вход: нажали второй раз — вернулись туда, откуда
   пришли. Кнопка в шапке подсвечена, пока раздел открыт, и «нажать на подсвеченную, чтобы
   погасить» — то, чего от неё ждут. Строка в «Ещё» и переходы по самим уведомлениям зовут
   openNotifs() напрямую: там повторного нажатия по той же кнопке не бывает. */
function toggleNotifs(){ if(currentView==="notifs") closeNotifs(); else openNotifs(); }

// Куда ведёт нажатие. Список закрытый и повторяет поведение плиток дашборда один в один:
// «Сроки истекают» → navStock('exp14'), «Низкий запас» → navStock('all'). Открой склад
// как-нибудь иначе — человек попадёт в другой набор позиций, чем обещало уведомление.
function notifGo(go){
  if(go==="tasks"){ taskFilter.cat="Все"; nav("tasks"); return; }
  if(go==="exp14"){ navStock("exp14"); return; }
  if(go==="low"){ navStock("all"); return; }
  if(go==="more"){ nav("more"); return; }
}
function notifOpenItem(id){
  const s = notifLoad();
  const it = s.list.find(x=>x.id===id);
  if(!it){ openNotifs(); return; }
  if(!it.read){ it.read = true; notifSave(); }
  if(!it.go){ openNotifs(); return; }
  notifGo(it.go);
  try{ renderBell(); }catch(_){}
}
/* Кнопки «Прочитать всё» здесь нет намеренно: открытый список и есть прочтение (см. конец
   renderNotifs). Кнопка, которая появляется уже после того, как цифра с колокольчика ушла,
   ничего не меняет — только спрашивает сделать то, что уже сделано. */
function notifToggle(){
  const s = notifLoad();
  s.cfg.pop = !s.cfg.pop; notifSave(); renderBell(); renderNotifs();
}
async function notifClear(){
  if(!await confirmSheet("Очистить список уведомлений? Сами задачи, сроки и остатки не изменятся.", {title:"Уведомления", yes:"Очистить", danger:true})) return;
  const s = notifLoad();
  s.list = []; notifSave(); renderBell(); renderNotifs();
  toast("Список очищен");
}
// «12:40» сегодня, «вчера, 12:40», дальше — «01.08, 12:40». Год не пишем: список живёт
// 60 записей и до годовалых уведомлений не доживает.
function notifWhen(ts){
  const d = new Date(ts); if(isNaN(d.getTime())) return "";
  const hm = String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
  const dayKey = x => x.getFullYear()+"-"+x.getMonth()+"-"+x.getDate();
  const now = new Date();
  if(dayKey(d)===dayKey(now)) return hm;
  const y = new Date(now.getTime()-86400000);
  if(dayKey(d)===dayKey(y)) return "вчера, "+hm;
  return String(d.getDate()).padStart(2,"0")+"."+String(d.getMonth()+1).padStart(2,"0")+", "+hm;
}
function renderNotifs(){
  const v = document.querySelector('[data-view="notifs"]'); if(!v) return;
  const s = notifLoad();
  const list = s.list;
  const unread = notifUnread();
  const sysOn = (false) && Notification.permission==="granted" && s.cfg.sys;
  const nRow = (n)=>`<button class="card tap text-left notif ${n.read?"":"unread"}" style="width:100%;display:flex;align-items:flex-start;gap:10px;padding:13px 14px" data-vh-click="70" data-click-0="${esc(String(safeId(n.id)))}">
      <span style="flex:none;margin-top:1px;color:var(--accent)">${ico(n.ic||"bell",18)}</span>
      <span style="flex:1;min-width:0">
        <span class="font-bold" style="display:block;font-size:14px">${esc(n.t)}</span>
        ${n.b?`<span style="display:block;font-size:13px;opacity:.8;margin-top:2px;overflow-wrap:break-word">${esc(n.b)}</span>`:""}
        <span style="display:block;font-size:12px;opacity:.55;margin-top:4px">${esc(notifWhen(n.ts))}</span>
      </span>
    </button>`;
  v.innerHTML = cleanView(`
    <div class="flex items-center gap-2">
      <button class="btn btn-ghost" style="padding:8px 12px;flex:0 0 auto" data-vh-click="71" aria-label="Назад">‹</button>
      <div class="font-bold text-xl" style="flex:1;min-width:0">Уведомления</div>
    </div>
    ${list.length
      ? `<div class="space-y-2">${list.map(nRow).join("")}</div>`
      : `<div class="card text-center opacity-70 text-sm" style="padding:26px 16px">Пока пусто.<br>Здесь будут напоминания о задачах, сроках годности и остатках, а также сообщения о смене, роли и доступе к базам.</div>`}
    <div class="set-group">
      <div class="set-head">Настройки</div>
      <div class="set-list">
        <button class="set-row" data-vh-click="72"><span class="sr-t"><div>Всплывающие подсказки</div><div class="sr-sub">Карточка вверху экрана, пока приложение открыто</div></span><span class="sr-v">${s.cfg.pop?"Вкл":"Выкл"}</span><span class="sr-ch">›</span></button>
        <button class="set-row" data-vh-click="73"><span class="sr-t"><div>Уведомления телефона</div><div class="sr-sub">Только пока приложение запущено: фоновой доставки нет</div></span><span class="sr-v">${sysOn?"Вкл":"Выкл"}</span><span class="sr-ch">›</span></button>
        ${list.length?`<button class="set-row danger" data-vh-click="74"><span class="sr-t"><div>Очистить список</div></span><span class="sr-ch">›</span></button>`:""}
      </div>
    </div>`);
  /* Открыли список — значит прочитали. Пометку ставим ПОСЛЕ отрисовки: полоска «непрочитано»
     остаётся видна на этом экране, а цифра с колокольчика уходит сразу. Так делают почтовые
     клиенты, и это единственный способ не заставлять человека каждый раз жать «Прочитать всё». */
  if(unread){ list.forEach(n=>{ n.read = true; }); notifSave(); }
  try{ renderBell(); }catch(_){}
}

/* ---------- разбор данных: задачи, сроки, остатки ---------- */
/* opts.silent — только положить в список, без всплывашек (запуск приложения; см. шапку блока). */
function notifScan(opts){
  try{
    opts = opts||{};
    if(gateOpen()) return;
    notifOwnerCheck();
    const popup = !opts.silent;
    const d = dashSets();
    const day = d.today;
    /* Права на задачи: пока роли не приехали, берём раскладку прошлого запуска — тот же
       источник, что у cloudGateTasks. Иначе на холодном старте начальник участка, у которого
       задач нет вовсе, получал бы уведомление о чужих задачах. */
    const known = cloud.ready || !loadCloudSess();
    const hints = known ? null : loadGateHints();
    const hideTasks = hints ? !!hints.t : isRestrictedUser();
    if(!hideTasks && (d.todayTasks.length || d.overdueTasks.length)){
      const parts = [];
      if(d.todayTasks.length) parts.push(`на сегодня ${d.todayTasks.length}`);
      if(d.overdueTasks.length) parts.push(`просрочено ${d.overdueTasks.length}`);
      notifAdd({ k:`tasks-${day}`, ic:"checkCircle", t:"Невыполненные задачи", b:parts.join(", "), go:"tasks" }, {popup});
    }
    /* Сводка одна на день, а не по позиции: на складе бывает под четыреста наименований, и
       отдельное уведомление на каждое превратило бы список в стену, которую перестают читать. */
    if(d.expiringSoon.length)
      notifAdd({ k:`exp-${day}`, ic:"clock", t:"Истекают сроки годности", b:`Позиций со сроком 14 дней и меньше: ${d.expiringSoon.length}`, go:"exp14" }, {popup});
    if(d.lowStock.length)
      notifAdd({ k:`low-${day}`, ic:"alert", t:"Низкий запас", b:`Позиций на минимуме или ниже: ${d.lowStock.length}`, go:"low" }, {popup});
  }catch(e){ console.warn("notifScan", e); }
}

/* ---------- разбор членств: смена, роль, доступ к базам ---------- */
/* Зовётся сразу после каждого присвоения cloud.members (вход и обновление членств) — это
   единственные два места, где права меняются, других источников у приложения нет.
   Сравниваем со снимком прошлого раза. Первый заход (и заход другим человеком) — молча
   запоминаем: иначе первое же открытие после обновления выдало бы «вам открыли доступ»
   на каждую базу разом. */
function notifMemberScan(){
  try{
    const u = (cloud.profile && cloud.profile.id) || "";
    if(!u || !cloud.membersLoaded) return;
    notifOwnerCheck();
    const cur = {};
    (cloud.members||[]).forEach(m=>{
      if(!m || !m.base_id) return;
      cur[m.base_id] = { r:m.role||"", a:m.active!==false, c:!!m.can_manage, n:(cloud.bases&&cloud.bases[m.base_id])||"" };
    });
    let prev = null;
    try{ prev = JSON.parse(localStorage.getItem(NOTIF_MEM_KEY)||"null"); }catch(_){}
    const save = ()=>{ try{ localStorage.setItem(NOTIF_MEM_KEY, JSON.stringify({ uid:u, m:cur })); }catch(_){} };
    if(!prev || prev.uid!==u || !prev.m || typeof prev.m!=="object" || Array.isArray(prev.m)){ save(); return; }
    // Метка времени в ключе повтора обязательна: сняли со смены и вернули в тот же день —
    // это два разных события, и второе не должно потеряться как «уже было».
    const stamp = Date.now();
    const nameOf = (bid, snap)=> (cloud.bases&&cloud.bases[bid]) || (snap&&snap.n) || "База";
    for(const bid of Object.keys(cur)){
      const c = cur[bid], p = prev.m[bid];
      const bn = nameOf(bid, c);
      if(!p){
        notifAdd({ k:`m-new-${bid}-${stamp}`, ic:"home", t:"Открыт доступ к базе", b:`«${bn}» · ${roleLabel(c.r)}${c.a?"":" · пока не на смене"}`, go:"more" }, {popup:true});
        continue;
      }
      if(p.a!==c.a)
        notifAdd({ k:`m-shift-${bid}-${stamp}`, ic:c.a?"checkCircle":"alert", t:c.a?"Вы на смене":"Вы сняты со смены", b:`База «${bn}»`, go:"more" }, {popup:true});
      if(p.r!==c.r)
        notifAdd({ k:`m-role-${bid}-${stamp}`, ic:"users", t:"Изменена ваша роль", b:`«${bn}» · ${roleLabel(p.r)} → ${roleLabel(c.r)}`, go:"more" }, {popup:true});
      if(p.c!==c.c)
        notifAdd({ k:`m-mgr-${bid}-${stamp}`, ic:"users", t:c.c?"Вам передано управление базой":"Управление базой снято", b:`«${bn}»`, go:"more" }, {popup:true});
    }
    for(const bid of Object.keys(prev.m)){
      if(cur[bid]) continue;
      notifAdd({ k:`m-off-${bid}-${stamp}`, ic:"alert", t:"Доступ к базе закрыт", b:`«${prev.m[bid].n||"База"}»`, go:"more" }, {popup:true});
    }
    save();
  }catch(e){ console.warn("notifMemberScan", e); }
}

/* Первый разбор — молча и с задержкой: к этому моменту состояние загружено, гейт уже показан
   или уже не нужен, а модалка про сроки годности (400 мс) успела открыться и не будет
   перекрыта карточками. Дальше раз в пять минут — ради смены суток: приложение на вахте
   держат открытым сутками, и «задачи на сегодня» должны появиться сами. */
setTimeout(()=>{ notifScan({silent:true}); try{ renderBell(); }catch(_){} }, 700);
setInterval(()=>{ notifScan(); }, 5*60*1000);
try{ document.addEventListener("visibilitychange", ()=>{ if(!document.hidden) notifScan(); }); }catch(_){}

function openExpiredView(){
  closeSheet();
  stockMode = "stock";
  stockTab = "all";
  stockCat = "";
  // Старый поиск обязан сброситься: он пережил бы переход и мог показать ПУСТОЙ список
  // просрочки («ничего не найдено» при реальных просроченных позициях).
  stockSearch = "";
  stockExpiryFilter = "expired";
  stockLimit = 100;
  nav("stock");
}

async function writeoffExpired(){
  if(!ensureCanEdit()) return;
  // считаем «единицу для списания» точечно:
  //  — для batches-карточек: каждая просроченная партия списывается отдельно (свежие НЕ трогаем)
  //  — для legacy: вся карточка целиком (как раньше)
  const targets = []; // [{it, batch?: b}]
  for(const it of state.stock){
    if(it.type!=="product") continue;
    if(hasBatches(it)){
      for(const b of it.batches){
        if(b.expiry && daysLeft(b.expiry)<0 && roundQty(b.qty||0)>0) targets.push({it, batch:b});
      }
    } else {
      if(it.expiry && daysLeft(it.expiry)<0 && Number(it.qty||0)>0) targets.push({it, batch:null});
    }
  }
  if(!targets.length){ closeSheet(); return; }
  if(!await confirmSheet(`Списать по сроку ${targets.length} ${targets.some(t=>t.batch)?"партий/позиций":"поз."}? Свежие партии НЕ трогаются.`,{danger:true,yes:"Списать"})) return;
  const now = new Date().toISOString();
  state.journals.writeoff = state.journals.writeoff || [];
  let done = 0;
  for(const t of targets){
    // ПЕРЕРЕЗОЛВ по id: ссылки собраны ДО await confirmSheet — pull/смена базы могли пересоздать
    // объекты склада. Работаем только с актуальными; исчезнувшие/уже списанные пропускаем.
    const it = state.stock.find(s=>s.id===t.it.id); if(!it) continue;
    if(t.batch){
      const batch = (it.batches||[]).find(b=>b.id===t.batch.id);
      if(!batch || roundQty(batch.qty||0)<=0 || !(batch.expiry && daysLeft(batch.expiry)<0)) continue;   // партия изменилась/свежая — не трогаем
      const d = daysLeft(batch.expiry);
      state.journals.writeoff.unshift({
        id: uid(), ts: now, productId: it.id, productName: it.name,
        qty: roundQty(batch.qty||0), unit: it.unit||"", stockType: journalStockType(it),
        batchId: batch.id, batchLocation: batch.location||"", batchExpiry: batch.expiry||"",
        note: `Списано по сроку (просрочено ${-d} дн., ${fmtDate(batch.expiry)}${batch.location?", 📍 "+batch.location:""})`
      });
      logOp("WRITEOFF", `${it.name} -${fmtQty(batch.qty)} ${it.unit||""} [партия: ${batch.location||"—"} ⏰ ${fmtDate(batch.expiry)}]`);
      it.batches = it.batches.filter(b=>b.id!==batch.id);
      finalizeBatchMutation(it);
    } else {
      if(hasBatches(it) || !(it.expiry && daysLeft(it.expiry)<0) || Number(it.qty||0)<=0) continue;   // стала партийной/срок изменился — не трогаем
      const d = daysLeft(it.expiry);
      state.journals.writeoff.unshift({
        id: uid(), ts: now, productId: it.id, productName: it.name,
        qty: Number(it.qty||0), unit: it.unit||"", stockType: journalStockType(it),
        note: `Списано по сроку (просрочено ${-d} дн., ${fmtDate(it.expiry)})`
      });
      logOp("WRITEOFF", `${it.name} -${fmtQty(it.qty)} ${it.unit||""} (срок)`);
      const _wasQty = Number(it.qty||0);
      it.qty = 0; it.updatedAt = now;
      // просроченную дату НЕ оставляем: иначе следующий приход поднимал бы остаток вместе с ней
      clearExpiryOnZero(it, _wasQty);
    }
    done++;
  }
  saveState(); closeSheet(); render();
  toast(`Списано: ${done}`);
}

/* ---------- Nav events ---------- */
document.querySelectorAll("#navbar .nav-btn").forEach(b=>b.addEventListener("click",()=>{
  if(b.dataset.nav==="stock") return navStockOrReset();   // повторное нажатие на «Склад» — сброс фильтров
  if(b.dataset.nav==="tasks") return navTasksOrReset();   // то же на «Задачах»
  nav(b.dataset.nav);
}));
document.getElementById("baseChip").addEventListener("click", ()=>openProfilesSheet());
document.getElementById("syncChip").addEventListener("click", ()=>{ if(typeof cloudSyncNow==="function") cloudSyncNow(); });
document.getElementById("filterChip").addEventListener("click", ()=>openFilterSheet());

/* ---------- Global delegation для data-атрибутов (защита от апострофов в именах) ---------- */
document.addEventListener("click", e=>{
  const modeBtn = e.target.closest("[data-stockmode]");
  // Переключили журнал/остатки — счётчик показанных записей начинается заново. Строку поиска НЕ
  // трогаем: она на виду в поле ввода, и «где ещё проходила эта позиция» переключением журналов —
  // штатный сценарий (в отличие от фильтра сроков, который был скрыт и вводил в заблуждение).
  if(modeBtn){ stockMode = modeBtn.dataset.stockmode; stockLimit=100; journalLimit=200; render(); return; }
  /* [data-stocktab] и [data-expfilter] жили тут со времён лент чипов на полотне. Ленты уехали в лист
     фильтров (data-ftab / data-fexp ниже), элементов с этими атрибутами в разметке не осталось —
     обработчики убраны, чтобы делегирование не выглядело живым кодом. */
  const jrMonthBtn = e.target.closest("[data-jrmonth]");
  if(jrMonthBtn){
    journalMonth = jrMonthBtn.dataset.jrmonth; journalLimit = 200; render();
    // тот же атрибут висит на подсказке «найдено во всём архиве» в пустом списке — там лист
    // фильтров не открыт, и открывать его по нажатию не нужно
    if(jrMonthBtn.closest("#sheet")) reopenFilterSheet(openJournalFilterSheet);
    return;
  }
  const jrStatusBtn = e.target.closest("[data-jrstatus]");
  if(jrStatusBtn){
    journalStatus = jrStatusBtn.dataset.jrstatus; journalLimit = 200;
    render(); reopenFilterSheet(openJournalFilterSheet); return;
  }
  if(e.target.closest("[data-jrreset]")){
    journalMonth = null; journalStatus = "all"; journalLimit = 200;
    render(); reopenFilterSheet(openJournalFilterSheet); return;
  }
  /* Выбор в ЛИСТЕ фильтров. Через data-атрибуты, а не inline-onclick: имена категорий приходят от
     пользователя и содержат апострофы. После выбора перерисовываем и экран, и сам лист — иначе
     галочка осталась бы на прежнем пункте. */
  const fTab = e.target.closest("[data-ftab]");
  if(fTab){ stockTab = fTab.dataset.ftab; stockCat=""; stockLimit=100; render(); reopenFilterSheet(openStockFilterSheet); return; }
  const fExp = e.target.closest("[data-fexp]");
  if(fExp){ stockExpiryFilter = fExp.dataset.fexp; stockLimit=100; render(); reopenFilterSheet(openStockFilterSheet); return; }
  const fCat = e.target.closest("[data-fcat]");
  if(fCat){ stockCat = fCat.dataset.fcat; stockLimit=100; render(); reopenFilterSheet(openStockFilterSheet); return; }
  const fTaskCat = e.target.closest("[data-ftaskcat]");
  if(fTaskCat){ taskFilter.cat = fTaskCat.dataset.ftaskcat; render(); reopenFilterSheet(openTaskFilterSheet); return; }
  const fTaskDone = e.target.closest("[data-ftaskdone]");
  if(fTaskDone){ taskFilter.showDone = !taskFilter.showDone; render(); reopenFilterSheet(openTaskFilterSheet); return; }
  /* «Сбросить» — один тап вместо возврата к «Все» в каждой группе по очереди. Лист не закрываем:
     человек чаще всего сбрасывает, чтобы тут же выбрать другое. */
  if(e.target.closest("[data-ftaskreset]")){
    taskFilter.cat = "Все"; taskFilter.showDone = false;
    render(); reopenFilterSheet(openTaskFilterSheet); return;
  }
  if(e.target.closest("[data-fstockreset]")){
    stockTab = "all"; stockExpiryFilter = "all"; stockCat = ""; stockLimit = 100;
    render(); reopenFilterSheet(openStockFilterSheet); return;
  }
  const catAct = e.target.closest("[data-cat-action]");
  if(catAct){
    const a = catAct.dataset;
    if(a.catAction==="rename") renameCategory(a.catType, a.catName);
    else if(a.catAction==="delete") deleteCategory(a.catType, a.catName);
    return;
  }
});

/* Local role checks */
function activeCloudId(){ const p=profiles.list.find(x=>x.id===profiles.activeId); return p?(p.cloudId||null):null; }
function memberOf(cid){ const uid=cloud.profile&&cloud.profile.id; return cloud.members.find(m=>m.base_id===cid && (!uid || m.user_id===uid))||null; }
function activeMember(){
  const cid=activeCloudId(); if(!cid) return null;
  if(cloud.profile && cloud.profile.is_admin) return {can_view_stock:true,can_edit_stock:true,can_view_tasks:true,can_edit_tasks:true};
  return memberOf(cid);
}
// право править склад: вне облака (локальный режим) — всегда да; в облаке — по флагу участника.
// Гард на точках мутации: иначе правка view-only-участника применялась бы локально, не выгружалась
// (cloudPushNow её молча отбрасывает) и затиралась следующим pull — потеря без обратной связи.
// работник СНЯТ СО СМЕНЫ на активной облачной базе (его base_members.active=false). Владелец(is_admin) — никогда.
// Тогда RLS на сервере режет доступ к складу/журналам → делаем базу read-only локально и не долбим сервер бесполезным push (иначе «REST 403»).
function isOffShift(cid){
  cid=cid||activeCloudId(); if(!cid) return false;
  if(cloud.profile && cloud.profile.is_admin) return false;
  const m=memberOf(cid);
  if(m && m.active===false) return true;   // снят со смены
  // удалён с базы / нет орг-доступа: RLS пустой — как off-shift, не затираем локальное
  if(cloud.ready && !m){
    const partyId=(cloud._baseParty||{})[cid];
    const orgOk=(cloud.orgRoles||[]).some(o=>o.active!==false && (o.party_id==null || o.party_id===partyId));
    if(!orgOk) return true;
  }
  return false;
}
/* «Членство НЕИЗВЕСТНО» ≠ «членства НЕТ». Вход состоялся (токен валиден), но base_members/org_roles
   не загрузились — cloudOnLogin ушёл в catch (офлайн-старт на объекте, главный сценарий продукта).
   Раньше это делало облачную базу read-only для ВСЕХ, включая владельца, и показывало ложное
   «Вы сняты со смены»: ensureCanEdit блокировал ввод в 20+ точках до события online.
   Локально это НЕ повод запрещать работу. В облако при этом всё равно ничего не уходит:
   isOffShift() остаётся fail-closed и блокирует push/pull (защита от wipe пустым RLS), а правки
   копятся под dirty и уедут сами, когда членство загрузится. */
function membershipUnknown(){ return !!cloud.ready && !cloud.membersLoaded; }
function canEditStock(){
  /* Принудительный разлогин (истёк refresh-токен, отозван, сменили пароль): cloudSessionExpired
     обнуляет session/profile/members и ready, но cloudId активной базы остаётся. Дальше все ветви
     ниже промахивались (`cloud.ready` уже false), и функция доходила до финального `return true` —
     облачная база становилась редактируемой с экрана входа. Правки при этом даже не помечались
     dirty (cloudMaybePush выходит при !cloud.ready) и молча гибли при следующем pull.
     Проверяем и память, и хранилище: при офлайн-старте сессия лежит только в localStorage,
     и запрещать работу в этом (главном рабочем) сценарии нельзя. */
  if(activeCloudId() && !cloud.session && !loadCloudSess()) return false;
  const m=activeMember();
  if(m) return !!m.can_edit_stock && m.active!==false;
  if(cloud.profile && cloud.profile.is_admin) return true;   // владелец
  // облачный пользователь без членства базы (территориальная/глобальная роль): право правки — по флагу орг-роли,
  // покрывающей эту базу. Бухгалтер (can_edit_stock=false) → только чтение, не правит склад локально.
  if(cloud.ready && (cloud.orgRoles||[]).some(o=>o.active!==false)){
    const cid=activeCloudId(); const partyId=(cloud._baseParty||{})[cid];
    return (cloud.orgRoles||[]).some(o=>o.active!==false && o.can_edit_stock && (o.party_id==null || o.party_id===partyId));
  }
  // связи не было — правим локально, копим dirty, в облако не пушим (см. membershipUnknown)
  if(membershipUnknown()) return true;
  // облако онлайн + активна облачная база, но членства/орг-роли нет (удалили с базы) — НЕ fail-open «локальный режим»
  if(cloud.ready && activeCloudId()) return false;
  return true;   // локальная/офлайн база без облачных ролей — одиночный режим
}
function ensureCanEdit(){ if(!canEditStock()){ toast(isOffShift()?"Вы сняты со смены — редактирование недоступно":"У вас нет прав на редактирование — обратитесь к начальнику участка"); return false; } return true; }

/* ===================== УПРАВЛЕНИЕ УЧАСТНИКАМИ И РОЛЯМИ =====================
   Роль = пресет прав (источник истины для RLS — флаги). Менеджер (can_manage)
   или владелец (is_admin) управляет участниками СВОЕЙ базы. Создание логина и
   сброс пароля — через Edge Function (service_role); роль/active/удаление — напрямую (RLS). */
// rank — лестница иерархии: назначить/выдать можно только роль СТРОГО НИЖЕ своей (совпадает с сервером role_rank).
// В карточке участников БАЗЫ доступны только базовые роли (rank 1-2); партийные/глобальные назначаются через отдельный поток.
const MEMBER_ROLES = [
  { key:"worker",       label:"Хозрабочий",        rank:1, perm:{can_view_stock:true, can_edit_stock:true,  can_view_tasks:true,  can_edit_tasks:true,  can_manage:false} },
  { key:"cook",         label:"Повар",             rank:1, perm:{can_view_stock:true, can_edit_stock:true,  can_view_tasks:true,  can_edit_tasks:true,  can_manage:false} },
  { key:"mechanic",     label:"Механик/Электрик",  rank:1, perm:{can_view_stock:true, can_edit_stock:true,  can_view_tasks:true,  can_edit_tasks:true,  can_manage:false} },
  { key:"site_manager", label:"Начальник участка", rank:2, perm:{can_view_stock:true, can_edit_stock:true,  can_view_tasks:true,  can_edit_tasks:true,  can_manage:true } },
];
// полная лестница рангов (в т.ч. территориальные/глобальные роли — для подписей и вычисления своего ранга)
const ROLE_RANK = { owner:6, general_director:5, director:4, party_chief:3, site_manager:2, worker:1, cook:1, mechanic:1, accounting:1 };
const ROLE_LABELS = { owner:"Владелец", general_director:"Ген. директор", director:"Директор", party_chief:"Начальник партии", site_manager:"Начальник участка", worker:"Хозрабочий", cook:"Повар", mechanic:"Механик/Электрик", accounting:"Бухгалтерия", custom:"Особая" };
const rankOf = (k)=> ROLE_RANK[k] || 0;
const roleLabel = (k)=> (MEMBER_ROLES.find(r=>r.key===k)||{}).label || ROLE_LABELS[k] || k || "—";
// ранг текущего пользователя: владелец=6, иначе макс по глобальным/партийным (org_roles) и по управляемым базам.
function myRank(){
  if(cloud.profile && cloud.profile.is_admin) return 6;
  let r = 0;
  (cloud.orgRoles||[]).forEach(o=>{ if(o.active!==false) r = Math.max(r, rankOf(o.role)); });
  (cloud.members||[]).forEach(m=>{ if(m.active!==false && m.can_manage) r = Math.max(r, rankOf(m.role)||2); });
  return r;
}
// роли, назначаемые текущим пользователем: СТРОГО ниже своего ранга. keepRole — текущую роль участника
// показываем всегда (чтобы её было видно активной), даже если она равна/выше моего ранга.
function assignableRoles(keepRole){
  const mine = myRank();
  return MEMBER_ROLES.filter(r => r.rank < mine || r.key === keepRole);
}
// территориальные/глобальные роли (живут в org_roles). scope: 'party' → нужна партия; 'global' → все базы.
const ORG_ROLES = [
  { key:"party_chief",      label:"Начальник партии", rank:3, scope:"party"  },
  { key:"director",         label:"Директор",          rank:4, scope:"global" },
  { key:"general_director", label:"Ген. директор",     rank:5, scope:"global" },
  { key:"accounting",       label:"Бухгалтерия",       rank:1, scope:"global" },
];
// глобальный управляющий (может назначать директоров/бухгалтерию/нач.партий): владелец или директор+.
function isGlobalManager(){ return !!(cloud.profile && cloud.profile.is_admin) || (cloud.orgRoles||[]).some(o=>o.active!==false && (o.role==="director"||o.role==="general_director") && o.can_manage); }
function assignableOrgRoles(){ const mine=myRank(); return ORG_ROLES.filter(r=>r.rank<mine); }
// раздел «Роли по регионам» доступен тем, кто может выдать хотя бы одну орг-роль (строго ниже своего ранга).
function canManageOrgRoles(){ return isGlobalManager() && assignableOrgRoles().length>0; }
// бухгалтер: сквозная роль (чтение по всем базам). Сводный экран — бухгалтеру и глобальным управляющим.
function isAccountant(){ return (cloud.orgRoles||[]).some(o=>o.active!==false && o.role==="accounting"); }
function canSeeAllBases(){ return isAccountant() || isGlobalManager(); }
function canManageBase(){
  const cid=activeCloudId(); if(!cid) return false;
  if(cloud.profile && cloud.profile.is_admin) return true;
  const m=memberOf(cid);
  if(m && m.active!==false && m.can_manage) return true;
  // партийный/глобальный управляющий: директор/ген.директор (глобально) или начальник партии своей партии
  const partyId = (cloud._baseParty||{})[cid];
  return (cloud.orgRoles||[]).some(o=> o.active!==false && o.can_manage && (o.party_id==null || o.party_id===partyId));
}
/* Импорт JSON в АКТИВНУЮ базу — единственное действие в приложении, которым один файл переписывает
   общие данные бригады: всё, что импортировано, следующим push уезжает всем. Раньше хватало права
   правки склада (то есть любому повару/хозрабочему). Права правки достаточно для прихода-расхода,
   но не для «залить файл поверх базы»: ошибиться файлом легко, отката нет. Поэтому на ОБЛАЧНОЙ базе
   импорт оставлен управляющим (нач. участка+, партийные/директора, владелец аккаунта), на локальной
   базе — как было, это операция уровня телефона. Восстановление файла «все базы» под это правило НЕ
   попадает: оно ничего не выгружает в облако и нужно как раз при пересменке (см. importData). */
function canImportToBase(){
  if(!activeCloudId()) return true;
  return canManageBase();
}
function _rowQty(r){ const b=Array.isArray(r.batches)?r.batches:[]; return b.length ? roundQty(b.reduce((s,x)=>s+roundQty((x&&x.qty)||0),0)) : roundQty(Number(r.qty||0)); }
function _fileSafe(s){ return String(s||"база").replace(/[^0-9A-Za-zА-Яа-яёЁ -]/g,"").trim().replace(/\s+/g,"_")||"база"; }
const cloudDirtyKey = (cid)=>`${NS}vahtahoz_dirty_${cid}`;
// удалить все sync-маркеры базы (dirty + снимки подписей) — при удалении/замене базы, чтобы не копить мусор
function clearBaseSyncKeys(cid){ if(!cid) return; _jrSigCache=null; try{ localStorage.removeItem(cloudDirtyKey(cid)); for(const k of ["stock","stockCounts","stockVals","stockAllowed","jr","jrAllowed","settings"]) localStorage.removeItem(`${NS}vahtahoz_sig_${k}_${cid}`); try{ localStorage.removeItem(`${NS}vahtahoz_viewonly_bak_${cid}`); localStorage.removeItem(`${NS}vahtahoz_typerestrict_bak_${cid}`); }catch(_){} }catch(_){} }
function isRestrictedUser(){
  const m = activeMember();
  if(m) return !m.can_view_tasks;
  if(cloud.profile && cloud.profile.is_admin) return false;
  if(cloud.ready && (cloud.orgRoles||[]).some(o=>o.active!==false)){
    const cid=activeCloudId(); const partyId=(cloud._baseParty||{})[cid];
    const roles=(cloud.orgRoles||[]).filter(o=>o.active!==false && (o.party_id==null || o.party_id===partyId));
    if(roles.length) return !roles.some(o=>o.can_view_tasks);
  }
  return false;
}
// Кухня нужна повару и управляющим (надзор). Скрываем у хозрабочего/механика/бухгалтерии.
// Локальная/офлайн база без облачных ролей — показываем (одиночный режим).
function canSeeKitchen(){
  if(cloud.profile && cloud.profile.is_admin) return true;
  if(canManageBase()) return true;                        // нач.участка+/партийные/глоб. управляющие
  const m = activeMember();
  if(m && m.role==="cook") return true;                   // повар
  const hasCloudRole = !!m || (cloud.orgRoles||[]).some(o=>o.active!==false);
  return !hasCloudRole;                                    // есть облачная роль, но не повар/управляющий → скрыть
}
// блокировка управления базами: либо роль ограничена, либо роль ЕЩЁ НЕ ИЗВЕСТНА (есть сохранённая сессия,
// но cloud.members не загрузились) → fail-safe: до выяснения роли не даём переключать/плодить базы,
// иначе на холодном старте начальник успел бы переключиться на локальную базу в обход ограничений.
function roleBaseLocked(){
  try{
    if(isRestrictedUser()) return true;
    if(!loadCloudSess() || cloud.ready) return false;
    /* РОЛИ ЕЩЁ НЕ ПРИЕХАЛИ. Раньше здесь стоял безусловный запрет — и на слабом канале он держался
       до 25 секунд (столько ждёт общий таймаут загрузки профиля/членств), а человек всё это время
       получал «Переключение баз недоступно для вашей роли»: неправдой про роль на ровном месте.
       Между тем ответ уже есть: cloudGateTasks сохраняет раскладку прошлого запуска ПО uid и
       пишет её только когда права были известны по-настоящему. Берём её — переключение становится
       мгновенным и офлайн, и на «стухшей» связи. Запрет остаётся там, где о человеке неизвестно
       ничего (первый вход на этом телефоне): fail-safe важнее удобства ровно один раз.
       Это не ослабление доступа: сами данные закрыты политиками на сервере, а локальная база
       никаких облачных прав не даёт. */
    const h = loadGateHints();
    return h ? !!h.t : true;
  }catch(_){ return isRestrictedUser(); }
}
function visibleLog(){
  if(!isRestrictedUser()) return state.log;
  return (state.log||[]).filter(l => !String(l.action||"").toUpperCase().startsWith("TASK"));
}

/* статус-бар синхронизации: syncing | offline | synced | error | hidden */
let _syncHideT = null;
function setSyncStatus(kind, text){
  const bar = document.getElementById("syncBar"); const chip = document.getElementById("syncChip");
  if(!bar || !chip) return;
  clearTimeout(_syncHideT);
  if(kind==="hidden" || !cloud.ready || !activeCloudId()){ bar.classList.add("hidden"); bar.classList.remove("busy"); chip.classList.add("hidden"); return; }
  const M = {
    syncing:{ bg:"#0E7C86", icon:"refresh", chip:"refresh", txt:text||"Сохранение в облако…", lbl:"Идёт синхронизация с облаком" },
    offline:{ bg:"#92400e", icon:"cloudOff", chip:"cloudOff", txt:text||"Нет интернета — данные уйдут в облако, когда он появится", lbl:"Нет интернета — нажмите, чтобы повторить синхронизацию" },   /* #b45309 (~4.0:1) → #92400e (~5.9:1): AA для мелкого (12px) текста syncBar, как у .badge-yellow */
    synced: { bg:"#15803d", icon:"check", chip:"check", txt:text||"Сохранено в облаке", lbl:"Сохранено в облаке — нажмите, чтобы синхронизировать" },
    error:  { bg:"#b91c1c", icon:"alert", chip:"alert", txt:text||"Не удалось сохранить — пробуем снова", lbl:"Ошибка синхронизации — нажмите, чтобы повторить" },
  };
  const m = M[kind] || M.syncing;
  bar.style.background = m.bg; bar.innerHTML = cleanView(`${ico(m.icon,14)} ${esc(m.txt)}`);
  chip.innerHTML = cleanView(ico(m.chip,14)); chip.classList.remove("hidden");
  // подпись значка зависит от состояния: глиф меняется (↻/⏳/✓/⚠), а «нажмите, чтобы повторить» должно быть слышно всегда
  chip.title = m.lbl || "Синхронизация с облаком"; chip.setAttribute("aria-label", m.lbl || "Синхронизация с облаком");
  bar.classList.remove("hidden");
  bar.classList.toggle("busy", kind==="syncing");   // анимированный прогресс-бар только при активной синхронизации
  if(kind==="synced"){
    _syncHideT = setTimeout(()=>{ bar.classList.add("hidden"); chip.classList.add("hidden"); }, 1800);
  }
}
const TASKS_DIRTY = NS+"vahtahoz_tasks_dirty";
const TASKS_OWNER = NS+"vahtahoz_tasks_owner";   // uid владельца локальных задач — защита от утечки при смене аккаунта на устройстве
const TASKS_TOMB = NS+"vahtahoz_tasks_del";
function loadTaskTombs(){
  try{ const a=JSON.parse(localStorage.getItem(TASKS_TOMB)||"[]"); return Array.isArray(a)?a.map(String):[]; }catch(_){ return []; }
}
function _saveTaskTombs(arr){ try{ localStorage.setItem(TASKS_TOMB, JSON.stringify(arr)); }catch(_){} }
function tombTask(ids){
  const add=(Array.isArray(ids)?ids:[ids]).filter(x=>x!=null).map(String);
  if(!add.length) return;
  const set=new Set(loadTaskTombs()); add.forEach(id=>set.add(id));
  // не срезаем хвост: недоставленное надгробие терять нельзя — задача воскреснет на pull.
  // В норме список короткий, доставленные снимает dropTaskTombs.
  const arr=[...set];
  if(arr.length>5000) console.warn("tasks tombstones oversized", arr.length);
  _saveTaskTombs(arr);
}
function dropTaskTombs(ids){
  const done=new Set((ids||[]).map(String)); if(!done.size) return;
  const left=loadTaskTombs().filter(id=>!done.has(id));
  _saveTaskTombs(left);
}
/* Снимок подписей задач хранится ПО КАЖДОМУ uid отдельно. Сбрасываем все: при восстановлении из
   файла uid может быть ещё неизвестен (восстановление до входа в облако), а любой уцелевший снимок
   превращает «задач в файле меньше» в «удалить лишние из облака». Ключи не переименовываем — старая
   версия приложения, поднявшаяся из кэша, прочитает пустой снимок ровно так же и тоже не удалит. */
function _clearTasksSig(){
  try{
    const pre = NS+"vahtahoz_sig_tasks_";
    const kill = [];
    for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if(k && k.indexOf(pre)===0) kill.push(k); }
    kill.forEach(k=>{ try{ localStorage.removeItem(k); }catch(_){} });
  }catch(_){}
}
function activeUid(){ return (cloud.session && cloud.session.user && cloud.session.user.id) || null; }
function normalizeState(){
  // Второй рубеж после validateImport: не-объект в массиве (null/строка из битого файла или
  // storage-события) валит renderDashboard на старте — приложение не открывается.
  const objOnly = (a)=> Array.isArray(a) ? a.filter(x=>x && typeof x==="object" && !Array.isArray(x)) : [];
  state.stock = objOnly(state.stock);
  state.tasks = objOnly(state.tasks);
  state.log   = objOnly(state.log);
  if(!state.journals || typeof state.journals!=="object" || Array.isArray(state.journals)) state.journals = emptyJournals();
  for(const k of JOURNAL_KEYS) state.journals[k] = objOnly(state.journals[k]);
  if(!state.categories || typeof state.categories!=="object" || Array.isArray(state.categories)) state.categories = { product:[], household:[], tool:[] };
  for(const k of STOCK_TYPE_KEYS) if(!Array.isArray(state.categories[k])) state.categories[k] = (DEFAULT_CATEGORIES[k]||[]).slice();
  if(!state.locations || typeof state.locations!=="object" || Array.isArray(state.locations)){ state.locations={}; for(const k of STOCK_TYPE_KEYS) state.locations[k]=DEFAULT_LOCATIONS[k].slice(); }
  for(const k of STOCK_TYPE_KEYS){ if(!Array.isArray(state.locations[k])) state.locations[k]=[]; state.locations[k]=uniqClean(state.locations[k]); }   // пустой список мест валиден (места у каждой базы свои)
  ensureTomb();
  // вычитаем надгробия после ре-сида дефолтов — иначе ранее удалённые дефолтные места/категории
  // воскресли бы при storage-событии/импорте (как и в стартовом блоке нормализации)
  for(const k of STOCK_TYPE_KEYS){
    if(state.delLoc[k].length) state.locations[k] = applyTomb(state.locations[k], state.delLoc[k]);
    if(state.delCat[k].length && Array.isArray(state.categories[k])) state.categories[k] = applyTomb(state.categories[k], state.delCat[k]);
  }
  sanitizeStateIds();   // тот же рубеж, что и на старте: id из чужого/старого состояния идут в inline-onclick
  for(const s of state.stock) normalizeStockItem(s);
}
function cloudOnline(){return false}
function notify(){}
function notifToggleSys(){toast("В демо доступны уведомления внутри приложения")}
function cloudCardHtml(){return '<div class="card">Учебные базы работают в памяти этой вкладки. Синхронизация отключена.</div>'}
function checkForUpdate(){toast("Демонстрационная версия")}
function openAboutSheet(){openSheet('<div class="card">ВахтаХоз · Учебный посёлок. Все записи вымышлены. При обновлении страницы изменения исчезнут.</div>')}
function openFaqSheet(){openSheet('<div class="card"><h2>Памятка смены</h2><p>На базе Ручей живут 24 человека, на Перевале 12. Утром кладовщик сверяет партии молока и передаёт повару продукты с ближайшим действующим сроком.</p><p>При выдаче укажите бригаду в примечании. Испорченные продукты оформляйте списанием. Если запас ниже минимума, добавьте позицию в заказ на ближайший завоз в пятницу.</p><p>Перед сдачей смены сверьте журнал с остатками, проверьте возврат инструмента и перенесите незакрытые дела в задачи.</p></div>')}
function openPrivacySheet(){openAboutSheet()}
function openTermsSheet(){openAboutSheet()}
function cleanView(value){return DOMPurify.sanitize(String(value),{USE_PROFILES:{html:true,svg:true},FORBID_TAGS:['style','iframe','object','embed','script','foreignObject','base','form'],FORBID_ATTR:['srcdoc','formaction','href','src','xlink:href']})}
function loadCloudSess(){return null}
function cloudMaybePush(){}
function cloudMaybePushTasks(){}
function cloudGateTasks(){}
async function cloudRefreshRecoveryProfile(){}
function loadSyncSig(){return {}}
function _sigOf(data){return JSON.stringify(data)}
function markDirty(){}
function cloudSyncNow(){toast("В демо синхронизация отключена")}
function cloudDisabled(){throw Error("Облачные операции недоступны в демо")}
const cloudRest=cloudDisabled,cloudRestAll=cloudDisabled,cloudCallFn=cloudDisabled,cloudActivate=cloudDisabled,cloudPull=cloudDisabled;
function parseBackup(raw){
  return JSON.parse(raw,(key,value)=>{
    if(['__proto__','constructor','prototype'].includes(key) || (key==='cloudId' && value)) throw Error('Нужна локальная учебная копия');
    return value;
  });
}

const actions=[
function(event){toggleNotifs()},
function(event){dismissOnboarding()},
function(event){taskFilter.cat='Все';nav('tasks')},
function(event){navStock('exp14')},
function(event){navStock('all')},
function(event){nav('kitchen')},
function(event){openTaskEdit()},
function(event){openStockEdit(null,this.getAttribute("data-click-0"))},
function(event){event.stopPropagation();toggleTaskItem(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();toggleTaskItem(this.getAttribute("data-keydown-0"),this.getAttribute("data-keydown-1"))}},
function(event){toggleTask(this.getAttribute("data-click-0"))},
function(event){openTaskEdit(this.getAttribute("data-click-0"))},
function(event){moveTask(this.getAttribute("data-click-0"),-1)},
function(event){moveTask(this.getAttribute("data-click-0"),1)},
function(event){this.parentNode.querySelectorAll('.chip').forEach(x=>x.classList.remove('active'));this.classList.add('active');},
function(event){deleteTask(this.getAttribute("data-click-0"))},
function(event){saveTask(this.getAttribute("data-click-0"))},
function(event){exportJournalsMonth('...')},
function(event){openOpEdit(this.getAttribute("data-click-0"))},
function(event){openReceiptImportSheet()},
function(event){exportJournalsMonth(this.getAttribute("data-click-0"))},
function(event){openFilterSheet()},
function(event){orderReceive(this.getAttribute("data-click-0"))},
function(event){editOp(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){deleteOp(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){saveOp(this.getAttribute("data-click-0"))},
function(event){downloadReceiptTemplate()},
function(event){importReceiptsExcel(event)},
function(event){saveOpEdit(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){event.stopPropagation()},
function(event){openStockEdit(this.getAttribute("data-click-0"))},
function(event){quickAdjust(this.getAttribute("data-click-0"),+1)},
function(event){quickAdjust(this.getAttribute("data-click-0"),-1)},
function(event){openMove(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){openBatchEdit(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){deleteBatch(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){openMove(this.getAttribute("data-click-0"),'')},
function(event){openBatchAdd(this.getAttribute("data-click-0"))},
function(event){addLocChip(this,this.getAttribute("data-click-0"))},
function(event){deleteStock(this.getAttribute("data-click-0"))},
function(event){saveStock(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){saveBatch(this.getAttribute("data-click-0"))},
function(event){saveBatchEdit(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){document.getElementById('mvq').value=this.getAttribute("data-click-0")},
function(event){doMove(this.getAttribute("data-click-0"),this.getAttribute("data-click-1"))},
function(event){addCategory(this.getAttribute("data-click-0"))},
function(event){resetChecklist()},
function(event){toggleCheck(this.getAttribute("data-change-0"),this.checked)},
function(event){removeCheck(this.getAttribute("data-click-0"))},
function(event){addCheck()},
function(event){setTheme('light')},
function(event){setTheme('dark')},
function(event){setTheme('system')},
function(event){exportXlsx()},
function(event){exportCsv()},
function(event){exportXlsxFiltered()},
function(event){exportData()},
function(event){exportAllProfiles()},
function(event){importData(event)},
function(event){closeFiles()},
function(event){clearLog();closeSheet()},
function(event){cloudSyncNow()},
function(event){freeStorageJunk()},
function(event){closeSheet();openBackupSheet()},
function(event){closeSheet();openProfilesSheet()},
function(event){this.classList.toggle('active');},
function(event){doPendingSave()},
function(event){_pendingSave=null;closeSheet()},
function(event){writeoffExpired()},
function(event){openExpiredView()},
function(event){notifOpenItem(this.getAttribute("data-click-0"))},
function(event){closeNotifs()},
function(event){notifToggle()},
function(event){notifToggleSys()},
function(event){notifClear()},
function(event){openProfilesSheet()},
function(event){openCloudSheet()},
function(event){openNotifs()},
function(event){cloudSyncNow()},
function(event){cloudSyncNow()},
function(event){cloudSyncNow()},
function(event){cloudSyncNow()},
function(event){cloudSyncNow()},
function(event){cloudSyncNow()},
function(event){openStockReconcileSheet()},
function(event){openLocationsEdit()},
function(event){openCategoriesEdit()},
function(event){openFiles('Export')},
function(event){openFiles('Backup')},
function(event){openFiles('Import')},
function(event){mergeCatalogs()},
function(event){openJournalSheet()},
function(event){openStorageSheet()},
function(event){checkForUpdate()},
function(event){openAboutSheet()},
function(event){openFaqSheet()},
function(event){openPrivacySheet()},
function(event){openTermsSheet()},
function(event){wipeAll()}];
const events=['change', 'click', 'keydown'];
function bindActions(){
  for(const name of events){
    const attr='data-vh-'+name;
    for(const node of document.querySelectorAll('['+attr+']')){
      const handler=actions[Number(node.getAttribute(attr))];
      node.removeAttribute(attr);
      if(typeof handler==='function') node.addEventListener(name,handler);
    }
  }
}
new MutationObserver(bindActions).observe(document.body,{childList:true,subtree:true});
bindActions();
applyTheme();
nav("dashboard");
hideSplash();
parent.postMessage('rendered', new URL(document.URL).origin);
