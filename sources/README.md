# External media sources

VORTX can search and play music from open services on the internet. Each service is described by a small **source file**. It is plain data (JSON), never a program: VORTX reads it, checks it, and does the asking itself.

## Connect one

1. In VORTX: your photo at the top right, then **External Media Sources**.
2. Paste a link and press **Connect Source**.
3. VORTX checks the file, searches for real, and plays the start of a song without sound. Only when all of that works can you press **Allow**.
4. Search tab, **Online**.

Links that work:

| You paste | VORTX opens |
| --- | --- |
| `https://github.com/name/project` | `vortx-source.json` in that project |
| `https://github.com/name/project/tree/main/folder` | `folder/vortx-source.json` |
| `https://github.com/name/project/blob/main/file.json` | that file |
| `https://example.com/file.json` | that file |

The example in this project is Audius: `https://github.com/subhanshu08dec-dev/vortx`

## What VORTX refuses

- Program code of any kind. Projects that are apps or scripts cannot be connected.
- Addresses without https, with a login in them, or in a home network.
- Servers that the file does not list under `hosts`, also when a server passes the request on.
- Sources that ask for a password. A free app ID or key is fine (`settings`).
- Services that do not let other apps play their music, and tools that take it from there.

## The file

[audius.json](audius.json) is a complete one. This is the smallest that works, with only the required fields:

```json
{
  "vortx": 1,
  "id": "audius",
  "name": "Audius",
  "version": "1.0.0",
  "about": "Whole songs by independent artists, free, no account.",
  "author": "Your name",
  "site": "https://audius.co/",
  "terms": "https://audius.co/legal/terms-of-use",
  "hosts": ["api.audius.co"],
  "search": {
    "url": "https://api.audius.co/v1/tracks/search?query={query}&app_name=VORTX",
    "list": "data",
    "song": {
      "id": "id",
      "title": "title",
      "artist": "user.name",
      "audio": "https://api.audius.co/v1/tracks/{id}/stream?app_name=VORTX"
    }
  }
}
```

### Required

| Field | Rule |
| --- | --- |
| `vortx` | The number `1` |
| `id` | 2 to 24 small letters and digits, starting with a letter |
| `name` | 2 to 32 characters |
| `version` | Three numbers, like `1.0.0`. A higher one is offered as an update |
| `about` | 4 to 240 characters |
| `author` | 2 to 60 characters. Who wrote this file |
| `site`, `terms` | https addresses: the service and its terms of use |
| `hosts` | 1 to 8 servers VORTX may ask. `*.name.com` means all servers of name.com |
| `search.url` | https address on one of the `hosts`, with `{query}` where the words go. Only plain GET requests |
| `search.song.id`, `.title`, `.artist` | Where these are in each song of the answer. A dot goes one level deeper: `user.name` |
| `search.song.audio` | Where the address of the sound is in the answer, or an address with `{field}` in it. It has to be on one of the `hosts`; the server may pass the player on to another one |

### Optional

| Field | Rule |
| --- | --- |
| `test` | Words for the trial search. `love` if missing |
| `search.list` | Where the list of songs is in the answer, like `data` or `response.items`. Leave it out when the answer itself is the list |
| `search.song.album`, `.seconds`, `.genre`, `.year` | Where these are. `seconds` may be a number or `3:45` |
| `search.song.cover` | Where the address of the picture is, or a list of up to 4 places. The first that exists is taken |
| `search.song.page` | Web page of the song, for “Open on …” |
| `search.skip` | Up to 20 rules for songs to leave out: `{"field": "x", "is": true}`, `{"field": "x", "below": 45}`, `{"field": "x", "has": ["word"]}` |
| `settings` | Up to 5 things the person fills in: `key`, `label`, and if you like `help` and `link`. Used in `search.url` as `{setting.key}`. Never a password |

`{field}` is made safe for an address. `{+field}` keeps the slashes, for a path.

The file may be 64 KB at most.

Only describe services that offer their interface to other apps, and keep to their terms.

A project can offer several sources: `{"vortx": 1, "sources": ["sources/one.json", "sources/two.json"]}`
