class ChatApp {
    constructor() {
        this.socket = null;
        this.roomCode = null;
        this.userId = null;
        this.messages = [];
        this.pinnedMessages = [];
        
        this.initElements();
        this.setupEventListeners();
    }

    initElements() {
        this.messageInput = document.getElementById('messageInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.messagesList = document.getElementById('messagesList');
        this.pinnedList = document.getElementById('pinnedList');
    }

    setupEventListeners() {
        // Send message on Enter key or button click
        this.messageInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        this.sendBtn.addEventListener('click', () => {
            this.sendMessage();
        });

        // Auto-resize input
        this.messageInput.addEventListener('input', () => {
            this.autoResizeInput();
        });
    }

    handleRoomData(data) {
        if (window.roomApp) {
            this.socket = window.roomApp.getSocket();
            this.roomCode = window.roomApp.getRoomCode();
            this.userId = window.roomApp.getUserId();
        }

        if (this.socket) {
            this.setupSocketListeners();
        }

        // Load existing messages
        if (data.messages) {
            this.messages = data.messages;
            this.renderMessages();
        }

        if (data.pinnedMessages) {
            this.pinnedMessages = data.pinnedMessages;
            this.renderPinnedMessages();
        }
    }

    setupSocketListeners() {
        this.socket.on('newMessage', (messageData) => {
            this.addMessage(messageData);
        });

        this.socket.on('messagePinned', (data) => {
            this.pinnedMessages = data.pinnedMessages;
            this.renderPinnedMessages();
            this.showNotification('Message pinned successfully', 'success');
        });
    }

    sendMessage() {
        const text = this.messageInput.value.trim();
        if (!text || !this.socket) return;

        console.log('Sending chat message');
        this.socket.emit('chatMessage', {
            message: text,
            roomCode: this.roomCode,
            userId: this.userId
        });

        this.messageInput.value = '';
        this.autoResizeInput();
    }

    addMessage(messageData) {
        console.log('Received new message:', messageData.text);
        
        this.messages.push(messageData);
        
        // Keep only last 50 messages in memory for performance
        if (this.messages.length > 50) {
            this.messages = this.messages.slice(-50);
        }

        this.renderMessage(messageData);
        this.scrollToBottom();
    }

    renderMessages() {
        // Clear existing messages except welcome message
        const welcomeMsg = this.messagesList.querySelector('.welcome-message');
        this.messagesList.innerHTML = '';
        
        if (welcomeMsg) {
            this.messagesList.appendChild(welcomeMsg);
        }

        this.messages.forEach(message => {
            this.renderMessage(message);
        });

        this.scrollToBottom();
    }

    renderMessage(messageData) {
        const messageElement = document.createElement('div');
        messageElement.className = 'message';
        messageElement.dataset.messageId = messageData.id;

        const avatar = this.createAvatar(messageData.sender);
        const content = this.createMessageContent(messageData);
        
        messageElement.appendChild(avatar);
        messageElement.appendChild(content);

        this.messagesList.appendChild(messageElement);

        // Add context menu for message options
        this.addMessageContextMenu(messageElement, messageData);
    }

    createAvatar(senderName) {
        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.textContent = this.getInitials(senderName);
        avatar.style.background = this.getColorForUser(senderName);
        return avatar;
    }

    createMessageContent(messageData) {
        const content = document.createElement('div');
        content.className = 'message-content';

        const header = document.createElement('div');
        header.className = 'message-header';

        const sender = document.createElement('span');
        sender.className = 'message-sender';
        sender.textContent = messageData.sender;

        const time = document.createElement('span');
        time.className = 'message-time';
        time.textContent = this.formatTime(messageData.timestamp);

        header.appendChild(sender);
        header.appendChild(time);

        const text = document.createElement('div');
        text.className = 'message-text';
        text.innerHTML = this.formatMessageText(messageData.text);

        content.appendChild(header);
        content.appendChild(text);

        return content;
    }

    addMessageContextMenu(messageElement, messageData) {
        messageElement.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            this.showContextMenu(e.clientX, e.clientY, messageData);
        });

