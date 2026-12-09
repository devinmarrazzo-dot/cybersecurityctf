# SplitSync packages (mods)

This public repository holds encrypted, game-specific downloads for the SplitSync launcher.

- **`catalog.json`** is the config the launcher reads. It says what each file is, which game it belongs to, where it goes, whether it is a zip, and whether it is required.
- **`objects/`** holds the encrypted files, named after their SHA-256.
- **Keys are never stored here.** The SplitSync site hands a package's key only to a signed-in launcher.

Encryption gives controlled delivery and tamper checks. It is not DRM: any signed-in player can use a package once it is installed. Never package ROMs, full game images, saves or anything you don't have the right to share. Both encrypters refuse full game images.

## How a download works

1. **Check the list.** The launcher reads `catalog.json` every minute and keeps the last good copy, so offline launches still know what is required.
2. **Show it.** *Game setup → Downloads* lists every package for the selected game, with Install, Update and Remove buttons. In the terminal, use `mods`, `mod-install <id>` and `mod-remove <id>`.
3. **Install required packages before play.** If a game has a required package that is missing or out of date, pressing Play (or host/join) downloads it first, then starts the game.
4. **Verify, unlock and verify again:**
   - check the download's size and SHA-256 against the catalog;
   - ask the site for the key;
   - decrypt with AES-256-GCM, which rejects a wrong key or a changed file;
   - check the decrypted SHA-256.
5. **Install all or nothing.** Files are staged first, then moved into place. If anything fails, everything is put back. A file the package overwrites that it did not install is backed up, and Remove restores it. Packages can never write into `saves/`, `userdata/`, `rom.cfg` or the game's settings files.

## Adding a package (owner only)

1. Sign in to the launcher with the owner account.
2. Open **Settings → Package owner → Encrypt a mod**.
3. Choose the file or zip and this repository's folder, fill in the fields, then press **Encrypt**.

From the terminal, use `mod-pack "path\to\file-or.zip"`; it asks the same questions.

The encrypter:

- writes `objects/xx/<sha>.enc` and adds the entry to `catalog.json`;
- keeps the key in `keys.local.json`, which git ignores (**back this file up**: a lost key can't be recovered);
- sends the key to the SplitSync site.

Then commit `catalog.json` and `objects/`. Use *Settings → Send saved keys* (terminal: `mod-keys`) to resend any key the site didn't take.

Tick **Only visible to me** to test a package yourself before friends can see it. To release it, set `"audience": "everyone"` in `catalog.json` and commit.

The older `tools/pack.mjs` (Node) still works for the basic fields.

## catalog.json reference

`catalog.json` is `{"schemaVersion": 1, "packages": [ ... ]}`. Each package is one object. See [`catalog.example.json`](catalog.example.json) for one example of each kind.

### What it is

| Field | Required | Values | What it does |
|---|---|---|---|
| `gameId` | yes | `yoshis-island`, `super-mario-world` | The game this package belongs to. Only that game's Downloads list shows it. |
| `packageId` | yes | lowercase letters, digits, hyphens; up to 40 characters, starting with a letter | Stable id. A higher `version` with the same id is an update. |
| `version` | yes | `1.0.0` or `1.0.0-beta.1` | The launcher offers the highest version. Players on an older one see **Update**. |
| `name` | no (default: `packageId`) | text, up to 600 characters | Title shown to players. |
| `description` | no | text, up to 600 characters | One line about what the package does, shown under the name. |

### Who gets it, and when

| Field | Required | Values | What it does |
|---|---|---|---|
| `required` | no (default `false`) | `true` / `false` | `true`: the game won't start until this package is installed and up to date. The launcher downloads it automatically when the player presses Play. Players can't remove it. |
| `audience` | no (default `everyone`) | `everyone`, `owner` | `owner`: only the owner account sees it. Use this for testing. |
| `enabled` | no (default `true`) | `true` / `false` | `false` hides the package from everyone without deleting it. |
| `minLauncher` | no | a launcher version, e.g. `0.3.0-preview.7` | Older launchers don't see the package at all. |

### Where it goes and how

| Field | Required | Values | What it does |
|---|---|---|---|
| `installKind` | no (default `copy`) | `copy`, `zip`, `bps-patch` | `copy`: write the decrypted file to `target`. `zip`: unpack it into the `target` folder. `bps-patch`: apply the patch to the player's own clean ROM (see `baseSha256`) and write the result to `target`. |
| `installRoot` | no (default `expansions`) | `expansions`, `game` | `expansions`: the launcher's own per-game downloads folder, which is always safe. `game`: the game's own files, the folder that holds the game's `.exe`. Use this for mods the game loads from its own folders, e.g. Mario's `mods/`. If the game isn't set up yet, the launcher says so. |
| `target` | yes for `copy` and `bps-patch`; optional for `zip` | relative path with `/`, no `..`, no drive letters | A file path (`copy` and `bps-patch`) or a folder (`zip`), inside `installRoot`. For a zip, leaving it blank unpacks into the root itself. |
| `stripRoot` | zip only (default `false`) | `true` / `false` | If everything in the zip sits inside one top folder, `true` drops that folder. Then `pack/mods/a.txt` installs as `mods/a.txt`. |
| `overwrite` | zip only (default `replace`) | `replace`, `keep` | What happens when a file already exists that this package didn't install. `replace`: back it up and replace it; Remove restores it. `keep`: leave the player's file alone. |
| `baseSha256` | `bps-patch` only | 64 lowercase hex characters | SHA-256 of the clean ROM the patch expects. The launcher uses the ROM the player already added and refuses any other. Clean Yoshi's Island (USA 1.0): `9b4957466798bbdb5b43a450bbb60b2591ae81d95b891430f62d53ca62e8bc7b`. Clean Super Mario World (USA): `0838e531fe22c077528febe14cb3ff7c492f1f5fa8de354192bdff7137c27f5b`. |
| `launch` | no (default `managed`) | `managed`, `standalone` | `standalone` marks a file that can be launched on its own after verification. It can't be used with `zip`. Nothing in the catalog can run a command. |
| `url` | no | `https://raw.githubusercontent.com/…`, `https://github.com/…` or `https://objects.githubusercontent.com/…` | Where to download the encrypted object. The default is `objects/xx/<cipherSha256>.enc` in this repository. Put files over GitHub's 100 MB limit on a GitHub release and link them here. |

### Written by the encrypter (don't edit)

| Field | What it is |
|---|---|
| `cipherSha256`, `cipherBytes` | SHA-256 and size of the encrypted object. |
| `plainSha256`, `plainBytes` | SHA-256 and size after decryption. |
| `nonce`, `tag` | AES-256-GCM nonce (24 hex) and authentication tag (32 hex). |

The launcher skips any entry that breaks these rules; the rest of the catalog still works.

## The test package

`test-old-launcher` 1.0.0 is the old YoshiCoopClient launcher, zipped and encrypted, to try the whole flow:

- it is a Yoshi's Island package, `installKind: zip`, `stripRoot: true`, `audience: owner`;
- it installs to the launcher's downloads folder under `test/old-launcher/`;
- only the owner can see it, and it's safe to remove.

Its key is in the owner's `keys.local.json` and must reach the site before the install can finish.
