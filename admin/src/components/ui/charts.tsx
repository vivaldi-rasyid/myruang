import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { CHART } from './chart-frame'

export const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

const axis = { fontSize: 12, fill: CHART.axis }

/** Garis tren per hari. `data` = [{ label, value }]. */
export function TrendLine({ data, name }: { data: { label: string; value: number }[]; name: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="label" tick={axis} tickLine={false} interval="preserveStartEnd" />
        <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip />
        <Line type="monotone" dataKey="value" name={name} stroke={CHART.brand} strokeWidth={2.5} dot={{ r: 3 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

/** Batang horizontal (label panjang, mis. nama ruangan). */
export function HBar({ data, name }: { data: { label: string; value: number }[]; name: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
        <CartesianGrid stroke={CHART.grid} horizontal={false} />
        <XAxis type="number" tick={axis} tickLine={false} axisLine={false} allowDecimals />
        <YAxis type="category" dataKey="label" width={96} tick={axis} tickLine={false} interval={0} />
        <Tooltip />
        <Bar dataKey="value" name={name} fill={CHART.brand} radius={[0, 4, 4, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
