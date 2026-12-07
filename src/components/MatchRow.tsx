import { useEffect, useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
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

  // true quando o próprio usuário apagou um dos lados (o placar some, mas o outro lado digitado fica)
  const clearedHere = useRef(false);

  // sincroniza quando o placar muda por fora (simulação, limpeza...)
  useEffect(() => {
    if (!r && clearedHere.current) {
      clearedHere.current = false;
      return;
    }
    setH(r ? String(r.h) : '');
    setA(r ? String(r.a) : '');
  }, [r?.h, r?.a, r?.hid, r?.aid]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !!(match.homeId && match.awayId);

  const commit = (hs: string, as: string) => {
    const hv = parse(hs);
    const av = parse(as);
    if (hv === undefined || av === undefined) {
      if (r) {
        clearedHere.current = true;
        onChange(match.id, undefined);
      }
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
        <ScoreInput
          label={`Gols de ${match.homeLabel}`}
          disabled={!ready}
          value={h}
          onValue={(v) => {
            setH(v);
            commit(v, a);
          }}
        />
        <span className="x">×</span>
        <ScoreInput
          label={`Gols de ${match.awayLabel}`}
          disabled={!ready}
          value={a}
          onValue={(v) => {
            setA(v);
            commit(h, v);
          }}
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

/**
 * Move o foco para o campo de placar seguinte (dir = 1) ou anterior (dir = -1) na página,
 * pulando os desabilitados. Roda no próximo ciclo para pegar campos recém-habilitados
 * (ex.: a fase seguinte do mata-mata que acabou de ser definida).
 */
function moveFocus(from: HTMLInputElement, dir: 1 | -1) {
  setTimeout(() => {
    const all = Array.from(document.querySelectorAll<HTMLInputElement>('.score input')).filter((i) => !i.disabled);
    const target = all[all.indexOf(from) + dir];
    if (target) {
      target.focus();
      target.select();
    }
  }, 0);
}

interface ScoreInputProps {
  label: string;
  value: string;
  disabled: boolean;
  onValue: (v: string) => void;
}

/**
 * Campo de gols. Digitar um número substitui o valor e já leva ao próximo campo
 * (mandante → visitante → mandante do próximo jogo). Backspace no campo vazio volta,
 * Enter avança e as setas ↑/↓ somam/subtraem um gol (útil para placares com 2 dígitos).
 */
function ScoreInput({ label, value, disabled, onValue }: ScoreInputProps) {
  const onBeforeInput = (e: SyntheticEvent<HTMLInputElement>) => {
    const data = (e as unknown as { data?: string | null }).data;
    if (!data) return; // exclusões e afins seguem para o onChange
    e.preventDefault();
    const digits = data.replace(/\D/g, '');
    if (!digits) return;
    const el = e.currentTarget;
    const replacing = el.selectionStart === 0 && el.selectionEnd === el.value.length;
    const next = (replacing ? digits : el.value + digits).slice(-2).replace(/^0(\d)/, '$1');
    onValue(next);
    moveFocus(el, 1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const cur = value === '' ? (e.key === 'ArrowUp' ? -1 : 1) : Number(value);
      onValue(String(Math.max(0, Math.min(99, cur + (e.key === 'ArrowUp' ? 1 : -1)))));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      moveFocus(el, 1);
    } else if (e.key === 'Backspace' && el.value === '') {
      e.preventDefault();
      moveFocus(el, -1);
    }
  };

  return (
    <input
      aria-label={label}
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      disabled={disabled}
      value={value}
      onBeforeInput={onBeforeInput}
      onKeyDown={onKeyDown}
      onChange={(e) => onValue(e.target.value.replace(/\D/g, '').slice(0, 2))}
      // seleciona tudo ao entrar no campo: o próximo número digitado substitui o atual
      onFocus={(e) => {
        const el = e.target;
        el.select();
        requestAnimationFrame(() => document.activeElement === el && el.select());
      }}
    />
  );
}
