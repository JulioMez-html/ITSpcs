import { db, storage } from './firebase-config.js';
import { collection, doc, addDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, orderBy } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-firestore.js";
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/10.4.0/firebase-storage.js";

// Variables globales
let currentComputerId = null;
let currentImageFile = null;
let currentImageUrl = '';
let computers = [];
let currentFilter = {
    lab: 'all',
    status: 'all',
    search: ''
};

// Referencias a elementos DOM
const computersList = document.getElementById('computersList');
const computerForm = document.getElementById('computerForm');
const modalTitle = document.getElementById('modalTitle');
const saveComputerBtn = document.getElementById('saveComputer');
const loadingSpinner = document.getElementById('loadingSpinner');
const noResults = document.getElementById('noResults');
const searchInput = document.getElementById('searchInput');
const filterStatus = document.getElementById('filterStatus');
const filterLab = document.getElementById('filterLab');
const computerImage = document.getElementById('computerImage');
const imagePreview = document.getElementById('imagePreview');
const imagePreviewContainer = document.getElementById('imagePreviewContainer');
const removeImageBtn = document.getElementById('removeImageBtn');
const deleteComputerBtn = document.getElementById('deleteComputerBtn');
const editComputerBtn = document.getElementById('editComputerBtn');
const confirmDeleteBtn = document.getElementById('confirmDelete');
const labLinks = document.querySelectorAll('.nav-link[data-lab]');
const computerDetails = document.getElementById('computerDetails');

// Event Listeners
document.addEventListener('DOMContentLoaded', initApp);
saveComputerBtn.addEventListener('click', saveComputer);
searchInput.addEventListener('input', handleSearch);
filterStatus.addEventListener('change', handleFilter);
filterLab.addEventListener('change', handleFilter);
computerImage.addEventListener('change', handleImageSelect);
removeImageBtn.addEventListener('click', removeSelectedImage);
deleteComputerBtn.addEventListener('click', showDeleteConfirmation);
confirmDeleteBtn.addEventListener('click', deleteComputer);
editComputerBtn.addEventListener('click', handleEditFromView);

// Inicialización de la aplicación
async function initApp() {
    try {
        showLoading();
        await loadComputers();
        hideLoading();
        
        // Configurar los enlaces de laboratorio
        labLinks.forEach(link => {
            link.addEventListener('click', function(e) {
                e.preventDefault();
                const lab = this.getAttribute('data-lab');
                
                // Actualizar UI de navegación
                labLinks.forEach(l => l.classList.remove('active'));
                this.classList.add('active');
                
                // Actualizar filtro y renderizar
                currentFilter.lab = lab;
                filterLab.value = lab;
                renderComputers();
            });
        });
        
        // Configurar el modal de agregar computadora
        const addComputerModal = document.getElementById('addComputerModal');
        addComputerModal.addEventListener('show.bs.modal', resetForm);
        
        // Configurar el modal de ver computadora
        const viewComputerModal = document.getElementById('viewComputerModal');
        viewComputerModal.addEventListener('show.bs.modal', e => {
            const button = e.relatedTarget;
            const computerId = button.getAttribute('data-id');
            showComputerDetails(computerId);
        });
    } catch (error) {
        console.error("Error initializing app:", error);
        showAlert('Error al inicializar la aplicación', 'danger');
    }
}

// Cargar computadoras desde Firestore
async function loadComputers() {
    try {
        const computersCollection = collection(db, 'computers');
        const computersSnapshot = await getDocs(computersCollection);
        computers = [];
        
        computersSnapshot.forEach(doc => {
            const data = doc.data();
            computers.push({
                id: doc.id,
                ...data
            });
        });
        
        renderComputers();
        return computers;
    } catch (error) {
        console.error("Error loading computers:", error);
        showAlert('Error al cargar el inventario', 'danger');
        throw error;
    }
}

