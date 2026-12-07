import { describe, expect, it } from 'vitest';
import { buildSerieA, buildSerieD, serieA, serieB, serieC, serieD } from '../../data/competitions/brasileirao';
import { COMPETITION_BY_ID } from '../../data/competitions';
import { applyGroups, editableGroupPhases, groupIds, validGroupsFor } from '../../data/groups';
import { DEFAULT_PARTICIPANTS, validParticipants } from '../../data/participants';
import { TEAMS } from '../../data/teams';
import { computeCompetition } from '../compute';

describe('participantes editáveis', () => {
  const swapped = () => {
    const a = [...DEFAULT_PARTICIPANTS['serie-a']];
    const b = [...DEFAULT_PARTICIPANTS['serie-b']];
    [a[0], b[0]] = [b[0], a[0]];
    const d = [...DEFAULT_PARTICIPANTS['serie-d']];
    const c = [...DEFAULT_PARTICIPANTS['serie-c']];
    [c[5], d[10]] = [d[10], c[5]];
    return { 'serie-a': a, 'serie-b': b, 'serie-c': c, 'serie-d': d };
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
    // Série D precisa de 96 e não pode repetir clube da C
    const crossDup = swapped();
    crossDup['serie-d'][0] = crossDup['serie-c'][0];
    expect(validParticipants(crossDup)).toBe(false);
    expect(validParticipants({ ...DEFAULT_PARTICIPANTS, 'serie-d': DEFAULT_PARTICIPANTS['serie-d'].slice(6) })).toBe(false);
  });

  it('listas padrão de 2027 com os tamanhos certos', () => {
    expect(DEFAULT_PARTICIPANTS['serie-a']).toHaveLength(20);
    expect(DEFAULT_PARTICIPANTS['serie-b']).toHaveLength(20);
    expect(DEFAULT_PARTICIPANTS['serie-c']).toHaveLength(24);
    expect(DEFAULT_PARTICIPANTS['serie-d']).toHaveLength(96);
    expect(serieD.phases[0].kind === 'league' && serieD.phases[0].groups).toHaveLength(16);
    for (const c of [serieA, serieB, serieC, serieD]) expect(c.season).toBe(2027);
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

describe('edição de grupos', () => {
  it('detecta fases de grupos editáveis', () => {
    for (const id of ['libertadores', 'sul-americana', 'serie-d', 'copa-do-nordeste']) {
      expect(editableGroupPhases(COMPETITION_BY_ID[id]).length, id).toBe(1);
    }
    // os quadrangulares da Série C são formados por classificados, não por clubes fixos
    expect(editableGroupPhases(COMPETITION_BY_ID['serie-c'])).toHaveLength(0);
    expect(editableGroupPhases(COMPETITION_BY_ID['serie-a'])).toHaveLength(0);
  });

  it('aplica uma troca entre grupos e ignora grupos inválidos', () => {
    const def = COMPETITION_BY_ID.libertadores;
    const phase = editableGroupPhases(def)[0];
    const groups = groupIds(phase);
    [groups[0][0], groups[1][3]] = [groups[1][3], groups[0][0]];
    expect(validGroupsFor(phase, groups)).toBe(true);
    const edited = applyGroups(def, { [phase.id]: groups });
    const c = computeCompetition(edited, {}, { teams: TEAMS });
    expect(c.phases[0].kind === 'league' && c.phases[0].groups[0].teamIds).toContain(groups[0][0]);

    const wrong = groupIds(phase);
    wrong[0][0] = 'flamengo-que-nao-existe';
    expect(validGroupsFor(phase, wrong)).toBe(false);
    expect(applyGroups(def, { [phase.id]: wrong })).toBe(def);
  });

  it('grupos da Série D deixam de valer se os participantes mudarem', () => {
    const def = buildSerieD(DEFAULT_PARTICIPANTS['serie-d']);
    const groups = groupIds(editableGroupPhases(def)[0]);
    const other = [...DEFAULT_PARTICIPANTS['serie-d']];
    other[0] = 'oeste';
    const def2 = buildSerieD(other);
    expect(applyGroups(def2, { grupos: groups })).toBe(def2);
  });
});
