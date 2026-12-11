// Places shown on the map: group 1, approved by the owner on 15 November 2026.
// See docs/places-draft.md for the full list and why each place is included.
//
// Names: standard English spelling first, the owner's spelling in brackets
// when it differs. Positions come from OpenStreetMap (export of 15 Nov 2026);
// the OSM element is noted on each. Sources come from the Hadith and Quran
// tools; hadith numbers are the tool's own numbering, with the tool's link.
// Descriptions: written 10 Dec 2026 from each place's sources only; awaiting the owner's review.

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
  /** A short description, written only from this place's sources (10 Dec 2026, for the owner's review). */
  description?: string;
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
    description:
      "The Sacred Mosque in Makkah, built around the Kaabah. The Umrah steps in this app take place here. The Prophet \u{FDFA} named it as one of only three mosques to set out on a journey to (Sahih al-Bukhari, Sahih Muslim).",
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
    description:
      "The Prophet's Mosque in Madinah. The Prophet \u{FDFA} named it as one of the three mosques to set out on a journey to (Sahih al-Bukhari, Sahih Muslim). In Sahih Muslim he says that a prayer in this mosque of his is better than a thousand prayers elsewhere, except in Masjid al-Haram.",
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
    description:
      "A mosque on the south side of Madinah. Ibn Umar reported that the Prophet \u{FDFA} used to come to Quba, riding and on foot, and pray two rak'ahs there (Sahih Muslim). He also said: \"The Salat in Masjid Quba is like Umrah\" (Jami' al-Tirmidhi, which grades it hasan gharib; also Sunan Ibn Majah).",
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
    description:
      "A long mountain on the north side of Madinah. The Prophet \u{FDFA} said: \"Uhud is a mountain which loves us and which we love\" (Sahih Muslim). The archers' hill from the Battle of Uhud, Jabal al-Rumah, is just south of it.",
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
    description:
      "The mountain that holds the Cave of Hira, north-east of Masjid al-Haram. Aisha reported that before revelation the Prophet \u{FDFA} would go into seclusion in the cave of Hira for nights of worship, and that the angel came to him there with the first revelation of the Quran (Sahih Muslim; also Sahih al-Bukhari).",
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
    description:
      "The site of the Battle of Badr, south-west of Madinah. The Quran says: \"God helped you at Badr when you were very weak\" (Quran 3:123, Abdel Haleem translation).",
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
    description:
      "A mountain south of Makkah. During the Hijrah, the Prophet \u{FDFA} and Abu Bakr hid in a cave here before travelling to Madinah. Sahih al-Bukhari names it: they rode \"till they reached the Cave at the mountain of Thaur where they hid themselves.\" The Quran tells of the two of them in the cave, without naming the mountain (Quran 9:40).",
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
    description:
      "A wide plain east of Makkah and a site of Hajj, not of Umrah. The Quran says: \"When you surge down from Arafat remember God at the sacred place\" (Quran 2:198, Abdel Haleem translation). The Prophet \u{FDFA} said: \"The Hajj is 'Arafat\" (Jami' al-Tirmidhi), and \"the whole of Arafat is a place for stay\" (Sahih Muslim).",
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
    description:
      "A small rocky hill on the east side of Arafah, about 65 m high. Saudipedia describes it as one of the best-known landmarks of Arafah. No hadith in this app's sources names the hill.",
    name: 'Jabal al-Rahmah (Jabal Rahmah)',
    short: 'Jabal al-Rahmah',
    city: 'Makkah',
    lat: 21.3548,
    lon: 39.9841,
    osm: 'node/1236463804 (peak, wikidata Q216894)',
    // Under 1 km from the Arafah pin: shown once zoomed in, so the two labels don't overlap.
    showWithin: 20_000,
    pinNote: 'The pin marks the top of the hill.',
    sources: [{ label: 'Saudipedia: Jabal al-Rahmah (location and height)', url: 'https://saudipedia.com/en/jabal-al-rahmah' }],
  },
  {
    id: 'muzdalifah',
    description:
      "An open area between Mina and Arafah, and a site of Hajj. The Prophet \u{FDFA} stopped there during his Hajj and said: \"I stationed here and the whole of Al Muzdalifah is the place of station\" (Sunan Abi Dawud; also Sahih Muslim, where it is called Jam').",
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
    description:
      "A valley east of Makkah, between the city and Muzdalifah, where large tent camps stand for Hajj. The Prophet \u{FDFA} sacrificed there during his Hajj and said: \"the whole of Mina is a place of sacrifice\" (Sahih Muslim; also Sunan Abi Dawud).",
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
    description:
      "A district on the north side of Makkah. Aisha reported that the Prophet \u{FDFA} sent her with her brother Abdur Rahman to al-Tan'im for Umrah (Sahih al-Bukhari; also Sahih Muslim). The mosque here carries her name. This app does not yet cover the rulings on starting ihram here.",
    name: "Masjid Aisha at al-Tan'im (Taneem)",
    short: 'Masjid Aisha',
    city: 'Makkah',
    lat: 21.46771,
    lon: 39.80137,
    osm: 'way/431611519 (the mosque, centre of the outline)',
    pinNote: 'The pin marks Masjid Aisha.',
    sources: [hadith('Sahih al-Bukhari 1464', 1464), hadith('Sahih Muslim 2819', 10096)],
  },
  {
    id: 'ghamamah',
    description:
      "A historic mosque near the Prophet's Mosque, at the old prayer ground (al-Musalla). According to Visit Madinah, it was built when Umar bin Abdulaziz governed Madinah (87 to 93 AH), and is called al-Ghamamah because the Prophet \u{FDFA} prayed for rain there. Sahih al-Bukhari reports that he went out to the Musalla to pray for rain, without naming a mosque.",
    name: 'Masjid al-Ghamamah (Masjid Ghamamah)',
    short: 'Masjid al-Ghamamah',
    city: 'Madinah',
    lat: 24.46581,
    lon: 39.60696,
    osm: 'way/369055309 (the mosque, wikidata Q12242769)',
    pinNote: 'The pin marks the mosque.',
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
    description:
      "A small hill just south of Uhud, also called Jabal 'Aynayn. Saudipedia identifies it as the hill where the Prophet \u{FDFA} placed the archers at the Battle of Uhud. Sahih al-Bukhari tells how he put the archers under Abdullah bin Jubair and told them not to leave their place; when most of them left it, the Muslims suffered seventy casualties. The hadith do not name the hill.",
    name: 'Jabal al-Rumah (Jabal Al-Rumah)',
    short: 'Jabal al-Rumah',
    city: 'Madinah',
    lat: 24.50228,
    lon: 39.61214,
    osm: 'node/4548415100 (peak); the battlefield is way/987754464',
    pinNote: 'The pin marks the top of the hill.',
    sources: [
      hadith('Sahih al-Bukhari 3874 (the archers)', 3874),
      hadith('Sunan Abi Dawud 2663 (the archers)', 23167),
      { label: "Saudipedia: Jabal al-Rumah (Jabal 'Aynayn)", url: 'https://saudipedia.com/جبل-الرماة' },
    ],
  },

  {
    id: 'salman-farm',
    description:
      "A date farm among the palm groves east of Quba, mapped as a visitor attraction. Visit Madinah tells the story linked to this area: Salman al-Farisi's master set the price of his freedom at 300 date palms and gold, and the Prophet \u{FDFA} planted the palms himself. That story was not found in the Hadith tool. Opening times have not been checked.",
    name: 'Salman al-Farisi date farm (Dates Farm)',
    short: 'Salman al-Farisi farm',
    city: 'Madinah',
    lat: 24.4465897,
    lon: 39.6315533,
    osm: 'node/10207889818 (tourism=attraction), from the owner\'s export of 7 Dec 2026; chosen by the owner 10 Dec 2026',
    pinNote: 'The pin marks the farm as mapped.',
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
