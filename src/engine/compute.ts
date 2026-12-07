import { generateLeagueFixtures, type FixtureSlot } from './fixtures';
import { simulatePenalties, simulateScore, type Rng } from './random';
import type {
  CompetitionDef, KnockoutPhaseDef, KnockoutRoundDef, LeaguePhaseDef, MatchResult, ResultsMap, Team, TeamRef, TieDef,
} from './types';

export interface Row {
  id: string;
  pts: number;
  j: number;
  v: number;
  e: number;
  d: number;
  gp: number;
  gc: number;
  sg: number;
  /** Últimos resultados, do mais antigo ao mais recente. */
  last: ('V' | 'E' | 'D')[];
}

export interface CMatch {
  id: string;
  round: number;
  homeId?: string;
  awayId?: string;
  homeLabel: string;
  awayLabel: string;
  /** Placar válido (cujos times batem com os atuais). */
  result?: MatchResult;
  neutral?: boolean;
  /** Fase de liga: índices dos grupos do mandante e do visitante. */
  group?: number;
  awayGroup?: number;
  /** Para mata-mata: confronto ao qual pertence e se é o jogo decisivo (que pode ter pênaltis). */
  tieId?: string;
  leg?: 1 | 2;
  decisive?: boolean;
  /** O confronto está empatado no agregado e será decidido nos pênaltis neste jogo. */
  penaltiesRelevant?: boolean;
  /** ...e o vencedor dos pênaltis ainda não foi definido. */
  needsPenalties?: boolean;
}

export interface CGroup {
  name: string;
  teamIds: (string | undefined)[];
  labels: string[];
  rows: Row[];
  complete: boolean;
}

export interface CLeague {
  kind: 'league';
  def: LeaguePhaseDef;
  groups: CGroup[];
  matches: CMatch[];
  rounds: number;
  complete: boolean;
  overall: Row[];
  /** Grupo de cada time (para a classificação geral). */
  groupOf: Record<string, number>;
}

export interface CTie {
  def: TieDef;
  label: string;
  homeId?: string;
  awayId?: string;
  homeLabel: string;
  awayLabel: string;
  matches: CMatch[];
  aggHome: number;
  aggAway: number;
  winnerId?: string;
  loserId?: string;
  decidedBy?: 'score' | 'draw' | 'penalties';
}

export interface CRound {
  def: KnockoutRoundDef;
  ties: CTie[];
}

export interface CKnockout {
  kind: 'knockout';
  def: KnockoutPhaseDef;
  rounds: CRound[];
  complete: boolean;
}

export type CPhase = CLeague | CKnockout;

export interface CCompetition {
  def: CompetitionDef;
  phases: CPhase[];
  championId?: string;
  championLabel: string;
  /** Placares gerados pela simulação nesta execução (apenas quando `rng` é passado). */
  generated: ResultsMap;
}

export interface ComputeOptions {
  teams: Record<string, Team>;
  /** Quando presente, partidas sem placar são simuladas. */
  rng?: Rng;
  /** Restringe a simulação às partidas cujo ID passa no filtro. */
  simulateOnly?: (matchId: string) => boolean;
  /** Acesso a outros campeonatos já calculados (para referências entre campeonatos). */
  external?: (compId: string) => CCompetition | undefined;
}

export function compareRows(a: Row, b: Row): number {
  return b.pts - a.pts || b.v - a.v || b.sg - a.sg || b.gp - a.gp || 0;
}

const emptyRow = (id: string): Row => ({ id, pts: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, last: [] });

function applyResult(row: Row, gf: number, ga: number) {
  row.j++;
  row.gp += gf;
  row.gc += ga;
  row.sg = row.gp - row.gc;
  if (gf > ga) {
    row.v++;
    row.pts += 3;
    row.last.push('V');
  } else if (gf === ga) {
    row.e++;
    row.pts += 1;
    row.last.push('E');
  } else {
    row.d++;
    row.last.push('D');
  }
}

