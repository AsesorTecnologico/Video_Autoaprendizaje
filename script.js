// ====================== CONFIGURACIÓN ======================
const GOOGLE_SHEETS_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRbZrIMmMBld-109dM0i1lx4JgNR3O1DaYf9-fiDSAIV7HRcOZJBklxBDDDHyurqCcBmSgq7CiKweEF/pub?output=csv";

// ====================== VARIABLES ======================
let estructuraCompleta = {};
let currentTomo = "";
let currentCursoActivo = "";
let videoCounter = 0;

// ====================== IMPORTAR DATOS ======================
async function importarDesdeGoogleSheets() {
    const container = document.getElementById("cursoActivoContainer");
    container.innerHTML = '<div style="text-align:center; padding:3rem; color:white;"><i class="fas fa-spinner fa-pulse"></i> Cargando datos...</div>';
    
    try {
        const response = await fetch(GOOGLE_SHEETS_CSV_URL);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const csvText = await response.text();
        const exito = parseCSV(csvText);
        
        if (exito) {
            renderizarTodo();
            mostrarMensaje("✅ Datos cargados correctamente", "success");
        } else {
            throw new Error("Formato inválido");
        }
    } catch (error) {
        container.innerHTML = `<div style="text-align:center; padding:3rem; color:#ff6b6b;">❌ Error: ${error.message}</div>`;
    }
}

function parseCSV(csvText) {
    const lines = csvText.split(/\r?\n/);
    if (lines.length < 2) return false;
    
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const idxTomo = headers.findIndex(h => h.includes('tomo'));
    const idxCapitulo = headers.findIndex(h => h.includes('capitulo'));
    const idxCurso = headers.findIndex(h => h.includes('curso'));
    const idxTitulo = headers.findIndex(h => h.includes('titulo'));
    const idxDesc = headers.findIndex(h => h.includes('descripcion'));
    const idxUrl = headers.findIndex(h => h.includes('url'));
    const idxMiniatura = headers.findIndex(h => h.includes('miniatura'));
    const idxFormulario = headers.findIndex(h => h.includes('formulario') || h.includes('form'));
    
    if (idxTomo === -1 || idxCapitulo === -1 || idxCurso === -1) return false;
    
    let nuevosDatos = {};
    
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        
        let parts = [];
        let inQuotes = false;
        let currentPart = "";
        for (let char of lines[i]) {
            if (char === '"') inQuotes = !inQuotes;
            else if (char === ',' && !inQuotes) { parts.push(currentPart.trim()); currentPart = ""; }
            else currentPart += char;
        }
        parts.push(currentPart.trim());
        if (parts.length < 5) continue;
        
        let tomoNombre = parts[idxTomo] || "TOMO I";
        tomoNombre = tomoNombre.toUpperCase().startsWith('TOMO') ? tomoNombre : `TOMO ${tomoNombre}`;
        let capituloNombre = parts[idxCapitulo] || "Capítulo 1";
        let curso = parts[idxCurso] || "General";
        let titulo = parts[idxTitulo] || "Video sin título";
        let descripcion = parts[idxDesc] || "Sin descripción";
        let url = parts[idxUrl] || "";
        let miniatura = (idxMiniatura !== -1 && parts[idxMiniatura]) ? parts[idxMiniatura] : `https://picsum.photos/id/${(i * 7) % 100}/200/120`;
        let formulario = (idxFormulario !== -1 && parts[idxFormulario] && parts[idxFormulario].startsWith('http')) ? parts[idxFormulario] : null;
        
        if (!nuevosDatos[tomoNombre]) {
            nuevosDatos[tomoNombre] = { cursos: {}, totalVideos: 0, totalFormularios: 0 };
        }
        if (!nuevosDatos[tomoNombre].cursos[curso]) {
            nuevosDatos[tomoNombre].cursos[curso] = { capitulos: {}, formulariosPorCapitulo: {} };
        }
        if (!nuevosDatos[tomoNombre].cursos[curso].capitulos[capituloNombre]) {
            nuevosDatos[tomoNombre].cursos[curso].capitulos[capituloNombre] = [];
        }
        
        nuevosDatos[tomoNombre].cursos[curso].capitulos[capituloNombre].push({
            titulo, descripcion, url, miniatura, curso, capitulo: capituloNombre
        });
        nuevosDatos[tomoNombre].totalVideos++;
        
        // Guardar formulario por capítulo (puede haber uno diferente por cada capítulo)
        if (formulario && !nuevosDatos[tomoNombre].cursos[curso].formulariosPorCapitulo[capituloNombre]) {
            nuevosDatos[tomoNombre].cursos[curso].formulariosPorCapitulo[capituloNombre] = formulario;
            nuevosDatos[tomoNombre].totalFormularios++;
        }
    }
    
    if (Object.keys(nuevosDatos).length === 0) return false;
    estructuraCompleta = nuevosDatos;
    currentTomo = Object.keys(estructuraCompleta)[0];
    return true;
}

