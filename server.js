const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');

// Timing synchronization utilities
class TimingSync {
    constructor() {
        this.serverStartTime = Date.now();
        this.clientOffsets = new Map(); // Store client clock offsets
    }
    
    // Get precise server timestamp
    getServerTime() {
        return Date.now();
    }
    
    // Calculate and store client offset
    calculateClientOffset(clientId, clientTime, serverReceiveTime) {
        const serverTime = this.getServerTime();
        const roundTripTime = serverTime - serverReceiveTime;
        const estimatedNetworkDelay = roundTripTime / 2;
        const clientOffset = (clientTime + estimatedNetworkDelay) - serverTime;
        
        this.clientOffsets.set(clientId, {
            offset: clientOffset,
            lastSync: serverTime,
            networkDelay: estimatedNetworkDelay,
            roundTripTime: roundTripTime
        });
        
        return {
            serverTime: serverTime,
            clientOffset: clientOffset,
            networkDelay: estimatedNetworkDelay
        };
    }
    
    // Synchronize action timestamp
    syncActionTime(clientId, clientTimestamp) {
        const clientData = this.clientOffsets.get(clientId);
        if (!clientData) {
            return this.getServerTime(); // Fallback to server time
        }
        
        // Adjust client timestamp using stored offset
        return clientTimestamp - clientData.offset;
    }
    
    // Create synchronized timestamp for broadcast
    createSyncTimestamp(clientId = null) {
        const serverTime = this.getServerTime();
        const clientData = clientId ? this.clientOffsets.get(clientId) : null;
        
        return {
            serverTime: serverTime,
            syncTime: serverTime,
            networkDelay: clientData ? clientData.networkDelay : 0,
            sequence: this.generateSequence()
        };
    }
    
    // Generate sequence number for action ordering
    generateSequence() {
        this._sequence = (this._sequence || 0) + 1;
        return this._sequence;
    }
    
    // Clean up old client data
    cleanupClient(clientId) {
        this.clientOffsets.delete(clientId);
    }
}

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

// Initialize timing synchronization
const timingSync = new TimingSync();

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));


// In-memory storage for rooms and their data
const rooms = new Map();

// Room data structure
class Room {
    constructor(code) {
        this.code = code;
        this.users = new Map();
        this.messages = [];
        this.pinnedMessages = [];
        this.whiteboardData = [];
        this.notesContent = '<p>Start taking collaborative notes here...</p>';
        this.currentVideo = null;
        this.videoState = {
            isPlaying: false,
            currentTime: 0,
            lastUpdate: Date.now(),
            hostId: null
        };
        this.pdfState = {
            currentPage: 1,
            totalPages: 0,
            filename: null,
            annotations: [],
            lastUpdate: Date.now()
        };
        this.createdAt = new Date();
        this.lastActivity = Date.now();
    }

    addUser(userId, userData) {
        this.users.set(userId, userData);
    }

    removeUser(userId) {
        this.users.delete(userId);
    }

    addMessage(message) {
        message.id = uuidv4();
        message.timestamp = timingSync.getServerTime();
        message.syncData = timingSync.createSyncTimestamp();
        this.messages.push(message);
        this.lastActivity = Date.now();
        
        // Keep only last 100 messages
        if (this.messages.length > 100) {
            this.messages = this.messages.slice(-100);
        }
    }

    pinMessage(messageId) {
        const message = this.messages.find(m => m.id === messageId);
        if (message && !this.pinnedMessages.find(p => p.id === messageId)) {
            this.pinnedMessages.push({ 
                ...message, 
                pinnedAt: timingSync.getServerTime(),
                syncData: timingSync.createSyncTimestamp()
            });
        }
    }
    
    // Synchronized whiteboard methods
    addWhiteboardStroke(strokeData, clientId) {
        strokeData.id = uuidv4();
        strokeData.timestamp = timingSync.syncActionTime(clientId, strokeData.clientTimestamp || Date.now());
        strokeData.syncData = timingSync.createSyncTimestamp(clientId);
        this.whiteboardData.push(strokeData);
        this.lastActivity = Date.now();
        return strokeData;
    }
    
    clearWhiteboard() {
        this.whiteboardData = [];
        this.lastActivity = Date.now();
    }
    
    // Synchronized video methods
    updateVideoState(state, clientId) {
        const now = timingSync.getServerTime();
        this.videoState = {
            ...this.videoState,
            ...state,
            lastUpdate: now,
            syncData: timingSync.createSyncTimestamp(clientId)
        };
        this.lastActivity = Date.now();
        return this.videoState;
    }
    
    // Synchronized notes methods
    updateNotes(content, clientId) {
        this.notesContent = content;
        this.lastActivity = Date.now();
        return {
            content: content,
            timestamp: timingSync.getServerTime(),
            syncData: timingSync.createSyncTimestamp(clientId)
        };
    }
    
