# Changelog

All notable changes to BibTexViz are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions are numbered `MAJOR.MINOR.PATCH`.

## [Unreleased]

## [1.4.0] - 2026-12-24

### Added

- *Sort by citations* option in the ⋮ menu, which sorts each year by total citations regardless of the publication type.

### Changed

- Journals with the same quartile are sorted by their relative position in the category.
- Conferences and workshops are sorted by awards (winners, runner-ups, and the rest) and then by ICORE ranking.
- Ties are resolved by number of authors, researcher's position, and date.
- Publication details show the full name of the month.

### Fixed

- Sorting by date of publications whose month is not recognized.

## [1.3.0] - 2026-12-24

### Added

- SJR (SCImago) journal quartiles, editions 1999 to 2025, assigned automatically from the journal's ISSN, name, or DOI.
- *Journal ranking* option in the ⋮ menu to choose between JCR (default) and SJR.
- JCR and SJR are both shown in the publication details when available, whichever one the chart is using.
- `tools/build_sjr.py`, a script to update the SJR data.
- Complete README, this changelog, and the version number in the "About / Help" tab.

### Changed

- The BibTeX entry offered to cite BibTexViz uses `issuetitle` instead of `specialissue`.
- The copyright year in the footer is updated automatically.

### Fixed

- The legend always showed 0 for journals with an unknown ranking and for journals not indexed in JCR.

## [1.2.0] - 2026-12-15

### Added

- Citation counts from OpenAlex, with and without self-citations.
- Selection of the right profile when several DBLP authors share a name.
- Options to fit the chart to the panel width, to place the legend at the right or below the chart, and to include it in exported images.
- How to cite BibTexViz, with a button to copy its BibTeX entry.

### Changed

- **The special issue of a journal is read from the `issuetitle` field instead of `specialissue`.** Rename the field in existing `.bib` files.
- **Collaboration and research stay icons are read from the `badges` field instead of `note`.** Rename the field in existing `.bib` files.
- PNG images are exported at twice the resolution.

### Fixed

- Loading publications from DBLP, which had stopped working because of its anti-bot protection. The DBLP SPARQL endpoint is now used.
- BibTeX field names are recognized regardless of case, as in HAL exports.
- Parsing of author names in several formats.
- Chart responsiveness, and layout of the "About / Help" tab.

## [1.1.0] - 2026-08-27

### Added

- ICORE 2026 conference rankings.
- Custom acronyms for journal names.

## [1.0.0] - 2026-04

First public version, presented in [ERCIM News 144](https://ercim-news.ercim.eu/en144/special/bibtexviz-visualizing-research-productivity-with-open-science-data).

### Added

- Interactive timeline of publications by year, colored by type and sorted by type, ranking, awards, and date.
- Publications from a `.bib` file, from DBLP, or from a URL (`researcher` and `source` parameters).
- Conference rankings from ICORE/CORE, with the `ranking` field as a fallback, and JCR journal quartiles from the `jcr` field.
- Author position, venue acronym, track, awards (including runner-ups), special issues, and collaboration icons.
- Publication details, with buttons to copy the reference and its BibTeX entry.
- Legend with the number of publications by type and ranking.
- Export to SVG, PNG, PDF, and BibTeX.
- "About / Help" tab.

[Unreleased]: https://github.com/bibtexviz/bibtexviz.github.io/compare/v1.4.0...main
[1.4.0]: https://github.com/bibtexviz/bibtexviz.github.io/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/bibtexviz/bibtexviz.github.io/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/bibtexviz/bibtexviz.github.io/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/bibtexviz/bibtexviz.github.io/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/bibtexviz/bibtexviz.github.io/commits/v1.0.0