        // Also add double-click to pin
        messageElement.addEventListener('dblclick', () => {
            this.pinMessage(messageData.id);
        });
    }

    showContextMenu(x, y, messageData) {
        // Remove existing context menu
        const existingMenu = document.querySelector('.context-menu');
        if (existingMenu) {
            existingMenu.remove();
        }

        const menu = document.createElement('div');
        menu.className = 'context-menu';
        menu.style.cssText = `
            position: fixed;
            top: ${y}px;
            left: ${x}px;
            background: var(--bg-primary);
            border: 1px solid var(--border-color);
            border-radius: 6px;
            box-shadow: var(--shadow-hover);
            z-index: 10000;
            min-width: 120px;
        `;

        const pinOption = document.createElement('button');
        pinOption.textContent = 'Pin Message';
        pinOption.className = 'context-menu-item';
        pinOption.style.cssText = `
            width: 100%;
            padding: 0.5rem 1rem;
            background: none;
            border: none;
            text-align: left;
            cursor: pointer;
            color: var(--text-primary);
            font-size: 0.9rem;
            transition: background 0.2s ease;
        `;
        
        pinOption.addEventListener('mouseover', () => {
            pinOption.style.background = 'var(--bg-secondary)';
        });
        
        pinOption.addEventListener('mouseout', () => {
            pinOption.style.background = 'none';
        });

        pinOption.addEventListener('click', () => {
            this.pinMessage(messageData.id);
            menu.remove();
        });

        menu.appendChild(pinOption);
        document.body.appendChild(menu);

        // Remove menu on click outside
        setTimeout(() => {
            document.addEventListener('click', () => {
                if (document.body.contains(menu)) {
                    menu.remove();
                }
            }, { once: true });
        }, 0);
    }

    pinMessage(messageId) {
        if (!this.socket) return;

        this.socket.emit('pinMessage', {
            messageId,
            roomCode: this.roomCode
        });
    }

    renderPinnedMessages() {
        this.pinnedList.innerHTML = '';

        if (this.pinnedMessages.length === 0) {
            const placeholder = document.createElement('div');
            placeholder.className = 'pinned-placeholder';
            placeholder.innerHTML = `
                <i class="fas fa-thumbtack"></i>
                <p>No pinned messages yet</p>
            `;
            this.pinnedList.appendChild(placeholder);
            return;
        }

        this.pinnedMessages.forEach(message => {
            const pinnedElement = this.createPinnedMessage(message);
            this.pinnedList.appendChild(pinnedElement);
        });
    }

    createPinnedMessage(messageData) {
        const element = document.createElement('div');
        element.className = 'pinned-message';
        element.style.cssText = `
            padding: 1rem;
            border-bottom: 1px solid var(--border-color);
            cursor: pointer;
            transition: background 0.2s ease;
        `;

        element.addEventListener('mouseover', () => {
            element.style.background = 'var(--bg-secondary)';
        });

        element.addEventListener('mouseout', () => {
            element.style.background = 'none';
        });

        const header = document.createElement('div');
        header.style.cssText = `
            display: flex;
            align-items: center;
            gap: 0.5rem;
            margin-bottom: 0.5rem;
            font-size: 0.8rem;
            color: var(--text-secondary);
        `;

        const pinIcon = document.createElement('i');
        pinIcon.className = 'fas fa-thumbtack';
        pinIcon.style.color = 'var(--accent-primary)';

        const sender = document.createElement('span');
        sender.textContent = messageData.sender;
        sender.style.fontWeight = '600';

        const time = document.createElement('span');
        time.textContent = this.formatTime(messageData.pinnedAt);

        header.appendChild(pinIcon);
        header.appendChild(sender);
        header.appendChild(time);

        const content = document.createElement('div');
        content.className = 'pinned-content';
        content.innerHTML = this.formatMessageText(messageData.text);
        content.style.cssText = `
            font-size: 0.9rem;
            line-height: 1.4;
            color: var(--text-primary);
        `;

        element.appendChild(header);
        element.appendChild(content);

        return element;
    }

    formatMessageText(text) {
        // Basic text formatting
        let formatted = text;
        
        // Convert URLs to links
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        formatted = formatted.replace(urlRegex, '<a href="$1" target="_blank" rel="noopener noreferrer" style="color: var(--accent-primary);">$1</a>');
        
        // Convert line breaks
        formatted = formatted.replace(/\n/g, '<br>');
        
        return formatted;
    }

    formatTime(timestamp) {
        if (!timestamp) return '';
        
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;
        
        if (diff < 60000) { // Less than 1 minute
            return 'now';
        } else if (diff < 3600000) { // Less than 1 hour
            return `${Math.floor(diff / 60000)}m ago`;
        } else if (diff < 86400000) { // Less than 1 day
            return `${Math.floor(diff / 3600000)}h ago`;
        } else {
            return date.toLocaleDateString();
        }
    }

    getInitials(name) {
        return name.split(' ')
            .map(word => word.charAt(0).toUpperCase())
            .slice(0, 2)
            .join('');
    }

    getColorForUser(username) {
        const colors = [
            '#667eea', '#764ba2', '#f093fb', '#f5576c',
            '#4facfe', '#00f2fe', '#43e97b', '#38f9d7',
            '#ffecd2', '#fcb69f', '#a8edea', '#fed6e3'
        ];
        
        let hash = 0;
        for (let i = 0; i < username.length; i++) {
            hash = username.charCodeAt(i) + ((hash << 5) - hash);
        }
        
        return colors[Math.abs(hash) % colors.length];
    }

    autoResizeInput() {
        this.messageInput.style.height = 'auto';
        this.messageInput.style.height = Math.min(this.messageInput.scrollHeight, 120) + 'px';
    }

    scrollToBottom() {
        this.messagesList.scrollTop = this.messagesList.scrollHeight;
    }

    showNotification(message, type = 'info') {
        if (window.roomApp) {
            window.roomApp.showNotification(message, type);
        }
    }
}

// Don't auto-initialize - it will be initialized by room.js
