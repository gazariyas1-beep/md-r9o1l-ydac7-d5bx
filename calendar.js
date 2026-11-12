// Ethiopian calendar helpers: the date of any day, the saint or feast of each day, and the moveable feasts.
// Monthly saint days follow the Ethiopian Orthodox calendar of saints (each of the 30 days of the month belongs to a saint).
const ECAL = (() => {
  const MONTHS = [['Meskerem', 'መስከረም'], ['Tikimt', 'ጥቅምት'], ['Hidar', 'ኅዳር'], ['Tahsas', 'ታኅሣሥ'], ['Tir', 'ጥር'], ['Yekatit', 'የካቲት'], ['Megabit', 'መጋቢት'], ['Miazia', 'ሚያዝያ'], ['Ginbot', 'ግንቦት'], ['Sene', 'ሰኔ'], ['Hamle', 'ሐምሌ'], ['Nehase', 'ነሐሴ'], ['Pagume', 'ጳጉሜን']];
  const EPOCH = 1724221;                                   // Julian day number of 1 Meskerem, year 1
  const jdnG = (y, m, d) => { const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3; return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045; };
  const jdnJ = (y, m, d) => { const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3; return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083; };
  const gFromJdn = j => { const a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4), d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153); return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 }; };
  const ethFromJdn = j => { const b = j - (EPOCH - 365), r = b % 1461, n = (r % 365) + 365 * Math.floor(r / 1460); return { y: 4 * Math.floor(b / 1461) + Math.floor(r / 365) - Math.floor(r / 1460), m: Math.floor(n / 30) + 1, d: (n % 30) + 1 }; };
  const jdnE = (y, m, d) => EPOCH + 365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + d - 1;
  const daysIn = (y, m) => m < 13 ? 30 : (y % 4 === 3 ? 6 : 5);
  const weekday = j => (j + 1) % 7;                        // 0 = Sunday
  const easterJdn = y => { const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, s = d + e + 114; return jdnJ(y, Math.floor(s / 31), (s % 31) + 1); };
  const mk = (en, am, keys, rx) => ({ en, am, keys: keys || [], rx: rx || null });
  const DAYS = [null,
    mk('Birth of the Virgin Mary (Lideta) and Elijah', 'ልደታ ለማርያም · ቅዱስ ኤልያስ', ['mary'], /ልደታ|Lideta|ኤልያስ|Elijah/i),
    mk('Thaddeus', 'ቅዱስ ታዴዎስ', [], /ታዴዎስ|Thaddeus|Thaddius/i),
    mk('Presentation of the Virgin Mary (Be\'eta)', 'በዕታ ለማርያም', ['mary']),
    mk('John, son of Thunder', 'ቅዱስ ዮሐንስ ወልደ ነጎድጓድ', []),
    mk('Peter and Paul, and Abune Gebre Menfes Kidus', 'ቅዱስ ጴጥሮስና ጳውሎስ · አቡነ ገብረ መንፈስ ቅዱስ', ['peterpaul', 'gebre']),
    mk('Our Lady of Qusquam', 'ቁስቋም ማርያም', ['mary'], /ቁስቋም|Kuskuam|Qusquam/i),
    mk('Holy Trinity', 'ቅድስት ሥላሴ', ['trinity']),
    mk('Cyrus and Abba Banuda', 'ቅዱስ ቂሮስ · አባ ባኑዳ', []),
    mk('Thomas', 'ቅዱስ ቶማስ', []),
    mk('The Holy Cross', 'መስቀል', ['meskel']),
    mk('Anne and Joachim, parents of the Virgin Mary', 'ቅድስት ሐና · ቅዱስ ኢያቄም', [], /ኢያቄም|Joachim|ሐና|Hanna/i),
    mk('Archangel Michael', 'ቅዱስ ሚካኤል', ['michael']),
    mk('God the Father, and Archangel Raphael', 'እግዚአብሔር አብ · ቅዱስ ሩፋኤል', ['raphael']),
    mk('Abuna Aregawi', 'አቡነ አረጋዊ', []),
    mk('Cyricus and his mother Julitta', 'ቅዱስ ቂርቆስ · ቅድስት ኢየሉጣ', [], /ቂርቆስ|Kirkos|Cyricus|Qirqos/i),
    mk('Covenant of Mercy (Kidane Mehret)', 'ኪዳነ ምሕረት', ['mary'], /ኪዳነ ?ም[ሕህ]ረት|Covenant of Mercy|Kidane/i),
    mk('Stephen the Martyr', 'ቅዱስ እስጢፋኖስ', [], /እስጢፋኖስ|Stephen|Estifanos/i),
    mk('Ewostatewos', 'ቅዱስ ኤዎስጣቴዎስ', []),
    mk('Archangel Gabriel', 'ቅዱስ ገብርኤል', ['gabriel']),
    mk('Hnstata', 'ሕንጸታ', []),
    mk('The Virgin Mary, Mother of God', 'እመቤታችን ቅድስት ድንግል ማርያም', ['mary']),
    mk('Archangel Uriel', 'ቅዱስ ዳክዮስ · ቅዱስ ኡራኤል', [], /ኡራኤል|Uriel/i),
    mk('Saint George', 'ቅዱስ ጊዮርጊስ', ['george']),
    mk('Abune Tekle Haymanot', 'አቡነ ተክለ ሃይማኖት', ['tekle']),
    mk('Saint Mercurius', 'ቅዱስ መርቆሬዎስ', [], /መርቆሬዎስ|Mercurius|Merkorios/i),
    mk('Thomas the Apostle', 'ቅዱስ ቶማስ ሐዋርያ', []),
    mk('Medhane Alem (Savior of the World)', 'መድኃኔ ዓለም', ['medhane']),
    mk('Emmanuel', 'ቅዱስ አማኑኤል', [], /አማኑኤል|Emmanuel|Immanuel/i),
    mk('Birth of Christ, and Saint Arsema', 'በዓለ ወልድ · ቅድስት አርሴማ', ['lidet'], /አርሴማ|Arsema/i),
    mk('Mark the Evangelist', 'ቅዱስ ማርቆስ ወንጌላዊ', [], /ማርቆስ|Markos/i)];
  const F = (en, am, keys, rx) => Object.assign(mk(en, am, keys, rx), { feast: true });
  const FIXED = {
    '1-1': F('Ethiopian New Year (Enkutatash)', 'እንቁጣጣሽ (ዓውደ ዓመት)', ['newyear']),
    '1-16': F('Demera (eve of Meskel)', 'ደመራ', ['meskel']),
    '1-17': F('Meskel (Finding of the True Cross)', 'መስቀል', ['meskel']),
    '3-12': F('Annual feast of Archangel Michael', 'ዓመታዊ በዓለ ሚካኤል', ['michael']),
    '3-21': F('Feast of Saint Mary of Zion', 'ጽዮን ማርያም', ['mary'], /ጽዮን|Zion/i),
    '4-29': F('Christmas (Genna)', 'ልደት (ገና)', ['lidet']),
    '5-10': F('Ketera (eve of Timket)', 'ከተራ', ['timket']),
    '5-11': F('Timket (Epiphany)', 'ጥምቀት', ['timket']),
    '5-21': F('Falling asleep of the Virgin Mary', 'ዕረፍተ ማርያም', ['mary']),
    '9-1': F('Lideta Maryam (Birth of the Virgin Mary)', 'ልደታ ለማርያም', ['mary']),
    '10-12': F('Annual feast of Archangel Michael', 'ዓመታዊ በዓለ ሚካኤል', ['michael']),
    '12-13': F('Debre Tabor (Transfiguration)', 'ደብረ ታቦር (ቡሄ)', ['transfig']),
    '12-16': F('Assumption of the Virgin Mary', 'ፍልሰታ ለማርያም', ['mary'])
  };
  function items(j) {
    const e = ethFromJdn(j), g = gFromJdn(j), out = [], dd = j - easterJdn(g.y);     // days from Easter
    if (dd === -7) out.push(F('Hosanna (Palm Sunday)', 'ሆሣዕና', ['hosanna']));
    else if (dd > -7 && dd < 0) out.push(F('Holy Week', 'ሕማማት', ['passion']));
    else if (dd === 0) out.push(F('Easter (Resurrection)', 'ትንሣኤ', ['tinsae']));
    else if (dd > 0 && dd < 39) out.push(mk('Easter season', 'ትንሣኤ', ['tinsae']));
    else if (dd === 39) out.push(F('Ascension', 'ዕርገት', ['ascension']));
    else if (dd === 49) out.push(F('Pentecost', 'ጰራቅሊጦስ', ['pentecost']));
    const fx = FIXED[e.m + '-' + e.d]; if (fx) out.push(fx);
    if (e.m === 12 && e.d < 16 && e.d !== 13) out.push(mk('Filseta (fast of Saint Mary)', 'ጾመ ፍልሰታ', ['mary']));
    if (e.m <= 12 && DAYS[e.d]) out.push(Object.assign({ monthly: true }, DAYS[e.d]));
    return out;
  }
  return { MONTHS, jdnG, gFromJdn, ethFromJdn, jdnE, daysIn, weekday, easterJdn, items, DAYS };
})();