// Renderizar las computadoras en la interfaz
function renderComputers() {
    computersList.innerHTML = '';
    
    let filteredComputers = computers;
    
    // Aplicar filtros
    if (currentFilter.lab !== 'all') {
        filteredComputers = filteredComputers.filter(comp => comp.laboratory === currentFilter.lab);
    }
    
    if (currentFilter.status !== 'all') {
        const status = currentFilter.status === 'true';
        filteredComputers = filteredComputers.filter(comp => comp.status === status);
    }
    
    if (currentFilter.search) {
        const searchTerm = currentFilter.search.toLowerCase();
        filteredComputers = filteredComputers.filter(comp => 
            comp.name.toLowerCase().includes(searchTerm) || 
            comp.location.toLowerCase().includes(searchTerm) ||
            comp.notes.toLowerCase().includes(searchTerm)
        );
    }
    
    // Mostrar mensaje si no hay resultados
    if (filteredComputers.length === 0) {
        noResults.classList.remove('d-none');
        return;
    } else {
        noResults.classList.add('d-none');
    }
    
    // Ordenar por laboratorio y nombre
    filteredComputers.sort((a, b) => {
        if (a.laboratory !== b.laboratory) {
            return a.laboratory.localeCompare(b.laboratory);
        }
        return a.name.localeCompare(b.name);
    });
    
    // Generar HTML para cada computadora
    filteredComputers.forEach(computer => {
        const statusText = computer.status ? 'Funcionando' : 'No funciona';
        const statusClass = computer.status ? 'bg-success' : 'bg-danger';
        
        const labText = {
            'lab1': 'Laboratorio 1',
            'lab2': 'Laboratorio 2', 
            'lab3': 'Laboratorio 3'
        }[computer.laboratory] || 'Desconocido';
        
        const computerCol = document.createElement('div');
        computerCol.className = 'col-md-4 mb-4';
        
        const keyboardIcon = computer.hasKeyboard ? 
            '<i class="fas fa-keyboard available" title="Tiene teclado"></i>' : 
            '<i class="fas fa-keyboard not-available" title="No tiene teclado"></i>';
            
        const mouseIcon = computer.hasMouse ? 
            '<i class="fas fa-mouse available" title="Tiene mouse"></i>' : 
            '<i class="fas fa-mouse not-available" title="No tiene mouse"></i>';
            
        const monitorIcon = computer.hasMonitor ? 
            '<i class="fas fa-desktop available" title="Tiene monitor"></i>' : 
            '<i class="fas fa-desktop not-available" title="No tiene monitor"></i>';
        
        computerCol.innerHTML = `
            <div class="card computer-card h-100">
                ${computer.imageUrl 
                    ? `<img src="${computer.imageUrl}" class="card-img-top" alt="${computer.name}">`
                    : `<div class="card-img-top default-img"><i class="fas fa-desktop"></i></div>`
                }
                <span class="status-badge ${statusClass}">${statusText}</span>
                <span class="lab-badge">${labText}</span>
                <div class="card-body">
                    <h5 class="card-title">${computer.name}</h5>
                    <p class="card-text text-muted mb-1"><i class="fas fa-map-marker-alt me-1"></i> ${computer.location}</p>
                    <div class="d-flex justify-content-between align-items-center mt-2">
                        <div class="peripherals-icons">
                            ${keyboardIcon}
                            ${mouseIcon}
                            ${monitorIcon}
                        </div>
                        <button class="btn btn-sm btn-outline-primary view-btn" 
                                data-bs-toggle="modal" 
                                data-bs-target="#viewComputerModal"
                                data-id="${computer.id}">
                            <i class="fas fa-eye me-1"></i>Ver
                        </button>
                    </div>
                </div>
            </div>
        `;
        
        computersList.appendChild(computerCol);
    });
}

