class VideoApp {
    constructor(socket, roomCode) {
        this.socket = socket;
        this.roomCode = roomCode;
        this.currentVideo = null;
        this.videoState = {
            isPlaying: false,
            currentTime: 0,
            lastUpdate: 0
        };
        this.isReceivingRemoteAction = false; // Flag to prevent sync loops
        
        console.log('📺 VideoApp initialized for room:', roomCode);
        
        this.init();
        this.setupSocketListeners();
    }

    init() {
        this.videoUrlInput = document.getElementById('videoUrl');
        this.loadVideoBtn = document.getElementById('loadVideoBtn');
        this.videoPlayer = document.getElementById('videoPlayer');
        
        this.setupEventListeners();
        this.enhanceVideoInput();
    }
    
    enhanceVideoInput() {
        // Add mobile-friendly enhancements to video input
        if (this.videoUrlInput) {
            // Mobile-specific placeholder and hints
            const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
            if (isMobile) {
                this.videoUrlInput.placeholder = 'Paste YouTube or video URL here';
                this.videoUrlInput.style.fontSize = '16px'; // Prevents zoom on iOS
            }
            
            // Add simple paste detection
            this.videoUrlInput.addEventListener('paste', (e) => {
                setTimeout(() => {
                    const pastedValue = this.videoUrlInput.value.trim();
                    if (pastedValue && (pastedValue.includes('youtu') || pastedValue.includes('.mp4'))) {
                        this.showNotification('URL detected! 🚀', 'success');
                    }
                }, 100);
            });
        }
    }

