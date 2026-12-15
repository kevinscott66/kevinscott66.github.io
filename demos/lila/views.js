const main = document.querySelector("main"),
      names = ["Тату", "Маникюр"],
      photos = [
        [282, 123, 195, 191],
        [23, 123, 197, 191],
      ];
    function pic(a, file = 2, r = 1) {
      let [x, y, w, h] = a,
        s = file ? 502 : 550,
        t = file ? 900 : 980;
      return (
        '<svg viewBox="' +
        [x, y + (h - w / r) / 2, w, w / r].join(" ") +
        '" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><image href="Lila' +
        file +
        '.webp" width="' +
        s +
        '" height="' +
        t +
        '" preserveAspectRatio="none"/></svg>'
      );
    }
    const foot =
      '<footer><span>Москва<br>ул. Лесная, 8</span><a href="https://yandex.ru/maps/?text=Москва%20Лесная%208" target="_blank" rel="noopener">На карте ↗</a></footer><p style="text-align:center"><a href="https://lila.dobropalm.tech/admin">Кабинет мастера маникюра</a></p><p style="text-align:center"><a href="#admin">Демо для тату-мастера</a></p>';
    let k, t, step, service, day, time, extra, idea;
    function show(body) {
      main.innerHTML =
        "<header><strong>Лила</strong>" +
        (k == null
          ? "<small>Демо студии в Москве</small>"
          : '<button class="link" data-action="home">Сменить направление</button>') +
        "</header>" +
        body +
        foot;
      scrollTo(0, 0);
    }
    function home() {
      k = null;
      show(
        '<h1 class="intro">Что вас <em>интересует?</em></h1>' +
          names
            .map(
              (n, i) =>
                '<button class="card" data-action="openDir:' + i + '">' +
                pic(photos[i], 2, 2.38) +
                '<span class="row"><span>' +
                n +
                "<small>" +
                (i
                  ? "Выбрать услугу и время"
                  : "Выбрать эскиз или предложить свой") +
                '</small></span><span class="arr">→</span></span></button>',
            )
            .join(""),
      );
    }
    function openDir(i) {
      if(i===1){ location.assign("https://lila.dobropalm.tech/"); return; }
      k = i;
      t = !i;
      day = time = -1;
      service = 0;
      extra = false;
      idea = false;
      profile();
    }
    function profile() {
      show(
        "<h1>" +
          names[k] +
          '</h1><div class="hero">' +
          pic(photos[k], 2, 1.8) +
          '</div><div class="person">' +
          pic(t ? [157, 614, 84, 84] : [26, 614, 84, 84], 0) +
          "<div><b>" +
          esc(data[k].master) +
          "</b><br><small>" +
          (t ? "Тату-мастер" : "Мастер маникюра") +
          "</small></div></div>" +
          menu() +
          '<button class="cta" data-action="book">' +
          (t ? "Выбрать эскиз или прислать свой" : "Выбрать услугу и время") +
          "</button><h2>" +
          "Работы" +
          '</h2><div class="grid">' +
          [109, 235].map((y) => pic([t ? 422 : 302, y, 102, 102], 0)).join("") +
          "</div><h2>Отзыв</h2><blockquote>" +
          (t
            ? "«Мастер помогла подобрать размер веточки. На руке рисунок смотрится очень тонко»."
            : "«Мастер сохранила длину и подобрала именно тот лиловый оттенок, который я хотела».") +
          "</blockquote><h2>Частые вопросы</h2>" +
          (t
            ? [
                [
                  "Можно прийти со своим рисунком?",
                  "Да, прикрепите его при записи на консультацию.",
                ],
                [
                  "Когда будет известна цена?",
                  "Мастер назовёт стоимость после обсуждения размера и деталей.",
                ],
              ]
            : [
                [
                  "Как добавить снятие?",
                  "Отметьте снятие при выборе услуги. Стоимость увеличится на " +
                    data[1].fee +
                    " ₽.",
                ],
                [
                  "Какой размер предоплаты?",
                  "" +
                    data[1].deposit +
                    " ₽. Остаток оплачивается после визита.",
                ],
              ]
          )
            .map(
              ([a, b]) =>
                "<details><summary>" +
                a +
                "</summary><p>" +
                b +
                "</p></details>",
            )
            .join("") +
          '<button class="cta" data-action="book">' +
          (t ? "Записаться на консультацию" : "Выбрать время") +
          "</button>",
      );
    }
