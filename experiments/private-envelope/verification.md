# Private message envelope verification

## Implementation and dependency review

Approved backlog candidate T06. The design is a compact stationery desk: write or import at left, passphrase below, and a sealed envelope or opened letter at right. On phones, successful operations switch to a focused receipt with copy, download, check, and start-another controls. The shared header supplies the only page title.

The sole new dependency is `jose` 6.3.1, pinned in the shared package manifest and lockfile. Reviewed the [maintainer's supported-version and security policy](https://github.com/panva/jose/security), [published advisories](https://github.com/panva/jose/security/advisories), [package maintenance/browser support](https://www.npmjs.com/package/jose), and installed MIT license. The current v6 line is maintained, uses Web Crypto, has no runtime dependencies, and provides standard JWE rather than a custom cryptographic protocol. `npm install` audited 200 packages and reported zero vulnerabilities. The production `licenses.md` includes jose's MIT notice; it is bundled only through this experiment's entry.

Version 1 uses RFC 7516 compact JWE with PBES2-HS256+A128KW and A256GCM. The 600,000-iteration PBKDF2-HMAC-SHA-256 work factor was checked against the current [OWASP guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). jose generates the random content key and 96-bit IV; the application obtains a new 16-byte salt from `crypto.getRandomValues`. Import validation fixes the work factor, algorithms, header fields, and byte lengths before key derivation. No compression, remote keys, alternate algorithms, or arbitrary iteration counts are accepted.

## Reproducible checks

- `npm run test -- experiments/private-envelope/core.test.ts`: eight tests cover exact multiline Unicode round trips, fresh randomness, independent decryption with native Web Crypto following RFC 7518's PBES2 composition, significant passphrase whitespace/Unicode normalization, wrong passphrases, modified wrapped key/IV/ciphertext/tag/salt, unsafe and malformed headers, unsupported versions, 64 KiB UTF-8 boundaries, authenticated non-UTF-8 data, file-size rejection before reads, and read failures.
- `npm run check`: strict TypeScript, zero-warning lint, metadata and isolation validation, all 146 tests in 23 files, and production compilation pass against the integrated changes.
- `npm run visual -- private-envelope`: isolated headless production captures and accessibility snapshots at desktop and phone sizes. Images were inspected for composition, legibility, first-use instructions, and useful states.
- `node --import tsx experiments/private-envelope/verify-ui.ts`: bounded interactions against an owned loopback production preview in fresh Chromium contexts. Tests seal/confirmation error, show passphrase, copy, downloaded file bytes, import, wrong-passphrase recovery, exact opened message, clear, unchanged URL, no browser storage, and no additional network requests during operation. The test also holds native decryption completion, clears the desk, and confirms obsolete plaintext never appears.

Measured primary-interface bottom bounds (CSS pixels), excluding About:

| Viewport | Initial | Confirmation error | Sealed | Wrong passphrase | Opened | Cleared |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1366 × 768 | 684 | 696 | 684 | 710 | 698 | 698 |
| 390 × 844 | 732 | 748 | 648 | 781 | 648 | 749 |
| 1280 × 720 | 684 | 696 | 684 | 710 | 698 | 698 |
| 360 × 780 | 724 | 740 | 627 | 774 | 627 | 741 |

All measured primary states fit and have no horizontal document overflow. Motion is a short result-arrival transition with a reduced-motion alternative; controls use visible hover, activation, and focus styles. No audio is used. The keyboard uses native form and button behavior; passphrases can be revealed explicitly. Textareas scroll their contents, and unusually small viewports or enlarged text retain page scrolling.

## Limits

This is not independently security-audited. The crypto format is standard, but a weak passphrase is vulnerable to offline guessing. Device/browser compromise, browser extensions, sender identity, and secure passphrase delivery are outside its protection. The message's approximate length is visible. There is no recovery. Clear removes interface state and guards against stale asynchronous results, but cannot promise memory erasure or clear OS clipboards/downloads. These limits are stated in the collapsed About content.

Mobile checks use Chromium viewport/touch emulation, not physical devices. Safari and Firefox were not exercised. HTTPS (or localhost for development) and Web Crypto are required. Messages are limited to 64 KiB of UTF-8 text and envelope files to 100,000 bytes; attachments are not supported.
