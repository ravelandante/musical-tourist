import type { Submission } from '@/firebase/model'
import { Embed } from './Embed'

/** A song's title, player, notes and other details, once it can be seen. */
export function SongDetails({ song }: { song: Submission }) {
  return (
    <>
      <p>
        <strong>{song.title}</strong> by {song.artist}
        {song.year !== null && ` (${song.year})`}
      </p>
      <Embed link={song.link} label={`${song.title} by ${song.artist}`} />
      {song.edited && <p className="note">Link edited</p>}
      {song.notes && <p className="notes">{song.notes}</p>}
      {song.tags.length > 0 && <p className="note">{song.tags.join(' · ')}</p>}
      {song.foundHow && <p className="note">Found via: {song.foundHow}</p>}
    </>
  )
}
