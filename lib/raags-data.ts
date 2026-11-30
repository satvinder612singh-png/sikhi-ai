export interface RaagInfo {
  order: number;
  name: string;
  gurmukhi: string;
  angRange: string;
  pehar: "Amrit Vela" | "Morning" | "Afternoon" | "Evening" | "Night";
  timeWindow: string;
  ras: string;
  gurus: string;
}

export const SGGS_31_RAAGS: RaagInfo[] = [
  { order: 1, name: "Sri Raag", gurmukhi: "ਸਿਰੀ ਰਾਗੁ", angRange: "14–93", pehar: "Evening", timeWindow: "6 PM – 9 PM", ras: "Detachment, humility & reverence", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev; Kabir, Trilochan, Beni, Ravidas" },
  { order: 2, name: "Majh", gurmukhi: "ਮਾਝ", angRange: "94–150", pehar: "Afternoon", timeWindow: "3 PM – 6 PM", ras: "Tender longing & Barah Maha union", gurus: "Guru Nanak, Angad, Amar Das, Ram Das, Arjan Dev" },
  { order: 3, name: "Gauri", gurmukhi: "ਗਉੜੀ", angRange: "151–346", pehar: "Evening", timeWindow: "6 PM – 9 PM", ras: "Serious contemplation & Sukhmani peace", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Ravidas" },
  { order: 4, name: "Asa", gurmukhi: "ਆਸਾ", angRange: "347–488", pehar: "Amrit Vela", timeWindow: "3 AM – 6 AM", ras: "Dawn hope & Asa Di Vaar awakening", gurus: "Guru Nanak, Angad, Amar Das, Ram Das, Arjan Dev; Kabir, Namdev, Ravidas, Dhanna" },
  { order: 5, name: "Gujri", gurmukhi: "ਗੂਜਰੀ", angRange: "489–526", pehar: "Morning", timeWindow: "9 AM – 12 PM", ras: "Quiet devotion & inner contentment", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev; Kabir, Namdev, Ravidas, Trilochan, Jaidev" },
  { order: 6, name: "Devgandhari", gurmukhi: "ਦੇਵਗੰਧਾਰੀ", angRange: "527–536", pehar: "Morning", timeWindow: "9 AM – 12 PM", ras: "Humble plea & surrender of ego", gurus: "Guru Ram Das, Arjan Dev, Tegh Bahadur" },
  { order: 7, name: "Bihagara", gurmukhi: "ਬਿਹਾਗੜਾ", angRange: "537–556", pehar: "Night", timeWindow: "9 PM – 12 AM", ras: "Nocturnal yearning & serene joy", gurus: "Guru Ram Das, Arjan Dev" },
  { order: 8, name: "Wadahans", gurmukhi: "ਵਡਹੰਸੁ", angRange: "557–594", pehar: "Afternoon", timeWindow: "12 PM – 3 PM", ras: "Lavan & Alahnian: joy & cosmic acceptance", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev" },
  { order: 9, name: "Sorath", gurmukhi: "ਸੋਰਠਿ", angRange: "595–659", pehar: "Night", timeWindow: "9 PM – 12 AM", ras: "Soothing trust & steady confidence", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Ravidas, Bhikhan" },
  { order: 10, name: "Dhanasari", gurmukhi: "ਧਨਾਸਰੀ", angRange: "660–695", pehar: "Afternoon", timeWindow: "12 PM – 3 PM", ras: "Aarti (Gagan Mai Thaal): cosmic wonder", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Ravidas, Sain, Pipa, Dhanna" },
  { order: 11, name: "Jaitsri", gurmukhi: "ਜੈਤਸਰੀ", angRange: "696–710", pehar: "Evening", timeWindow: "3 PM – 6 PM", ras: "Perseverance & humility over pride", gurus: "Guru Ram Das, Arjan Dev, Tegh Bahadur" },
  { order: 12, name: "Todi", gurmukhi: "ਟੋਡੀ", angRange: "711–718", pehar: "Morning", timeWindow: "9 AM – 12 PM", ras: "Plaintive gentleness & refuge", gurus: "Guru Ram Das, Arjan Dev, Tegh Bahadur; Namdev" },
  { order: 13, name: "Bairari", gurmukhi: "ਬੈਰਾੜੀ", angRange: "719–720", pehar: "Afternoon", timeWindow: "12 PM – 3 PM", ras: "Concentrated remembrance", gurus: "Guru Ram Das, Arjan Dev" },
  { order: 14, name: "Tilang", gurmukhi: "ਤਿਲੰਗ", angRange: "721–727", pehar: "Afternoon", timeWindow: "3 PM – 6 PM", ras: "Compassion & Baburvani candour", gurus: "Guru Nanak, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev" },
  { order: 15, name: "Suhi", gurmukhi: "ਸੂਹੀ", angRange: "728–794", pehar: "Morning", timeWindow: "9 AM – 12 PM", ras: "Anand Karaj (Lavan) bridal joy", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev; Kabir, Ravidas, Sheikh Farid" },
  { order: 16, name: "Bilawal", gurmukhi: "ਬਿਲਾਵਲੁ", angRange: "795–858", pehar: "Morning", timeWindow: "6 AM – 9 AM", ras: "Morning radiance & grateful peace", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Ravidas, Sadhna" },
  { order: 17, name: "Gaund", gurmukhi: "ਗੋਂਡ", angRange: "859–875", pehar: "Morning", timeWindow: "9 AM – 12 PM", ras: "Fortitude dispelling illusion", gurus: "Guru Ram Das, Arjan Dev; Kabir, Namdev, Ravidas" },
  { order: 18, name: "Ramkali", gurmukhi: "ਰਾਮਕਲੀ", angRange: "876–974", pehar: "Amrit Vela", timeWindow: "5 AM – 8 AM", ras: "Anand Sahib & Sidh Gosht equipoise", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Ravidas, Beni, Satta & Balwand" },
  { order: 19, name: "Nat Narayan", gurmukhi: "ਨਟ ਨਾਰਾਇਣ", angRange: "975–983", pehar: "Evening", timeWindow: "6 PM – 9 PM", ras: "Spirited focus on the Beloved", gurus: "Guru Ram Das, Arjan Dev" },
  { order: 20, name: "Mali Gaura", gurmukhi: "ਮਾਲੀ ਗਉੜਾ", angRange: "984–988", pehar: "Afternoon", timeWindow: "3 PM – 6 PM", ras: "Cheerful contentment in Simran", gurus: "Guru Ram Das, Arjan Dev; Namdev" },
  { order: 21, name: "Maru", gurmukhi: "ਮਾਰੂ", angRange: "989–1106", pehar: "Afternoon", timeWindow: "12 PM – 3 PM", ras: "Fearless detachment in solitude", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Jaidev, Ravidas" },
  { order: 22, name: "Tukhari", gurmukhi: "ਤੁਖਾਰੀ", angRange: "1107–1117", pehar: "Night", timeWindow: "12 AM – 3 AM", ras: "Barah Maha seasonal yearning", gurus: "Guru Nanak, Ram Das, Arjan Dev" },
  { order: 23, name: "Kedara", gurmukhi: "ਕੇਦਾਰਾ", angRange: "1118–1124", pehar: "Night", timeWindow: "9 PM – 12 AM", ras: "Solemn humility & sanctuary", gurus: "Guru Ram Das, Arjan Dev; Kabir, Ravidas" },
  { order: 24, name: "Bhairao", gurmukhi: "ਭੈਰਉ", angRange: "1125–1167", pehar: "Amrit Vela", timeWindow: "3 AM – 6 AM", ras: "Sovereign gravity at dawn", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev; Kabir, Namdev, Ravidas" },
  { order: 25, name: "Basant", gurmukhi: "ਬਸੰਤੁ", angRange: "1168–1196", pehar: "Morning", timeWindow: "Spring / Any Time", ras: "Vernal renewal of the soul", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Ramanand, Namdev, Ravidas" },
  { order: 26, name: "Sarang", gurmukhi: "ਸਾਰੰਗ", angRange: "1197–1253", pehar: "Afternoon", timeWindow: "12 PM – 3 PM", ras: "Chatrik thirst for Divine Grace", gurus: "Guru Nanak, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Parmanand, Surdas" },
  { order: 27, name: "Malar", gurmukhi: "ਮਲਾਰ", angRange: "1254–1293", pehar: "Night", timeWindow: "Monsoon / 9 PM – 12 AM", ras: "Cooling monsoon relief", gurus: "Guru Nanak, Angad, Amar Das, Ram Das, Arjan Dev; Namdev, Ravidas" },
  { order: 28, name: "Kanara", gurmukhi: "ਕਾਨੜਾ", angRange: "1294–1318", pehar: "Night", timeWindow: "9 PM – 12 AM", ras: "Royal evening majesty & prayer", gurus: "Guru Ram Das, Arjan Dev; Namdev" },
  { order: 29, name: "Kalyan", gurmukhi: "ਕਲਿਆਣ", angRange: "1319–1326", pehar: "Evening", timeWindow: "6 PM – 9 PM", ras: "Auspicious dusk tranquility", gurus: "Guru Ram Das, Arjan Dev" },
  { order: 30, name: "Prabhati", gurmukhi: "ਪ੍ਰਭਾਤੀ", angRange: "1327–1351", pehar: "Amrit Vela", timeWindow: "4 AM – 7 AM", ras: "First light: pure illumination", gurus: "Guru Nanak, Amar Das, Ram Das, Arjan Dev, Tegh Bahadur; Kabir, Namdev, Beni" },
  { order: 31, name: "Jaijawanti", gurmukhi: "ਜੈਜਾਵੰਤੀ", angRange: "1352–1353", pehar: "Night", timeWindow: "9 PM – 12 AM", ras: "Victorious composure (Guru Tegh Bahadur Ji)", gurus: "Guru Tegh Bahadur Ji" },
];