    // Synchronized PDF methods
    updatePdfState(state, clientId) {
        const now = timingSync.getServerTime();
        this.pdfState = {
            ...this.pdfState,
            ...state,
            lastUpdate: now,
            syncData: timingSync.createSyncTimestamp(clientId)
        };
        this.lastActivity = Date.now();
        return this.pdfState;
    }
    
    addPdfAnnotation(annotation, clientId) {
        annotation.id = uuidv4();
        annotation.timestamp = timingSync.getServerTime();
        annotation.syncData = timingSync.createSyncTimestamp(clientId);
        this.pdfState.annotations.push(annotation);
        this.lastActivity = Date.now();
        return annotation;
    }

}

// Routes
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/room.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'room.html'));
});


// Socket.io connection handling
io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);
    
    // Handle timing synchronization
    socket.on('syncTime', (data) => {
        const receiveTime = Date.now();
        const syncResult = timingSync.calculateClientOffset(socket.id, data.clientTime, receiveTime);
        
        socket.emit('timeSynced', {
            serverTime: syncResult.serverTime,
            clientOffset: syncResult.clientOffset,
            networkDelay: syncResult.networkDelay,
            syncId: data.syncId
        });
    });

    socket.on('joinRoom', ({ roomCode, userId, userName }) => {
        try {
            // Create room if it doesn't exist
            if (!rooms.has(roomCode)) {
                rooms.set(roomCode, new Room(roomCode));
                console.log(`Room created: ${roomCode}`);
            }

            const room = rooms.get(roomCode);
            
            // Add user to room
            room.addUser(userId, {
                id: userId,
                name: userName || `User ${userId.slice(-4)}`,
                socketId: socket.id,
                joinedAt: new Date()
            });

            socket.join(roomCode);
            socket.roomCode = roomCode;
            socket.userId = userId;

            // Send room data to the joining user
            socket.emit('roomJoined', {
                roomCode,
                users: Array.from(room.users.values()),
                messages: room.messages,
                pinnedMessages: room.pinnedMessages,
                whiteboardData: room.whiteboardData,
                notesContent: room.notesContent,
                currentVideo: room.currentVideo,
                videoState: room.videoState,
                pdfState: room.pdfState
            });

            // Notify others about the new user
            socket.to(roomCode).emit('userJoined', {
                user: room.users.get(userId)
            });

            console.log(`User ${userId} joined room ${roomCode}`);
        } catch (error) {
            console.error('Error joining room:', error);
            socket.emit('error', { message: 'Failed to join room' });
        }
    });

    // Chat message handling - SIMPLIFIED FOR REAL-TIME
    socket.on('chatMessage', ({ message, roomCode, userId }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            const user = room.users.get(userId);
            if (!user) return;

            const messageData = {
                id: uuidv4(),
                text: message,
                sender: user.name,
                userId: userId,
                timestamp: Date.now()
            };

            room.messages.push(messageData);
            // Keep only last 100 messages
            if (room.messages.length > 100) {
                room.messages = room.messages.slice(-100);
            }

            // Broadcast to ALL users in room
            io.to(roomCode).emit('newMessage', messageData);
            console.log(`Chat message broadcasted to room ${roomCode}`);
        } catch (error) {
            console.error('Chat message error:', error);
        }
    });

    // Pin message
    socket.on('pinMessage', ({ messageId, roomCode }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            room.pinMessage(messageId);
            io.to(roomCode).emit('messagePinned', {
                messageId,
                pinnedMessages: room.pinnedMessages
            });
        } catch (error) {
            console.error('Pin message error:', error);
        }
    });

    // Whiteboard events - SIMPLIFIED FOR REAL-TIME
    socket.on('whiteboardUpdate', ({ data, roomCode }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            // Add to room data
            room.whiteboardData.push(data);
            
            // Broadcast to ALL users in room (including sender for confirmation)
            io.to(roomCode).emit('whiteboardUpdate', { data });
            console.log(`Whiteboard update broadcasted to room ${roomCode}`);
        } catch (error) {
            console.error('Whiteboard update error:', error);
        }
    });

    socket.on('whiteboardClear', ({ roomCode }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            room.whiteboardData = [];
            io.to(roomCode).emit('whiteboardClear');
        } catch (error) {
            console.error('Whiteboard clear error:', error);
        }
    });

    // Notes synchronization - SIMPLIFIED FOR REAL-TIME
    socket.on('notesUpdate', ({ content, roomCode }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            room.notesContent = content;
            
            // Broadcast to ALL other users in room (exclude sender)
            socket.to(roomCode).emit('notesUpdate', { content });
            console.log(`Notes updated and broadcasted to room ${roomCode}`);
        } catch (error) {
            console.error('Notes update error:', error);
        }
    });

    // Video synchronization - SIMPLIFIED FOR REAL-TIME
    socket.on('videoLoad', ({ url, roomCode }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            room.currentVideo = url;
            
            // Reset video state when new video is loaded
            const now = timingSync.getServerTime();
            room.videoState = {
                isPlaying: false,
                currentTime: 0,
                lastUpdate: now,
                hostId: socket.id
            };
            
            // Broadcast to ALL users in room with state
            io.to(roomCode).emit('videoLoad', { 
                url, 
                videoState: room.videoState,
                serverTime: now
            });
            console.log(`Video loaded and broadcasted to room ${roomCode}: ${url}`);
        } catch (error) {
            console.error('Video load error:', error);
        }
    });

    socket.on('videoControl', ({ action, data, roomCode, clientTimestamp }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;

            // Update room video state based on the action
            const now = timingSync.getServerTime();
            switch (action) {
                case 'play':
                    room.videoState.isPlaying = true;
                    room.videoState.currentTime = data?.currentTime || room.videoState.currentTime;
                    room.videoState.lastUpdate = now;
                    room.videoState.hostId = socket.id;
                    break;
                case 'pause':
                    room.videoState.isPlaying = false;
                    room.videoState.currentTime = data?.currentTime || room.videoState.currentTime;
                    room.videoState.lastUpdate = now;
                    room.videoState.hostId = socket.id;
                    break;
                case 'seek':
                    room.videoState.currentTime = data?.currentTime || 0;
                    room.videoState.lastUpdate = now;
                    room.videoState.hostId = socket.id;
                    break;
            }
            
            // Add timing synchronization data
            const syncData = timingSync.createSyncTimestamp(socket.id);
            
            // Broadcast to ALL users in room with updated state
            io.to(roomCode).emit('videoControl', { 
                action, 
                data, 
                videoState: room.videoState,
                serverTime: now,
                syncData
            });
            console.log(`Video control broadcasted to room ${roomCode}: ${action}, playing: ${room.videoState.isPlaying}, time: ${room.videoState.currentTime}`);
        } catch (error) {
            console.error('Video control error:', error);
        }
    });

    // PDF Reader events - SIMPLIFIED FOR REAL-TIME
    socket.on('pdfLoad', ({ roomCode, filename, totalPages }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;
            
            // Broadcast to ALL users in room
            io.to(roomCode).emit('pdfLoaded', { filename, totalPages });
            console.log(`PDF loaded and broadcasted to room ${roomCode}: ${filename}`);
        } catch (error) {
            console.error('PDF load error:', error);
        }
    });

    socket.on('pdfAnnotation', ({ roomCode, type, x, y, color, page }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;
            
            const annotation = { type, x, y, color, page };
            
            // Broadcast to ALL users in room
            io.to(roomCode).emit('pdfAnnotation', annotation);
            console.log(`PDF annotation broadcasted to room ${roomCode}`);
        } catch (error) {
            console.error('PDF annotation error:', error);
        }
    });

    socket.on('pdfPageChange', ({ roomCode, page }) => {
        try {
            const room = rooms.get(roomCode);
            if (!room) return;
            
            // Broadcast to ALL users in room
            io.to(roomCode).emit('pdfPageChanged', { page });
            console.log(`PDF page changed and broadcasted to room ${roomCode}: page ${page}`);
        } catch (error) {
            console.error('PDF page change error:', error);
        }
    });

    // Handle disconnection
    socket.on('disconnect', () => {
        try {
            // Clean up timing synchronization data
            timingSync.cleanupClient(socket.id);
            
            if (socket.roomCode && socket.userId) {
                const room = rooms.get(socket.roomCode);
                if (room) {
                    room.removeUser(socket.userId);
                    
                    // If this was the video host, reset video state
                    if (room.videoState.hostId === socket.id) {
                        room.videoState.hostId = null;
                        room.videoState.isPlaying = false;
                    }
                    
                    // Notify others about user leaving
                    socket.to(socket.roomCode).emit('userLeft', {
                        userId: socket.userId
                    });

                    // Clean up empty rooms (optional - keep for demo)
                    // if (room.users.size === 0) {
                    //     rooms.delete(socket.roomCode);
                    //     console.log(`Room deleted: ${socket.roomCode}`);
                    // }
                }
            }
            console.log(`User disconnected: ${socket.id}`);
        } catch (error) {
            console.error('Disconnect error:', error);
        }
    });
});

// Room cleanup (run every hour)
setInterval(() => {
    const now = new Date();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    rooms.forEach((room, code) => {
        if (now - room.createdAt > maxAge && room.users.size === 0) {
            rooms.delete(code);
            console.log(`Cleaned up empty room: ${code}`);
        }
    });
}, 60 * 60 * 1000); // Run every hour

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({ error: 'Internal server error' });
});

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Open http://localhost:${PORT} to access the application`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    server.close(() => {
        console.log('Process terminated');
    });
});

module.exports = { app, server, io };