// ====================== RENDERIZAR ======================
function renderizarTodo() {
    renderizarSidebar();
    actualizarStats();
    cargarTomosYCursos();
}

function renderizarSidebar() {
    const container = document.getElementById("tomosListSidebar");
    const tomos = Object.keys(estructuraCompleta);
    container.innerHTML = "";
    
    tomos.forEach(tomo => {
        const btn = document.createElement("button");
        btn.className = `tomo-btn ${currentTomo === tomo ? 'active' : ''}`;
        btn.innerHTML = `<i class="fas fa-layer-group"></i><span>${tomo}</span>`;
        btn.addEventListener("click", () => {
            currentTomo = tomo;
            currentCursoActivo = "";
            renderizarSidebar();
            cargarTomosYCursos();
            resetearReproductor();
        });
        container.appendChild(btn);
    });
}

function cargarTomosYCursos() {
    const tomo = estructuraCompleta[currentTomo];
    if (!tomo) return;
    
    document.getElementById("tomoActualDisplay").innerHTML = `<i class="fas fa-crown"></i> ${currentTomo}`;
    document.getElementById("capCountDisplay").innerHTML = `${Object.keys(tomo.cursos).length} cursos`;
    document.getElementById("videosCountDisplay").innerHTML = `${tomo.totalVideos} videos`;
    document.getElementById("totalVideosCount").innerHTML = tomo.totalVideos;
    
    const tabsContainer = document.getElementById("cursosTabs");
    const cursos = Object.keys(tomo.cursos);
    tabsContainer.innerHTML = "";
    
    const iconosPorCurso = {
        "Matemáticas": "fa-calculator",
        "Lengua": "fa-book",
        "Ciencias": "fa-flask",
        "Historia": "fa-landmark"
    };
    
    cursos.forEach(curso => {
        const btn = document.createElement("button");
        btn.className = `curso-tab ${currentCursoActivo === curso ? 'active' : ''}`;
        const icono = iconosPorCurso[curso] || "fa-graduation-cap";
        btn.innerHTML = `<i class="fas ${icono}"></i> ${curso}`;
        btn.addEventListener("click", () => {
            currentCursoActivo = curso;
            mostrarCursoActivo(curso);
            document.querySelectorAll(".curso-tab").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
        });
        tabsContainer.appendChild(btn);
    });
    
    if (!currentCursoActivo && cursos.length > 0) {
        currentCursoActivo = cursos[0];
        document.querySelector(".curso-tab")?.classList.add("active");
        mostrarCursoActivo(currentCursoActivo);
    }
}

