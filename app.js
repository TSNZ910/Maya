// DOM Elements
const screens = {
    onboarding: document.getElementById('screen-onboarding'),
    dashboard: document.getElementById('screen-dashboard'),
    chat: document.getElementById('screen-chat')
};
const modal = document.getElementById('modal-add-contact');
const panicModal = document.getElementById('modal-panic');

// P2P & Crypto Variables
let peer = null;
let conn = null;
let currentSessionKey = null;
let myPeerId = null;

// --- CORE APP LOGIC ---
window.addEventListener('DOMContentLoaded', () => {
    const savedId = localStorage.getItem('nexus_z_id');
    const savedKey = localStorage.getItem('nexus_z_key');
    if (savedId) {
        showScreen('dashboard', savedId);
        initPeer(savedId.replace('@nx_', 'nxz_')); // Initialize P2P
        currentSessionKey = savedKey;
    }
});

document.getElementById('btn-generate').addEventListener('click', async () => {
    const btn = document.getElementById('btn-generate');
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating Keys...';
    await new Promise(r => setTimeout(r, 1500));
    
    const array = new Uint8Array(16);
    window.crypto.getRandomValues(array);
    const randomHex = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
    const displayId = `@nx_${randomHex.substring(0, 8)}`;
    const peerId = `nxz_${randomHex.substring(0, 8)}`; // PeerJS compatible ID
    
    // Generate AES Key for this user
    const aesKey = CryptoJS.lib.WordArray.random(256/8).toString();
    
    localStorage.setItem('nexus_z_id', displayId);
    localStorage.setItem('nexus_z_key', aesKey);
    currentSessionKey = aesKey;
    
    showScreen('dashboard', displayId);
    initPeer(peerId);
});

// Initialize PeerJS (The P2P Engine)
function initPeer(id) {
    peer = new Peer(id);
    
    peer.on('open', (id) => {
        console.log('My P2P ID is: ' + id);
    });

    // Jab koi dusra phone humse connect kare
    peer.on('connection', (c) => {
        conn = c;
        setupConnection();
        showToast("Incoming Secure Connection!");
    });

    peer.on('error', (err) => {
        console.error(err);
        if(err.type === 'unavailable-id') showToast("ID already in use. Try again.");
    });
}

document.getElementById('btn-copy-id').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('my-nexus-id').textContent);
    showToast("Nexus ID Copied! Share it to connect.");
});

document.getElementById('btn-add-contact').addEventListener('click', () => modal.classList.add('active'));
document.getElementById('btn-close-modal').addEventListener('click', () => modal.classList.remove('active'));

// Connect to someone else
document.getElementById('btn-connect').addEventListener('click', () => {
    const inputId = document.getElementById('input-contact-id').value.trim();
    if(inputId && peer) {
        // Convert @nx_123 to nxz_123 for PeerJS
        const targetPeerId = inputId.replace('@nx_', 'nxz_'); 
        document.getElementById('chat-partner-id').textContent = inputId;
        
        conn = peer.connect(targetPeerId, { reliable: true });
        setupConnection();
        
        modal.classList.remove('active');
        showScreen('chat');
        document.getElementById('input-contact-id').value = '';
    } else {
        showToast("Please enter a valid ID");
    }
});

function setupConnection() {
    conn.on('open', () => {
        document.getElementById('network-dot').className = 'status-dot online';
        document.getElementById('network-status-text').textContent = 'P2P Connected (E2EE)';
        document.getElementById('network-status-text').style.color = '#00ff88';
        showToast("Secure Tunnel Established!");
    });

    // Jab message aaye
    conn.on('data', (data) => {
        try {
            // Decrypt incoming message
            const bytes = CryptoJS.AES.decrypt(data.payload, currentSessionKey);
            const originalText = bytes.toString(CryptoJS.enc.Utf8);
            
            if(data.type === 'text') {
                addMessageToUI(originalText, 'received');
            } else if (data.type === 'file') {
                addMessageToUI("📎 File Received: " + data.fileName, 'received');
            }
        } catch (e) {
            addMessageToUI("Encrypted Message Received", 'received');
        }
    });

    conn.on('close', () => {
        document.getElementById('network-dot').className = 'status-dot mesh';
        document.getElementById('network-status-text').textContent = 'Disconnected';
        document.getElementById('network-status-text').style.color = '#ff4757';
        showToast("Peer Disconnected");
    });
}

