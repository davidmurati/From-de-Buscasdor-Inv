// =====================================================================
// STATE MANAGEMENT & PERSISTENCE
// =====================================================================
let currentResults = [];
let apiUrl = localStorage.getItem('academic_search_api_url') || 'https://backend-de-buscador-inv.onrender.com';
let aiModel = localStorage.getItem('academic_search_ai_model') || 'deepseek/deepseek-v4-flash';

// Synchronize Settings in DOM on load
document.getElementById('api-url').value = apiUrl;
document.getElementById('ai-model').value = aiModel;

// =====================================================================
// DOM ELEMENT SELECTORS
// =====================================================================
const btnSearch = document.getElementById('btn-search');
const btnAIAnalyze = document.getElementById('btn-ai-analyze');
const btnSaveSettings = document.getElementById('btn-save-settings');

const topicInput = document.getElementById('topic');
const yearInput = document.getElementById('year');
const limitInput = document.getElementById('limit');
const aiQuestionInput = document.getElementById('ai-question');

// Modal Elements
const settingsModal = document.getElementById('settings-modal');
const btnOpenSettings = document.getElementById('open-settings');
const btnCloseSettings = document.getElementById('close-settings');

// Drawer Elements
const detailsDrawer = document.getElementById('details-drawer');
const btnCloseDrawer = document.getElementById('close-drawer');
const drawerTitle = document.getElementById('drawer-title');
const drawerSource = document.getElementById('drawer-source');
const drawerYear = document.getElementById('drawer-year');
const drawerLink = document.getElementById('drawer-link');
const drawerAbstract = document.getElementById('drawer-abstract');

// Tab Navigation Elements
const tabButtons = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');

// Lists and Loaders
const resultsList = document.getElementById('results-list');
const resultsCount = document.getElementById('results-count');
const resultsLoading = document.getElementById('results-loading');
const aiLoading = document.getElementById('ai-loading');
const aiReport = document.getElementById('ai-report');

// New Dom Selectors for Clear Search and Visual Clustering
const btnClear = document.getElementById('btn-clear');
const btnClusterAnalyze = document.getElementById('btn-cluster-analyze');
const clusterCanvas = document.getElementById('cluster-canvas');
const clusterLegendList = document.getElementById('cluster-legend-list');
const clusterLoading = document.getElementById('cluster-loading');

// =====================================================================
// TAB NAVIGATION SYSTEM
// =====================================================================
tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const targetTab = btn.getAttribute('data-tab');

        tabButtons.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        btn.classList.add('active');
        document.getElementById(targetTab).classList.add('active');
    });
});

// =====================================================================
// SETTINGS DIALOG SYSTEM
// =====================================================================
btnOpenSettings.addEventListener('click', () => settingsModal.classList.add('active'));
btnCloseSettings.addEventListener('click', () => settingsModal.classList.remove('active'));
settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove('active');
});

btnSaveSettings.addEventListener('click', () => {
    const inputUrl = document.getElementById('api-url').value.trim();
    const inputModel = document.getElementById('ai-model').value;

    if (!inputUrl) {
        alert('Por favor introduce una dirección URL válida para el API Backend.');
        return;
    }

    apiUrl = inputUrl;
    aiModel = inputModel;

    localStorage.setItem('academic_search_api_url', apiUrl);
    localStorage.setItem('academic_search_ai_model', aiModel);

    settingsModal.classList.remove('active');

    // Test connection health
    checkBackendHealth();
});

function checkBackendHealth() {
    fetch(`${apiUrl}/health`)
        .then(res => res.json())
        .then(data => {
            console.log('Backend health status:', data);
            resultsCount.textContent = `Conectado al servidor backend. IA API Key: ${data.api_key_configured ? 'Configurada ✅' : 'No configurada ❌'}`;
        })
        .catch(err => {
            console.error('Error connecting to Flask backend:', err);
            resultsCount.textContent = `Advertencia: No se pudo conectar al backend Flask en ${apiUrl}. Verifica que esté ejecutándose.`;
        });
}

// Check health on startup
checkBackendHealth();

