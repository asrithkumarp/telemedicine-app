// WebRTC configuration
const configuration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        // Additional TURN servers will be added from server config
        ...(window.TURN_SERVERS || [])
    ],
    iceCandidatePoolSize: 10
};

// Global variables
let localStream;
let peerConnection;
let socket;
let roomId;
let isCallStarted = false;
let callTimer;
let callDuration = 0;

// DOM elements
const startCallBtn = document.getElementById('startCall');
const videoInterface = document.getElementById('videoInterface');
const startCallCard = document.getElementById('startCallCard');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const toggleAudioBtn = document.getElementById('toggleAudio');
const toggleVideoBtn = document.getElementById('toggleVideo');
const endCallBtn = document.getElementById('endCall');
const callStatus = document.getElementById('callStatus');
const callTimerDisplay = document.getElementById('callTimer');
const statusDot = document.querySelector('.status-dot');
const statusText = document.querySelector('.status-text');
const joinRoomInput = document.getElementById('joinRoomInput');
const joinRoomBtn = document.getElementById('joinRoomBtn');
const shareSection = document.getElementById('shareSection');
const shareLinkInput = document.getElementById('shareLink');
const copyLinkBtn = document.getElementById('copyLink');

// Initialize socket connection
function initializeSocket() {
    socket = io();
    
    socket.on('user-connected', async (userId) => {
        console.log('User connected to room:', userId);
        if (localStream) {
            updateCallStatus('Remote user connected. Starting call...');
            // Only the first user (doctor) initiates the call
            if (!peerConnection && roomId) {
                await startCall();
            }
        }
    });

    socket.on('offer', async (data) => {
        console.log('Received offer from:', data.sender);
        updateCallStatus('Received call offer...');
        await handleOffer(data.offer, data.sender);
    });

    socket.on('answer', (data) => {
        console.log('Received answer from:', data.sender);
        updateCallStatus('Call connection established');
        handleAnswer(data.answer);
    });

    socket.on('ice-candidate', (data) => {
        console.log('Received ICE candidate from:', data.sender);
        handleNewICECandidate(data.candidate);
    });

    socket.on('user-disconnected', () => {
        updateCallStatus('Remote user disconnected');
        endCall();
    });

    socket.on('connect_error', (error) => {
        console.error('Socket connection error:', error);
        updateCallStatus('Connection error. Please try again.');
    });
}

// Initialize media stream
async function initializeMedia() {
    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        localVideo.srcObject = localStream;
        updateCallStatus('Camera and microphone access granted');
        return true;
    } catch (error) {
        console.error('Error accessing media devices:', error);
        updateCallStatus('Error: Could not access camera or microphone');
        return false;
    }
}

// Start a new call
async function startCall() {
    console.log('Starting call as initiator');
    if (!peerConnection) {
        peerConnection = new RTCPeerConnection(configuration);
        registerPeerConnectionListeners();

        // Add local stream
        if (localStream) {
            localStream.getTracks().forEach(track => {
                console.log('Adding local track to peer connection:', track.kind);
                peerConnection.addTrack(track, localStream);
            });
        }
    }

    try {
        console.log('Creating offer...');
        const offer = await peerConnection.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true
        });
        
        console.log('Setting local description...');
        await peerConnection.setLocalDescription(offer);
        
        console.log('Sending offer to room:', roomId);
        socket.emit('offer', {
            offer: peerConnection.localDescription,
            target: roomId
        });
        
        updateCallStatus('Calling...');
    } catch (error) {
        console.error('Error creating offer:', error);
        updateCallStatus('Error: Could not start call');
    }
}

// Handle incoming offer
async function handleOffer(offer, senderId) {
    console.log('Handling incoming offer from:', senderId);
    
    try {
        if (!peerConnection) {
            console.log('Creating new peer connection for answer');
            peerConnection = new RTCPeerConnection(configuration);
            registerPeerConnectionListeners();
        }

        if (!localStream) {
            console.log('Initializing local media for answer');
            await initializeMedia();
        }

        // Add local stream
        localStream.getTracks().forEach(track => {
            console.log('Adding local track to peer connection:', track.kind);
            peerConnection.addTrack(track, localStream);
        });

        console.log('Setting remote description from offer');
        await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        
        console.log('Creating answer');
        const answer = await peerConnection.createAnswer();
        
        console.log('Setting local description');
        await peerConnection.setLocalDescription(answer);
        
        console.log('Sending answer to room:', roomId);
        socket.emit('answer', {
            answer: peerConnection.localDescription,
            target: roomId
        });
        
        updateCallStatus('Connecting to call...');
    } catch (error) {
        console.error('Error handling offer:', error);
        updateCallStatus('Error: Could not answer call');
    }
}

// Handle incoming answer
function handleAnswer(answer) {
    const remoteDesc = new RTCSessionDescription(answer);
    peerConnection.setRemoteDescription(remoteDesc)
        .catch(error => {
            console.error('Error handling answer:', error);
            updateCallStatus('Error: Could not establish connection');
        });
}

// Handle ICE candidate
async function handleNewICECandidate(candidate) {
    if (candidate) {
        try {
            await peerConnection.addIceCandidate(candidate);
        } catch (error) {
            console.error('Error adding ICE candidate:', error);
        }
    }
}

