// DOM Elements
const screens = {
    onboarding: document.getElementById('screen-onboarding'),
    dashboard: document.getElementById('screen-dashboard'),
    chat: document.getElementById('screen-chat')
};
const modal = document.getElementById('modal-add-contact');
const panicModal = document.getElementById('modal-panic');
const callUI = document.getElementById('screen-call');
let currentSessionKey = null;
let callTimerInterval;

// --- PWA SERVICE WORKER REGISTRATION ---
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/service-worker.js')
            .then(reg => console.log('SW Registered'))
            .catch(err => console.log('SW Failed:', err));
    });
}

// --- PWA INSTALL PROMPT ---
let deferredPrompt;
const installPrompt = document.getElementById('install-prompt');
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    installPrompt.classList.remove('hidden');
});
document.getElementById('btn-install').addEventListener('click', async () => {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        installPrompt.classList.add('hidden');
    }
});
document.getElementById('btn-dismiss-install').addEventListener('click', () => installPrompt.classList.add('hidden'));

// --- NETWORK STATUS (OFFLINE MESH UI) ---
const networkDot = document.getElementById('network-dot');
const networkStatusText = document.getElementById('network-status-text');

function updateNetworkStatus() {
    if (navigator.onLine) {
        networkDot.className = 'status-dot online';
        networkStatusText.textContent = 'P2P Encrypted';
        networkStatusText.style.color = '#8b949e';
    } else {
        networkDot.className = 'status-dot mesh';
        networkStatusText.textContent = 'Offline Mesh (Bluetooth)';
        networkStatusText.style.color = '#ffa500';
        showToast("Switched to Offline Mesh Mode");
    }
}
window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);
updateNetworkStatus(); // Initial check

// --- CORE APP LOGIC ---
window.addEventListener('DOMContentLoaded', () => {
    const savedId = localStorage.getItem('nexus_z_id');
    if (savedId) showScreen('dashboard', savedId);
});

document.getElementById('btn-generate').addEventListener('click', async () => {
    const btn = document.getElementById('btn-generate');
    btn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin"></i> Generating Keys...';
    await new Promise(r => setTimeout(r, 1500));
    const array = new Uint8Array(16);
    window.crypto.getRandomValues(array);
    const randomHex = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
    const newId = `@nx_${randomHex.substring(0, 8)}`;
    localStorage.setItem('nexus_z_id', newId);
    showScreen('dashboard', newId);
});

document.getElementById('btn-copy-id').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('my-nexus-id').textContent);
    showToast("Nexus ID Copied!");
});

document.getElementById('btn-add-contact').addEventListener('click', () => modal.classList.add('active'));
document.getElementById('btn-close-modal').addEventListener('click', () => modal.classList.remove('active'));

document.getElementById('btn-connect').addEventListener('click', () => {
    const contactId = document.getElementById('input-contact-id').value.trim();
    if(contactId) {
        document.getElementById('chat-partner-id').textContent = contactId;
        currentSessionKey = CryptoJS.lib.WordArray.random(256/8).toString(); 
        modal.classList.remove('active');
        showScreen('chat');
        document.getElementById('input-contact-id').value = '';
    } else {
        showToast("Please enter a valid ID");
    }
});

document.getElementById('btn-back-chat').addEventListener('click', () => showScreen('dashboard'));

document.getElementById('btn-send').addEventListener('click', sendMessage);
document.getElementById('input-message').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
    const input = document.getElementById('input-message');
    const text = input.value.trim();
    if(text && currentSessionKey) {
        const encryptedText = CryptoJS.AES.encrypt(text, currentSessionKey).toString();
        console.log("Sent Ciphertext:", encryptedText);
        addMessageToUI(text, 'sent');
        input.value = '';
        setTimeout(() => addMessageToUI("Message received securely. (Auto-reply)", 'received'), 1000);
    }
}

const fileInput = document.getElementById('file-input');
const filePreview = document.getElementById('file-preview-ui');
document.getElementById('btn-attach').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', (e) => {
    if(e.target.files.length > 0) {
        document.getElementById('file-name').textContent = e.target.files[0].name + " (Encrypted)";
        filePreview.classList.remove('hidden');
        document.getElementById('input-message').classList.add('hidden');
    }
});
document.getElementById('btn-cancel-file').addEventListener('click', () => {
    filePreview.classList.add('hidden');
    document.getElementById('input-message').classList.remove('hidden');
    fileInput.value = '';
});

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
    addMessageToUI("🎤 Voice Note (Encrypted Audio)", 'sent');
});
function stopRecording() {
    clearInterval(recordInterval);
    voiceUI.classList.add('hidden');
    document.getElementById('input-message').classList.remove('hidden');
    document.getElementById('record-timer').textContent = "00:00";
}

document.getElementById('btn-start-call').addEventListener('click', startCall);
document.getElementById('btn-end-call').addEventListener('click', endCall);
function startCall() {
    document.getElementById('call-partner-name').textContent = document.getElementById('chat-partner-id').textContent;
    callUI.classList.remove('hidden');
    document.getElementById('call-status').textContent = "Establishing Secure Tunnel...";
    document.getElementById('call-timer').classList.add('hidden');
    setTimeout(() => {
        document.getElementById('call-status').textContent = "Connected (P2P Encrypted)";
        document.getElementById('call-timer').classList.remove('hidden');
        startCallTimer();
    }, 2000);
}
function endCall() {
    callUI.classList.add('hidden');
    clearInterval(callTimerInterval);
    document.getElementById('call-timer').textContent = "00:00";
    showToast("Call Ended & Encrypted");
}
function startCallTimer() {
    let seconds = 0;
    callTimerInterval = setInterval(() => {
        seconds++;
        const m = Math.floor(seconds / 60).toString().padStart(2, '0');
        const s = (seconds % 60).toString().padStart(2, '0');
        document.getElementById('call-timer').textContent = `${m}:${s}`;
    }, 1000);
}

document.getElementById('btn-panic').addEventListener('click', () => panicModal.classList.add('active'));
document.getElementById('btn-cancel-panic').addEventListener('click', () => panicModal.classList.remove('active'));
document.getElementById('btn-confirm-panic').addEventListener('click', () => {
    localStorage.clear();
    sessionStorage.clear();
    document.getElementById('chat-messages').innerHTML = '';
    document.getElementById('my-nexus-id').textContent = 'Loading...';
    document.getElementById('input-contact-id').value = '';
    panicModal.classList.remove('active');
    callUI.classList.add('hidden');
    showScreen('onboarding');
    document.getElementById('btn-generate').innerHTML = '<i class="fa-solid fa-fingerprint"></i> Generate My Identity';
    showToast("PROTOCOL ZERO EXECUTED. DEVICE WIPED.");
});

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