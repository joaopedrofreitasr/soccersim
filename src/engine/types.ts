/**
 * Tipos centrais do motor de simulação.
 *
 * Um campeonato (CompetitionDef) é uma sequência de fases. Cada fase é:
 *  - "league": pontos corridos (um ou vários grupos), turno único ou ida e volta;
 *  - "knockout": mata-mata (rodadas com confrontos de jogo único ou ida e volta).
 *
 * Os participantes de uma fase podem ser times fixos ou "referências" (TeamRef)
 * que são resolvidas a partir do resultado de fases anteriores — ex.: "1º do Grupo A",
 * "vencedor do confronto QF1", "melhor 3º colocado" etc.
 */

export type UF =
  | 'AC' | 'AL' | 'AP' | 'AM' | 'BA' | 'CE' | 'DF' | 'ES' | 'GO' | 'MA' | 'MT' | 'MS' | 'MG'
  | 'PA' | 'PB' | 'PR' | 'PE' | 'PI' | 'RJ' | 'RN' | 'RS' | 'RO' | 'RR' | 'SC' | 'SP' | 'SE' | 'TO';

export interface Team {
  id: string;
  name: string;
  /** Sigla de 3 letras usada no escudo genérico. */
  short: string;
  /** UF para clubes brasileiros ou código do país (ex.: "ARG") para estrangeiros. */
  region: string;
  /** Força relativa (≈30 a 95). Usada apenas para simular placares. */
  strength: number;
  /** Cores para o escudo genérico. */
  colors?: [string, string];
}

export type TeamRef =
  /** Time fixo. */
  | { team: string }
  /** Posição `pos` (1-based) do grupo `group` (0-based) da fase `phase`. */
  | { phase: string; group: number; pos: number }
  /** Posição `overall` na classificação geral (todos os grupos juntos) da fase. */
  | { phase: string; overall: number }
  /** O `rank`-ésimo melhor entre os times que terminaram na posição `bestOf` de seus grupos. */
  | { phase: string; bestOf: number; rank: number }
  /** Vencedor (ou perdedor) de um confronto de mata-mata. */
  | { tie: string; loser?: boolean }
  /** Referência resolvida em outro campeonato (ex.: 3º da Libertadores indo à Sul-Americana). */
  | { comp: string; ref: TeamRef };

export type ZoneColor = 'blue' | 'green' | 'teal' | 'orange' | 'red' | 'gold' | 'purple' | 'gray';

export interface Zone {
  from: number;
  to: number;
  label: string;
  color: ZoneColor;
}

export interface GroupDef {
  name: string;
  teams: TeamRef[];
}

export interface LeaguePhaseDef {
  kind: 'league';
  id: string;
  name: string;
  groups: GroupDef[];
  /** 1 = turno único, 2 = ida e volta. */
  legs: 1 | 2;
  /**
   * Ordem das rodadas do turno: `roundOrder[r]` é a posição (0-based) em que a rodada original `r` é jogada.
   * O returno repete a mesma ordem. Os IDs das partidas continuam os da rodada original, então os placares
   * já digitados valem em qualquer ordem.
   */
  roundOrder?: number[];
  /**
   * roundRobin: todos contra todos dentro do grupo; crossGroups: cada time enfrenta os dos outros grupos;
   * pots4: grupo único de 16 em 4 potes de 4 (ordem da lista), cada time enfrenta 2 de cada pote (8 rodadas).
   */
  fixtures?: 'roundRobin' | 'crossGroups' | 'pots4';
  /** Zonas de classificação, aplicadas às posições dentro de cada grupo. */
  zones?: Zone[];
  /** Zonas aplicadas à classificação geral (quando relevante, ex.: rebaixamento geral). */
  overallZones?: Zone[];
  /** Exibir a classificação geral (todos os grupos) como tabela adicional. */
  showOverall?: boolean;
}

export interface TieDef {
  id: string;
  /** Mandante do jogo único ou do jogo de ida. */
  home: TeamRef;
  /** Visitante do jogo único ou mandante do jogo de volta. */
  away: TeamRef;
  legs: 1 | 2;
  /** Em caso de empate (no placar ou no agregado), quem avança sem pênaltis. */
  drawWinner?: 'home' | 'away';
  /** Jogo em campo neutro (sem vantagem de mando na simulação). */
  neutral?: boolean;
}

export interface KnockoutRoundDef {
  id: string;
  name: string;
  ties: TieDef[];
}

export interface KnockoutPhaseDef {
  kind: 'knockout';
  id: string;
  name: string;
  rounds: KnockoutRoundDef[];
}

export type PhaseDef = LeaguePhaseDef | KnockoutPhaseDef;

export type Category = 'nacional' | 'copa' | 'continental' | 'regional' | 'estadual';

export interface CompetitionDef {
  id: string;
  name: string;
  shortName: string;
  category: Category;
  season: number;
  /** UF, para estaduais. */
  uf?: UF;
  description: string;
  phases: PhaseDef[];
  /** Quem é o campeão (normalmente o vencedor da final). */
  champion: TeamRef;
  /** Observações sobre simplificações/participantes exibidas na página. */
  notes?: string[];
}

/** Resultado preenchido (pelo usuário ou pela simulação) para uma partida. */
export interface MatchResult {
  h: number;
  a: number;
  /** Vencedor nos pênaltis (apenas no último jogo de um confronto empatado). */
  pen?: 'home' | 'away';
  /** IDs dos times no momento em que o placar foi definido (para invalidar placares obsoletos). */
  hid: string;
  aid: string;
  /** true quando o placar foi gerado pela simulação. */
  sim?: boolean;
}

export type ResultsMap = Record<string, MatchResult>;