// Register peer connection listeners
function registerPeerConnectionListeners() {
    peerConnection.ontrack = event => {
        console.log('Received remote track:', event.track.kind);
        remoteVideo.srcObject = event.streams[0];
        startCallTimer();
    };

    peerConnection.onicecandidate = event => {
        if (event.candidate) {
            console.log('Generated ICE candidate for:', event.candidate.sdpMid);
            socket.emit('ice-candidate', {
                candidate: event.candidate,
                target: roomId
            });
        }
    };

    peerConnection.oniceconnectionstatechange = () => {
        console.log('ICE connection state:', peerConnection.iceConnectionState);
        updateCallStatus(`ICE connection: ${peerConnection.iceConnectionState}`);
    };

    peerConnection.onconnectionstatechange = () => {
        console.log('Connection state:', peerConnection.connectionState);
        switch (peerConnection.connectionState) {
            case 'connected':
                updateCallStatus('Connected');
                isCallStarted = true;
                statusDot.style.backgroundColor = '#dc3545';
                statusText.textContent = 'In Call';
                break;
            case 'disconnected':
                updateCallStatus('Disconnected');
                statusDot.style.backgroundColor = '#ffc107';
                statusText.textContent = 'Disconnected';
                break;
            case 'failed':
                updateCallStatus('Connection failed');
                endCall();
                break;
        }
    };

    peerConnection.onnegotiationneeded = async () => {
        console.log('Negotiation needed');
        if (peerConnection.signalingState === "stable") {
            try {
                await startCall();
            } catch (err) {
                console.error('Error during negotiation:', err);
            }
        }
    };
}

// Call timer functions
function startCallTimer() {
    callTimer = setInterval(() => {
        callDuration++;
        updateCallTimerDisplay();
    }, 1000);
}

function updateCallTimerDisplay() {
    const minutes = Math.floor(callDuration / 60);
    const seconds = callDuration % 60;
    callTimerDisplay.textContent = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

// UI update function
function updateCallStatus(message) {
    callStatus.textContent = message;
}

// Control functions
function toggleAudio() {
    const audioTrack = localStream.getAudioTracks()[0];
    audioTrack.enabled = !audioTrack.enabled;
    toggleAudioBtn.style.backgroundColor = audioTrack.enabled ? '#007bff' : '#dc3545';
}

function toggleVideo() {
    const videoTrack = localStream.getVideoTracks()[0];
    videoTrack.enabled = !videoTrack.enabled;
    toggleVideoBtn.style.backgroundColor = videoTrack.enabled ? '#007bff' : '#dc3545';
}

function endCall() {
    if (callTimer) {
        clearInterval(callTimer);
    }
    
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
    }
    
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }

    remoteVideo.srcObject = null;
    isCallStarted = false;
    callDuration = 0;
    updateCallTimerDisplay();
    statusDot.style.backgroundColor = '#28a745';
    statusText.textContent = 'Available';
    
    videoInterface.classList.add('hidden');
    startCallCard.classList.remove('hidden');
    updateCallStatus('Call ended');
}

// Event listeners
startCallBtn.addEventListener('click', async () => {
    // Doctor creates a room and waits for patient to join. Show share link.
    if (!socket) initializeSocket();
    if (await initializeMedia()) {
        // generate short room id
        roomId = (Date.now()).toString(36) + Math.random().toString(36).substr(2,4);
        socket.emit('join-room', roomId);
        startCallCard.classList.add('hidden');
        videoInterface.classList.remove('hidden');
        // show share link UI
        const link = `${window.location.origin}${window.location.pathname}?room=${roomId}`;
        shareLinkInput.value = link;
        shareSection.classList.remove('hidden');
        updateCallStatus('Room created — waiting for patient to join');
        statusDot.style.backgroundColor = '#28a745';
        statusText.textContent = 'Waiting';
    }
});

// Join an existing room (patient)
async function joinRoomWithId(rid) {
    if (!socket) initializeSocket();
    if (await initializeMedia()) {
        roomId = rid;
        socket.emit('join-room', roomId);
        startCallCard.classList.add('hidden');
        videoInterface.classList.remove('hidden');
        updateCallStatus('Joining room...');
        statusDot.style.backgroundColor = '#007bff';
        statusText.textContent = 'Joining';
    }
}

joinRoomBtn.addEventListener('click', async () => {
    const val = joinRoomInput.value.trim();
    if (!val) return alert('Please enter a room code or link');
    // allow full link or plain code
    let rid = val;
    try {
        const url = new URL(val);
        const p = url.searchParams.get('room');
        if (p) rid = p;
    } catch (e) {
        // not a url, treat as id
    }
    await joinRoomWithId(rid);
});

copyLinkBtn.addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText(shareLinkInput.value);
        copyLinkBtn.textContent = 'Copied';
        setTimeout(() => copyLinkBtn.textContent = 'Copy', 2000);
    } catch (e) {
        console.error('Copy failed', e);
    }
});

// Auto-join if room param present in URL (patient opens link)
window.addEventListener('load', () => {
    const params = new URLSearchParams(window.location.search);
    const rid = params.get('room');
    if (rid) {
        // prefill input and auto-join after user confirmation
        joinRoomInput.value = rid;
        // Auto-join after a short delay so user can grant permissions if prompted
        setTimeout(() => {
            // Try to join immediately — user will be prompted for permissions
            joinRoomWithId(rid).catch(err => console.error(err));
        }, 500);
    }
});

toggleAudioBtn.addEventListener('click', toggleAudio);
toggleVideoBtn.addEventListener('click', toggleVideo);
endCallBtn.addEventListener('click', endCall);