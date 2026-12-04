type AuroraProps = {
  variant?: 1 | 2
  opacity?: number
  grain?: boolean
  className?: string
}

export function Aurora({
  variant = 2,
  opacity = 0.5,
  grain = true,
  className = '',
}: AuroraProps) {
  const background =
    variant === 1 ? 'var(--gradient-aurora-1)' : 'var(--gradient-aurora-2)'

  return (
    <div
      className={`aurora-bg ${grain ? 'grain' : ''} ${className}`.trim()}
      style={{ background, opacity, position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none' }}
      aria-hidden
    />
  )
}
