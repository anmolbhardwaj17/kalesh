# The music folder

Tracks for reels, trailers and cutscene previs, one folder per mood. Every piece is cut to the beat of its own track. The tracks and their sidecars stay on this machine: git ignores everything here except this file and `.gitignore`.

## The moods

From harness/design/REELS.md "Sound rules". Modern Indian sound matched to the mood. Classical (shehnai, qawwali) only now and then, never by default.

| Folder | Mood | Stand-ins now |
|---|---|---|
| `thriller/` | Gritty crime-thriller score in the Mirzapur style: dark strings, low drums, a slow burn | 2 |
| `hiphop/` | Delhi rap and desi hip-hop beats | 2 |
| `punjabi/` | Punjabi beat: dhol, bhangra drive | 0 (until then use `hiphop/`) |
| `delhi_pop/` | Delhi pop | 0 |
| `bollywood/` | High-beat Bollywood | 0 |
| `calm/` | Calm, slow hip-hop for quiet pieces | 2 |

## Adding a track

1. Put the file in its mood folder: `<mood>/<name>.mp3` (also wav, ogg, flac, m4a, aac, opus). The name becomes the track id: lower case, other characters as `_`. Ids are unique across moods.
2. Beside it, a sidecar `<name>.json` (schema `cutroom/schemas/track.schema.json`):

```json
{
  "title": "Track title",
  "artist": "Who made it",
  "source_url": "https://where.it/came/from.mp3",
  "licence": "CC-BY-4.0",
  "credit": "The credit line printed with a posted piece",
  "posting_allowed": "yes",
  "owner_ok": false,
  "stand_in": true
}
```

- `licence` is required. A stand-in must be `CC0-1.0`, `CC-BY-3.0`, `CC-BY-4.0` or `Pixabay-Content-License`, with a web `source_url`. CC-BY needs a `credit` line. An owner track says `"licence": "owner"` (or the real licence) and `"stand_in": false`.
- `posting_allowed` is what the licence lets a posted piece do. A piece cut to a stand-in is marked NOT FOR POSTING unless `posting_allowed` is `yes` and the owner said so (`owner_ok: true`).
- A track shorter than 30 s, with no sidecar, or with no licence line is refused.

## Check the folder

```
npm run music
node cutroom/bin/cutroom.mjs music --dir harness/assets/music [--mood thriller] [--min-s 30]
```

It prints each track with its length, integrated loudness (LUFS), true peak, licence and whether a piece cut to it may be posted. Exit 1 when a track is refused, 2 on a wrong flag.

## The stand-ins (fetched 2026-12-11)

All six are by Kevin MacLeod (incompetech.com), CC BY 4.0, licence line read on https://incompetech.com/music/royalty-free/music.html. Each sidecar holds its download URL and credit line.

| Mood | Track | Why |
|---|---|---|
| thriller | Hitman | Dark, driving strings, choir and percussion |
| thriller | Dark Fog | Dark grooving synths, a slow burn |
| hiphop | Griphop | A rap beat under a big string section |
| hiphop | Jalandhar | An Indian groove with sitar and percussion (not a true bhangra beat) |
| calm | Chillin Hard | Relaxed hip-hop |
| calm | Lotus | Calm percussion bed |

These are stand-ins: none sounds like Delhi. The owner's own tracks replace them (asset request `mus_owner_tracks`).
