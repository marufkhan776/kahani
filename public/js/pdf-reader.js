class PDFReaderApp {
    constructor(socket, roomCode) {
        this.socket = socket;
        this.roomCode = roomCode;
        this.pdf = null;
        this.currentPage = 1;
        this.totalPages = 0;
        this.scale = 1.2;
        this.currentTool = 'highlight';
        this.isDrawing = false;
        this.lastPoint = null;
        this.annotations = {}; // Store annotations for each page
        this.viewport = null;
        
        this.init();
        this.setupSocketListeners();
    }

    init() {
        // PDF.js worker setup
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        
        this.pdfCanvas = document.getElementById('pdfCanvas');
        this.annotationCanvas = document.getElementById('annotationCanvas');
        this.pdfCtx = this.pdfCanvas.getContext('2d');
        this.annotationCtx = this.annotationCanvas.getContext('2d');
        
        this.loadPdfBtn = document.getElementById('loadPdfBtn');
        this.pdfFileInput = document.getElementById('pdfFileInput');
        this.highlightBtn = document.getElementById('highlightBtn');
        this.highlightColor = document.getElementById('highlightColor');
        this.eraseBtn = document.getElementById('eraseBtn');
        this.prevPageBtn = document.getElementById('prevPageBtn');
        this.nextPageBtn = document.getElementById('nextPageBtn');
        this.pageInfo = document.getElementById('pageInfo');
        this.zoomInBtn = document.getElementById('zoomInBtn');
        this.zoomOutBtn = document.getElementById('zoomOutBtn');
        this.zoomLevel = document.getElementById('zoomLevel');
        
        // Set initial tool
        this.setTool('highlight');
        this.updateZoomLevel();
        
        this.setupEventListeners();
        this.setupCanvasDrawing();
        
        // Show initial message
        this.showPlaceholder();
    }

    setupEventListeners() {
        this.loadPdfBtn.addEventListener('click', () => {
            this.pdfFileInput.click();
        });

        this.pdfFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file && file.type === 'application/pdf') {
                this.loadPDF(file);
            }
        });

        this.highlightBtn.addEventListener('click', () => {
            this.setTool('highlight');
        });

        this.eraseBtn.addEventListener('click', () => {
            this.setTool('erase');
        });

        this.prevPageBtn.addEventListener('click', () => {
            this.goToPreviousPage();
        });

        this.nextPageBtn.addEventListener('click', () => {
            this.goToNextPage();
        });

        this.zoomInBtn.addEventListener('click', () => {
            this.zoomIn();
        });

        this.zoomOutBtn.addEventListener('click', () => {
            this.zoomOut();
        });

        // Drag and drop for PDF files
        const pdfContainer = document.querySelector('.pdf-container');
        pdfContainer.addEventListener('dragover', (e) => {
            e.preventDefault();
            pdfContainer.classList.add('drag-over');
        });

        pdfContainer.addEventListener('dragleave', (e) => {
            e.preventDefault();
            pdfContainer.classList.remove('drag-over');
        });

        pdfContainer.addEventListener('drop', (e) => {
            e.preventDefault();
            pdfContainer.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (file && file.type === 'application/pdf') {
                this.loadPDF(file);
            }
        });
    }

    setupCanvasDrawing() {
        // Remove any existing event listeners
        this.annotationCanvas.onmousedown = null;
        this.annotationCanvas.onmousemove = null;
        this.annotationCanvas.onmouseup = null;
        
        this.annotationCanvas.addEventListener('mousedown', (e) => {
            if (!this.pdf) return;
            e.preventDefault();
            e.stopPropagation();
            
            this.isDrawing = true;
            const rect = this.annotationCanvas.getBoundingClientRect();
            this.lastPoint = {
                x: (e.clientX - rect.left) * (this.annotationCanvas.width / rect.width),
                y: (e.clientY - rect.top) * (this.annotationCanvas.height / rect.height)
            };
            
            console.log('Mouse down at:', this.lastPoint, 'Tool:', this.currentTool);
            
            if (this.currentTool === 'highlight') {
                this.startHighlight(this.lastPoint);
            } else if (this.currentTool === 'erase') {
                this.startErase(this.lastPoint);
            }
        });

        this.annotationCanvas.addEventListener('mousemove', (e) => {
            if (!this.isDrawing || !this.pdf) return;
            e.preventDefault();
            e.stopPropagation();
            
            const rect = this.annotationCanvas.getBoundingClientRect();
            const currentPoint = {
                x: (e.clientX - rect.left) * (this.annotationCanvas.width / rect.width),
                y: (e.clientY - rect.top) * (this.annotationCanvas.height / rect.height)
            };
            
            if (this.currentTool === 'highlight') {
                this.continueHighlight(this.lastPoint, currentPoint);
            } else if (this.currentTool === 'erase') {
                this.continueErase(currentPoint);
            }
            
            this.lastPoint = currentPoint;
        });

        this.annotationCanvas.addEventListener('mouseup', () => {
            if (!this.isDrawing) return;
            
            this.isDrawing = false;
            this.lastPoint = null;
            
            // Restore canvas context
            this.annotationCtx.restore();
            this.annotationCtx.globalCompositeOperation = 'source-over';
            this.annotationCtx.globalAlpha = 1;
            
            this.saveAnnotations();
            console.log('Mouse up - drawing finished');
        });

        this.annotationCanvas.addEventListener('mouseleave', () => {
            if (this.isDrawing) {
                this.isDrawing = false;
                this.lastPoint = null;
                this.saveAnnotations();
            }
        });

        // Touch events for mobile
        this.annotationCanvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = this.annotationCanvas.getBoundingClientRect();
            const mouseEvent = new MouseEvent('mousedown', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            this.annotationCanvas.dispatchEvent(mouseEvent);
        });

        this.annotationCanvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousemove', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            this.annotationCanvas.dispatchEvent(mouseEvent);
        });

        this.annotationCanvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            const mouseEvent = new MouseEvent('mouseup', {});
            this.annotationCanvas.dispatchEvent(mouseEvent);
        });
    }

    setupSocketListeners() {
        this.socket.on('pdfLoaded', (data) => {
            console.log('PDF loaded by another user:', data.filename);
            this.showNotification(`PDF "${data.filename}" loaded by another user`, 'info');
        });

        this.socket.on('pdfAnnotation', (data) => {
            console.log('Received PDF annotation');
            this.renderAnnotation(data);
        });

        this.socket.on('pdfPageChanged', (data) => {
            console.log('PDF page changed by another user:', data.page);
            if (data.page !== this.currentPage) {
                this.currentPage = data.page;
                this.renderPage();
                this.updatePageInfo();
                this.showNotification(`Synced to page ${data.page}`, 'info');
            }
        });
    }

    async loadPDF(file) {
        try {
            // Clear placeholder
            const container = document.querySelector('.pdf-container');
            container.innerHTML = `
                <canvas id="pdfCanvas" class="pdf-canvas"></canvas>
                <canvas id="annotationCanvas" class="annotation-canvas"></canvas>
            `;
            
            // Re-initialize canvases
            this.pdfCanvas = document.getElementById('pdfCanvas');
            this.annotationCanvas = document.getElementById('annotationCanvas');
            this.pdfCtx = this.pdfCanvas.getContext('2d');
            this.annotationCtx = this.annotationCanvas.getContext('2d');
            
            // Reattach event listeners
            this.setupCanvasDrawing();
            
            // Load PDF
            const arrayBuffer = await file.arrayBuffer();
            this.pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            this.totalPages = this.pdf.numPages;
            this.currentPage = 1;
            this.annotations = {}; // Reset annotations
            
            await this.renderPage();
            this.updatePageInfo();
            
            // Emit to other users that a PDF was loaded
            console.log('Broadcasting PDF load to room');
            this.socket.emit('pdfLoad', {
                roomCode: this.roomCode,
                filename: file.name,
                totalPages: this.totalPages
            });
            
            this.showNotification(`PDF "${file.name}" loaded successfully!`, 'success');
        } catch (error) {
            console.error('Error loading PDF:', error);
            this.showError('Failed to load PDF file: ' + error.message);
            this.showPlaceholder();
        }
    }

    async renderPage() {
        if (!this.pdf) return;
        
        try {
            const page = await this.pdf.getPage(this.currentPage);
            this.viewport = page.getViewport({ scale: this.scale });
            
            // Set canvas dimensions to match viewport
            const width = Math.floor(this.viewport.width);
            const height = Math.floor(this.viewport.height);
            
            this.pdfCanvas.width = width;
            this.pdfCanvas.height = height;
            this.annotationCanvas.width = width;
            this.annotationCanvas.height = height;
            
            // Style canvases for proper display
            const containerStyle = `width: ${width}px; height: ${height}px;`;
            this.pdfCanvas.style.cssText = containerStyle;
            this.annotationCanvas.style.cssText = containerStyle;
            
            // Clear canvases
            this.pdfCtx.clearRect(0, 0, width, height);
            this.annotationCtx.clearRect(0, 0, width, height);
            
            // Set white background for PDF
            this.pdfCtx.fillStyle = '#ffffff';
            this.pdfCtx.fillRect(0, 0, width, height);
            
            // Render PDF page
            const renderContext = {
                canvasContext: this.pdfCtx,
                viewport: this.viewport
            };
            
            await page.render(renderContext).promise;
            
            // Restore annotations for this page
            this.restoreAnnotations();
            
            console.log(`Rendered page ${this.currentPage} at ${width}x${height}`);
            
        } catch (error) {
            console.error('Error rendering page:', error);
            this.showError('Failed to render PDF page');
        }
    }

    setTool(tool) {
        this.currentTool = tool;
        
        // Update button states
        this.highlightBtn.classList.toggle('active', tool === 'highlight');
        this.eraseBtn.classList.toggle('active', tool === 'erase');
        
        // Change cursor
        if (tool === 'highlight') {
            this.annotationCanvas.style.cursor = 'text';
        } else if (tool === 'erase') {
            this.annotationCanvas.style.cursor = 'crosshair';
        }
    }

    goToPreviousPage() {
        if (this.currentPage > 1 && this.pdf) {
            this.saveAnnotations();
            this.currentPage--;
            this.renderPage();
            this.updatePageInfo();
            this.emitPageChange();
        }
    }

    goToNextPage() {
        if (this.currentPage < this.totalPages && this.pdf) {
            this.saveAnnotations();
            this.currentPage++;
            this.renderPage();
            this.updatePageInfo();
            this.emitPageChange();
        }
    }

    zoomIn() {
        this.scale = Math.min(this.scale + 0.1, 3.0);
        this.renderPage();
        this.updateZoomLevel();
    }

    zoomOut() {
        this.scale = Math.max(this.scale - 0.1, 0.5);
        this.renderPage();
        this.updateZoomLevel();
    }

    updatePageInfo() {
        this.pageInfo.textContent = `Page ${this.currentPage} of ${this.totalPages}`;
        this.prevPageBtn.disabled = this.currentPage <= 1;
        this.nextPageBtn.disabled = this.currentPage >= this.totalPages;
    }

    updateZoomLevel() {
        this.zoomLevel.textContent = `${Math.round(this.scale * 100)}%`;
    }

    saveAnnotations() {
        if (this.annotationCanvas && this.annotationCanvas.width > 0 && this.annotationCanvas.height > 0) {
            try {
                const imageData = this.annotationCtx.getImageData(0, 0, this.annotationCanvas.width, this.annotationCanvas.height);
                this.annotations[this.currentPage] = imageData;
            } catch (error) {
                console.warn('Could not save annotations:', error);
            }
        }
    }

    restoreAnnotations() {
        if (this.annotations[this.currentPage] && this.annotationCtx) {
            try {
                this.annotationCtx.putImageData(this.annotations[this.currentPage], 0, 0);
            } catch (error) {
                console.warn('Could not restore annotations:', error);
            }
        }
    }

    emitAnnotation(data) {
        this.socket.emit('pdfAnnotation', {
            roomCode: this.roomCode,
            ...data
        });
    }

    emitPageChange() {
        console.log('Broadcasting PDF page change:', this.currentPage);
        this.socket.emit('pdfPageChange', {
            roomCode: this.roomCode,
            page: this.currentPage
        });
    }
    
    // Handle remote PDF load with synchronization
    handleRemotePdfLoad(data) {
        console.log('Handling remote PDF load:', data);
        if (data.syncData && window.syncManager) {
            const now = window.syncManager.getServerTime();
            const delay = (data.syncData.serverTime - now) + (data.syncData.networkDelay || 0);
            
            if (delay > 0 && delay < 2000) {
                setTimeout(() => {
                    this.showRemotePdfNotification(data);
                }, delay);
                return;
            }
        }
        
        this.showRemotePdfNotification(data);
    }
    
    showRemotePdfNotification(data) {
        this.showNotification(
            `PDF "${data.filename}" (${data.totalPages} pages) loaded by another user`,
            'info'
        );
    }
    
    // Handle remote page change with synchronization
    handleRemotePageChange(data) {
        console.log('Handling remote page change:', data);
        
        if (data.syncData && window.syncManager) {
            const now = window.syncManager.getServerTime();
            const delay = (data.syncData.serverTime - now) + (data.syncData.networkDelay || 0);
            
            if (delay > 0 && delay < 1000) {
                setTimeout(() => {
                    this.applyRemotePageChange(data.currentPage || data.page);
                }, delay);
                return;
            }
        }
        
        this.applyRemotePageChange(data.currentPage || data.page);
    }
    
    applyRemotePageChange(page) {
        if (page !== this.currentPage && this.pdf) {
            console.log(`Syncing to page ${page}`);
            this.saveAnnotations();
            this.currentPage = page;
            this.renderPage();
            this.updatePageInfo();
            this.showNotification(`Synced to page ${page}`, 'info');
        }
    }
    
    // Handle remote annotation with synchronization
    handleRemoteAnnotation(data) {
        console.log('Handling remote annotation:', data);
        
        if (data.syncData && window.syncManager) {
            const now = window.syncManager.getServerTime();
            const delay = (data.syncData.serverTime - now) + (data.syncData.networkDelay || 0);
            
            if (delay > 0 && delay < 500) {
                setTimeout(() => {
                    this.applyRemoteAnnotation(data);
                }, delay);
                return;
            }
        }
        
        this.applyRemoteAnnotation(data);
    }
    
    applyRemoteAnnotation(data) {
        if (data.page === this.currentPage && this.annotationCtx) {
            const ctx = this.annotationCtx;
            
            // Apply the annotation based on type
            if (data.type === 'highlight_start') {
                ctx.save();
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = 0.3;
                ctx.fillStyle = data.color;
                ctx.beginPath();
                ctx.arc(data.x, data.y, 10, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            } else if (data.type === 'highlight_continue') {
                ctx.save();
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = 0.3;
                ctx.strokeStyle = data.color;
                ctx.lineWidth = 20;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.arc(data.x, data.y, 10, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            } else if (data.type === 'erase') {
                ctx.save();
                ctx.globalCompositeOperation = 'destination-out';
                ctx.beginPath();
                ctx.arc(data.x, data.y, 25, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }
    }

    renderAnnotation(data) {
        if (data.page === this.currentPage && this.annotationCtx) {
            const ctx = this.annotationCtx;
            
            if (data.type === 'highlight_start') {
                ctx.globalCompositeOperation = 'multiply';
                ctx.strokeStyle = data.color + '60';
                ctx.lineWidth = 15;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(data.x, data.y);
            } else if (data.type === 'highlight_continue') {
                ctx.lineTo(data.x, data.y);
                ctx.stroke();
            } else if (data.type === 'erase') {
                ctx.globalCompositeOperation = 'destination-out';
                ctx.beginPath();
                ctx.arc(data.x, data.y, 20, 0, Math.PI * 2);
                ctx.fill();
            }
            
            ctx.globalCompositeOperation = 'source-over';
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.remove();
        }, 3000);
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showPlaceholder() {
        const container = document.querySelector('.pdf-container');
        if (!container.querySelector('.pdf-placeholder')) {
            container.innerHTML = `
                <div class="pdf-placeholder">
                    <i class="fas fa-file-pdf" style="font-size: 4rem; color: #6c757d; margin-bottom: 1rem;"></i>
                    <h3 style="color: #6c757d; margin-bottom: 0.5rem;">No PDF Loaded</h3>
                    <p style="color: #6c757d; text-align: center; max-width: 300px;">Click "Load PDF" to select a PDF file for collaborative reading and annotation.</p>
                </div>
            `;
        }
    }

    startHighlight(point) {
        console.log('Starting highlight at:', point);
        this.annotationCtx.save();
        this.annotationCtx.globalCompositeOperation = 'source-over';
        this.annotationCtx.globalAlpha = 0.3;
        this.annotationCtx.strokeStyle = this.highlightColor.value;
        this.annotationCtx.fillStyle = this.highlightColor.value;
        this.annotationCtx.lineWidth = 20;
        this.annotationCtx.lineCap = 'round';
        this.annotationCtx.lineJoin = 'round';
        this.annotationCtx.beginPath();
        this.annotationCtx.moveTo(point.x, point.y);
        
        // Draw a small circle at the start point
        this.annotationCtx.beginPath();
        this.annotationCtx.arc(point.x, point.y, 10, 0, Math.PI * 2);
        this.annotationCtx.fill();
        this.annotationCtx.beginPath();
        this.annotationCtx.moveTo(point.x, point.y);
        
        // Emit to other users
        this.emitAnnotation({
            type: 'highlight_start',
            x: point.x,
            y: point.y,
            color: this.highlightColor.value,
            page: this.currentPage
        });
    }

    continueHighlight(lastPoint, currentPoint) {
        console.log('Continuing highlight from:', lastPoint, 'to:', currentPoint);
        this.annotationCtx.lineTo(currentPoint.x, currentPoint.y);
        this.annotationCtx.stroke();
        
        // Also draw circles along the path for better coverage
        this.annotationCtx.beginPath();
        this.annotationCtx.arc(currentPoint.x, currentPoint.y, 10, 0, Math.PI * 2);
        this.annotationCtx.fill();
        this.annotationCtx.beginPath();
        this.annotationCtx.moveTo(currentPoint.x, currentPoint.y);
        
        // Emit to other users
        this.emitAnnotation({
            type: 'highlight_continue',
            x: currentPoint.x,
            y: currentPoint.y,
            color: this.highlightColor.value,
            page: this.currentPage
        });
    }

    startErase(point) {
        console.log('Starting erase at:', point);
        this.annotationCtx.save();
        this.annotationCtx.globalCompositeOperation = 'destination-out';
        this.eraseAt(point);
        
        // Emit to other users
        this.emitAnnotation({
            type: 'erase',
            x: point.x,
            y: point.y,
            page: this.currentPage
        });
    }

    continueErase(point) {
        console.log('Continuing erase at:', point);
        this.eraseAt(point);
        
        // Emit to other users
        this.emitAnnotation({
            type: 'erase',
            x: point.x,
            y: point.y,
            page: this.currentPage
        });
    }

    eraseAt(point) {
        this.annotationCtx.beginPath();
        this.annotationCtx.arc(point.x, point.y, 25, 0, Math.PI * 2);
        this.annotationCtx.fill();
    }
}

// Initialize PDF Reader when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    // This will be initialized by room.js when the socket connection is ready
});
