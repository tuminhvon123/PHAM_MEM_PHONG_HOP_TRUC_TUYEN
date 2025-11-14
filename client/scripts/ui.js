// UI Management
class UIManager {
    constructor(app) {
        this.app = app;
        this.initializeUI();
    }

    initializeUI() {
        console.log('🎨 Initializing UI...');
        this.updateCurrentTime();
        this.setupModalEvents();
    }

    setupModalEvents() {
        // Close invite modal
        const closeInviteBtn = document.getElementById('close-invite-modal');
        const closeInvite = document.getElementById('close-invite');
        if (closeInviteBtn) {
            closeInviteBtn.addEventListener('click', () => this.hideInviteModal());
        }
        if (closeInvite) {
            closeInvite.addEventListener('click', () => this.hideInviteModal());
        }

        // Share buttons
        const shareWhatsapp = document.getElementById('share-whatsapp');
        const shareTelegram = document.getElementById('share-telegram');
        const shareCopy = document.getElementById('share-copy');

        if (shareWhatsapp) {
            shareWhatsapp.addEventListener('click', () => this.shareVia('whatsapp'));
        }
        if (shareTelegram) {
            shareTelegram.addEventListener('click', () => this.shareVia('telegram'));
        }
        if (shareCopy) {
            shareCopy.addEventListener('click', () => this.shareVia('copy'));
        }

        // Settings modal
        const closeSettings = document.getElementById('close-settings');
        const cancelSettings = document.getElementById('cancel-settings');
        const applySettings = document.getElementById('apply-settings');

        if (closeSettings) {
            closeSettings.addEventListener('click', () => this.hideSettingsModal());
        }
        if (cancelSettings) {
            cancelSettings.addEventListener('click', () => this.hideSettingsModal());
        }
        if (applySettings) {
            applySettings.addEventListener('click', () => this.applySettings());
        }

        // Alert modal
        const alertConfirm = document.getElementById('alert-confirm');
        if (alertConfirm) {
            alertConfirm.addEventListener('click', () => this.hideAlertModal());
        }
    }

    renderParticipants(participants) {
        const container = document.getElementById('participants-container');
        const emptyState = document.getElementById('empty-state');
        
        if (!container) {
            console.error('❌ Không tìm thấy participants container');
            return;
        }

        if (participants.length === 0) {
            if (emptyState) emptyState.style.display = 'flex';
            container.innerHTML = '';
            return;
        }
        
        if (emptyState) emptyState.style.display = 'none';
        container.innerHTML = '';

        participants.forEach(participant => {
            const isLocal = participant.id === this.getSocketId();
            const participantEl = this.createParticipantElement(participant, isLocal);
            if (participantEl) {
                container.appendChild(participantEl);
            }
        });
    }

    createParticipantElement(participant, isLocal) {
        if (!participant || !participant.userName) {
            console.warn('⚠️ Participant data không hợp lệ:', participant);
            return null;
        }

        const participantEl = document.createElement('div');
        participantEl.className = 'participant';
        participantEl.id = isLocal ? 'local-participant' : `participant-${participant.id}`;
        
        const avatarText = participant.userName.charAt(0).toUpperCase();
        const audioIcon = participant.audio ? 'fa-microphone' : 'fa-microphone-slash';
        const videoIcon = participant.video ? 'fa-video' : 'fa-video-slash';
        const audioText = participant.audio ? 'Tắt tiếng' : 'Bật tiếng';
        const videoText = participant.video ? 'Tắt video' : 'Bật video';
        
        participantEl.innerHTML = `
            <div class="participant-header">
                <div class="participant-avatar">${avatarText}</div>
                <div class="participant-name">${participant.userName} ${isLocal ? '(Bạn)' : ''}</div>
                ${participant.isHost ? '<div class="host-badge">Chủ phòng</div>' : ''}
            </div>
            <div class="video-container">
                ${isLocal ? 
                    '<video autoplay muted playsinline></video>' : 
                    `<div id="video-${participant.id}">
                        <div class="video-placeholder">
                            <i class="fas ${videoIcon}"></i>
                        </div>
                    </div>`
                }
            </div>
            <div class="participant-controls">
                <button class="control-btn ${!participant.audio ? 'muted' : ''}">
                    <i class="fas ${audioIcon}"></i>
                    <span>${audioText}</span>
                </button>
                <button class="control-btn ${!participant.video ? 'muted' : ''}">
                    <i class="fas ${videoIcon}"></i>
                    <span>${videoText}</span>
                </button>
            </div>
        `;
        
        return participantEl;
    }