const ordinal = (n: number) => `${n}º`;

const fixtureCache = new WeakMap<LeaguePhaseDef, FixtureSlot[]>();
function fixturesOf(def: LeaguePhaseDef) {
  let f = fixtureCache.get(def);
  if (!f) {
    f = generateLeagueFixtures(def);
    fixtureCache.set(def, f);
  }
  return f;
}

export function computeCompetition(def: CompetitionDef, results: ResultsMap, opts: ComputeOptions): CCompetition {
  const phases: CPhase[] = [];
  const phaseById = new Map<string, CPhase>();
  const tieById = new Map<string, CTie>();
  const tieLabels = new Map<string, string>();
  const generated: ResultsMap = {};

  for (const p of def.phases) {
    if (p.kind === 'knockout') {
      for (const r of p.rounds) {
        r.ties.forEach((t, i) => tieLabels.set(t.id, r.ties.length > 1 ? `${r.name} ${i + 1}` : r.name));
      }
    }
  }

  const strength = (id?: string) => (id && opts.teams[id]?.strength) || 50;

  const phaseName = (id: string) => def.phases.find((p) => p.id === id);

  function resolve(ref: TeamRef): { id?: string; label: string } {
    if ('team' in ref) return { id: ref.team, label: opts.teams[ref.team]?.name ?? ref.team };
    if ('comp' in ref) {
      const ext = opts.external?.(ref.comp);
      if (!ext) return { label: '?' };
      const r = resolveIn(ext, ref.ref);
      return { id: r.id, label: `${r.label} (${ext.def.shortName})` };
    }
    if ('tie' in ref) {
      const tie = tieById.get(ref.tie);
      const label = `${ref.loser ? 'Perd.' : 'Venc.'} ${tieLabels.get(ref.tie) ?? ref.tie}`;
      return { id: ref.loser ? tie?.loserId : tie?.winnerId, label };
    }
    const ph = phaseById.get(ref.phase);
    const pdef = phaseName(ref.phase);
    const groupName = (g: number) =>
      pdef && pdef.kind === 'league' && pdef.groups.length > 1 ? ` ${pdef.groups[g]?.name ?? ''}` : '';
    if ('group' in ref) {
      const label = `${ordinal(ref.pos)}${groupName(ref.group)}`;
      if (!ph || ph.kind !== 'league') return { label };
      const g = ph.groups[ref.group];
      return { id: g?.complete ? g.rows[ref.pos - 1]?.id : undefined, label };
    }
    if ('overall' in ref) {
      const label = `${ordinal(ref.overall)} geral`;
      if (!ph || ph.kind !== 'league') return { label };
      return { id: ph.complete ? ph.overall[ref.overall - 1]?.id : undefined, label };
    }
    // bestOf
    const label = `${ordinal(ref.rank)} melhor ${ordinal(ref.bestOf)}`;
    if (!ph || ph.kind !== 'league' || !ph.complete) return { label };
    const rows = ph.groups.map((g) => g.rows[ref.bestOf - 1]).filter(Boolean).sort(compareRows);
    return { id: rows[ref.rank - 1]?.id, label };
  }

  function validResult(id: string, homeId?: string, awayId?: string): MatchResult | undefined {
    if (!homeId || !awayId) return undefined;
    const r = results[id];
    if (r && r.hid === homeId && r.aid === awayId) return r;
    return undefined;
  }

  function maybeSimulate(m: CMatch, needPenIfDraw: () => boolean) {
    if (!opts.rng || !m.homeId || !m.awayId) return;
    if (opts.simulateOnly && !opts.simulateOnly(m.id)) return;
    if (m.result) {
      // placar existe mas falta definir pênaltis
      if (m.decisive && !m.result.pen && needPenIfDraw()) {
        const pen = simulatePenalties(strength(m.homeId), strength(m.awayId), opts.rng);
        m.result = { ...m.result, pen };
        generated[m.id] = m.result;
      }
      return;
    }
    const [h, a] = simulateScore(strength(m.homeId), strength(m.awayId), opts.rng, m.neutral);
    m.result = { h, a, hid: m.homeId, aid: m.awayId, sim: true };
    if (m.decisive && needPenIfDraw()) {
      m.result.pen = simulatePenalties(strength(m.homeId), strength(m.awayId), opts.rng);
    }
    generated[m.id] = m.result;
  }

  for (const p of def.phases) {
    if (p.kind === 'league') {
      const slots = p.groups.map((g) => g.teams.map(resolve));
      const fixtures = fixturesOf(p);
      const rowsById = new Map<string, Row>();
      const groupOf: Record<string, number> = {};
      slots.forEach((g, gi) =>
        g.forEach((s) => {
          if (s.id) {
            rowsById.set(s.id, emptyRow(s.id));
            groupOf[s.id] = gi;
          }
        }),
      );
      const matches: CMatch[] = [];
      for (const f of fixtures) {
        const h = slots[f.home[0]][f.home[1]];
        const a = slots[f.away[0]][f.away[1]];
        const m: CMatch = {
          id: f.id,
          round: f.round,
          group: f.home[0],
          awayGroup: f.away[0],
          homeId: h.id,
          awayId: a.id,
          homeLabel: h.label,
          awayLabel: a.label,
          result: validResult(f.id, h.id, a.id),
        };
        maybeSimulate(m, () => false);
        if (m.result && h.id && a.id) {
          applyResult(rowsById.get(h.id)!, m.result.h, m.result.a);
          applyResult(rowsById.get(a.id)!, m.result.a, m.result.h);
        }
        matches.push(m);
      }
      const groups = p.groups.map((g, gi) => {
        const ids = slots[gi].map((s) => s.id);
        const rows = ids.map((id, i) => (id ? rowsById.get(id)! : { ...emptyRow(`?${gi}-${i}`) }));
        rows.sort(compareRows);
        const complete =
          ids.every(Boolean) &&
          matches.every((m) => m.result || (groupOf[m.homeId!] !== gi && groupOf[m.awayId!] !== gi));
        return { name: g.name, teamIds: ids, labels: slots[gi].map((s) => s.label), rows, complete };
      });
      const allComplete = groups.every((g) => g.complete) && matches.every((m) => m.result);
      const overall = groups.flatMap((g) => g.rows).filter((r) => !r.id.startsWith('?')).sort(compareRows);
      const cl: CLeague = {
        kind: 'league',
        def: p,
        groups,
        matches,
        rounds: fixtures.reduce((mx, f) => Math.max(mx, f.round), 0),
        complete: allComplete,
        overall,
        groupOf,
      };
      phases.push(cl);
      phaseById.set(p.id, cl);
    } else {
      const rounds: CRound[] = [];
      for (const r of p.rounds) {
        const ties: CTie[] = [];
        for (const t of r.ties) {
          const h = resolve(t.home);
          const a = resolve(t.away);
          const tie: CTie = {
            def: t,
            label: tieLabels.get(t.id) ?? t.id,
            homeId: h.id,
            awayId: a.id,
            homeLabel: h.label,
            awayLabel: a.label,
            matches: [],
            aggHome: 0,
            aggAway: 0,
          };
          const legIds = t.legs === 2 ? [`${t.id}-ida`, `${t.id}-volta`] : [t.id];
          legIds.forEach((mid, i) => {
            const leg2 = i === 1;
            const homeId = leg2 ? a.id : h.id;
            const awayId = leg2 ? h.id : a.id;
            const m: CMatch = {
              id: mid,
              round: i + 1,
              homeId,
              awayId,
              homeLabel: leg2 ? a.label : h.label,
              awayLabel: leg2 ? h.label : a.label,
              result: validResult(mid, homeId, awayId),
              neutral: t.neutral,
              tieId: t.id,
              leg: t.legs === 2 ? ((i + 1) as 1 | 2) : undefined,
              decisive: i === legIds.length - 1,
            };
            const needPen = () => {
              if (t.drawWinner || !m.result) return false;
              // agregado do ponto de vista do mandante do confronto (h)
              let ah = tie.aggHome;
              let aa = tie.aggAway;
              if (leg2) {
                ah += m.result.a;
                aa += m.result.h;
              } else {
                ah += m.result.h;
                aa += m.result.a;
              }
              return ah === aa;
            };
            maybeSimulate(m, needPen);
            if (m.result) {
              if (leg2) {
                tie.aggHome += m.result.a;
                tie.aggAway += m.result.h;
              } else {
                tie.aggHome += m.result.h;
                tie.aggAway += m.result.a;
              }
            }
            tie.matches.push(m);
          });
          if (h.id && a.id && tie.matches.every((m) => m.result)) {
            const last = tie.matches[tie.matches.length - 1];
            if (tie.aggHome !== tie.aggAway) {
              tie.winnerId = tie.aggHome > tie.aggAway ? h.id : a.id;
              tie.decidedBy = 'score';
            } else if (t.drawWinner) {
              tie.winnerId = t.drawWinner === 'home' ? h.id : a.id;
              tie.decidedBy = 'draw';
            } else {
              last.penaltiesRelevant = true;
              if (last.result?.pen) {
                // `pen` é relativo ao mandante do último jogo
                tie.winnerId = last.result.pen === 'home' ? last.homeId : last.awayId;
                tie.decidedBy = 'penalties';
              } else {
                last.needsPenalties = true;
              }
            }
            if (tie.winnerId) tie.loserId = tie.winnerId === h.id ? a.id : h.id;
          }
          tieById.set(t.id, tie);
          ties.push(tie);
        }
        rounds.push({ def: r, ties });
      }
      const ck: CKnockout = {
        kind: 'knockout',
        def: p,
        rounds,
        complete: rounds.every((r) => r.ties.every((t) => t.winnerId)),
      };
      phases.push(ck);
      phaseById.set(p.id, ck);
    }
  }

  const champ = resolve(def.champion);
  return { def, phases, championId: champ.id, championLabel: champ.label, generated };
}

