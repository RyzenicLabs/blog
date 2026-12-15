export const MOTIFS = ['flow', 'layers', 'network', 'handshake', 'queue', 'tree', 'grid'] as const;
export type Motif = (typeof MOTIFS)[number];
