/**
 * Carga las publicaciones de un investigador desde DBLP usando su endpoint SPARQL.
 *
 * Por qué SPARQL: dblp.org está protegido por un desafío anti-bot (Anubis) que un fetch
 * cross-origin no puede superar. https://sparql.dblp.org no lo está y permite CORS.
 * Esquema RDF: https://dblp.org/rdf/docu/
 */
const DBLP_SPARQL_ENDPOINT = 'https://sparql.dblp.org/sparql';
const DBLP_PREFIX = 'PREFIX dblp: <https://dblp.org/rdf/schema#>\n';
const DBLP_TIMEOUT_MS = 30000;

class DblpError extends Error {
    constructor(code, message) { super(message); this.name = 'DblpError'; this.code = code; }
}

// Literal SPARQL seguro a partir de texto del usuario
const sparqlLiteral = s => '"' + String(s).replace(/[\r\n\t]/g, ' ').replace(/[\\"]/g, '\\$&') + '"';

async function dblpSparql(query, fetchFn = fetch) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), DBLP_TIMEOUT_MS);
    try {
        // POST x-www-form-urlencoded + Accept: petición "simple" de CORS (sin preflight)
        const r = await fetchFn(DBLP_SPARQL_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/sparql-results+json' },
            body: new URLSearchParams({ query }).toString(),
            signal: ctrl.signal,
        });
        if (!r.ok) throw new DblpError('network', `HTTP ${r.status}`);
        return (await r.json()).results.bindings;
    } catch (e) {
        throw e instanceof DblpError ? e : new DblpError('network', e.message || String(e));
    } finally { clearTimeout(timer); }
}

const val = (row, k) => row[k]?.value;

// "Jaime Arias" -> variantes tal cual / Title Case, con y sin sufijo de homónimo de DBLP ("Jaime Arias 0001")
function nameVariants(name) {
    const clean = name.trim().replace(/\s+/g, ' ');
    const titled = clean.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
    const base = [...new Set([clean, titled])];
    const out = [];
    for (const b of base) {
        out.push(b);
        for (let i = 1; i <= 9; i++) out.push(`${b} ${String(i).padStart(4, '0')}`);
    }
    return out;
}

/** Busca perfiles de DBLP con ese nombre. Devuelve [{iri, pid, name, count}] ordenado por nº de publicaciones. */
async function findDblpPersons(name, fetchFn) {
    const query = DBLP_PREFIX + `SELECT ?person (SAMPLE(?pn) AS ?pname) (COUNT(DISTINCT ?pub) AS ?n) WHERE {
  VALUES ?name { ${nameVariants(name).map(sparqlLiteral).join(' ')} }
  ?person dblp:creatorName ?name .
  OPTIONAL { ?person dblp:primaryCreatorName ?pn }
  OPTIONAL { ?pub dblp:authoredBy ?person }
} GROUP BY ?person ORDER BY DESC(?n)`;
    const rows = await dblpSparql(query, fetchFn);
    return rows
        .map(r => ({ iri: val(r, 'person'), name: val(r, 'pname') || name, count: parseInt(val(r, 'n'), 10) || 0 }))
        .filter(p => /^https:\/\/dblp\.org\/pid\/[\w\/:.-]+$/.test(p.iri || ''))
        .map(p => ({ ...p, pid: p.iri.replace('https://dblp.org/pid/', '') }));
}

/** Añade a cada candidato el rango de años y la afiliación principal, si DBLP los tiene (best-effort). */
async function enrichDblpPersons(persons, fetchFn) {
    const values = persons.map(p => `<${p.iri}>`).join(' ');   // los IRIs ya se validaron en findDblpPersons
    const yearsQuery = DBLP_PREFIX + `PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
SELECT ?person (MIN(?yr) AS ?minYear) (MAX(?yr) AS ?maxYear) WHERE {
  VALUES ?person { ${values} }
  ?pub dblp:authoredBy ?person ; dblp:yearOfPublication ?y .
  BIND(xsd:integer(STR(?y)) AS ?yr)
} GROUP BY ?person`;
    const affQuery = DBLP_PREFIX + `SELECT ?person (SAMPLE(?a) AS ?aff) WHERE {
  VALUES ?person { ${values} }
  ?person dblp:hasAffiliation ?af . ?af a dblp:PrimaryAffiliation ; dblp:affiliationInstitutionRawString ?a .
} GROUP BY ?person`;
    const [years, affs] = await Promise.allSettled([dblpSparql(yearsQuery, fetchFn), dblpSparql(affQuery, fetchFn)]);
    const byIri = new Map(persons.map(p => [p.iri, p]));
    if (years.status === 'fulfilled') for (const r of years.value) {
        const p = byIri.get(val(r, 'person'));
        if (p) { p.minYear = parseInt(val(r, 'minYear'), 10) || null; p.maxYear = parseInt(val(r, 'maxYear'), 10) || null; }
    }
    if (affs.status === 'fulfilled') for (const r of affs.value) {
        const p = byIri.get(val(r, 'person'));
        if (p) p.affiliation = val(r, 'aff') || null;
    }
    return persons;
}

