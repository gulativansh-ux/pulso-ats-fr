type AvatarProps = {
  name?: string
  id?: string | number
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl'
}

function gxIndex(id?: string | number) {
  if (id == null) return 0
  if (typeof id === 'number') return id % 8
  return (id.charCodeAt(0) + (id.charCodeAt(1) || 0)) % 8
}

export function Avatar({ name, id, size = 'md' }: AvatarProps) {
  const initials = (name || '?')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const sizeClass =
    size === 'sm'
      ? 'avatar-sm'
      : size === 'lg'
        ? 'avatar-lg'
        : size === 'xl'
          ? 'avatar-xl'
          : size === '2xl'
            ? 'avatar-2xl'
            : ''

  return (
    <div className={`avatar gx-${gxIndex(id)} ${sizeClass}`.trim()}>{initials}</div>
  )
}

