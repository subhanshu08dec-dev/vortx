# External media sources

VORTX can search and play music from open services on the internet. Each service is described by a small **source file**. It is plain data (JSON), never a program: VORTX reads it, checks it, and does the asking itself.

## Connect one

1. In VORTX: your photo at the top right, then **External Media Sources**.
2. Paste a link and press **Connect Source**.
3. VORTX shows its checks and what the source may do. Press **Allow**.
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

See [audius.json](audius.json) for a complete one.

| Field | Meaning |
| --- | --- |
| `vortx` | Format of the file, `1` |
| `id`, `name`, `version`, `about`, `author` | `id`: small letters and digits. `version`: like `1.0.0`. A higher one is offered as an update |
| `site`, `terms` | Website of the service and its terms of use |
| `hosts` | Every server VORTX may ask, eight at most. `*.name.com` means all servers of name.com |
| `settings` | Optional. Things the person fills in: `key`, `label`, `help`, `link`. Used as `{setting.key}` |
| `test` | A word for the trial search |
| `search.url` | Address of the search. `{query}` becomes the words. Only plain GET requests |
| `search.list` | Where the list of songs is in the answer, like `data` or `response.items` |
| `search.song` | Where to find `id`, `title`, `artist`, `album`, `seconds`, `genre`, `year`, `cover`, `audio`, `page` in each song. `cover` may be a list, the first that exists is taken. `audio` and `page` may also be an address with `{field}` in it; `{+field}` keeps the slashes |
| `search.skip` | Songs to leave out: `{"field": "x", "is": true}`, `{"field": "x", "below": 45}` or `{"field": "x", "has": ["word"]}` |

Only describe services that offer their interface to other apps, and keep to their terms.

A project can offer several sources: `{"vortx": 1, "sources": ["sources/one.json", "sources/two.json"]}`
