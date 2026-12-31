# Publishing a Typathon update

Typathon's launchers check the latest **published GitHub Release**. They do not update from ordinary commits on the default branch.

## One-time setup

1. Push this project to `https://github.com/Mr-NobodyX7777/Typathon`.
2. Ensure the repository is public (or configure authentication separately; the current updater is designed for public releases).
3. Keep `scripts/auto-update.mjs` and the release manifest format in the repository.

## Publish each version

1. Make and test your game changes.
2. Change `version` in `package.json` using semantic versioning, e.g. `1.0.0` to `1.1.0`.
3. From the project folder run:

   ```bash
   npm run release:prepare
   ```

4. The command creates two files in `release/`:
   - `Typathon-v1.1.0-source.tar.gz`
   - `release-manifest.json`
5. Commit and push the source changes to GitHub.
6. On GitHub, open **Releases → Draft a new release**. Set the tag to exactly `v1.1.0` (matching the package version).
7. Upload **both** generated files from `release/` as release assets, then publish the release. The manifest's asset URL must match the tag and archive filename exactly.

Existing users receive the release on their next launch with internet access. They do not need a new ZIP.

## Integrity and safe installation

The manifest records the version, archive URL, size and SHA-256. The launcher checks size and hash, backs up the files it will change, copies the new files in place, and restores the backup if the new version fails to install or start. User files such as `.env` and `.data/` are left alone.

The SHA-256 protects against corruption and mismatched release assets; it is not a publisher signature. GitHub account/repository security and release permissions remain important.

## Important

- Do not publish `release-manifest.json` without its matching archive.
- Do not reuse a release tag for different contents. Publish a new version instead.
- Do not include API keys or `.env` files in releases.
- The updater requires `tar` (available by default on current Windows, macOS and Linux) and Node.js.
- The first run installs Node.js if needed. Dependencies are reinstalled only when `package.json` or Node.js changes.
