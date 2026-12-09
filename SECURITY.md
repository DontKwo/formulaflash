# Security Policy

## Supported Versions & Official Releases

| Version / Branch | Supported | Notes |
| :--- | :--- | :--- |
| `main` (Latest `vX.Y.Z` Release) | Yes | Actively maintained official release stream |
| Forks, Mirrors, and Older Tags | No | Unverified and unsupported |

Official executables and Android APKs are distributed exclusively from the primary `DontKwo/formulaflash` repository on GitHub (`main` branch and official [Releases](https://github.com/DontKwo/formulaflash/releases/latest)).

- **Fork Safety Warning**: Do **not** download or run installers, executables, or APKs from forked repositories or third-party mirrors unless you have verified the source code yourself and confirmed they contain no malware. Only `DontKwo/formulaflash` `main` builds are maintained by the author.
- **OS & Mobile Security Prompts**: Because FormulaFlash is published independently without paid commercial code-signing certificates or Play Store review, Windows SmartScreen, macOS Gatekeeper, and Android Play Protect may warn that the download is unrecognized or potentially unsafe. Review [Desktop Installation Guide](docs/INSTALLATION.md) and [Android APK Installation Guide](docs/APK_INSTALLATION.md) and bypass security prompts strictly at your own discretion.

## Warranty & Liability Disclaimer

FormulaFlash is provided "AS IS" under the [MIT License](LICENSE), without warranty of any kind, express or implied. The author makes no guarantees regarding availability, accuracy, or fitness for a particular purpose, and assumes zero responsibility or liability for any data loss, device changes, system configuration changes, or damages arising from downloading, installing, or running this software. You use this software entirely at your own risk and discretion.

## Reporting a Vulnerability

If you discover a security issue in `DontKwo/formulaflash`:

1. **Do not** disclose exploit details or credentials in a public GitHub Issue.
2. Open a [Private Vulnerability Report](https://github.com/DontKwo/formulaflash/security/advisories/new) on GitHub (or contact `@DontKwo` via GitHub profile if private advisories are unavailable).
3. Include reproduction steps, affected operating system or version, and any suggested fix.

## Scope

FormulaFlash stores sets, progress and settings in the app's local storage on your device. It makes no network requests after loading its own files and has no accounts or server. The desktop downloads run a local web server bound to 127.0.0.1 on port 47821 that serves only the app's bundled files. Reports of interest: script execution through imported decks or backup files, the local server answering requests from other origins in a harmful way, or anything that sends user data off the device.

## Related Documentation

- [Project Overview](README.md)
- [User Guide](docs/USER_GUIDE.md)
- [Desktop Installation Guide](docs/INSTALLATION.md)
- [Android APK Installation Guide](docs/APK_INSTALLATION.md)
- [Developer Guide](docs/DEVELOPMENT.md)
- [License](LICENSE)