    setupEventListeners() {
        this.loadVideoBtn.addEventListener('click', () => {
            this.loadVideo();
        });

        this.videoUrlInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.loadVideo();
            }
        });
    }

    setupSocketListeners() {
        this.socket.on('videoLoad', (data) => {
            console.log('Received videoLoad event:', data);
            this.handleRemoteVideoLoad(data.url, data.videoState, data.serverTime);
        });

        this.socket.on('videoControl', (data) => {
            console.log('Received videoControl event:', data);
            this.handleRemoteVideoControl(data.action, data.data, data.videoState, data.serverTime);
        });
    }

    loadVideo() {
        const url = this.videoUrlInput.value.trim();
        if (!url) {
            this.showError('Please enter a video URL');
            return;
        }

        console.log('🚀 USER LOADING VIDEO:', url);
        
        if (this.isValidVideoUrl(url)) {
            // Immediately broadcast to ALL users (including self for confirmation)
            console.log('📡 Broadcasting video load to all users in room');
            this.socket.emit('videoLoad', {
                url: url,
                roomCode: this.roomCode
            });
        } else {
            this.showError('Please enter a valid video URL (YouTube, Google Drive, or direct video link)');
        }
    }

    handleRemoteVideoLoad(url, videoState = null, serverTime = null) {
        console.log('🎥 REMOTE VIDEO LOAD:', {
            url: url,
            videoState: videoState,
            currentVideo: this.currentVideo
        });
        
        // Set as receiving remote action to prevent loops
        this.isReceivingRemoteAction = true;
        
        // Always update current video and input
        this.currentVideo = url;
        if (this.videoUrlInput) {
            this.videoUrlInput.value = url;
        }
        
        // Embed the video
        this.embedVideo(url);
        
        // Update video state if provided
        if (videoState) {
            console.log('📊 Applying video state:', videoState);
            this.updateVideoState(videoState, serverTime);
        }
        
        // Reset flag after processing
        setTimeout(() => {
            this.isReceivingRemoteAction = false;
        }, 100);
        
        this.showNotification('Video synchronized 🎥', 'success');
    }

    isValidVideoUrl(url) {
        // Check for YouTube URLs
        const youtubeRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
        // Check for Google Drive URLs
        const driveRegex = /(?:https?:\/\/)?drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/;
        // Check for direct video URLs
        const videoRegex = /\.(mp4|webm|ogg|avi|mov)($|\?)/i;
        
        return youtubeRegex.test(url) || driveRegex.test(url) || videoRegex.test(url);
    }
    
    showMobileVideoGuidance() {
        this.showNotification('📱 For best mobile experience, use YouTube URLs or direct MP4 links', 'info');
        
        // Show a more detailed guidance modal
        setTimeout(() => {
            const guidance = document.createElement('div');
            guidance.className = 'mobile-video-guidance';
            guidance.innerHTML = `
                <div class="guidance-content">
                    <h3>📱 Mobile Video Guide</h3>
                    <div class="guidance-item">
                        <i class="fab fa-youtube"></i>
                        <div>
                            <strong>YouTube Videos (Recommended)</strong>
                            <p>Copy the YouTube video URL from the app or browser</p>
                            <code>https://youtube.com/watch?v=...</code>
                        </div>
                    </div>
                    <div class="guidance-item">
                        <i class="fas fa-file-video"></i>
                        <div>
                            <strong>Direct Video Files</strong>
                            <p>Use direct links to MP4 files for best compatibility</p>
                            <code>https://example.com/video.mp4</code>
                        </div>
                    </div>
                    <div class="guidance-note">
                        <i class="fas fa-info-circle"></i>
                        <p>Some video platforms may not work on mobile browsers. YouTube links work best!</p>
                    </div>
                    <button onclick="this.parentNode.parentNode.remove()" class="guidance-close">Got it!</button>
                </div>
            `;
            
            guidance.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: rgba(0, 0, 0, 0.8);
                z-index: 10000;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 1rem;
            `;
            
            document.body.appendChild(guidance);
            
            // Auto-remove after 10 seconds
            setTimeout(() => {
                if (document.body.contains(guidance)) {
                    guidance.remove();
                }
            }, 10000);
        }, 1000);
    }

    embedVideo(url) {
        console.log('Embedding video:', url);
        
        let embedHtml = '';
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        const isSmallScreen = window.innerWidth <= 768;
        
        if (this.isYouTubeUrl(url)) {
            const videoId = this.extractYouTubeId(url);
            console.log('YouTube video ID:', videoId);
            
            if (!videoId) {
                this.showError('Could not extract YouTube video ID');
                return;
            }
            
            // Try YouTube nocookie domain for better reliability
            const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&rel=0&modestbranding=1&autoplay=0&controls=1&playsinline=1&fs=1&origin=${encodeURIComponent(window.location.origin)}`;
            
            embedHtml = `
                <div class="video-wrapper ${isMobile ? 'mobile-video-wrapper' : ''}">
                    <iframe 
                        id="videoFrame"
                        src="${embedUrl}"
                        width="100%" 
                        height="100%" 
                        frameborder="0" 
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" 
                        allowfullscreen
                        webkitallowfullscreen
                        mozallowfullscreen
                        referrerpolicy="strict-origin-when-cross-origin"
                        sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
                        style="pointer-events: auto; min-height: ${isSmallScreen ? '300px' : '400px'}; border: none;">
                    </iframe>
                    <div class="video-fallback" style="display: none; text-align: center; padding: 2rem; background: var(--bg-secondary); border-radius: 8px;">
                        <i class="fab fa-youtube" style="font-size: 3rem; color: #ff0000; margin-bottom: 1rem;"></i>
                        <h3>Video Loading Issue</h3>
                        <p>The video couldn't load in the embedded player.</p>
                        <div style="margin-top: 1rem; gap: 0.5rem; display: flex; justify-content: center; flex-wrap: wrap;">
                            <a href="https://www.youtube.com/watch?v=${videoId}" target="_blank" class="control-btn" style="text-decoration: none;">
                                <i class="fab fa-youtube"></i> Open in YouTube
                            </a>
                            <button onclick="location.reload()" class="control-btn">
                                <i class="fas fa-refresh"></i> Reload Page
                            </button>
                        </div>
                    </div>
                    ${isMobile ? `
                        <div class="mobile-video-alternatives">
                            <p class="mobile-help-text">Having issues? Try these alternatives:</p>
                            <div class="mobile-buttons">
                                <a href="https://www.youtube.com/watch?v=${videoId}" target="_blank" class="mobile-alt-btn">
                                    <i class="fab fa-youtube"></i>
                                    Open in YouTube App
                                </a>
                                <button onclick="this.parentNode.parentNode.querySelector('iframe').requestFullscreen()" class="mobile-alt-btn">
                                    <i class="fas fa-expand"></i>
                                    Fullscreen
                                </button>
                            </div>
                        </div>
                    ` : ''}
                </div>
            `;
        } else if (this.isDirectVideoUrl(url)) {
            // HTML5 video - works well on both desktop and mobile
            embedHtml = `
                <div class="video-wrapper ${isMobile ? 'mobile-video-wrapper' : ''}">
                    <video 
                        id="videoFrame"
                        width="100%" 
                        height="100%" 
                        controls 
                        playsinline
                        webkit-playsinline
                        preload="metadata"
                        style="object-fit: contain; background: #000; min-height: ${isSmallScreen ? '250px' : '400px'};">
                        <source src="${url}" type="video/mp4">
                        <source src="${url}" type="video/webm">
                        <source src="${url}" type="video/ogg">
                        <p>Your browser doesn't support HTML5 video. <a href="${url}" target="_blank">Open video in new tab</a> instead.</p>
                    </video>
                    ${isMobile ? `
                        <div class="mobile-video-controls">
                            <button onclick="document.querySelector('#videoFrame').requestFullscreen()" class="mobile-fullscreen-control">
                                <i class="fas fa-expand"></i> Fullscreen
                            </button>
                        </div>
                    ` : ''}
                </div>
            `;
        } else if (this.isGoogleDriveUrl(url)) {
            const fileId = this.extractGoogleDriveId(url);
            if (!fileId) {
                this.showError('Could not extract Google Drive file ID');
                return;
            }
            
            // Try iframe first, with mobile alternative
            const embedUrl = `https://drive.google.com/file/d/${fileId}/preview`;
            embedHtml = `
                <div class="video-wrapper ${isMobile ? 'mobile-video-wrapper' : ''}">
                    <iframe 
                        id="videoFrame"
                        src="${embedUrl}"
                        width="100%" 
                        height="100%" 
                        frameborder="0" 
                        allow="autoplay"
                        style="min-height: ${isSmallScreen ? '300px' : '400px'};">
                    </iframe>
                    ${isMobile ? `
                        <div class="mobile-video-alternatives">
                            <p class="mobile-help-text">If the video doesn't load:</p>
                            <a href="https://drive.google.com/file/d/${fileId}/view" target="_blank" class="mobile-alt-btn">
                                <i class="fab fa-google-drive"></i>
                                Open in Google Drive
                            </a>
                        </div>
                    ` : ''}
                </div>
            `;
        } else {
            this.showError('Unsupported video format');
            return;
        }
        
        console.log('Setting video HTML for', isMobile ? 'mobile' : 'desktop');
        this.videoPlayer.innerHTML = embedHtml;
        
        // Setup video event listeners for synchronization
        this.setupVideoEventListeners();
        
        // Setup mobile enhancements
        if (isMobile) {
            this.setupMobileVideoEnhancements();
        }
        
        // Add iframe error detection
        setTimeout(() => {
            const iframe = document.getElementById('videoFrame');
            if (iframe && iframe.tagName === 'IFRAME') {
                iframe.addEventListener('error', () => {
                    console.error('YouTube iframe failed to load');
                    this.showVideoFallback();
                });
                
                // Check if iframe loaded successfully after a delay
                setTimeout(() => {
                    try {
                        // Try to access iframe content
                        const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
                        if (!iframeDoc) {
                            console.log('Iframe content not accessible (normal for YouTube)');
                        }
                    } catch (e) {
                        console.log('Iframe cross-origin restriction (normal for YouTube)');
                    }
                }, 3000);
            }
        }, 100);
        
        // Success message
        setTimeout(() => {
            this.showNotification('Video loaded successfully! 🎥', 'success');
            
            // Mobile-specific tips
            if (isMobile) {
                setTimeout(() => {
                    this.showNotification('💡 Tip: Use fullscreen for better viewing on mobile', 'info');
                }, 2000);
            }
        }, 1000);
    }

    isYouTubeUrl(url) {
        const youtubeRegex = /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
        return youtubeRegex.test(url);
    }
    
    isGoogleDriveUrl(url) {
        const driveRegex = /(?:https?:\/\/)?drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/;
        return driveRegex.test(url);
    }
    
    isDirectVideoUrl(url) {
        const videoRegex = /\.(mp4|webm|ogg|avi|mov)($|\?)/i;
        return videoRegex.test(url);
    }
    
    extractYouTubeId(url) {
        // Handle multiple YouTube URL formats
        const patterns = [
            /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
            /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([a-zA-Z0-9_-]{11})/,
            /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
            /(?:https?:\/\/)?(?:www\.)?m\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/
        ];
        
        for (const pattern of patterns) {
            const match = url.match(pattern);
            if (match) {
                return match[1];
            }
        }
        
        return null;
    }
    
    extractGoogleDriveId(url) {
        const driveRegex = /(?:https?:\/\/)?drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/;
        const match = url.match(driveRegex);
        return match ? match[1] : null;
    }

    handleRemoteVideoControl(action, data, videoState, serverTime) {
        console.log('🎥 REMOTE VIDEO CONTROL RECEIVED:', {
            action: action,
            data: data,
            videoState: videoState,
            serverTime: serverTime,
            currentVideo: this.currentVideo
        });
        
        // Update synchronized state
        if (videoState) {
            console.log('📊 Updating video state:', videoState);
            this.updateVideoState(videoState, serverTime);
        }
        
        // Apply the control action with timing compensation
        const iframe = document.getElementById('videoFrame');
        const videoElement = document.querySelector('#videoFrame');
        
        console.log('🔍 Video elements found:', {
            iframe: !!iframe,
            videoElement: !!videoElement,
            iframeType: iframe?.tagName,
            videoElementType: videoElement?.tagName
        });
        
        if (window.syncManager && videoState) {
            const compensatedTime = window.syncManager.calculateSynchronizedVideoTime(videoState);
            console.log('⏰ Using compensated time:', compensatedTime);
            
            switch (action) {
                case 'play':
                    console.log('▶️ Executing PLAY action');
                    this.executeVideoAction('play', compensatedTime, iframe, videoElement);
                    break;
                case 'pause':
                    console.log('⏸️ Executing PAUSE action');
                    this.executeVideoAction('pause', compensatedTime, iframe, videoElement);
                    break;
                case 'seek':
                    console.log('⏩ Executing SEEK action to:', data.currentTime || compensatedTime);
                    this.executeVideoAction('seek', data.currentTime || compensatedTime, iframe, videoElement);
                    break;
            }
        } else {
            console.log('🔄 Using fallback video control');
            // Fallback to simple control
            const currentTime = data?.currentTime || 0;
            this.executeVideoAction(action, currentTime, iframe, videoElement);
        }
    }

    // Updated synchronized video controls - ALL users can control
    syncVideoControls(action, currentTime = 0) {
        console.log(`Syncing video control: ${action} at time ${currentTime}`);
        
        const syncData = window.syncManager ? window.syncManager.synchronizeVideoAction(action, currentTime) : {
            action: action,
            currentTime: currentTime,
            timestamp: { clientTime: Date.now() }
        };
        
        this.socket.emit('videoControl', {
            action: action,
            data: { currentTime: currentTime },
            roomCode: this.roomCode,
            clientTimestamp: syncData.timestamp.clientTime
        });
    }
    
    // Update video state with synchronization
    updateVideoState(videoState, serverTime = null) {
        this.videoState = {
            ...this.videoState,
            ...videoState
        };
        
        if (serverTime && window.syncManager) {
            // Adjust for network delay and local time differences
            const clientTime = window.syncManager.serverToClientTime(serverTime);
            this.videoState.lastUpdate = clientTime;
        } else {
            this.videoState.lastUpdate = Date.now();
        }
        
        console.log('Updated video state:', this.videoState);
        
        // Apply the current state to the video (for new members)
        this.syncToCurrentState();
    }
    
    // Sync video to current state (for new members joining)
    syncToCurrentState() {
        if (!this.videoState || !this.currentVideo) {
            console.log('No video state or current video to sync to');
            return;
        }
        
        console.log('Syncing to current video state:', this.videoState);
        
        // Try multiple times to find the video element
        const attemptSync = (attempts = 0) => {
            const iframe = document.getElementById('videoFrame');
            const videoElement = document.querySelector('#videoFrame');
            
            if (!iframe && !videoElement) {
                if (attempts < 10) {
                    console.log(`Video element not ready yet, attempt ${attempts + 1}/10`);
                    setTimeout(() => attemptSync(attempts + 1), 500);
                    return;
                } else {
                    console.log('Failed to find video element after 10 attempts');
                    return;
                }
            }
            
            console.log(`Found video element, syncing state: playing=${this.videoState.isPlaying}, time=${this.videoState.currentTime}`);
            
            // Apply the current state immediately
            if (this.videoState.isPlaying) {
                // If video should be playing, seek to time and play
                this.executeVideoAction('seek', this.videoState.currentTime, iframe, videoElement);
                setTimeout(() => {
                    this.executeVideoAction('play', this.videoState.currentTime, iframe, videoElement);
                }, 200);
            } else {
                // If video should be paused, seek to time and pause
                this.executeVideoAction('seek', this.videoState.currentTime, iframe, videoElement);
                setTimeout(() => {
                    this.executeVideoAction('pause', this.videoState.currentTime, iframe, videoElement);
                }, 200);
            }
        };
        
        // Start attempting to sync
        setTimeout(attemptSync, 500);
    }
    
    // Execute video action - SIMPLIFIED
    executeVideoAction(action, time, iframe, videoElement) {
        console.log(`🇚 EXECUTING ${action.toUpperCase()} at time ${time}`);
        
        // Set flag to prevent sync loop when we execute remote actions
        this.isReceivingRemoteAction = true;
        
        if (videoElement && videoElement.tagName === 'VIDEO') {
            // HTML5 video element
            try {
                switch (action) {
                    case 'play':
                        if (time > 0) videoElement.currentTime = time;
                        videoElement.play().then(() => {
                            console.log('✓ Video playing successfully');
                        }).catch(e => console.error('Play failed:', e));
                        break;
                    case 'pause':
                        if (time > 0) videoElement.currentTime = time;
                        videoElement.pause();
                        console.log('✓ Video paused successfully');
                        break;
                    case 'seek':
                        videoElement.currentTime = time;
                        console.log('✓ Video seeked successfully to:', time);
                        break;
                }
            } catch (error) {
                console.error('Video control error:', error);
            }
        } else if (iframe) {
            // YouTube iframe
            try {
                switch (action) {
                    case 'play':
                        if (time > 0) {
                            iframe.contentWindow.postMessage(`{"event":"command","func":"seekTo","args":[${time}, true]}`, '*');
                        }
                        iframe.contentWindow.postMessage('{"event":"command","func":"playVideo","args":""}', '*');
                        console.log('✓ YouTube play command sent');
                        break;
                    case 'pause':
                        if (time > 0) {
                            iframe.contentWindow.postMessage(`{"event":"command","func":"seekTo","args":[${time}, true]}`, '*');
                        }
                        iframe.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
                        console.log('✓ YouTube pause command sent');
                        break;
                    case 'seek':
                        iframe.contentWindow.postMessage(`{"event":"command","func":"seekTo","args":[${time}, true]}`, '*');
                        console.log('✓ YouTube seek command sent to:', time);
                        break;
                }
            } catch (error) {
                console.error('YouTube control error:', error);
            }
        }
        
        // Reset flag after a short delay
        setTimeout(() => {
            this.isReceivingRemoteAction = false;
        }, 200);
    }
    
    // Legacy video control for fallback
    executeLegacyVideoControl(action, data, iframe) {
        if (!iframe) return;
        
        switch (action) {
            case 'play':
                iframe.contentWindow.postMessage('{"event":"command","func":"playVideo","args":""}', '*');
                break;
            case 'pause':
                iframe.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
                break;
            case 'seek':
                iframe.contentWindow.postMessage(`{"event":"command","func":"seekTo","args":[${data.time}, true]}`, '*');
                break;
        }
    }

    // Load video from URL (for remote sync)
    loadVideoFromUrl(url) {
        if (url) {
            this.currentVideo = url;
            this.videoUrlInput.value = url;
            this.embedVideo(url);
        }
    }

    showError(message) {
        if (window.roomApp) {
            window.roomApp.showNotification(message, 'error');
        }
    }

    showNotification(message, type = 'info') {
        if (window.roomApp) {
            window.roomApp.showNotification(message, type);
        }
    }
    
    showVideoFallback() {
        const fallback = document.querySelector('.video-fallback');
        const iframe = document.getElementById('videoFrame');
        
        if (fallback) {
            fallback.style.display = 'block';
        }
        
        if (iframe) {
            iframe.style.display = 'none';
        }
        
        this.showError('Video failed to load. Please try the YouTube link or reload the page.');
    }

    setupMobileVideoControls() {
        // Only setup mobile controls if we're on a mobile device
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || window.innerWidth <= 768;
        
        if (!isMobile) return;
        
        const videoWrapper = document.querySelector('.mobile-video-wrapper');
        const overlayControls = document.querySelector('.video-overlay-controls');
        const fullscreenBtn = document.querySelector('.mobile-fullscreen-btn');
        const rotateBtn = document.querySelector('.mobile-rotate-btn');
        
        if (!videoWrapper || !overlayControls) return;
        
        // Show mobile controls on touch
        let controlTimeout;
        const showControls = () => {
            overlayControls.style.display = 'flex';
            clearTimeout(controlTimeout);
            controlTimeout = setTimeout(() => {
                overlayControls.style.display = 'none';
            }, 3000);
        };
        
        videoWrapper.addEventListener('touchstart', showControls);
        videoWrapper.addEventListener('click', showControls);
        
        // Fullscreen functionality
        if (fullscreenBtn) {
            fullscreenBtn.addEventListener('click', () => {
                this.requestVideoFullscreen();
            });
        }
        
        // Orientation change functionality
        if (rotateBtn) {
            rotateBtn.addEventListener('click', () => {
                this.requestLandscapeMode();
            });
        }
        
        // Handle orientation changes
        this.setupOrientationHandling();
    }
    
    requestVideoFullscreen() {
        const videoWrapper = document.querySelector('.mobile-video-wrapper');
        const videoElement = document.querySelector('#videoFrame');
        
        if (!videoWrapper && !videoElement) return;
        
        // For HTML5 video elements, try to use the video element first
        const elementToFullscreen = videoElement && videoElement.tagName === 'VIDEO' ? videoElement : videoWrapper;
        
        try {
            if (elementToFullscreen.requestFullscreen) {
                elementToFullscreen.requestFullscreen();
            } else if (elementToFullscreen.webkitRequestFullscreen) {
                elementToFullscreen.webkitRequestFullscreen();
            } else if (elementToFullscreen.webkitEnterFullscreen) {
                // iOS Safari specific for video elements
                elementToFullscreen.webkitEnterFullscreen();
            } else if (elementToFullscreen.mozRequestFullScreen) {
                elementToFullscreen.mozRequestFullScreen();
            } else if (elementToFullscreen.msRequestFullscreen) {
                elementToFullscreen.msRequestFullscreen();
            }
        } catch (error) {
            console.warn('Fullscreen not supported:', error);
            this.showNotification('Fullscreen not supported on this device', 'warning');
        }
    }
    
    requestLandscapeMode() {
        try {
            if (screen.orientation && screen.orientation.lock) {
                screen.orientation.lock('landscape').catch(() => {
                    this.showNotification('Please rotate your device manually', 'info');
                });
            } else {
                this.showNotification('Please rotate your device to landscape for better viewing', 'info');
            }
        } catch (error) {
            this.showNotification('Please rotate your device to landscape manually', 'info');
        }
    }
    
    setupOrientationHandling() {
        const handleOrientationChange = () => {
            const videoWrapper = document.querySelector('.mobile-video-wrapper');
            if (!videoWrapper) return;
            
            // Adjust video container for orientation
            if (window.innerHeight < window.innerWidth) {
                // Landscape mode
                videoWrapper.classList.add('landscape-mode');
                this.adjustForLandscape();
            } else {
                // Portrait mode
                videoWrapper.classList.remove('landscape-mode');
                this.adjustForPortrait();
            }
        };
        
        // Listen for orientation changes
        window.addEventListener('orientationchange', () => {
            setTimeout(handleOrientationChange, 100); // Small delay to ensure layout is updated
        });
        
        window.addEventListener('resize', handleOrientationChange);
        
        // Initial check
        handleOrientationChange();
    }
    
    adjustForLandscape() {
        // When in landscape, make video take more screen space
        const watchPanel = document.getElementById('watch-panel');
        const mainContainer = document.querySelector('.main-container');
        
        if (watchPanel && watchPanel.classList.contains('active')) {
            mainContainer?.classList.add('video-landscape-mode');
        }
    }
    
    adjustForPortrait() {
        // Reset to normal layout in portrait
        const mainContainer = document.querySelector('.main-container');
        mainContainer?.classList.remove('video-landscape-mode');
    }
    
    setupVideoEventListeners() {
        setTimeout(() => {
            const videoElement = document.querySelector('#videoFrame');
            const iframe = document.getElementById('videoFrame');
            
            if (videoElement && videoElement.tagName === 'VIDEO') {
                // For HTML5 video elements, add synchronized event handling
                this.setupHTML5VideoSync(videoElement);
            } else if (iframe && iframe.tagName === 'IFRAME') {
                // For YouTube iframes, setup API communication
                this.setupYouTubeSync(iframe);
            }
        }, 500);
    }
    
    setupHTML5VideoSync(videoElement) {
        console.log('🎥 Setting up HTML5 video synchronization');
        
        // Core video events
        videoElement.addEventListener('loadstart', () => {
            console.log('Video loading started');
        });
        
        videoElement.addEventListener('loadeddata', () => {
            console.log('Video data loaded');
            this.makeVideoTouchFriendly(videoElement);
        });
        
        videoElement.addEventListener('error', (e) => {
            console.error('Video error:', e);
            this.showError('Failed to load video');
        });
        
        // SIMPLE synchronization - ANY user action syncs to ALL users
        let lastSyncTime = 0;
        
        videoElement.addEventListener('play', () => {
            // Skip if we're currently receiving a remote action
            if (this.isReceivingRemoteAction) return;
            
            const now = Date.now();
            if (now - lastSyncTime > 250) { // Debounce
                console.log('▶️ USER PLAYED VIDEO - Broadcasting to all users');
                this.syncVideoControls('play', videoElement.currentTime);
                lastSyncTime = now;
            }
        });
        
        videoElement.addEventListener('pause', () => {
            // Skip if we're currently receiving a remote action
            if (this.isReceivingRemoteAction) return;
            
            const now = Date.now();
            if (now - lastSyncTime > 250) { // Debounce
                console.log('⏸️ USER PAUSED VIDEO - Broadcasting to all users');
                this.syncVideoControls('pause', videoElement.currentTime);
                lastSyncTime = now;
            }
        });
        
        videoElement.addEventListener('seeked', () => {
            // Skip if we're currently receiving a remote action
            if (this.isReceivingRemoteAction) return;
            
            const now = Date.now();
            if (now - lastSyncTime > 250) { // Debounce
                console.log('⏩ USER SEEKED VIDEO - Broadcasting to all users');
                this.syncVideoControls('seek', videoElement.currentTime);
                lastSyncTime = now;
            }
        });
        
        // Touch improvements
        videoElement.addEventListener('touchstart', (e) => {
            e.stopPropagation();
        }, { passive: true });
        
        videoElement.addEventListener('touchend', (e) => {
            e.stopPropagation();
        }, { passive: true });
    }
    
    setupYouTubeSync(iframe) {
        console.log('Setting up YouTube synchronization');
        
        // Enable YouTube API for all users
        // Listen for YouTube API messages
        window.addEventListener('message', (event) => {
            if (event.source !== iframe.contentWindow) return;
            
            try {
                const data = JSON.parse(event.data);
                
                // Handle YouTube player state changes
                if (data.event === 'video-progress') {
                    // Handle YouTube progress updates
                    const currentTime = data.info?.currentTime || 0;
                    if (this.videoState.isPlaying) {
                        // Periodic sync while playing
                        if (Date.now() - this.lastProgressSync > 5000) {
                            this.syncVideoControls('progress', currentTime);
                            this.lastProgressSync = Date.now();
                        }
                    }
                }
                
                // Handle YouTube player state changes (play, pause, etc.)
                if (data.event === 'onStateChange') {
                    const state = data.info;
                    switch (state) {
                        case 1: // Playing
                            console.log('YouTube video started playing');
                            this.syncVideoControls('play', data.info?.currentTime || 0);
                            break;
                        case 2: // Paused
                            console.log('YouTube video paused');
                            this.syncVideoControls('pause', data.info?.currentTime || 0);
                            break;
                    }
                }
                
            } catch (e) {
                // Ignore non-JSON messages
            }
        });
        
        // Enable API communication
        iframe.contentWindow.postMessage('{"event":"listening","id":"sync"}', '*');
    }
    
    setupMobileVideoEnhancements() {
        console.log('Setting up mobile video enhancements');
        
        // Add mobile-specific styling and behavior
        setTimeout(() => {
            const videoElement = document.querySelector('#videoFrame');
            const videoWrapper = document.querySelector('.mobile-video-wrapper');
            const allVideoWrappers = document.querySelectorAll('.video-wrapper');
            
            if (videoElement && videoElement.tagName === 'VIDEO') {
                this.enhanceHTML5VideoForMobile(videoElement);
            }
            
            // Apply mobile enhancements to all video wrappers
            allVideoWrappers.forEach(wrapper => {
                wrapper.classList.add('mobile-video-wrapper');
                this.addMobileVideoControls(wrapper);
                this.makeVideoWrapperTouchFriendly(wrapper);
            });
            
            // Also check for video player element directly
            const videoPlayerElement = document.getElementById('videoPlayer');
            if (videoPlayerElement) {
                const wrappersInPlayer = videoPlayerElement.querySelectorAll('.video-wrapper');
                wrappersInPlayer.forEach(wrapper => {
                    wrapper.classList.add('mobile-video-wrapper');
                    this.addMobileVideoControls(wrapper);
                    this.makeVideoWrapperTouchFriendly(wrapper);
                });
            }
            
            // Global mobile video window reference
            window.videoApp = this;
        }, 500);
    }
    
    enhanceHTML5VideoForMobile(videoElement) {
        // Make video more touch-friendly
        videoElement.style.touchAction = 'manipulation';
        videoElement.style.userSelect = 'none';
        videoElement.style.webkitUserSelect = 'none';
        videoElement.style.pointerEvents = 'auto';
        
        // Ensure mobile compatibility attributes
        videoElement.setAttribute('controls', 'true');
        videoElement.setAttribute('playsinline', 'true');
        videoElement.setAttribute('webkit-playsinline', 'true');
        videoElement.setAttribute('x5-video-player-type', 'h5');
        videoElement.setAttribute('x5-video-player-fullscreen', 'true');
        
        // Add mobile-specific event handlers
        videoElement.addEventListener('loadstart', () => {
            console.log('Video loading started on mobile');
        });
        
        videoElement.addEventListener('canplay', () => {
            console.log('Video can play on mobile');
            this.showNotification('Video ready to play!', 'success');
        });
        
        videoElement.addEventListener('error', (e) => {
            console.error('Mobile video error:', e);
            this.showError('Video failed to load. Try a different format or check your connection.');
        });
        
        // Double-tap to fullscreen on mobile
        let lastTap = 0;
        videoElement.addEventListener('touchend', (e) => {
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;
            if (tapLength < 500 && tapLength > 0) {
                // Double tap detected
                if (videoElement.requestFullscreen) {
                    videoElement.requestFullscreen();
                } else if (videoElement.webkitEnterFullscreen) {
                    videoElement.webkitEnterFullscreen();
                }
            }
            lastTap = currentTime;
        });
    }
    
    addMobileVideoControls(videoWrapper) {
        // Skip if controls already exist
        if (videoWrapper.querySelector('.mobile-video-controls')) {
            return;
        }
        
        // Add mobile-specific controls
        const controlsDiv = document.createElement('div');
        controlsDiv.className = 'mobile-video-controls';
        controlsDiv.innerHTML = `
            <button class="mobile-control-btn" id="playPauseBtn">
                <i class="fas fa-play" id="playPauseIcon"></i>
            </button>
            <button class="mobile-control-btn" id="fullscreenBtn">
                <i class="fas fa-expand"></i>
            </button>
        `;
        
        videoWrapper.appendChild(controlsDiv);
        
        // Add direct event listeners to buttons instead of using onclick attributes
        const playPauseBtn = videoWrapper.querySelector('#playPauseBtn');
        const fullscreenBtn = videoWrapper.querySelector('#fullscreenBtn');
        
        if (playPauseBtn) {
            playPauseBtn.addEventListener('click', () => {
                this.togglePlayPause();
            });
        }
        
        if (fullscreenBtn) {
            fullscreenBtn.addEventListener('click', () => {
                this.requestMobileFullscreen();
            });
        }
    }
    
    makeVideoWrapperTouchFriendly(wrapper) {
        // Make sure wrapper is an element
        if (!wrapper || !wrapper.addEventListener) {
            return;
        }
        
        // Apply touch-friendly attributes
        wrapper.style.touchAction = 'manipulation';
        wrapper.style.webkitTapHighlightColor = 'transparent';
        
        // Find video element or iframe within wrapper
        const videoOrIframe = wrapper.querySelector('video') || wrapper.querySelector('iframe');
        
        if (videoOrIframe) {
            // Ensure proper touch interaction
            videoOrIframe.style.pointerEvents = 'auto';
            videoOrIframe.style.touchAction = 'manipulation';
        }
        
        // Add double-tap to fullscreen functionality for wrappers
        let lastTap = 0;
        wrapper.addEventListener('touchend', (e) => {
            const currentTime = new Date().getTime();
            const tapLength = currentTime - lastTap;
            
            if (tapLength < 500 && tapLength > 0) {
                // Double tap detected - enter fullscreen
                this.requestMobileFullscreen();
            }
            
            lastTap = currentTime;
        });
    }
    
    togglePlayPause() {
        const videoElement = document.querySelector('#videoFrame');
        const playPauseIcon = document.getElementById('playPauseIcon');
        
        console.log('Mobile play/pause toggle pressed');
        
        if (videoElement && videoElement.tagName === 'VIDEO') {
            // HTML5 Video
            if (videoElement.paused) {
                videoElement.play().then(() => {
                    if (playPauseIcon) playPauseIcon.className = 'fas fa-pause';
                    // All users can control now
                    this.syncVideoControls('play', videoElement.currentTime);
                }).catch(error => {
                    console.error('Play failed:', error);
                    this.showError('Failed to play video. Try tapping the video directly.');
                });
            } else {
                videoElement.pause();
                if (playPauseIcon) playPauseIcon.className = 'fas fa-play';
                // All users can control now
                this.syncVideoControls('pause', videoElement.currentTime);
            }
        } else if (videoElement && videoElement.tagName === 'IFRAME') {
            // YouTube iframe - attempt to control via postMessage
            try {
                // Toggle the icon optimistically
                if (playPauseIcon) {
                    if (playPauseIcon.classList.contains('fa-play')) {
                        playPauseIcon.className = 'fas fa-pause';
                        videoElement.contentWindow.postMessage('{"event":"command","func":"playVideo","args":""}', '*');
                        // All users can control now
                        this.syncVideoControls('play', 0);
                    } else {
                        playPauseIcon.className = 'fas fa-play';
                        videoElement.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
                        // All users can control now
                        this.syncVideoControls('pause', 0);
                    }
                }
            } catch (error) {
                console.error('YouTube control failed:', error);
                this.showNotification('For YouTube videos, use the built-in controls or fullscreen mode', 'info');
            }
        } else {
            this.showNotification('No video controls available. Try using the native player controls.', 'warning');
        }
    }
    
    requestMobileFullscreen() {
        const videoElement = document.querySelector('#videoFrame');
        const videoWrapper = document.querySelector('.video-wrapper') || document.querySelector('.mobile-video-wrapper');
        
        // For HTML5 video, try to fullscreen the video element first
        if (videoElement && videoElement.tagName === 'VIDEO') {
            try {
                if (videoElement.requestFullscreen) {
                    videoElement.requestFullscreen();
                } else if (videoElement.webkitEnterFullscreen) {
                    // iOS Safari specific
                    videoElement.webkitEnterFullscreen();
                } else if (videoElement.webkitRequestFullscreen) {
                    videoElement.webkitRequestFullscreen();
                } else if (videoElement.mozRequestFullScreen) {
                    videoElement.mozRequestFullScreen();
                } else if (videoElement.msRequestFullscreen) {
                    videoElement.msRequestFullscreen();
                } else {
                    // Fallback to wrapper
                    this.requestWrapperFullscreen(videoWrapper);
                }
            } catch (error) {
                console.error('Video fullscreen failed:', error);
                this.requestWrapperFullscreen(videoWrapper);
            }
        } else if (videoWrapper) {
            // For iframes and other content, fullscreen the wrapper
            this.requestWrapperFullscreen(videoWrapper);
        } else {
            this.showNotification('Fullscreen not available for this video', 'warning');
        }
    }
    
    requestWrapperFullscreen(wrapper) {
        if (!wrapper) return;
        
        try {
            if (wrapper.requestFullscreen) {
                wrapper.requestFullscreen();
            } else if (wrapper.webkitRequestFullscreen) {
                wrapper.webkitRequestFullscreen();
            } else if (wrapper.mozRequestFullScreen) {
                wrapper.mozRequestFullScreen();
            } else if (wrapper.msRequestFullscreen) {
                wrapper.msRequestFullscreen();
            } else {
                this.showNotification('Fullscreen not supported on this device', 'warning');
            }
        } catch (error) {
            console.error('Wrapper fullscreen failed:', error);
            this.showNotification('Fullscreen failed. Try rotating your device.', 'info');
        }
    }
}