function mostrarCursoActivo(cursoNombre) {
    const tomo = estructuraCompleta[currentTomo];
    const curso = tomo?.cursos[cursoNombre];
    if (!curso) return;
    
    const container = document.getElementById("cursoActivoContainer");
    
    const iconos = {
        "Matemáticas": "fa-calculator",
        "Lengua": "fa-book",
        "Ciencias": "fa-flask",
        "Historia": "fa-landmark"
    };
    const iconoCurso = iconos[cursoNombre] || "fa-graduation-cap";
    const colores = {
        "Matemáticas": "#ff6b6b",
        "Lengua": "#4ecdc4",
        "Ciencias": "#45b7d1",
        "Historia": "#96ceb4"
    };
    const colorCurso = colores[cursoNombre] || "#ff8c42";
    
    // Ordenar capítulos numéricamente
    const capitulos = Object.keys(curso.capitulos).sort((a, b) => {
        const numA = parseInt(a.match(/\d+/)?.[0] || 0);
        const numB = parseInt(b.match(/\d+/)?.[0] || 0);
        return numA - numB;
    });
    
    let capitulosHTML = '';
    
    capitulos.forEach(cap => {
        const videos = curso.capitulos[cap];
        const tieneFormulario = curso.formulariosPorCapitulo[cap] || false;
        
        let videosHTML = '';
        videos.forEach((video, idx) => {
            videosHTML += `
                <div class="video-item" data-video='${JSON.stringify(video)}' data-capitulo="${cap}">
                    <div class="video-thumb" style="background-image: url('${video.miniatura}'); background-size: cover;">
                        <div class="play-icon"><i class="fas fa-play-circle"></i></div>
                    </div>
                    <div class="video-info">
                        <h4>${escapeHtml(video.titulo)}</h4>
                        <p>${escapeHtml(video.descripcion.substring(0, 55))}...</p>
                    </div>
                </div>
            `;
        });
        
        // Formulario específico del capítulo
        let formularioHTML = '';
        if (tieneFormulario) {
            formularioHTML = `
                <div class="capitulo-formulario" id="form-${cap.replace(/\s/g, '-')}">
                    <div class="capitulo-formulario-header">
                        <i class="fas fa-clipboard-list"></i>
                        <h4>📋 Evaluación: ${cap}</h4>
                    </div>
                    <iframe src="${curso.formulariosPorCapitulo[cap]}" frameborder="0"></iframe>
                    <button class="btn-ver-form" onclick="mostrarMensaje('✅ ¡Excelente! Has completado la evaluación de ${cap}', 'success')">
                        <i class="fas fa-check-circle"></i> Marcar como completado
                    </button>
                </div>
            `;
        } else {
            formularioHTML = `<div class="sin-formulario"><i class="fas fa-info-circle"></i> Este capítulo no tiene evaluación asignada.</div>`;
        }
        
        capitulosHTML += `
            <div class="capitulo-card">
                <div class="capitulo-header">
                    <div class="capitulo-titulo">
                        <i class="fas fa-folder-open" style="color: ${colorCurso};"></i>
                        <span>${cap}</span>
                        <span class="video-count">${videos.length} videos</span>
                        ${tieneFormulario ? '<span class="form-badge-cap"><i class="fas fa-check-circle"></i> Con evaluación</span>' : ''}
                    </div>
                    <i class="fas fa-chevron-up capitulo-chevron"></i>
                </div>
                <div class="capitulo-contenido">
                    ${videosHTML}
                </div>
                ${formularioHTML}
            </div>
        `;
    });
    
    container.innerHTML = `
        <div class="curso-activo-container">
            <div class="curso-header">
                <div class="curso-titulo">
                    <i class="fas ${iconoCurso}" style="color: ${colorCurso};"></i>
                    <span>${cursoNombre}</span>
                </div>
                <div class="badge" style="background: ${colorCurso}20; color: ${colorCurso};">
                    <i class="fas fa-video"></i> ${Object.values(curso.capitulos).reduce((sum, v) => sum + v.length, 0)} videos
                </div>
            </div>
            <div class="capitulos-lista">
                ${capitulosHTML}
            </div>
        </div>
    `;
    
    // Event listeners para videos
    document.querySelectorAll('.video-item').forEach(item => {
        const videoData = JSON.parse(item.getAttribute('data-video'));
        const capituloName = item.getAttribute('data-capitulo');
        item.addEventListener('click', () => reproducirVideo(videoData, cursoNombre, capituloName));
    });
    
    // Eventos para colapsar capítulos
    document.querySelectorAll('.capitulo-header').forEach(header => {
        const contenido = header.nextElementSibling;
        const formularioDiv = contenido?.nextElementSibling;
        const icon = header.querySelector('.capitulo-chevron');
        let abierto = true;
        
        header.addEventListener('click', (e) => {
            e.stopPropagation();
            abierto = !abierto;
            if (abierto) {
                contenido.classList.remove('cerrado');
                if (formularioDiv) formularioDiv.style.display = 'block';
                icon.classList.remove('fa-chevron-down');
                icon.classList.add('fa-chevron-up');
            } else {
                contenido.classList.add('cerrado');
                if (formularioDiv) formularioDiv.style.display = 'none';
                icon.classList.remove('fa-chevron-up');
                icon.classList.add('fa-chevron-down');
            }
        });
    });
}