// Guardar una computadora (crear o actualizar)
async function saveComputer() {
    try {
        if (!computerForm.checkValidity()) {
            computerForm.reportValidity();
            return;
        }
        
        // Mostrar cargando
        saveComputerBtn.disabled = true;
        saveComputerBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Guardando...';
        
        // Recoger datos del formulario
        const computerData = {
            name: document.getElementById('computerName').value,
            laboratory: document.getElementById('labSelect').value,
            status: document.querySelector('input[name="computerStatus"]:checked').value === 'true',
            location: document.getElementById('computerLocation').value,
            powerCables: parseInt(document.getElementById('powerCables').value, 10),
            networkCables: parseInt(document.getElementById('networkCables').value, 10),
            hasKeyboard: document.getElementById('hasKeyboard').checked,
            hasMouse: document.getElementById('hasMouse').checked,
            hasMonitor: document.getElementById('hasMonitor').checked,
            notes: document.getElementById('computerNotes').value,
            updatedAt: new Date().toISOString()
        };
        
        // Manejar la imagen
        if (currentImageFile) {
            const fileExt = currentImageFile.name.split('.').pop();
            const storageRef = ref(storage, `computer_images/${Date.now()}.${fileExt}`);
            const uploadTask = uploadBytesResumable(storageRef, currentImageFile);
            
            await new Promise((resolve, reject) => {
                uploadTask.on('state_changed',
                    (snapshot) => {
                        // Progreso de carga
                        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                        console.log('Upload is ' + progress + '% done');
                    },
                    (error) => {
                        // Error
                        reject(error);
                    },
                    async () => {
                        // Carga completada
                        try {
                            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                            computerData.imageUrl = downloadURL;
                            
                            // Si estamos actualizando y había una imagen previa, eliminarla
                            if (currentComputerId && currentImageUrl && currentImageUrl !== downloadURL) {
                                try {
                                    const oldImageRef = ref(storage, currentImageUrl);
                                    await deleteObject(oldImageRef);
                                } catch (e) {
                                    console.error("Error deleting old image:", e);
                                }
                            }
                            
                            resolve();
                        } catch (error) {
                            reject(error);
                        }
                    }
                );
            });
        } else if (!currentImageUrl) {
            // Si no hay imagen seleccionada y no había imagen previa
            computerData.imageUrl = '';
        }
        // Si hay currentImageUrl pero no currentImageFile, mantenemos la imagen existente
        
        // Crear o actualizar el documento
        if (currentComputerId) {
            // Actualizar
            const computerRef = doc(db, 'computers', currentComputerId);
            await updateDoc(computerRef, computerData);
            showAlert('Computadora actualizada exitosamente', 'success');
        } else {
            // Crear nuevo
            computerData.createdAt = new Date().toISOString();
            await addDoc(collection(db, 'computers'), computerData);
            showAlert('Computadora agregada exitosamente', 'success');
        }
        
        // Cerrar modal y recargar datos
        const modal = bootstrap.Modal.getInstance(document.getElementById('addComputerModal'));
        modal.hide();
        await loadComputers();
        
    } catch (error) {
        console.error("Error saving computer:", error);
        showAlert('Error al guardar los datos', 'danger');
    } finally {
        // Restaurar botón
        saveComputerBtn.disabled = false;
        saveComputerBtn.innerHTML = 'Guardar';
    }
}

