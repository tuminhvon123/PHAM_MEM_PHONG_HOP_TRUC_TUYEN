// WebRTC Management
class WebRTCManager {
    constructor(app) {
        this.app = app;
        this.localStream = null;
        this.peers = new Map();
        this.screenStream = null;
        this.isScreenSharing = false;
        this.mediaConstraints = {
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 30 }
            },
            audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                channelCount: 2
            }
        };
    }

    async initializeMedia() {
        try {
<<<<<<< HEAD
            
=======
>>>>>>> 96260e702bf6a5fecf6cb863b1394e828568d019
            console.log('🎥 Đang khởi tạo camera và microphone...');
            
            // Kiểm tra quyền truy cập thiết bị
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('Trình duyệt không hỗ trợ truy cập camera/microphone');
            }

            // Kiểm tra xem đã có stream chưa
            if (this.localStream) {
                console.log('ℹ️ Stream đã được khởi tạo trước đó');
                return this.localStream;
            }

            this.localStream = await navigator.mediaDevices.getUserMedia(this.mediaConstraints);
            
            console.log('✅ Đã khởi tạo media thành công');
            console.log('🎬 Video tracks:', this.localStream.getVideoTracks());
            console.log('🎤 Audio tracks:', this.localStream.getAudioTracks());

            // Hiển thị local video
            this.app.ui.showLocalVideo(this.localStream);
            this.app.ui.enableControls();
            
            // Cập nhật UI
            this.app.ui.updateAudioButton(true);
            this.app.ui.updateVideoButton(true);
            
            return this.localStream;
        } catch (error) {
            console.error('❌ Lỗi khởi tạo media:', error);
            
            let errorMessage = 'Không thể truy cập camera/microphone. ';
            
            if (error.name === 'NotAllowedError') {
                errorMessage += 'Vui lòng cấp quyền truy cập camera và microphone.';
            } else if (error.name === 'NotFoundError') {
                errorMessage += 'Không tìm thấy camera/microphone.';
            } else if (error.name === 'NotSupportedError') {
                errorMessage += 'Trình duyệt không hỗ trợ tính năng này.';
            } else {
                errorMessage += error.message;
            }
            
            // Vẫn tiếp tục mà không có media
            console.warn('⚠️ Tiếp tục mà không có media stream');
            this.app.ui.showAlert(errorMessage);
            
            // Trả về null thay vì throw error để app vẫn hoạt động
            return null;
        }
    }

    connectToParticipants(participants) {
        if (!this.localStream) {
            console.warn('⚠️ Không có local stream, bỏ qua kết nối WebRTC');
            return;
        }

        participants.forEach(participant => {
            const socketId = this.app.getSocketId();
            if (participant.id !== socketId) {
                this.createPeerConnection(participant.id);
            }
        });
    }

    createPeerConnection(userId) {
        if (!this.localStream) {
            console.warn('⚠️ Không có local stream, không thể tạo peer connection');
            return;
        }

        const peerConnection = new RTCPeerConnection({
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        });

        // Thêm local stream tracks
        this.localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, this.localStream);
        });

        // Xử lý remote stream
        peerConnection.ontrack = (event) => {
            const remoteStream = event.streams[0];
            this.app.ui.updateParticipantVideo(userId, remoteStream);
        };

        // ICE candidate
        peerConnection.onicecandidate = (event) => {
            if (event.candidate && this.app.socket) {
                this.app.socket.emit('webrtc-ice-candidate', {
                    target: userId,
                    candidate: event.candidate
                });
            }
        };

        // Xử lý lỗi
        peerConnection.onconnectionstatechange = () => {
            console.log(`Peer connection state: ${peerConnection.connectionState}`);
        };

        this.peers.set(userId, peerConnection);

        // Tạo offer
        this.createOffer(userId);
    }

    async createOffer(userId) {
        const peerConnection = this.peers.get(userId);
        if (!peerConnection) return;

        try {
            const offer = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offer);
            
            if (this.app.socket) {
                this.app.socket.emit('webrtc-offer', {
                    target: userId,
                    offer: offer
                });
            }
        } catch (error) {
            console.error('Error creating offer:', error);
        }
    }

    async handleOffer(offer, senderId) {
        if (!this.peers.has(senderId)) {
            this.createPeerConnection(senderId);
        }

        const peerConnection = this.peers.get(senderId);
        if (!peerConnection) return;

        try {
            await peerConnection.setRemoteDescription(offer);
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);

            if (this.app.socket) {
                this.app.socket.emit('webrtc-answer', {
                    target: senderId,
                    answer: answer
                });
            }
        } catch (error) {
            console.error('Error handling offer:', error);
        }
    }

    async handleAnswer(answer, senderId) {
        const peerConnection = this.peers.get(senderId);
        if (!peerConnection) return;

        try {
            await peerConnection.setRemoteDescription(answer);
        } catch (error) {
            console.error('Error handling answer:', error);
        }
    }

    async handleIceCandidate(candidate, senderId) {
        const peerConnection = this.peers.get(senderId);
        if (!peerConnection) return;

        try {
            await peerConnection.addIceCandidate(candidate);
        } catch (error) {
            console.error('Error handling ICE candidate:', error);
        }
    }

    removePeerConnection(userId) {
        const peerConnection = this.peers.get(userId);
        if (peerConnection) {
            peerConnection.close();
            this.peers.delete(userId);
        }
        this.app.ui.removeParticipantVideo(userId);
    }

    toggleAudio() {
        if (!this.localStream) return;
        
        const audioTracks = this.localStream.getAudioTracks();
        if (audioTracks.length === 0) return;
        
        const isEnabled = !audioTracks[0].enabled;
        
        audioTracks.forEach(track => {
            track.enabled = isEnabled;
        });

        this.app.ui.updateAudioButton(isEnabled);
        
        if (this.app.socket) {
            this.app.socket.emit('toggle-audio', { enabled: isEnabled });
        }
    }

    toggleVideo() {
        if (!this.localStream) return;
        
        const videoTracks = this.localStream.getVideoTracks();
        if (videoTracks.length === 0) return;
        
        const isEnabled = !videoTracks[0].enabled;
        
        videoTracks.forEach(track => {
            track.enabled = isEnabled;
        });

        this.app.ui.updateVideoButton(isEnabled);
        
        if (this.app.socket) {
            this.app.socket.emit('toggle-video', { enabled: isEnabled });
        }
    }

    async toggleScreenShare() {
        try {
            if (!this.isScreenSharing) {
                this.screenStream = await navigator.mediaDevices.getDisplayMedia({
                    video: true,
                    audio: true
                });
                
                // Thay thế video track
                const videoTrack = this.screenStream.getVideoTracks()[0];
                const currentVideoTrack = this.localStream.getVideoTracks()[0];
                if (currentVideoTrack) {
                    this.localStream.removeTrack(currentVideoTrack);
                    currentVideoTrack.stop();
                }
                this.localStream.addTrack(videoTrack);
                
                this.isScreenSharing = true;
                this.app.ui.updateScreenShareButton(true);
                
                // Cập nhật track cho tất cả peers
                this.updateVideoTrackForAllPeers(videoTrack);
                
                videoTrack.onended = () => {
                    this.stopScreenShare();
                };
                
            } else {
                this.stopScreenShare();
            }
        } catch (error) {
            console.error('Error screen sharing:', error);
            this.app.ui.showAlert('Lỗi khi chia sẻ màn hình: ' + error.message);
        }
    }

    stopScreenShare() {
        if (this.screenStream) {
            this.screenStream.getTracks().forEach(track => track.stop());
            this.screenStream = null;
        }
        
        this.isScreenSharing = false;
        this.app.ui.updateScreenShareButton(false);
        
        // Khởi tạo lại camera
        this.initializeCamera();
    }

    async initializeCamera() {
        try {
            const cameraStream = await navigator.mediaDevices.getUserMedia({
                video: true
            });
            
            const videoTrack = cameraStream.getVideoTracks()[0];
            
            // Thay thế track hiện tại
            const currentVideoTrack = this.localStream.getVideoTracks()[0];
            if (currentVideoTrack) {
                this.localStream.removeTrack(currentVideoTrack);
                currentVideoTrack.stop();
            }
            
            this.localStream.addTrack(videoTrack);
            this.updateVideoTrackForAllPeers(videoTrack);
            
        } catch (error) {
            console.error('Error initializing camera:', error);
            this.app.ui.showAlert('Không thể khởi động lại camera');
        }
    }

    updateVideoTrackForAllPeers(videoTrack) {
        this.peers.forEach((peerConnection, userId) => {
            const sender = peerConnection.getSenders().find(
                s => s.track && s.track.kind === 'video'
            );
            if (sender) {
                sender.replaceTrack(videoTrack);
            }
        });
    }

    cleanup() {
        // Dừng tất cả media tracks
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
        }
        
        if (this.screenStream) {
            this.screenStream.getTracks().forEach(track => track.stop());
        }
        
        // Đóng tất cả peer connections
        this.peers.forEach(peer => peer.close());
        this.peers.clear();
    }
}