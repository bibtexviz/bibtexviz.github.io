// Opciones de visualización y exportación. Se recuerdan en el navegador de cada visitante.
//  - fitWidth:       false (por defecto) = gráfico a tamaño real con barra de desplazamiento horizontal;
//                    true = el gráfico se escala (viewBox) para caber en el ancho del panel.
//  - legendPosition: 'right' (por defecto, como siempre) = leyenda a la derecha del todo del gráfico;
//                    'bottom' = leyenda debajo del gráfico, siempre visible y a su tamaño real.
//  - ranking:        'JCR' (por defecto, campo jcr del .bib) o 'SJR' (SCImago, automático) para las revistas.
//  - sortByCitations: ordenar cada año por citas (OpenAlex) en lugar de por tipo, premios y ranking.
//  - legendInExport: incluir la leyenda en las exportaciones SVG / PNG / PDF (en la misma posición que en pantalla).
//
// El layout se aplica con estilos en línea desde JavaScript (applyChartLayout) para no depender de
// reglas CSS: así se comporta igual aunque el navegador tenga en caché una hoja de estilos antigua.
(function () {
    const KEY = 'bibtexviz:options:v1';
    const defaults = { fitWidth: false, legendPosition: 'right', legendInExport: true, ranking: 'JCR', sortByCitations: false };

    let opts = { ...defaults };
    try { opts = { ...defaults, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* valores por defecto */ }
    if (opts.legendPosition !== 'bottom') opts.legendPosition = 'right';
    if (opts.ranking !== 'SJR') opts.ranking = 'JCR';
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* sin persistencia */ } };

    window.viewOptions = {
        get fitWidth() { return !!opts.fitWidth; },
        get legendRight() { return opts.legendPosition === 'right'; },
        get ranking() { return opts.ranking; },
        get sortByCitations() { return !!opts.sortByCitations; },
        get includeLegend() { return opts.legendInExport !== false; },
    };

    const $ = id => document.getElementById(id);
    const num = (el, attr) => +el.getAttribute(attr) || 0;

    // Coloca el gráfico y la leyenda según las opciones. Se llama al cambiar una opción y tras cada drawChart().
    window.applyChartLayout = function applyChartLayout() {
        const scroll = $('chartScroll'), row = $('chartRow'), chart = $('chart'), legend = $('legend'), below = $('legendBelow');
        if (!scroll || !row || !chart || !legend || !below) return;

        const fit = window.viewOptions.fitWidth, right = window.viewOptions.legendRight;

        // 1) La leyenda vive en la fila del gráfico (derecha) o en un bloque debajo (abajo)
        const holder = right ? row : below;
        if (legend.parentNode !== holder) holder.appendChild(legend);
        // Derecha: una sola columna (como antes). Debajo: columnas. Cambia el tamaño de la leyenda, así que va antes de medirla
        if (typeof layoutLegend === 'function') layoutLegend(right);

        const cw = num(chart, 'width'), ch = num(chart, 'height'), lw = num(legend, 'width'), lh = num(legend, 'height');

        // 2) Contenedor: con scroll, el contenido mide lo que mide; con "fit", nunca más que el panel
        scroll.style.maxWidth = '100%';
        scroll.style.overflowX = fit ? 'hidden' : 'auto';
        row.style.display = 'flex';
        row.style.alignItems = 'flex-start';
        row.style.margin = '0';
        row.style.maxWidth = 'none';
        row.style.width = fit ? '100%' : 'max-content';
        chart.style.display = legend.style.display = 'block';
        chart.style.margin = legend.style.margin = '0';
        chart.style.maxWidth = legend.style.maxWidth = 'none';
        chart.style.minWidth = legend.style.minWidth = '0';

        if (!cw || !ch) return;   // aún no se ha dibujado nada

        if (!fit) {
            // Tamaño real: la barra de desplazamiento aparece si no cabe
            chart.style.flex = 'none';
            chart.style.width = cw + 'px';
            chart.style.height = ch + 'px';
        } else if (right) {
            // Gráfico y leyenda se reducen a la vez, con la misma escala, hasta ocupar el ancho del panel
            row.style.maxWidth = (cw + lw) + 'px';
            row.style.margin = '0 auto';
            chart.style.flex = `${cw} ${cw} 0px`;
            chart.style.width = 'auto'; chart.style.height = 'auto';
            legend.style.flex = `${lw} ${lw} 0px`;
            legend.style.width = 'auto'; legend.style.height = 'auto';
        } else {
            // Solo el gráfico se escala; la leyenda (debajo) conserva su tamaño
            chart.style.flex = 'none';
            chart.style.width = '100%'; chart.style.height = 'auto';
            chart.style.maxWidth = cw + 'px';
            chart.style.margin = '0 auto';
        }

        if (right) {
            if (!fit) {
                legend.style.flex = 'none';
                legend.style.width = lw + 'px';
                legend.style.height = lh + 'px';
            }
        } else {
            // Leyenda debajo: centrada, a tamaño real y solo se reduce si el panel es más estrecho que ella
            legend.style.flex = 'none';
            legend.style.width = '100%'; legend.style.height = 'auto';
            legend.style.maxWidth = lw + 'px';
            legend.style.margin = '1rem auto 0';
        }
    };

    document.addEventListener('DOMContentLoaded', () => {
        const fit = $('optFitWidth'), right = $('optLegendRight'), bottom = $('optLegendBottom'), legendExport = $('optLegendExport');
        if (!fit || !right || !bottom || !legendExport) return;

        fit.checked = window.viewOptions.fitWidth;
        right.checked = window.viewOptions.legendRight;
        bottom.checked = !window.viewOptions.legendRight;
        legendExport.checked = window.viewOptions.includeLegend;
        window.applyChartLayout();

        fit.addEventListener('change', () => { opts.fitWidth = fit.checked; save(); window.applyChartLayout(); });
        [right, bottom].forEach(r => r.addEventListener('change', () => {
            opts.legendPosition = right.checked ? 'right' : 'bottom'; save(); window.applyChartLayout();
        }));
        legendExport.addEventListener('change', () => { opts.legendInExport = legendExport.checked; save(); });

        const jcr = $('optRankingJcr'), sjr = $('optRankingSjr');
        if (jcr && sjr) {
            jcr.checked = opts.ranking === 'JCR';
            sjr.checked = opts.ranking === 'SJR';
            [jcr, sjr].forEach(r => r.addEventListener('change', () => {
                opts.ranking = sjr.checked ? 'SJR' : 'JCR'; save(); window.renderPublications?.();
            }));
        }

        const byCitations = $('optSortCitations');
        if (byCitations) {
            byCitations.checked = window.viewOptions.sortByCitations;
            byCitations.addEventListener('change', () => {
                opts.sortByCitations = byCitations.checked; save(); window.renderPublications?.();
            });
        }

        // Marcar una opción no cierra el menú (así se ve el cambio); las descargas sí lo cierran
        document.querySelectorAll('.dropdown-menu label.dropdown-item').forEach(l =>
            l.addEventListener('click', e => e.stopPropagation()));
    });
})();
