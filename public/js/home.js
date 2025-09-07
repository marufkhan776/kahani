class HomeApp {
    constructor() {
        this.initializeElements();
        this.attachEventListeners();
    }

    initializeElements() {
        this.createRoomBtn = document.getElementById('createRoomBtn');
        this.joinRoomBtn = document.getElementById('joinRoomBtn');
        this.roomCodeInput = document.getElementById('roomCodeInput');
        this.createUserName = document.getElementById('createUserName');
        this.joinUserName = document.getElementById('joinUserName');
        this.roomModal = document.getElementById('roomModal');
        this.overlay = document.getElementById('overlay');
        this.roomCodeDisplay = document.getElementById('roomCodeDisplay');
        this.copyRoomCode = document.getElementById('copyRoomCode');
        this.enterRoomBtn = document.getElementById('enterRoomBtn');
        
        this.currentRoomCode = null;
        this.currentUserName = null;
    }

    attachEventListeners() {
        this.createRoomBtn.addEventListener('click', () => this.createRoom());
        this.joinRoomBtn.addEventListener('click', () => this.joinRoom());
        this.roomCodeInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.joinRoom();
        });
        this.copyRoomCode.addEventListener('click', () => this.copyToClipboard());
        this.enterRoomBtn.addEventListener('click', () => this.enterRoom());
        this.overlay.addEventListener('click', () => this.closeModal());
        
        // Format room code input
        this.roomCodeInput.addEventListener('input', (e) => {
            e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
        });
    }

    generateRoomCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excluding confusing chars
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    }

    async createRoom() {
        const userName = this.createUserName.value.trim();
        
        if (!userName) {
            this.showError('Please enter your name to create a room');
            this.createUserName.focus();
            return;
        }
        
        if (userName.length < 2) {
            this.showError('Name must be at least 2 characters long');
            this.createUserName.focus();
            return;
        }
        
        try {
            this.createRoomBtn.textContent = 'Creating...';
            this.createRoomBtn.disabled = true;

            const roomCode = this.generateRoomCode();
            this.currentRoomCode = roomCode;
            this.currentUserName = userName;
            
            // Simulate API call for room creation
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            this.roomCodeDisplay.textContent = roomCode;
            this.showModal();

        } catch (error) {
            console.error('Error creating room:', error);
            this.showError('Failed to create room. Please try again.');
        } finally {
            this.createRoomBtn.textContent = 'Create New Room';
            this.createRoomBtn.disabled = false;
        }
    }

    async joinRoom() {
        const userName = this.joinUserName.value.trim();
        const roomCode = this.roomCodeInput.value.trim();
        
        if (!userName) {
            this.showError('Please enter your name to join the room');
            this.joinUserName.focus();
            return;
        }
        
        if (userName.length < 2) {
            this.showError('Name must be at least 2 characters long');
            this.joinUserName.focus();
            return;
        }
        
        if (!roomCode) {
            this.showError('Please enter a room code');
            this.roomCodeInput.focus();
            return;
        }

        if (roomCode.length !== 6) {
            this.showError('Room code must be 6 characters long');
            this.roomCodeInput.focus();
            return;
        }

        try {
            this.joinRoomBtn.textContent = 'Joining...';
            this.joinRoomBtn.disabled = true;

            // Simulate API call to validate room
            await new Promise(resolve => setTimeout(resolve, 800));
            
            // For demo purposes, accept any 6-character code
            this.currentRoomCode = roomCode;
            this.currentUserName = userName;
            this.enterRoom();

        } catch (error) {
            console.error('Error joining room:', error);
            this.showError('Failed to join room. Please check the code and try again.');
        } finally {
            this.joinRoomBtn.textContent = 'Join Room';
            this.joinRoomBtn.disabled = false;
        }
    }

    enterRoom() {
        if (this.currentRoomCode && this.currentUserName) {
            // Store room code and user name in sessionStorage for the main app
            sessionStorage.setItem('roomCode', this.currentRoomCode);
            sessionStorage.setItem('userId', this.generateUserId());
            sessionStorage.setItem('userName', this.currentUserName);
            
            // Redirect to main application
            window.location.href = '/room.html';
        }
    }

    generateUserId() {
        return 'user_' + Math.random().toString(36).substr(2, 9);
    }

    copyToClipboard() {
        if (this.currentRoomCode) {
            navigator.clipboard.writeText(this.currentRoomCode).then(() => {
                const originalText = this.copyRoomCode.textContent;
                this.copyRoomCode.textContent = 'Copied!';
                this.copyRoomCode.style.background = '#28a745';
                
                setTimeout(() => {
                    this.copyRoomCode.textContent = originalText;
                    this.copyRoomCode.style.background = '#28a745';
                }, 2000);
            }).catch(() => {
                // Fallback for browsers that don't support clipboard API
                const textArea = document.createElement('textarea');
                textArea.value = this.currentRoomCode;
                document.body.appendChild(textArea);
                textArea.select();
                document.execCommand('copy');
                document.body.removeChild(textArea);
                
                this.copyRoomCode.textContent = 'Copied!';
                setTimeout(() => {
                    this.copyRoomCode.textContent = 'Copy';
                }, 2000);
            });
        }
    }

    showModal() {
        this.roomModal.style.display = 'block';
        this.overlay.style.display = 'block';
        document.body.style.overflow = 'hidden';
    }

    closeModal() {
        this.roomModal.style.display = 'none';
        this.overlay.style.display = 'none';
        document.body.style.overflow = 'auto';
    }

    showError(message) {
        const errorDiv = document.createElement('div');
        errorDiv.className = 'error-message';
        errorDiv.textContent = message;
        errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #ff6b6b;
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 8px;
            z-index: 10000;
            font-weight: 500;
            box-shadow: 0 4px 12px rgba(255, 107, 107, 0.3);
            animation: slideIn 0.3s ease;
        `;

        document.body.appendChild(errorDiv);

        setTimeout(() => {
            errorDiv.style.animation = 'slideOut 0.3s ease forwards';
            setTimeout(() => {
                document.body.removeChild(errorDiv);
            }, 300);
        }, 3000);
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new HomeApp();
});

// Add CSS for error animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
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
