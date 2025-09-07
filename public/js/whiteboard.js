class WhiteboardApp {
    constructor(socket, roomCode) {
        this.socket = socket;
        this.roomCode = roomCode;
        this.canvas = null;
        this.isDrawing = false;
        this.currentTool = 'pen';
        this.currentColor = '#000000';
        this.currentBrush = 5;
        
        this.init();
        this.setupSocketListeners();
    }

    init() {
        // Initialize Fabric.js canvas
        const canvasElement = document.getElementById('whiteboardCanvas');
        this.canvas = new fabric.Canvas('whiteboardCanvas', {
            width: canvasElement.parentElement.clientWidth - 32,
            height: canvasElement.parentElement.clientHeight - 32,
            backgroundColor: 'white'
        });

        // Set up drawing mode
        this.canvas.isDrawingMode = true;
        this.canvas.freeDrawingBrush.width = this.currentBrush;
        this.canvas.freeDrawingBrush.color = this.currentColor;

        this.setupEventListeners();
        this.setupCanvasEvents();
        
        // Handle resize
        window.addEventListener('resize', () => {
            this.resizeCanvas();
        });
    }

    setupEventListeners() {
        // Tool buttons
        document.getElementById('penTool').addEventListener('click', () => {
            this.setTool('pen');
        });

        document.getElementById('eraserTool').addEventListener('click', () => {
            this.setTool('eraser');
        });

        // Color picker
        document.getElementById('colorPicker').addEventListener('change', (e) => {
            this.setColor(e.target.value);
        });

        // Brush size
        document.getElementById('brushSize').addEventListener('input', (e) => {
            this.setBrushSize(parseInt(e.target.value));
        });

        // Action buttons
        document.getElementById('undoBtn').addEventListener('click', () => {
            this.undo();
        });

        document.getElementById('redoBtn').addEventListener('click', () => {
            this.redo();
        });

        document.getElementById('clearBtn').addEventListener('click', () => {
            this.clearCanvas();
        });

        document.getElementById('saveBtn').addEventListener('click', () => {
            this.saveCanvas();
        });
    }

    setupCanvasEvents() {
        this.canvas.on('path:created', (e) => {
            if (e.target && e.target.fromServer) return; // Skip server-generated events
            
            const pathData = {
                type: 'path:created',
                path: e.path.toObject(),
                tool: this.currentTool,
                timestamp: Date.now()
            };
            
            console.log('Sending whiteboard update:', pathData.type);
            this.socket.emit('whiteboardUpdate', {
                data: pathData,
                roomCode: this.roomCode
            });
        });
    }

    setupSocketListeners() {
        this.socket.on('whiteboardUpdate', (data) => {
            this.handleRemoteUpdate(data.data);
        });

        this.socket.on('whiteboardClear', () => {
            this.canvas.clear();
            this.canvas.backgroundColor = 'white';
            this.canvas.renderAll();
        });
    }

    handleRemoteUpdate(data) {
        console.log('Received whiteboard update:', data.type);
        
        switch (data.type) {
            case 'path:created':
                fabric.Path.fromObject(data.path, (path) => {
                    path.fromServer = true;
                    path.selectable = false;
                    this.canvas.add(path);
                    this.canvas.renderAll();
                    console.log('Added remote path to whiteboard');
                });
                break;
        }
    }

    setTool(tool) {
        this.currentTool = tool;
        
        // Update UI
        document.querySelectorAll('#whiteboard-panel .control-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.getElementById(tool + 'Tool').classList.add('active');

        // Configure canvas
        if (tool === 'pen') {
            this.canvas.isDrawingMode = true;
            this.canvas.freeDrawingBrush.width = this.currentBrush;
            this.canvas.freeDrawingBrush.color = this.currentColor;
        } else if (tool === 'eraser') {
            this.canvas.isDrawingMode = true;
            this.canvas.freeDrawingBrush.width = this.currentBrush * 2;
            this.canvas.freeDrawingBrush.color = 'white';
        }
    }

    setColor(color) {
        this.currentColor = color;
        if (this.currentTool === 'pen') {
            this.canvas.freeDrawingBrush.color = color;
        }
    }

    setBrushSize(size) {
        this.currentBrush = size;
        this.canvas.freeDrawingBrush.width = this.currentTool === 'eraser' ? size * 2 : size;
    }

    undo() {
        const objects = this.canvas.getObjects();
        if (objects.length > 0) {
            const lastObject = objects[objects.length - 1];
            this.canvas.remove(lastObject);
            this.canvas.renderAll();
        }
    }

    redo() {
        // Simple redo implementation - in production you'd want a proper history stack
        console.log('Redo functionality would need proper implementation with history stack');
    }

    clearCanvas() {
        if (confirm('Are you sure you want to clear the whiteboard for everyone?')) {
            this.canvas.clear();
            this.canvas.backgroundColor = 'white';
            this.canvas.renderAll();
            
            this.socket.emit('whiteboardClear', {
                roomCode: this.roomCode
            });
        }
    }
    
    // Load existing whiteboard data with proper timing
    loadData(whiteboardData) {
        if (!whiteboardData || !Array.isArray(whiteboardData)) return;
        
        console.log('Loading whiteboard data:', whiteboardData.length, 'items');
        
        // Sort by timestamp/sequence for proper rendering order
        const sortedData = whiteboardData.sort((a, b) => {
            if (a.syncData && b.syncData) {
                return a.syncData.sequence - b.syncData.sequence;
            }
            return (a.timestamp || 0) - (b.timestamp || 0);
        });
        
        // Process each drawing action in order
        sortedData.forEach(data => {
            this.executeRemoteUpdate(data);
        });
        
        console.log('Whiteboard data loaded successfully');
    }

    saveCanvas() {
        const dataURL = this.canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `whiteboard-${this.roomCode}-${Date.now()}.png`;
        link.href = dataURL;
        link.click();
    }

    loadData(whiteboardData) {
        // Load existing whiteboard data when joining room
        whiteboardData.forEach(data => {
            this.handleRemoteUpdate(data);
        });
    }

    resizeCanvas() {
        const container = document.querySelector('.canvas-container');
        if (container && this.canvas) {
            this.canvas.setDimensions({
                width: container.clientWidth - 32,
                height: container.clientHeight - 32
            });
            this.canvas.renderAll();
        }
    }
}