// Mostrar detalles de una computadora
async function showComputerDetails(computerId) {
    try {
        // Limpiar contenido previo
        computerDetails.innerHTML = '<div class="text-center"><div class="spinner-border text-primary"></div></div>';
        
        // Guardar ID para edición/eliminación
        currentComputerId = computerId;
        
        // Buscar computadora en el array local primero
        let computer = computers.find(c => c.id === computerId);
        
        // Si no se encuentra, buscar en la base de datos
        if (!computer) {
            const computerDoc = await getDoc(doc(db, 'computers', computerId));
            if (computerDoc.exists()) {
                computer = {
                    id: computerDoc.id,
                    ...computerDoc.data()
                };
            } else {
                throw new Error('Computadora no encontrada');
            }
        }
        
        // Guardar URL de imagen actual para posible eliminación
        currentImageUrl = computer.imageUrl || '';
        
        // Crear el HTML de detalles
        const statusClass = computer.status ? 'text-success' : 'text-danger';
        const statusText = computer.status ? 'Funcionando' : 'No funciona';
        const labText = {
            'lab1': 'Laboratorio 1',
            'lab2': 'Laboratorio 2', 
            'lab3': 'Laboratorio 3'
        }[computer.laboratory] || 'Desconocido';
        
        const createdDate = computer.createdAt ? new Date(computer.createdAt).toLocaleDateString() : 'Desconocido';
        const updatedDate = computer.updatedAt ? new Date(computer.updatedAt).toLocaleDateString() : 'Desconocido';
        
        const detailsHTML = `
            <div class="row">
                <div class="col-md-6">
                    <div class="image-container mb-4">
                        ${computer.imageUrl 
                            ? `<img src="${computer.imageUrl}" class="img-fluid rounded" alt="${computer.name}">`
                            : `<div class="default-img p-5 text-center bg-light rounded"><i class="fas fa-desktop fa-4x text-secondary"></i></div>`
                        }
                    </div>
                </div>
                <div class="col-md-6">
                    <h3 class="mb-3">${computer.name}</h3>
                    <div class="detail-item">
                        <span class="detail-label">Estado:</span>
                        <span class="${statusClass}"><i class="fas fa-circle me-1"></i>${statusText}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Laboratorio:</span>
                        <span>${labText}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Ubicación:</span>
                        <span>${computer.location || 'No especificada'}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Periféricos:</span>
                        <div class="mt-1">
                            <span class="badge ${computer.hasKeyboard ? 'bg-success' : 'bg-danger'} me-2">
                                <i class="fas fa-keyboard me-1"></i>Teclado
                            </span>
                            <span class="badge ${computer.hasMouse ? 'bg-success' : 'bg-danger'} me-2">
                                <i class="fas fa-mouse me-1"></i>Mouse
                            </span>
                            <span class="badge ${computer.hasMonitor ? 'bg-success' : 'bg-danger'} me-2">
                                <i class="fas fa-desktop me-1"></i>Monitor
                            </span>
                        </div>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Cables:</span>
                        <div class="mt-1">
                            <span class="badge bg-info me-2">
                                <i class="fas fa-plug me-1"></i>${computer.powerCables || 0} Cable(s) de poder
                            </span>
                            <span class="badge bg-info me-2">
                                <i class="fas fa-network-wired me-1"></i>${computer.networkCables || 0} Cable(s) de red
                            </span>
                        </div>
                    </div>
                </div>
            </div>
            <div class="row mt-3">
                <div class="col-12">
                    <div class="detail-item">
                        <span class="detail-label">Notas adicionales:</span>
                        <p class="mt-1">${computer.notes || 'Sin notas adicionales.'}</p>
                    </div>
                </div>
            </div>
            <div class="row mt-3">
                <div class="col-md-6">
                    <small class="text-muted">Agregado: ${createdDate}</small>
                </div>
                <div class="col-md-6 text-md-end">
                    <small class="text-muted">Última actualización: ${updatedDate}</small>
                </div>
            </div>
        `;
        
        computerDetails.innerHTML = detailsHTML;
        
    } catch (error) {
        console.error("Error showing computer details:", error);
        computerDetails.innerHTML = '<div class="alert alert-danger">Error al cargar los detalles</div>';
    }
}

// Eliminar una computadora
async function deleteComputer() {
    if (!currentComputerId) return;
    
    try {
        const confirmDeleteBtn = document.getElementById('confirmDelete');
        confirmDeleteBtn.disabled = true;
        confirmDeleteBtn.innerHTML = '<span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span> Eliminando...';
        
        // Eliminar imagen si existe
        if (currentImageUrl) {
            try {
                const imageRef = ref(storage, currentImageUrl);
                await deleteObject(imageRef);
            } catch (e) {
                console.error("Error deleting image:", e);
            }
        }
        
        // Eliminar documento
        const computerRef = doc(db, 'computers', currentComputerId);
        await deleteDoc(computerRef);
        
        // Cerrar modales
        const deleteModal = bootstrap.Modal.getInstance(document.getElementById('deleteConfirmModal'));
        deleteModal.hide();
        
        const viewModal = bootstrap.Modal.getInstance(document.getElementById('viewComputerModal'));
        viewModal.hide();
        
        // Recargar datos
        await loadComputers();
        showAlert('Computadora eliminada exitosamente', 'success');
        
    } catch (error) {
        console.error("Error deleting computer:", error);
        showAlert('Error al eliminar la computadora', 'danger');
    } finally {
        const confirmDeleteBtn = document.getElementById('confirmDelete');
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.innerHTML = 'Eliminar';
    }
}

