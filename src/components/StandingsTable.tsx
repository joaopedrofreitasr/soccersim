import type { Row } from '../engine/compute';
import type { Zone } from '../engine/types';
import { Badge, TeamName } from './Badge';

interface Props {
  rows: Row[];
  zones?: Zone[];
  /** Rótulo para vagas ainda não definidas (ex.: "1º Grupo A"). */
  placeholder?: (rowId: string) => string;
  compact?: boolean;
  title?: string;
  /** Grupo de cada time (exibido na classificação geral). */
  groupOf?: (id: string) => string | undefined;
}

export function zoneAt(zones: Zone[] | undefined, pos: number) {
  return zones?.find((z) => pos >= z.from && pos <= z.to);
}

export function StandingsTable({ rows, zones, placeholder, compact, title, groupOf }: Props) {
  return (
    <div className={`standings${compact ? ' compact' : ''}`}>
      {title && <h3 className="card-title">{title}</h3>}
      <table>
        <thead>
          <tr>
            <th className="pos" />
            <th className="team">Time</th>
            <th title="Pontos">P</th>
            <th title="Jogos">J</th>
            <th title="Vitórias">V</th>
            {!compact && <th className="opt" title="Empates">E</th>}
            {!compact && <th className="opt" title="Derrotas">D</th>}
            {!compact && <th className="opt" title="Gols pró">GP</th>}
            {!compact && <th className="opt" title="Gols contra">GC</th>}
            <th title="Saldo de gols">SG</th>
            {!compact && <th className="last opt" title="Últimos 5 jogos">Últimos</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const z = zoneAt(zones, i + 1);
            const ph = r.id.startsWith('?');
            return (
              <tr key={r.id} className={z ? `zone-${z.color}` : ''} title={z?.label}>
                <td className="pos">
                  <span>{i + 1}</span>
                </td>
                <td className="team">
                  <div className="team-cell">
                    <Badge id={ph ? undefined : r.id} size={20} />
                    <TeamName id={ph ? undefined : r.id} label={ph ? placeholder?.(r.id) ?? 'A definir' : r.id} />
                    {groupOf && !ph && <span className="group-tag">{groupOf(r.id)}</span>}
                  </div>
                </td>
                <td className="pts">{r.pts}</td>
                <td>{r.j}</td>
                <td>{r.v}</td>
                {!compact && <td className="opt">{r.e}</td>}
                {!compact && <td className="opt">{r.d}</td>}
                {!compact && <td className="opt">{r.gp}</td>}
                {!compact && <td className="opt">{r.gc}</td>}
                <td>{r.sg > 0 ? `+${r.sg}` : r.sg}</td>
                {!compact && (
                  <td className="last opt">
                    {r.last.slice(-5).map((x, k) => (
                      <i key={k} className={`dot dot-${x}`} title={x === 'V' ? 'Vitória' : x === 'E' ? 'Empate' : 'Derrota'} />
                    ))}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ZoneLegend({ zones }: { zones?: Zone[] }) {
  if (!zones?.length) return null;
  return (
    <div className="legend">
      {zones.map((z) => (
        <span key={`${z.label}-${z.from}`} className={`legend-item zone-${z.color}`}>
          <i />
          {z.label}
        </span>
      ))}
    </div>
  );
}
