// Citas (totales / sin autocitas) bajo demanda con OpenAlex (CC0, con CORS).
// Una "autocita" es una cita de una obra que comparte al menos un autor (ID de OpenAlex) con la citada.
// Coste por publicación: 1 petición de lote (100 DOIs a la vez) + 1 petición ligera para las autocitas.
(function () {
    const API = 'https://api.openalex.org';
    const CACHE_KEY = 'bibtexviz:citations:v1';
    const TTL_MS = 7 * 24 * 3600 * 1000;   // las citas cambian poco: caché de 7 días por navegador
    const CONCURRENCY = 4;                 // sin clave OpenAlex permite 10 peticiones/s por IP
    const GLYPH = '“';

    const store = {
        load() { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch { return {}; } },
        save(m) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(m)); } catch { /* sin caché */ } },
    };

    const extractDoi = s => {
        const m = String(s || '').match(/10\.\d{4,9}\/[^\s"<>]+/i);
        return m ? m[0].toLowerCase() : null;
    };
    const shortId = id => String(id || '').split('/').pop();

    // Opcional: clave gratuita de OpenAlex guardada por el usuario (solo si agota el límite diario sin clave)
    function keyParam(path) {
        try {
            const k = localStorage.getItem('bibtexviz:openalexKey');
            return k ? `${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(k)}` : '';
        } catch { return ''; }
    }

    async function getJson(path, fetchFn, tries = 3) {
        for (let i = 0; i < tries; i++) {
            const r = await fetchFn(API + path + keyParam(path));
            if (r.status === 429) {
                const body = await r.json().catch(() => ({}));
                if (body.reason === 'daily_budget') throw Object.assign(new Error('daily budget'), { code: 'budget' });
                const wait = Number(r.headers.get('Retry-After')) || 1;   // límite por segundo: esperar y reintentar
                await new Promise(res => setTimeout(res, wait * 1000));
                continue;
            }
            if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { code: r.status });
            return r.json();
        }
        throw Object.assign(new Error('rate limited'), { code: 429 });
    }

    async function pool(items, n, worker) {
        let i = 0;
        await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
            while (i < items.length) await worker(items[i++]);
        }));
    }

    // dois: array de DOIs en minúsculas. Devuelve { doi: {total, external, ts} }
    async function fetchCitations(dois, { onItem, onProgress, fetchFn = fetch } = {}) {
        const cache = store.load(), now = Date.now(), result = {}, todo = [];
        for (const d of new Set(dois)) {
            const c = cache[d];
            if (c && now - c.ts < TTL_MS) { result[d] = c; onItem?.(d, c); } else todo.push(d);
        }
        try {
            // 1) Totales y autores: una petición por cada 100 DOIs
            const works = [];
            for (let i = 0; i < todo.length; i += 100) {
                const filter = todo.slice(i, i + 100).map(d => (d.includes(',') ? `"${d}"` : d)).join('|');
                const j = await getJson(`/works?filter=doi:${encodeURIComponent(filter)}&per_page=100` +
                    `&select=id,doi,cited_by_count,authorships`, fetchFn);
                for (const w of j.results || []) {
                    const authors = (w.authorships || []).map(a => shortId(a.author?.id)).filter(Boolean);
                    const doi = extractDoi(w.doi);
                    if (!doi) continue;
                    works.push({ doi, id: shortId(w.id), cited: w.cited_by_count ?? 0, authors: [...new Set(authors)].slice(0, 100) });
                    onItem?.(doi, { total: w.cited_by_count ?? 0, external: null, pending: true });
                }
            }
            for (const d of todo) {
                if (works.some(w => w.doi === d)) continue;
                const none = { total: null, external: null, ts: Date.now() };   // DOI no indexado: también se cachea
                result[d] = cache[d] = none; onItem?.(d, none);
            }

            // 2) Autocitas: citas de obras que comparten algún autor (1 petición por publicación, solo meta.count)
            let done = 0;
            onProgress?.(0, works.length);
            await pool(works, CONCURRENCY, async w => {
                let self = null;
                if (w.authors.length) {
                    try {
                        const j = await getJson(`/works?filter=cites:${w.id},authorships.author.id:${w.authors.join('|')}` +
                            `&per_page=1&select=id`, fetchFn);
                        self = j.meta?.count ?? 0;
                    } catch (e) { if (e.code === 'budget') throw e; }
                }
                // cited_by_count puede ir ligeramente por detrás del filtro "cites": nunca menos autocitas que citas
                const total = Math.max(w.cited, self ?? 0);
                const item = { total, external: self === null ? null : total - self, ts: Date.now() };
                result[w.doi] = item;
                if (self !== null) cache[w.doi] = item;
                onItem?.(w.doi, item);
                onProgress?.(++done, works.length);
            });
        } finally {
            store.save(cache);
        }
        return result;
    }

    // ---------- Interfaz ----------
    const fmt = c => c.total == null ? `${GLYPH} –`
        : `${GLYPH} ${c.total} / ${c.external ?? (c.pending ? '…' : '?')}`;

    const shown = new Map();   // doi -> citas ya obtenidas, para recuperarlas si se redibuja el gráfico

    function updateSquares(doi, c) {
        shown.set(doi, c);
        d3.selectAll('.pub-square').filter(d => extractDoi(d.doi) === doi).each(function (d) {
            d.citations = c;
            d3.select(this).select('.cite-text').text(fmt(c));
        });
    }

    let visible = false, loaded = false;
    let loading = null;      // carga en curso (se comparte si se pide dos veces)
    let generation = 0;      // cambia con cada .bib, para descartar cargas del anterior
    const $ = id => document.getElementById(id);

    function refreshButton() {
        $('showCitationsBtn').textContent = visible ? `${GLYPH} Hide citations` : `${GLYPH} Show citations`;
        d3.selectAll('.cite-text').style('display', visible ? null : 'none');
    }

    async function load(publications) {
        const current = generation, isCurrent = () => current === generation;
        const dois = publications.map(d => extractDoi(d.doi)).filter(Boolean);
        const btn = $('showCitationsBtn'), status = $('citationsStatus');
        if (!dois.length) { status.textContent = 'No DOIs found'; return; }
        btn.disabled = true; visible = true; refreshButton(); status.textContent = 'Loading…';
        try {
            await fetchCitations(dois, {
                onItem: (doi, c) => { if (isCurrent()) updateSquares(doi, c); },
                onProgress: (a, b) => { if (isCurrent()) status.textContent = a < b ? `${a}/${b}` : ''; },
            });
            if (!isCurrent()) return;
            loaded = true; status.textContent = '';
            status.title = 'Source: OpenAlex. Self-citation = citing work shares at least one author with the cited work.';
        } catch (e) {
            console.error('Citations error:', e);
            if (isCurrent()) status.textContent = e.code === 'budget' ? 'OpenAlex daily limit reached, try again later' : 'OpenAlex unavailable';
        } finally { if (isCurrent()) btn.disabled = false; }
    }

    // Carga y muestra las citas de las publicaciones (también al ordenar por citas). Nunca falla: el error se muestra en pantalla
    window.loadCitations = publications => {
        if (!loading) {
            const mine = load(publications).finally(() => { if (loading === mine) loading = null; });
            loading = mine;
        }
        return loading;
    };
    window.citationsLoaded = () => loaded;
    window.getCitations = pub => shown.get(extractDoi(pub.doi));

    function onClick() {
        if (!loaded) return window.loadCitations(d3.selectAll('.pub-square').data());
        visible = !visible; refreshButton();
    }

    // Llamada desde loadBibtex(): un .bib nuevo reinicia el estado
    window.resetCitations = () => {
        generation++; loading = null; loaded = false; visible = false; shown.clear();
        if ($('showCitationsBtn')) { $('showCitationsBtn').disabled = false; refreshButton(); $('citationsStatus').textContent = ''; }
    };

    // Tras redibujar el mismo .bib (p. ej. al cambiar entre JCR y SJR) se conservan las citas
    window.reapplyCitations = () => { shown.forEach((c, doi) => updateSquares(doi, c)); if ($('showCitationsBtn')) refreshButton(); };

    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', () => $('showCitationsBtn')?.addEventListener('click', onClick));
    }
    if (typeof module !== 'undefined') module.exports = { fetchCitations, extractDoi };
})();
