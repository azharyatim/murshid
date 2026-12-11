import { useEffect, useRef, useState } from 'react';
import { easeOutQuint, CityScene, type GroundLook, type Look, type PaperStage, type Pin } from './scene/CityScene';
import {
  CLAY,
  CLAY_CYAN,
  CLAY_CYAN_FLAT,
  CLAY_CYAN_GREY,
  CLAY_CYAN_LIGHT,
  CLAY_DAY,
  CLAY_GREEN,
  CLAY_MODEL,
  CLAY_PAPERCUT,
  CLAY_PLAIN_GREY,
} from './themes';
import { PAPER_OWNER, PAPER_STAGES } from './scene/papercut';
import { MARWA, SAFA, STEPS } from './data/steps';
import { MIQATS, MOSQUES, PLACES as SITES, type Place } from './data/places';
import { loadCity, loadRegion, type CityData, type RegionData } from './scene/realCity';
import { distanceMetres, regionXZ } from './scene/projection';

// The overview screen: an aerial map of the Haram with a numbered pin for
// each Umrah step, and a sheet that names the selected step.

const MAP_STEPS = STEPS.filter((s) => s.pos !== null);
const MIQAT_STEPS = STEPS.filter((s) => s.pos === null);
// Labels inside the Haram (positions in metres from the Kaabah).
const PLACES: { name: string; pos: [number, number] }[] = [
  { name: 'Safa', pos: SAFA },
  { name: 'Marwa', pos: MARWA },
];

// With the regional map, which pins show depends on how far out the view is (metres).
/** How long the Makkah and Madinah arrows take to fly between the cities. */
const CITY_FLIGHT_SECONDS = 3.6;
/** The Makkah and Madinah arrows' flight between the cities (owner, 20 Nov 2026). */
const ARROW_FLIGHT_SECONDS = 2;
/** The same flight starting from a mosque view (closer than 10 km), which has further to climb. */
const MOSQUE_TO_CITY_SECONDS = 3;
/** The Masjid al-Nabawi view: camera distance, and where the mosque's dot sits (fraction of the way down). */
const NABAWI_VIEW_DISTANCE = 1500;
const NABAWI_DOT_Y = 0.356;
/** The opening zoom-in, from twice as far out to the opening view, once the map has loaded. */
const INTRO_SECONDS = 2.4;
/** The Masjid al-Haram view: camera distance, and how long the zoom in takes. */
const HARAM_VIEW_DISTANCE = 2400;
const HARAM_FLIGHT_SECONDS = 3;
/** Where the Clock Tower's top sits in that view: this fraction of the way down the map. */
// Owner: the spire may touch the top edge. 0.017 = 50 px lower than the earlier -0.04 on a 390 x 844 phone (map area 763 px).
const CLOCK_TOWER_TOP = 0.017;
const CITY_VIEW = 60_000; // further out than this: only city names (and Badr)

/* Side-rail icons, line drawings in the style of the owner's references. */
const ICON_MADINAH = (
  // The umbrella of the Prophet's Mosque courtyard (owner's reference).
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M2 6.5 Q7 3.5 12 3.5 Q17 3.5 22 6.5" />
    <path d="M2 6.5 Q4 10 7 9.6 Q9.5 11.2 12 10.4 Q14.5 11.2 17 9.6 Q20 10 22 6.5" />
    <path d="M2 6.5 L10 8.6 M22 6.5 L14 8.6 M7 9.6 L10.5 9 M17 9.6 L13.5 9 M7 4.4 L10.5 7.6 M17 4.4 L13.5 7.6" />
    <ellipse cx="12" cy="8.4" rx="2.4" ry="1.1" />
    <path d="M12 9.5 V21 M10.5 21 H13.5" />
  </svg>
);
const ICON_MAKKAH = (
  // The Kaabah as a simple cube with the band of its cover.
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 7.5 L12 4.5 L20 7.5 V17.5 L12 20.5 L4 17.5 Z" />
    <path d="M4 7.5 L12 10.5 L20 7.5 M12 10.5 V20.5" />
    <path d="M4 10 L12 13 L20 10" />
  </svg>
);
const ICON_UMRAH = (
  // A pilgrim in ihram, the cloth over the left shoulder (owner's reference).
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="7" r="3.3" />
    <path d="M4.5 21 V17.5 Q4.5 12.5 12 12.5 Q19.5 12.5 19.5 17.5 V21" />
    <path d="M8 13.2 L19.5 19 M5.2 15.6 L15.5 21" />
  </svg>
);

/** Papercut: the legend's colours (the owner's). */
const PAPER_LEGEND = [
  { name: 'Hotels', colour: PAPER_OWNER.hotel },
  { name: 'Shops', colour: PAPER_OWNER.shop },
  { name: 'Homes', colour: PAPER_OWNER.home },
  { name: 'Mosque', colour: PAPER_OWNER.mosque },
  { name: 'Towers', colour: PAPER_OWNER.tower },
];
const CITY_LABELS = [
  { name: 'Makkah', placeId: 'haram' },
  { name: 'Madinah', placeId: 'nabawi' },
];