// ====================== REPRODUCCIÓN ======================
function reproducirVideo(video, cursoNombre, capituloNombre) {
    const mainVideo = document.getElementById("mainVideo");
    if (video.url && video.url.trim()) {
        mainVideo.src = video.url;
        mainVideo.load();
        mainVideo.play().catch(e => console.log("Autoplay bloqueado"));
    }
    
    document.getElementById("currentVideoTitle").innerText = video.titulo;
    document.getElementById("currentVideoDesc").innerText = video.descripcion;
    document.getElementById("currentCourseBadge").innerHTML = `<i class="fas fa-graduation-cap"></i> ${cursoNombre}`;
    document.getElementById("currentChapterBadge").innerHTML = `<i class="fas fa-book-open"></i> ${capituloNombre}`;
    
    videoCounter++;
    const tomo = estructuraCompleta[currentTomo];
    if (tomo) {
        const porcentaje = (videoCounter % tomo.totalVideos) / tomo.totalVideos * 100;
        document.getElementById("progressIndicator").innerHTML = `<div style="width: ${porcentaje}%; height: 100%; background: linear-gradient(90deg, #ff6b6b, #ffd93d); border-radius: 10px;"></div>`;
    }
}

function actualizarStats() {
    let totalForms = 0;
    Object.values(estructuraCompleta).forEach(tomo => {
        totalForms += tomo.totalFormularios || 0;
    });
    document.getElementById("totalFormsCount").innerHTML = totalForms;
}

function resetearReproductor() {
    const video = document.getElementById("mainVideo");
    video.pause();
    video.removeAttribute('src');
    document.getElementById("currentVideoTitle").innerText = "🎬 Selecciona un video";
    document.getElementById("currentVideoDesc").innerText = "Elige un curso y luego un capítulo";
    document.getElementById("currentCourseBadge").innerHTML = "🎓 Curso";
    document.getElementById("currentChapterBadge").innerHTML = "📖 Capítulo";
}

function mostrarMensaje(mensaje, tipo) {
    const msg = document.createElement("div");
    msg.innerHTML = `<i class="fas ${tipo === 'success' ? 'fa-trophy' : 'fa-info-circle'}"></i> ${mensaje}`;
    msg.style.cssText = `
        position: fixed; bottom: 20px; right: 20px;
        background: ${tipo === 'success' ? 'linear-gradient(135deg, #28a745, #20c997)' : '#ff6b6b'};
        color: white; padding: 12px 24px; border-radius: 50px;
        z-index: 1000; animation: fadeInUp 0.3s ease;
        box-shadow: 0 5px 20px rgba(0,0,0,0.2);
    `;
    document.body.appendChild(msg);
    setTimeout(() => msg.remove(), 3500);
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str).replace(/[&<>]/g, m => m === '&' ? '&amp;' : m === '<' ? '&lt;' : '&gt;');
}

// Modal
const modal = document.getElementById("formModal");
document.querySelector(".close-modal")?.addEventListener("click", () => modal.style.display = "none");
window.addEventListener("click", (e) => { if (e.target === modal) modal.style.display = "none"; });

// Iniciar
importarDesdeGoogleSheets();