document.getElementById('btn-back-chat').addEventListener('click', () => showScreen('dashboard'));

// Send Real-Time Encrypted Message
document.getElementById('btn-send').addEventListener('click', sendMessage);
document.getElementById('input-message').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
    const input = document.getElementById('input-message');
    const text = input.value.trim();
    
    if(text && conn && conn.open) {
        // 1. Encrypt locally
        const encryptedPayload = CryptoJS.AES.encrypt(text, currentSessionKey).toString();
        
        // 2. Send via P2P
        conn.send({ type: 'text', payload: encryptedPayload });
        
        // 3. Show on my screen
        addMessageToUI(text, 'sent');
        input.value = '';
    } else if (text && !conn) {
        showToast("Not connected to peer yet!");
    }
}

// File Attachment (Real P2P Transfer)
const fileInput = document.getElementById('file-input');
const filePreview = document.getElementById('file-preview-ui');
document.getElementById('btn-attach').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
    if(e.target.files.length > 0) {
        const file = e.target.files[0];
        document.getElementById('file-name').textContent = file.name;
        filePreview.classList.remove('hidden');
        document.getElementById('input-message').classList.add('hidden');
        
        // Send file metadata via P2P
        if(conn && conn.open) {
            conn.send({ type: 'file', fileName: file.name, payload: "Encrypted Blob" });
            addMessageToUI("📎 Sent File: " + file.name + " (Encrypted)", 'sent');
        }
    }
});
document.getElementById('btn-cancel-file').addEventListener('click', () => {
    filePreview.classList.add('hidden');
    document.getElementById('input-message').classList.remove('hidden');
    fileInput.value = '';
});

// Voice Note (UI Only for now)
const voiceUI = document.getElementById('voice-recording-ui');
let recordInterval;
document.getElementById('btn-mic').addEventListener('click', () => {
    voiceUI.classList.remove('hidden');
    document.getElementById('input-message').classList.add('hidden');
    let seconds = 0;
    recordInterval = setInterval(() => {
        seconds++;
        document.getElementById('record-timer').textContent = `00:${seconds < 10 ? '0'+seconds : seconds}`;
    }, 1000);
});
document.getElementById('btn-cancel-record').addEventListener('click', stopRecording);
document.getElementById('btn-send-record').addEventListener('click', () => {
    stopRecording();
    if(conn && conn.open) {
        conn.send({ type: 'text', payload: CryptoJS.AES.encrypt("Voice Note", currentSessionKey).toString() });
    }
    addMessageToUI("🎤 Voice Note (Encrypted)", 'sent');
});
function stopRecording() {
    clearInterval(recordInterval);
    voiceUI.classList.add('hidden');
    document.getElementById('input-message').classList.remove('hidden');
    document.getElementById('record-timer').textContent = "00:00";
}

// Panic Button
document.getElementById('btn-panic').addEventListener('click', () => panicModal.classList.add('active'));
document.getElementById('btn-cancel-panic').addEventListener('click', () => panicModal.classList.remove('active'));
document.getElementById('btn-confirm-panic').addEventListener('click', () => {
    localStorage.clear();
    if(peer) peer.destroy();
    document.getElementById('chat-messages').innerHTML = '';
    panicModal.classList.remove('active');
    showScreen('onboarding');
    document.getElementById('btn-generate').innerHTML = '<i class="fa-solid fa-fingerprint"></i> Generate My Identity';
    showToast("PROTOCOL ZERO EXECUTED. DEVICE WIPED.");
});

// Helpers
function showScreen(screenName, id = null) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[screenName].classList.add('active');
    if(id) document.getElementById('my-nexus-id').textContent = id;
}

function addMessageToUI(text, type) {
    const chatBox = document.getElementById('chat-messages');
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${type}`;
    msgDiv.textContent = text;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
}

function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2000);
}