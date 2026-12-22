import { embedFor, serviceName } from '@/domain'

/**
 * A song's player, made from its link, with a link to open it on the service underneath. Links
 * that can't be embedded (Bandcamp, short share links, anything else) get the link alone.
 */
export function Embed({ link, label }: { link: string; label: string }) {
  const player = embedFor(link)
  const service = serviceName(link)
  return (
    <div className="embed">
      {player && (
        <iframe
          src={player.src}
          title={`${label} on ${service}`}
          loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={
            'height' in player.size
              ? { height: player.size.height }
              : { aspectRatio: player.size.aspect }
          }
        />
      )}
      <a href={link} target="_blank" rel="noreferrer" className={player ? 'note' : undefined}>
        Open on {service} ↗
      </a>
    </div>
  )
}
