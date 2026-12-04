import type { ChartOptions } from 'chart.js'
import type { Theme } from '../../theme/theme'

export type DashboardChartPalette = {
  grid: string
  ticks: string
  tooltipBg: string
  tooltipBorder: string
  tooltipTitle: string
  tooltipBody: string
  jobsLine: string
  jobsFill: string
  candidatesLine: string
  candidatesFill: string
  pipelineBars: readonly string[]
  legendJobs: string
  legendCandidates: string
}

const palettes: Record<Theme, DashboardChartPalette> = {
  dark: {
    grid: 'rgba(247, 246, 243, 0.06)',
    ticks: '#6d7c94',
    tooltipBg: 'rgba(4, 25, 63, 0.96)',
    tooltipBorder: 'rgba(247, 246, 243, 0.18)',
    tooltipTitle: '#f7f6f3',
    tooltipBody: '#b9bfc9',
    jobsLine: '#48E8FB',
    jobsFill: 'rgba(72, 232, 251, 0.22)',
    candidatesLine: '#1A6DFF',
    candidatesFill: 'rgba(26, 109, 255, 0.2)',
    pipelineBars: [
      'rgba(72, 232, 251, 0.85)',
      'rgba(26, 109, 255, 0.75)',
      'rgba(167, 139, 250, 0.8)',
      'rgba(72, 232, 251, 0.55)',
      'rgba(26, 109, 255, 0.5)',
      'rgba(251, 191, 36, 0.8)',
      'rgba(52, 211, 153, 0.8)',
      'rgba(125, 211, 252, 0.85)',
    ],
    legendJobs: '#48E8FB',
    legendCandidates: '#1A6DFF',
  },
  light: {
    grid: 'rgba(16, 48, 110, 0.08)',
    ticks: '#6c6a63',
    tooltipBg: '#ffffff',
    tooltipBorder: '#d9d6ce',
    tooltipTitle: '#10306e',
    tooltipBody: '#4b5160',
    jobsLine: '#1A6DFF',
    jobsFill: 'rgba(26, 109, 255, 0.12)',
    candidatesLine: '#10306E',
    candidatesFill: 'rgba(16, 48, 110, 0.1)',
    pipelineBars: [
      'rgba(26, 109, 255, 0.72)',
      'rgba(16, 48, 110, 0.62)',
      'rgba(124, 58, 237, 0.62)',
      'rgba(26, 109, 255, 0.48)',
      'rgba(16, 48, 110, 0.4)',
      'rgba(217, 119, 6, 0.72)',
      'rgba(5, 150, 105, 0.72)',
      'rgba(2, 132, 199, 0.72)',
    ],
    legendJobs: '#1A6DFF',
    legendCandidates: '#10306E',
  },
}

export function getDashboardChartPalette(theme: Theme): DashboardChartPalette {
  return palettes[theme]
}

function tooltip(theme: Theme) {
  const p = palettes[theme]
  return {
    backgroundColor: p.tooltipBg,
    borderColor: p.tooltipBorder,
    borderWidth: 1,
    titleColor: p.tooltipTitle,
    bodyColor: p.tooltipBody,
  }
}

export function getDashboardLineOptions(theme: Theme): ChartOptions<'line'> {
  const p = palettes[theme]
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: tooltip(theme),
    },
    scales: {
      x: {
        grid: { color: p.grid },
        ticks: { color: p.ticks, font: { size: 11 } },
        border: { display: false },
      },
      y: {
        grid: { color: p.grid },
        ticks: { color: p.ticks, font: { size: 11 } },
        border: { display: false },
        beginAtZero: true,
      },
    },
  }
}

export function getDashboardBarOptions(theme: Theme): ChartOptions<'bar'> {
  const p = palettes[theme]
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: tooltip(theme),
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: p.ticks,
          font: { size: 10 },
          maxRotation: 40,
          minRotation: 0,
          autoSkip: false,
        },
        border: { display: false },
      },
      y: {
        grid: { color: p.grid },
        ticks: { color: p.ticks, font: { size: 11 } },
        border: { display: false },
        beginAtZero: true,
      },
    },
  }
}

export function getDashboardDoughnutOptions(theme: Theme): ChartOptions<'doughnut'> {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: tooltip(theme),
    },
  }
}

/** @deprecated Use getDashboardLineOptions(theme) */
export const dashboardLineOptions = getDashboardLineOptions('dark')
/** @deprecated Use getDashboardBarOptions(theme) */
export const dashboardBarOptions = getDashboardBarOptions('dark')
/** @deprecated Use getDashboardDoughnutOptions(theme) */
export const dashboardDoughnutOptions = getDashboardDoughnutOptions('dark')
