import { plural } from "/js/lib/plural.js";

export function pagesLabel(count) {
  return `${count} ${plural(count, "сторінка", "сторінки", "сторінок")}`;
}

export async function openPdf(file) {
  const { PDFDocument } = await import("/vendor/pdf-lib.js");
  try {
    return await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  } catch (error) {
    if (/encrypted/i.test(error.message)) throw new Error(`${file.name} захищений паролем. Зніми захист і спробуй ще раз.`);
    throw new Error(`Не вдалося відкрити ${file.name}. Схоже, це не PDF або файл пошкоджений.`);
  }
}

export function parseRanges(text, count) {
  const parts = text.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
  if (!parts.length) throw new Error("Вкажи сторінки, наприклад 1-3, 5, 8-.");
  return parts.map((part) => {
    const match = part.match(/^(\d*)\s*[-–—]\s*(\d*)$/) ?? part.match(/^(\d+)()$/);
    if (!match || (!match[1] && !match[2])) throw new Error(`Не розумію «${part}». Пиши номери через кому, діапазони через дефіс: 1-3, 5, 8-.`);
    const from = match[1] ? Number(match[1]) : 1;
    const to = /[-–—]/.test(part) ? (match[2] ? Number(match[2]) : count) : from;
    for (const page of [from, to]) {
      if (page < 1 || page > count) throw new Error(`У файлі ${pagesLabel(count)}, сторінки ${page} нема.`);
    }
    if (from > to) throw new Error(`У діапазоні «${part}» початок більший за кінець.`);
    return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
  });
}
