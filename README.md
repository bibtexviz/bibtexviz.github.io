<div align="center">
  <img src="static/images/bibtexviz_logo_recortado.png" alt="BibTexViz logo" width="180">

  # BibTexViz

  **Transform BibTeX files into interactive visualizations of research productivity.**

  [Open the app](https://bibtexviz.github.io/) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/bibtexviz/bibtexviz.github.io/issues) · [Cite](#citing-bibtexviz)
</div>

BibTexViz shows a researcher's publications as a timeline: one column per year and one colored square per publication, with its type, ranking, venue, awards, and author position. It takes a `.bib` file or loads the publications directly from [DBLP](https://dblp.org/).

It is a static web application with no backend. `.bib` files are processed in the browser and are not uploaded to any server.

## Features

- **Two sources:** your own `.bib` file, or DBLP by researcher name.
- **Conference rankings** from ICORE/CORE, assigned automatically by publication year.
- **Journal rankings** from JCR (a field in the `.bib` file) or SJR (automatic).
- **Citation counts** from [OpenAlex](https://openalex.org/), with and without self-citations.
- **Details on click:** authors, abstract, DOI, ranking, and buttons to copy the reference or its BibTeX.
- **Export** to SVG, PNG, PDF, and BibTeX.

## Usage

1. Open <https://bibtexviz.github.io/>.
2. Enter the researcher's full name. It is used to find their position in each author list.
3. Optionally, upload a `.bib` file. Without one, publications are loaded from DBLP, so write the name as DBLP spells it, including accents.
4. Click **Submit**.

The **⋮** menu contains the view, journal ranking, and export options. View and ranking choices are remembered in the browser.

### Linking to a visualization

| URL parameter | Description |
|---|---|
| `researcher` | Researcher's full name. Loads the visualization automatically. |
| `source` | Optional URL of a `.bib` file. If omitted, DBLP is used. |

```text
https://bibtexviz.github.io/?researcher=Jane%20Doe&source=https://example.org/publications.bib
```

The server hosting the `.bib` file must allow cross-origin requests (CORS).

## Reading the chart

<img src="static/images/publication_schema.png" alt="Elements of a publication square: badges, awards, ranking, citations, author position, and venue" width="600">

Within each year, publications are sorted by type, in the order of the table below, and then:

- **Journals:** by quartile and, within the same quartile, by relative position in their category (`9/131` goes before `23/128`). It is read from the `jcr` field. For SJR, it is estimated from the SJR values of the journals in each category.
- **Conferences and workshops:** awarded publications first, then runner-ups, then the rest. Within each group, by ICORE ranking.
- **Others:** awarded publications first, then runner-ups, then the rest. The PhD thesis always goes before books.

Ties are resolved by fewer authors, then by the researcher's position among the authors, and finally by date.

With **⋮ → Sort by citations**, they are sorted by total citations instead, regardless of their type.

The type is inferred from the BibTeX entry:

| Type | BibTeX entry |
|---|---|
| Book or PhD thesis | `@book`, `@phdthesis` |
| Journal | `@article` |
| International conference | `@inproceedings` |
| International workshop | `@inproceedings` with "Workshop" or "WS" in `booktitle` |
| National conference | Any entry with `scope = {national}` |
| Data and artifacts | `@misc` with `publisher = {Zenodo}` |
| Editorship | `@proceedings` |
| Informal and other | Everything else, including `@article` with `journal = {CoRR}` |

## BibTeX fields

Besides the standard fields, BibTexViz recognizes these optional ones:

| Field | Purpose | Example |
|---|---|---|
| `jcr` | JCR quartile, optionally followed by the position in the category and other details. Must start with the quartile. | `{Q1 (9/131) Computer Science, Software Engineering}` |
| `issn` | Journal ISSN, used to find its SJR quartile | `{0164-1212}` |
| `ranking` | Conference ranking, used when ICORE has none | `{B}` |
| `calification` | Text shown as the ranking of other publications | `{Cum Laude}` |
| `scope` | Marks a publication as national | `{national}` |
| `track` | Conference track or paper type | `{Tool}` |
| `awards` | Comma-separated awards | `{Best Paper Award, Best Presentation Award}` |
| `badges` | Comma-separated badges: `external collaboration` 👥, `industry collaboration` 🏢, `international stay result` 🗺️ | `{external collaboration}` |
| `issuetitle` | Title of the journal's special issue | `{Special Issue on Data Visualization}` |

For example:

```bibtex
@article{doe2025example,
  author  = {Jane Doe and John Smith},
  title   = {An Example Publication},
  journal = {Journal of Systems and Software},
  year    = {2025},
  month   = mar,
  doi     = {10.1000/example},
  issn    = {0164-1212},
  jcr     = {Q2 (40/128) Computer Science, Software Engineering},
  badges  = {external collaboration, industry collaboration}
}
```

## Rankings

### Journals: JCR or SJR

Choose the source in **⋮ → Journal ranking**.

| | JCR (default) | SJR |
|---|---|---|
| Source | The `jcr` field of each entry | [SCImago Journal Rank](https://www.scimagojr.com/) data included in this repository |
| `Q1`–`Q4` | Quartile written in the field | Best quartile of the journal among its categories |
| `-` | Empty field, `jcr = {}` (not indexed) | Journal not in SCImago, or without a quartile |
| `?` | No `jcr` field (unknown) | Journal could not be identified |

JCR has no free public API, so its quartiles must be added by hand.

For SJR, each journal is matched by its `issn` field, then by its exact name, and finally by the ISSN that OpenAlex returns for the DOI. The edition of the publication year is used. If it is missing, the closest earlier edition is used, or the earliest one available. The publication details show which edition was applied.

The publication details show both the JCR and the SJR information when available, whichever one the chart is using.

> [!NOTE]
> SJR and JCR quartiles are not interchangeable. They use different databases, categories, and metrics, so the same journal can have different quartiles.

### Conferences: ICORE

Conferences and workshops are matched by name or acronym against the [ICORE/CORE rankings](https://portal.core.edu.au/conf-ranks/), using the latest edition available up to the publication year. Unranked conferences show `-`, unless the entry has a `ranking` field.

## Citations

**Show citations** displays two numbers per publication, such as `42 / 35`: total citations, and citations excluding self-citations. A self-citation is a citing work that shares at least one author with the cited one.

Publications need a DOI. The counts depend on OpenAlex's coverage and author identification, so treat them as estimates. They are cached in the browser for seven days.

## Development

### Running locally

There is no build step. Serve the repository root with any static web server:

```bash
git clone https://github.com/bibtexviz/bibtexviz.github.io.git
cd bibtexviz.github.io
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Do not open `index.html` directly from disk: the browser would block the conference rankings and the help page. An internet connection is needed for the libraries loaded from CDNs, DBLP, and OpenAlex.

### Project structure

```text
index.html                    Main page
resources/
  core_rankings/              ICORE/CORE editions (CORE<year>.csv)
  scimago_sjr/                Original SCImago files, input of build_sjr.py (not in Git)
  sjr_rankings/               Reduced SJR files used by the app (generated)
static/
  css/, images/, vendor/      Styles, images, and third-party libraries
  html/about.html             Contents of the "About / Help" tab
  js/
    main.js                   Form, URL parameters, and BibTeX processing
    drawPublications.js       Chart, legend, and publication details (D3.js)
    viewOptions.js            Options of the ⋮ menu
    dblp.js                   Publications from DBLP (SPARQL endpoint)
    icore.js                  Conference rankings
    sjr.js                    Journal SJR quartiles
    citations.js              Citation counts from OpenAlex
    persistence.js            Image and PDF export
    utils.js                  Names, venues, types, and other helpers
CHANGELOG.md                  Changes in each version
tools/
  build_sjr.py                Generates resources/sjr_rankings/
```

### Scripts

#### `tools/build_sjr.py`: update the SJR data

The original SCImago files are too large to load in the browser. This script keeps only the ISSNs, title, SJR value, best quartile, and categories of each journal, and leaves out conference proceedings. It needs Python 3 and no additional packages.

To add a new edition:

1. Download the year's CSV from [SCImago](https://www.scimagojr.com/journalrank.php) in a browser.
2. Save it in `resources/scimago_sjr/`. The file name must contain the year, as in `scimagojr 2025.csv`.
3. Run the script from any directory:

   ```bash
   python3 tools/build_sjr.py
   ```

It processes every CSV in `resources/scimago_sjr/`, writes `resources/sjr_rankings/SJR<year>.js`, and updates `index.js`, the list of editions the app reads. No code changes are needed. Editions generated earlier are kept even if their original file is not present. The original files are not used by the app and are excluded from Git because of their size.

The output is JavaScript rather than CSV so that it also loads when `index.html` is opened from disk. When you update the data, update the retrieval date in the SCImago citation, both in [Data sources](#data-sources) and in `static/html/about.html`.

### Adding an ICORE edition

1. Export the edition as CSV from the [ICORE portal](https://portal.core.edu.au/conf-ranks/) and save it as `resources/core_rankings/CORE<year>.csv`, with the same columns as the existing files.
2. Add the year to the `editions` array in `static/js/icore.js`.

### Releasing a version

1. Move the *Unreleased* entries of [CHANGELOG.md](CHANGELOG.md) to a new version with its date.
2. Update the version number at the end of `static/html/about.html`.
3. Change the `?v=` value of the modified scripts in `index.html`, so that browsers do not use cached copies.

## Contributing

Bug reports, suggestions, and pull requests are welcome through [GitHub Issues](https://github.com/bibtexviz/bibtexviz.github.io/issues).

## Citing BibTexViz

If you use BibTexViz in your research, please cite [its article in ERCIM News](https://ercim-news.ercim.eu/en144/special/bibtexviz-visualizing-research-productivity-with-open-science-data):

```bibtex
@article{Horcas2026_BibTexViz,
  author       = {José Miguel Horcas},
  journal      = {ERCIM News},
  issuetitle   = {Special Theme on Advancing Open Science},
  title        = {BibTexViz: Visualizing Research Productivity with Open Science Data},
  year         = {2026},
  month        = apr,
  volume       = {2026},
  number       = {144},
  pages        = {10--12},
  url          = {https://ercim-news.ercim.eu/en144/special/bibtexviz-visualizing-research-productivity-with-open-science-data}
}
```

## Data sources

- [DBLP](https://dblp.org/): publications.
- [OpenAlex](https://openalex.org/): citations and journal ISSNs.
- [ICORE](https://portal.core.edu.au/conf-ranks/): conference rankings.
- SCImago, (n.d.). *SJR — SCImago Journal & Country Rank* [Portal]. Retrieved December 24, 2026, from <https://www.scimagojr.com>: journal rankings. SCImago allows this information to be used for **non-commercial purposes** as long as it is cited.

## License

The BibTexViz code is distributed under the [GNU General Public License v3.0](LICENSE). Third-party data and libraries remain subject to their own terms.
