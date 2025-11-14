// Main Application Logic
class VideoChatApp {
    constructor() {
        this.socket = null;
        this.currentUser = null;
        this.currentRoom = null;
        this.participants = new Map();
        this.localStream = null;
        
        this.initializeApp();
    }

    initializeApp() {
        console.log('🚀 Initializing Video Chat App...');
        
        // Initialize modules
        this.ui = new UIManager(this);
        this.webrtc = new WebRTCManager(this);
        
        // Setup event listeners
        this.setupEventListeners();
        
        // Update current time
        this.updateCurrentTime();
        setInterval(() => this.updateCurrentTime(), 60000);
        
        // Auto join from URL
        this.autoJoinFromURL();
    }

    setupEventListeners() {
        // Join meeting events
        document.getElementById('create-meeting').addEventListener('click', () => this.createMeeting());
        document.getElementById('join-meeting').addEventListener('click', () => this.joinMeeting());

        // Chat events
        document.getElementById('send-message').addEventListener('click', () => this.sendMessage());
        document.getElementById('chat-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.sendMessage();
        });

        // Control events
        document.getElementById('toggle-mic').addEventListener('click', () => this.toggleMicrophone());
        document.getElementById('toggle-camera').addEventListener('click', () => this.toggleCamera());
        document.getElementById('toggle-screen-share').addEventListener('click', () => this.toggleScreenShare());
        document.getElementById('end-call').addEventListener('click', () => this.leaveMeeting());

        // Copy invite link
        document.getElementById('copy-link').addEventListener('click', () => this.copyInviteLink());

