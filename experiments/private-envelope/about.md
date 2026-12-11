Write a note, choose a long passphrase, repeat it, and **Seal message**. Copy or download the complete encrypted envelope. The recipient can paste or import it here, choose **Open an envelope**, and enter the same passphrase. Send the passphrase through a separate trusted channel.

Use four or more unrelated words that you have not used elsewhere. Twelve characters is only a minimum, not a guarantee of strength. There is no password recovery. Spaces, punctuation, capitals, and Unicode characters are significant; passphrases are not trimmed or normalized.

Text, passphrases, and envelopes are processed on your device and are never placed in links or saved by this tool. Successful sealing clears the original text and passphrase fields. **Clear desk** clears the interface; it does not erase your clipboard, downloads, browser extensions, or device memory. Opening a message displays unencrypted text; copying or downloading that result also produces unencrypted text.

## Format and limits

Version 1 is a small JSON wrapper around standard [JSON Web Encryption (RFC 7516)](https://www.rfc-editor.org/rfc/rfc7516). The maintained [jose library](https://github.com/panva/jose) uses the browser's Web Crypto API: PBES2-HS256+A128KW with 600,000 PBKDF2-HMAC-SHA-256 iterations, a fresh 16-byte salt, and AES-256-GCM authenticated encryption with a random 96-bit IV. The iteration count follows the current [OWASP PBKDF2-HMAC-SHA-256 work-factor guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Only this version's exact algorithm profile is accepted; imported settings cannot request unbounded computation or compression.

Messages may contain up to 64 KiB of UTF-8 text; imports are limited to 100,000 bytes. No attachments are supported. The file includes the salt and encryption parameters, which are public. Encryption hides the message content, not its approximate length. Authentication detects alterations, but a shared passphrase does not prove a sender's identity. An incorrect passphrase and an altered envelope produce the same opening failure.

HTTPS and an up-to-date browser with Web Crypto are required. This tool has not received an independent security audit. A weak passphrase can be guessed offline; encryption does not protect against a compromised device, malicious extension, or modified copy of this page. Keep important originals and passphrases securely.
