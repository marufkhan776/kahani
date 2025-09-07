/**
 * Client-side Synchronization Manager
 * Handles timing synchronization with server and manages timing for all features
 */

class SyncManager {
    constructor(socket) {
        this.socket = socket;
        this.serverOffset = 0; // Difference between client and server time
        this.networkDelay = 0; // Estimated network delay
        this.lastSyncTime = 0;
        this.syncInterval = null;
        this.syncCallbacks = [];
        this.sequence = 0;
        
        // Timing precision settings
        this.SYNC_INTERVAL = 30000; // Sync every 30 seconds
        this.MAX_DESYNC_TOLERANCE = 1000; // 1 second max desync tolerance
        
        this.init();
    }
    
    init() {
        this.setupSocketListeners();
        this.startPeriodicSync();
        
        // Initial synchronization
        this.performSync();
        
        // Sync on reconnect
        this.socket.on('connect', () => {
            console.log('Reconnected - performing sync');
            this.performSync();
        });
        
        // Handle visibility changes to maintain sync
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this.needsResync()) {
                this.performSync();
            }
        });
    }
    
    setupSocketListeners() {
        this.socket.on('timeSynced', (data) => {
            this.handleTimeSyncResponse(data);
        });
    }
    
    startPeriodicSync() {
        // Clear existing interval
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
        }
        
        // Start new sync interval
        this.syncInterval = setInterval(() => {
            if (this.needsResync()) {
                this.performSync();
            }
        }, this.SYNC_INTERVAL);
    }
    
    needsResync() {
        const timeSinceLastSync = Date.now() - this.lastSyncTime;
        return timeSinceLastSync > this.SYNC_INTERVAL || this.lastSyncTime === 0;
    }
    
    performSync() {
        const syncId = this.generateSyncId();
        const clientTime = Date.now();
        
        console.log('Performing time synchronization...');
        
        this.socket.emit('syncTime', {
            clientTime: clientTime,
            syncId: syncId
        });
        
        // Store sync request time for round-trip calculation
        this._pendingSyncRequests = this._pendingSyncRequests || new Map();
        this._pendingSyncRequests.set(syncId, {
            clientTime: clientTime,
            sendTime: performance.now()
        });
    }
    
    handleTimeSyncResponse(data) {
        const now = performance.now();
        const syncRequest = this._pendingSyncRequests?.get(data.syncId);
        
        if (!syncRequest) {
            console.warn('Received sync response for unknown request');
            return;
        }
        
        // Calculate actual network delay
        const roundTripTime = now - syncRequest.sendTime;
        this.networkDelay = roundTripTime / 2;
        
        // Update server offset
        this.serverOffset = data.clientOffset;
        this.lastSyncTime = Date.now();
        
        console.log('Time synchronization completed:', {
            serverOffset: this.serverOffset,
            networkDelay: this.networkDelay,
            roundTripTime: roundTripTime
        });
        
        // Clean up
        this._pendingSyncRequests.delete(data.syncId);
        
        // Notify callbacks
        this.syncCallbacks.forEach(callback => {
            try {
                callback({
                    serverOffset: this.serverOffset,
                    networkDelay: this.networkDelay,
                    synchronized: true
                });
            } catch (error) {
                console.error('Sync callback error:', error);
            }
        });
    }
    
    // Get synchronized server time
    getServerTime() {
        return Date.now() - this.serverOffset;
    }
    
    // Get client time adjusted for sync
    getClientTime() {
        return Date.now();
    }
    
    // Convert server timestamp to client time
    serverToClientTime(serverTimestamp) {
        return serverTimestamp + this.serverOffset;
    }
    
    // Convert client timestamp to estimated server time
    clientToServerTime(clientTimestamp) {
        return clientTimestamp - this.serverOffset;
    }
    
    // Create synchronized timestamp for actions
    createActionTimestamp() {
        return {
            clientTime: Date.now(),
            serverTime: this.getServerTime(),
            sequence: this.getNextSequence(),
            networkDelay: this.networkDelay
        };
    }
    
    // Generate next sequence number
    getNextSequence() {
        return ++this.sequence;
    }
    
    // Generate unique sync ID
    generateSyncId() {
        return `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    // Schedule action to happen at specific synchronized time
    scheduleAction(targetServerTime, action, context = null) {
        const currentServerTime = this.getServerTime();
        const delay = targetServerTime - currentServerTime;
        
        if (delay <= 0) {
            // Execute immediately if time has passed
            action.call(context);
            return null;
        }
        
        // Schedule execution
        const timeoutId = setTimeout(() => {
            action.call(context);
        }, delay);
        
        return timeoutId;
    }
    
    // Register callback for sync events
    onSync(callback) {
        this.syncCallbacks.push(callback);
    }
    
    // Remove sync callback
    offSync(callback) {
        const index = this.syncCallbacks.indexOf(callback);
        if (index > -1) {
            this.syncCallbacks.splice(index, 1);
        }
    }
    
    // Video synchronization helpers
    synchronizeVideoAction(action, currentTime = 0, seekTime = null) {
        const timestamp = this.createActionTimestamp();
        const actionData = {
            action: action,
            currentTime: currentTime,
            seekTime: seekTime,
            timestamp: timestamp,
            serverTime: timestamp.serverTime
        };
        
        return actionData;
    }
    
    // Calculate video time with network compensation
    calculateSynchronizedVideoTime(videoState) {
        if (!videoState || !videoState.isPlaying) {
            return videoState?.currentTime || 0;
        }
        
        const serverTime = this.getServerTime();
        const timeSinceUpdate = (serverTime - videoState.lastUpdate) / 1000; // Convert to seconds
        const compensatedTime = (videoState.currentTime || 0) + timeSinceUpdate;
        
        return Math.max(0, compensatedTime);
    }
    
    // Whiteboard synchronization helpers
    synchronizeDrawingAction(strokeData) {
        const timestamp = this.createActionTimestamp();
        return {
            ...strokeData,
            clientTimestamp: timestamp.clientTime,
            serverTimestamp: timestamp.serverTime,
            sequence: timestamp.sequence
        };
    }
    
    // Chat synchronization helpers
    synchronizeChatMessage(message) {
        const timestamp = this.createActionTimestamp();
        return {
            ...message,
            clientTimestamp: timestamp.clientTime,
            serverTimestamp: timestamp.serverTime,
            sequence: timestamp.sequence
        };
    }
    
    // Notes synchronization helpers
    synchronizeNotesUpdate(content) {
        const timestamp = this.createActionTimestamp();
        return {
            content: content,
            clientTimestamp: timestamp.clientTime,
            serverTimestamp: timestamp.serverTime,
            sequence: timestamp.sequence
        };
    }
    
    // PDF synchronization helpers
    synchronizePdfAction(actionData) {
        const timestamp = this.createActionTimestamp();
        return {
            ...actionData,
            clientTimestamp: timestamp.clientTime,
            serverTimestamp: timestamp.serverTime,
            sequence: timestamp.sequence
        };
    }
    
    // Get synchronization status
    getSyncStatus() {
        return {
            synchronized: this.lastSyncTime > 0,
            serverOffset: this.serverOffset,
            networkDelay: this.networkDelay,
            lastSyncTime: this.lastSyncTime,
            timeSinceSync: Date.now() - this.lastSyncTime
        };
    }
    
    // Debug helper
    debugSync() {
        const status = this.getSyncStatus();
        console.group('Sync Manager Status');
        console.log('Synchronized:', status.synchronized);
        console.log('Server Offset:', status.serverOffset + 'ms');
        console.log('Network Delay:', status.networkDelay + 'ms');
        console.log('Last Sync:', new Date(status.lastSyncTime).toLocaleString());
        console.log('Time Since Sync:', status.timeSinceSync + 'ms');
        console.log('Server Time:', new Date(this.getServerTime()).toLocaleString());
        console.log('Client Time:', new Date(this.getClientTime()).toLocaleString());
        console.groupEnd();
    }
    
    // Cleanup
    destroy() {
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
        }
        this.syncCallbacks = [];
        this._pendingSyncRequests?.clear();
    }
}

// Make it globally available
window.SyncManager = SyncManager;
