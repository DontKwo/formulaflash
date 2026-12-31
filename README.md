<p align="center">
  <img src="assets/logo.png" alt="FormulaFlash Logo" width="240" />
</p>

# FormulaFlash

**Flashcards that know `a = F/m` and `F = ma` are the same answer.**

[![Release](https://img.shields.io/github/v/release/DontKwo/formulaflash?style=flat-square)](https://github.com/DontKwo/formulaflash/releases/latest) [![CI](https://img.shields.io/github/actions/workflow/status/DontKwo/formulaflash/ci.yml?branch=main&style=flat-square)](https://github.com/DontKwo/formulaflash/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/github/license/DontKwo/formulaflash?style=flat-square)](LICENSE) ![Platforms](https://img.shields.io/badge/platforms-Web%20%7C%20Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Android-informational?style=flat-square)

Most flashcard apps compare what you type letter by letter, so a correct formula written another way is marked wrong. FormulaFlash reads your answer as math: rearranged equations, equal forms and `0.5` for `1/2` all count. It runs on your own device with no account, and when it cannot decide it asks you to grade yourself.

**[Try it in your browser](https://dontkwo.github.io/formulaflash/)** with two built-in decks (463 cards) or add any of the 8 opt-in STEM decks (127 cards), nothing to install.

---

## Download

| Platform | Download | How to Install |
| :--- | :--- | :--- |
| **Web** | [Open FormulaFlash](https://dontkwo.github.io/formulaflash/) | Nothing to install. Works offline after the first visit. |
| **Windows** | [FormulaFlash-Windows.exe](https://github.com/DontKwo/formulaflash/releases/latest/download/FormulaFlash-Windows.exe) | [Windows Install Steps](docs/INSTALLATION.md#windows) |
| **macOS** | [FormulaFlash-macOS.zip](https://github.com/DontKwo/formulaflash/releases/latest/download/FormulaFlash-macOS.zip) | [macOS Install Steps](docs/INSTALLATION.md#macos) |
| **Linux** | [FormulaFlash-Linux.tar.gz](https://github.com/DontKwo/formulaflash/releases/latest/download/FormulaFlash-Linux.tar.gz) | [Linux Install Steps](docs/INSTALLATION.md#linux) |
| **Android** | [FormulaFlash-Android.apk](https://github.com/DontKwo/formulaflash/releases/latest/download/FormulaFlash-Android.apk) | [Android APK Guide](docs/APK_INSTALLATION.md) |

Browse release notes on [All Releases](https://github.com/DontKwo/formulaflash/releases/latest).

---

## Screenshots

<p align="center">
  <img src="assets/screenshots/hero.png" alt="A rearranged formula typed into FormulaFlash and marked correct" width="760" />
</p>
<p align="center">
  <img src="assets/screenshots/01_main.png" alt="FormulaFlash library on desktop" width="570" />
  <img src="assets/screenshots/03_mobile.png" alt="FormulaFlash on a phone" width="180" />
</p>

---

## How to Use

1. **Open FormulaFlash** in your browser, or download it from the table above.
2. **Pick a set**, add an opt-in starter deck, or import cards from a spreadsheet.
3. **Choose Write Recall** and type the formula the card asks for.
4. **Read the verdict.** If the grader got it wrong, press **I was right**.

---

## Key Features

- Typed answers are graded as math, so any equal form of the formula is accepted.
- When an answer cannot be checked, such as a derivative or an integral, you grade yourself instead of getting a wrong mark.
- Everything stays on your device: no account, no tracking, and it works offline.
- Import cards from a spreadsheet, print a formula sheet as PDF, and back up everything to one file.

---

## How It Compares

| | FormulaFlash | Anki | Quizlet |
| :--- | :--- | :--- | :--- |
| Typed math graded by equivalence | Yes | No, text match | No, text match |
| Works without an account | Yes | Yes | No |
| Works offline | Yes | Yes | Limited |
| Review scheduling | Four mastery levels | Full spaced repetition | Learn mode |
| Shared deck library | Two built-in (463 cards), 8 opt-in (127 cards) | Large | Large |

Checked against each project's own documentation on 2026-12-09.

---

## Roadmap

- Import Anki deck files ([#34](https://github.com/DontKwo/formulaflash/issues/34))
- Spaced repetition scheduling ([#33](https://github.com/DontKwo/formulaflash/issues/33))
- Share a deck with a link ([#35](https://github.com/DontKwo/formulaflash/issues/35))

---

## Documentation

### User Documentation
- [User Guide](docs/USER_GUIDE.md)
- [What the Grader Accepts](docs/EXPRESSION_LANGUAGE.md)
- [Desktop Installation Guide](docs/INSTALLATION.md)
- [Android APK Installation Guide](docs/APK_INSTALLATION.md)
- [Frequently Asked Questions](docs/FAQ.md)

### Developer Documentation
- [Developer Guide](docs/DEVELOPMENT.md)
- [Developer uv Installation](docs/UV_INSTALLATION.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

### AI & Technical Documentation
- [AI Agent Rules](AGENTS.md)
- [System Architecture](docs/ARCHITECTURE.md)

### Legal & Security Policies
- [Security Policy](SECURITY.md)
- [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- [MIT License](LICENSE)

---

## Acknowledgement

Free and open source. FormulaFlash supersedes the earlier archived [math-flashcards](https://github.com/DontKwo/math-flashcards) prototype. If you use this code in a project, or build on a modified version, a credit to [DontKwo on GitHub](https://github.com/DontKwo) is much appreciated.

---

## Safety & Disclaimers

- **Official `main` Releases Only**: Only download installers, executables, or APKs from [DontKwo/formulaflash](https://github.com/DontKwo/formulaflash/releases/latest) (`main` branch). Never download forked builds unless you are certain they contain no malware; only the `main` release stream is maintained by the author, and I make no promises.
- **OS & Phone Security Warnings**: Windows SmartScreen, macOS Gatekeeper, and Android Play Protect will likely flag independently published apps as unrecognized or unsafe. Bypassing those prompts is strictly at your own discretion. Follow [Desktop Installation Guide](docs/INSTALLATION.md) or [Android APK Installation Guide](docs/APK_INSTALLATION.md) for exact steps.
- **AS-IS Disclaimer**: Provided "AS IS" under the [MIT License](LICENSE) with zero warranty or liability. Use at your own risk and back up important data before modifying files or system settings.
