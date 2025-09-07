class RoomApp {
    constructor() {
        this.socket = null;
        this.roomCode = null;
        this.userId = null;
        this.userName = null;
        this.currentTool = 'whiteboard';
        this.theme = 'light';
        
        this.init();
    }

    init() {
        // Get room data from session storage
        this.roomCode = sessionStorage.getItem('roomCode');
        this.userId = sessionStorage.getItem('userId');
        this.userName = sessionStorage.getItem('userName');
        
        if (!this.roomCode || !this.userId || !this.userName) {
            window.location.href = '/';
            return;
        }
        
        // Initialize Socket.io
        this.initSocket();
        
        // Initialize UI elements
        this.initUI();
        
        // Set up event listeners
        this.setupEventListeners();
        
        // Join the room
        this.joinRoom();
    }

    initSocket() {
        this.socket = io();
        
        // Initialize synchronization manager
        this.syncManager = new SyncManager(this.socket);
        window.syncManager = this.syncManager; // Make globally available
        
        this.socket.on('connect', () => {
            console.log('Connected to server');
        });

        this.socket.on('disconnect', () => {
            console.log('Disconnected from server');
            this.showNotification('Disconnected from server', 'error');
        });

        this.socket.on('error', (data) => {
            console.error('Socket error:', data);
            this.showNotification(data.message || 'Connection error', 'error');
        });

        this.socket.on('roomJoined', (data) => {
            console.log('Joined room:', data);
            this.handleRoomJoined(data);
        });

        this.socket.on('userJoined', (data) => {
            console.log('User joined:', data.user);
            this.showNotification(`${data.user.name} joined the room`, 'info');
        });

        this.socket.on('userLeft', (data) => {
            console.log('User left:', data.userId);
            this.showNotification('A user left the room', 'info');
        });
    }

    initUI() {
        // Set room code in navbar
        document.getElementById('roomCodeNav').textContent = this.roomCode;
        
        // Set initial tool
        this.switchTool('whiteboard');
        
        // Load theme preference
        const savedTheme = localStorage.getItem('theme') || 'light';
        this.setTheme(savedTheme);
    }

    setupEventListeners() {
        // Mobile menu toggles
        this.setupMobileMenus();
        
        // Tool switching
        const toolBtns = document.querySelectorAll('.tool-btn');
        toolBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const tool = btn.dataset.tool;
                this.switchTool(tool);
                // Close mobile sidebar after tool selection
                this.closeMobileSidebar();
            });
        });

        // Navigation buttons
        document.getElementById('copyLinkBtn').addEventListener('click', () => {
            this.copyRoomLink();
        });

        document.getElementById('themeToggle').addEventListener('click', () => {
            this.toggleTheme();
        });

        document.getElementById('exitBtn').addEventListener('click', () => {
            this.exitRoom();
        });
        
        // Debug sync status (only in development)
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            this.createSyncDebugPanel();
        }

        // Chat toggle for mobile
        document.getElementById('chatToggle').addEventListener('click', () => {
            this.toggleChat();
        });

        // Chat tabs
        const chatTabs = document.querySelectorAll('.chat-tab');
        chatTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                this.switchChatTab(tab.dataset.tab);
            });
        });
    }

    joinRoom() {
        this.socket.emit('joinRoom', {
            roomCode: this.roomCode,
            userId: this.userId,
            userName: this.userName
        });
    }

    handleRoomJoined(data) {
        console.log('Room data received:', data);
        
        // Wait for sync manager to be ready
        setTimeout(() => {
            // Initialize all tools with existing data
            if (window.chatApp) {
                window.chatApp.handleRoomData(data);
            }
            
            if (window.whiteboardApp && data.whiteboardData) {
                window.whiteboardApp.loadData(data.whiteboardData);
            }
            
            if (window.notesApp && data.notesContent) {
                window.notesApp.setContent(data.notesContent);
            }
            
            if (window.videoApp && data.currentVideo) {
                window.videoApp.loadVideoFromUrl(data.currentVideo);
                if (data.videoState) {
                    window.videoApp.updateVideoState(data.videoState);
                }
            }
            
            this.showNotification('Welcome to the study room!', 'success');
        }, 100); // Small delay to ensure sync manager is initialized
    }
    
    createSyncDebugPanel() {
        // Create debug panel
        const debugPanel = document.createElement('div');
        debugPanel.id = 'syncDebugPanel';
        debugPanel.style.cssText = `
            position: fixed;
            top: 70px;
            right: 10px;
            width: 200px;
            background: var(--bg-primary);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 10px;
            font-size: 0.8rem;
            box-shadow: var(--shadow);
            z-index: 9999;
            display: none;
        `;
        
        debugPanel.innerHTML = `
            <div style="font-weight: bold; margin-bottom: 8px; color: var(--accent-primary);">Sync Status</div>
            <div id="syncStatus">Initializing...</div>
            <div id="syncOffset" style="margin-top: 4px;">Offset: --</div>
            <div id="syncDelay" style="margin-top: 4px;">Delay: --</div>
            <button onclick="window.syncManager?.debugSync()" style="margin-top: 8px; padding: 4px 8px; font-size: 0.7rem;">Debug</button>
        `;
        
        document.body.appendChild(debugPanel);
        
        // Add toggle button
        const toggleBtn = document.createElement('button');
        toggleBtn.innerHTML = 'SYNC';
        toggleBtn.style.cssText = `
            position: fixed;
            top: 70px;
            right: 10px;
            padding: 4px 8px;
            background: var(--accent-primary);
            color: white;
            border: none;
            border-radius: 4px;
            font-size: 0.7rem;
            cursor: pointer;
            z-index: 10000;
        `;
        
        toggleBtn.addEventListener('click', () => {
            debugPanel.style.display = debugPanel.style.display === 'none' ? 'block' : 'none';
        });
        
        document.body.appendChild(toggleBtn);
        
        // Update sync status
        if (this.syncManager) {
            this.syncManager.onSync((status) => {
                this.updateSyncDebugPanel(status);
            });
        }
        
        // Update every few seconds
        setInterval(() => {
            this.updateSyncDebugPanel();
        }, 3000);
    }
    
    updateSyncDebugPanel(status = null) {
        const statusEl = document.getElementById('syncStatus');
        const offsetEl = document.getElementById('syncOffset');
        const delayEl = document.getElementById('syncDelay');
        
        if (!statusEl) return;
        
        if (this.syncManager) {
            const syncStatus = status || this.syncManager.getSyncStatus();
            statusEl.textContent = syncStatus.synchronized ? 'Synchronized' : 'Not Synced';
            statusEl.style.color = syncStatus.synchronized ? 'var(--success-color)' : 'var(--danger-color)';
            offsetEl.textContent = `Offset: ${Math.round(syncStatus.serverOffset)}ms`;
            delayEl.textContent = `Delay: ${Math.round(syncStatus.networkDelay)}ms`;
        } else {
            statusEl.textContent = 'Manager not ready';
            statusEl.style.color = 'var(--warning-color)';
        }
    }

    switchTool(tool) {
        if (this.currentTool === tool) return;

        // Update sidebar active state
        document.querySelectorAll('.tool-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tool="${tool}"]`).classList.add('active');

        // Update panels
        document.querySelectorAll('.tool-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        document.getElementById(`${tool}-panel`).classList.add('active');

        this.currentTool = tool;

        // Initialize tool if needed
        this.initializeTool(tool);
    }

    initializeTool(tool) {
        switch(tool) {
            case 'whiteboard':
                if (!window.whiteboardApp) {
                    window.whiteboardApp = new WhiteboardApp(this.socket, this.roomCode);
                }
                break;
            case 'watch':
                if (!window.videoApp) {
                    window.videoApp = new VideoApp(this.socket, this.roomCode);
                }
                break;
            case 'notes':
                if (!window.notesApp) {
                    window.notesApp = new NotesApp(this.socket, this.roomCode);
                }
                break;
            case 'pdf-reader':
                if (!window.pdfReaderApp) {
                    window.pdfReaderApp = new PDFReaderApp(this.socket, this.roomCode);
                }
                break;
        }
    }

    copyRoomLink() {
        const roomUrl = `${window.location.origin}?room=${this.roomCode}`;
        
        navigator.clipboard.writeText(roomUrl).then(() => {
            this.showNotification('Room link copied to clipboard!', 'success');
        }).catch(() => {
            // Fallback
            const textArea = document.createElement('textarea');
            textArea.value = roomUrl;
            document.body.appendChild(textArea);
            textArea.select();
            document.execCommand('copy');
            document.body.removeChild(textArea);
            this.showNotification('Room link copied to clipboard!', 'success');
        });
    }

    toggleTheme() {
        const newTheme = this.theme === 'light' ? 'dark' : 'light';
        this.setTheme(newTheme);
    }

    setTheme(theme) {
        this.theme = theme;
        document.body.className = `theme-${theme}`;
        
        const themeIcon = document.querySelector('#themeToggle i');
        themeIcon.className = theme === 'light' ? 'fas fa-moon' : 'fas fa-sun';
        
        localStorage.setItem('theme', theme);
    }

    toggleChat() {
        const chatPanel = document.querySelector('.chat-panel');
        chatPanel.classList.toggle('open');
        
        const toggleIcon = document.querySelector('#chatToggle i');
        const isOpen = chatPanel.classList.contains('open');
        toggleIcon.className = isOpen ? 'fas fa-chevron-left' : 'fas fa-chevron-right';
    }

    switchChatTab(tab) {
        // Update tab buttons
        document.querySelectorAll('.chat-tab').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tab}"]`).classList.add('active');

        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
        });
        document.getElementById(`${tab}-tab`).classList.add('active');
    }

    exitRoom() {
        if (confirm('Are you sure you want to leave the room?')) {
            this.socket.disconnect();
            sessionStorage.clear();
            window.location.href = '/';
        }
    }

    setupMobileMenus() {
        const mobileSidebarToggle = document.getElementById('mobileSidebarToggle');
        const mobileChatToggle = document.getElementById('mobileChatToggle');
        const mobileOverlay = document.getElementById('mobileOverlay');
        const sidebar = document.querySelector('.sidebar');
        const chatPanel = document.querySelector('.chat-panel');
        
        // Mobile sidebar toggle
        mobileSidebarToggle?.addEventListener('click', () => {
            this.toggleMobileSidebar();
        });
        
        // Mobile chat toggle (only for tablet/mobile)
        mobileChatToggle?.addEventListener('click', () => {
            this.toggleMobileChat();
        });
        
        // Overlay click to close menus
        mobileOverlay?.addEventListener('click', () => {
            this.closeAllMobileMenus();
        });
        
        // Close menus on window resize if needed
        window.addEventListener('resize', () => {
            if (window.innerWidth >= 1200) {
                this.closeAllMobileMenus();
            }
        });
        
        // Touch handling for better mobile experience
        this.setupTouchHandling();
    }
    
    toggleMobileSidebar() {
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.getElementById('mobileOverlay');
        
        if (sidebar.classList.contains('mobile-open')) {
            this.closeMobileSidebar();
        } else {
            this.openMobileSidebar();
        }
    }
    
    openMobileSidebar() {
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.getElementById('mobileOverlay');
        
        sidebar.classList.add('mobile-open');
        overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
    
    closeMobileSidebar() {
        const sidebar = document.querySelector('.sidebar');
        const overlay = document.getElementById('mobileOverlay');
        
        sidebar.classList.remove('mobile-open');
        if (!document.querySelector('.chat-panel.tablet-open')) {
            overlay.classList.remove('active');
            document.body.style.overflow = 'auto';
        }
    }
    
    toggleMobileChat() {
        const chatPanel = document.querySelector('.chat-panel');
        const overlay = document.getElementById('mobileOverlay');
        
        if (window.innerWidth <= 767) {
            // Mobile: Bottom sheet style
            chatPanel.classList.toggle('mobile-hidden');
        } else {
            // Tablet: Overlay style
            if (chatPanel.classList.contains('tablet-open')) {
                this.closeMobileChat();
            } else {
                this.openMobileChat();
            }
        }
    }
    
    openMobileChat() {
        const chatPanel = document.querySelector('.chat-panel');
        const overlay = document.getElementById('mobileOverlay');
        
        if (window.innerWidth <= 767) {
            chatPanel.classList.remove('mobile-hidden');
        } else {
            chatPanel.classList.add('tablet-open');
            overlay.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }
    
    closeMobileChat() {
        const chatPanel = document.querySelector('.chat-panel');
        const overlay = document.getElementById('mobileOverlay');
        
        if (window.innerWidth <= 767) {
            chatPanel.classList.add('mobile-hidden');
        } else {
            chatPanel.classList.remove('tablet-open');
            if (!document.querySelector('.sidebar.mobile-open')) {
                overlay.classList.remove('active');
                document.body.style.overflow = 'auto';
            }
        }
    }
    
    closeAllMobileMenus() {
        this.closeMobileSidebar();
        this.closeMobileChat();
    }
    
    setupTouchHandling() {
        // Add touch-friendly scrolling for tool list on mobile
        const toolList = document.querySelector('.tool-list');
        if (toolList) {
            let isScrolling = false;
            
            toolList.addEventListener('touchstart', () => {
                isScrolling = false;
            });
            
            toolList.addEventListener('touchmove', () => {
                isScrolling = true;
            });
            
            // Prevent tool switching if user is scrolling
            toolList.addEventListener('touchend', (e) => {
                if (isScrolling) {
                    e.preventDefault();
                }
            });
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        
        const colors = {
            success: '#28a745',
            error: '#dc3545',
            warning: '#ffc107',
            info: '#17a2b8'
        };
        
        // Adjust position for mobile
        const isMobile = window.innerWidth <= 767;
        
        notification.style.cssText = `
            position: fixed;
            top: ${isMobile ? '70px' : '80px'};
            right: ${isMobile ? '10px' : '20px'};
            left: ${isMobile ? '10px' : 'auto'};
            background: ${colors[type] || colors.info};
            color: white;
            padding: ${isMobile ? '0.75rem 1rem' : '1rem 1.5rem'};
            border-radius: 8px;
            z-index: 10000;
            font-weight: 500;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            animation: slideInRight 0.3s ease;
            max-width: ${isMobile ? 'calc(100vw - 20px)' : '300px'};
            word-wrap: break-word;
            font-size: ${isMobile ? '0.9rem' : '1rem'};
        `;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.animation = 'slideOutRight 0.3s ease forwards';
            setTimeout(() => {
                if (document.body.contains(notification)) {
                    document.body.removeChild(notification);
                }
            }, 300);
        }, 4000);
    }

    // Utility methods for child components
    getSocket() {
        return this.socket;
    }

    getRoomCode() {
        return this.roomCode;
    }

    getUserId() {
        return this.userId;
    }

    getUserName() {
        return this.userName;
    }
}

// Initialize chat app first (it's needed by other components)
document.addEventListener('DOMContentLoaded', () => {
    // Add notification animations
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideInRight {
            from {
                transform: translateX(100%);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        
        @keyframes slideOutRight {
            from {
                transform: translateX(0);
                opacity: 1;
            }
            to {
                transform: translateX(100%);
                opacity: 0;
            }
        }
    `;
    document.head.appendChild(style);
    
    // Initialize chat first
    window.chatApp = new ChatApp();
    
    // Then initialize main room app
    window.roomApp = new RoomApp();
});
