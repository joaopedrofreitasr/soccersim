import { useEffect, useState } from 'react';
import type { CMatch } from '../engine/compute';
import type { MatchResult } from '../engine/types';
import { Badge, TeamName } from './Badge';

interface Props {
  match: CMatch;
  onChange: (id: string, r: MatchResult | undefined) => void;
  /** Texto curto exibido antes do jogo (ex.: "Ida", "Grupo A"). */
  tag?: string;
}

const parse = (s: string) => (s.trim() === '' ? undefined : Math.max(0, Math.min(99, parseInt(s, 10) || 0)));

export function MatchRow({ match, onChange, tag }: Props) {
  const r = match.result;
  const [h, setH] = useState(r ? String(r.h) : '');
  const [a, setA] = useState(r ? String(r.a) : '');

  // sincroniza quando o placar muda por fora (simulação, limpeza...)
  useEffect(() => {
    setH(r ? String(r.h) : '');
    setA(r ? String(r.a) : '');
  }, [r?.h, r?.a, r?.hid, r?.aid]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !!(match.homeId && match.awayId);

  const commit = (hs: string, as: string) => {
    const hv = parse(hs);
    const av = parse(as);
    if (hv === undefined || av === undefined) {
      if (r) onChange(match.id, undefined);
      return;
    }
    if (r && r.h === hv && r.a === av && !r.sim) return;
    onChange(match.id, { h: hv, a: av, hid: match.homeId!, aid: match.awayId!, pen: r?.pen });
  };

  const setPen = (pen: 'home' | 'away') => r && onChange(match.id, { ...r, pen, sim: false });

  const showPen = !!match.penaltiesRelevant;

  const outcome = (side: 'h' | 'a') => {
    if (!r) return '';
    const mine = side === 'h' ? r.h : r.a;
    const other = side === 'h' ? r.a : r.h;
    return mine > other ? 'win' : mine < other ? 'loss' : '';
  };

  return (
    <div className={`match${r?.sim ? ' sim' : ''}${ready ? '' : ' pending'}`}>
      {tag && <span className="match-tag">{tag}</span>}
      <div className={`side home ${outcome('h')}`}>
        <TeamName id={match.homeId} label={match.homeLabel} />
        <Badge id={match.homeId} />
      </div>
      <div className="score">
        <input
          aria-label={`Gols de ${match.homeLabel}`}
          inputMode="numeric"
          disabled={!ready}
          value={h}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 2);
            setH(v);
            commit(v, a);
          }}
          onFocus={(e) => e.target.select()}
        />
        <span className="x">×</span>
        <input
          aria-label={`Gols de ${match.awayLabel}`}
          inputMode="numeric"
          disabled={!ready}
          value={a}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, '').slice(0, 2);
            setA(v);
            commit(h, v);
          }}
          onFocus={(e) => e.target.select()}
        />
      </div>
      <div className={`side away ${outcome('a')}`}>
        <Badge id={match.awayId} />
        <TeamName id={match.awayId} label={match.awayLabel} />
      </div>
      {showPen && r && (
        <div className={`penalties${match.needsPenalties ? ' needed' : ''}`}>
          <span>Pênaltis:</span>
          <button className={r.pen === 'home' ? 'on' : ''} onClick={() => setPen('home')}>
            <TeamName id={match.homeId} label={match.homeLabel} short />
          </button>
          <button className={r.pen === 'away' ? 'on' : ''} onClick={() => setPen('away')}>
            <TeamName id={match.awayId} label={match.awayLabel} short />
          </button>
        </div>
      )}
    </div>
  );
}
