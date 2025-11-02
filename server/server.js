require('dotenv').config();
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
        methods: ['GET', 'POST']
    }
});

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));

// Basic health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({ status: 'healthy' });
});

// Active connections tracking
const activeRooms = new Map();

io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Handle room joining
    socket.on('join-room', (roomId) => {
        // Track room participants
        if (!activeRooms.has(roomId)) {
            activeRooms.set(roomId, new Set());
        }
        activeRooms.get(roomId).add(socket.id);
        
        socket.join(roomId);
        
        // Notify all room participants about the new user
        io.to(roomId).emit('user-connected', socket.id);
        
        console.log(`User ${socket.id} joined room ${roomId}. Active participants: ${activeRooms.get(roomId).size}`);
    });

    // WebRTC signaling
    socket.on('offer', (offer, roomId) => {
        socket.to(roomId).emit('offer', {
            offer: offer,
            sender: socket.id
        });
    });

    socket.on('answer', (answer, roomId) => {
        socket.to(roomId).emit('answer', {
            answer: answer,
            sender: socket.id
        });
    });

    socket.on('ice-candidate', (candidate, roomId) => {
        socket.to(roomId).emit('ice-candidate', {
            candidate: candidate,
            sender: socket.id
        });
    });

    // Handle disconnection and cleanup
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
        
        // Remove user from all active rooms
        for (const [roomId, participants] of activeRooms.entries()) {
            if (participants.has(socket.id)) {
                participants.delete(socket.id);
                if (participants.size === 0) {
                    activeRooms.delete(roomId);
                }
                io.to(roomId).emit('user-disconnected', socket.id);
            }
        }
    });

    // Error handling
    socket.on('error', (error) => {
        console.error('Socket error:', error);
        socket.emit('error', 'An error occurred with the connection');
    });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log('Environment:', process.env.NODE_ENV || 'development');
    console.log('Access your telemedicine dashboard at:', process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`);
});