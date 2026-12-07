import { describe, expect, it } from 'vitest';
import { buildSerieA } from '../../data/competitions/brasileirao';
import { DEFAULT_PARTICIPANTS, validParticipants } from '../../data/participants';
import { TEAMS } from '../../data/teams';
import { computeCompetition } from '../compute';

describe('participantes editáveis', () => {
  const swapped = () => {
    const a = [...DEFAULT_PARTICIPANTS['serie-a']];
    const b = [...DEFAULT_PARTICIPANTS['serie-b']];
    [a[0], b[0]] = [b[0], a[0]];
    return { 'serie-a': a, 'serie-b': b };
  };

  it('aceita uma troca entre as séries', () => {
    expect(validParticipants(DEFAULT_PARTICIPANTS)).toBe(true);
    expect(validParticipants(swapped())).toBe(true);
  });

  it('rejeita repetição, tamanho errado e clubes inexistentes', () => {
    const dup = swapped();
    dup['serie-b'][0] = dup['serie-a'][0];
    expect(validParticipants(dup)).toBe(false);
    expect(validParticipants({ ...DEFAULT_PARTICIPANTS, 'serie-a': DEFAULT_PARTICIPANTS['serie-a'].slice(1) })).toBe(false);
    const ghost = swapped();
    ghost['serie-a'][3] = 'clube-que-nao-existe';
    expect(validParticipants(ghost)).toBe(false);
  });

  it('a Série A reconstruída usa os novos clubes e invalida placares antigos do clube trocado', () => {
    const p = swapped();
    const def = buildSerieA(p['serie-a']);
    const out = DEFAULT_PARTICIPANTS['serie-a'][0];
    const inn = p['serie-a'][0];
    const c = computeCompetition(def, {}, { teams: TEAMS });
    const ids = c.phases[0].kind === 'league' ? c.phases[0].groups[0].teamIds : [];
    expect(ids).toContain(inn);
    expect(ids).not.toContain(out);
    // placar gravado com o clube antigo na mesma vaga deixa de valer
    const m = c.phases[0].kind === 'league' ? c.phases[0].matches.find((x) => x.homeId === inn)! : undefined!;
    const stale = { [m.id]: { h: 1, a: 0, hid: out, aid: m.awayId! } };
    const c2 = computeCompetition(def, stale, { teams: TEAMS });
    expect(c2.phases[0].kind === 'league' && c2.phases[0].matches.find((x) => x.id === m.id)?.result).toBeUndefined();
  });
});
