const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);

// Socket.io configuration
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from client directory
app.use(express.static(path.join(__dirname, '../client')));

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

// API routes
const rooms = new Map();
const users = new Map();

// Create new room
app.post('/api/rooms', (req, res) => {
  const roomId = uuidv4().substring(0, 8).toUpperCase();
  const room = {
    id: roomId,
    host: null,
    participants: new Map(),
    createdAt: new Date(),
    isActive: true
  };
  
  rooms.set(roomId, room);
  console.log(`🎯 Room created: ${roomId}`);
  
  res.json({ 
    roomId, 
    success: true,
    message: 'Room created successfully'
  });
});

// Check room exists
app.get('/api/rooms/:roomId', (req, res) => {
  const roomId = req.params.roomId.toUpperCase();
  const room = rooms.get(roomId);
  
  if (room && room.isActive) {
    res.json({ 
      exists: true, 
      participants: Array.from(room.participants.values()),
      roomId: room.id
    });
  } else {
    res.json({ 
      exists: false,
      message: 'Room not found or inactive'
    });
  }
});

// Get all active rooms (for monitoring)
app.get('/api/rooms', (req, res) => {
  const activeRooms = Array.from(rooms.values())
    .filter(room => room.isActive)
    .map(room => ({
      id: room.id,
      participantCount: room.participants.size,
      createdAt: room.createdAt
    }));
  
  res.json({ rooms: activeRooms });
});

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log('🔗 User connected:', socket.id);

  // Join room
  socket.on('join-room', (data) => {
    const { roomId, userName, isHost } = data;
    const roomIdUpper = roomId.toUpperCase();
    
    if (!rooms.has(roomIdUpper)) {
      socket.emit('room-error', { message: 'Phòng không tồn tại' });
      return;
    }

    const room = rooms.get(roomIdUpper);
    const user = {
      id: socket.id,
      userName: userName || 'Anonymous',
      roomId: roomIdUpper,
      isHost: isHost || false,
      audio: true,
      video: true,
      joinedAt: new Date()
    };

    // Store user and room data
    users.set(socket.id, user);
    room.participants.set(socket.id, user);
    
    // Set as host if first user or specified
    if ((isHost && !room.host) || room.participants.size === 1) {
      room.host = socket.id;
      user.isHost = true;
    }

    socket.join(roomIdUpper);
    
    // Notify other users in the room
    socket.to(roomIdUpper).emit('user-joined', {
      user: user,
      participants: Array.from(room.participants.values())
    });

    // Send current participants to the new user
    socket.emit('room-participants', {
      participants: Array.from(room.participants.values()),
      currentUser: user,
      roomId: roomIdUpper
    });

    console.log(`👤 ${userName} joined room ${roomIdUpper}`);
    console.log(`📊 Room ${roomIdUpper} now has ${room.participants.size} participants`);
  });

  // WebRTC signaling
  socket.on('webrtc-offer', (data) => {
    socket.to(data.target).emit('webrtc-offer', {
      offer: data.offer,
      sender: socket.id
    });
  });

  socket.on('webrtc-answer', (data) => {
    socket.to(data.target).emit('webrtc-answer', {
      answer: data.answer,
      sender: socket.id
    });
  });

  socket.on('webrtc-ice-candidate', (data) => {
    socket.to(data.target).emit('webrtc-ice-candidate', {
      candidate: data.candidate,
      sender: socket.id
    });
  });

  // Chat messages
  socket.on('send-message', (data) => {
    const user = users.get(socket.id);
    if (user) {
      const messageData = {
        userName: user.userName,
        message: data.message,
        timestamp: new Date(),
        userId: socket.id
      };
      
      io.to(user.roomId).emit('new-message', messageData);
      console.log(`💬 ${user.userName} sent message in room ${user.roomId}`);
    }
  });

  // Toggle audio/video
  socket.on('toggle-audio', (data) => {
    const user = users.get(socket.id);
    if (user) {
      user.audio = data.enabled;
      socket.to(user.roomId).emit('user-audio-changed', {
        userId: socket.id,
        enabled: data.enabled
      });
    }
  });

  socket.on('toggle-video', (data) => {
    const user = users.get(socket.id);
    if (user) {
      user.video = data.enabled;
      socket.to(user.roomId).emit('user-video-changed', {
        userId: socket.id,
        enabled: data.enabled
      });
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('❌ User disconnected:', socket.id);
    
    const user = users.get(socket.id);
    if (user) {
      const room = rooms.get(user.roomId);
      if (room) {
        room.participants.delete(socket.id);
        
        // Handle host transfer
        if (room.host === socket.id && room.participants.size > 0) {
          const newHostId = Array.from(room.participants.keys())[0];
          const newHost = room.participants.get(newHostId);
          newHost.isHost = true;
          room.host = newHostId;
          
          io.to(user.roomId).emit('new-host', { 
            hostId: newHostId,
            hostName: newHost.userName
          });
          
          console.log(`👑 New host assigned: ${newHost.userName}`);
        }

        // Notify other users
        socket.to(user.roomId).emit('user-left', {
          userId: socket.id,
          userName: user.userName,
          participants: Array.from(room.participants.values())
        });

        // Clean up empty rooms
        if (room.participants.size === 0) {
          room.isActive = false;
          console.log(`🏁 Room ${room.id} is now inactive (no participants)`);
        }

        console.log(`📊 Room ${user.roomId} now has ${room.participants.size} participants`);
      }
      
      users.delete(socket.id);
    }
  });

  // Error handling
  socket.on('error', (error) => {
    console.error('Socket error:', error);
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date(),
    activeRooms: Array.from(rooms.values()).filter(room => room.isActive).length,
    activeUsers: users.size
  });
});

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📁 Serving files from: ${path.join(__dirname, '../client')}`);
});

module.exports = { app, server, io };