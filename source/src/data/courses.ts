import type { Hole, Tee } from '../engine/types'
/** Scorecards looked up Dec 30, 2026 (GolfPass, TheGrint, BlueGolf). `note` lists what to check at the pro shop. */
export interface CourseTemplate { key: string; name: string; location: string; holes: Hole[]; tees: Tee[]; photo: string; note: string; defaultTee: string }
const holes = (par: string, si: string): Hole[] => { const s = si.split(' ').map(Number); return par.split(' ').map((p, i) => ({ par: +p, si: s[i] })) }
const tee = (id: string, name: string, rating: number, slope: number, y: string): Tee => ({ id, name, rating, slope, yards: y.split(' ').map(Number) })
export const COURSES: CourseTemplate[] = [
  { key: 'grass-clippings', name: 'Grass Clippings Rolling Hills (night)', location: 'Tempe, AZ', photo: 'grass-clippings', defaultTee: 'night',
    holes: holes('3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3 3', '6 10 2 14 16 12 4 18 8 5 3 9 17 11 7 15 13 1'),
    tees: [tee('night', 'Night par 3', 57.3, 87, '135 168 108 118 138 135 158 125 172 128 166 160 146 200 138 157 175 185')],
    note: 'Night layout, par 54. Stroke index is from the daytime card, so check it against the night card.' },
  { key: 'desert-canyon', name: 'Desert Canyon', location: 'Fountain Hills, AZ', photo: 'desert-canyon', defaultTee: 'sky',
    holes: holes('4 3 4 5 4 4 4 3 4 4 4 5 3 5 4 3 4 4', '8 6 4 18 14 12 16 10 2 15 5 13 9 3 1 17 11 7'),
    tees: [tee('canyon', 'Canyon', 69.7, 125, '373 198 388 505 383 365 361 161 398 324 407 500 182 516 420 155 381 393'),
      tee('sky', 'Sky', 69.0, 123, '365 184 376 485 371 356 349 155 381 319 398 490 174 501 411 149 374 378'),
      tee('cactus', 'Cactus', 67.3, 121, '346 168 360 462 355 336 315 145 360 314 378 472 165 482 391 144 356 336'),
      tee('sun', 'Sun', 63.2, 105, '290 148 321 405 269 285 265 135 327 289 342 444 131 408 345 105 302 215')], note: '' },
  { key: 'sunridge-canyon', name: 'SunRidge Canyon', location: 'Fountain Hills, AZ', photo: 'sunridge-canyon', defaultTee: 'goldwhite',
    holes: holes('4 4 5 4 4 3 4 3 5 4 4 3 5 3 4 5 3 4', '17 5 11 3 1 7 13 15 9 16 8 18 6 14 2 12 10 4'),
    tees: [tee('black', 'Black', 72.2, 138, '318 440 560 430 470 215 380 245 557 308 432 185 585 196 472 540 225 444'),
      tee('gold', 'Gold', 70.0, 132, '295 425 510 376 436 179 341 235 516 301 408 156 544 160 439 515 190 400'),
      tee('goldwhite', 'Gold/White', 69.2, 128, '295 394 510 363 436 179 341 168 516 301 392 156 517 160 439 515 180 385'),
      tee('white', 'White', 67.7, 124, '273 394 497 363 382 156 338 168 497 285 392 144 517 157 392 490 180 385'),
      tee('green', 'Green', 64.6, 113, '195 305 456 285 362 122 247 156 430 240 275 131 441 144 367 462 137 255')], note: '' },
  { key: 'southern-dunes', name: 'Ak-Chin Southern Dunes', location: 'Maricopa, AZ', photo: 'southern-dunes', defaultTee: 'blue',
    holes: holes('4 4 5 3 4 3 5 4 4 4 3 4 5 4 4 5 3 4', '9 15 1 17 7 13 3 5 11 14 18 8 2 12 6 4 16 10'),
    tees: [tee('black', 'Black', 75.2, 138, '433 365 548 160 426 244 576 465 445 408 182 462 587 312 491 570 198 458'),
      tee('gold', 'Gold', 72.7, 132, '411 323 513 152 390 217 548 445 421 388 170 442 546 302 470 549 180 435'),
      tee('blue', 'Blue', 71.2, 129, '382 310 467 145 370 200 530 429 415 366 160 408 507 283 430 515 170 406'),
      tee('white', 'White', 68.7, 124, '325 300 460 128 315 154 515 372 398 342 139 355 496 260 410 499 138 375'),
      tee('red', 'Red', 64.3, 105, '253 238 390 120 229 151 448 339 299 301 112 298 451 252 362 412 124 276')], note: '' },
]
