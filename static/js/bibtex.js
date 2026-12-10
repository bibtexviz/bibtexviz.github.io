const bibtexReference = `@article{Horcas2026_BibTexViz,
  author       = {José Miguel Horcas},
  journal      = {ERCIM News},
  specialissue = {Special Theme on Advancing Open Science},
  title        = {BibTexViz: Visualizing Research Productivity with Open Science Data},
  year         = {2026},
  month        = apr,
  volume       = {2026},
  number       = {144},
  pages        = {10--12},
  url          = {https://ercim-news.ercim.eu/en144/special/bibtexviz-visualizing-research-productivity-with-open-science-data},
  jcr          = {Q4 (183/185) Computer Science, Interdisciplinary Applications. Impact factor: 0.2},
  abstract     = {As the research community increasingly embraces Open Science, the need for transparent and accessible tools to understand academic productivity has become more pressing. BibTexViz bridges the gap between raw bibliographic data and insightful visual analytics, enabling researchers to explore their career trajectories while aligning with the principles of the CoARA and DORA initiatives.}
}`;

document.addEventListener("click", async (event) => {
    const button = event.target.closest(".copy-bibtex");

    if (!button) return;

    try {
        await navigator.clipboard.writeText(bibtexReference);

        const originalText = button.innerHTML;
        button.innerHTML = "✓ Copied!";
        button.disabled = true;

        setTimeout(() => {
            button.innerHTML = originalText;
            button.disabled = false;
        }, 2000);

    } catch (error) {
        console.error("Error copying BibTeX:", error);
        button.textContent = "Copy failed";
    }
});