    showLocalVideo(stream) {
        if (!stream) {
            console.warn('⚠️ Không có stream để hiển thị');
            return;
        }

        // Đảm bảo có currentUser trước khi render
        if (!this.app.currentUser) {
            console.warn('⚠️ Chưa có currentUser, chờ render participants');
            return;
        }

        const localParticipant = document.getElementById('local-participant');
        if (localParticipant) {
            const videoElement = localParticipant.querySelector('video');
            if (videoElement) {
                videoElement.srcObject = stream;
            }
        } else {
            // Tạo local participant nếu chưa có
            this.renderParticipants([{
                id: this.getSocketId() || 'local',
                userName: this.app.currentUser.userName,
                isHost: this.app.currentUser.isHost,
                audio: true,
                video: true
            }]);
            
            // Thêm video sau khi render
            setTimeout(() => {
                const videoElement = document.querySelector('#local-participant video');
                if (videoElement && stream) {
                    videoElement.srcObject = stream;
                }
            }, 100);
        }
    }

    updateParticipantVideo(userId, stream) {
        if (!stream) {
            console.warn('⚠️ Không có stream để cập nhật cho user:', userId);
            return;
        }

        const videoContainer = document.getElementById(`video-${userId}`);
        if (videoContainer) {
            videoContainer.innerHTML = `<video autoplay playsinline></video>`;
            const videoElement = videoContainer.querySelector('video');
            if (videoElement) {
                videoElement.srcObject = stream;
            }
        } else {
            console.warn('⚠️ Không tìm thấy video container cho user:', userId);
        }
    }

    removeParticipantVideo(userId) {
        const participantEl = document.getElementById(`participant-${userId}`);
        if (participantEl) {
            participantEl.remove();
        }
        
        // Kiểm tra xem còn participant nào không
        const container = document.getElementById('participants-container');
        if (container && container.children.length === 0) {
            const emptyState = document.getElementById('empty-state');
            if (emptyState) {
                emptyState.style.display = 'flex';
            }
        }
    }

    updateParticipantAudio(userId, enabled) {
        const participantEl = document.getElementById(`participant-${userId}`);
        if (participantEl) {
            const audioIcon = participantEl.querySelector('.fa-microphone, .fa-microphone-slash');
            const audioText = participantEl.querySelector('.participant-controls span:first-child');
            const audioBtn = participantEl.querySelector('.control-btn:first-child');
            
            if (audioIcon && audioText && audioBtn) {
                if (enabled) {
                    audioIcon.className = 'fas fa-microphone';
                    audioText.textContent = 'Tắt tiếng';
                    audioBtn.classList.remove('muted');
                } else {
                    audioIcon.className = 'fas fa-microphone-slash';
                    audioText.textContent = 'Bật tiếng';
                    audioBtn.classList.add('muted');
                }
            }
        }
    }

    updateParticipantVideoUI(userId, enabled) {
        const participantEl = document.getElementById(`participant-${userId}`);
        if (participantEl) {
            const videoIcon = participantEl.querySelector('.fa-video, .fa-video-slash');
            const videoText = participantEl.querySelector('.participant-controls span:last-child');
            const videoBtn = participantEl.querySelector('.control-btn:last-child');
            
            if (videoIcon && videoText && videoBtn) {
                if (enabled) {
                    videoIcon.className = 'fas fa-video';
                    videoText.textContent = 'Tắt video';
                    videoBtn.classList.remove('muted');
                } else {
                    videoIcon.className = 'fas fa-video-slash';
                    videoText.textContent = 'Bật video';
                    videoBtn.classList.add('muted');
                }
            }
        }
    }

    updateParticipantsCount(count) {
        const countElement = document.getElementById('participants-count');
        if (countElement) {
            countElement.textContent = count;
        }
    }

