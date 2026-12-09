# SplitSync expansion packages

This public repository holds encrypted, game-specific expansion files. The SplitSync site reads `catalog.json` and gives signed-in launchers the key for an available package. No games, ROMs, or expansion packages are present yet.

## Add an authorized file

Use Node.js 22 or later:

```text
node tools/pack.mjs --game smw --id coop-mod --version 1.0.0 --source /path/to/your-file --target mods/coop-mod.dat
```

For an expansion that launches on its own, add `--standalone`. The target is always a path relative to that game's managed expansion directory; absolute paths, traversal, scripts, and arbitrary install commands are not accepted. The packer encrypts with a fresh AES-256-GCM key, names the object after the SHA-256 of the encrypted bytes, updates the public catalog, and writes the key to ignored `keys.local.json`. **Back up that key file outside this repository.** A lost key cannot be recovered from the encrypted object. Never commit the key file, plaintext game files, or copyrighted game data without permission.

For a Yoshi's Island BPS mod, package the `.bps` patch and include the SHA-256 of the clean ROM it expects: `node tools/pack.mjs --game yoshis-island --id my-mod --version 1.0.0 --source /path/to/my-mod.bps --target patched/game.sfc --patch-base-sha256 <clean-rom-sha256>`. The launcher must ask the player for their own matching clean ROM and apply the patch locally. The supplied `expansion.sfc` matches the existing clean ROM exactly, so it does not contain a patchable modification.

After review, commit `catalog.json` and `objects/`. The site operator must provision each `cipherSha256` and key pair into the site's private key store before a launcher can install it. Package publication and key activation should be coordinated. The launcher must verify the encrypted SHA-256, decrypt and verify GCM authentication, verify the plaintext SHA-256, then install atomically into its game-managed directory. A package marked `standalone` may be launched only after verification and user selection; catalog metadata never supplies shell commands.

The public repository and keys supplied to signed-in users provide transport integrity and controlled delivery. They do not prevent authorized users from copying decrypted files.
