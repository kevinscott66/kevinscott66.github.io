const productsData = [
  ["berry", "Розовый атлас", "Нежный розовый цвет и мягкие волны.", "berry-natural-v1", 69000],
  ["vanilla", "Ванильное", "Мягкий ванильный оттенок и сливочная текстура.", "vanilla-cutout", 65000],
  ["chocolate", "Шоколадное", "Глубокий шоколадный цвет и мягкие складки.", "chocolate-cutout", 74000],
  ["caramel", "Карамельное", "Тёплый карамельный оттенок и плавные волны.", "caramel-cutout", 72000],
  ["classic", "Сливочная классика", "Светлый сливочный оттенок и воздушная текстура.", "classic-natural-v1", 59000],
];

export const products = productsData.map(([id, name, description, file, price]) => ({
  id, name, description, price, image: `./assets/${file}.webp`, weight: "500 г", available: true,
  sourcePhoto: id === "classic" ? null : `./assets/${id}-original.webp`,
}));