    addMessage(sender, message, timestamp, isOwn = false) {
        const chatMessages = document.getElementById('chat-messages');
        if (!chatMessages) {
            console.error('❌ Không tìm thấy chat messages container');
            return;
        }

        const messageEl = document.createElement('div');
        messageEl.className = `message ${isOwn ? 'own' : ''}`;
        
        const time = timestamp ? new Date(timestamp).toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit'
        }) : new Date().toLocaleTimeString('vi-VN');
        
        messageEl.innerHTML = `
            <div class="message-sender">${sender || 'Unknown'}</div>
            <div class="message-text">${message || ''}</div>
            <div class="message-time">${time}</div>
        `;
        
        chatMessages.appendChild(messageEl);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    addSystemMessage(message) {
        const chatMessages = document.getElementById('chat-messages');
        if (!chatMessages) return;

        const messageEl = document.createElement('div');
        messageEl.className = 'message system';
        
        messageEl.innerHTML = `
            <div class="message-sender">Hệ thống</div>
            <div class="message-text">${message}</div>
            <div class="message-time">${new Date().toLocaleTimeString('vi-VN')}</div>
        `;
        
        chatMessages.appendChild(messageEl);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    enableControls() {
        this.setControlState('toggle-mic', false);
        this.setControlState('toggle-camera', false);
        this.setControlState('toggle-screen-share', false);
        this.setControlState('end-call', false);
        this.setControlState('chat-input', false);
        this.setControlState('send-message', false);
        this.setControlState('copy-link', false);
        this.setControlState('invite-friends', false);
        this.setControlState('share-room', false);
    }

    setControlState(controlId, disabled) {
        const control = document.getElementById(controlId);
        if (control) {
            control.disabled = disabled;
        }
    }

    updateAudioButton(isEnabled) {
        const button = document.getElementById('toggle-mic');
        if (!button) return;

        const icon = button.querySelector('i');
        const label = button.querySelector('.control-label');
        
        if (isEnabled) {
            if (icon) icon.className = 'fas fa-microphone';
            if (label) label.textContent = 'Tắt tiếng';
            button.classList.remove('muted');
        } else {
            if (icon) icon.className = 'fas fa-microphone-slash';
            if (label) label.textContent = 'Bật tiếng';
            button.classList.add('muted');
        }
    }

    updateVideoButton(isEnabled) {
        const button = document.getElementById('toggle-camera');
        if (!button) return;

        const icon = button.querySelector('i');
        const label = button.querySelector('.control-label');
        
        if (isEnabled) {
            if (icon) icon.className = 'fas fa-video';
            if (label) label.textContent = 'Tắt video';
            button.classList.remove('muted');
        } else {
            if (icon) icon.className = 'fas fa-video-slash';
            if (label) label.textContent = 'Bật video';
            button.classList.add('muted');
        }
    }

    updateScreenShareButton(isSharing) {
        const button = document.getElementById('toggle-screen-share');
        if (!button) return;

        const label = button.querySelector('.control-label');
        if (label) {
            if (isSharing) {
                label.textContent = 'Dừng chia sẻ';
                button.classList.add('active');
            } else {
                label.textContent = 'Chia sẻ';
                button.classList.remove('active');
            }
        }
    }

    updateConnectionStatus(status) {
        const statusElement = document.getElementById('connection-status');
        if (!statusElement) return;

        statusElement.className = `status-indicator ${status}`;
        
        const icon = statusElement.querySelector('i');
        const text = statusElement.querySelector('span');
        
        if (text) {
            switch(status) {
                case 'connected':
                    text.textContent = 'Đã kết nối';
                    if (icon) icon.style.color = '#4caf50';
                    break;
                case 'connecting':
                    text.textContent = 'Đang kết nối...';
                    if (icon) icon.style.color = '#ff9800';
                    break;
                case 'disconnected':
                    text.textContent = 'Mất kết nối';
                    if (icon) icon.style.color = '#f44336';
                    break;
            }
        }
    }

    updateMeetingInfo(roomId) {
        const meetingIdElement = document.getElementById('meeting-id');
        if (meetingIdElement) {
            meetingIdElement.textContent = `ID: ${roomId}`;
        }
    }

    updateInviteLink(roomId) {
        const inviteLink = document.getElementById('invite-link');
        const inviteUrl = document.getElementById('invite-url');
        
        const currentUrl = window.location.origin + window.location.pathname;
        const fullInviteUrl = `${currentUrl}?room=${roomId}`;
        
        if (inviteLink) {
            inviteLink.value = fullInviteUrl;
        }
        if (inviteUrl) {
            inviteUrl.value = fullInviteUrl;
        }
    }

    hideJoinModal() {
        const joinModal = document.getElementById('join-modal');
        if (joinModal) {
            joinModal.classList.remove('active');
        }
    }

    showJoinModal() {
        const joinModal = document.getElementById('join-modal');
        if (joinModal) {
            joinModal.classList.add('active');
        }
    }

    showJoinNotice(message) {
        const modalContent = document.querySelector('#join-modal .modal-content');
        if (!modalContent) return;

        const existingNotice = modalContent.querySelector('.url-join-notice');
        if (existingNotice) {
            existingNotice.remove();
        }
        
        const noticeHTML = `
            <div class="url-join-notice">
                <i class="fas fa-link"></i>
                ${message}
            </div>
        `;
        
        modalContent.insertAdjacentHTML('afterbegin', noticeHTML);
    }

    showLoading(message = 'Đang xử lý...') {
        let loadingOverlay = document.getElementById('loading-overlay');
        const loadingMessage = document.getElementById('loading-message');
        
        if (!loadingOverlay) {
            loadingOverlay = document.createElement('div');
            loadingOverlay.id = 'loading-overlay';
            loadingOverlay.className = 'loading-overlay';
            loadingOverlay.innerHTML = `
                <div class="loading-spinner"></div>
                <p id="loading-message">${message}</p>
            `;
            document.body.appendChild(loadingOverlay);
        }
        
        if (loadingMessage) {
            loadingMessage.textContent = message;
        }
        
        loadingOverlay.style.display = 'flex';
    }

    hideLoading() {
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) {
            loadingOverlay.style.display = 'none';
        }
    }

    showAlert(message) {
        // Sử dụng modal alert thay vì alert() thông thường
        this.showAlertModal('Thông báo', message);
    }

    showAlertModal(title, message) {
        const alertTitle = document.getElementById('alert-title');
        const alertMessage = document.getElementById('alert-message');
        const alertModal = document.getElementById('alert-modal');
        
        if (alertTitle) alertTitle.textContent = title;
        if (alertMessage) alertMessage.textContent = message;
        if (alertModal) alertModal.classList.add('active');
    }

    hideAlertModal() {
        const alertModal = document.getElementById('alert-modal');
        if (alertModal) {
            alertModal.classList.remove('active');
        }
    }

    showNotification(message, duration = 3000) {
        const notification = document.getElementById('notification');
        const text = document.getElementById('notification-text');
        
        if (notification && text) {
            text.textContent = message;
            notification.style.display = 'flex';
            
            setTimeout(() => {
                notification.style.display = 'none';
            }, duration);
        }
    }

    // Hiển thị modal mời bạn bè
    showInviteModal(roomId) {
        this.updateInviteLink(roomId);
        
        const inviteModal = document.getElementById('invite-modal');
        if (inviteModal) {
            inviteModal.classList.add('active');
        }
    }

    hideInviteModal() {
        const inviteModal = document.getElementById('invite-modal');
        if (inviteModal) {
            inviteModal.classList.remove('active');
        }
    }

    showSettingsModal() {
        const settingsModal = document.getElementById('settings-modal');
        if (settingsModal) {
            settingsModal.classList.add('active');
            this.loadDeviceSettings();
        }
    }

    hideSettingsModal() {
        const settingsModal = document.getElementById('settings-modal');
        if (settingsModal) {
            settingsModal.classList.remove('active');
        }
    }

    async loadDeviceSettings() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            
            const audioInput = document.getElementById('audio-input');
            const audioOutput = document.getElementById('audio-output');
            const videoInput = document.getElementById('video-input');
            
            if (audioInput) this.populateSelect(audioInput, devices, 'audioinput');
            if (audioOutput) this.populateSelect(audioOutput, devices, 'audiooutput');
            if (videoInput) this.populateSelect(videoInput, devices, 'videoinput');
            
        } catch (error) {
            console.error('Error loading device settings:', error);
        }
    }

    populateSelect(selectElement, devices, kind) {
        if (!selectElement) return;
        
        selectElement.innerHTML = '<option value="">Chọn thiết bị...</option>';
        
        const filteredDevices = devices.filter(device => device.kind === kind);
        
        filteredDevices.forEach(device => {
            const option = document.createElement('option');
            option.value = device.deviceId;
            option.textContent = device.label || `${kind} ${selectElement.children.length + 1}`;
            selectElement.appendChild(option);
        });
    }

    applySettings() {
        // TODO: Implement device settings application
        this.showNotification('Đã áp dụng cài đặt');
        this.hideSettingsModal();
    }

    shareVia(platform) {
        const inviteUrlInput = document.getElementById('invite-url');
        if (!inviteUrlInput) return;

        const inviteUrl = inviteUrlInput.value;
        if (!inviteUrl || inviteUrl === 'Chưa có phòng') {
            this.showAlert('Chưa có liên kết mời');
            return;
        }

        const message = `Tham gia phòng họp với tôi: ${inviteUrl}`;
        
        switch(platform) {
            case 'whatsapp':
                window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank');
                break;
            case 'telegram':
                window.open(`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent('Tham gia phòng họp')}`, '_blank');
                break;
            case 'copy':
                navigator.clipboard.writeText(inviteUrl).then(() => {
                    this.showNotification('Đã sao chép liên kết!');
                }).catch(() => {
                    // Fallback cho trình duyệt cũ
                    inviteUrlInput.select();
                    document.execCommand('copy');
                    this.showNotification('Đã sao chép liên kết!');
                });
                break;
        }
    }

    // Helper method để lấy socket ID an toàn
    getSocketId() {
        return this.app.socket ? this.app.socket.id : null;
    }

    updateCurrentTime() {
        const now = new Date();
        const timeString = now.toLocaleTimeString('vi-VN', { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        const timeElement = document.getElementById('current-time');
        if (timeElement) {
            timeElement.textContent = timeString;
        }
    }
}