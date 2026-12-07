import type { Zone } from '../engine/types';

export const Z = {
  libertadores: (from: number, to: number): Zone => ({ from, to, label: 'Libertadores', color: 'blue' }),
  preLib: (from: number, to: number): Zone => ({ from, to, label: 'Pré-Libertadores', color: 'teal' }),
  sula: (from: number, to: number): Zone => ({ from, to, label: 'Sul-Americana', color: 'green' }),
  acesso: (from: number, to: number): Zone => ({ from, to, label: 'Acesso', color: 'blue' }),
  next: (from: number, to: number, label = 'Classificação'): Zone => ({ from, to, label, color: 'green' }),
  final: (from: number, to: number, label = 'Final'): Zone => ({ from, to, label, color: 'gold' }),
  rebaixa: (from: number, to: number): Zone => ({ from, to, label: 'Rebaixamento', color: 'red' }),
  playoffs: (from: number, to: number, label = 'Playoffs'): Zone => ({ from, to, label, color: 'orange' }),
};