// Preparar formulario para editar
function handleEditFromView() {
    const viewModal = bootstrap.Modal.getInstance(document.getElementById('viewComputerModal'));
    viewModal.hide();
    
    // Mostrar modal de edición
    const addEditModal = new bootstrap.Modal(document.getElementById('addComputerModal'));
    
    // Cambiar título del modal
    modalTitle.textContent = 'Editar Computadora';
    
    // Buscar computadora en el array
    const computer = computers.find(c => c.id === currentComputerId);
    if (!computer) return;
    
    // Llenar formulario
    document.getElementById('computerId').value = computer.id;
    document.getElementById('computerName').value = computer.name;
    document.getElementById('labSelect').value = computer.laboratory;
    document.querySelector(`input[name="computerStatus"][value="${computer.status}"]`).checked = true;
    document.getElementById('computerLocation').value = computer.location || '';
    document.getElementById('powerCables').value = computer.powerCables || 0;
    document.getElementById('networkCables').value = computer.networkCables || 0;
    document.getElementById('hasKeyboard').checked = computer.hasKeyboard || false;
    document.getElementById('hasMouse').checked = computer.hasMouse || false;
    document.getElementById('hasMonitor').checked = computer.hasMonitor || false;
    document.getElementById('computerNotes').value = computer.notes || '';
    
    // Manejar imagen
    if (computer.imageUrl) {
        imagePreview.src = computer.imageUrl;
        imagePreviewContainer.classList.remove('d-none');
        currentImageUrl = computer.imageUrl;
    } else {
        imagePreviewContainer.classList.add('d-none');
        currentImageUrl = '';
    }
    
    addEditModal.show();
}

// Resetear formulario
function resetForm() {
    currentComputerId = null;
    currentImageFile = null;
    currentImageUrl = '';
    computerForm.reset();
    imagePreviewContainer.classList.add('d-none');
    modalTitle.textContent = 'Agregar Computadora';
    document.getElementById('computerId').value = '';
}

// Manejar selección de imagen
function handleImageSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    // Validar que sea una imagen
    if (!file.type.match('image.*')) {
        showAlert('Por favor seleccione un archivo de imagen válido', 'warning');
        return;
    }
    
    // Mostrar vista previa
    currentImageFile = file;
    const reader = new FileReader();
    reader.onload = function (e) {
        imagePreview.src = e.target.result;
        imagePreviewContainer.classList.remove('d-none');
    };
    reader.readAsDataURL(file);
}

// Eliminar imagen seleccionada
function removeSelectedImage() {
    computerImage.value = '';
    imagePreviewContainer.classList.add('d-none');
    currentImageFile = null;
    currentImageUrl = '';
}

// Mostrar confirmación de eliminación
function showDeleteConfirmation() {
    const deleteConfirmModal = new bootstrap.Modal(document.getElementById('deleteConfirmModal'));
    deleteConfirmModal.show();
}

// Manejar búsqueda
function handleSearch() {
    currentFilter.search = searchInput.value.trim();
    renderComputers();
}

// Manejar filtros
function handleFilter() {
    currentFilter.status = filterStatus.value;
    currentFilter.lab = filterLab.value;
    renderComputers();
}

// Mostrar mensaje de cargando
function showLoading() {
    loadingSpinner.classList.remove('d-none');
    noResults.classList.add('d-none');
}

// Ocultar mensaje de cargando
function hideLoading() {
    loadingSpinner.classList.add('d-none');
}

// Mostrar alerta
function showAlert(message, type = 'info') {
    const alertContainer = document.getElementById('alertContainer');
    const alertId = `alert-${Date.now()}`;
    
    const alertHTML = `
        <div id="${alertId}" class="alert alert-${type} alert-dismissible fade show" role="alert">
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    `;
    
    alertContainer.insertAdjacentHTML('beforeend', alertHTML);
    
    // Auto-cerrar después de 5 segundos
    setTimeout(() => {
        const alertElement = document.getElementById(alertId);
        if (alertElement) {
            const bsAlert = bootstrap.Alert.getOrCreateInstance(alertElement);
            bsAlert.close();
        }
    }, 5000);
}