export type GamePhase = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

export type CameraMode = 'chase' | 'far' | 'hood';

export interface SleighTheme {
  id: string;
  name: string;
  bodyColor: string;
  trimColor: string;
  suitColor: string;
  accentHex: number;
  trimHex: number;
  suitHex: number;
  topSpeedBonus: number;
  accelBonus: number;
}

export const SLEIGH_THEMES: SleighTheme[] = [
  {
    id: 'crimson',
    name: 'Crimson Classic',
    bodyColor: '#dc2626',
    trimColor: '#fbbf24',
    suitColor: '#b91c1c',
    accentHex: 0xdc2626,
    trimHex: 0xfbbf24,
    suitHex: 0xb91c1c,
    topSpeedBonus: 1.0,
    accelBonus: 1.0,
  },
  {
    id: 'frostbite',
    name: 'Glacier Turbo',
    bodyColor: '#0284c7',
    trimColor: '#e2e8f0',
    suitColor: '#0369a1',
    accentHex: 0x0284c7,
    trimHex: 0xe2e8f0,
    suitHex: 0x0369a1,
    topSpeedBonus: 1.04,
    accelBonus: 0.97,
  },
  {
    id: 'pine',
    name: 'Evergreen Drift',
    bodyColor: '#059669',
    trimColor: '#fde047',
    suitColor: '#047857',
    accentHex: 0x059669,
    trimHex: 0xfde047,
    suitHex: 0x047857,
    topSpeedBonus: 0.98,
    accelBonus: 1.06,
  },
  {
    id: 'midnight',
    name: 'Midnight Gold',
    bodyColor: '#1e293b',
    trimColor: '#f59e0b',
    suitColor: '#991b1b',
    accentHex: 0x1e293b,
    trimHex: 0xf59e0b,
    suitHex: 0x991b1b,
    topSpeedBonus: 1.02,
    accelBonus: 1.02,
  },
];

export interface HouseStatus {
  id: number;
  name: string;
  side: 'left' | 'right';
  deliveredByPlayer: boolean;
  deliveredByCount: number;
  worldX: number;
  worldZ: number;
  trackT: number;
}

export interface MinimapRacer {
  id: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  color: string;
  isPlayer: boolean;
  rank: number;
  giftsDelivered: number;
  progressScore: number;
  finished: boolean;
  finishTime: number | null;
}

export interface HudSnapshot {
  phase: GamePhase;
  countdownValue: number;
  timeRemaining: number; // seconds left out of 300 (5 minutes)
  elapsedTime: number;
  speedKmh: number;
  topSpeedKmh: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  isDrifting: boolean;
  driftCharge: number; // 0..1
  driftScore: number;
  rank: number; // 1..8
  totalRacers: number;
  giftsDelivered: number;
  totalHouses: number;
  lap: number;
  distanceMeters: number;
  trackLengthMeters: number;
  nearHouse: {
    id: number;
    name: string;
    distance: number;
  } | null;
  lastEventText: string | null;
  minimapRacers: MinimapRacer[];
  houses: HouseStatus[];
  standings: MinimapRacer[];
  finishReason: 'completed' | 'timeout' | null;
  webglError: string | null;
}

export interface TouchInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  boost: boolean;
}
