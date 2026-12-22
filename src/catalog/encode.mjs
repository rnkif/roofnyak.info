export default {
  id: "encode",
  name: "Кодування",
  tools: [
    { id: "base64", name: "Base64", desc: "текст в Base64 і назад,кирилиця без кракозябр", keywords: "base64 encode decode" },
    { id: "base64-file", name: "Файл у Base64", desc: "файл в Base64 чі data URI і назад в файл", keywords: "base64 file data uri картинка" },
    { id: "url-encode", name: "URL-кодування", desc: "кодує і розкодовує оці %D0%BF%D1%80", keywords: "url encode decode percent urlencode" },
    { id: "html-entities", name: "HTML-сутності", desc: "&lt;,&amp;,&quot; і решта в символи і назад", keywords: "html entities escape unescape" },
    { id: "hex", name: "Текст у hex і двійковий", desc: "байти тексту в hex,двійковому чі десятковому і назад", keywords: "hex binary ascii bytes двійковий" },
    { id: "base32", name: "Base32", desc: "Base32 і Base32hex туди і назад", keywords: "base32 encode decode" },
    { id: "jwt", name: "Розбір JWT", desc: "шо всередині JWT-токена і чі він ще живий", keywords: "jwt token decode json web token" },
    { id: "unicode-escape", name: "Unicode-екранування", desc: "текст в \\u0444 і назад", keywords: "unicode escape \\u unescape" },
    { id: "punycode", name: "Punycode", desc: "кирилічні домени в xn-- і назад", keywords: "punycode idn домен xn--" },
    { id: "mojibake", name: "Кракозябри", desc: "лікує кракозябри після кривого кодування: Ïðèâ³ò → Привіт", keywords: "mojibake кодування cp1251 koi8 кракозябри encoding" },
    { id: "escape", name: "Екранування рядків", desc: "екранування для JSON,JS,HTML,SQL,регулярок і shell", keywords: "escape string json sql regex shell" },
  ],
};
