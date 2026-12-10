let bibtexContent = "";

const customAcronyms = {
    "Journal of Systems and Software": "J. Syst. Softw.",
    "Science of Computer Programming": "Sci. Comput. Program.",
    "IEEE Transactions on Software Engineering": "IEEE Trans. Softw. Eng.",
    "Software and Systems Modeling": "Softw. Syst. Model.",
    "Information and Software Technology": "Inf. Softw. Technol.",
    "IEEE Latin America Transactions": "IEEE Latin America Trans.",
    "Knowledge-Based Systems": "Knowl. Based Syst.",
    "Ad Hoc Networks": "Ad Hoc Networks",
    "Journal of Software: Evolution and Process": "J. Softw. Evol. Process",
    "Computers & Security": "Comput. Secur.",
    "Sensors": "Sensors",
    "ERCIM News": "ERCIM News",
    "Scientific Data": "Scientific Data",
};


    document.addEventListener('DOMContentLoaded', async() => {
        if (window.coreRankingsReady) {
            await window.coreRankingsReady;
        }

        const form = document.getElementById('dataForm');
        const chart = document.getElementById('chart');

        // Dibuja el gráfico inicial con los datos de ejemplo
        //drawChart(examplePublications, "#chart");

        // Manejar el envío del formulario
        form.addEventListener('submit', (event) => {
        event.preventDefault();
        event.stopPropagation();

        if (!form.checkValidity()) {
            form.classList.add('was-validated');
            return;
        }

        const researcherName = document.getElementById('researcherName').value;
        const bibFile = document.getElementById('bibFile').files[0];

        // Sin .bib subido: se cargan las publicaciones desde DBLP (endpoint SPARQL)
        if (!bibFile) {
            loadFromDblp(researcherName);
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            loadBibtex(e.target.result, researcherName);
        };
        reader.onerror = () => {
            alert('Could not read the selected file.');
        };
        reader.readAsText(bibFile);
    });

    // Lógica para descargar el SVG
    document.getElementById('downloadSvg').addEventListener('click', (e) => {
        e.preventDefault();
        const svgContent = new XMLSerializer().serializeToString(chart);
        const blob = new Blob([svgContent], { type: 'image/svg+xml' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'publications.svg';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });
   
    document.getElementById('downloadBib').addEventListener('click', (e) => {
        e.preventDefault();
        if (!bibtexContent) {
            alert('No hay datos BibTeX para descargar.');
            return;
        }
        const blob = new Blob([bibtexContent], { type: 'application/x-bibtex' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'publications.bib';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });

    // --- Carga automática por parámetros URL ---
    const params = new URLSearchParams(window.location.search);
    const researcherNameParam = params.get("researcher");
    const sourceParam = params.get("source"); // URL a un .bib

    if (researcherNameParam) {
        // Rellena el campo para que el usuario no tenga que reescribirlo
        document.getElementById('researcherName').value = researcherNameParam;

        if (sourceParam) {
            fetch(sourceParam + (sourceParam.includes('?') ? '&' : '?') + "t=" + Date.now(), { cache: "no-store" })
                .then(response => {
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    return response.text();
                })
                .then(bibContent => loadBibtex(bibContent, researcherNameParam))
                .catch(err => {
                    console.error(err);
                    alert("Error loading the BibTeX file from the URL. Please upload the .bib file manually.");
                });
        }
        else {
            // Sin "source": se buscan las publicaciones en DBLP por nombre
            loadFromDblp(researcherNameParam);
        }
    }

});


/**
 * Processes the BibTeX content from a file and returns an array of processed publications.
 * @param {string} bibtexContent - The content of the .bib file as a string.
 * @param {string} researcherName - The name of the researcher to find their author position.
 * @returns {Array<Object>} An array of publication objects ready for D3.js, or an empty array if an error occurs.
 */
function processBibtexFile(bibtexContent, researcherName) {
  try {
    // Use bibtexParse to convert the content to a JSON array
    const publicationsJSON = bibtexParse.toJSON(bibtexContent);
    
    // Convert to a D3.js compatible format (this logic can be adjusted as needed)
    console.log("Parsed publication data:", publicationsJSON);

    const processedPublications = publicationsJSON.map(pub => {
      const booktitle = normalizeAccents(pub.entryTags?.booktitle || '');
      const year = parseInt(pub.entryTags?.year);
      const icoreRanking = booktitle ? getICORERanking(booktitle, getAcronymOrTruncate(booktitle, 50, customAcronyms), year) : null;
      if (icoreRanking) {
        if (!icoreRanking.rank || icoreRanking.rank === '-') {
            icoreRanking.rank = pub.entryTags?.ranking || '-';
        }
      }
      const isWorkshop = booktitle.toLowerCase().includes('workshop') || booktitle.toLowerCase().includes(' ws ');
      const entryType = pub.entryType.toLowerCase();
      const journal = normalizeAccents(pub.entryTags?.journal || '');
      const publisher = pub.entryTags?.publisher || '';
      const isNational = pub.entryTags?.scope === 'national' || '';
      const publicationType = getEntryType(entryType, journal, booktitle, isNational, isWorkshop, publisher);
      const authors = getAuthors(pub.entryTags?.author || '');

      return {
        type: publicationType,
        authors: authors,
        title: normalizeAccents(pub.entryTags?.title) || '',
        journal: journal,
        booktitle: booktitle,
        quartile: getQuartile(pub.entryTags?.jcr !== undefined ? pub.entryTags?.jcr : '?'),
        jcr: pub.entryTags?.jcr || '',
        icore: icoreRanking?.rank || null,
        authorPosition: findAuthorPosition(authors, researcherName),
        acronym: entryType === 'book' ? 'Book' : (entryType === 'phdthesis' ? 'PhD Thesis' : (publicationType === 'dataArtifacts' ? publisher : getAcronymOrTruncate(journal || booktitle || '', 25, customAcronyms))),
        track: capitalizeFirstLetter(pub.entryTags?.track) || '',
        awards: pub.entryTags?.awards ? pub.entryTags.awards.split(',').map(a => a.trim()) : [],
        badges: pub.entryTags?.badges || '',
        doi: formatDoiUrl(pub.entryTags?.doi || pub.entryTags?.url || ''),
        year: year,
        month: pub.entryTags?.month?.charAt(0).toUpperCase() + pub.entryTags?.month?.slice(1) || null,
        date: pub.entryTags?.month && year ? `${year}-${getMonthNumber(pub.entryTags?.month)}-01` : `${year}-01-01`,
        publisher: normalizeAccents(publisher) || null,
        abstract: pub.entryTags?.abstract || '',
        keywords: pub.entryTags?.keywords ? pub.entryTags.keywords.split(',').map(k => k.trim()).join(', ') : '',
        address: pub.entryTags?.address || '',
        volume: pub.entryTags?.volume || '',
        calification: pub.entryTags?.calification || '',
        pages: pub.entryTags?.pages || '',
        specialissue: pub.entryTags?.specialissue || '',
        bibtexContent: generateBibtex(pub),
      };
    });

    return processedPublications;

  } catch (error) {
    console.error("Error parsing the .bib file:", error);
    alert('Error processing the .bib file. Please check the format.');
    return [];
  }
}

async function loadFromDblp(researcherName) {
    const button = document.querySelector('#dataForm button[type="submit"]');
    const notice = document.getElementById('dblpNotice');
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Loading from DBLP…'; }
    if (notice) notice.textContent = '';
    try {
        const result = await getAuthorBibtex(researcherName);
        loadBibtex(result.bibtex, researcherName);
        if (notice) {
            // Se informa del perfil usado para que el usuario pueda comprobar que es el suyo (homónimos)
            const link = document.createElement('a');
            link.href = `https://dblp.org/pid/${result.pid}.html`;
            link.target = '_blank'; link.rel = 'noopener';
            link.textContent = result.name;
            notice.append(`Loaded ${result.count} publications from DBLP profile: `, link,
                result.others > 0 ? ` (${result.others} other profile(s) share this name; if this is not you, upload your .bib file)` : '');
        }
    } catch (error) {
        console.error('DBLP error:', error);
        alert(error.code === 'network' || !error.code
            ? `Could not load the publications from DBLP (${error.message}). Please upload a .bib file.`
            : error.message);
    } finally {
        if (button) { button.disabled = false; button.textContent = label; }
    }
}

function loadBibtex(content, researcherName) {
    // Caso típico: se guardó la página anti-bot de DBLP como .bib
    if (/^\s*<!doctype html|^\s*<html/i.test(content)) {
        alert('This file is an HTML page, not a BibTeX file. Please download the .bib again from DBLP using your browser.');
        return;
    }

    bibtexContent = content;
    const processedPublications = processBibtexFile(content, researcherName);

    if (processedPublications.length > 0) {
        console.log("Parsed publication data from .bib file:", processedPublications);
        drawChart(processedPublications, "#chart");
        window.resetCitations?.();
    } else {
        alert('No valid entries were found in the .bib file.');
    }
}