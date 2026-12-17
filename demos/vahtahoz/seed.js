// Fictional shift records only. Dates roll forward with each new visit.
function seedDemo() {
  if (localStorage.getItem(STORE_KEY)) return;
  const stamp = (days, hour=8) => {
    const d = new Date();
    d.setDate(d.getDate()+days);
    d.setHours(hour,0,0,0);
    return d.toISOString();
  };
  const day = n => stamp(n,12).slice(0,10);
  const list = [{id:'north',name:'Ручей'}, {id:'ridge',name:'Перевал'}];
  const tasks = [
    ['Склад','Ручей. Сверить партии молока',0,'07:30','День',['Пересчитать пакеты в холодильнике','Передать повару ближайшую по сроку партию']],
    ['База','Перевал. Принять машину снабжения',0,'14:00','Неделя',['Сверить накладную','Отметить приход','Вернуть пустую тару']],
    ['Кухня','Ручей. Уточнить число порций на ужин',0,'13:00','День'],
    ['Баня','Пополнить запас мыла в раздевалке',-1,'17:00','Нет'],
    ['Склад','Передать заявку на крупы и перчатки',1,'10:00','Неделя'],
    ['База','Проверить заряд раций перед пересменкой',2,'18:00','Нет'],
    ['Кухня','Записать показания холодильников',0,'06:30','День']
  ].map(([category,title,d,time,repeat,steps=[]],i)=>({
    id:'task'+i,title,category,due:day(d),time,repeat,order:i,priority:i<2?'Высокий':'Средний',
    createdAt:stamp(-3),done:i===6,items:steps.map((text,j)=>({id:'step'+i+j,text,done:i+j===0}))
  }));
  localStorage.setItem(TASKS_KEY,JSON.stringify(tasks));
  localStorage.setItem(NS+'vahtahoz:profiles',JSON.stringify({activeId:list[0].id,list}));
  localStorage.setItem(NS+'vahtahoz_onboarded','1');
  for(const [index,site] of list.entries()){
    const data=structuredClone(defaultState);
    data.tasks=tasks;
    data.locations={product:['Сухой склад','Холодильник','Овощехранилище','Морозильник'],
      household:['Хозблок','Прачечная'],tool:['Мастерская','Комната выдачи']};
    function add(type,cat,place,name,unit,count,min,days,note,issued=0,lost=0){
      const id=site.id+data.stock.length;
      const qty=index?Math.ceil(count*0.52):count;
      const location=data.locations[type][place];
      const expiry=days==null?'':day(days);
      const createdAt=stamp(-5);
      const item={id,type,name,unit,qty,minStock:index?Math.ceil(min/2):min,category:data.categories[type][cat],location,expiry,note,createdAt};
      data.stock.push(item);
      function record(kind,amount,ts,detail,batch){
        const row={id:id+kind+(batch?.id||''),ts,productId:id,productName:name,qty:amount,unit,stockType:type,note:detail};
        if(batch) Object.assign(row,{batchId:batch.id,batchLocation:location,batchExpiry:batch.expiry});
        data.journals[kind].push(row);
        data.log.push({ts,action:({receipt:'IN',issue:'OUT',writeoff:'WRITEOFF',order:'ORDER'})[kind],detail:name+' · '+amount+' '+unit+' · '+detail});
      }
      if(name==='Молоко 3,2%'){
        const first=Math.floor(qty/3);
        item.batches=[first,qty-first].map((q,i)=>({id:id+'p'+i,qty:q,location,expiry:i?day(5):expiry,note:i?'Новая поставка':'На завтрак',createdAt:i?stamp(-1):createdAt}));
        for(const b of item.batches) record('receipt',b.qty,b.createdAt,'Молочная продукция',b);
      }else record('receipt',qty+issued+lost,createdAt,'Завоз по накладной '+(index?214:213));
      if(issued) record('issue',issued,stamp(-2,11),type==='product'?'Кухня, обед':'Бригада № 2');
      if(lost) record('writeoff',lost,stamp(-1,15),'Повреждение при разгрузке, акт № 4');
      if(qty<item.minStock) record('order',2*item.minStock-qty,stamp(-1,17),'К ближайшему завозу');
    }
    const food=(...args)=>add('product',...args);
    food(3,1,'Молоко 3,2%','л',24,12,1,'Сначала выдать старшую партию');
    food(3,1,'Творог 5%','кг',4,3,-1,'Отложен для списания');
    food(3,1,'Масло сливочное','кг',6,3,14,'Верхняя полка',2);
    food(1,0,'Гречка','кг',7,12,180,'Стеллаж А2',5);
    food(1,0,'Рис длиннозёрный','кг',28,10,212,'Стеллаж А1',4);
    food(1,0,'Хлопья овсяные','кг',14,8,90,'На завтрак',3);
    food(2,0,'Макароны','кг',32,12,250,'Коробки по 4 кг',8);
    food(0,0,'Тушёнка говяжья','шт',46,24,342,'Резерв бригады',12,2);
    food(5,0,'Чай чёрный','пач',16,8,114,'По 100 пакетиков',2);
    food(9,0,'Сахар','кг',23,10,340,'Контейнер № 3',2);
    food(6,2,'Картофель','кг',84,40,28,'Сетка у входа',14,2);
    food(6,2,'Морковь','кг',12,8,12,'Ящик № 2',3);
    food(14,3,'Филе куриное','кг',36,18,80,'Секция 2',8);
    food(3,1,'Кефир','л',6,8,2,'На полдник',8);
    add('household',0,1,'Стиральный порошок','кг',18,6,null,'Для постельного белья',3);
    add('household',1,0,'Швабра','шт',4,2,null,'Цветная маркировка');
    add('household',2,0,'Мешки для мусора 120 л','рул',9,5,null,'По 10 шт.',3);
    add('household',0,0,'Мыло жидкое','л',4,5,null,'Для дозаторов',2);
    add('tool',0,0,'Шуруповёрт 18 В','шт',3,2,null,'Два аккумулятора в комплекте',1);
    add('tool',1,0,'Ключ разводной','шт',5,2,null,'Ящик № 3');
    add('tool',5,1,'Перчатки рабочие','пар',8,20,null,'Размер 10',12);
    add('tool',4,0,'Удлинитель 25 м','шт',4,2,null,'Катушка',1);
    for(const rows of [...Object.values(data.journals),data.log]) rows.sort((a,b)=>b.ts.localeCompare(a.ts));
    localStorage.setItem(index?STORE_KEY+'::'+site.id:STORE_KEY,JSON.stringify(data));
  }
}