/** Resolve uma referência dentro de um campeonato já calculado (usado para refs entre campeonatos). */
export function resolveIn(comp: CCompetition, ref: TeamRef): { id?: string; label: string } {
  if ('team' in ref) return { id: ref.team, label: ref.team };
  if ('tie' in ref) {
    for (const p of comp.phases) {
      if (p.kind !== 'knockout') continue;
      for (const r of p.rounds) {
        const t = r.ties.find((x) => x.def.id === ref.tie);
        if (t) return { id: ref.loser ? t.loserId : t.winnerId, label: `${ref.loser ? 'Perd.' : 'Venc.'} ${t.label}` };
      }
    }
    return { label: '?' };
  }
  if ('comp' in ref) return { label: '?' };
  const ph = comp.phases.find((p) => p.def.id === ref.phase);
  if (!ph || ph.kind !== 'league') return { label: '?' };
  if ('group' in ref) {
    const g = ph.groups[ref.group];
    const gname = ph.groups.length > 1 ? ` ${g?.name ?? ''}` : '';
    return { id: g?.complete ? g.rows[ref.pos - 1]?.id : undefined, label: `${ordinal(ref.pos)}${gname}` };
  }
  if ('overall' in ref) return { id: ph.complete ? ph.overall[ref.overall - 1]?.id : undefined, label: `${ordinal(ref.overall)} geral` };
  const rows = ph.groups.map((g) => g.rows[ref.bestOf - 1]).filter(Boolean).sort(compareRows);
  return { id: ph.complete ? rows[ref.rank - 1]?.id : undefined, label: `${ordinal(ref.rank)} melhor ${ordinal(ref.bestOf)}` };
}
