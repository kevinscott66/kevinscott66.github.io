"use strict";
(() => {
  // Артикул, название и категория. Цены хранятся вместе со ссылками.
  const inventory = {
    c40: ["Свободная чёрная зипка", 0],
    c70: ["Футболка с принтом", 0],
    d23: ["Чёрные бэгги с подворотами", 1],
    17: ["Ремень с крупной пряжкой", 3],
    f73: ["Чёрные кеды на толстой подошве", 2],
    3113: ["Полосатый свитер", 0],
    3101: ["Чёрная мини-юбка", 1],
    a73: ["Чёрные гетры", 3],
    c64: ["Белые кеды с тёмными деталями", 2],
    f50: ["Сумка через плечо с мордочкой", 3],
    a90: ["Чёрные банты", 3],
    a102: ["Белый лонгслив с крестами", 0],
    3104: ["Чёрная мини-юбка в складку", 1],
    3210: ["Полосатые гольфы", 3],
    3125: ["Белые пушистые гетры", 3],
    2720: ["Чёрные туфли на платформе", 2],
    b13: ["Кепка с декором", 3],
    b00: ["Чёрные митенки", 3],
    40: ["Ремень с заклёпками", 3],
    b24: ["Подвеска на шнурке", 3],
    b34: ["Чёрное худи с принтом", 0],
    d22: ["Серые свободные джинсы", 1],
    c102: ["Чёрные ботинки с металлическим носком", 2],
    310: ["Чёрная футболка с принтом", 0],
    b42: ["Белый лонгслив", 0],
    b51: ["Синие бэгги с рисунком", 1],
    b60: ["Чёрные кеды с белой шнуровкой", 2],
    b70: ["Чёрная кепка", 3],
    501: ["Тёмные очки", 3],
    b80: ["Зипка с меховой отделкой", 0],
    1546: ["Широкие чёрные брюки", 1],
    f32: ["Чёрные скейт-кеды", 2],
    b91: ["Чёрный кроп-топ со звездой", 0],
    3130: ["Колготки с рисунком", 3],
    "61_5": ["Чёрные пушистые гетры", 3],
    2540: ["Чёрная обувь на платформе", 2],
    c43: ["Чёрная зипка", 0],
    d83: ["Сумка-игрушка", 3],
    e1926: ["Чёрный чокер", 3],
    f65: ["Серая зипка с вышивкой", 0],
    394: ["Широкие голубые джинсы", 1],
    1620: ["Светлые кеды", 2],
    1284: ["Брелок на джинсы", 3],
    c54: ["Чёрная объёмная кофта", 0],
    3106: ["Чёрная мини-юбка", 1],
    2680: ["Чёрные ботинки на платформе", 2],
    f02: ["Чёрные колготки", 3],
    252: ["Белая футболка оверсайз", 0],
    r5: ["Чёрные ботинки на массивной подошве", 2],
    3202: ["Чёрная зипка с белым принтом", 0],
    f92: ["Колготки в сетку", 3],
    h3151: ["Белые ботинки на платформе", 2],
    c15: ["Чёрный лонгслив с графикой", 0],
    c00: ["Карго с контрастной строчкой", 1],
    5: ["Светлые заколки", 3],
    c31: ["Чёрная сумка с белым рисунком", 3],
    c80: ["Тёмный джемпер в полоску", 0],
    f40: ["Чёрные полуботинки на платформе", 2],
    g752: ["Чёрная объёмная куртка", 0],
    d24: ["Широкие серые джинсы", 1],
    a61: ["Тёмные полуботинки на высокой подошве", 2],
    d02: ["Чёрно-серебристые наушники", 3],
    a12: ["Тонкая цепочка", 3],
    a42: ["Чёрный ремень с пряжкой", 3],
    d30: ["Подвеска на джинсы", 3],
    850: ["Тёмная футболка с графикой", 0],
    290: ["Чёрный лонгслив", 0],
    395: ["Чёрные широкие джинсы", 1],
    d64: ["Браслет с шипами", 3],
    f105: ["Рваные серые джинсы", 1],
    114: ["Чёрная сумка через плечо", 3],
    268: ["Чёрная футболка", 0],
  };
  const legacyIds = {
    "0_0": "c40",
    "0_1": "c70",
    "0_2": "d23",
    "0_3": "17",
    "0_4": "f73",
    "1_0": "3113",
    "1_1": "3101",
    "1_2": "a73",
    "1_3": "c64",
    "1_4": "f50",
    "1_5": "a90",
    "2_0": "a102",
    "2_1": "3104",
    "2_2": "3210",
    "2_3": "3125",
    "2_4": "2720",
    "2_5": "b13",
    "2_6": "b00",
    "2_7": "40",
    "2_8": "b24",
    "3_0": "b34",
    "3_1": "d22",
    "3_2": "c102",
    "4_0": "310",
    "4_1": "b42",
    "4_2": "b51",
    "4_3": "b60",
    "4_4": "b70",
    "4_5": "501",
    "5_0": "b80",
    "5_1": "1546",
    "5_2": "f32",
    "6_0": "b91",
    "6_1": "3104",
    "6_2": "3130",
    "6_3": "61_5",
    "6_4": "2540",
    "6_5": "c43",
    "6_6": "d83",
    "6_7": "e1926",
    "7_0": "f65",
    "7_1": "394",
    "7_2": "1620",
    "7_3": "1284",
    "8_0": "c54",
    "8_1": "3106",
    "8_2": "61_5",
    "8_3": "2680",
    "8_4": "f02",
    "9_0": "252",
    "9_1": "1546",
    "9_2": "r5",
    "10_0": "3202",
    "10_1": "b91",
    "10_2": "f92",
    "10_3": "h3151",
    "11_0": "c15",
    "11_1": "c00",
    "11_2": "5",
    "11_3": "c31",
    "12_0": "c80",
    "12_1": "1546",
    "12_2": "40",
    "12_3": "f40",
    "13_0": "g752",
    "13_1": "d24",
    "13_2": "a61",
    "13_3": "d02",
    "13_4": "a12",
    "13_5": "a42",
    "13_6": "d30",
    "14_0": "850",
    "14_1": "290",
    "14_2": "395",
    "14_3": "d64",
    "14_4": "f40",
    "15_0": "c40",
    "15_1": "f105",
    "15_2": "501",
    "15_3": "114",
    "15_4": "268",
  };
  const collections = [
    [
      "c40",
      "c70",
      "d23",
      "17",
      "f73",
      "b34",
      "d22",
      "c102",
      "f65",
      "394",
      "1620",
      "1284",
    ],
    [
      "c40",
      "c70",
      "d23",
      "17",
      "f73",
      "3113",
      "3101",
      "a73",
      "c64",
      "f50",
      "a90",
      "a102",
      "3104",
      "3210",
      "3125",
      "2720",
      "b13",
      "b00",
      "40",
      "b24",
    ],
  ];
  // Карточки из поиска. Стоимость и остатки площадок не импортируются.
  const shopping = {
    5: {
      query: "заколки с цепочками серебристые y2k",
      url: "https://www.wildberries.ru/catalog/1469728759/detail.aspx",
      price: 160,
      via: "Поиск",
    },
    17: {
      query: "ремень черный овальная пряжка стразы",
      url: "https://www.wildberries.ru/catalog/797171520/detail.aspx",
      price: 1494,
      via: "Яндекс Товары",
    },
    40: {
      query: "ремень черный металлические заклепки",
      url: "https://www.wildberries.ru/catalog/2353872470/detail.aspx",
      price: 275,
      via: "Поиск",
    },
    114: {
      query: "сумка багет черная цепи люверсы",
      url: "https://market.yandex.ru/card/sumka-tout/5883753462",
      price: 4389,
      via: "Яндекс Товары",
    },
    252: {
      query: "Acid Running Белая футболка оверсайз",
      url: "https://www.lamoda.ru/p/mp002xb08hts/clothes-ostin-futbolka/",
      price: 828,
      via: "Яндекс Товары",
    },
    268: {
      query: "Carhartt WIP Chase Чёрная футболка",
      url: "https://market.yandex.ru/card/carhartt-wip-ss-chase-t-shirt-48-50/5102887739",
      model: true,
      price: 8041,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    290: {
      query: "Arc’teryx Kragg Чёрный лонгслив",
      url: "https://www.wildberries.ru/catalog/815183641/detail.aspx",
      price: 795,
      via: "Яндекс Товары",
      promo: true,
    },
    310: {
      query: "Carhartt WIP Frontier Чёрная футболка с принтом",
      url: "https://www.wildberries.ru/catalog/1618851086/detail.aspx",
      price: 991,
      via: "Яндекс Товары",
    },
    394: {
      query: "Nudie Jeans Rad Rufus Широкие голубые джинсы",
      url: "https://brandshop.ru/goods/511759/114539-indigo-blues/",
      model: true,
      price: 18690,
      via: "Магазин",
    },
    395: {
      query: "Nudie Jeans Rad Rufus Чёрные широкие джинсы",
      url: "https://www.ozon.ru/product/dzhinsy-levi-s-501-original-fit-5356344591/",
      price: 12742,
      via: "Яндекс Товары",
    },
    501: {
      query: "Killstar Mia Тёмные очки",
      url: "https://www.wildberries.ru/catalog/936484228/detail.aspx",
      price: 3140,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    850: {
      query: "Broken Promises Тёмная футболка с графикой",
      url: "https://www.wildberries.ru/catalog/221621601/detail.aspx",
      price: 1028,
      via: "Яндекс Товары",
    },
    1284: {
      query: "брелок на джинсы с подвесками",
      url: "https://www.wildberries.ru/catalog/1659211351/detail.aspx",
      price: 414,
      via: "Яндекс Товары",
      promo: true,
    },
    1546: {
      query: "Stan Ray Wide 5 Широкие чёрные брюки",
      url: "https://spb.yapokupayu.ru/products/variations/481601-152872669",
      model: true,
      price: 10990,
      via: "Поиск",
    },
    1620: {
      query: "adidas handball spezial бежевые замша",
      url: "https://market.yandex.ru/card/adidas-originals-handball-spezial-skateboard-shoes-mens-ecru-415/5104139854",
      model: true,
      price: 11582,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    2540: {
      query: "Demonia V-Creeper-518 Чёрная обувь на платформе",
      url: "https://www.wildberries.ru/catalog/459880351/detail.aspx",
      price: 3737,
      via: "Яндекс Товары",
      promo: true,
    },
    2680: {
      query: "Demonia Assault-72 Чёрные ботинки на платформе",
      url: "https://www.wildberries.ru/catalog/1582320719/detail.aspx",
      price: 7330,
      via: "Яндекс Товары",
    },
    2720: {
      query: "Demonia Camel-17 Чёрные туфли на платформе",
      url: "https://urbanator.ru/products/bosonozhki-demonia-camel-17-1875",
      model: true,
      price: 13120,
      via: "Магазин",
    },
    3101: {
      query: "мини юбка черная totoday",
      url: "https://www.wildberries.ru/catalog/322399049/detail.aspx",
      price: 806,
      via: "Яндекс Товары",
      promo: true,
    },
    3104: {
      query: "черная мини юбка в складку",
      url: "https://www.ozon.ru/product/yubka-gloria-jeans-shkola-2099873758/",
      price: 721,
      via: "Яндекс Товары",
      promo: true,
    },
    3106: {
      query: "мини юбка черная плиссированная",
      url: "https://www.wildberries.ru/catalog/1272048838/detail.aspx",
      price: 1421,
      via: "Яндекс Товары",
    },
    3113: {
      query: "свитер оверсайз черно серый полоска",
      url: "https://www.wildberries.ru/catalog/1677361070/detail.aspx",
      price: 1734,
      via: "Яндекс Товары",
    },
    3125: {
      query: "Белые пушистые гетры",
      url: "https://www.wildberries.ru/catalog/1597594115/detail.aspx",
      price: 720,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    3130: {
      query: "колготки черные рисунок сетка",
      url: "https://www.wildberries.ru/catalog/2477896426/detail.aspx",
      price: 206,
      via: "Поиск",
    },
    3202: {
      query: "зипка черная белый принт на спине",
      url: "https://www.wildberries.ru/catalog/1589214148/detail.aspx",
      price: 1962,
      via: "Яндекс Товары",
      promo: true,
    },
    3210: {
      query: "черные гольфы две белые полоски",
      url: "https://www.wildberries.ru/catalog/1253469439/detail.aspx",
      price: 370,
      via: "Яндекс Товары",
    },
    c40: {
      query: "свободная черная зипка",
      url: "https://www.wildberries.ru/catalog/885009520/detail.aspx",
      price: 2263,
      via: "Яндекс Товары",
      promo: true,
    },
    d23: {
      query: "Dark Alloy Super Baggy Чёрные бэгги с подворотами",
      url: "https://www.wildberries.ru/catalog/1186526012/detail.aspx",
      price: 2268,
      via: "Яндекс Товары",
      promo: true,
    },
    f73: {
      query: "Vans Knu Skool Triple Black",
      url: "https://www.ozon.ru/product/kedy-vans-knu-skool-4528427803/",
      model: true,
      price: 3359,
      via: "Яндекс Товары",
      promo: true,
    },
    a73: {
      query: "черные вязаные гетры",
      url: "https://www.wildberries.ru/catalog/791720236/detail.aspx",
      price: 548,
      via: "Яндекс Товары",
      promo: true,
    },
    c64: {
      query: "adidas Superstar EG4958",
      url: "https://www.wildberries.ru/catalog/1023982099/detail.aspx",
      price: 2169,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    f50: {
      query: "плюшевая сумка черный медведь через плечо",
      url: "https://www.wildberries.ru/catalog/1024147931/detail.aspx",
      price: 905,
      via: "Яндекс Товары",
      promo: true,
    },
    a90: {
      query: "заколки черные банты парные",
      url: "https://www.wildberries.ru/catalog/361691280/detail.aspx",
      price: 804,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    a102: {
      query: "Белый лонгслив с крестами",
      url: "https://www.wildberries.ru/catalog/533178343/detail.aspx",
      price: 1282,
      via: "Яндекс Товары",
    },
    b13: {
      query: "черная кепка с люверсами",
      url: "https://www.wildberries.ru/catalog/1339077799/detail.aspx",
      price: 1220,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    b00: {
      query: "черные митенки в рубчик",
      url: "https://www.lamoda.ru/p/mp002xw1nan5/accs-befree-mitenki/",
      price: 949,
      via: "Яндекс Товары",
    },
    b24: {
      query: "кулон крест черный шнурок",
      url: "https://www.wildberries.ru/catalog/577492279/detail.aspx",
      price: 637,
      via: "Яндекс Товары",
      promo: true,
    },
    b34: {
      query: "Deadmen Skull Чёрное худи с принтом",
      url: "https://www.wildberries.ru/catalog/1460409212/detail.aspx",
      price: 1664,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    d22: {
      query: "Bershka Super Baggy Серые свободные джинсы",
      url: "https://www.wildberries.ru/catalog/1400853714/detail.aspx",
      price: 3247,
      via: "Яндекс Товары",
      promo: true,
    },
    c102: {
      query: "Balenciaga Bulldozer Чёрные ботинки с металлическим носком",
      url: "https://www.ozon.ru/product/botinki-new-rock-new-rock-4462914138/",
      price: 2890,
      via: "Яндекс Товары",
    },
    b42: {
      query: "Fruit of the Loom Белый лонгслив",
      url: "https://www.ozon.ru/product/longsliv-1381524661/",
      price: 1878,
      via: "Поиск",
    },
    b51: {
      query: "джинсы синие baggy принт граффити",
      url: "https://www.wildberries.ru/catalog/1341883840/detail.aspx",
      price: 2318,
      via: "Яндекс Товары",
    },
    b60: {
      query: "Vans Old Skool черный белый классика",
      url: "https://www.ozon.ru/product/kedy-vans-old-skool-vd3hy28-chernye-544011673/",
      model: true,
      price: 7377,
      via: "Яндекс Товары",
      promo: true,
    },
    b70: {
      query: "черная бейсболка без надписей",
      url: "https://www.ozon.ru/product/beysbolka-2061355958/",
      price: 159,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    b80: {
      query: "черная зипка с меховым капюшоном",
      url: "https://www.wildberries.ru/catalog/1796416912/detail.aspx",
      price: 5097,
      via: "Яндекс Товары",
    },
    f32: {
      query: "DC Court Graffik black black",
      url: "https://gosneakers.ru/ds-court-graffik-black/",
      model: true,
      price: 9990,
      via: "Магазин",
    },
    b91: {
      query: "черный кроп топ белая звезда",
      url: "https://www.ozon.ru/product/top-photosensitivity-topiki-1-sht-1832988658/",
      price: 1108,
      via: "Яндекс Товары",
      promo: true,
    },
    "61_5": {
      query: "черные пушистые гетры",
      url: "https://www.wildberries.ru/catalog/231298201/detail.aspx",
      price: 1500,
      via: "Поиск",
    },
    c43: {
      query: "черная зипка худи",
      url: "https://www.wildberries.ru/catalog/908014628/detail.aspx",
      price: 1535,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    d83: {
      query: "Kuromi плюшевая сумка через плечо фиолетовая",
      url: "https://www.wildberries.ru/catalog/363198287/detail.aspx",
      price: 715,
      via: "Яндекс Товары",
      promo: true,
    },
    e1926: {
      query: "черный чокер кольцо металл",
      url: "https://www.wildberries.ru/catalog/1153441234/detail.aspx",
      price: 553,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    f65: {
      query: "Dime Cursive Серая зипка с вышивкой",
      url: "https://www.wildberries.ru/catalog/266415515/detail.aspx",
      price: 4268,
      via: "Яндекс Товары",
    },
    c54: {
      query: "черное худи оверсайз",
      url: "https://www.wildberries.ru/catalog/117672282/detail.aspx",
      price: 1578,
      via: "Яндекс Товары",
      promo: true,
    },
    f02: {
      query: "черные колготки плотные",
      url: "https://www.wildberries.ru/catalog/259123748/detail.aspx",
      price: 752,
      via: "Поиск",
    },
    r5: {
      query: "New Rock M-106-S1 Чёрные ботинки на массивной подошве",
      url: "https://urbanator.ru/products/botinki-new-rock-m-106-s120-1333",
      price: 39900,
      via: "Магазин",
    },
    f92: {
      query: "H&M Колготки в сетку",
      url: "https://www.wildberries.ru/catalog/29511645/detail.aspx",
      price: 427,
      via: "Поиск",
    },
    h3151: {
      query: "Demonia Ashes-55 Белые ботинки на платформе",
      url: "https://www.wildberries.ru/catalog/1629068484/detail.aspx",
      price: 3648,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    c15: {
      query: "Чёрный лонгслив с графикой",
      url: "https://www.ozon.ru/product/longsliv-syjwy-futbolka-s-dlinnymi-rukavami-1766769934/",
      price: 555,
      via: "Яндекс Товары",
    },
    c00: {
      query: "черные карго белая строчка широкие",
      url: "https://market.yandex.ru/card/dzhinsy-kargo-pockets-sorry-im-not-zhenskiye-tsvet-chernyy-razmer-m/101900688165",
      price: 7194,
      via: "Яндекс Товары",
      promo: true,
    },
    c31: {
      query: "черная сумка через плечо скелет кисть",
      url: "https://www.wildberries.ru/catalog/1517274566/detail.aspx",
      price: 2705,
      via: "Яндекс Товары",
      promo: true,
    },
    c80: {
      query: "Тёмный джемпер в полоску",
      url: "https://www.wildberries.ru/catalog/158416880/detail.aspx",
      price: 2047,
      via: "Яндекс Товары",
      promo: true,
    },
    f40: {
      query: "Dr. Martens 1461 Quad Mono Чёрные полуботинки на платформе",
      url: "https://www.wildberries.ru/catalog/1698767330/detail.aspx",
      price: 10472,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    g752: {
      query: "Columbia Inner Limits III черная",
      url: "https://www.sportmaster.ru/product/36238280299/",
      price: 6999,
      via: "Яндекс Товары",
    },
    d24: {
      query: "широкие серые джинсы багги",
      url: "https://www.ozon.ru/product/dzhinsy-befree-baggi-so-sredney-posadkoy-4775306803/",
      price: 2125,
      via: "Яндекс Товары",
      promo: true,
    },
    a61: {
      query: "New Rock M-106N-S16",
      url: "https://urbanator.ru/products/botinki-new-rock-m-106n-c98-1381",
      price: 53900,
      via: "Магазин",
    },
    d02: {
      query: "Sony MDR-XB700 наушники",
      url: "https://www.ozon.ru/product/naushniki-sony-mdr-zx110ap-nakladnye-3-5-mm-chernyy-mdr-zx110ap-b-2538213765/",
      price: 2700,
      via: "Яндекс Товары",
      promo: true,
    },
    a12: {
      query: "тонкая цепь панцирная 2 мм серебристая",
      url: "https://www.wildberries.ru/catalog/237968736/detail.aspx",
      price: 1812,
      via: "Яндекс Товары",
      promo: true,
    },
    a42: {
      query: "кожаный ремень черный серебристая пряжка",
      url: "https://market.yandex.ru/card/remen-dlya-muzhchin/6099263870",
      price: 1127,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    d30: {
      query: "цепочка на джинсы подвески кубики",
      url: "https://www.wildberries.ru/catalog/1409797510/detail.aspx",
      price: 279,
      via: "Яндекс Товары",
      imported: true,
      promo: true,
    },
    d64: {
      query: "кожаный браслет черный три ряда шипы",
      url: "https://www.wildberries.ru/catalog/1384743740/detail.aspx",
      price: 595,
      via: "Яндекс Товары",
    },
    f105: {
      query: "Balenciaga Large Baggy Skater Рваные серые джинсы",
      url: "https://market.yandex.ru/card/wulend-pryamyye-potertyye-dzhinsy-xl-seryy-muzhskoy/4581003038",
      price: 3672,
      via: "Яндекс Товары",
      imported: true,
    },
  };
  const models = {
    r5: "New Rock M-106-S1",
    310: "Carhartt WIP Frontier",
    17: "Minga London Flashback",
    40: "Minga London Zinnia",
    "61_5": "Minga London Astra",
    501: "Killstar Mia",
    3104: "Meshki Mura",
    2720: "Demonia Camel-17",
    2540: "Demonia V-Creeper-518",
    2680: "Demonia Assault-72",
    1546: "Stan Ray Wide 5",
    394: "Nudie Jeans Rad Rufus",
    1620: "adidas Handball Spezial",
    1284: "Lazy Oaf Happy Sad",
    252: "Acid Running",
    3202: "Minga London Go To Hell",
    f92: "H&M",
    5: "Minga London Pierce It",
    290: "Arc’teryx Kragg",
    395: "Nudie Jeans Rad Rufus",
    f105: "Balenciaga Large Baggy Skater",
    114: "Minga London Last Call",
    268: "Carhartt WIP Chase",
    850: "Broken Promises",
    3130: "Mango",
    b42: "Fruit of the Loom",
    b00: "GAP CashSoft",
    b70: "Urban Monkey",
    c40: "As You Can See",
    c43: "Everybody.World",
    3101: "Totoday",
    g752: "Columbia Inner Limits III",
    d24: "Saint Age Super Baggy",
    a61: "New Rock M-106N-S16",
    d02: "Sony MDR-XB700",
    a12: "Virage London Curb 2 мм",
    a42: "Milorde Dress Belt",
    d30: "Брелок Cruz Y2K",
    f40: "Dr. Martens 1461 Quad Mono",
    c64: "adidas Superstar",
    b60: "Vans Old Skool",
    b80: "Broken Promises Unruly",
    b34: "Deadmen Skull",
    b24: "Gravel",
    f65: "Dime Cursive",
    d83: "Sanrio Kuromi",
    h3151: "Demonia Ashes-55",
    f73: "Vans Knu Skool",
    r5: "New Rock M-106-S1",
    f32: "DC Court Graffik",
    c102: "Balenciaga Bulldozer",
    d64: "Rivithead 3 Row Spike",
    a73: "Esprit",
    d23: "Dark Alloy Super Baggy",
    d22: "Bershka Super Baggy",
  };
  // Раздел витрины не определяет размерную сетку.
  const groups = [
    "Худи, свитеры и куртки",
    "Брюки и юбки",
    "Обувь",
    "Аксессуары",
    "Футболки и лонгсливы",
    "Гетры, гольфы и колготки",
  ];
  const minSection = 5;
  function sectionOf(group, title) {
    if (group === 0 && /футболка|лонгслив|кроп-топ/i.test(title)) return 5;
    if (group === 3 && /гетры|гольфы|колготки/i.test(title)) return 6;
    return group + 1;
  }
  const rub = (x) => x.toLocaleString("ru-RU") + " ₽";
  const budgetOffers = {
    r5: {
      price: 2317,
      name: "Ботинки с пряжками на платформе",
      note: "Покупательница хвалит фурнитуру и устойчивость. Подошва тяжёлая, верх из искусственной кожи.",
      rating: "4,8",
      reviews: "192",
      url: "https://www.ozon.ru/product/botinki-2767927205/",
    },
    a61: {
      price: 4770,
      name: "Кроссовки на высокой платформе",
      note: "Подлинность New Rock не подтверждена. В отзыве о варианте N168-A5 покупательнице понравилась высота подошвы, но привычный размер оказался велик. Доставка заняла около месяца.",
      rating: "4,9",
      reviews: "488",
      url: "https://www.ozon.ru/product/krossovki-new-rock-new-rock-2281760322/",
    },
    f32: {
      price: 2540,
      name: "Скейт-кеды Demix",
      note: "Покупатель доволен качеством за эту цену, но коробку не заклеили. Осмотри пару при получении.",
      rating: "4,8",
      reviews: "5 835",
      url: "https://www.ozon.ru/product/kedy-demix-1992836193/",
    },
    f40: {
      price: 2724,
      name: "Полуботинки Baden",
      note: "Покупательница отметила мягкую кожу и удобную посадку после дня носки. Ей немного мешал шов на заднике. Каблук 3 см.",
      rating: "4,9",
      reviews: "2 543",
      url: "https://www.ozon.ru/product/botinki-baden-polubotinki-zhenskie-naturalnaya-kozha-832956197/",
    },
    g752: {
      price: 1446,
      name: "Ветровка оверсайз befree",
      note: "Покупательнице понравилась посадка. Ветровка пришла сильно мятой, кнопки пластиковые.",
      rating: "4,9",
      reviews: "389",
      url: "https://www.ozon.ru/product/vetrovka-befree-oversayz-s-vorotnikom-stoykoy-i-skrytym-kapyushonom-4533439199/",
    },
    f65: {
      price: 1833,
      name: "Серое худи на флисе",
      note: "Покупательница хвалит мягкий тёплый флис. Как ткань перенесёт стирку, пока неизвестно. Наличие молнии уточни у продавца.",
      rating: "4,9",
      reviews: "5 913",
      url: "https://www.ozon.ru/product/hudi-3518793276/",
    },
  };
  budgetOffers["2680"] = budgetOffers.r5;
  const all = Object.entries(inventory).map(([code, [title, group]]) => ({
    section: sectionOf(group, title),
    id: code,
    code,
    title,
    price: code === "c70" ? 1790 : (budgetOffers[code] ?? shopping[code]).price,
    group,
  }));
  const find = (id) =>
    typeof id === "string" &&
    all.find(
      (p) => p.id === (Object.hasOwn(legacyIds, id) ? legacyIds[id] : id),
    );
  const available = all
    .filter((p) => p.code !== "c70")
    .sort((a, b) => a.group - b.group);
  let fav = new Set(),
    bag = new Map(),
    main = document.querySelector("main");
  const filters = { price: "", size: "", brand: "", style: "" },
    chosen = new Map(),
    positions = new Map();
  let current = "",
    limit = 5000;
  const brands = [
    "As You Can See",
    "New Rock",
    "Carhartt WIP",
    "Minga London",
    "Stan Ray",
    "Nudie Jeans",
    "Lazy Oaf",
    "Acid Running",
    "Broken Promises",
    "Fruit of the Loom",
    "Urban Monkey",
    "Saint Age",
    "Virage London",
    "Dr. Martens",
    "Dark Alloy",
  ];
  const brand = (p) =>
    p.code === "d30"
      ? ""
      : brands.find((b) => models[p.code]?.startsWith(b)) ||
        models[p.code]?.split(" ")[0] ||
        "";
  const tags = (p) => [
    ...(/бэгги|свободн|широк|оверсайз/i.test(p.title)
      ? ["Свободный крой"]
      : []),
    ...(/принт|рисунк|график/i.test(p.title) ? ["С принтом"] : []),
    ...(/полос/i.test(p.title) ? ["В полоску"] : []),
  ];
  const options = (values, value) =>
    values
      .map(
        (v) =>
          "<option " + (value === v ? "selected" : "") + ">" + v + "</option>",
      )
      .join("");
  const facets = {
    price: ["Цена до, ₽", (p, v) => p.price <= Number(v)],
    size: ["Размер", (p, v) => sizes[p.group].includes(v)],
    style: ["Детали", (p, v) => tags(p).includes(v)],
    brand: ["Бренд", (p, v) => brand(p) === v],
  };
  function passes(p, skip) {
    return Object.entries(facets).every(
      ([key, [, test]]) =>
        key === skip || !filters[key] || test(p, filters[key]),
    );
  }
  function filterBar(base) {
    if (!base.length) return "";
    const values = {
      price: ["1000", "2000", "3000", "5000", "10000", "20000"],
      size: [...new Set(sizes.flat())],
      style: [...new Set(base.flatMap(tags))],
      brand: [...new Set(base.map(brand).filter(Boolean))].sort(),
    };
    return (
      '<div class="refine">' +
      Object.entries(facets)
        .map(([key, [label, test]]) => {
          const pool = base.filter((p) => passes(p, key));
          const choices = values[key]
            .map((value) => {
              const count = pool.filter((p) => test(p, value)).length;
              if (!count && filters[key] !== value) return "";
              const name = key === "price" ? "До " + rub(+value) : value;
              return (
                '<option value="' +
                value +
                '" ' +
                (filters[key] === value ? "selected" : "") +
                ">" +
                name +
                " (" +
                count +
                ")</option>"
              );
            })
            .join("");
          if (!choices) return "";
          return (
            '<select aria-label="' +
            label +
            '" data-filter="' +
            key +
            '"><option value="">' +
            label +
            "</option>" +
            choices +
            "</select>"
          );
        })
        .join("") +
      (Object.values(filters).some(Boolean)
        ? "<button data-reset>Сбросить фильтры</button>"
        : "") +
      "</div>"
    );
  }
  const observer =
    window.IntersectionObserver &&
    new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          target.src = target.dataset.src;
          target.removeAttribute("data-src");
          observer.unobserve(target);
        }
      },
      { rootMargin: "240px 0px" },
    );
  function observePhotos() {
    if (!observer) return;
    observer.disconnect();
    main
      .querySelectorAll("img[data-src]")
      .forEach((img) => observer.observe(img));
  }
  function image(code, alt, large) {
    const path = "photos/" + code;
    return (
      '<img decoding="async" ' +
      (large
        ? 'fetchpriority="high" src'
        : observer
          ? "data-src"
          : 'loading="lazy" src') +
      '="' +
      path +
      (large ? ".webp" : "-s.webp") +
      '" alt="' +
      alt +
      '">'
    );
  }
  const still = (p, large = false) =>
    p.code === "c70"
      ? '<div class="still">Фото обновляется</div>'
      : '<div class="still">' + image(p.code, p.title, large) + "</div>";
  const products = (a) =>
    '<div class="grid">' +
    a
      .map(
        (p) =>
          '<a class="item" href="#product' +
          p.id +
          '">' +
          still(p) +
          "<strong>" +
          rub(p.price) +
          '</strong><small class="priceKind">' +
          (budgetOffers[p.code]
            ? "Бюджетный аналог"
            : shopping[p.code]?.model
              ? "Та же серия"
              : "Цена аналога") +
          "</small><b>" +
          p.title +
          "</b><p>" +
          (models[p.code] || groups[p.section - 1]) +
          "</p></a>",
      )
      .join("") +
    "</div>";
  function sections(max = Infinity) {
    const pool = available.filter((p) => p.price <= max);
    return ["Все", ...groups]
      .map((name, id) => ({
        id,
        name,
        count: id ? pool.filter((p) => p.section === id).length : pool.length,
      }))
      .filter((s) => s.count >= minSection);
  }
  function tabs(k) {
    return (
      '<nav class="filters categories" aria-label="Категории">' +
      sections()
        .map(
          ({ id, name, count }) =>
            '<a href="#items' +
            id +
            '" ' +
            (k === id ? 'class="active" aria-current="page"' : "") +
            ">" +
            name +
            " <span>" +
            count +
            "</span></a>",
        )
        .join("") +
      "</nav>"
    );
  }
  const row = (a, b, h) =>
    '<div class="row"><h2>' +
    a +
    '</h2><a href="#' +
    h +
    '"><b>' +
    b +
    "</b></a></div>";
  function minPrice(predicate) {
    return rub(Math.min(...available.filter(predicate).map((p) => p.price)));
  }
  const hero =
    '<div class="hero"><div class="pic left"></div><div class="pic middle"></div><div class="pic right"></div><div class="sticker">ДРОП № 01</div><h1>На трэпе</h1><p>Уличная одежда и аксессуары</p><a class="btn" href="#drop">Смотреть дроп</a><small>Футболки от ' +
    minPrice((p) => /футболка/i.test(p.title)) +
    "</small><small>Аксессуары от " +
    minPrice((p) => p.group === 3) +
    "</small></div>";
  const query = document.querySelector("#query");
  const decode = (h) =>
    (new URLSearchParams(h).get("search") || "").slice(0, 80).toWellFormed();
  const normal = (s) =>
    s
      .toLowerCase()
      .replaceAll("ё", "е")
      .replace(/нью\s*рок[аи]?|new\s*rock/g, "newrock")
      .replace(/зипк[иуа]|зип худи/g, "зипк")
      .replace(/лонгслив[ыа]?/g, "лонгслив")
      .replace(/свитер[аы]?/g, "свитер")
      .replace(/сумк[аиу]/g, "сумк")
      .replace(/ремни|ремень/g, "ремн")
      .replace(/джинс[ыа]/g, "джинс")
      .replace(/гетр[ыа]/g, "гетр")
      .replace(/футболк[иуа]/g, "футболк")
      .replace(/кед[ыа]/g, "кед")
      .replace(/юбк[иау]/g, "юбк")
      .replace(/ботин[ок]+и?/g, "ботин")
      .replace(/черн(ая|ые|ый|ое)/g, "черн")
      .replace(/[^а-яa-z0-9]+/g, " ")
      .trim();
  const matches = (p, q) => {
    if (p.group === 3 && normal(q) === "джинс") return false;
    let keywords =
      (models[p.code] || "") +
      " " +
      p.title +
      " " +
      (p.group === 3 ? "аксессуары" : p.group === 0 ? "верх" : "") +
      (p.group === 1 ? " низ" : "") +
      (collections[0].includes(p.code) ? " Гараж 17" : "");
    if (p.group === 1 && /джинс|бэгги/i.test(p.title))
      keywords += " джинсы бэгги baggy";
    if (p.group === 1 && !/юбк/i.test(p.title)) keywords += " брюки штаны";
    if (/зипк/i.test(p.title)) keywords += " zip худи";

    if (p.group === 2) keywords += " обувь";
    if (/кед|кроссов/i.test(p.title)) keywords += " кроссовки";
    return normal(q)
      .split(" ")
      .every((t) => normal(keywords).includes(t));
  };
  const search = () => {
    Object.keys(filters).forEach((k) => (filters[k] = ""));
    let q = query.value.trim().slice(0, 80).toWellFormed();
    const next = q ? "search=" + encodeURIComponent(q) : "items";
    if (location.hash === "#" + next) draw();
    else location.hash = next;
  };
  query.form.onsubmit = (e) => {
    e.preventDefault();
    search();
    query.blur();
  };
  query.addEventListener("search", () => {
    if (!query.value && location.hash.startsWith("#search"))
      location.hash = "items";
  });
  const line =
    '<div class="line">' +
    sections()
      .map(
        ({ id, name }) =>
          '<a href="#items' + id + '">' + (id ? name : "Каталог") + "</a>",
      )
      .join("") +
    "</div>";
  // Кадры привязаны к разделу, даже если его позиция меняется из-за цен.
  const portraits = {
    1: { 5000: "pin2", 3000: "noise", 2000: "look1" },
    2: { 5000: "pin8", 3000: "look4" },
    3: { 5000: "u5" },
    4: { 5000: "look7", 3000: "look1", 2000: "look4" },
    5: { 3000: "look0", 2000: "pin8" },
    6: { 2000: "r36" },
  };
  function portrait(id, limit) {
    const choices = portraits[id];
    return choices?.[limit] || Object.values(choices || {})[0] || "pin2";
  }
  const budget = (n) =>
    '<div class="filters">' +
    [5000, 3000, 2000]
      .map(
        (v) =>
          '<button data-price="' +
          v +
          '" aria-pressed="' +
          (v === n) +
          '">До ' +
          rub(v) +
          "</button>",
      )
      .join("") +
    "</div>" +
    '<p class="caption">Цены за вещь по предложениям магазинов. Фото передают стиль категории.</p><div class="portraits">' +
    budgetSections(n)
      .map(
        ({ id, name }) =>
          '<a href="#budget' +
          id +
          '"><span class="focus shot-' +
          id +
          "-" +
          portrait(id, n) +
          '"><img src="photos/look-' +
          portrait(id, n) +
          '.webp" alt=""></span><b>' +
          (id ? name : "Все вещи") +
          "</b></a>",
      )
      .join("") +
    "</div>";
  function budgetSections(n) {
    const options = sections(n);
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order
      .map((id) => options.find((s) => s.id === id))
      .filter(Boolean)
      .slice(0, 4);
  }
  const home = () =>
    hero +
    line +
    "<section>" +
    row("По бюджету", "Весь каталог", "items") +
    '<div id="selected">' +
    budget(limit) +
    '</div></section><section class="brand"><img src="photos/brand.webp" alt="Худи с принтом"><div><b>Подборка недели</b><h2>Гараж 17</h2><p>Зипки, свободный деним и аксессуары.</p><a class="btn" href="#store">Открыть подборку</a></div></section>';
  function catalog(h, k) {
    let [key, pg] = h.split("&page="),
      page = Number(pg) || 1,
      searching = key.startsWith("search="),
      q = searching ? decode(key) : "",
      store = key === "store",
      drop = key === "drop";
    const base = available.filter((p) =>
      searching
        ? matches(p, q)
        : store
          ? collections[0].includes(p.code)
          : drop
            ? collections[1].includes(p.code)
            : !k || p.section === k,
    );
    let a = base.filter((p) => passes(p));
    if (base.length && !a.length) {
      Object.keys(filters).forEach((key) => (filters[key] = ""));
      a = base.slice();
    }
    page = Math.max(1, Math.min(page, Math.ceil(a.length / 12)));
    let title = searching
      ? "Результаты поиска"
      : store
        ? "Гараж 17"
        : drop
          ? "На трэпе"
          : "Каталог";
    if (order === "low") a.sort((a, b) => a.price - b.price);
    if (order === "high") a.sort((a, b) => b.price - a.price);
    let pages = Math.ceil(a.length / 12),
      pagesHtml =
        pages > 1
          ? '<div class="filters pager">' +
            Array.from(
              { length: pages },
              (_, i) =>
                '<a class="' +
                (page === i + 1 ? "active" : "") +
                '" href="#' +
                key.replace(/[^a-zA-Z0-9%_=.-]/g, "") +
                "&page=" +
                (i + 1) +
                '">' +
                (i + 1) +
                "</a>",
            ).join("") +
            "</div>"
          : "";
    return (
      "<section>" +
      row(title, "На главную", "home") +
      (searching ? "" : store || drop ? "" : tabs(k)) +
      filterBar(base) +
      (a.length
        ? sortMenu(a.length) +
          products(a.slice((page - 1) * 12, page * 12)) +
          pagesHtml
        : '<p>Ничего не найдено. Проверь запрос или сбрось фильтры.</p><a class="btn" href="#items">Весь каталог</a>') +
      "</section>"
    );
  }

  function route() {
    const raw = location.hash.slice(1);
    if (raw.length > 1200) return "home";
    if (/^search=/.test(raw)) {
      const page = raw.match(/&page=([1-9]\d?)$/);
      return (
        "search=" + encodeURIComponent(decode(raw)) + (page ? page[0] : "")
      );
    }
    if (
      /^(?:(?:items[0-6]?|drop|store)(?:&page=[1-9]\d?)?|budget[0-6]|home|saved|bag|checkout|done|looks?\d*|product[a-z0-9_]+)$/.test(
        raw,
      )
    )
      return raw;
    return "home";
  }
  let entryId;
  function backLink(h, canReturn) {
    if (h === "home" || h === "done") return "";
    const product = h.startsWith("product") && find(h.slice(7));
    const fallback = product
      ? "items" + product.section
      : h === "checkout"
        ? "bag"
        : h.startsWith("search=")
          ? "items"
          : "home";
    const text = canReturn
      ? "Назад"
      : product
        ? "К категории"
        : fallback === "bag"
          ? "В корзину"
          : fallback === "items"
            ? "В каталог"
            : "На главную";
    return (
      '<a class="returnLink" ' +
      (canReturn ? "data-return " : "") +
      'href="#' +
      fallback +
      '"><img src="assets/arrow-right.svg" alt="">' +
      text +
      "</a>"
    );
  }
  function draw() {
    const pageRoute = route();
    const previous = history.state;
    const canReturn = previous?.nemigoId ? previous.canReturn : !!entryId;
    const next = previous?.nemigoId || crypto.randomUUID();
    if (entryId && entryId !== next) positions.set(entryId, scrollY);
    entryId = next;
    if (positions.size > 80) positions.delete(positions.keys().next().value);
    if (location.hash && location.hash !== "#" + pageRoute)
      history.replaceState(null, "", "#" + pageRoute);
    current = location.hash;
    let h = pageRoute,
      k = Number(h.split("&")[0].match(/\d+/)?.[0] || 0),
      s = "";
    if (h.startsWith("budget")) {
      Object.assign(filters, {
        price: String(limit),
        size: "",
        brand: "",
        style: "",
      });
      h = "items" + (k || "");
      history.replaceState(null, "", "#" + h);
      current = location.hash;
      positions.delete(entryId);
    }
    if (h === "home") s = home();
    else if (h.startsWith("product") && find(h.slice(7)))
      s = product(find(h.slice(7)));
    else if (h === "checkout" || h === "bag") s = cart(h === "checkout");
    else if (h === "done" && receipt) s = complete();
    else if (h === "saved") {
      const saved = available.filter((p) => fav.has(p.id));
      s =
        "<section>" +
        row("Избранное", "В каталог", "items") +
        (saved.length
          ? products(saved)
          : "<p>Открой вещь и нажми «В избранное».</p>") +
        "</section>";
    } else if (h.startsWith("look")) {
      s =
        "<section>" +
        row("Образы", "В каталог", "items") +
        "<p>Пока нет образов с подтверждённым составом.</p></section>";
    } else s = catalog(h, k);
    document.title =
      (h === "home"
        ? "На трэпе"
        : h.startsWith("look")
          ? "Образы"
          : h === "bag"
            ? "Корзина"
            : h === "checkout"
              ? "Оформление"
              : "Каталог") + " | NEMIGO";
    history.replaceState(
      { nemigoId: entryId, canReturn, filters: { ...filters }, order, limit },
      "",
    );
    main.innerHTML = backLink(h, canReturn) + s;
    observePhotos();
    counters();
    query.value = h.startsWith("search=") ? decode(h) : "";
    scrollTo(0, positions.get(entryId) || 0);
  }
  function refresh() {
    positions.delete(entryId);
    history.replaceState(history.state, "", location.hash.split("&page=")[0]);
    current = location.hash;
    draw();
  }
  main.onchange = ({ target: t }) => {
    if (t.dataset.filter) {
      filters[t.dataset.filter] = t.value;
      refresh();
      main
        .querySelector('[data-filter="' + t.dataset.filter + '"]')
        .focus({ preventScroll: true });
      return;
    }
    if (t.dataset.resize) {
      const v = bag.get(t.dataset.resize);
      if (!v || !sizes[find(v.id).group].includes(t.value)) return;
      if ((bag.get(v.id + ":" + t.value)?.count || 0) + v.count > 20) {
        t.value = v.size;
        alert("Максимум 20 штук одного размера");
        return;
      }
      bag.delete(t.dataset.resize);
      put(v.id, t.value, v.count);
      redraw();
      return;
    }
    if (t.name === "size") {
      chosen.set(
        t.closest("article").querySelector("[data-add]").dataset.add,
        t.value,
      );
      main.querySelector("[data-add]").disabled = false;
      return;
    }
    const e = { target: t };
    if (e.target.id === "sort") {
      order = e.target.value;
      let h = location.hash.split("&page=")[0];
      if (h === location.hash) draw();
      else location.hash = h;
    } else if (e.target.name === "delivery") {
      delivery = e.target.value;
      redraw();
    }
  };
  main.onclick = (e) => {
    let b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-reset")) {
      Object.keys(filters).forEach((k) => (filters[k] = ""));
      refresh();
      return;
    }
    if (b.hasAttribute("data-zoom")) {
      const dialog = document.querySelector("dialog");
      if (!b.querySelector("img")) return;
      dialog.querySelector("img").src = b.querySelector("img").src;
      dialog.showModal();
      return;
    }
    if (action(b)) return;
    if (b.dataset.price) {
      document.querySelector("#selected").innerHTML = budget(
        (limit = +b.dataset.price),
      );
      history.replaceState({ ...history.state, limit }, "");
      main
        .querySelector("[data-price='" + limit + "']")
        .focus({ preventScroll: true });
      observePhotos();
      return;
    }
    if (b.dataset.save) {
      let i = b.dataset.save;
      fav.has(i) ? fav.delete(i) : fav.add(i);
      persist();
      b.textContent = fav.has(i) ? "Убрать из избранного" : "В избранное";
      b.setAttribute("aria-pressed", fav.has(i));
    }
    if (b.dataset.remove) {
      bag.delete(b.dataset.remove);
      redraw();
    }
  };

  let order = "",
    delivery = "pickup",
    receipt;
  const sizes = [
    ["XS", "S", "M", "L", "XL"],
    ["XS", "S", "M", "L", "XL"],
    ["36", "37", "38", "39", "40", "41", "42", "43", "44"],
    ["Единый"],
  ];
  function put(id, size, count = 1) {
    const p = find(id);
    if (
      !p ||
      !sizes[p.group].includes(size) ||
      !Number.isInteger(count) ||
      count <= 0
    )
      return;
    const key = p.code + ":" + size;
    bag.set(key, {
      id: p.code,
      size,
      count: Math.min(20, count + (bag.get(key)?.count || 0)),
    });
  }
  const storageKey = "nemigo.site1";
  let previous = null,
    oldFav = [],
    memoryOnly = false;
  function notice(message) {
    const box = document.getElementById("notice");
    box.textContent = message;
    box.hidden = !message;
  }
  function restore(raw) {
    const state = raw === null ? { version: 2 } : JSON.parse(raw);
    if (state?.version !== 2) throw new Error("Unsupported storage");
    bag.clear();
    fav.clear();
    const list = (value) => (Array.isArray(value) ? value : []);
    oldFav = [
      ...new Set(
        list(state.fav).filter((i) => Number.isInteger(i) && i >= 0 && i < 16),
      ),
    ];
    for (const id of list(state.products)) {
      const product = find(id);
      if (product) fav.add(product.id);
    }
    for (const v of list(state.bag)) {
      if (v && Number.isSafeInteger(v.count) && v.count >= 1 && v.count <= 20)
        put(v.id, v.size, v.count);
    }
    previous = raw;
  }
  function load() {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw !== null && raw.length > 100000) throw new Error("Storage limit");
      restore(raw);
      memoryOnly = false;
      notice("");
    } catch {
      memoryOnly = true;
      notice(
        "Хранилище недоступно или данные повреждены. Изменения останутся в этой вкладке до перезагрузки.",
      );
    }
  }
  load();
  function reconcile() {
    if (memoryOnly) return false;
    try {
      if (localStorage.getItem(storageKey) === previous) return false;
    } catch {}
    load();
    draw();
    if (!memoryOnly && location.hash === "#checkout")
      notice(
        "Корзина изменилась в другой вкладке. Проверь итог перед оформлением.",
      );
    return true;
  }
  window.addEventListener("pageshow", reconcile);
  window.addEventListener("storage", (e) => {
    if (!memoryOnly && (e.key === storageKey || e.key === null)) reconcile();
  });
  function persist() {
    counters();
    if (memoryOnly) return;
    try {
      const raw = JSON.stringify({
        version: 2,
        products: [...fav],
        fav: oldFav,
        bag: [...bag.values()],
      });
      if (raw === previous) return;
      if (localStorage.getItem(storageKey) !== previous)
        throw new Error("Changed elsewhere");
      localStorage.setItem(storageKey, raw);
      previous = raw;
    } catch {
      memoryOnly = true;
      notice(
        "Не удалось сохранить изменения. Проверь корзину в других вкладках перед оформлением.",
      );
    }
  }
  function counters() {
    for (let [a, n] of [
      ["saved", fav.size],
      ["bag", [...bag.values()].reduce((s, v) => s + v.count, 0)],
    ]) {
      const el = document.querySelector('.icons a[href="#' + a + '"]');
      el.dataset.count = n || "";
      el.setAttribute(
        "aria-label",
        (a === "saved" ? "Избранное " : "Корзина ") + n,
      );
    }
  }
  function redraw() {
    persist();
    const y = scrollY;
    draw();
    scrollTo(0, y);
  }
  function sortMenu(n) {
    return (
      '<div class="sortbar"><span>Товаров: ' +
      n +
      '</span><select id="sort" aria-label="Сортировка">' +
      [
        ["", "По умолчанию"],
        ["low", "Сначала дешевле"],
        ["high", "Сначала дороже"],
      ]
        .map(
          ([key, title]) =>
            '<option value="' +
            key +
            '" ' +
            (key === order ? "selected" : "") +
            ">" +
            title +
            "</option>",
        )
        .join("") +
      "</select></div>"
    );
  }
  const markets = {
    "www.wildberries.ru": ["Wildberries", "/catalog/0/search.aspx", "search"],
    "www.ozon.ru": ["Ozon", "/search/", "text"],
    "market.yandex.ru": ["Яндекс Маркет", "/search", "text"],
    "www.lamoda.ru": ["Lamoda"],
    "brandshop.ru": ["Brandshop"],
    "spb.yapokupayu.ru": ["Я Покупаю"],
    "gosneakers.ru": ["GoSneakers"],
    "www.sportmaster.ru": ["Спортмастер"],
    "urbanator.ru": ["Urbanator"],
  };
  function externalLink(url, label) {
    const link = document.createElement("a");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    link.textContent = label;
    return link.outerHTML;
  }
  function shoppingLinks(code) {
    const item = shopping[code];
    if (!item) return "";
    let listing = "";
    if (item.url) {
      let url;
      try {
        url = new URL(item.url);
      } catch {
        url = null;
      }
      const market =
        url && Object.hasOwn(markets, url.hostname) && markets[url.hostname];
      if (
        market &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password &&
        !url.port
      ) {
        listing = externalLink(
          url,
          (budgetOffers[code]
            ? "Другой вариант за " + rub(item.price)
            : item.model
              ? "Та же серия"
              : "Похожий товар") +
            " · " +
            market[0],
        );
      }
    }
    const links = Object.entries(markets)
      .filter(([, m]) => m[1])
      .map(([host, [name, path, key]]) => {
        const url = new URL(path, "https://" + host);
        url.searchParams.set(key, item.query);
        return externalLink(url, name);
      })
      .join("");
    const hint =
      code === "g752"
        ? "Аналог — Columbia Discovery Loop. "
        : code === "f40"
          ? "Вариант 1461 Vegan Mono Felix. "
          : code === "d02"
            ? "Аналог — Sony MDR-ZX110AP. "
            : code === "394"
              ? "Вариант Indigo Blues. "
              : code === "a61"
                ? "Вариант M-106N-C98. "
                : code === "r5"
                  ? "Вариант M-106-S120. "
                  : "";
    return (
      '<div class="shopping">' +
      listing +
      "<details" +
      (listing ? "" : " open") +
      "><summary>Поиск на маркетплейсах</summary><div>" +
      links +
      "</div></details><p>" +
      hint +
      "Фото и размеры могут отличаться. Итоговая цена зависит от региона, скидок и способа оплаты. Проверь наличие и доставку у продавца.</p></div>"
    );
  }
  function budgetDetails(code) {
    const offer = budgetOffers[code];
    if (!offer) return "";
    const url = new URL(offer.url);
    if (
      url.origin !== "https://www.ozon.ru" ||
      url.username ||
      url.password ||
      !url.pathname.startsWith("/product/")
    )
      return "";
    return (
      '<div class="shopping budget">' +
      externalLink(url, offer.name + " на Ozon") +
      "<p><b>" +
      offer.rating +
      " из 5 · " +
      offer.reviews +
      " отзывов</b> по карточке, включая варианты</p><p>" +
      offer.note +
      "</p></div>"
    );
  }
  function priceNote(code) {
    if (budgetOffers[code])
      return "Цена аналога на Ozon по данным поиска от 15.12.2026. На фото другая модель. Проверь актуальную цену и размер по ссылке.";
    const offer = shopping[code];
    if (!offer) return "Цена в демо";
    const source = markets[new URL(offer.url).hostname][0];
    const label = offer.model ? "Цена той же серии" : "Цена аналога";
    return [
      label,
      source,
      offer.via === "Магазин"
        ? "страница магазина"
        : offer.via === "Поиск"
          ? "из поисковой выдачи, цена могла измениться"
          : "Яндекс Товары",
      "сбор цен 15.12.2026",
      offer.promo ? "со скидкой" : "",
      offer.imported ? "из-за границы" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  function product(p) {
    const size = sizes[p.group],
      photo =
        '<button data-zoom aria-label="Увеличить фото">' +
        still(p, true) +
        "</button>";
    return (
      '<section class="detail single">' +
      photo +
      '<article><a class="back" href="#items' +
      p.section +
      '">Каталог / ' +
      groups[p.section - 1] +
      "</a><h2>" +
      p.title +
      "</h2>" +
      (models[p.code]
        ? "<p>" +
          (budgetOffers[p.code] ? "На фото — " : "") +
          models[p.code] +
          "</p>"
        : "") +
      '<div class="price">' +
      rub(p.price) +
      "</div>" +
      '<small class="demoPrice">' +
      priceNote(p.code) +
      "</small>" +
      budgetDetails(p.code) +
      "<fieldset><legend>Размер</legend>" +
      size
        .map(
          (z, i) =>
            '<label><input type="radio" name="size" value="' +
            z +
            '" ' +
            (size.length === 1 || chosen.get(p.id) === z ? "checked" : "") +
            "><span>" +
            z +
            "</span></label>",
        )
        .join("") +
      '</fieldset><button class="btn" data-add="' +
      p.id +
      '" ' +
      (size.length > 1 && !chosen.has(p.id) ? "disabled" : "") +
      '>В корзину</button><button class="outline" data-save="' +
      p.id +
      '" aria-pressed="' +
      fav.has(p.id) +
      '">' +
      (fav.has(p.id) ? "Убрать из избранного" : "В избранное") +
      "</button>" +
      shoppingLinks(p.code) +
      '<p class="note">Размеры и доставка в демо условные.</p><details><summary>Получение и примерка</summary><p>В демо можно выбрать самовывоз с примеркой или курьера. Реальные заказы не создаются.</p></details></article></section><section class="night">' +
      row("Дополнить образ", "В каталог", "items") +
      products(
        [1, 0, 2, 3]
          .filter((g) => g !== p.group)
          .map(
            (g) =>
              available.find(
                (v) => v.group === g && collections[0].includes(v.code),
              ) || available.find((v) => v.group === g),
          ),
      ) +
      "</section>"
    );
  }
  function qty(k, v) {
    return (
      '<div class="counter"><button data-sub="' +
      k +
      '" aria-label="Уменьшить"><img src="assets/minus.svg"></button>' +
      v.count +
      '<button data-plus="' +
      k +
      '" aria-label="Увеличить" ' +
      (v.count >= 20 ? "disabled" : "") +
      '><img src="assets/plus.svg"></button></div>'
    );
  }
  const courierFee = 390;
  function totals(check) {
    const total = [...bag.values()].reduce(
      (sum, v) => sum + find(v.id).price * v.count,
      0,
    );
    const fee = check && delivery === "courier" ? courierFee : 0;
    return { total, due: total + fee };
  }
  function cart(check) {
    if (!bag.size)
      return '<section class="empty"><h2>Корзина пока пуста</h2><p>Выбери вещи в каталоге.</p><a class="btn" href="#items">Открыть каталог</a></section>';
    const { total, due } = totals(check);
    let list = [...bag]
      .map(([key, v]) => {
        let p = find(v.id);

        return (
          '<div class="entry"><a href="#product' +
          p.id +
          '">' +
          still(p) +
          '</a><div><a href="#product' +
          p.id +
          '"><b>' +
          p.title +
          "</b></a><p>" +
          (models[p.code] ? models[p.code] + "<br>" : "") +
          "Размер " +
          (check || p.group === 3
            ? v.size
            : '<select aria-label="Размер для ' +
              p.title +
              '" data-resize="' +
              key +
              '">' +
              options(sizes[p.group], v.size) +
              "</select>") +
          (check ? " / " + v.count + " шт." : "") +
          "</p>" +
          (check
            ? ""
            : qty(key, v) +
              '<button data-remove="' +
              key +
              '">Убрать</button>') +
          "</div><strong>" +
          rub(p.price * v.count) +
          "</strong></div>"
        );
      })
      .join("");
    return (
      '<section class="checkout">' +
      row(
        check ? "Оформление" : "Корзина",
        check ? "В корзину" : "За покупками",
        check ? "bag" : "items",
      ) +
      '<p class="caption">Демозаказ по ценам моделей и аналогов. Доставка условная · Итого ' +
      rub(due) +
      '</p><div class="basket"><div>' +
      list +
      '</div><article><h3>Твой заказ</h3><div class="pair">Товары<strong>' +
      rub(total) +
      "</strong></div>" +
      (check
        ? '<fieldset class="delivery"><legend>Доставка по Москве · демо</legend>' +
          [
            ["pickup", "Самовывоз с примеркой, бесплатно"],
            ["courier", "Курьер, " + rub(courierFee)],
          ]
            .map(
              ([k, t]) =>
                '<label><input type="radio" name="delivery" value="' +
                k +
                '" ' +
                (delivery === k ? "checked" : "") +
                ">" +
                t +
                "</label>",
            )
            .join("") +
          "</fieldset>"
        : "<p>Доставка рассчитывается при оформлении</p>") +
      '<hr><div class="pair total">Итого<strong>' +
      rub(due) +
      "</strong></div>" +
      (check
        ? '<button class="btn" id="confirm">Завершить демозаказ</button>'
        : '<a class="btn" href="#checkout">Оформить заказ</a>') +
      '<p class="note">Демо без оплаты и отправки данных</p></article></div></section>'
    );
  }
  function complete() {
    return (
      '<section class="empty"><img width="52" src="assets/check.svg" alt=""><h2>Демозаказ оформлен</h2><p>' +
      receipt +
      '. Деньги не списаны, товары не будут отправлены.</p><a href="#home" class="btn">На главную</a></section>'
    );
  }
  function action(b) {
    let d = b.dataset;
    if (d.add) {
      const size = main.querySelector("input[name=size]:checked")?.value;
      const product = find(d.add);
      if (!product || !sizes[product.group].includes(size)) return true;
      if (bag.get(product.code + ":" + size)?.count >= 20) {
        alert("Максимум 20 штук одного размера");
        return true;
      }
      put(product.code, size);
      persist();
      location.hash = "bag";
      return true;
    }
    if (d.plus || d.sub) {
      let k = d.plus || d.sub,
        v = bag.get(k);
      if (!v) return true;
      v.count = Math.min(20, v.count + (d.plus ? 1 : -1));
      if (!v.count) bag.delete(k);
      redraw();
      return true;
    }
    if (b.id === "confirm") {
      if (!bag.size || location.hash !== "#checkout") return true;
      if (reconcile()) return true;
      receipt =
        (delivery === "pickup" ? "Самовывоз" : "Курьер") +
        ", " +
        rub(totals(true).due);
      bag.clear();
      delivery = "pickup";
      if (!memoryOnly) notice("");
      persist();
      location.hash = "done";
      return true;
    }
  }
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (
      !link ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    if (link.hasAttribute("data-return")) {
      event.preventDefault();
      history.back();
      return;
    }
    if (link.closest(".pager")) return;
    if (/^#(items|store|drop|search)/.test(link.hash)) {
      Object.keys(filters).forEach((k) => (filters[k] = ""));
      if (link.hash === location.hash) positions.delete(entryId);
      if (link.hash === location.hash) draw();
    }
  });
  history.scrollRestoration = "manual";
  document.querySelector("dialog").onclick = (e) => e.currentTarget.close();
  function navigate() {
    const state = history.state;
    if (state?.filters) {
      for (const key of Object.keys(filters))
        filters[key] = state.filters[key] || "";
      order = state.order || "";
      limit = state.limit || 5000;
    }
    draw();
  }
  window.onhashchange = navigate;
  navigate();
})();
