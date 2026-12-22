export type StepSound = 'stone' | 'metal' | 'wood' | 'sand' | 'grass';

export interface MatDef {
  step: StepSound;
  /** Espessura máxima (m) atravessada por ponto de penetração da arma. */
  pen: number;
  /** Cor das partículas de impacto. */
  dust: number;
}

/** Propriedades físicas; a aparência de cada material fica em client/render/textures.ts. */
export const MATS = {
  sand: { step: 'sand', pen: 0.1, dust: 0xd9b98a },
  sandstone: { step: 'stone', pen: 0.12, dust: 0xd8bd92 },
  sandbrick: { step: 'stone', pen: 0.12, dust: 0xcfae80 },
  plaster: { step: 'stone', pen: 0.13, dust: 0xe6dcc8 },
  concrete: { step: 'stone', pen: 0.1, dust: 0xa8a8a4 },
  asphalt: { step: 'stone', pen: 0.05, dust: 0x77797c },
  brick: { step: 'stone', pen: 0.12, dust: 0xb0664a },
  marble: { step: 'stone', pen: 0.1, dust: 0xe9e6de },
  azulejo: { step: 'stone', pen: 0.1, dust: 0xcad6df },
  tiles: { step: 'stone', pen: 0.1, dust: 0xcfc6b4 },
  roof: { step: 'stone', pen: 0.15, dust: 0x9a5a40 },
  grass: { step: 'grass', pen: 0.05, dust: 0x6d7f45 },
  hedge: { step: 'grass', pen: 1.4, dust: 0x4f6b38 },
  crate: { step: 'wood', pen: 0.75, dust: 0xb98d56 },
  wood: { step: 'wood', pen: 0.6, dust: 0xa67c4c },
  metal: { step: 'metal', pen: 0.08, dust: 0xc2c6cc },
  container: { step: 'metal', pen: 0.16, dust: 0xc2c6cc },
  panel: { step: 'metal', pen: 0.14, dust: 0xe2e6ea },
  rubber: { step: 'stone', pen: 0.4, dust: 0x44474c },
  water: { step: 'sand', pen: 0.5, dust: 0xbfe3ea },
  cobble: { step: 'stone', pen: 0.05, dust: 0xb8aa94 },
  stucco: { step: 'stone', pen: 0.13, dust: 0xe0cfae },
  neve: { step: 'sand', pen: 0.05, dust: 0xf2f6f8 },
  dirt: { step: 'sand', pen: 0.05, dust: 0x9a8a6c },
  // vila grega: parede caiada, piso de pedra com junta branca e madeira pintada
  cal: { step: 'stone', pen: 0.12, dust: 0xf4f2ea },
  lages: { step: 'stone', pen: 0.1, dust: 0xc9c2b4 },
  pintura: { step: 'wood', pen: 0.6, dust: 0xd8d2c4 },
  caixote: { step: 'wood', pen: 0.75, dust: 0xd9c49c },
  glow: { step: 'metal', pen: 0.3, dust: 0xffffff },
} satisfies Record<string, MatDef>;

export type MatId = keyof typeof MATS;