/** Papercut readout: a camera distance in plain units. */
function formatDistance(m: number) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : m < 20_000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 1000)} km`;
}

/** Papercut: extra landmark labels, from the map data. */
function paperLandmarks(c: CityData): { name: string; pos: [number, number] }[] {
  const list: { name: string; pos: [number, number] }[] = [{ name: 'Kaabah', pos: [0, 0] }];
  if (c.landmarks.towers) list.push({ name: 'Abraj al-Bait (Clock Towers)', pos: c.landmarks.towers });
  return list;
}

/** Papercut: the Green Dome label (Madinah), at the dome's mapped outline, in regional metres. */
function greenDome(m: CityData | null): [number, number] | null {
  const b = m?.buildings.find((x) => x.dome);
  if (!m || !b) return null;
  const r = b.rings[0];
  let x = 0;
  let z = 0;
  for (let i = 0; i < r.length; i += 2) {
    x += r[i];
    z += r[i + 1];
  }
  const [ox, oz] = regionXZ(m.origin.lat, m.origin.lon);
  return [ox + x / (r.length / 2), oz + z / (r.length / 2)];
}

/** How far to stand back when a place is chosen (metres). */
function focusDistance(p: Place) {
  if (p.kind === 'miqat') return 9000;
  if (p.id === 'badr') return 6000;
  // 3D mountains: framed whole. Closer than this, the 30 m height data is stretched and looks soft
  // (owner, 10 Dec 2026: "it's blur").
  if (p.id === 'uhud') return 11_000;
  if (p.id === 'nur' || p.id === 'thawr') return 6500;
  if (p.id === 'rahmah') return 3000;
  return p.id === 'haram' || p.id === 'nabawi' ? 1500 : 2500;
}

/** Straight-line distance from the nearer of the two mosques, in plain words. */
function distanceText(p: Place) {
  if (MOSQUES.some((m) => m.id === p.id)) return null;
  // Miqats are measured from Masjid al-Haram, the destination; other places from the nearer mosque.
  const [m, d] =
    p.kind === 'miqat'
      ? [MOSQUES[0], distanceMetres(MOSQUES[0], p)]
      : MOSQUES.map((m) => [m, distanceMetres(m, p)] as const).sort((a, b) => a[1] - b[1])[0];
  const amount = d < 1000 ? `${Math.round(d / 50) * 50} m` : d < 20_000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 1000)} km`;
  return `About ${amount} from ${m.short}, in a straight line. Walking and travel routes come later.`;
}

// The plain look stays the default until the model look is approved.
// Add ?look=model or ?look=cyan to the address to see the mockups.
// ?look=cyan-light and ?look=cyan-flat are two ways of keeping the cyan from turning teal.
// A build can choose the look that opens by default with VITE_DEFAULT_LOOK (used for preview pages).
// Papercut is the default (owner, 20 Nov 2026); ?look=day and the older looks remain for comparison.
const LOOK_PARAM = new URLSearchParams(window.location.search).get('look') ?? import.meta.env.VITE_DEFAULT_LOOK ?? 'papercut';
const THEMES = {
  plain: CLAY,
  model: CLAY_MODEL,
  cyan: CLAY_CYAN,
  'cyan-light': CLAY_CYAN_LIGHT,
  'cyan-flat': CLAY_CYAN_FLAT,
  green: CLAY_GREEN,
  'cyan-grey': CLAY_CYAN_GREY,
  'clay-grey': CLAY_PLAIN_GREY,
  day: CLAY_DAY,
  papercut: CLAY_PAPERCUT,
} as const;
const LOOK_KEY = (LOOK_PARAM in THEMES ? LOOK_PARAM : 'plain') as keyof typeof THEMES;
// Every cyan option and the green look use the 'cyan' scene setup (lighting, drawn windows).
const LOOK: Look =
  LOOK_KEY.startsWith('cyan') || LOOK_KEY === 'green' || LOOK_KEY === 'day' ? 'cyan' : LOOK_KEY === 'clay-grey' ? 'plain' : (LOOK_KEY as Look);
// ?look=papercut: a contour map of real elevation that turns into 3D buildings on zoom.
const PAPER = LOOK === 'papercut';
// Closer than this: the Umrah step pins and Haram labels. Papercut shows them as the buildings rise.
const STREET_VIEW = PAPER ? PAPER_STAGES.growStart : 8_000;
const SCENE_THEME = THEMES[LOOK_KEY];
// Option A (cyan-light), green, cyan-grey and clay-grey are drawn on real OpenStreetMap data; the other looks
// keep the illustrative city so they can still be compared.
const REAL_CITY = ['cyan-light', 'green', 'cyan-grey', 'clay-grey', 'day', 'papercut'].includes(LOOK_KEY);

