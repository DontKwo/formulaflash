# Changelog

All notable changes to FormulaFlash are listed here. Versions follow Semantic Versioning.

## [0.2.0] - 2026-12-09

### Added
- "I was right" button after a wrong verdict, and self-grading when the grader cannot decide.
- Answers with several parts (`a = b, c = d`) are graded part by part, in any order.
- Opt-in starter library with 8 general STEM decks (127 cards) on the home screen.
- Backup and restore of all sets and progress as one file (Settings, Backup).
- Undo after deleting a card or a set.
- Release checksums and a software bill of materials.

### Changed
- Write mode stays on for the whole session.
- Answers with derivatives, integrals or vector products are compared structurally as written.
- Compact study header on phones; the answer field is visible without scrolling.

### Fixed
- Desktop builds bind to a fixed local address (`127.0.0.1:47821`) so saved sets persist across launches.
- `m(a + b)` and similar products parse as multiplication when variables precede parentheses.
- Tautologies such as `x + y = y + x` reject when they do not express the target relation.
- Grader verdicts use stack scoping per card so separate checks stay independent.
- Parse-error AST nodes fail closed and request self-grading when an expression is malformed.
- Preserve unreadable saved data for recovery alongside an inline warning banner.
- Preserve user-added cards inside built-in sets across starter-deck upgrades.
- Fix horizontal overflow on tablets, expand coarse-pointer touch targets to 44 px, and raise dark-theme accent hover contrast.

## [0.1.9] - 2026-12-01

- Tagged release; see the release page for the commit list.

## Related Documentation

- [Project Overview](README.md)
