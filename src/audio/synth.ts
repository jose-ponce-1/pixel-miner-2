import type { SimEvent, StratumId } from '../sim/types';

// Escala pentatónica C5..C6 para rachas de menas
const ORE_PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
const AUDIO_PREFS_KEY = 'zero_core_audio_v1';

export interface MusicContext {
  screen: 'title' | 'mining' | 'workshop' | 'victory';
  stratum: StratumId;
  frenzy: boolean;
  paused: boolean;
}

interface AudioPrefs {
  musicMuted: boolean;
  musicVolume: number;
  sfxVolume: number;
}

interface SongSection {
  readonly lead: readonly number[]; // 32 corcheas (4 compases 4/4, 0 = silencio)
  readonly harm: readonly number[]; // 32 corcheas de acompañamiento
  readonly bass: readonly number[]; // 16 negras (4 por compás, 0 = silencio)
}

interface AabaSong {
  readonly stepSec: number;
  readonly a1: SongSection;
  readonly a2: SongSection;
  readonly b: SongSection;
  readonly a3: SongSection;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Taller / Título: cálida y acogedora en Do mayor (AABA, 128 pasos)
const MENU_SONG: AabaSong = {
  stepSec: 0.3,
  a1: {
    lead: [
      72, 0, 76, 0, 79, 0, 76, 0,
      74, 0, 72, 74, 76, 0, 0, 0,
      69, 0, 72, 0, 74, 0, 72, 0,
      71, 0, 67, 0, 74, 0, 0, 0,
    ],
    harm: [
      64, 0, 67, 0, 72, 0, 67, 0,
      65, 0, 69, 0, 67, 0, 64, 0,
      65, 0, 69, 0, 65, 0, 69, 0,
      62, 0, 67, 0, 67, 0, 71, 0,
    ],
    bass: [
      48, 0, 55, 48,
      50, 53, 48, 55,
      53, 0, 50, 53,
      55, 0, 55, 50,
    ],
  },
  a2: {
    lead: [
      72, 0, 76, 0, 79, 0, 76, 0,
      74, 0, 76, 77, 76, 0, 72, 0,
      69, 71, 72, 0, 74, 0, 71, 0,
      72, 0, 0, 0, 72, 0, 67, 0,
    ],
    harm: [
      64, 0, 67, 0, 72, 0, 67, 0,
      65, 0, 69, 0, 64, 0, 67, 0,
      65, 0, 69, 0, 67, 0, 62, 0,
      64, 0, 67, 0, 64, 0, 0, 0,
    ],
    bass: [
      48, 0, 55, 48,
      50, 53, 48, 52,
      53, 50, 55, 43,
      48, 0, 48, 55,
    ],
  },
  b: {
    lead: [
      77, 0, 76, 0, 74, 0, 72, 0,
      69, 0, 72, 74, 76, 0, 0, 0,
      74, 0, 76, 0, 77, 0, 79, 0,
      76, 0, 74, 0, 74, 0, 71, 0,
    ],
    harm: [
      69, 0, 72, 0, 69, 0, 65, 0,
      64, 0, 67, 0, 72, 0, 67, 0,
      65, 0, 69, 0, 65, 0, 71, 0,
      67, 0, 65, 0, 67, 0, 62, 0,
    ],
    bass: [
      53, 0, 48, 53,
      52, 0, 48, 52,
      50, 0, 53, 55,
      48, 50, 55, 0,
    ],
  },
  a3: {
    lead: [
      72, 0, 76, 0, 79, 0, 84, 0,
      79, 0, 76, 0, 74, 0, 72, 0,
      69, 0, 74, 0, 76, 0, 74, 71,
      72, 0, 0, 0, 0, 0, 67, 0,
    ],
    harm: [
      64, 0, 67, 0, 72, 0, 76, 0,
      72, 0, 67, 0, 65, 0, 64, 0,
      65, 0, 69, 0, 67, 0, 62, 0,
      64, 0, 67, 0, 64, 0, 0, 0,
    ],
    bass: [
      48, 0, 55, 52,
      55, 52, 50, 48,
      53, 50, 55, 43,
      48, 0, 55, 48,
    ],
  },
};

// Estrato 1 - Corteza de Ámbar: aventura luminosa en Do mayor
const STRATUM_1_SONG: AabaSong = {
  stepSec: 0.21,
  a1: {
    lead: [
      72, 0, 76, 79, 0, 76, 74, 72,
      74, 0, 76, 0, 79, 0, 0, 0,
      81, 0, 79, 76, 0, 74, 72, 74,
      76, 0, 74, 0, 74, 0, 71, 0,
    ],
    harm: [
      64, 67, 0, 72, 67, 0, 64, 67,
      65, 69, 0, 67, 67, 71, 74, 0,
      69, 72, 0, 67, 65, 69, 64, 65,
      67, 72, 67, 71, 67, 71, 62, 0,
    ],
    bass: [
      48, 55, 48, 52,
      50, 53, 55, 43,
      53, 48, 50, 53,
      48, 55, 55, 43,
    ],
  },
  a2: {
    lead: [
      72, 0, 76, 79, 0, 76, 74, 72,
      74, 0, 79, 0, 76, 0, 72, 0,
      69, 72, 74, 0, 76, 74, 72, 71,
      72, 0, 0, 0, 72, 0, 0, 0,
    ],
    harm: [
      64, 67, 0, 72, 67, 0, 64, 67,
      65, 69, 67, 71, 64, 67, 64, 0,
      65, 69, 65, 69, 67, 62, 64, 62,
      64, 67, 72, 67, 64, 0, 67, 0,
    ],
    bass: [
      48, 55, 48, 52,
      50, 55, 48, 52,
      53, 50, 55, 43,
      48, 55, 48, 0,
    ],
  },
  b: {
    lead: [
      77, 0, 77, 79, 81, 0, 77, 0,
      76, 0, 74, 72, 76, 0, 0, 0,
      74, 0, 76, 77, 79, 0, 81, 0,
      79, 76, 74, 72, 74, 0, 79, 0,
    ],
    harm: [
      69, 72, 69, 72, 65, 69, 65, 0,
      67, 72, 65, 64, 67, 72, 67, 0,
      65, 69, 67, 69, 71, 74, 72, 69,
      71, 67, 65, 64, 67, 71, 74, 0,
    ],
    bass: [
      53, 48, 53, 50,
      48, 55, 48, 52,
      50, 53, 55, 53,
      55, 52, 55, 43,
    ],
  },
  a3: {
    lead: [
      72, 0, 76, 79, 0, 84, 79, 76,
      74, 76, 77, 79, 76, 0, 72, 0,
      81, 79, 76, 74, 72, 74, 76, 79,
      72, 0, 0, 79, 84, 0, 0, 0,
    ],
    harm: [
      64, 67, 0, 72, 76, 0, 72, 67,
      65, 67, 69, 71, 64, 67, 64, 0,
      69, 67, 64, 65, 64, 62, 67, 71,
      64, 67, 72, 0, 76, 0, 72, 0,
    ],
    bass: [
      48, 55, 48, 52,
      50, 55, 48, 52,
      53, 50, 52, 55,
      48, 55, 48, 55,
    ],
  },
};

// Estrato 2 - Grutas de Cobalto: rebote cristalino en Re dórico
const STRATUM_2_SONG: AabaSong = {
  stepSec: 0.21,
  a1: {
    lead: [
      74, 0, 77, 81, 0, 79, 77, 76,
      74, 0, 72, 0, 74, 0, 77, 0,
      79, 0, 81, 83, 0, 81, 79, 77,
      76, 0, 74, 0, 69, 0, 76, 0,
    ],
    harm: [
      62, 65, 69, 0, 65, 67, 65, 64,
      62, 65, 60, 64, 62, 65, 69, 0,
      67, 71, 69, 71, 67, 69, 67, 65,
      64, 67, 62, 65, 64, 69, 64, 0,
    ],
    bass: [
      50, 57, 50, 55,
      50, 48, 50, 53,
      55, 50, 55, 53,
      52, 50, 45, 52,
    ],
  },
  a2: {
    lead: [
      74, 0, 77, 81, 0, 79, 77, 76,
      74, 0, 76, 77, 79, 0, 76, 0,
      74, 72, 69, 0, 72, 74, 76, 72,
      74, 0, 0, 0, 74, 0, 0, 0,
    ],
    harm: [
      62, 65, 69, 0, 65, 67, 65, 64,
      62, 65, 64, 65, 67, 71, 64, 67,
      62, 60, 57, 60, 64, 65, 67, 64,
      62, 65, 69, 65, 62, 0, 69, 0,
    ],
    bass: [
      50, 57, 50, 55,
      50, 53, 55, 52,
      50, 45, 48, 55,
      50, 57, 50, 0,
    ],
  },
  b: {
    lead: [
      81, 0, 79, 77, 76, 0, 72, 0,
      74, 76, 77, 0, 79, 0, 81, 0,
      83, 0, 81, 79, 77, 0, 76, 74,
      76, 0, 79, 0, 81, 0, 76, 0,
    ],
    harm: [
      69, 72, 67, 65, 64, 67, 60, 64,
      62, 64, 65, 69, 67, 71, 69, 72,
      71, 74, 69, 67, 65, 69, 64, 62,
      64, 67, 71, 74, 69, 72, 64, 0,
    ],
    bass: [
      57, 53, 48, 52,
      50, 53, 55, 57,
      55, 52, 53, 50,
      52, 55, 57, 52,
    ],
  },
  a3: {
    lead: [
      74, 0, 77, 81, 0, 86, 81, 79,
      77, 76, 74, 72, 74, 0, 79, 0,
      81, 79, 77, 76, 74, 72, 76, 72,
      74, 0, 0, 81, 86, 0, 0, 0,
    ],
    harm: [
      62, 65, 69, 0, 74, 0, 69, 67,
      65, 64, 62, 60, 62, 65, 67, 71,
      69, 67, 65, 64, 62, 60, 64, 60,
      62, 65, 69, 0, 74, 0, 69, 0,
    ],
    bass: [
      50, 57, 50, 55,
      53, 48, 50, 55,
      57, 53, 50, 48,
      50, 57, 50, 57,
    ],
  },
};

// Estrato 3 - Jungla de Jade: pulso sincopado en Mi menor
const STRATUM_3_SONG: AabaSong = {
  stepSec: 0.2,
  a1: {
    lead: [
      76, 0, 79, 83, 0, 81, 79, 78,
      76, 0, 74, 0, 76, 0, 79, 0,
      81, 0, 79, 78, 76, 0, 74, 71,
      74, 0, 78, 0, 78, 0, 71, 0,
    ],
    harm: [
      64, 67, 71, 0, 69, 67, 66, 0,
      64, 67, 62, 66, 64, 67, 71, 0,
      69, 72, 67, 66, 64, 67, 62, 59,
      62, 66, 66, 71, 66, 71, 59, 0,
    ],
    bass: [
      52, 59, 52, 55,
      52, 50, 52, 55,
      57, 55, 52, 50,
      59, 54, 59, 47,
    ],
  },
  a2: {
    lead: [
      76, 0, 79, 83, 0, 81, 79, 78,
      76, 0, 78, 79, 81, 0, 79, 0,
      78, 76, 74, 71, 76, 0, 74, 0,
      76, 0, 0, 0, 76, 0, 0, 0,
    ],
    harm: [
      64, 67, 71, 0, 69, 67, 66, 0,
      64, 67, 66, 67, 69, 72, 67, 71,
      66, 64, 62, 59, 64, 67, 62, 66,
      64, 67, 71, 67, 64, 0, 71, 0,
    ],
    bass: [
      52, 59, 52, 55,
      52, 54, 57, 55,
      54, 50, 52, 59,
      52, 59, 52, 0,
    ],
  },
  b: {
    lead: [
      72, 0, 76, 79, 83, 0, 79, 0,
      74, 0, 78, 81, 86, 0, 81, 0,
      83, 0, 81, 79, 78, 0, 76, 74,
      78, 0, 81, 0, 83, 0, 78, 0,
    ],
    harm: [
      60, 64, 67, 71, 67, 72, 67, 0,
      62, 66, 69, 74, 69, 74, 69, 0,
      71, 74, 69, 67, 66, 69, 64, 62,
      66, 69, 69, 74, 71, 74, 66, 0,
    ],
    bass: [
      48, 55, 48, 52,
      50, 57, 50, 54,
      55, 52, 54, 50,
      54, 57, 59, 47,
    ],
  },
  a3: {
    lead: [
      76, 0, 79, 83, 0, 88, 83, 81,
      79, 78, 76, 74, 76, 0, 81, 0,
      79, 78, 76, 74, 72, 71, 74, 78,
      76, 0, 0, 83, 88, 0, 0, 0,
    ],
    harm: [
      64, 67, 71, 0, 76, 0, 71, 69,
      67, 66, 64, 62, 64, 67, 69, 72,
      67, 66, 64, 62, 60, 59, 62, 66,
      64, 67, 71, 0, 76, 0, 71, 0,
    ],
    bass: [
      52, 59, 52, 55,
      54, 50, 52, 57,
      55, 52, 48, 59,
      52, 59, 52, 59,
    ],
  },
};

// Estrato 4 - Falla Carmesí: impulso heroico en La menor
const STRATUM_4_SONG: AabaSong = {
  stepSec: 0.195,
  a1: {
    lead: [
      69, 0, 72, 76, 0, 77, 76, 74,
      72, 0, 71, 0, 69, 0, 76, 0,
      77, 0, 76, 74, 72, 0, 71, 69,
      71, 0, 76, 0, 75, 0, 76, 0,
    ],
    harm: [
      57, 60, 64, 0, 65, 64, 62, 0,
      60, 64, 59, 64, 57, 60, 64, 0,
      65, 69, 64, 62, 60, 64, 59, 57,
      59, 64, 64, 68, 63, 68, 64, 0,
    ],
    bass: [
      45, 52, 45, 53,
      48, 52, 45, 52,
      53, 50, 48, 45,
      52, 47, 52, 40,
    ],
  },
  a2: {
    lead: [
      69, 0, 72, 76, 0, 77, 76, 74,
      72, 74, 76, 0, 77, 0, 74, 0,
      72, 71, 69, 72, 76, 0, 74, 71,
      69, 0, 0, 0, 69, 0, 0, 0,
    ],
    harm: [
      57, 60, 64, 0, 65, 64, 62, 0,
      60, 62, 64, 69, 65, 69, 62, 65,
      60, 59, 57, 60, 64, 68, 62, 59,
      57, 60, 64, 60, 57, 0, 64, 0,
    ],
    bass: [
      45, 52, 45, 53,
      48, 57, 53, 50,
      48, 45, 52, 40,
      45, 52, 45, 0,
    ],
  },
  b: {
    lead: [
      77, 0, 79, 81, 0, 79, 77, 76,
      74, 0, 76, 77, 79, 0, 0, 0,
      81, 0, 79, 77, 76, 0, 74, 72,
      71, 74, 76, 0, 76, 0, 80, 0,
    ],
    harm: [
      65, 69, 67, 69, 65, 67, 65, 64,
      62, 65, 64, 65, 67, 71, 67, 0,
      69, 72, 67, 65, 64, 67, 62, 60,
      59, 62, 64, 68, 64, 68, 68, 0,
    ],
    bass: [
      53, 48, 53, 55,
      50, 53, 55, 43,
      57, 53, 52, 48,
      50, 52, 52, 40,
    ],
  },
  a3: {
    lead: [
      69, 0, 72, 76, 0, 81, 79, 77,
      76, 74, 72, 71, 69, 0, 76, 0,
      77, 76, 74, 72, 71, 69, 74, 76,
      69, 0, 0, 76, 81, 0, 0, 0,
    ],
    harm: [
      57, 60, 64, 0, 69, 0, 67, 65,
      64, 62, 60, 59, 57, 60, 64, 68,
      65, 64, 62, 60, 59, 57, 62, 64,
      57, 60, 64, 0, 69, 0, 64, 0,
    ],
    bass: [
      45, 52, 45, 57,
      55, 50, 48, 52,
      53, 50, 52, 40,
      45, 52, 45, 52,
    ],
  },
};

// Estrato 5 - Santuario del Núcleo: clímax lidio en Re lidio
const STRATUM_5_SONG: AabaSong = {
  stepSec: 0.19,
  a1: {
    lead: [
      74, 0, 78, 81, 0, 80, 78, 76,
      74, 0, 73, 0, 74, 0, 81, 0,
      83, 0, 81, 80, 78, 0, 76, 74,
      76, 0, 80, 0, 81, 0, 76, 0,
    ],
    harm: [
      62, 66, 69, 0, 68, 66, 64, 0,
      62, 66, 61, 64, 62, 66, 69, 0,
      71, 74, 69, 68, 66, 69, 64, 62,
      64, 68, 68, 73, 69, 73, 64, 0,
    ],
    bass: [
      50, 57, 50, 56,
      50, 49, 50, 57,
      55, 52, 54, 50,
      52, 56, 57, 45,
    ],
  },
  a2: {
    lead: [
      74, 0, 78, 81, 0, 80, 78, 76,
      78, 80, 81, 0, 83, 0, 81, 0,
      80, 78, 76, 74, 73, 74, 76, 81,
      74, 0, 0, 0, 74, 0, 0, 0,
    ],
    harm: [
      62, 66, 69, 0, 68, 66, 64, 0,
      66, 68, 69, 73, 71, 74, 69, 73,
      68, 66, 64, 62, 61, 62, 64, 69,
      62, 66, 69, 66, 62, 0, 69, 0,
    ],
    bass: [
      50, 57, 50, 56,
      54, 57, 55, 57,
      52, 50, 49, 45,
      50, 57, 50, 0,
    ],
  },
  b: {
    lead: [
      79, 0, 81, 83, 0, 81, 79, 78,
      76, 0, 78, 80, 81, 0, 0, 0,
      86, 0, 85, 83, 81, 0, 80, 78,
      80, 81, 83, 0, 85, 0, 81, 0,
    ],
    harm: [
      67, 71, 69, 71, 67, 69, 67, 66,
      64, 68, 66, 68, 69, 73, 69, 0,
      74, 78, 73, 71, 69, 73, 68, 66,
      68, 69, 71, 74, 73, 76, 69, 0,
    ],
    bass: [
      55, 50, 55, 54,
      52, 56, 57, 45,
      50, 49, 54, 52,
      56, 55, 57, 45,
    ],
  },
  a3: {
    lead: [
      74, 0, 78, 81, 0, 86, 83, 81,
      80, 78, 76, 74, 78, 0, 81, 0,
      83, 81, 80, 78, 76, 74, 76, 81,
      74, 0, 0, 81, 86, 0, 0, 0,
    ],
    harm: [
      62, 66, 69, 0, 74, 0, 71, 69,
      68, 66, 64, 62, 66, 69, 73, 76,
      71, 69, 68, 66, 64, 62, 64, 69,
      62, 66, 69, 0, 74, 0, 69, 0,
    ],
    bass: [
      50, 57, 50, 55,
      56, 52, 54, 57,
      55, 54, 52, 45,
      50, 57, 50, 57,
    ],
  },
};

// Victoria - Faro estelar en Do lidio/mayor
const VICTORY_SONG: AabaSong = {
  stepSec: 0.23,
  a1: {
    lead: [
      72, 0, 76, 79, 0, 83, 79, 76,
      74, 0, 78, 81, 0, 79, 0, 0,
      76, 0, 79, 84, 0, 83, 81, 79,
      78, 0, 79, 0, 83, 0, 79, 0,
    ],
    harm: [
      64, 67, 72, 0, 71, 67, 64, 0,
      66, 69, 74, 0, 71, 74, 71, 0,
      67, 72, 76, 0, 71, 69, 67, 0,
      66, 69, 67, 71, 71, 74, 67, 0,
    ],
    bass: [
      48, 55, 48, 52,
      50, 54, 55, 43,
      48, 52, 55, 53,
      54, 50, 55, 43,
    ],
  },
  a2: {
    lead: [
      72, 0, 76, 79, 0, 83, 79, 76,
      77, 0, 81, 84, 0, 83, 79, 0,
      76, 79, 81, 79, 76, 74, 72, 74,
      72, 0, 0, 0, 72, 0, 0, 0,
    ],
    harm: [
      64, 67, 72, 0, 71, 67, 64, 0,
      69, 72, 76, 0, 71, 74, 67, 0,
      67, 72, 69, 67, 64, 62, 60, 62,
      64, 67, 72, 67, 64, 0, 72, 0,
    ],
    bass: [
      48, 55, 48, 52,
      53, 48, 55, 43,
      48, 53, 52, 55,
      48, 55, 48, 0,
    ],
  },
  b: {
    lead: [
      81, 0, 79, 77, 76, 0, 79, 0,
      77, 0, 76, 74, 76, 0, 72, 0,
      78, 0, 81, 83, 84, 0, 83, 81,
      79, 0, 83, 0, 86, 0, 79, 0,
    ],
    harm: [
      69, 72, 67, 65, 64, 67, 72, 0,
      65, 69, 64, 62, 64, 67, 60, 0,
      66, 69, 71, 74, 76, 79, 74, 72,
      71, 74, 74, 79, 74, 79, 71, 0,
    ],
    bass: [
      53, 48, 52, 55,
      50, 53, 48, 52,
      54, 50, 48, 57,
      55, 50, 55, 43,
    ],
  },
  a3: {
    lead: [
      72, 0, 76, 79, 0, 84, 83, 79,
      81, 79, 76, 74, 76, 0, 79, 0,
      84, 0, 83, 81, 79, 76, 74, 71,
      72, 0, 0, 79, 84, 0, 0, 0,
    ],
    harm: [
      64, 67, 72, 0, 76, 0, 71, 67,
      69, 67, 64, 62, 64, 67, 72, 0,
      76, 0, 71, 69, 67, 64, 62, 59,
      64, 67, 72, 0, 76, 0, 72, 0,
    ],
    bass: [
      48, 55, 48, 52,
      53, 50, 48, 55,
      48, 53, 52, 55,
      48, 55, 48, 55,
    ],
  },
};

const STRATUM_SONGS: Record<StratumId, AabaSong> = {
  1: STRATUM_1_SONG,
  2: STRATUM_2_SONG,
  3: STRATUM_3_SONG,
  4: STRATUM_4_SONG,
  5: STRATUM_5_SONG,
};

function clampVol(v: number): number {
  return Math.max(0, Math.min(1, Math.round(v * 10) / 10));
}

export class RetroSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private musicMuted = false;
  private musicVolume = 0.45;
  private sfxVolume = 0.85;
  private tabHidden = false;
  private musicPaused = false;