export function App() {
  const [selected, setSelected] = useState<number | null>(null);
  const [placeId, setPlaceId] = useState<string | null>(null);
  // The bottom sheet starts collapsed and stays collapsed (owner, 20 Nov 2026): choosing a
  // step or a place only updates its bar; only tapping the bar opens it.
  const [sheetOpen, setSheetOpen] = useState(false);
  // Papercut: the place search at the top left (owner, 10 Dec 2026).
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  // Papercut: the sheet is hidden until "Umrah guide" (or a place) is chosen (owner, 6 Dec 2026).
  const [sheetShown, setSheetShown] = useState(!PAPER);
  /** Show or hide the sheet, then run a camera move once the map has taken its new height,
   * so the move frames the view for the map's final size. */
  const withSheet = (shown: boolean, move?: () => void) => {
    setSheetShown(shown || !PAPER);
    if (!shown) setSheetOpen(false);
    if (move) requestAnimationFrame(() => requestAnimationFrame(move));
  };
  // The miqat view (from the "At the miqat" chip): the five miqats on the region map.
  const [miqatMode, setMiqatMode] = useState(false);
  const [tilted, setTilted] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  // Papercut: the colour key is closed by default (owner's choice) and opened with its button.
  const [keyOpen, setKeyOpen] = useState(false);

  const [paperStage, setPaperStage] = useState<PaperStage | null>(null);
  const sceneRef = useRef<CityScene | null>(null);
  const pinEls = useRef(new Map<string, HTMLElement>());
  const madinahArrowRef = useRef<HTMLButtonElement>(null);
  const makkahArrowRef = useRef<HTMLButtonElement>(null);
  // The loading screen stays until the opening view's map has been drawn.
  const [mapReady, setMapReady] = useState(false);
  // TEMPORARY: contour trial (owner, 11 Dec 2026: "I want to try contour map for the app").
  const [groundLook, setGroundLook] = useState<GroundLook>(() =>
    new URLSearchParams(window.location.search).get('ground') === 'contour' ? 'contour' : 'smooth',
  );
  useEffect(() => {
    if (PAPER) void sceneRef.current?.setGroundLook(groundLook);
  }, [groundLook, mapReady]);
  // 3D mountains (Uhud, Nur, Thawr, Rahmah) in the smooth look the owner chose (10 Dec 2026).
  useEffect(() => {
    if (PAPER) void sceneRef.current?.setMountainLook(new URLSearchParams(location.search).get('mountains') === 'off' ? 'off' : 'smooth');
  }, [mapReady]);
  const readyRef = useRef(false);

  const [city, setCity] = useState<CityData | null>(null);
  const [cityError, setCityError] = useState(false);
  // The regional map and Madinah. If they fail to load, the app falls back to Makkah alone.
  const [regional, setRegional] = useState<{ region: RegionData; madinah: CityData | null } | null>(null);
  const [regionTried, setRegionTried] = useState(false);

  // Never leave the loading screen up for good if a download stalls.
  useEffect(() => {
    const t = setTimeout(() => {
      // Only if the map never reported ready: otherwise this would pull the camera away.
      if (readyRef.current) return;
      setMapReady(true);
      if (PAPER) sceneRef.current?.cityView(0, true, INTRO_SECONDS);
    }, 20_000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!REAL_CITY) return;
    loadCity('makkah-haram').then(setCity, () => setCityError(true));
    Promise.all([loadRegion(), loadCity('madinah-nabawi').catch(() => null)])
      .then(([region, madinah]) => setRegional({ region, madinah }))
      .catch(() => setRegional(null))
      .finally(() => setRegionTried(true));
  }, []);

  // Scene positions: metres from the Kaabah, or regional metres when the regional map is shown.
  const makkahOffset: [number, number] = regional && city ? regionXZ(city.origin.lat, city.origin.lon) : [0, 0];
  const toScene = (p: [number, number]): [number, number] => [p[0] + makkahOffset[0], p[1] + makkahOffset[1]];
  const sitePos = (p: Place) => regionXZ(p.lat, p.lon);
  const showRegion = Boolean(regional && city);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || (REAL_CITY && ((!city && !cityError) || !regionTried))) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const regionNow = regional && city ? regional : null;
    const points = regionNow
      ? MOSQUES.map(sitePos)
      : [...MAP_STEPS.map((s) => s.pos!), ...PLACES.map((p) => p.pos)];
    const scene = new CityScene(canvas, SCENE_THEME, mq.matches, points, LOOK, city, regionNow);
    const pins: Pin[] = [];
    const street = regionNow ? { maxDist: STREET_VIEW } : {};
    MAP_STEPS.forEach((s) => pins.push({ el: pinEls.current.get(`step-${s.n}`)!, pos: toScene(s.pos!), ...street }));
    PLACES.forEach((p) => pins.push({ el: pinEls.current.get(`place-${p.name}`)!, pos: toScene(p.pos), ...street }));
    if (PAPER && regionNow && city) {
      paperLandmarks(city).forEach((l) => pins.push({ el: pinEls.current.get(`place-${l.name}`)!, pos: toScene(l.pos), ...street }));
      const dome = greenDome(regionNow.madinah);
      if (dome) pins.push({ el: pinEls.current.get('place-Green Dome')!, pos: dome, maxDist: STREET_VIEW });
      scene.setLegend(legendRef.current);
      scene.onPaperStage = setPaperStage;
    }
    if (regionNow) {
      SITES.forEach((p) => {
        // Badr stays visible from far out; the others appear once a city fills the view.
        // The Haram's own pin gives way to the step pins up close.
        // Miqats show at any distance, but only in the miqat view (see .miqat-mode in styles.css).
        const range =
          p.id === 'badr' || p.kind === 'miqat' ? {} : { maxDist: p.showWithin ?? CITY_VIEW, ...(p.id === 'haram' ? { minDist: STREET_VIEW } : {}) };
        pins.push({ el: pinEls.current.get(`site-${p.id}`)!, pos: sitePos(p), ...range });
        // The two callout lines from the Haram's dot (owner, 6 Dec 2026) share its range.
        const callouts = pinEls.current.get('haram-callouts');
        if (p.id === 'haram' && callouts) pins.push({ el: callouts, pos: sitePos(p), ...range });
      });
      CITY_LABELS.forEach((c) => {
        const p = SITES.find((s) => s.id === c.placeId)!;
        pins.push({ el: pinEls.current.get(`city-${c.name}`)!, pos: sitePos(p), minDist: CITY_VIEW });
      });
    }
    scene.setPins(pins);
    if (PAPER && regionNow?.madinah) {
      const at = (id: string) => sitePos(SITES.find((s) => s.id === id)!);
      scene.setPointers([
        { el: madinahArrowRef.current, pos: at('nabawi') },
        { el: makkahArrowRef.current, pos: at('haram') },
      ]);
    }
    scene.onReady = () => {
      readyRef.current = true;
      setMapReady(true);
      if (PAPER) scene.cityView(0, true, INTRO_SECONDS);
    };
    sceneRef.current = scene;
    // Test builds only: lets automated tests read the camera. Not in the preview or the app.
    if (import.meta.env.DEV) (window as unknown as { __scene: CityScene }).__scene = scene;
    const onChange = () => scene.setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [city, cityError, regional, regionTried]);

  /** Between the cities: 2 s from a city view, 3 s from a mosque view (owner, 20 Nov 2026). */
  const betweenCitiesSeconds = () =>
    (sceneRef.current?.debugView().distance ?? Infinity) < 10_000 ? MOSQUE_TO_CITY_SECONDS : ARROW_FLIGHT_SECONDS;

  const choose = (n: number | null) => {
    setSelected(n);
    setMiqatMode(false);
    setPlaceId(null);
    const step = STEPS.find((s) => s.n === n);
    if (step?.pos) sceneRef.current?.focus(toScene(step.pos));
    else sceneRef.current?.showAll();
    setTilted(Boolean(step?.pos));
  };

  /** The Masjid al-Haram view (owner, 20 Nov 2026): 2.4 km out, looking towards the
   * Clock Towers, centred across and as high on the screen as they fit; a slow, gentle finish.
   * The top of the tallest building (the Clock Tower's spire) sits just below the top edge. */
  const haramView = () => {
    if (!city?.landmarks.towers) return;
    const top = Math.max(...city.buildings.map((b) => b.h));
    sceneRef.current?.focusFacing(toScene([0, 0]), toScene(city.landmarks.towers), top, HARAM_VIEW_DISTANCE, 0.85, CLOCK_TOWER_TOP, HARAM_FLIGHT_SECONDS, easeOutQuint);
  };

  /** Side icons (owner, 23 Nov 2026). Madinah and Makkah: the same flights as the arrows
   * (Makkah is the opening view, as the reset button). */
  const goCity = (target: 0 | 1) => {
    const here = paperStage ? paperStage.cityDistance <= CITY_VIEW && paperStage.nearest === target : false;
    withSheet(false, () => sceneRef.current?.cityView(target, true, here ? CITY_FLIGHT_SECONDS : betweenCitiesSeconds()));
    setTilted(false);
  };

  /** Umrah icon and the "Umrah guide" callout: the Masjid al-Haram view, where the step
   * pins are, with the sheet's bar showing the seven steps. The sheet appears (owner,
   * 6 Dec 2026) but stays closed (owner, 20 Nov 2026). */
  const openUmrah = () => {
    setSelected(null);
    setPlaceId(null);
    setMiqatMode(false);
    withSheet(true, haramView);
    setTilted(true);
  };

  /** "Explore Makkah" callout: the same Masjid al-Haram view, without the sheet. */
  const exploreMakkah = () => {
    setSelected(null);
    setPlaceId(null);
    setMiqatMode(false);
    withSheet(false, haramView);
    setTilted(true);
  };

  const choosePlace = (p: Place) => {
    // A place's details live in the sheet, so its bar appears (still closed), and the
    // camera moves once the map has its new height.
    if (!sheetShown) return withSheet(true, () => goToPlace(p));
    goToPlace(p);
  };

  const goToPlace = (p: Place) => {
    setSelected(null);
    if (p.kind !== 'miqat') setMiqatMode(false);
    setPlaceId(p.id);
    if (p.kind === 'miqat') {
      // Nothing stands at a miqat on this map, so look straight down on it.
      sceneRef.current?.lookDownAt(sitePos(p), focusDistance(p));
      setTilted(false);
      return;
    }
    if (p.id === 'haram' && PAPER && city?.landmarks.towers) {
      haramView();
    } else if (p.id === 'nabawi') {
      // A slower approach to the Prophet's Mosque, settling gently, with the Green Dome
      // centred across the screen (owner, 20 Nov 2026).
      // No turn (owner, 20 Nov 2026): keep the map's current compass direction. The
      // mosque's dot sits centred across the screen (owner, 21 Nov 2026), at the same
      // height as before (a third of the way down).
      const scene = sceneRef.current;
      if (PAPER && scene) {
        const az = scene.debugView().azimuth;
        const dot = sitePos(p);
        const from: [number, number] = [dot[0] + Math.sin(az) * 100, dot[1] + Math.cos(az) * 100];
        scene.focusFacing(from, dot, 0, NABAWI_VIEW_DISTANCE, 0.85, NABAWI_DOT_Y, HARAM_FLIGHT_SECONDS, easeOutQuint);
      }
      else sceneRef.current?.focus(sitePos(p), focusDistance(p), HARAM_FLIGHT_SECONDS, easeOutQuint);
    } else {
      sceneRef.current?.focus(sitePos(p), focusDistance(p));
    }
    setTilted(true);
  };

  /** Search: every place on the map, by city, then the miqats. Typing narrows the list
   * (matching either spelling in the name, case and accents ignored). */
  const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f'’ʿʾ-]/g, '').toLowerCase();
  const searchGroups = (() => {
    const q = fold(query.trim());
    const hits = SITES.filter((p) => !q || fold(`${p.name} ${p.short}`).includes(q));
    return [
      { title: 'Makkah', items: hits.filter((p) => p.kind !== 'miqat' && p.city === 'Makkah') },
      { title: 'Madinah', items: hits.filter((p) => p.kind !== 'miqat' && p.city === 'Madinah') },
      { title: 'Miqats', items: hits.filter((p) => p.kind === 'miqat') },
    ].filter((g) => g.items.length > 0);
  })();

  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
    searchRef.current?.blur();
  };

  const pickFromSearch = (p: Place) => {
    closeSearch();
    // Miqat pins only show in the miqat view.
    if (p.kind === 'miqat') setMiqatMode(true);
    choosePlace(p);
  };

  /** Steps 1 and 2 (from the sheet): and (with the regional map) the five miqats framed. */
  const openMiqats = () => {
    if (!showRegion) return choose(MIQAT_STEPS[0].n);
    setSelected(MIQAT_STEPS[0].n);
    setPlaceId(null);
    setMiqatMode(true);
    sceneRef.current?.frame(MIQATS.map(sitePos));
    setTilted(false);
  };

  /** Tapping a city name zooms to the whole city, looking straight down. */
  const openCity = (placeId: string) => {
    const p = SITES.find((s) => s.id === placeId)!;
    sceneRef.current?.lookDownAt(sitePos(p), 25_000);
    setTilted(false);
  };

  // Pins let touches through to the map (so pinching over a city name zooms the
  // map). A quick tap that did not move is matched to the pin under it here.
  const tapStart = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const pointersDown = useRef(0);
  const onMapPointerDown = (e: React.PointerEvent) => {
    // Touching the map closes the place search.
    if (searchOpen) closeSearch();
    pointersDown.current += 1;
    tapStart.current = pointersDown.current === 1 ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
  };
  const onMapPointerUp = (e: React.PointerEvent) => {
    pointersDown.current = Math.max(0, pointersDown.current - 1);
    const start = tapStart.current;
    tapStart.current = null;
    if (!start || start.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8 || e.timeStamp - start.t > 600) return;
    // The browser follows a tap with its own click a moment later. If the tap opens
    // the sheet, the map shrinks and that click would land on whatever button has
    // moved under the finger (a "ghost click"), so ignore it.
    suppressClickUntil.current = performance.now() + 600;
    suppressAt.current = { x: e.clientX, y: e.clientY };
    tapAt(e.clientX, e.clientY);
  };
  const suppressClickUntil = useRef(0);
  const suppressAt = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const swallow = (ev: MouseEvent) => {
      // Only browser-made clicks (from a touch); clicks the app makes itself pass.
      const near = Math.hypot(ev.clientX - suppressAt.current.x, ev.clientY - suppressAt.current.y) < 30;
      if (ev.isTrusted && near && performance.now() < suppressClickUntil.current) {
        suppressClickUntil.current = 0;
        ev.stopPropagation();
        ev.preventDefault();
      }
    };
    document.addEventListener('click', swallow, true);
    return () => document.removeEventListener('click', swallow, true);
  }, []);
  const tapAt = (x: number, y: number) => {
    let best: { el: HTMLElement; d: number } | null = null;
    for (const el of pinEls.current.values()) {
      if (el.tagName !== 'BUTTON' || el.style.visibility !== 'visible') continue;
      // A city name's visible box is its inner label; other pins are their own 44px box.
      const r = (el.classList.contains('city-label') ? el.firstElementChild! : el).getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2);
      if (!best || d < best.d) best = { el, d };
    }
    best?.el.click();
  };

  const setPinEl = (key: string) => (el: HTMLElement | null) => {
    if (el) pinEls.current.set(key, el);
  };

  const step = STEPS.find((s) => s.n === selected) ?? null;
  const place = SITES.find((p) => p.id === placeId) ?? null;
  const distance = place ? distanceText(place) : null;

  return (
    <div className="app" data-look={LOOK}>
      <div className="stage">
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          onPointerDown={onMapPointerDown}
          onPointerUp={onMapPointerUp}
          onPointerCancel={() => {
            pointersDown.current = Math.max(0, pointersDown.current - 1);
            tapStart.current = null;
          }}
        />

        <div className={`pins${miqatMode ? ' miqat-mode' : ''}`}>
          {PAPER && greenDome(regional?.madinah ?? null) && (
            <span ref={setPinEl('place-Green Dome')} className="place">
              <span>Green Dome</span>
            </span>
          )}
          {PAPER &&
            city &&
            paperLandmarks(city).map((l) => (
              <span key={l.name} ref={setPinEl(`place-${l.name}`)} className="place">
                <span>{l.name}</span>
              </span>
            ))}
          {PLACES.map((p) => (
            <span key={p.name} ref={setPinEl(`place-${p.name}`)} className="place">
              <span>{p.name}</span>
            </span>
          ))}
          {showRegion &&
            CITY_LABELS.map((c) => (
              <button
                key={c.name}
                ref={setPinEl(`city-${c.name}`)}
                type="button"
                // In the miqat view the Makkah name stays, as the point the miqats surround.
                className={`city-label${c.name === 'Makkah' ? ' keep-in-miqat' : ''}`}
                onClick={() => openCity(c.placeId)}
              >
                <span>{c.name}</span>
              </button>
            ))}
          {showRegion &&
            SITES.map((p) => (
              <button
                key={p.id}
                ref={setPinEl(`site-${p.id}`)}
                type="button"
                className={`spot${p.kind === 'miqat' ? ' is-miqat' : ''}${p.id === 'haram' && PAPER ? ' is-haram' : ''}${placeId === p.id ? ' is-on' : ''}`}
                aria-label={p.name}
                aria-pressed={placeId === p.id}
                onClick={() => choosePlace(p)}
              >
                <span className="spot-dot" aria-hidden="true" />
                <span className="spot-name" aria-hidden="true">
                  {p.short}
                </span>
              </button>
            ))}
          {PAPER && showRegion && (
            // Two lines out from the Haram's dot, each ending in a choice (owner, 6 Dec 2026).
            <span ref={setPinEl('haram-callouts')} className="haram-callouts" style={{ visibility: 'hidden' }}>
              {/* Umrah guide up and to the right; Explore Makkah down and to the left (owner, 6 Dec 2026). */}
              <svg className="callout-lines" viewBox="-64 0 128 128" aria-hidden="true">
                <path d="M3 61 C 10 30, 22 12, 44 12 M-3 67 C -10 98, -22 116, -44 116" />
                <circle cx="46" cy="12" r="2.25" />
                <circle cx="-46" cy="116" r="2.25" />
              </svg>
              <button type="button" className="callout callout-up" onClick={openUmrah}>
                <span className="callout-text">Umrah guide</span>
                <svg className="callout-chev" viewBox="0 0 8 12" aria-hidden="true"><path d="M2 2l4 4-4 4" /></svg>
              </button>
              <button type="button" className="callout callout-down" onClick={exploreMakkah}>
                <span className="callout-text">Explore Makkah</span>
                <svg className="callout-chev" viewBox="0 0 8 12" aria-hidden="true"><path d="M2 2l4 4-4 4" /></svg>
              </button>
            </span>
          )}
          {MAP_STEPS.map((s) => (
            <button
              key={s.n}
              ref={setPinEl(`step-${s.n}`)}
              type="button"
              className={`pin${selected === s.n ? ' is-on' : ''}`}
              aria-label={`Step ${s.n}: ${s.title}`}
              aria-pressed={selected === s.n}
              onClick={() => choose(s.n)}
            >
              <span className="pin-badge">{s.n}</span>
            </button>
          ))}
        </div>

        {PAPER && (
          <>
          {/* Search at the top left; Madinah, Makkah, Umrah as round buttons at the top right (owner, 10 Dec 2026). */}
          <div className={`place-search${searchOpen ? ' is-open' : ''}`} role="search">
            <label className="place-search-field">
              <svg className="place-search-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" />
                <path d="M16 16l4 4" />
              </svg>
              <span className="sr-only">Search places</span>
              <input
                ref={searchRef}
                type="search"
                placeholder="Search places"
                autoComplete="off"
                value={query}
                aria-controls="place-search-list"
                aria-expanded={searchOpen}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') closeSearch();
                  if (e.key === 'Enter' && searchGroups[0]) pickFromSearch(searchGroups[0].items[0]);
                }}
              />
              {searchOpen && (
                <button type="button" className="place-search-close" aria-label="Close search" onClick={closeSearch}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
                </button>
              )}
            </label>
            {searchOpen && (
              <div id="place-search-list" className="place-search-list">
                {searchGroups.length === 0 && <p className="place-search-empty">No place matches “{query.trim()}”.</p>}
                {searchGroups.map((g) => (
                  <section key={g.title}>
                    <h2>{g.title}</h2>
                    <ul>
                      {g.items.map((p) => (
                        <li key={p.id}>
                          <button type="button" onClick={() => pickFromSearch(p)}>
                            {p.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
          <nav className="side-rail" aria-label="Go to">
            {([
              { name: 'Madinah', target: 1 as const, icon: ICON_MADINAH },
              { name: 'Makkah', target: 0 as const, icon: ICON_MAKKAH },
            ]).map(({ name, target, icon }) => {
              const on = paperStage ? paperStage.cityDistance <= CITY_VIEW && paperStage.nearest === target : false;
              return (
                <button key={name} type="button" className={on ? 'is-on' : ''} aria-label={name} aria-pressed={on} title={name} onClick={() => goCity(target)}>
                  {icon}
                </button>
              );
            })}
            <button type="button" aria-label="Umrah steps" title="Umrah" onClick={openUmrah}>
              {ICON_UMRAH}
            </button>
          </nav>
          </>
        )}

        <div className="map-controls" role="group" aria-label="Map controls">
          {/* Resets to the opening view (owner, 20 Nov 2026); it used to rotate the map. */}
          <button
            type="button"
            aria-label="Back to the opening view"
            onClick={() => {
              // The same slow flight as the city arrows (owner, 20 Nov 2026).
              // From Madinah this is a flight between the cities, timed like the arrows.
              const fromMadinah = paperStage?.nearest === 1;
              withSheet(false, () => {
                if (PAPER) sceneRef.current?.cityView(0, true, fromMadinah ? betweenCitiesSeconds() : CITY_FLIGHT_SECONDS);
                else sceneRef.current?.showAll();
              });
              setTilted(false);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.3-5.2M19 4v4h-4" /></svg>
          </button>
          <button
            type="button"
            aria-label={tilted ? 'Look straight down' : 'Tilt the map'}
            onClick={() => setTilted(sceneRef.current?.toggleTilt() ?? false)}
          >
            <span className="tilt-label">{tilted ? '2D' : '3D'}</span>
          </button>
        </div>

        {PAPER && (
          <div className="paper-dock">
          <div ref={legendRef} className="paper-key" style={{ visibility: 'hidden' }}>
            {keyOpen && (
              <div id="paper-legend" className="paper-legend" role="list" aria-label="Building colours">
                {PAPER_LEGEND.map((l) => (
                  <span key={l.name} role="listitem">
                    <i style={{ background: l.colour }} aria-hidden="true" />
                    {l.name}
                  </span>
                ))}
              </div>
            )}
            <button type="button" className="paper-key-btn" aria-expanded={keyOpen} aria-controls="paper-legend" onClick={() => setKeyOpen((o) => !o)}>
              {keyOpen ? 'Hide key' : 'Key'}
            </button>
          </div>
          {/* TEMPORARY: contour trial. Remove once the owner has chosen. */}
          <div className="look-trial" role="group" aria-label="Map look (trial)">
            {(['smooth', 'contour'] as const).map((g) => (
              <button key={g} type="button" aria-pressed={groundLook === g} onClick={() => setGroundLook(g)}>
                {g === 'smooth' ? 'Smooth' : 'Contour'}
              </button>
            ))}
          </div>
          {paperStage && (
            // TEMPORARY, for the owner's reference while tuning: zoom distance, stage and frame rate.
            <p className="paper-readout" aria-live="off">
              {formatDistance(paperStage.distance)} · {paperStage.level} · {paperStage.fps === null ? 'still' : `${paperStage.fps} fps`}
            </p>
          )}
          </div>
        )}

        {PAPER &&
          regional?.madinah &&
          // Each arrow points to its city from wherever the map is, while that city is off screen.
          (
            [
              { name: 'Madinah', ref: madinahArrowRef, city: 1 },
              { name: 'Makkah', ref: makkahArrowRef, city: 0 },
            ] as const
          ).map((a) => (
            <button
              key={a.name}
              ref={a.ref}
              type="button"
              className="dir-arrow"
              style={{ visibility: 'hidden' }}
              onClick={() => {
                // A slower, eased flight between the cities (owner, 20 Nov 2026).
                withSheet(false, () => sceneRef.current?.cityView(a.city, true, betweenCitiesSeconds()));
                setTilted(false);
              }}
            >
              {/* Floats: the arrow and its name bob gently along the arrow's direction. */}
              <span className="dir-arrow-bob">
                <span className="dir-arrow-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">
                    <path d="M21 12 4 4.5l4.2 7.5L4 19.5Z" />
                  </svg>
                </span>
                <span className="dir-arrow-label">
                  <span className="sr-only">Go to </span>
                  {a.name}
                </span>
              </span>
            </button>
          ))}

        {!mapReady && (
          <div className="map-loading" role="status">
            <div className="map-loading-paper" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
            <p>Loading the map</p>
          </div>
        )}

        <p className="notice">
          {city && PAPER
            ? 'Elevation: modified Copernicus data. Buildings © OpenStreetMap.'
            : city
            ? 'Map © OpenStreetMap. Some heights estimated.'
            : LOOK !== 'plain'
              ? 'Illustrative hills and buildings, not real map data.'
              : 'Placeholder city. Pin positions are approximate.'}
        </p>
      </div>

      <main className={`sheet${sheetOpen ? '' : ' is-collapsed'}`} hidden={!sheetShown}>
        <button
          type="button"
          className="sheet-toggle"
          aria-expanded={sheetOpen}
          aria-controls="sheet-body"
          onClick={() => setSheetOpen((o) => !o)}
        >
          <span className="sheet-grip" aria-hidden="true" />
          {sheetOpen ? (
            <span className="sr-only">Hide details</span>
          ) : (
            <span className="sheet-peek">
              <span className="step-count">
                {place ? (place.kind === 'miqat' ? 'Miqat' : `Places · ${place.city}`) : step ? `Step ${step.n} of ${STEPS.length}` : 'Umrah in seven steps'}
              </span>
              <span className="sheet-peek-title">{place ? place.name : step ? step.title : 'Where each step happens'}</span>
              <span className="sr-only">: show details</span>
            </span>
          )}
        </button>
        {PAPER && (
          <button type="button" className="sheet-close" aria-label="Hide the guide" onClick={() => withSheet(false)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        )}
        <div className="sheet-inner" id="sheet-body" hidden={!sheetOpen}>
          <div className="sheet-head">
            <div>
              <p className="step-count">
                {place ? (place.kind === 'miqat' ? 'Miqat' : `Places · ${place.city}`) : step ? `Step ${step.n} of ${STEPS.length}` : 'Umrah in seven steps'}
              </p>
              <h1>{place ? place.name : step ? step.title : 'Where each step happens'}</h1>
            </div>
            {(step || place) && (
              <button type="button" className="btn ghost" onClick={() => choose(null)}>
                Show all
              </button>
            )}
          </div>
          {place ? (
            <div className="place-info">
              <p className="lede">{place.description ?? place.note ?? 'The description will be written from the sources below.'}</p>
              {place.pinNote && <p className="place-distance">{place.pinNote}</p>}
              {distance && <p className="place-distance">{distance}</p>}
              <h2 className="sources-title">Sources</h2>
              <ul className="sources">
                {place.sources.map((src) => (
                  <li key={src.url}>
                    <a href={src.url} target="_blank" rel="noreferrer">
                      {src.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="lede">
              {step ? step.summary : 'Tap a number on the map or below to see where a step takes place.'}
            </p>
          )}
          <ol className="stepper" aria-label="Steps">
            {STEPS.map((s) => (
              <li key={s.n}>
                <button
                  type="button"
                  className={selected === s.n ? 'is-on' : ''}
                  aria-label={`Step ${s.n}: ${s.title}`}
                  aria-pressed={selected === s.n}
                  // The "At the miqat" chip was removed (owner, 20 Nov 2026), so steps 1 and 2 open the miqat view.
                  onClick={() => (MIQAT_STEPS.some((m) => m.n === s.n) ? openMiqats() : choose(s.n))}
                >
                  {s.n}
                </button>
              </li>
            ))}
          </ol>
        </div>
      </main>
    </div>
  );
}
