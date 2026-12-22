export default {
  id: "electronics",
  name: "Електроніка",
  tools: [
    { id: "resistor", name: "Маркування резисторів", desc: "номінал по кольорових смужках і смужки по номіналу", keywords: "resistor color code смужки резистор опір" },
    { id: "smd", name: "SMD-резистори", desc: "номінал по коду на корпусі: 103,4R7,01C", keywords: "smd resistor code eia-96" },
    { id: "capacitor", name: "Маркування конденсаторів", desc: "код 104,472 чі 2n2 в піко,нано і мікрофаради", keywords: "capacitor code конденсатор ємність" },
    { id: "ohm", name: "Закон Ома", desc: "напруга,струм,опір і потужність по любих двох", keywords: "ohm law закон ома напруга струм опір потужність" },
    { id: "divider", name: "Дільник напруги", desc: "шо буде на виході дільника чі які резистори туди ставить", keywords: "voltage divider дільник" },
    { id: "led", name: "Резистор для світлодіода", desc: "який резистор поставить шоб світлодіод не згорів", keywords: "led resistor світлодіод" },
    { id: "series-parallel", name: "Послідовне і паралельне", desc: "загальний опір,ємність чі індуктивність кількох деталей", keywords: "series parallel послідовне паралельне з'єднання" },
    { id: "e-series", name: "Номінальні ряди", desc: "найближчий стандартний номінал з рядів E6-E96", keywords: "e12 e24 e96 standard values номінал" },
    { id: "timer555", name: "Таймер 555", desc: "частота і шпаруватість NE555,і тривалість в моностабільному режимі", keywords: "555 timer ne555 astable monostable" },
    { id: "rc-filter", name: "RC-фільтр", desc: "частота зрізу і постійна часу RC-ланки", keywords: "rc filter cutoff frequency фільтр зрізу" },
    { id: "battery", name: "Скільки протягне батарея", desc: "на скільки хватить павербанка,зарядки чі акума коли свєта нема", keywords: "battery runtime powerbank ecoflow акумулятор павербанк світло" },
    { id: "energy", name: "Споживання і вартість", desc: "скільки кВт·год їсть прилад і скільки за це платить", keywords: "energy kwh electricity cost електрика тариф споживання" },
    { id: "awg", name: "Переріз дроту", desc: "AWG в мм² і назад,опір на метр", keywords: "awg wire gauge переріз дріт мм2" },
  ],
};
