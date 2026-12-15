"use strict";
(() => {
  // Артикул, название, цена в демо и категория. Образы ссылаются на общие товары.
  const inventory = {
    c40: ["Свободная чёрная зипка", 2690, 0],
    c70: ["Футболка с принтом", 1790, 0],
    d23: ["Чёрные бэгги с подворотами", 3990, 1],
    17: ["Ремень с крупной пряжкой", 890, 3],
    f73: ["Чёрные кеды на толстой подошве", 3490, 2],
    3113: ["Полосатый свитер", 2790, 0],
    3101: ["Чёрная мини-юбка", 1690, 1],
    a73: ["Чёрные гетры", 790, 3],
    c64: ["Белые кеды с тёмными деталями", 2690, 2],
    f50: ["Сумка через плечо с мордочкой", 1190, 3],
    a90: ["Чёрные банты", 390, 3],
    a102: ["Белый лонгслив с крестами", 1990, 0],
    3104: ["Чёрная мини-юбка в складку", 1690, 1],
    3210: ["Полосатые гольфы", 590, 3],
    3125: ["Белые пушистые гетры", 1490, 3],
    2720: ["Чёрные туфли на платформе", 4290, 2],
    b13: ["Кепка с декором", 990, 3],
    b00: ["Чёрные митенки", 690, 3],
    40: ["Ремень с заклёпками", 790, 3],
    b24: ["Подвеска на шнурке", 590, 3],
    b34: ["Чёрное худи с принтом", 3490, 0],
    d22: ["Серые свободные джинсы", 3990, 1],
    c102: ["Чёрные ботинки с металлическим носком", 5490, 2],
    310: ["Чёрная футболка с принтом", 1690, 0],
    b42: ["Белый лонгслив", 1290, 0],
    b51: ["Синие бэгги с рисунком", 3290, 1],
    b60: ["Чёрные кеды с белой шнуровкой", 3790, 2],
    b70: ["Чёрная кепка", 990, 3],
    501: ["Тёмные очки", 690, 3],
    b80: ["Зипка с меховой отделкой", 3990, 0],
    1546: ["Широкие чёрные брюки", 2390, 1],
    f32: ["Чёрные скейт-кеды", 3490, 2],
    b91: ["Чёрный кроп-топ со звездой", 1290, 0],
    3130: ["Колготки с рисунком", 590, 3],
    "61_5": ["Чёрные пушистые гетры", 1490, 3],
    2540: ["Чёрная обувь на платформе", 3990, 2],
    c43: ["Чёрная зипка", 2390, 0],
    d83: ["Сумка-игрушка", 1290, 3],
    e1926: ["Чёрный чокер", 490, 3],
    f65: ["Серая зипка с вышивкой", 2790, 0],
    394: ["Широкие голубые джинсы", 3590, 1],
    1620: ["Светлые кеды", 3490, 2],
    1284: ["Брелок на джинсы", 390, 3],
    c54: ["Чёрная объёмная кофта", 2790, 0],
    3106: ["Чёрная мини-юбка", 1690, 1],
    2680: ["Чёрные ботинки на платформе", 4990, 2],
    f02: ["Чёрные колготки", 590, 3],
    252: ["Белая футболка оверсайз", 1990, 0],
    r5: ["Чёрные ботинки на массивной подошве", 5990, 2],
    3202: ["Чёрная зипка с белым принтом", 3290, 0],
    f92: ["Колготки в сетку", 490, 3],
    h3151: ["Белые ботинки на платформе", 5490, 2],
    c15: ["Чёрный лонгслив с графикой", 2990, 0],
    c00: ["Карго с контрастной строчкой", 3890, 1],
    5: ["Светлые заколки", 290, 3],
    c31: ["Чёрная сумка с белым рисунком", 1390, 3],
    c80: ["Тёмный джемпер в полоску", 2490, 0],
    f40: ["Чёрные полуботинки на платформе", 3290, 2],
    g752: ["Чёрная объёмная куртка", 3690, 0],
    d24: ["Широкие серые джинсы", 3590, 1],
    a61: ["Тёмные полуботинки на высокой подошве", 4990, 2],
    d02: ["Чёрно-серебристые наушники", 2490, 3],
    a12: ["Тонкая цепочка", 690, 3],
    a42: ["Чёрный ремень с пряжкой", 990, 3],
    d30: ["Подвеска на джинсы", 490, 3],
    850: ["Тёмная футболка с графикой", 1690, 0],
    290: ["Чёрный лонгслив", 1390, 0],
    395: ["Чёрные широкие джинсы", 3490, 1],
    d64: ["Браслет с шипами", 790, 3],
    f105: ["Рваные серые джинсы", 3190, 1],
    114: ["Чёрная сумка через плечо", 1290, 3],
    268: ["Чёрная футболка", 1290, 0],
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
  const sources = {
    c40: "https://asyoucansee.com/products/zip-front-classic-hoodie",
    c70: "https://www.grailed.com/listings/63311342-streetwear-x-vintage-vintage-beige-fullprint-figured-t-shirt-tee-skulls-print",
    d23: "https://www.aksesuarix.com/u/85531/dark-alloy-wide-leg-super-baggy-siyah-erkek-jean-pantolon",
    17: "https://mingalondon.com/products/flashback-plate-buckle-belt",
    f73: "https://www.vans.com/en-us/p/shoes/knu-skool-5840/knu-skool-VN000EE6GDY",
    3113: "https://www.musinsa.com/products/3477282",
    3101: "https://totoday.vn/chan-vay-nu-totoday-01501-p37886527.html",
    a73: "https://en.zalando.de/esprit-leg-warmers-black-es181f030-q12.html",
    c64: "https://chicagocitysports.com/products/mens-adidas-originals-superstar-shoes-white-black-eg4958",
    f50: "https://nagano-market.jp/products/4582662940109",
    a90: "https://www.gosupps.com/aynkh-2-pcs-big-bow-hair-clips-with-long-silky-satin-solid-color-french-barrette-simple-hair-fastener-accessories-for-women-girls-2-black.html",
    a102: "https://www.sinxter.com/products/triple-cross-1-30",
    3104: "https://www.meshki.us/products/mura-pleated-mini-skirt-black",
    3210: "https://soulofsocks.com/products/colone-black-with-white-lines",
    3125: "https://yellowmellowclawz.com/products/faux-fur-leg-warmers",
    2720: "https://demoniacult.com/products/camel-17bvl",
    b13: "https://univers-skull.com/products/casquette-militaire-tete-de-mort",
    b00: "https://www.gap-france.fr/gants-cashsoft-4",
    40: "https://mingalondon.com/products/zinnia-studded-belt",
    b24: "https://www.trendhim.com/gravel-silver-tone-stainless-steel-cross-black-cord-necklace-p.html",
    b34: "https://vulgarus.pl/pl/p/BRAINDEADFAMILIA-DEADMEN-SKULL-BLUZA-KAPTUR-CZARNA-/5896",
    d22: "https://dnastore.co.mz/products/bershka-calcas-jeans-super-baggy-cinza-escuro",
    c102: "https://www.fashionphile.com/products/balenciaga-calfskin-womens-bulldozer-metal-toe-lace-up-boots-37-black-1783987",
    310: "https://urbanindustry.co.uk/products/carhartt-wip-frontier-t-shirt-black",
    b42: "https://www.decathlon.co.uk/p/mp/fruit-of-the-loom/mens-valueweight-crew-neck-long-sleeve-tshirt-white/_/R-p-c50fb1ab-a50e-406f-ae21-0c33f5a49fef?c=white",
    b51: "https://produto.mercadolivre.com.br/MLB-3935050063-jeans-baggy-y2k-de-alta-streetwear-feminino-hip-hop-caveira-_JM",
    b60: "https://bluetilelounge.com/products/vans-old-skool-black-white",
    b70: "https://www.urbanmonkey.com/products/no-logo",
    501: "https://killstar.com/products/mia-sunglasses",
    b80: "https://brokenpromisesco.com/products/unruly-fur-trim-washed-hoodie",
    1546: "https://www.urbanindustry.co.uk/products/stan-ray-wide-5-pant-washed-black-2261069",
    f32: "https://www.hamiltonplace.com/products/product/dc-court-graffik-all-black-skate-shoes-zumiez-259fc1",
    b91: "https://meninaemoca.com.br/produtos/blusa-cropped-estrela-y2k-preta-koxud/",
    3130: "https://www.endource.com/product/mango-mesh-fishnet-tights/ZTlmc0m6IQABIGGE",
    "61_5": "https://mingalondon.com/products/astra-black-furry-leg-warmers",
    2540: "https://demoniacult.com/products/v-creeper-518bvl",
    c43: "https://wholesale.everybody.world/products/trash-zip-up-hoodie-blanks",
    d83: "https://www.theplace.shop/p/100010461S_S_4550624247672",
    e1926: "https://www.killstar.com/products/susper-choker",
    f65: "https://www.flatspot.com/products/dime-cursive-zip-hoodie-heather-grey",
    394: "https://urbanindustry.co.uk/products/nudie-jeans-rad-rufus-jeans-raw-tracks",
    1620: "https://www.urbanindustry.co.uk/products/adidas-originals-handball-spezial-black-bronzeblack-bronzegum-2260894",
    1284: "https://lazyoaf.com/products/happy-sad-tiny-clothes-keyring",
    c54: "https://pureorthodoxy.de/en/products/oversized-hoodie",
    3106: "https://moussy-global.com/products/010haa31-8481",
    2680: "https://demoniacult.com/products/assault-72bvl",
    f02: "https://www.tesco.com/shop/en-GB/products/323204444",
    252: "https://urbanindustry.co.uk/products/acid-running-acid-castle-t-shirt-bone-ar-0001h-bw",
    r5: "https://www.bol.com/nl/nl/p/new-rock-lage-schoenen-42-shoes-m-106-s1-zwart-zilverkleurig/9200000133188691/",
    3202: "https://us.mingalondon.com/products/go-to-hell-zip-up-hoodie",
    f92: "https://www2.hm.com/en_asia1/productpage.0824432001.html",
    h3151: "https://demoniacult.com/products/ashes-55wvl",
    c15: "https://m.romwe.com/Goth-Spring-Casual-Graphic-Men-Cross-Letter-Graphic-Tee-For-Halloween-School-For-Fall-Long-Sleeve-Top-p-2930091.html",
    c00: "https://www.grailed.com/listings/74639189-avant-garde-x-japanese-brand-x-vintage-vintage-wide-baggy-cargo-pants",
    5: "https://mingalondon.com/products/pierce-it-studs-hair-clips",
    c31: "https://wear.jp/item/65801206/",
    c80: "https://zozo.jp/shop/zozoused/goods-sale/81844576/",
    f40: "https://www.zappos.com/p/unisex-dr-martens-v-1461-quad-mono/product/9821778",
    g752: "https://www.urbanindustry.co.uk/products/columbia-inner-limits-iii-jacket-black",
    d24: "https://www.aksesuarix.com/u/85525/saint-age-wide-leg-super-baggy-antrasit-erkek-jean-pantolon",
    a61: "https://newrock.net.au/products/m-106n-s16",
    d02: "https://www.planetdj.com/sony-mdrxb700",
    a12: "https://www.viragelondon.com/products/curb-chain-silver-2mm",
    a42: "https://milorde.com/products/dress-leather-belts",
    d30: "https://shopee.com.br/Chaveiro-Mosquet%C3%A3o-Cruz-Y2K-Red-i.351626763.19399559623",
    850: "https://brokenpromisesco.com/products/bp-x-hemper-menage-a-trois-tee",
    290: "https://urbanindustry.co.uk/products/arcteryx-kragg-long-sleeve-t-shirt-24k-black-2260449",
    395: "https://urbanindustry.co.uk/products/nudie-jeans-rad-rufus-jeans-black-vintage",
    d64: "https://www.rivithead.com/wristbands/leather/3-row-spike-wristband.html",
    f105: "https://www.grailed.com/listings/48663933-balenciaga-balenciaga-large-baggy-skater-jeans",
    114: "https://mingalondon.com/products/last-call-faux-leather-chain-shoulder-bag",
    268: "https://urbanindustry.co.uk/products/carhartt-wip-chase-t-shirt-carbongold",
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
  const groups = ["Верх", "Брюки и юбки", "Обувь", "Аксессуары"];
  const rub = (x) => x.toLocaleString("ru-RU") + " ₽";
  const all = Object.entries(inventory).map(
    ([code, [title, price, group]]) => ({
      id: code,
      code,
      title,
      price,
      group,
    }),
  );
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
  const filterBar = () =>
    '<div class="refine">' +
    Object.entries({
      style: ["Стиль", [...new Set(available.flatMap(tags))]],
      price: ["Цена до, ₽", [2000, 3000, 5000]],
      size: ["Размер", [...new Set(sizes.flat())]],
      brand: [
        "Бренд",
        [...new Set(available.map(brand).filter(Boolean))].sort(),
      ],
    })
      .map(
        ([key, [label, values]]) =>
          '<select aria-label="' +
          label +
          '" data-filter="' +
          key +
          '"><option value="">' +
          label +
          "</option>" +
          options(values.map(String), filters[key]) +
          "</select>",
      )
      .join("") +
    "<button data-reset>Сбросить</button></div>";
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
          "</strong><b>" +
          p.title +
          "</b><p>" +
          (models[p.code] || groups[p.group]) +
          "</p></a>",
      )
      .join("") +
    "</div>";
  const tabs = (a, k, prefix) =>
    '<div class="filters">' +
    a
      .map(
        (s, i) =>
          '<a class="' +
          (k == i ? "active" : "") +
          '" href="#' +
          prefix +
          i +
          '">' +
          s +
          "</a>",
      )
      .join("") +
    "</div>";
  const row = (a, b, h) =>
    '<div class="row"><h2>' +
    a +
    '</h2><a href="#' +
    h +
    '"><b>' +
    b +
    "</b></a></div>";
  const hero =
    '<div class="hero"><div class="pic left"></div><div class="pic middle"></div><div class="pic right"></div><div class="sticker">ДРОП № 01</div><h1>На районе</h1><p>Уличная одежда локальных магазинов</p><a class="btn" href="#drop">Смотреть дроп</a><small>Футболки от 1 290 ₽</small><small>Аксессуары от 290 ₽</small></div>';
  const query = document.querySelector("#query");
  const decode = (h) =>
    (new URLSearchParams(h).get("search") || "").slice(0, 80).toWellFormed();
  const normal = (s) =>
    s
      .toLowerCase()
      .replaceAll("ё", "е")
      .replace(/нью\s*рок[аи]?|new\s*rock/g, "newrock")
      .replace(/зипк[иуа]|зип худи/g, "зипк")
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
      (p.group === 1 ? "" : groups[p.group]) +
      (p.group === 1 ? " низ" : "") +
      (collections[0].includes(p.code) ? " Гараж 17" : "");
    if (p.group === 1 && /джинс|бэгги/i.test(p.title))
      keywords += " джинсы бэгги baggy";
    if (p.code === "1546") keywords += " джинсы бэгги";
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
    location.hash = q ? "search=" + encodeURIComponent(q) : "items";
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
    '<div class="line"><a href="#items">Каталог</a>' +
    ["Худи", "Зипки", "Футболки", "Джинсы"]
      .map(
        (g) => '<a href="#search=' + encodeURIComponent(g) + '">' + g + "</a>",
      )
      .join("") +
    '<a href="#items3">Обувь</a><a href="#items4">Аксессуары</a></div>';
  const portraits = {
    5000: ["r37", "pin8", "look4", "pin6"],
    3000: ["pin2", "noise", "pin7", "look4"],
    2000: ["look1", "r37", "r36", "pin2"],
  };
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
    '<p class="caption">Цена за одну вещь. Фото передают стиль категории.</p><div class="portraits">' +
    portraits[n]
      .map(
        (photo, i) =>
          '<a href="#budget' +
          (n === 2000 && i === 2 ? 0 : i + 1) +
          '">' +
          '<img src="photos/look-' +
          photo +
          '-s.webp" alt="">' +
          "<b>" +
          (n === 2000 && i === 2 ? "Все вещи" : groups[i]) +
          "</b></a>",
      )
      .join("") +
    "</div>";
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
    let a = available.filter((p) =>
      searching
        ? matches(p, q)
        : store
          ? collections[0].includes(p.code)
          : drop
            ? collections[1].includes(p.code)
            : !k || p.group === k - 1,
    );
    a = a.filter(
      (p) =>
        (!filters.style || tags(p).includes(filters.style)) &&
        (!filters.price || p.price <= +filters.price) &&
        (!filters.size || sizes[p.group].includes(filters.size)) &&
        (!filters.brand || brand(p) === filters.brand),
    );
    page = Math.max(1, Math.min(page, Math.ceil(a.length / 12)));
    let title = searching
      ? "Результаты поиска"
      : store
        ? "Гараж 17"
        : drop
          ? "На районе"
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
      (searching
        ? ""
        : store || drop
          ? ""
          : tabs(["Все", ...groups], k, "items")) +
      filterBar() +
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
      /^(?:(?:items[0-4]?|drop|store)(?:&page=[1-9]\d?)?|budget[0-4]|home|saved|bag|checkout|done|looks?\d*|product[a-z0-9_]+)$/.test(
        raw,
      )
    )
      return raw;
    return "home";
  }
  function draw() {
    const pageRoute = route();
    if (location.hash && location.hash !== "#" + pageRoute)
      history.replaceState(null, "", "#" + pageRoute);
    if (positions.size > 80) positions.delete(positions.keys().next().value);
    if (current !== location.hash) {
      positions.set(current, scrollY);
      current = location.hash;
    }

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
      positions.delete(current);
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
        ? "На районе"
        : h.startsWith("look")
          ? "Образы"
          : h === "bag"
            ? "Корзина"
            : h === "checkout"
              ? "Оформление"
              : "Каталог") + " | NEMIGO";
    main.innerHTML = s;
    observePhotos();
    counters();
    query.value = h.startsWith("search=") ? decode(h) : "";
    scrollTo(0, positions.get(current) || 0);
  }
  function refresh() {
    positions.delete(current);
    history.replaceState(null, "", location.hash.split("&page=")[0]);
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
  function seller(code) {
    try {
      const url = new URL(sources[code]);
      if (url.protocol !== "https:" || url.username || url.password) return "";
      const link = document.createElement("a");
      link.href = url.href;
      link.className = "source";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Посмотреть у продавца";
      return link.outerHTML;
    } catch {
      return "";
    }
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
      (p.group + 1) +
      '">Каталог / ' +
      groups[p.group] +
      "</a><h2>" +
      p.title +
      "</h2>" +
      (models[p.code] ? "<p>" + models[p.code] + "</p>" : "") +
      '<div class="price">' +
      rub(p.price) +
      "</div>" +
      seller(p.code) +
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
      '</button><p class="note">Демо. Цена и размеры условные. Замеры и состав уточняй у продавца.</p><details><summary>Получение и примерка</summary><p>В демо можно выбрать самовывоз с примеркой или курьера. Реальные заказы не создаются.</p></details></article></section><section class="night">' +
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
      '<p class="caption">Демо без оплаты и отправки данных · Итого ' +
      rub(due) +
      '</p><div class="basket"><div>' +
      list +
      '</div><article><h3>Твой заказ</h3><div class="pair">Товары<strong>' +
      rub(total) +
      "</strong></div>" +
      (check
        ? '<fieldset class="delivery"><legend>Доставка по Москве</legend>' +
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
    if (!link || link.closest(".pager") || link.closest(".filters")) return;
    if (/^#(items|store|drop|search)/.test(link.hash)) {
      Object.keys(filters).forEach((k) => (filters[k] = ""));
      positions.delete(link.hash);
      if (link.hash === location.hash) draw();
    }
  });
  history.scrollRestoration = "manual";
  document.querySelector("dialog").onclick = (e) => e.currentTarget.close();
  window.onhashchange = draw;
  draw();
})();
