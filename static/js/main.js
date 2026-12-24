let bibtexContent = "";
let currentPublications = [];   // publicaciones cargadas, para redibujar al cambiar de ranking
let renderId = 0;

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
        const svgElement = buildExportSvg('#chart');
        const blob = serializeToSVG(svgElement);
        svgElement.parentNode.remove();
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

    // BibTeX field names are case-insensitive (e.g., HAL exports use TITLE, AUTHOR, ...),
    // so normalize them to lowercase before accessing them
    publicationsJSON.forEach(pub => {
      if (pub.entryTags) {
        pub.entryTags = Object.fromEntries(
          Object.entries(pub.entryTags).map(([key, value]) => [key.toLowerCase(), value])
        );
      }
    });
    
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
        relativePosition: getRelativePosition(pub.entryTags?.jcr),
        jcr: pub.entryTags?.jcr || '',
        issn: pub.entryTags?.issn || '',
        icore: icoreRanking?.rank || null,
        authorPosition: findAuthorPosition(authors, researcherName),
        acronym: entryType === 'book' ? 'Book' : (entryType === 'phdthesis' ? 'PhD Thesis' : (publicationType === 'dataArtifacts' ? publisher : getAcronymOrTruncate(journal || booktitle || '', 25, customAcronyms))),
        track: capitalizeFirstLetter(pub.entryTags?.track) || '',
        awards: pub.entryTags?.awards ? pub.entryTags.awards.split(',').map(a => a.trim()) : [],
        badges: pub.entryTags?.badges || '',
        doi: formatDoiUrl(pub.entryTags?.doi || pub.entryTags?.url || ''),
        year: year,
        month: getMonthName(pub.entryTags?.month) || null,
        date: pub.entryTags?.month && year ? `${year}-${getMonthNumber(pub.entryTags.month.trim().replace(/\.$/, '')) || '01'}-01` : `${year}-01-01`,
        publisher: normalizeAccents(publisher) || null,
        abstract: pub.entryTags?.abstract || '',
        keywords: pub.entryTags?.keywords ? pub.entryTags.keywords.split(',').map(k => k.trim()).join(', ') : '',
        address: pub.entryTags?.address || '',
        volume: pub.entryTags?.volume || '',
        calification: pub.entryTags?.calification || '',
        pages: pub.entryTags?.pages || '',
        issuetitle: pub.entryTags?.issuetitle || '',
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

/**
 * Muestra un diálogo con los perfiles de DBLP que comparten nombre y devuelve el elegido (o null si se cancela).
 * Los textos proceden de DBLP, por eso se insertan siempre con textContent.
 */
function pickDblpAuthor(candidates, researcherName) {
    return new Promise(resolve => {
        const el = document.getElementById('dblpPickerModal');
        const list = document.getElementById('dblpPickerList');
        document.getElementById('dblpPickerIntro').textContent =
            `${candidates.length} DBLP profiles match "${researcherName}". Select yours:`;
        list.replaceChildren();
        const modal = bootstrap.Modal.getOrCreateInstance(el);
        let chosen = null;

        candidates.forEach(c => {
            const item = document.createElement('div');
            item.className = 'list-group-item d-flex justify-content-between align-items-center gap-3';

            const info = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = c.name;
            const details = document.createElement('div');
            details.className = 'small text-muted';
            const years = c.minYear ? (c.minYear === c.maxYear ? `${c.minYear}` : `${c.minYear}–${c.maxYear}`) : null;
            details.textContent = [`${c.count} publication${c.count === 1 ? '' : 's'}`, years, c.affiliation]
                .filter(Boolean).join(' · ');
            info.append(title, details);

            const actions = document.createElement('div');
            actions.className = 'd-flex align-items-center gap-2 flex-shrink-0';
            const link = document.createElement('a');
            link.href = `https://dblp.org/pid/${c.pid}.html`;
            link.target = '_blank'; link.rel = 'noopener';
            link.className = 'small';
            link.textContent = 'View on DBLP';
            const select = document.createElement('button');
            select.type = 'button';
            select.className = 'btn btn-sm btn-primary';
            select.textContent = 'Select';
            select.addEventListener('click', () => { chosen = c; modal.hide(); });
            actions.append(link, select);

            item.append(info, actions);
            list.append(item);
        });

        el.addEventListener('hidden.bs.modal', () => resolve(chosen), { once: true });
        modal.show();
    });
}

async function loadFromDblp(researcherName) {
    const button = document.querySelector('#dataForm button[type="submit"]');
    const notice = document.getElementById('dblpNotice');
    const label = button ? button.textContent : '';
    if (button) { button.disabled = true; button.textContent = 'Loading from DBLP…'; }
    if (notice) notice.textContent = '';
    try {
        const result = await getAuthorBibtex(researcherName, { choose: candidates => pickDblpAuthor(candidates, researcherName) });
        loadBibtex(result.bibtex, researcherName);
        if (notice) {
            // Se informa del perfil usado para que el usuario pueda comprobar que es el suyo (homónimos)
            const link = document.createElement('a');
            link.href = `https://dblp.org/pid/${result.pid}.html`;
            link.target = '_blank'; link.rel = 'noopener';
            link.textContent = result.name;
            notice.append(`Loaded ${result.count} publications from DBLP profile: `, link,
                result.others > 0 && !result.chosenByUser ? ` (${result.others} other profile(s) share this name; if this is not you, upload your .bib file)` : '');
        }
    } catch (error) {
        if (error.code === 'cancelled') return;   // el usuario cerró el diálogo de selección
        console.error('DBLP error:', error);
        alert(error.code === 'network' || !error.code
            ? `Could not load the publications from DBLP (${error.message}). Please upload a .bib file.`
            : error.message);
    } finally {
        if (button) { button.disabled = false; button.textContent = label; }
    }
}

/**
 * Dibuja las publicaciones cargadas con el ranking de revistas elegido en el menú (JCR o SJR).
 */
async function renderPublications() {
    if (!currentPublications.length) return;
    const id = ++renderId;
    const status = document.getElementById('rankingStatus');
    let publications = currentPublications, source = 'JCR', message = '';

    if (window.viewOptions?.ranking === 'SJR') {
        status.textContent = 'Loading SJR…';
        try {
            publications = await withSjrQuartiles(currentPublications);
            source = 'SJR';
            message = 'Journal ranking: SJR';
        } catch (error) {
            console.error('SJR error:', error);
            message = 'SJR data unavailable, showing JCR';
        }
        if (id !== renderId) return;   // mientras tanto se cambió de opción o de .bib
    }
    status.textContent = message;

    const sortByCitations = !!window.viewOptions?.sortByCitations;
    const draw = () => {
        drawChart(publications.map(p => ({ ...p, citations: window.getCitations?.(p) })),
            "#chart", "#legend", source, sortByCitations);
        window.reapplyCitations?.();
    };
    draw();
    // Ordenar por citas necesita los datos de OpenAlex: se dibuja ya y se reordena cuando llegan
    if (sortByCitations && !window.citationsLoaded()) {
        await window.loadCitations(publications);
        if (id === renderId) draw();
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
        currentPublications = processedPublications;
        window.resetCitations?.();
        renderPublications();
    } else {
        alert('No valid entries were found in the .bib file.');
    }
}