        // Thêm event listeners mới
        document.getElementById('invite-friends').addEventListener('click', () => this.inviteFriends());
        document.getElementById('share-room').addEventListener('click', () => this.shareRoom());
    }

    async createMeeting() {
        const userName = document.getElementById('user-name').value.trim();
        if (!userName) {
            this.ui.showAlert('Vui lòng nhập tên của bạn');
            return;
        }

        try {
            this.ui.showLoading('Đang tạo phòng...');
            
            const response = await fetch('/api/rooms', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            const data = await response.json();
            
            if (data.success) {
                await this.joinRoom(data.roomId, userName, true);
            } else {
                throw new Error(data.message || 'Không thể tạo phòng');
            }
        } catch (error) {
            console.error('Error creating room:', error);
            this.ui.showAlert('Lỗi khi tạo phòng: ' + error.message);
        } finally {
            this.ui.hideLoading();
        }
    }

    async joinMeeting() {
        const userName = document.getElementById('user-name').value.trim();
        const roomId = document.getElementById('room-id').value.trim();
        
        if (!userName) {
            this.ui.showAlert('Vui lòng nhập tên của bạn');
            return;
        }

        if (!roomId) {
            this.ui.showAlert('Vui lòng nhập ID phòng');
            return;
        }

        try {
            this.ui.showLoading('Đang kết nối...');
            
            const response = await fetch(`/api/rooms/${roomId}`);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const data = await response.json();
            
            if (data.exists) {
                await this.joinRoom(roomId, userName, false);
            } else {
                this.ui.showAlert('Phòng không tồn tại');
            }
        } catch (error) {
            console.error('Error joining room:', error);
            this.ui.showAlert('Lỗi khi tham gia phòng: ' + error.message);
        } finally {
            this.ui.hideLoading();
        }
    }

    async joinRoom(roomId, userName, isHost) {
        try {
            console.log(`🚀 Đang tham gia phòng: ${roomId}, User: ${userName}, Host: ${isHost}`);
            
            // Cập nhật meeting ID trên UI
            this.ui.updateMeetingInfo(roomId);
            this.ui.updateInviteLink(roomId);
            this.currentRoom = roomId;

            // Kết nối socket TRƯỚC khi khởi tạo media
            await this.connectSocket(roomId, userName, isHost);
            
            // Sau khi socket connected, khởi tạo media
            await this.webrtc.initializeMedia();

            // Enable controls và chat sau khi join room
            this.ui.enableControls();
            this.ui.enableChat();
            this.ui.enableInviteButtons();
            
        } catch (error) {
            console.error('❌ Lỗi khi tham gia phòng:', error);
            
            if (error.name && (error.name.includes('NotAllowedError') || error.name.includes('NotFoundError'))) {
                this.ui.showAlert('Có thể tham gia phòng nhưng không có video/audio. Bạn vẫn có thể chat.');
            } else {
                this.ui.showAlert('Lỗi khi tham gia phòng: ' + error.message);
            }
        }
    }

    connectSocket(roomId, userName, isHost) {
        return new Promise((resolve, reject) => {
            this.socket = io();
            
            // Timeout sau 10 giây
            const timeout = setTimeout(() => {
                reject(new Error('Kết nối timeout. Vui lòng thử lại.'));
            }, 10000);

            this.socket.on('connect', () => {
                console.log('✅ Đã kết nối tới server với ID:', this.socket.id);
                clearTimeout(timeout);
                
                this.socket.emit('join-room', {
                    roomId: roomId,
                    userName: userName,
                    isHost: isHost
                });
                
                this.ui.updateConnectionStatus('connected');
                this.ui.hideJoinModal();
                resolve();
            });

            this.socket.on('connect_error', (error) => {
                console.error('❌ Lỗi kết nối socket:', error);
                clearTimeout(timeout);
                reject(new Error('Không thể kết nối đến server.'));
            });

            this.setupSocketListeners();
        });
    }

    setupSocketListeners() {
        this.socket.on('room-participants', (data) => {
            this.currentUser = data.currentUser;
            this.updateParticipants(data.participants);
            
            // Chỉ kết nối WebRTC với participants khác nếu có media
            if (this.webrtc.localStream) {
                this.webrtc.connectToParticipants(data.participants);
            }
        });

        this.socket.on('user-joined', (data) => {
            this.updateParticipants(data.participants);
            
            // Chỉ tạo peer connection nếu có media
            if (this.webrtc.localStream && data.user.id !== this.getSocketId()) {
                this.webrtc.createPeerConnection(data.user.id);
            }
            this.ui.addSystemMessage(`${data.user.userName} đã tham gia`);
        });

        this.socket.on('user-left', (data) => {
            this.updateParticipants(data.participants);
            this.webrtc.removePeerConnection(data.userId);
            this.ui.addSystemMessage(`${data.userName} đã rời khỏi phòng`);
        });

        this.socket.on('new-message', (data) => {
            this.ui.addMessage(data.userName, data.message, data.timestamp);
        });

        this.socket.on('webrtc-offer', (data) => {
            this.webrtc.handleOffer(data.offer, data.sender);
        });

        this.socket.on('webrtc-answer', (data) => {
            this.webrtc.handleAnswer(data.answer, data.sender);
        });

        this.socket.on('webrtc-ice-candidate', (data) => {
            this.webrtc.handleIceCandidate(data.candidate, data.sender);
        });

        this.socket.on('user-audio-changed', (data) => {
            this.ui.updateParticipantAudio(data.userId, data.enabled);
        });

        this.socket.on('user-video-changed', (data) => {
            this.ui.updateParticipantVideo(data.userId, data.enabled);
        });

        this.socket.on('disconnect', () => {
            this.ui.updateConnectionStatus('disconnected');
            this.ui.showAlert('Mất kết nối với server');
        });

        this.socket.on('room-error', (data) => {
            this.ui.showAlert(data.message);
        });
    }

    // Helper method để lấy socket ID an toàn
    getSocketId() {
        return this.socket ? this.socket.id : null;
    }

    updateParticipants(participants) {
        this.participants.clear();
        participants.forEach(participant => {
            this.participants.set(participant.id, participant);
        });
        
        this.ui.renderParticipants(Array.from(this.participants.values()));
        this.ui.updateParticipantsCount(this.participants.size);
    }

    sendMessage() {
        const messageInput = document.getElementById('chat-input');
        const message = messageInput.value.trim();
        
        if (!message || !this.socket) return;

        this.socket.emit('send-message', { message });
        this.ui.addMessage('Bạn', message, new Date(), true);
        messageInput.value = '';
    }

    toggleMicrophone() {
        if (!this.webrtc || !this.webrtc.localStream) return;
        this.webrtc.toggleAudio();
    }

    toggleCamera() {
        if (!this.webrtc || !this.webrtc.localStream) return;
        this.webrtc.toggleVideo();
    }

    toggleScreenShare() {
        if (!this.webrtc) return;
        this.webrtc.toggleScreenShare();
    }

    leaveMeeting() {
        if (confirm('Bạn có chắc chắn muốn rời khỏi cuộc họp?')) {
            if (this.socket) {
                this.socket.disconnect();
            }
            if (this.webrtc) {
                this.webrtc.cleanup();
            }
            window.location.reload();
        }
    }

    copyInviteLink() {
        const inviteLink = document.getElementById('invite-link');
        inviteLink.select();
        document.execCommand('copy');
        this.ui.showNotification('Đã sao chép liên kết vào clipboard!');
    }

    inviteFriends() {
        if (this.currentRoom) {
            this.ui.showInviteModal(this.currentRoom);
        } else {
            this.ui.showAlert('Vui lòng tham gia phòng trước');
        }
    }

    shareRoom() {
        if (this.currentRoom && navigator.share) {
            const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${this.currentRoom}`;
            
            navigator.share({
                title: 'Tham gia phòng họp với tôi',
                text: 'Hãy tham gia phòng họp trực tuyến',
                url: inviteUrl,
            }).catch(error => {
                console.log('Lỗi khi chia sẻ:', error);
                this.inviteFriends();
            });
        } else {
            this.inviteFriends();
        }
    }

    autoJoinFromURL() {
        const urlParams = new URLSearchParams(window.location.search);
        const roomId = urlParams.get('room');
        
        if (roomId) {
            document.getElementById('room-id').value = roomId;
            this.ui.showJoinNotice(`Đã tìm thấy phòng: ${roomId}. Vui lòng nhập tên và tham gia.`);
        }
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

// Khởi chạy ứng dụng khi trang loaded
document.addEventListener('DOMContentLoaded', () => {
    window.app = new VideoChatApp();
});