  private lastHitTimeMs = 0;
  private lastDroneHitTimeMs = 0;
  private musicAccumulator = 0;
  private musicStep = 0;
  private currentTrackId = '';

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
      if (typeof parsed.musicMuted === 'boolean') {
        this.musicMuted = parsed.musicMuted;
      }
      if (typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)) {
        this.musicVolume = clampVol(parsed.musicVolume);
      }
      if (typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)) {
        this.sfxVolume = clampVol(parsed.sfxVolume);
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  private savePrefs(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const prefs: AudioPrefs = {
        musicMuted: this.musicMuted,
        musicVolume: this.musicVolume,
        sfxVolume: this.sfxVolume,
      };
      window.localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignorar errores de cuota
    }
  }

  private computeTargetMusicGain(paused: boolean): number {
    if (this.muted || this.musicMuted || this.tabHidden || this.musicVolume <= 0.01) {
      return 0;
    }
    return this.musicVolume * (paused ? 0.35 : 0.72);
  }

  private syncGains(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted || this.tabHidden ? 0 : 0.34, now, 0.025);
    if (this.sfxGain) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.025);
    }
    if (this.musicGain) {
      this.musicGain.gain.setTargetAtTime(this.computeTargetMusicGain(this.musicPaused), now, 0.05);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGains();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setTabHidden(hidden: boolean): void {
    this.tabHidden = hidden;
    this.syncGains();
  }

  isMusicMuted(): boolean {
    return this.musicMuted;
  }

  toggleMusicMuted(): boolean {
    this.musicMuted = !this.musicMuted;
    this.savePrefs();
    this.syncGains();
    return this.musicMuted;
  }

  getVolumes(): { music: number; sfx: number; musicMuted: boolean } {
    return {
      music: this.musicVolume,
      sfx: this.sfxVolume,
      musicMuted: this.musicMuted,
    };
  }

  adjustMusicVolume(delta: number): number {
    this.unlock();
    this.musicVolume = clampVol(this.musicVolume + delta);
    if (delta > 0 && this.musicVolume > 0 && this.musicMuted) {
      this.musicMuted = false;
    }
    this.savePrefs();
    this.syncGains();
    return this.musicVolume;
  }

  adjustSfxVolume(delta: number): number {
    this.unlock();
    this.sfxVolume = clampVol(this.sfxVolume + delta);
    this.savePrefs();
    this.syncGains();
    if (!this.muted && this.sfxVolume > 0) {
      this.playClick();
    }
    return this.sfxVolume;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted || this.tabHidden ? 0 : 0.34;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.masterGain);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 1450;
      this.musicFilter.Q.value = 0.8;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.computeTargetMusicGain(this.musicPaused);
      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.masterGain);

      this.noiseBuffer = this.buildBitcrushedNoise(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildBitcrushedNoise(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Ruido LFSR cuantizado a 8 niveles estilo NES
    let hold = 0;
    const step = 4;
    for (let i = 0; i < length; i++) {
      if (i % step === 0) {
        hold = (Math.floor(Math.random() * 8) / 4 - 1) * 0.9;
      }
      data[i] = hold;
    }
    return buffer;
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    gainPeak: number,
    delaySec = 0
  ): void {
    if (this.muted || this.sfxVolume <= 0.01 || !this.ctx || !this.sfxGain) return;
    const t0 = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.01);
  }

  private noise(durationSec: number, filterHz: number, gainPeak: number, delaySec = 0): void {
    if (this.muted || this.sfxVolume <= 0.01 || !this.ctx || !this.sfxGain || !this.noiseBuffer) {
      return;
    }
    const t0 = this.ctx.currentTime + delaySec;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterHz, t0);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(t0);
    src.stop(t0 + durationSec + 0.01);
  }

  private musicTone(
    type: OscillatorType,
    freq: number,
    durationSec: number,
    gainPeak: number
  ): void {
    if (!this.ctx || !this.musicFilter) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);
    osc.connect(gain);
    gain.connect(this.musicFilter);
    osc.start(t0);
    osc.stop(t0 + durationSec + 0.02);
  }

  private musicNoise(durationSec: number, filterHz: number, gainPeak: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(filterHz, t0);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicFilter);
    src.start(t0);
    src.stop(t0 + durationSec + 0.01);
  }

  updateMusic(dt: number, ctxState: MusicContext): void {
    this.musicPaused = ctxState.paused;
    if (!this.ctx || !this.musicGain) return;

    const now = this.ctx.currentTime;
    const isMenu = ctxState.screen === 'title' || ctxState.screen === 'workshop';
    const target = this.computeTargetMusicGain(ctxState.paused);
    this.musicGain.gain.setTargetAtTime(target, now, 0.06);

    if (this.musicFilter) {
      const cutoff = ctxState.paused
        ? 650
        : ctxState.frenzy
        ? 2450
        : isMenu
        ? 1250
        : 1650;
      this.musicFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
    }

    const trackId = isMenu
      ? 'menu'
      : ctxState.screen === 'victory'
      ? 'victory'
      : `s${ctxState.stratum}`;
    if (trackId !== this.currentTrackId) {
      this.currentTrackId = trackId;
      this.musicStep = 0;
      this.musicAccumulator = 0;
    }

    if (
      this.ctx.state !== 'running' ||
      this.muted ||
      this.musicMuted ||
      this.tabHidden ||
      this.musicVolume <= 0.01
    ) {
      return;
    }

    const song = isMenu
      ? MENU_SONG
      : ctxState.screen === 'victory'
      ? VICTORY_SONG
      : STRATUM_SONGS[ctxState.stratum];

    const stepSec = song.stepSec * (ctxState.frenzy ? 0.78 : 1);

    this.musicAccumulator += dt;
    if (this.musicAccumulator < stepSec) return;
    this.musicAccumulator %= stepSec;

    const sections: readonly [SongSection, SongSection, SongSection, SongSection] = [
      song.a1,
      song.a2,
      song.b,
      song.a3,
    ];
    const step = this.musicStep;
    this.musicStep = (this.musicStep + 1) % 128;

    const sectionIdx = Math.floor(step / 32) % 4;
    const localStep = step % 32;
    const section = sections[sectionIdx];
    const nextSection = sections[(sectionIdx + 1) % 4];

    if (localStep % 2 === 0) {
      const bassMidi = section.bass[localStep >> 1];
      if (bassMidi > 0) {
        this.musicTone('triangle', midiToHz(bassMidi), stepSec * 1.75, isMenu ? 0.1 : 0.145);
      }
    }

    const leadMidi = section.lead[localStep];
    if (leadMidi > 0) {
      const nextLeadMidi =
        localStep + 1 < 32 ? section.lead[localStep + 1] : nextSection.lead[0];
      const leadDur = nextLeadMidi === 0 ? stepSec * 1.7 : stepSec * 0.88;
      this.musicTone(isMenu ? 'triangle' : 'square', midiToHz(leadMidi), leadDur, isMenu ? 0.068 : 0.072);

      if (ctxState.frenzy && localStep % 4 === 0) {
        this.musicTone('square', midiToHz(leadMidi + 12), stepSec * 0.55, 0.036);
      }
    }

    const harmMidi = section.harm[localStep];
    if (harmMidi > 0) {
      this.musicTone('triangle', midiToHz(harmMidi), stepSec * 0.85, isMenu ? 0.042 : 0.052);
    }

    if (ctxState.screen === 'mining' && !ctxState.paused) {
      const hitPulse = ctxState.frenzy ? localStep % 2 === 0 : localStep % 4 === 2;
      if (hitPulse) {
        this.musicNoise(0.028, 3200, ctxState.frenzy ? 0.032 : 0.02);
      }
    }
  }

  playClick(): void {
    this.unlock();
    this.tone('square', 440, 580, 0.04, 0.14);
  }

  playError(): void {
    this.unlock();
    this.tone('sawtooth', 170, 110, 0.09, 0.18);
  }

  handleEvents(events: SimEvent[]): void {
    if (events.length === 0 || this.muted || this.sfxVolume <= 0.01 || !this.ctx) return;
    const nowMs = performance.now();

    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          if (ev.crit) {
            this.lastHitTimeMs = nowMs;
            this.tone('square', 540, 920, 0.09, 0.24);
            this.noise(0.04, 1850, 0.14);
            break;
          }
          if (ev.source === 'drone') {
            if (nowMs - this.lastDroneHitTimeMs < 65) break;
            this.lastDroneHitTimeMs = nowMs;
            this.tone('triangle', 760, 460, 0.038, 0.11);
            break;
          }
          if (nowMs - this.lastHitTimeMs < 28) break;
          this.lastHitTimeMs = nowMs;
          if (ev.source === 'sweeper') {
            this.tone('sawtooth', 240, 175, 0.034, 0.15);
            this.noise(0.025, 1150, 0.09);
          } else if (ev.source === 'pickaxe') {
            this.tone('square', 420, 220, 0.03, 0.13);
            this.tone('triangle', 160, 78, 0.045, 0.17);
            this.noise(0.024, 1450, 0.09);
          } else {
            this.tone('triangle', 125, 58, 0.05, 0.16);
          }
          break;
        }
        case 'block_break': {
          if (ev.blockType === 'ore') {
            const idx = Math.min(ORE_PENTATONIC_HZ.length - 1, Math.max(0, ev.oreCombo - 1));
            const note = ORE_PENTATONIC_HZ[idx];
            this.tone('square', note, note * 1.02, 0.09, 0.22);
          } else if (ev.blockType === 'volatile') {
            this.tone('square', 680, 920, 0.08, 0.16);
          } else if (ev.cleanUnstable) {
            this.tone('triangle', 480, 720, 0.08, 0.18);
          }
          break;
        }
        case 'chain_explosion': {
          const base = Math.max(90, 180 - ev.chainStep * 12);
          this.tone('triangle', base, 36, 0.24, 0.38);
          this.noise(0.22, 420, 0.34);
          if (ev.chainStep >= 2) {
            const ping = ORE_PENTATONIC_HZ[Math.min(5, ev.chainStep - 1)];
            this.tone('square', ping, ping * 1.25, 0.07, 0.15, 0.02);
          }
          break;
        }
        case 'unstable_penalty': {
          this.tone('sawtooth', ev.broken ? 220 : 185, 95, ev.broken ? 0.16 : 0.08, 0.26);
          break;
        }
        case 'geode': {
          this.tone('square', 523.25, 523.25, 0.07, 0.2, 0);
          this.tone('square', 659.25, 659.25, 0.07, 0.2, 0.055);
          this.tone('square', 783.99, 783.99, 0.07, 0.2, 0.11);
          this.tone('square', 1046.5, 1046.5, 0.14, 0.22, 0.165);
          break;
        }
        case 'charge_plant': {
          this.tone('square', 392, 587, 0.055, 0.15);
          this.tone('square', 784, 784, 0.04, 0.12, 0.045);
          break;
        }
        case 'core_deflect': {
          this.tone('square', 190, 140, 0.07, 0.18);
          break;
        }
        case 'core_pulse': {
          this.tone('triangle', 82, 44, 0.28, 0.32);
          break;
        }
        case 'core_shield_break':
        case 'gate_open': {
          this.tone('square', 392, 392, 0.08, 0.22, 0);
          this.tone('square', 523.25, 523.25, 0.08, 0.22, 0.08);
          this.tone('square', 783.99, 783.99, 0.16, 0.24, 0.16);
          break;
        }
        case 'core_break': {
          // Fanfarria polifónica de 4 voces
          this.noise(0.35, 600, 0.35);
          const chord = [261.63, 329.63, 392.0, 523.25];
          chord.forEach((hz, i) => {
            this.tone('square', hz, hz, 0.55, 0.16, 0.05 + i * 0.04);
          });
          this.tone('square', 659.25, 659.25, 0.45, 0.2, 0.25);
          this.tone('square', 783.99, 783.99, 0.65, 0.22, 0.36);
          this.tone('square', 1046.5, 1046.5, 0.85, 0.24, 0.48);
          break;
        }
        case 'extract':
        case 'upgrade_buy': {
          this.tone('square', 440, 440, 0.06, 0.18, 0);
          this.tone('square', 587.33, 587.33, 0.07, 0.2, 0.05);
          this.tone('square', 880, 880, 0.11, 0.2, 0.1);
          break;
        }
        case 'descend': {
          this.tone('triangle', 440, 140, 0.22, 0.26);
          this.tone('square', 523.25, 783.99, 0.12, 0.16, 0.08);
          break;
        }
        case 'collapse': {
          this.tone('sawtooth', 260, 65, 0.36, 0.28);
          this.noise(0.3, 300, 0.28);
          break;
        }
        default:
          break;
      }
    }
  }
}