// =====================================================================
// PERSISTENT DETAILS DRAWER
// =====================================================================
function openDrawer(article) {
    drawerTitle.textContent = article.title;
    drawerSource.textContent = `Fuente: ${article.source}`;
    drawerYear.textContent = `Año: ${article.year}`;

    if (article.link && article.link !== 'No disponible') {
        drawerLink.href = article.link;
        drawerLink.classList.remove('hidden');
    } else {
        drawerLink.classList.add('hidden');
    }

    drawerAbstract.textContent = article.abstract || 'Resumen no disponible.';
    detailsDrawer.classList.add('active');
}

function closeDrawer() {
    detailsDrawer.classList.remove('active');
}

btnCloseDrawer.addEventListener('click', closeDrawer);

// =====================================================================
// ACADEMIC SEARCH ACTIONS
// =====================================================================
btnSearch.addEventListener('click', startSearch);
btnClear.addEventListener('click', clearAllSearches);

function startSearch() {
    const topic = topicInput.value.trim();
    if (!topic) {
        alert('Por favor ingresa un tema de búsqueda.');
        return;
    }

    // Collect active sources
    const sources = [];
    if (document.getElementById('src-scholar').checked) sources.push('Google Scholar');
    if (document.getElementById('src-semantic').checked) sources.push('Semantic Scholar');
    if (document.getElementById('src-arxiv').checked) sources.push('arXiv');
    if (document.getElementById('src-pubmed').checked) sources.push('PubMed');
    if (document.getElementById('src-scielo').checked) sources.push('SciELO');
    if (document.getElementById('src-refseek').checked) sources.push('RefSeek');

    if (sources.length === 0) {
        alert('Por favor selecciona al menos una fuente de búsqueda.');
        return;
    }

    // Collect active languages
    const langs = [];
    if (document.getElementById('lang-es').checked) langs.push('es');
    if (document.getElementById('lang-en').checked) langs.push('en');
    if (document.getElementById('lang-pt').checked) langs.push('pt');
    if (document.getElementById('lang-ja').checked) langs.push('ja');
    if (document.getElementById('lang-de').checked) langs.push('de');
    if (document.getElementById('lang-fr').checked) langs.push('fr');

    if (langs.length === 0) {
        alert('Por favor selecciona al menos un idioma para la consulta IA.');
        return;
    }

    const year = yearInput.value.trim() || null;
    const limit = parseInt(limitInput.value) || 20;

    // Reset results layout (only clear if it's the very first search) and show loader
    if (currentResults.length === 0) {
        resultsList.innerHTML = '';
    }
    resultsLoading.classList.remove('hidden');
    btnSearch.disabled = true;
    btnAIAnalyze.disabled = true;
    btnClusterAnalyze.disabled = true;
    resultsCount.textContent = `Buscando "${topic}" en las fuentes seleccionadas... por favor espera.`;

    // Ensure we are on results tab
    document.querySelector('[data-tab="tab-results"]').click();
    closeDrawer();

    const payload = {
        query: topic,
        sources: sources,
        year: year,
        limit: limit,
        langs: langs,
        model_name: aiModel
    };

    fetch(`${apiUrl}/api/search`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    })
        .then(res => res.json())
        .then(data => {
            resultsLoading.classList.add('hidden');
            btnSearch.disabled = false;

            if (data.success) {
                const newResults = data.results || [];
                const existingTitles = new Set(currentResults.map(r => r.title.toLowerCase().trim()));
                let addedCount = 0;

                newResults.forEach(art => {
                    const tClean = art.title.toLowerCase().trim();
                    if (!existingTitles.has(tClean)) {
                        currentResults.push(art);
                        addedCount++;
                        existingTitles.add(tClean);
                    }
                });

                renderResults(currentResults);
                resultsCount.textContent = `Búsqueda finalizada. Se agregaron ${addedCount} nuevos artículos. Total acumulado: ${currentResults.length} artículos académicos.`;

                if (currentResults.length > 0) {
                    btnAIAnalyze.disabled = false;
                    btnClusterAnalyze.disabled = false;
                }
            } else {
                showSearchError(data.error || 'Ocurrió un error inesperado al buscar.');
            }
        })
        .catch(err => {
            resultsLoading.classList.add('hidden');
            btnSearch.disabled = false;
            showSearchError(`Error de conexión con el backend en ${apiUrl}. Asegúrate de que Flask esté corriendo.\nDetalle: ${err.message}`);
        });
}

