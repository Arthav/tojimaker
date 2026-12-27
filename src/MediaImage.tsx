import { useEffect, useState, type ComponentPropsWithoutRef } from 'react'

declare const __PORTRAITS__: Record<string, string>
const portraits = typeof __PORTRAITS__ === 'undefined' ? {} : __PORTRAITS__
const loadingFrame =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60"><rect width="100" height="60" fill="#12223b"/><path fill="#79dcff" d="M44 20L60 30L44 40Z"/></svg>',
  )
let library: Record<string, string> | undefined
let loading: Promise<Record<string, string> | null> | undefined
export function preloadPreviews() {
  return (loading ??= import('./libraryPreviews')
    .then((module) => (library = module.default))
    .catch(() => {
      loading = undefined
      return null
    }))
}

// Use a still from this exact exercise or portrait even if both network and cache miss.
export function MediaImage({
  src,
  alt = '',
  style,
  thumbnail,
  ...props
}: ComponentPropsWithoutRef<'img'> & { src: string; thumbnail?: boolean }) {
  const [posters, setPosters] = useState<Record<string, string> | null | undefined>(library)
  const [failed, setFailed] = useState<string>()
  const [ready, setReady] = useState<string>()
  const preview = portraits[src] ?? posters?.[src]
  useEffect(() => {
    if (portraits[src] || posters !== undefined) return
    let active = true
    void preloadPreviews().then((images) => {
      if (active) setPosters(images)
    })
    return () => {
      active = false
    }
  }, [src, posters])
  // Library cards share a single download. Only the active player needs a large poster.
  if (thumbnail && (posters === undefined || preview))
    return (
      <img
        key={src}
        {...props}
        alt={alt}
        src={preview ?? loadingFrame}
        style={{ aspectRatio: '5/3', ...style }}
      />
    )
  return (
    <img
      key={src}
      {...props}
      alt={alt}
      src={failed === src && preview ? preview : src}
      style={{
        ...style,
        backgroundImage: ready !== src && preview ? 'url(' + preview + ')' : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
      onError={() => setFailed(src)}
      onLoad={() => setReady(src)}
    />
  )
}