async function fetchDblpPublications(personIri, fetchFn) {
    const pubsQuery = DBLP_PREFIX + `SELECT ?pub
  (SAMPLE(?t) AS ?title) (SAMPLE(?y) AS ?year) (SAMPLE(?m) AS ?month) (SAMPLE(?pg) AS ?pages)
  (SAMPLE(?d) AS ?doi) (SAMPLE(?u) AS ?url) (SAMPLE(?bt) AS ?btype) (SAMPLE(?jv) AS ?jvol)
  (SAMPLE(?ji) AS ?jissue) (SAMPLE(?sv) AS ?svol) (SAMPLE(?pn) AS ?pnumber) (SAMPLE(?bk) AS ?booktitle)
  (SAMPLE(?jt) AS ?journal) (SAMPLE(?st) AS ?series) (SAMPLE(?pb) AS ?publisher) (SAMPLE(?sc) AS ?school)
WHERE {
  ?pub dblp:authoredBy <${personIri}> .
  OPTIONAL { ?pub dblp:title ?t }
  OPTIONAL { ?pub dblp:yearOfPublication ?y }
  OPTIONAL { ?pub dblp:monthOfPublication ?m }
  OPTIONAL { ?pub dblp:pagination ?pg }
  OPTIONAL { ?pub dblp:doi ?d }
  OPTIONAL { ?pub dblp:primaryDocumentPage ?u }
  OPTIONAL { ?pub dblp:bibtexType ?bt }
  OPTIONAL { ?pub dblp:publishedInJournalVolume ?jv }
  OPTIONAL { ?pub dblp:publishedInJournalIssue ?ji }
  OPTIONAL { ?pub dblp:publishedInSeriesVolume ?sv }
  OPTIONAL { ?pub dblp:publicationNumber ?pn }
  OPTIONAL { ?pub dblp:publishedInBook ?bk }
  OPTIONAL { ?pub dblp:publishedInStream ?js . ?js a ?jcls ; dblp:primaryStreamTitle ?jt .
             FILTER(?jcls IN (dblp:Journal, dblp:Repository)) }
  OPTIONAL { ?pub dblp:publishedInStream ?ss . ?ss a dblp:Series ; dblp:primaryStreamTitle ?st }
  OPTIONAL { ?pub dblp:publishedBy ?pb }
  OPTIONAL { ?pub dblp:thesisAcceptedBySchool ?sc }
} GROUP BY ?pub`;
    const authorsQuery = DBLP_PREFIX + `SELECT ?pub ?ord ?aname WHERE {
  ?pub dblp:authoredBy <${personIri}> ; dblp:hasSignature ?sig .
  ?sig a dblp:AuthorSignature ; dblp:signatureOrdinal ?ord ; dblp:signatureDblpName ?aname .
}`;
    const [pubs, sigs] = await Promise.all([dblpSparql(pubsQuery, fetchFn), dblpSparql(authorsQuery, fetchFn)]);
    const authors = new Map();
    for (const s of sigs) {
        const k = val(s, 'pub');
        if (!authors.has(k)) authors.set(k, []);
        authors.get(k).push({ ord: parseInt(val(s, 'ord'), 10) || 0, name: val(s, 'aname').replace(/\s\d{4}$/, '') });
    }
    return pubs.map(r => ({ row: r, authors: (authors.get(val(r, 'pub')) || []).sort((a, b) => a.ord - b.ord).map(a => a.name) }));
}

// ---------- RDF -> BibTeX ----------
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const BIB_TYPES = new Set(['article', 'inproceedings', 'incollection', 'book', 'phdthesis', 'mastersthesis', 'proceedings', 'misc']);

