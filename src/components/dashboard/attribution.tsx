import { CHANNEL_LABELS } from '@/domain/pipeline'
import { LEAD_SOURCE_LABELS } from '@/domain/labels'
import { formatPercent } from '@/lib/format'
import type { DashboardView } from '@/lib/dashboard-view'

const TABLE = 'w-full text-left text-sm'
const TH = 'px-3 py-2 font-medium'
const NUM = 'whitespace-nowrap px-3 py-2 text-right tabular-nums'

export function Attribution({ sources, channels }: Pick<DashboardView['funnel'], 'sources' | 'channels'>) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className={TABLE}>
          <caption className="px-3 pt-3 text-left text-sm font-medium">Por fuente</caption>
          <thead className="text-[13px] text-ink-soft">
            <tr>
              <th scope="col" className={TH}>Fuente</th>
              <th scope="col" className={`${TH} text-right`}>Vacantes</th>
              <th scope="col" className={`${TH} text-right`}>Postuladas</th>
              <th scope="col" className={`${TH} text-right`}>Screening</th>
              <th scope="col" className={`${TH} text-right`}>Tasa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {sources.length === 0 ? (
              <tr><td colSpan={5} className="px-3 py-3 text-ink-soft">Sin vacantes en este período.</td></tr>
            ) : sources.map((s) => (
              <tr key={s.source}>
                <th scope="row" className="px-3 py-2 font-normal">{LEAD_SOURCE_LABELS[s.source] ?? s.source}</th>
                <td className={NUM}>{s.leads}</td>
                <td className={NUM}>{s.applied}</td>
                <td className={NUM}>{s.screening}</td>
                <td className={NUM}>{formatPercent(s.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className={TABLE}>
          <caption className="px-3 pt-3 text-left text-sm font-medium">Por canal de postulación</caption>
          <thead className="text-[13px] text-ink-soft">
            <tr>
              <th scope="col" className={TH}>Canal</th>
              <th scope="col" className={`${TH} text-right`}>Postulaciones</th>
              <th scope="col" className={`${TH} text-right`}>Respuestas</th>
              <th scope="col" className={`${TH} text-right`}>Tasa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {channels.map((c) => (
              <tr key={c.channel}>
                <th scope="row" className="px-3 py-2 font-normal">{CHANNEL_LABELS[c.channel]}</th>
                <td className={NUM}>{c.applications}</td>
                <td className={NUM}>{c.responses}</td>
                <td className={NUM}>{formatPercent(c.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
