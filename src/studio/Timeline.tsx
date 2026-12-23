import { useMemo } from 'react';
import { useStore } from '../state/store';
import { fmtMinutes, solarPosition, sunriseSunset } from '../engine/solar';
import { DATE_PRESETS } from '../engine/scene';
import { useT } from '../i18n';

const SEASONS = ['term-hot', 'summer', 'winter'] as const;

const T0 = 5 * 60, T1 = 19 * 60;

/** "Living sunlight": the sun's altitude through the day, the activity schedule and the analysis window on one scrubbable strip. */
export default function Timeline() {
  const t = useT();
  const sc = useStore((s) => s.scenario);
  const time = useStore((s) => s.time);
  const setTime = useStore((s) => s.setTime);
  const playing = useStore((s) => s.playing);
  const setPlaying = useStore((s) => s.setPlaying);
  const W = 1000, H = 92, top = 8, curveH = 44;

  const { path, area, rise, set } = useMemo(() => {
    const pts: [number, number][] = [];
    for (let m = T0; m <= T1; m += 5) {
      const a = solarPosition(sc.location, sc.analysis.date, m).altitudeDeg;
      pts.push([((m - T0) / (T1 - T0)) * W, top + curveH - (Math.max(-6, a) / 90) * curveH]);
    }
    const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');
    const rs = sunriseSunset(sc.location, sc.analysis.date);
    return { path: d, area: `${d}L${W},${top + curveH}L0,${top + curveH}Z`, rise: rs.sunrise, set: rs.sunset };
  }, [sc.location, sc.analysis.date]);

  const x = (m: number) => ((m - T0) / (T1 - T0)) * W;
  const cur = solarPosition(sc.location, sc.analysis.date, time);
  const weighted = sc.zones.filter((z) => z.priority > 0);
  const patchAnalysis = useStore((s) => s.patchAnalysis);
  // schedule-derived moments: one button per distinct activity window label
  const moments = useMemo(() => {
    const seen = new Map<string, number>();
    for (const z of weighted)
      for (const w of z.schedule) {
        const key = w.label ?? z.name;
        if (!seen.has(key)) seen.set(key, Math.round((w.start + w.end) / 2 / 5) * 5);
      }
    return [...seen.entries()].filter(([k]) => !/^(arrival|transition|dismissal)$/i.test(k)).sort((a, b) => a[1] - b[1]).slice(0, 4);
  }, [weighted]);
  const noon = useMemo(() => {
    let best = 720, alt = -90;
    for (let m = 600; m <= 840; m += 2) {
      const a = solarPosition(sc.location, sc.analysis.date, m).altitudeDeg;
      if (a > alt) { alt = a; best = m; }
    }
    return best;
  }, [sc.location, sc.analysis.date]);
  const rowH = 5;

  return (
    <div className="timeline" dir="ltr">
      <button className="play" onClick={() => setPlaying(!playing)} aria-label={t(playing ? 'Pause solar animation' : 'Play solar animation')}>
        {playing ? (
          <svg width="14" height="14" viewBox="0 0 14 14"><rect x="2" y="1" width="3.5" height="12" fill="currentColor" /><rect x="8.5" y="1" width="3.5" height="12" fill="currentColor" /></svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 1 L13 7 L2 13 Z" fill="currentColor" /></svg>
        )}
      </button>
      <div className="strip">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <rect x={x(sc.analysis.startMin)} y={0} width={x(sc.analysis.endMin) - x(sc.analysis.startMin)} height={H} fill="rgba(82,109,99,0.07)" />
          <line x1={0} x2={W} y1={top + curveH} y2={top + curveH} stroke="rgba(36,43,41,.35)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          <path d={area} fill="rgba(194,139,67,0.16)" />
          <path d={path} fill="none" stroke="#c28b43" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          {weighted.map((z, i) =>
            z.schedule.map((w, k) => (
              <rect key={`${z.id}${k}`} x={x(w.start)} y={top + curveH + 6 + i * (rowH + 2)} width={Math.max(2, x(w.end) - x(w.start))} height={rowH} fill={z.color}>
                <title>{`${t.l(z.name)}: ${w.label ? t.l(w.label) : ''} ${fmtMinutes(w.start)}–${fmtMinutes(w.end)}`}</title>
              </rect>
            )),
          )}
          {Array.from({ length: 15 }, (_, i) => T0 + i * 60).map((m) => (
            <line key={m} x1={x(m)} x2={x(m)} y1={top + curveH} y2={top + curveH + 3} stroke="rgba(36,43,41,.4)" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1={x(time)} x2={x(time)} y1={0} y2={H} stroke="#242b29" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="ticks">
          {Array.from({ length: 8 }, (_, i) => T0 + i * 120).map((m) => (
            <span key={m} style={{ left: `${(x(m) / W) * 100}%` }}>{fmtMinutes(m)}</span>
          ))}
        </div>
        <input
          type="range"
          className="scrub"
          min={T0}
          max={T1}
          step={5}
          value={Math.min(T1, Math.max(T0, time))}
          onChange={(e) => setTime(+e.target.value)}
          aria-label={t('Local time of day')}
          aria-valuetext={t('{t}, sun altitude {a} degrees', { t: fmtMinutes(time), a: cur.altitudeDeg.toFixed(1) })}
        />
      </div>
      <div className="readout num">
        <b>{fmtMinutes(time)}</b>
        <span><bdi>{t('alt')}</bdi> {cur.altitudeDeg.toFixed(1)}°</span>
        <span><bdi>{t('az')}</bdi> {cur.azimuthDeg.toFixed(1)}°</span>
        <span className="muted">{rise !== null && set !== null ? `↑${fmtMinutes(rise)} ↓${fmtMinutes(set)}` : t('no sunrise')}</span>
      </div>
      <div className="moments" role="group" aria-label={t('Jump to a moment')}>
        <span className="lab">{t('moments')}</span>
        {moments.map(([label, m]) => (
          <button key={label} onClick={() => { setPlaying(false); setTime(m); }} aria-pressed={time === m} title={`${t.l(label)} · ${fmtMinutes(m)}`}>
            {t.l(label)} <span className="num muted">{fmtMinutes(m)}</span>
          </button>
        ))}
        <button onClick={() => { setPlaying(false); setTime(noon); }} aria-pressed={time === noon}>{t('Solar noon')} <span className="num muted">{fmtMinutes(noon)}</span></button>
        <span className="gap" />
        <span className="lab">{t('season')}</span>
        {SEASONS.map((id) => {
          const d = DATE_PRESETS.find((x) => x.id === id)!;
          return (
            <button key={id} onClick={() => patchAnalysis({ date: d.date })} aria-pressed={sc.analysis.date === d.date} title={t(d.note)}>
              {t(d.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
