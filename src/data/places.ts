// Places shown on the map: group 1, approved by the owner on 15 November 2026.
// See docs/places-draft.md for the full list and why each place is included.
//
// Names: standard English spelling first, the owner's spelling in brackets
// when it differs. Positions come from OpenStreetMap (export of 15 Nov 2026);
// the OSM element is noted on each. Sources come from the Hadith and Quran
// tools; hadith numbers are the tool's own numbering, with the tool's link.
// Descriptions are NOT written yet.

export interface Source {
  label: string;
  url: string;
}

export interface Place {
  id: string;
  /** Full name shown in the sheet. */
  name: string;
  /** Short name on the map. */
  short: string;
  /** Which city's group it belongs to (the owner lists Badr under Madinah). */
  city: 'Makkah' | 'Madinah';
  lat: number;
  lon: number;
  /** Where the position comes from. */
  osm: string;
  /** What the pin marks, when that is not obvious. */
  pinNote?: string;
  sources: Source[];
  /** Show the pin only when the camera is closer than this (metres), for a place that sits
   *  so close to another that their labels would overlap further out. */
  showWithin?: number;
  /** Miqats are shown differently: with the region map and the miqat chip. */
  kind?: 'miqat';
  /** For a miqat: only what its sources say (who it is for). No rulings. */
  note?: string;
}

const hadith = (label: string, id: number): Source => ({ label, url: `https://search.hadith-mcp.org/?id=${id}` });

