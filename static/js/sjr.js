// Cuartiles SJR (SCImago Journal Rank) como alternativa al JCR. Solo se cargan datos si se elige SJR en el menú.
// Los datos se generan con tools/build_sjr.py; son scripts (no CSV) para que funcionen también desde file://. La revista se identifica, por este orden, por:
//   1) el campo issn del .bib; 2) el título exacto (normalizado); 3) el ISSN que da OpenAlex a partir del DOI
//      (imprescindible con DBLP, que abrevia los nombres de las revistas y no incluye el ISSN).
(function () {
    const DIR = 'resources/sjr_rankings';
    const CACHE_KEY = 'bibtexviz:doi-issn:v1';
    const editions = {};    // año -> Promise<{ byIssn, byTitle }>
    let yearsPromise = null;

    const issnsOf = s => (String(s || '').toUpperCase().match(/\d{4}-?\d{3}[\dX]/g) || []).map(i => i.replace('-', ''));
    const doiOf = s => (String(s || '').match(/10\.\d{4,9}\/[^\s"<>]+/i) || [''])[0].toLowerCase();
    const titleKey = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f{}\\]/g, '').toLowerCase()
        .replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '');

    async function getOk(url) {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}: ${url}`);
        return r;
    }

    // Carga un fichero de datos, que deja su contenido en window.sjrData[key]
    function loadData(file, key) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = `${DIR}/${file}`;
            script.onload = () => {
                script.remove();
                const data = window.sjrData?.[key];
                if (data === undefined) return reject(new Error(`Invalid data: ${file}`));
                delete window.sjrData[key];
                resolve(data);
            };
            script.onerror = () => { script.remove(); reject(new Error(`Could not load ${file}`)); };
            document.head.append(script);
        });
    }

    // Si una carga falla no se memoriza, para poder reintentarlo
    function loadYears() {
        return yearsPromise ??= loadData('index.js', 'years')
            .catch(e => { yearsPromise = null; throw e; });
    }

    function loadEdition(year) {
        return editions[year] ??= loadData(`SJR${year}.js`, year).then(text => {
            const byIssn = new Map(), byTitle = new Map();
            const rows = d3.csvParse(text);
            for (const row of rows) {
                for (const i of row.issn.split(' ')) if (i) byIssn.set(i, row);
                const key = titleKey(row.title);
                byTitle.set(key, byTitle.has(key) ? null : row);   // título repetido: ambiguo, no se usa
            }
            return { byIssn, byTitle, rows, categories: new Map() };
        }).catch(e => { delete editions[year]; throw e; });
    }

    // Mejor posición relativa (puesto / total) de la revista entre sus categorías, según su valor SJR. SCImago no la
    // publica, así que es aproximada: solo se usa para ordenar revistas del mismo cuartil, no se muestra
    function relativePosition(row, { rows, categories }) {
        const names = row.categories.split('; ').map(c => c.match(/^(.*) \(Q[1-4]\)$/)?.[1]).filter(Boolean);
        return Math.min(...names.map(name => {
            if (!categories.has(name)) {
                categories.set(name, rows.filter(r => `; ${r.categories}`.includes(`; ${name} (Q`)).map(r => +r.sjr));
            }
            const values = categories.get(name);
            return (values.filter(v => v > +row.sjr).length + 1) / values.length;
        }));
    }

    // Edición del año de publicación; si no existe, la anterior más próxima; si tampoco, la posterior más próxima
    const editionFor = (year, years) =>
        years.filter(y => y <= year).sort((a, b) => b - a)[0] ?? Math.min(...years);

    // Devuelve { doi: [issn, ...] } con los DOI resueltos (caché por navegador: el ISSN de un artículo no cambia)
    async function issnsFromDois(dois) {
        let cache = {};
        try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { /* sin caché */ }
        const todo = [...new Set(dois)].filter(d => !cache[d]);
        try {
            const key = localStorage.getItem('bibtexviz:openalexKey');
            for (let i = 0; i < todo.length; i += 100) {
                const filter = todo.slice(i, i + 100).map(d => (d.includes(',') ? `"${d}"` : d)).join('|');
                const r = await getOk(`https://api.openalex.org/works?filter=doi:${encodeURIComponent(filter)}` +
                    `&per_page=100&select=doi,primary_location${key ? `&api_key=${encodeURIComponent(key)}` : ''}`);
                for (const w of (await r.json()).results || []) {
                    const issns = issnsOf((w.primary_location?.source?.issn || []).join(' '));
                    if (issns.length) cache[doiOf(w.doi)] = issns;
                }
            }
            localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
        } catch (e) {
            console.warn('ISSN lookup in OpenAlex failed:', e);   // esas revistas quedan como desconocidas (?)
        }
        return cache;
    }

    /**
     * Devuelve una copia de las publicaciones con el cuartil SJR en "quartile" y el detalle en "sjr".
     * '-' = la revista no está en SCImago (o no tiene cuartil); '?' = no se ha podido identificar la revista.
     */
    window.withSjrQuartiles = async function (publications) {
        const isJournal = p => p.type === 'journal';
        const years = await loadYears();
        const needed = [...new Set(publications.filter(isJournal).map(p => editionFor(p.year, years)))];
        const data = Object.fromEntries(await Promise.all(needed.map(async y => [y, await loadEdition(y)])));

        const find = (p, issns) => {
            const ed = data[editionFor(p.year, years)];
            return issns.map(i => ed.byIssn.get(i)).find(Boolean);
        };
        const rows = new Map(), unresolved = [];
        for (const p of publications.filter(isJournal)) {
            const row = find(p, issnsOf(p.issn)) || data[editionFor(p.year, years)].byTitle.get(titleKey(p.journal));
            if (row) rows.set(p, row); else unresolved.push(p);
        }
        const dois = unresolved.map(p => doiOf(p.doi)).filter(Boolean);
        const byDoi = dois.length ? await issnsFromDois(dois) : {};

        const identified = new Set();
        for (const p of unresolved) {
            const issns = byDoi[doiOf(p.doi)] || [];
            const row = find(p, issns);
            if (row) rows.set(p, row);
            else if (issns.length || issnsOf(p.issn).length) identified.add(p);
        }

        return publications.map(p => {
            const row = rows.get(p);
            if (!row) return { ...p, quartile: identified.has(p) ? '-' : '?', relativePosition: Infinity, sjr: '' };
            const edition = editionFor(p.year, years);
            return {
                ...p,
                relativePosition: relativePosition(row, data[edition]),
                quartile: /^Q[1-4]$/.test(row.quartile) ? row.quartile : '-',
                sjr: `${row.quartile} – ${row.categories}. SJR: ${row.sjr || '-'}. Edition: ${edition}` +
                    (edition === p.year ? '' : ` (${p.year} not available)`),
            };
        });
    };
})();