const bibValue = s => {
    s = String(s).replace(/\s+/g, ' ').trim();
    let depth = 0;
    for (const c of s) { depth += c === '{' ? 1 : c === '}' ? -1 : 0; if (depth < 0) break; }
    return depth === 0 ? s : s.replace(/[{}]/g, '');   // llaves desbalanceadas romperían el .bib
};

function publicationToBibtex({ row, authors }) {
    const iri = val(row, 'pub');
    const key = 'DBLP:' + iri.replace('https://dblp.org/rec/', '');
    let type = (val(row, 'btype') || '').split('#').pop().toLowerCase();
    if (!BIB_TYPES.has(type)) type = val(row, 'journal') ? 'article' : 'misc';

    let title = (val(row, 'title') || '').trim();
    if (title.endsWith('.') && !title.endsWith('..')) title = title.slice(0, -1);   // DBLP añade un punto final
    const doi = (val(row, 'doi') || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').toLowerCase();
    const m = (val(row, 'month') || '').match(/(\d{1,2})/);
    const month = m && +m[1] >= 1 && +m[1] <= 12 ? MONTHS[+m[1] - 1] : null;
    const pages = (val(row, 'pages') || val(row, 'pnumber') || '').replace(/\s*[-–]+\s*/g, '--');

    // [campo, valor, bare?]  (month es una macro de BibTeX: va sin llaves)
    const fields = [
        ['author', authors.join(' and ')],
        ['title', title],
        ['journal', type === 'article' ? val(row, 'journal') : null],
        ['booktitle', type !== 'article' ? val(row, 'booktitle') : null],
        ['series', val(row, 'series')],
        ['volume', val(row, 'jvol') || val(row, 'svol')],
        ['number', val(row, 'jissue')],
        ['pages', pages],
        ['publisher', val(row, 'publisher')],
        ['school', val(row, 'school')],
        ['year', val(row, 'year')],
        ['month', month, true],
        ['doi', doi],
        ['url', doi ? null : val(row, 'url')],
    ].filter(([, v]) => v)
     .map(([k, v, bare]) => `  ${k.padEnd(12)} = ${bare ? v : `{${bibValue(v)}}`}`);
    return `@${type}{${key},\n${fields.join(',\n')}\n}`;
}

/**
 * Obtiene todas las publicaciones de un investigador de DBLP como texto BibTeX.
 * @param {string} authorName Nombre tal y como figura en DBLP (p. ej. "José Miguel Horcas")
 * @param {{fetchFn?: Function, choose?: (candidates: Array) => Promise<Object|null>}} [options]
 *        choose: si hay varios perfiles con ese nombre se llama con la lista de candidatos
 *        ({pid, name, count, minYear, maxYear, affiliation}) y debe devolver el elegido, o null para cancelar.
 *        Sin choose se usa el perfil con más publicaciones.
 * @returns {Promise<{bibtex:string, pid:string, name:string, count:number, others:number, chosenByUser:boolean}>}
 * @throws {DblpError} code 'not_found' | 'empty' | 'network' | 'cancelled'
 */
async function getAuthorBibtex(authorName, { fetchFn = fetch, choose } = {}) {
    const persons = await findDblpPersons(authorName, fetchFn);
    if (!persons.length) throw new DblpError('not_found', `Researcher "${authorName}" not found in DBLP. Please upload a .bib file.`);

    // Perfiles sin publicaciones (p. ej. alias) no aportan nada al elegir
    const withPubs = persons.filter(p => p.count > 0);
    const candidates = withPubs.length ? withPubs : persons;

    let best = candidates[0], chosenByUser = false;   // por defecto: el de más publicaciones
    if (candidates.length > 1 && typeof choose === 'function') {
        await enrichDblpPersons(candidates, fetchFn);
        best = await choose(candidates);
        if (!best) throw new DblpError('cancelled', 'Selection cancelled');
        chosenByUser = true;
    }

    const pubs = await fetchDblpPublications(best.iri, fetchFn);
    if (!pubs.length) throw new DblpError('empty', `No publications found in DBLP for "${authorName}". Please upload a .bib file.`);
    const bibtex = pubs.map(publicationToBibtex).join('\n\n') + '\n';
    return { bibtex, pid: best.pid, name: best.name, count: pubs.length, others: candidates.length - 1, chosenByUser };
}

if (typeof module !== 'undefined') module.exports = { getAuthorBibtex, publicationToBibtex, nameVariants, DblpError };
