import { useEffect, useState, type ReactNode } from 'react'

type CandidateAvatarImgProps = {
  src?: string | null
  alt?: string
  className?: string
  /** Shown when there is no URL or LinkedIn/CDN image fails (403, etc.). */
  fallback: ReactNode
}

/**
 * Profile photos from `media.licdn.com` often 403 when the page Referer is sent.
 * `referrerPolicy="no-referrer"` is required; onError falls back to initials.
 */
export function CandidateAvatarImg({
  src,
  alt = '',
  className,
  fallback,
}: CandidateAvatarImgProps) {
  const [failed, setFailed] = useState(false)
  const url = src?.trim() || ''

  useEffect(() => {
    setFailed(false)
  }, [url])

  if (!url || failed) return <>{fallback}</>

  return (
    <img
      src={url}
      alt={alt}
      className={className}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  )
}