function clearAllSearches() {
    currentResults = [];
    resultsList.innerHTML = `
        <div class="empty-state">
            <div class="empty-icon">📚</div>
            <h3>Listo para buscar</h3>
            <p>Selecciona tus motores favoritos y presiona el botón de búsqueda para recopilar papers en lote.</p>
        </div>
    `;
    resultsCount.textContent = 'Ingresa un tema y haz clic en buscar para ver resultados.';
    btnAIAnalyze.disabled = true;
    btnClusterAnalyze.disabled = true;
    closeDrawer();

    // Limpiar canvas de clusters
    if (clusterCanvas) {
        const ctx = clusterCanvas.getContext('2d');
        ctx.clearRect(0, 0, clusterCanvas.width, clusterCanvas.height);
    }

    // Resetear leyenda
    clusterLegendList.innerHTML = `
        <div class="empty-state" style="padding: 20px 0;">
            <div class="empty-icon" style="font-size: 24px;">📊</div>
            <h4 style="font-size: 13.5px; color: var(--text-white);">Sin clusters calculados</h4>
            <p style="font-size: 11.5px; line-height: 1.4;">Presiona 'Agrupar en Clusters con IA' para generar la clasificación.</p>
        </div>
    `;
}

function renderResults(articles) {
    resultsList.innerHTML = '';
    if (articles.length === 0) {
        resultsCount.textContent = 'No se encontraron artículos académicos.';
        resultsList.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📂</div>
                <h3>Sin resultados</h3>
                <p>Prueba con otros términos de búsqueda o activando más fuentes académicas en el panel izquierdo.</p>
            </div>
        `;
        btnAIAnalyze.disabled = true;
        return;
    }

    resultsCount.textContent = `Búsqueda finalizada. Mostrando ${articles.length} artículos académicos recuperados de forma balanceada.`;
    btnAIAnalyze.disabled = false; // Enable AI analysis button

    articles.forEach((art, index) => {
        const card = document.createElement('div');
        card.className = 'article-card';

        // Tooltip detail for original titles if translated
        const hasTranslation = art.original_title && art.original_title !== art.title;
        const titleTooltip = hasTranslation ? `Título original: ${art.original_title}\nIdioma detectado: ${art.detected_lang}` : '';

        card.innerHTML = `
            <div class="card-title" title="${titleTooltip}">
                ${index + 1}. ${art.title} 
                ${hasTranslation ? '<span style="font-size: 11px; opacity: 0.6; font-style: italic;">(Traducido)</span>' : ''}
            </div>
            <div class="card-meta">
                <span class="badge-source">${art.source}</span>
                <span>📅 Año: <strong>${art.year}</strong></span>
            </div>
            <div class="card-actions">
                <button class="btn-card show-abstract">📄 Ver Resumen</button>
                ${art.link && art.link !== 'No disponible' ? `<button class="btn-card open-link">🌐 Abrir enlace</button>` : ''}
            </div>
        `;

        // Card clicks to open abstract drawer
        card.addEventListener('click', () => openDrawer(art));
        card.querySelector('.show-abstract').addEventListener('click', (e) => {
            e.stopPropagation();
            openDrawer(art);
        });

        // Add dynamic event listener for opening the link securely and cleanly (CSP Compliant)
        const btnOpen = card.querySelector('.open-link');
        if (btnOpen) {
            btnOpen.addEventListener('click', (e) => {
                e.stopPropagation();
                window.open(art.link, '_blank');
            });
        }

        resultsList.appendChild(card);
    });
}

function showSearchError(message) {
    resultsCount.textContent = 'Error al realizar la búsqueda.';
    resultsList.innerHTML = `
        <div class="empty-state" style="color: #ef4444;">
            <div class="empty-icon">⚠️</div>
            <h3 style="color: #ef4444;">Error en el Servidor</h3>
            <p>${message}</p>
        </div>
    `;
    btnAIAnalyze.disabled = true;
}

// =====================================================================
// AI RELEVANCE ANALYSIS ACTIONS
// =====================================================================
btnAIAnalyze.addEventListener('click', startAIAnalysis);

function startAIAnalysis() {
    const researchQuestion = aiQuestionInput.value.trim();
    if (!researchQuestion) {
        alert('Por favor ingresa tu línea o pregunta de investigación.');
        return;
    }

    if (currentResults.length === 0) {
        alert('Primero debes realizar una búsqueda para contar con artículos que evaluar.');
        return;
    }

    // Switch to AI tab to show progress
    document.querySelector('[data-tab="tab-ai"]').click();
    closeDrawer();

    // Show loaders & disable buttons
    aiLoading.classList.remove('hidden');
    aiReport.innerHTML = '';
    btnAIAnalyze.disabled = true;
    btnSearch.disabled = true;

    const payload = {
        research_question: researchQuestion,
        articles: currentResults,
        model_name: aiModel
    };

    fetch(`${apiUrl}/api/analyze`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    })
        .then(res => res.json())
        .then(data => {
            aiLoading.classList.add('hidden');
            btnAIAnalyze.disabled = false;
            btnSearch.disabled = false;

            if (data.success) {
                renderAIReport(data.report);
            } else {
                showAIError(data.error || 'Ocurrió un error en el análisis de relevancia con la IA.');
            }
        })
        .catch(err => {
            aiLoading.classList.add('hidden');
            btnAIAnalyze.disabled = false;
            btnSearch.disabled = false;
            showAIError(`Error de red al conectar con el backend: ${err.message}`);
        });
}

function renderAIReport(markdownText) {
    // Simple markdown-to-HTML parser for rich styling
    let html = markdownText
        // Headers
        .replace(/^### (.*$)/gim, '<h3>$1</h3>')
        .replace(/^## (.*$)/gim, '<h2>$1</h2>')
        .replace(/^# (.*$)/gim, '<h1>$1</h1>')
        // Bold
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        // Italic
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        // Linebreaks
        .replace(/\n$/gim, '<br>')
        // Paragraph blocks or clean lines
        .split('\n').map(line => {
            line = line.trim();
            if (!line) return '';
            if (line.startsWith('<h3>') || line.startsWith('<h2>') || line.startsWith('<h1>') || line.startsWith('<ul>') || line.startsWith('<li>')) {
                return line;
            }
            if (line.startsWith('- ')) {
                return `<li>${line.substring(2)}</li>`;
            }
            return `<p>${line}</p>`;
        }).join('\n');

    // Wrap grouped li elements in ul
    html = html.replace(/(<li>.*?<\/li>)/gs, '<ul>$1</ul>');
    // Fix duplicate nested lists if any
    html = html.replace(/<\/ul>\s*<ul>/g, '');

    aiReport.innerHTML = `<div class="markdown-body">${html}</div>`;
}

function showAIError(message) {
    aiReport.innerHTML = `
        <div class="empty-state" style="color: #ef4444; padding: 20px;">
            <div class="empty-icon">⚠️</div>
            <h3 style="color: #ef4444;">Error de Conexión IA</h3>
            <p>${message}</p>
        </div>
    `;
}

// =====================================================================
// AI SEMANTIC CLUSTERING ACTIONS & RENDERING
// =====================================================================
btnClusterAnalyze.addEventListener('click', startClusterAnalysis);

function startClusterAnalysis() {
    if (currentResults.length === 0) {
        alert('Primero debes realizar una búsqueda para contar con artículos que agrupar.');
        return;
    }

    // Switch to Clusters tab
    document.querySelector('[data-tab="tab-clusters"]').click();
    closeDrawer();

    // Show loaders & disable buttons
    clusterLoading.classList.remove('hidden');
    document.getElementById('cluster-canvas-container').classList.add('hidden');
    btnClusterAnalyze.disabled = true;
    btnSearch.disabled = true;
    btnAIAnalyze.disabled = true;

    const payload = {
        articles: currentResults,
        model_name: aiModel
    };

    fetch(`${apiUrl}/api/cluster`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
    })
        .then(res => res.json())
        .then(data => {
            clusterLoading.classList.add('hidden');
            document.getElementById('cluster-canvas-container').classList.remove('hidden');
            btnClusterAnalyze.disabled = false;
            btnSearch.disabled = false;
            btnAIAnalyze.disabled = false;

            if (data.success && data.data && !data.data.error) {
                renderClusterMap(data.data);
            } else {
                const errorMsg = data.error || (data.data && data.data.error) || 'Ocurrió un error inesperado al calcular los clusters.';
                alert(`Error en Clustering: ${errorMsg}`);
            }
        })
        .catch(err => {
            clusterLoading.classList.add('hidden');
            document.getElementById('cluster-canvas-container').classList.remove('hidden');
            btnClusterAnalyze.disabled = false;
            btnSearch.disabled = false;
            btnAIAnalyze.disabled = false;
            alert(`Error de red al conectar con el backend Flask: ${err.message}`);
        });
}

let clusterAnimationId = null;

function renderClusterMap(clusterData) {
    if (clusterAnimationId) {
        cancelAnimationFrame(clusterAnimationId);
    }

    const canvas = document.getElementById('cluster-canvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');

    // Set internal resolution based on CSS size for high DPI
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;

    const width = canvas.width;
    const height = canvas.height;

    // Map cluster colors and labels
    const clusters = clusterData.clusters || [];
    const connections = clusterData.connections || [];

    // Precalculate cluster target center positions
    const clusterMap = new Map();
    clusters.forEach((c, idx) => {
        const angle = (idx / clusters.length) * Math.PI * 2;
        const radius = Math.min(width, height) * 0.28;
        c.cx = width / 2 + Math.cos(angle) * radius;
        c.cy = height / 2 + Math.sin(angle) * radius;
        clusterMap.set(c.id, c);
    });

    // Populate legend panel
    renderClusterLegend(clusters);

    // Initialize nodes
    const nodes = currentResults.map((art, idx) => {
        // Find cluster that contains this article index
        let artCluster = null;
        for (let c of clusters) {
            if (c.article_indices.includes(idx)) {
                artCluster = c;
                break;
            }
        }

        const color = artCluster ? artCluster.color : '#94a3b8';
        const cId = artCluster ? artCluster.id : null;
        const targetX = artCluster ? artCluster.cx : width / 2;
        const targetY = artCluster ? artCluster.cy : height / 2;

        return {
            id: idx,
            label: `${idx + 1}`,
            title: art.title,
            source: art.source,
            year: art.year,
            abstract: art.abstract,
            link: art.link,
            color: color,
            clusterId: cId,
            x: targetX + (Math.random() - 0.5) * 50,
            y: targetY + (Math.random() - 0.5) * 50,
            vx: 0,
            vy: 0,
            radius: 20
        };
    });

    // Translate connections references to actual node references
    const links = [];
    connections.forEach(conn => {
        const sourceNode = nodes.find(n => n.id === conn.source);
        const targetNode = nodes.find(n => n.id === conn.target);
        if (sourceNode && targetNode) {
            links.push({
                source: sourceNode,
                target: targetNode,
                reason: conn.reason || 'Similitud temática',
                weight: conn.weight || 1
            });
        }
    });

    // Interaction variables
    let draggedNode = null;
    let hoveredNode = null;
    let hoveredLink = null;
    let mouseX = 0;
    let mouseY = 0;

    // Zoom and Pan state variables
    let zoomScale = 1.0;
    let panOffset = { x: 0, y: 0 };
    let isPanning = false;
    let panStart = { x: 0, y: 0 };
    let startPanOffset = { x: 0, y: 0 };

    // Mouse coordinates helper (handles screen to world coordinate mappings)
    function getMousePos(e) {
        const rect = canvas.getBoundingClientRect();
        const screenX = ((e.clientX - rect.left) / rect.width) * canvas.width;
        const screenY = ((e.clientY - rect.top) / rect.height) * canvas.height;
        return {
            screenX: screenX,
            screenY: screenY,
            x: (screenX - panOffset.x) / zoomScale,
            y: (screenY - panOffset.y) / zoomScale
        };
    }

    // Canvas event listeners
    canvas.addEventListener('mousemove', (e) => {
        const pos = getMousePos(e);

        if (isPanning) {
            const dx = e.clientX - panStart.x;
            const dy = e.clientY - panStart.y;
            panOffset.x = startPanOffset.x + dx;
            panOffset.y = startPanOffset.y + dy;
            return;
        }

        mouseX = pos.x;
        mouseY = pos.y;

        if (draggedNode) {
            draggedNode.x = mouseX;
            draggedNode.y = mouseY;
            return;
        }

        // Check if cursor is hovering a node
        let foundNode = null;
        for (let i = nodes.length - 1; i >= 0; i--) {
            const n = nodes[i];
            const dx = mouseX - n.x;
            const dy = mouseY - n.y;
            if (Math.sqrt(dx * dx + dy * dy) < n.radius) {
                foundNode = n;
                break;
            }
        }

        hoveredNode = foundNode;

        if (hoveredNode) {
            canvas.style.cursor = 'pointer';
            hoveredLink = null;
            return;
        }

        // Check if cursor is hovering a connection line
        let foundLink = null;
        for (let link of links) {
            const x1 = link.source.x;
            const y1 = link.source.y;
            const x2 = link.target.x;
            const y2 = link.target.y;

            // Distance from point to line segment
            const A = mouseX - x1;
            const B = mouseY - y1;
            const C = x2 - x1;
            const D = y2 - y1;
            const dot = A * C + B * D;
            const lenSq = C * C + D * D;
            let param = -1;
            if (lenSq !== 0) param = dot / lenSq;

            let xx, yy;
            if (param < 0) {
                xx = x1;
                yy = y1;
            } else if (param > 1) {
                xx = x2;
                yy = y2;
            } else {
                xx = x1 + param * C;
                yy = y1 + param * D;
            }

            const dx = mouseX - xx;
            const dy = mouseY - yy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 4) {
                foundLink = link;
                break;
            }
        }

        hoveredLink = foundLink;
        if (hoveredLink) {
            canvas.style.cursor = 'help';
        } else {
            canvas.style.cursor = isPanning ? 'grabbing' : 'grab';
        }
    });

    canvas.addEventListener('mousedown', (e) => {
        const pos = getMousePos(e);
        if (hoveredNode) {
            draggedNode = hoveredNode;
            canvas.style.cursor = 'grabbing';
        } else {
            isPanning = true;
            panStart = { x: e.clientX, y: e.clientY };
            startPanOffset = { x: panOffset.x, y: panOffset.y };
            canvas.style.cursor = 'grabbing';
        }
    });

    canvas.addEventListener('mouseup', () => {
        draggedNode = null;
        isPanning = false;
        canvas.style.cursor = hoveredNode ? 'pointer' : 'grab';
    });

    canvas.addEventListener('mouseleave', () => {
        draggedNode = null;
        isPanning = false;
        canvas.style.cursor = 'default';
    });

    // Add Wheel listener for Zooming centered on mouse cursor
    canvas.addEventListener('wheel', (e) => {
        e.preventDefault();

        const pos = getMousePos(e);
        const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;

        // Boundaries for zoom scale
        const newZoomScale = Math.max(0.2, Math.min(6.0, zoomScale * zoomFactor));

        // Shift pan offset to achieve zoom centered on cursor screen position
        const factor = newZoomScale / zoomScale;
        panOffset.x = pos.screenX - (pos.screenX - panOffset.x) * factor;
        panOffset.y = pos.screenY - (pos.screenY - panOffset.y) * factor;

        zoomScale = newZoomScale;
    }, { passive: false });

    canvas.addEventListener('click', (e) => {
        if (isPanning) return; // ignore click if dragged/panned
        if (hoveredNode) {
            // Open the detailed drawer for the corresponding article
            const articleObj = currentResults[hoveredNode.id];
            if (articleObj) {
                openDrawer(articleObj);
            }
        }
    });

    canvas.addEventListener('dblclick', () => {
        if (hoveredNode) {
            const articleObj = currentResults[hoveredNode.id];
            if (articleObj && articleObj.link && articleObj.link !== 'No disponible') {
                window.open(articleObj.link, '_blank');
            }
        }
    });

    // Physics Simulation Loop
    function simulate() {
        const K = clusters.length;

        // Apply forces
        nodes.forEach(node => {
            if (node === draggedNode) return;

            // 1. Force towards its cluster's target center
            if (node.clusterId) {
                const c = clusterMap.get(node.clusterId);
                if (c) {
                    node.vx += (c.cx - node.x) * 0.012;
                    node.vy += (c.cy - node.y) * 0.012;
                }
            } else {
                // Pull unclustered nodes to canvas center
                node.vx += (width / 2 - node.x) * 0.008;
                node.vy += (height / 2 - node.y) * 0.008;
            }

            // 2. Central gravity pull
            node.vx += (width / 2 - node.x) * 0.003;
            node.vy += (height / 2 - node.y) * 0.003;
        });

        // 3. Connection/Link Attraction Forces
        links.forEach(link => {
            const dx = link.target.x - link.source.x;
            const dy = link.target.y - link.source.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;

            // Target length of connections is 70px
            const targetLength = 70;
            const strength = 0.022;
            const force = (dist - targetLength) * strength;

            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;

            if (link.source !== draggedNode) {
                link.source.vx += fx;
                link.source.vy += fy;
            }
            if (link.target !== draggedNode) {
                link.target.vx -= fx;
                link.target.vy -= fy;
            }
        });

        // 4. Node-Node Repulsion Forces (prevent overlap)
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const a = nodes[i];
                const b = nodes[j];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.sqrt(dx * dx + dy * dy) || 1;

                const minDistance = a.radius + b.radius + 15;
                if (dist < minDistance) {
                    const force = (minDistance - dist) * 0.18;
                    const fx = (dx / dist) * force;
                    const fy = (dy / dist) * force;

                    if (a !== draggedNode) {
                        a.vx -= fx;
                        a.vy -= fy;
                    }
                    if (b !== draggedNode) {
                        b.vx += fx;
                        b.vy += fy;
                    }
                }
            }
        }

        // 5. Update positions, apply drag/friction, and constrain boundaries
        nodes.forEach(node => {
            if (node === draggedNode) return;

            node.x += node.vx;
            node.y += node.vy;

            // Damping (Friction)
            node.vx *= 0.80;
            node.vy *= 0.80;

            // Constrain inside wide virtual boundaries so papers have space to group beautifully
            const padding = node.radius + 15;
            node.x = Math.max(-600, Math.min(width + 600, node.x));
            node.y = Math.max(-600, Math.min(height + 600, node.y));
        });

        // Render Frame
        draw();

        clusterAnimationId = requestAnimationFrame(simulate);
    }

    // Drawing helpers
    function draw() {
        ctx.clearRect(0, 0, width, height);

        ctx.save();
        ctx.translate(panOffset.x, panOffset.y);
        ctx.scale(zoomScale, zoomScale);

        // Draw connections/links con intensidad dinámica basada en palabras clave compartidas
        links.forEach(link => {
            const isHovered = hoveredLink === link ||
                (hoveredNode && (hoveredNode === link.source || hoveredNode === link.target));

            ctx.beginPath();
            ctx.moveTo(link.source.x, link.source.y);
            ctx.lineTo(link.target.x, link.target.y);

            const baseWeight = link.weight || 1;
            if (isHovered) {
                ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.9, 0.35 + baseWeight * 0.15)})`;
                ctx.lineWidth = Math.min(6.5, 2.0 + baseWeight * 1.5) / zoomScale;
                ctx.shadowColor = '#ffffff';
                ctx.shadowBlur = Math.min(12, 6 + baseWeight * 2);
            } else {
                ctx.strokeStyle = `rgba(255, 255, 255, ${Math.min(0.7, 0.04 + baseWeight * 0.12)})`;
                ctx.lineWidth = Math.min(5.0, 0.8 + baseWeight * 1.0) / zoomScale;
                ctx.shadowBlur = 0;
            }
            ctx.stroke();
        });
        ctx.shadowBlur = 0; // Reset shadow

        // Draw nodes
        nodes.forEach(node => {
            const isHovered = hoveredNode === node;
            const isConnected = hoveredNode && links.some(l =>
                (l.source === node && l.target === hoveredNode) ||
                (l.target === node && l.source === hoveredNode)
            );

            // Glowing halo around hovered/connected nodes
            if (isHovered || isConnected) {
                ctx.beginPath();
                ctx.arc(node.x, node.y, node.radius + (isHovered ? 6 : 4), 0, Math.PI * 2);
                ctx.fillStyle = isHovered ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.05)';
                ctx.strokeStyle = node.color;
                ctx.lineWidth = 1.5 / zoomScale;
                ctx.stroke();
                ctx.fill();
            }

            // Draw primary circle
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
            ctx.fillStyle = node.color;

            // Add subtle glass gradient inside the node
            const gradient = ctx.createRadialGradient(node.x - 3, node.y - 3, 2, node.x, node.y, node.radius);
            gradient.addColorStop(0, '#ffffff');
            gradient.addColorStop(0.2, node.color);
            gradient.addColorStop(1, '#000000');
            ctx.fillStyle = gradient;
            ctx.fill();

            // Inner dark circle to hold paper number cleanly
            ctx.beginPath();
            ctx.arc(node.x, node.y, node.radius - 3, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            ctx.fill();

            // Draw label number
            ctx.font = 'bold 11.5px "Outfit", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(node.label, node.x, node.y);
        });

        ctx.restore();

        // Draw Interactive Tooltip Box in screenspace for absolute sharpness
        if (hoveredNode) {
            const screenX = hoveredNode.x * zoomScale + panOffset.x;
            const screenY = hoveredNode.y * zoomScale + panOffset.y;
            drawTooltip(
                screenX,
                screenY - 28,
                `[${hoveredNode.label}] ${hoveredNode.title}`,
                `Fuente: ${hoveredNode.source} (${hoveredNode.year}) | Doble clic para abrir`
            );
        } else if (hoveredLink) {
            const mx = (hoveredLink.source.x + hoveredLink.target.x) / 2;
            const my = (hoveredLink.source.y + hoveredLink.target.y) / 2;
            const screenX = mx * zoomScale + panOffset.x;
            const screenY = my * zoomScale + panOffset.y;
            drawTooltip(
                screenX,
                screenY - 15,
                "Conexión de Similitud:",
                hoveredLink.reason
            );
        }
    }

    function drawTooltip(x, y, line1, line2) {
        ctx.save();

        ctx.font = 'bold 12px "Outfit", sans-serif';
        const w1 = ctx.measureText(line1).width;
        ctx.font = '11px "Outfit", sans-serif';
        const w2 = ctx.measureText(line2).width;

        const tooltipWidth = Math.max(w1, w2) + 24;
        const tooltipHeight = 44;

        let tx = x - tooltipWidth / 2;
        let ty = y - tooltipHeight;

        // Keep inside boundaries
        tx = Math.max(8, Math.min(width - tooltipWidth - 8, tx));
        ty = Math.max(8, Math.min(height - tooltipHeight - 8, ty));

        // Glassmorphic background
        ctx.beginPath();
        ctx.roundRect(tx, ty, tooltipWidth, tooltipHeight, 8);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 1;
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0; // reset shadow

        // Text rendering
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';

        // Title line
        ctx.font = 'bold 12px "Outfit", sans-serif';
        ctx.fillStyle = '#ffffff';
        // Truncate long title
        let text1 = line1;
        if (text1.length > 55) text1 = text1.substring(0, 52) + '...';
        ctx.fillText(text1, tx + 12, ty + 8);

        // Meta description line
        ctx.font = '11px "Outfit", sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(line2, tx + 12, ty + 24);

        ctx.restore();
    }

    // Trigger simulation start
    simulate();
}

function renderClusterLegend(clusters) {
    if (clusters.length === 0) {
        clusterLegendList.innerHTML = '<div class="empty-legend">No se encontraron clusters.</div>';
        return;
    }

    clusterLegendList.innerHTML = '';

    clusters.forEach(c => {
        const card = document.createElement('div');
        card.className = 'legend-card';
        card.style.borderLeftColor = c.color;

        card.innerHTML = `
            <div class="legend-card-header">
                <span class="legend-card-title">${c.name}</span>
                <span class="legend-card-count">${c.article_indices.length} papers</span>
            </div>
            <div class="legend-card-desc">${c.description}</div>
        `;

        // Interaction: Hover legend card to blink or highlight corresponding nodes (optional but high class)
        clusterLegendList.appendChild(card);
    });
}