export const PLACES: Place[] = [
  {
    id: 'haram',
    name: 'Masjid al-Haram (Masjidil Haram)',
    short: 'Masjid al-Haram',
    city: 'Makkah',
    lat: 21.42251716,
    lon: 39.82619418,
    osm: 'way/103914569 (centre of the Kaabah)',
    sources: [hadith('Sahih al-Bukhari 1152', 1152), hadith('Sahih Muslim 3262', 10539), hadith('Sahih Muslim 3257', 10534)],
  },
  {
    id: 'nabawi',
    name: 'Al-Masjid al-Nabawi (Masjid Nabawi)',
    short: 'Masjid al-Nabawi',
    city: 'Madinah',
    lat: 24.46865,
    lon: 39.61117,
    osm: 'way/461699097',
    sources: [hadith('Sahih al-Bukhari 1152', 1152), hadith('Sahih Muslim 3262', 10539), hadith('Sahih Muslim 3257', 10534)],
  },
  {
    id: 'quba',
    name: "Masjid Quba (Masjid Quba')",
    short: 'Masjid Quba',
    city: 'Madinah',
    lat: 24.43936,
    lon: 39.61726,
    osm: 'relation/18051738',
    sources: [hadith('Sunan Ibn Majah 1145', 30978), hadith("Jami' al-Tirmidhi 324", 26104), hadith('Sahih Muslim 3268', 10545)],
  },
  {
    id: 'uhud',
    name: 'Jabal Uhud',
    short: 'Jabal Uhud',
    city: 'Madinah',
    lat: 24.5216,
    lon: 39.62632,
    osm: 'node/3626556473 (summit)',
    pinNote: 'The pin marks the summit.',
    sources: [hadith('Sahih Muslim 3250', 10527)],
  },
  {
    id: 'nur',
    name: 'Jabal al-Nur (Jabal Nour) and the Cave of Hira',
    short: 'Jabal al-Nur',
    city: 'Makkah',
    lat: 21.45778,
    lon: 39.85973,
    osm: 'node/1236462393 (peak); the Cave of Hira is node/3732559985',
    pinNote: 'The pin marks the peak; the Cave of Hira is just below it.',
    sources: [hadith('Sahih al-Bukhari 4715', 4715), hadith('Sahih Muslim 308', 7585)],
  },
  {
    id: 'badr',
    name: 'Badr',
    short: 'Badr',
    city: 'Madinah',
    lat: 23.78,
    lon: 38.79074,
    osm: 'node/1237968680 (the town of Badr)',
    pinNote: 'The pin marks the town of Badr.',
    sources: [{ label: 'Quran 3:123', url: 'https://quran.com/3:123' }],
  },
  // Al-Baqi' is approved but its outline was not in the downloads; added once it is.

  // ---- Group 2 (owner approved 6 Dec 2026): the rest of the owner's starred places.
  // Positions: the owner's Overpass export of 7 Dec 2026. Sources checked 6 Dec 2026.
  {
    id: 'thawr',
    name: 'Jabal Thawr (Jabal Tsur)',
    short: 'Jabal Thawr',
    city: 'Makkah',
    lat: 21.37703,
    lon: 39.84987,
    osm: 'node/1236462352 (peak, wikidata Q4116104); the cave is node/4394613601',
    pinNote: 'The pin marks the peak; the cave is just beside it.',
    sources: [
      { label: 'Quran 9:40 (the cave; the mountain is not named)', url: 'https://quran.com/9:40' },
      hadith('Sahih al-Bukhari 3921 ("the Cave at the mountain of Thaur")', 3921),
    ],
  },
  {
    id: 'arafah',
    name: 'Arafah (Arafat)',
    short: 'Arafah',
    city: 'Makkah',
    lat: 21.35626,
    lon: 39.97663,
    osm: 'way/1377422823 (the Arafat area, wikidata Q16912386), centre of the outline',
    pinNote: 'Arafah is a wide plain; the pin marks the middle of its mapped outline.',
    sources: [
      { label: 'Quran 2:198', url: 'https://quran.com/2:198' },
      hadith("Jami' al-Tirmidhi 3059", 28839),
      hadith('Sahih Muslim 2835', 10112),
    ],
  },
  {
    id: 'rahmah',
    name: 'Jabal al-Rahmah (Jabal Rahmah)',
    short: 'Jabal al-Rahmah',
    city: 'Makkah',
    lat: 21.3548,
    lon: 39.9841,
    osm: 'node/1236463804 (peak, wikidata Q216894)',
    // Under 1 km from the Arafah pin: shown once zoomed in, so the two labels don't overlap.
    showWithin: 20_000,
    pinNote: 'The pin marks the top of the hill, on the east side of Arafah. No hadith in the Hadith tool names this hill.',
    sources: [{ label: 'Saudipedia: Jabal al-Rahmah (location and height)', url: 'https://saudipedia.com/en/jabal-al-rahmah' }],
  },
  {
    id: 'muzdalifah',
    name: 'Muzdalifah',
    short: 'Muzdalifah',
    city: 'Makkah',
    lat: 21.38635,
    lon: 39.91515,
    osm: "node/4543956102 (place, wikidata Q1788735); Masjid al-Mash'ar al-Haram is way/457318293",
    pinNote: "The pin marks Muzdalifah as named on the map; Masjid al-Mash'ar al-Haram is about 300 m west of it.",
    sources: [
      { label: 'Quran 2:198', url: 'https://quran.com/2:198' },
      hadith('Sahih Muslim 2835', 10112),
      hadith('Sunan Abi Dawud 1908', 22412),
    ],
  },
  {
    id: 'mina',
    name: 'Mina',
    short: 'Mina',
    city: 'Makkah',
    lat: 21.41536,
    lon: 39.89251,
    osm: 'node/7758270150 (place, wikidata Q753276)',
    pinNote: 'Mina is a valley of tents; the pin marks it as named on the map.',
    sources: [hadith('Sahih Muslim 2835', 10112), hadith('Sunan Abi Dawud 1908', 22412)],
  },
  {
    id: 'tanim',
    name: "Masjid Aisha at al-Tan'im (Taneem)",
    short: 'Masjid Aisha',
    city: 'Makkah',
    lat: 21.46771,
    lon: 39.80137,
    osm: 'way/431611519 (the mosque, centre of the outline)',
    pinNote: "The pin marks Masjid Aisha. The sources tell how the Prophet \u{FDFA} sent Aisha to al-Tan'im for Umrah; the rulings on starting ihram there are not covered yet.",
    sources: [hadith('Sahih al-Bukhari 1464', 1464), hadith('Sahih Muslim 2819', 10096)],
  },
  {
    id: 'ghamamah',
    name: 'Masjid al-Ghamamah (Masjid Ghamamah)',
    short: 'Masjid al-Ghamamah',
    city: 'Madinah',
    lat: 24.46581,
    lon: 39.60696,
    osm: 'way/369055309 (the mosque, wikidata Q12242769)',
    pinNote: 'The pin marks the mosque. Its history comes from the two sites below; the hadith tells of the prayer for rain at the Musalla but does not name the mosque.',
    sources: [
      { label: 'Visit Madinah: Al-Ghamamah Mosque', url: 'https://visitmadinahsa.com/en/Details/1' },
      {
        label: 'Arab News: Al-Ghamama Mosque',
        url: 'https://www.arabnews.com/saudi-arabia/theplace-al-ghamama-mosque-in-madinah-where-prophet-muhammad-offered-eid-and-rain-prayers-2092161',
      },
      hadith('Sahih al-Bukhari 984 (the Musalla)', 984),
    ],
  },
  {
    id: 'rumah',
    name: 'Jabal al-Rumah (Jabal Al-Rumah)',
    short: 'Jabal al-Rumah',
    city: 'Madinah',
    lat: 24.50228,
    lon: 39.61214,
    osm: 'node/4548415100 (peak); the battlefield is way/987754464',
    pinNote: "The archers' hill at Uhud, also called Jabal 'Aynayn. The hadith tell of the archers but do not name the hill; the name comes from Saudipedia.",
    sources: [
      hadith('Sahih al-Bukhari 3874 (the archers)', 3874),
      hadith('Sunan Abi Dawud 2663 (the archers)', 23167),
      { label: "Saudipedia: Jabal al-Rumah (Jabal 'Aynayn)", url: 'https://saudipedia.com/جبل-الرماة' },
    ],
  },

  {
    id: 'salman-farm',
    name: 'Salman al-Farisi date farm (Dates Farm)',
    short: 'Salman al-Farisi farm',
    city: 'Madinah',
    lat: 24.4465897,
    lon: 39.6315533,
    osm: 'node/10207889818 (tourism=attraction), from the owner\'s export of 7 Dec 2026; chosen by the owner 10 Dec 2026',
    pinNote:
      "A date farm, mapped as a visitor attraction, linked by tradition to the palms planted to free Salman al-Farisi. That story comes from the Visit Madinah site below; no narration of it was found in the Hadith tool. Opening times have not been checked.",
    sources: [{ label: 'Visit Madinah: Al-Foqair Well (the story of Salman and the palms)', url: 'https://visitmadinahsa.com/sa-en/destinations/Al-Foqair-Well' }],
  },

  // ---- Miqats (owner approved 18 Nov 2026). Positions: the "Miqat" monuments in
  // OpenStreetMap (export of 18 Nov 2026), each with a Wikidata link. Notes say only
  // who each miqat is for, as the cited hadith say. No rulings (stage 2, scholar review).
  {
    id: 'miqat-dhul-hulaifah',
    name: "Dhul-Hulaifah (Abyar 'Ali)",
    short: 'Dhul-Hulaifah',
    city: 'Madinah',
    lat: 24.4137405,
    lon: 39.5428117,
    osm: 'way/457470976 (Miqat Dhul Hulaifah, wikidata Q6783320)',
    kind: 'miqat',
    note: 'Miqat for the people of Madinah, and for others who come through it.',
    sources: [hadith('Sahih al-Bukhari 1477', 1477), hadith('Sahih al-Bukhari 1478', 1478)],
  },
  {
    id: 'miqat-juhfah',
    name: 'Al-Juhfah',
    short: 'Al-Juhfah',
    city: 'Makkah',
    lat: 22.7054134,
    lon: 39.146905,
    osm: 'way/456361985 (Miqat Al-Juhfah, wikidata Q12185431)',
    kind: 'miqat',
    note: 'Miqat for the people of Sham, and for others who come through it.',
    sources: [hadith('Sahih al-Bukhari 1477', 1477), hadith('Sahih al-Bukhari 1478', 1478)],
  },
  {
    id: 'miqat-qarn',
    name: 'Qarn al-Manazil (As-Sayl al-Kabir)',
    short: 'Qarn al-Manazil',
    city: 'Makkah',
    lat: 21.6334899,
    lon: 40.4275143,
    osm: 'way/457491862 (Miqat Qarn Al Manazil, wikidata Q12232506)',
    kind: 'miqat',
    note: 'Miqat for the people of Najd, and for others who come through it.',
    sources: [hadith('Sahih al-Bukhari 1477', 1477), hadith('Sahih al-Bukhari 1478', 1478)],
  },
  {
    id: 'miqat-yalamlam',
    name: "Yalamlam (As-Sa'diyyah)",
    short: 'Yalamlam',
    city: 'Makkah',
    lat: 20.51715,
    lon: 39.8711027,
    osm: 'way/456362592 (Miqat Yalamlam, wikidata Q3595659)',
    kind: 'miqat',
    note: 'Miqat for the people of Yemen, and for others who come through it.',
    sources: [hadith('Sahih al-Bukhari 1477', 1477), hadith('Sahih al-Bukhari 1478', 1478)],
  },
  {
    id: 'miqat-dhat-irq',
    name: "Dhat 'Irq",
    short: "Dhat 'Irq",
    city: 'Makkah',
    lat: 21.930132,
    lon: 40.42565,
    osm: 'way/457487766 (Miqat Dhaatu IRQ, wikidata Q12212593)',
    kind: 'miqat',
    note: "Miqat for the people of Iraq. The narrations differ on who set it: one says the Prophet \u{FDFA} set it; another says Umar did.",
    sources: [
      hadith('Sunan Abi Dawud 1740 (the Prophet \u{FDFA})', 22244),
      hadith("Sunan an-Nasa'i 2661 (the Prophet \u{FDFA})", 17397),
      hadith('Bulugh al-Maram 833, citing al-Bukhari (Umar)', 49950),
    ],
  },
];

export const MIQATS = PLACES.filter((p) => p.kind === 'miqat');

/** The two mosques that distances are measured from. */
export const MOSQUES = PLACES.filter((p) => p.id === 'haram' || p.id === 'nabawi');
