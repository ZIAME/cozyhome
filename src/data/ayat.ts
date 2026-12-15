/**
 * The ayah of the day comes from this hand-picked list: ayat (or short passages) that read well on their own,
 * about mercy, patience, gratitude, prayer and dua. [surah, first ayah, last ayah?]. Easy to review and extend.
 */
export const DAILY_AYAT: [number, number, number?][] = [
  [1, 1, 7], [2, 45], [2, 152], [2, 153], [2, 156], [2, 186], [2, 201], [2, 255], [2, 286], [3, 8], [3, 134], [3, 139], [3, 190, 191],
  [4, 28], [6, 59], [6, 162], [7, 23], [7, 56], [9, 51], [11, 115], [12, 87], [13, 28], [14, 7], [14, 40], [15, 49], [16, 18], [16, 97],
  [16, 128], [17, 24], [17, 80], [18, 10], [20, 25, 28], [20, 46], [21, 87], [24, 35], [25, 63], [25, 74], [28, 24], [29, 69], [30, 21],
  [31, 17], [33, 41], [35, 15], [39, 53], [40, 44], [42, 19], [49, 13], [50, 16], [55, 13], [59, 22, 24], [64, 11], [65, 2, 3],
  [93, 1, 11], [94, 1, 8], [103, 1, 3], [112, 1, 4], [113, 1, 5], [114, 1, 6], [3, 26, 27], [20, 114],
];
/** The translation shipped in public/quran/en.json. */
export const TRANSLATION = "Saheeh International";

/** Where each juz (para) begins: [surah, ayah], juz 1 first. */
export const JUZ_START: [number, number][] = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41], [9, 93], [11, 6], [12, 53], [15, 1], [17, 1],
  [18, 75], [21, 1], [23, 1], [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];
/** Pages in the common 604-page Madani mushaf. */
export const MUSHAF_PAGES = 604;
