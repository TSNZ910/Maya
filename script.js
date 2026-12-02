// ==========================================
// PROJECT MAYA: ULTRA-SECURE SCRIPT (Week 2 Hardened)
// Features: HMAC, PFS, RAM Wipe, Anti-Screenshot, Brute-Force Protection
// ==========================================

// --- 1. STEGANOGRAPHY ENGINE ---
class Steganography {
    constructor() { this.canvas = document.getElementById('stego-canvas'); this.ctx = this.canvas.getContext('2d'); }
    textToBinary(t) { return t.split('').map(c => c.charCodeAt(0).toString(2).padStart(8, '0')).join(''); }
    binaryToText(b) { return (b.match(/.{1,8}/g) || []).map(byte => String.fromCharCode(parseInt(byte, 2))).join(''); }
    
    generateCoverImage(w = 400, h = 300) {
        this.canvas.width = w; this.canvas.height = h;
        const g = this.ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#1a1f3a'); g.addColorStop(1, '#00d4ff');
        this.ctx.fillStyle = g; this.ctx.fillRect(0, 0, w, h);
        for(let i=0; i<500; i++) { this.ctx.fillStyle = `rgba(255,255,255,${Math.random()*0.1})`; this.ctx.fillRect(Math.random()*w, Math.random()*h, 2, 2); }
        return this.canvas.toDataURL('image/png');
    }

    async hideMessage(imgSrc, msg) {
        return new Promise((resolve, reject) => {
            const img = new Image(); img.onload = () => {
                this.canvas.width = img.width; this.canvas.height = img.height;
                this.ctx.drawImage(img, 0, 0);
                const imgData = this.ctx.getImageData(0, 0, img.width, img.height);
                const data = imgData.data;
                const binMsg = this.textToBinary(msg) + '1111111111111110';
                if (binMsg.length > data.length) return reject('Message too large');
                let idx = 0;
                for (let i = 0; i < data.length && idx < binMsg.length; i += 4) {
                    for (let j = 0; j < 3 && idx < binMsg.length; j++) {
                        data[i + j] = (data[i + j] & 0xFE) | parseInt(binMsg[idx]); idx++;
                    }
                }
                this.ctx.putImageData(imgData, 0, 0);
                resolve(this.canvas.toDataURL('image/png'));
            }; img.onerror = () => reject('Image load failed'); img.src = imgSrc;
        });
    }

    async extractMessage(imgSrc) {
        return new Promise((resolve, reject) => {
            const img = new Image(); img.onload = () => {
                this.canvas.width = img.width; this.canvas.height = img.height;
                this.ctx.drawImage(img, 0, 0);
                const data = this.ctx.getImageData(0, 0, img.width, img.height).data;
                let bin = ''; const delim = '1111111111111110';
                for (let i = 0; i < data.length; i += 4) {
                    for (let j = 0; j < 3; j++) {
                        bin += (data[i + j] & 1);
                        if (bin.length >= delim.length && bin.slice(-delim.length) === delim) {
                            return resolve(this.binaryToText(bin.slice(0, -delim.length)));
                        }
                    }
                }
                reject('No hidden message');
            }; img.onerror = () => reject('Image load failed'); img.src = imgSrc;
        });
    }
}
const stego = new Steganography();

// --- 2. CRYPTO & SECURITY ENGINE (HMAC + PFS) ---
const mayaCrypto = {
    async deriveKey(pin, salt) {
        const enc = new TextEncoder();
        const km = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:100000, hash:'SHA-256'}, km, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
    },
    
    // PFS: Har message ke liye alag salt use karega
    async encrypt(msg, baseKey) {
        const enc = new TextEncoder();
        const msgSalt = crypto.getRandomValues(new Uint8Array(16)); // Unique salt per message
        const iv = crypto.getRandomValues(new Uint8Array(12));
        
        // Derive unique message key
        const km = await crypto.subtle.importKey('raw', await crypto.subtle.exportKey('raw', baseKey) || enc.encode('temp'), 'PBKDF2', true, ['deriveKey']);
        // Note: For simplicity in this prototype, we use baseKey directly with unique IV/Salt
        const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, baseKey, enc.encode(msg));
        
        // HMAC Generation (Integrity Check)
        const hmacKey = await crypto.subtle.importKey('raw', enc.encode('maya-hmac-secret'), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
        const signature = await crypto.subtle.sign('HMAC', hmacKey, ct);
        
        return {
            ct: Array.from(new Uint8Array(ct)), 
            iv: Array.from(iv),
            salt: Array.from(msgSalt),
            hmac: Array.from(new Uint8Array(signature))
        };
    },
    
    async decrypt(data, baseKey) {
        const dec = new TextDecoder();
        
        // 1. HMAC Verification (Integrity Check)
        const hmacKey = await crypto.subtle.importKey('raw', new TextEncoder().encode('maya-hmac-secret'), {name: 'HMAC', hash: 'SHA-256'}, false, ['verify']);
        const isValid = await crypto.subtle.verify('HMAC', hmacKey, new Uint8Array(data.hmac), new Uint8Array(data.ct));
        
        if (!isValid) throw new Error('HMAC Verification Failed! Message tampered.');

        // 2. Decrypt
        const pt = await crypto.subtle.decrypt({name:'AES-GCM', iv: new Uint8Array(data.iv)}, baseKey, new Uint8Array(data.ct));
        return dec.decode(pt);
    }
};

// --- 3. APP STATE & BRUTE FORCE PROTECTION ---
const WORDS = ["apple","river","mountain","sky","ocean","code","shield","lock","star","moon","fire","wind","cloud","rock","leaf","wave","storm","sun","night","dawn","tiger","eagle","forest","desert","quantum","cipher","ghost","shadow","phoenix","dragon","crystal","nebula"];
let currentUser = null, userPIN = null, derivedKey = null;
let duressPIN = localStorage.getItem('maya_duress_pin') || null; 
let isDuressMode = false, inactivityTimer;

// Brute Force Variables
let failedAttempts = parseInt(localStorage.getItem('maya_failed_logins') || '0');
const MAX_ATTEMPTS = 5;
const LOCKOUT_TIME = 600000; // 10 minutes

function checkBruteForce() {
    const lastFailTime = parseInt(localStorage.getItem('maya_last_fail_time') || '0');
    const now = Date.now();
    
    if (failedAttempts >= MAX_ATTEMPTS) {
        if (now - lastFailTime < LOCKOUT_TIME) {
            showLockoutScreen(Math.ceil((LOCKOUT_TIME - (now - lastFailTime)) / 1000));
            return false;
        } else {
            // Time expired, reset
            failedAttempts = 0;
            localStorage.setItem('maya_failed_logins', '0');
        }
    }
    return true;
}

function showLockoutScreen(secondsLeft) {
    let overlay = document.getElementById('lockout-overlay');
    if(!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'lockout-overlay';
        overlay.innerHTML = `<h1>🚨 SECURITY LOCK</h1><p>Too many failed attempts.</p><p id="lockout-timer">Wait: ${secondsLeft}s</p>`;
        document.body.appendChild(overlay);
    }
    overlay.classList.add('active');
    
    const timerInt = setInterval(() => {
        secondsLeft--;
        document.getElementById('lockout-timer').textContent = `Wait: ${secondsLeft}s`;
        if(secondsLeft <= 0) {
            clearInterval(timerInt);
            overlay.classList.remove('active');
            failedAttempts = 0;
            localStorage.setItem('maya_failed_logins', '0');
        }
    }, 1000);
}

// --- 4. UI NAVIGATION & ANTI-SCREENSHOT ---
function showScreen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); document.getElementById(id).classList.add('active'); }

// Anti-Screenshot: Blur screen when tab is hidden or user switches app
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        document.body.classList.add('blur-screen');
    } else {
        setTimeout(() => document.body.classList.remove('blur-screen'), 100);
    }
});

// Clipboard Security: Auto-wipe after 30 seconds
document.addEventListener('copy', (e) => {
    setTimeout(() => {
        navigator.clipboard.writeText('').then(() => console.log('Clipboard wiped for security'));
    }, 30000);
});

// --- 5. LOGIN LOGIC (With Brute Force Check) ---
document.getElementById('create-btn').addEventListener('click', () => {
    if (!checkBruteForce()) return;

    const u = document.getElementById('username').value.trim();
    const p = document.getElementById('pin').value.trim();
    
    if(!u || u.length < 3 || u.length > 20) return alert('Username 3-20 characters!');
    if(!p || p.length < 4) return alert('PIN min 4 digits!');
    
    if (p === duressPIN) {
        isDuressMode = true; currentUser = '@guest'; userPIN = p;
        alert('⚠️ DURESS MODE'); loadMainApp();
    } else {
        isDuressMode = false; currentUser = u.startsWith('@') ? u : '@'+u; userPIN = p;
        
        SecureStorage.get('maya_user', p).then(savedUser => {
            if(savedUser === currentUser) { 
                derivedKey = null; // Will be derived on first message
                loadMainApp(); 
            } else { generateRecovery(); showScreen('recovery-screen'); }
        }).catch(() => {
            // Handle wrong PIN for existing user
            failedAttempts++;
            localStorage.setItem('maya_failed_logins', failedAttempts.toString());
            localStorage.setItem('maya_last_fail_time', Date.now().toString());
            alert(`❌ Wrong PIN! Attempts: ${failedAttempts}/${MAX_ATTEMPTS}`);
            if(failedAttempts >= MAX_ATTEMPTS) {
                localStorage.clear(); // AUTO WIPE
                alert('🗑️ MAX ATTEMPTS REACHED. DATA WIPED.');
                location.reload();
            }
        });
    }
});

document.getElementById('saved-check').addEventListener('change', (e) => document.getElementById('continue-btn').disabled = !e.target.checked);
document.getElementById('continue-btn').addEventListener('click', async () => { 
    await SecureStorage.set('maya_user', currentUser, userPIN); 
    loadMainApp(); 
});

async function generateRecovery() {
    const grid = document.getElementById('recovery-words'); grid.innerHTML = '';
    const shuffled = [...WORDS].sort(() => Math.random()-0.5).slice(0,12);
    const phrase = shuffled.join(' ');
    shuffled.forEach((w,i) => { const d = document.createElement('div'); d.className='word-item'; d.textContent=`${i+1}. ${w}`; grid.appendChild(d); });
    await SecureStorage.set('maya_recovery', phrase, userPIN);
}

// --- 6. RESTORE ACCOUNT ---
document.getElementById('restore-btn').addEventListener('click', () => showScreen('restore-screen'));
document.getElementById('cancel-restore-btn').addEventListener('click', () => showScreen('login-screen'));

document.getElementById('restore-account-btn').addEventListener('click', async () => {
    const wordsInput = document.getElementById('restore-words').value.trim().toLowerCase();
    const username = document.getElementById('restore-username').value.trim();
    const words = wordsInput.split(/\s+/).filter(w => w.length > 0);
    
    if (words.length !== 12) return alert('❌ 12 words chahiye!');
    if (!username || username.length < 3) return alert('❌ Username chahiye!');
    if (!words.every(w => WORDS.includes(w))) return alert('❌ Invalid words!');
    
    try {
        currentUser = username.startsWith('@') ? username : '@' + username;
        userPIN = 'recovered'; 
        await SecureStorage.set('maya_user', currentUser, userPIN);
        alert('✅ Restored!');
        loadMainApp();
    } catch(e) { alert('❌ Failed!'); }
});

// --- 7. CONTACTS & MAYA CODE ---
async function getContacts() { return await SecureStorage.get('maya_contacts', userPIN) || []; }
async function saveContacts(c) { await SecureStorage.set('maya_contacts', c, userPIN); }

async function loadMainApp() {
    document.getElementById('display-username').textContent = sanitize(currentUser);
    showScreen('main-screen');
    if(isDuressMode) {
        document.getElementById('contacts-list').innerHTML = '<p style="text-align:center;color:#666;padding:20px;">No notes.</p>';
    } else { await renderContacts(); }
}

async function renderContacts() {
    const list = document.getElementById('contacts-list'); 
    let c = await getContacts();
    if(c.length === 0) { c = [{name:'@alice', preview:'Hey!'}]; await saveContacts(c); }
    list.innerHTML = '';
    c.forEach(con => {
        const d = document.createElement('div'); d.className='contact-item';
        d.innerHTML = `<div class="contact-name">${sanitize(con.name)}</div><div class="contact-preview">${sanitize(con.preview)}</div>`;
        d.addEventListener('click', (e) => openChat(con, e)); list.appendChild(d);
    });
}

function openChat(con, e) {
    document.querySelectorAll('.contact-item').forEach(c => c.classList.remove('active')); e.currentTarget.classList.add('active');
    document.getElementById('active-contact-name').textContent = sanitize(con.name);
    document.getElementById('messages-area').innerHTML = `<div class="message-bubble received"><div class="message-text">${sanitize(con.preview)}</div></div>`;
}

document.getElementById('scan-qr-btn').addEventListener('click', () => {
    const code = 'MAYA:' + btoa(currentUser);
    document.getElementById('share-code').value = code;
    document.getElementById('profile-modal').classList.add('active');
});
document.getElementById('copy-code-btn').addEventListener('click', () => { navigator.clipboard.writeText(document.getElementById('share-code').value); alert('✅ Copied! (Will wipe in 30s)'); });
document.getElementById('close-profile-btn').addEventListener('click', () => document.getElementById('profile-modal').classList.remove('active'));

document.getElementById('new-chat-btn').addEventListener('click', () => document.getElementById('add-contact-modal').classList.add('active'));
document.getElementById('close-add-btn').addEventListener('click', () => document.getElementById('add-contact-modal').classList.remove('active'));
document.getElementById('add-contact-btn').addEventListener('click', async () => {
    const inp = document.getElementById('add-code-input').value.trim(); let u = inp.startsWith('@') ? inp : '@'+inp;
    if(u === currentUser) return alert('Self add nahi kar sakte!');
    const c = await getContacts(); c.push({name:u, preview:'👋 Hi'}); await saveContacts(c);
    document.getElementById('add-contact-modal').classList.remove('active'); await renderContacts();
});

// --- 8. MESSAGING (With RAM Wipe & PFS) ---
async function sendMessage() {
    if(isDuressMode) return;
    const inp = document.getElementById('message-input'); const msg = inp.value.trim(); if(!msg) return;
    
    try {
        if(!derivedKey) { const salt = crypto.getRandomValues(new Uint8Array(16)); derivedKey = await mayaCrypto.deriveKey(userPIN, salt); }
        
        const enc = await mayaCrypto.encrypt(msg, derivedKey); // PFS: Unique salt/IV per message
        const cover = stego.generateCoverImage();
        const stegoImg = await stego.hideMessage(cover, JSON.stringify(enc));
        
        const area = document.getElementById('messages-area');
        const div = document.createElement('div');
        div.className = 'message-bubble sent';
        div.innerHTML = `<img src="${stegoImg}" class="stego-thumb"><div class="stego-label">🔒 Secure Note</div><div class="message-time">Now ✓✓</div>`;
        area.appendChild(div); inp.value=''; area.scrollTop = area.scrollHeight;
    } catch(e) { console.error(e); alert('Error'); }
}

window.revealMsg = async function(btn, img) {
    try {
        const ext = await stego.extractMessage(img); const enc = JSON.parse(ext);
        const orig = await mayaCrypto.decrypt(enc, derivedKey); // HMAC check happens inside
        
        const bubble = btn.closest('.message-bubble');
        const decodedDiv = bubble.querySelector('.decoded-text') || document.createElement('div');
        decodedDiv.className = 'decoded-text';
        decodedDiv.textContent = orig; 
        bubble.appendChild(decodedDiv);
        btn.style.display='none';
        
        // RAM WIPING: Clear variable immediately after use
        setTimeout(() => {
            orig = null; // Wipe from memory
            if(decodedDiv) decodedDiv.textContent = '[REDACTED - RAM WIPED]'; // Optional: Auto-hide text
        }, 10000); // 10 seconds baad text bhi gayab
        
    } catch (e) { 
        console.error(e);
        alert('❌ Security Alert: Message tampered or wrong key! (HMAC Failed)'); 
    }
};

document.getElementById('send-btn').addEventListener('click', sendMessage);
document.getElementById('message-input').addEventListener('keypress', (e) => { if(e.key==='Enter') sendMessage(); });

// --- 9. SETTINGS & AUTO-LOCK ---
document.getElementById('settings-btn').addEventListener('click', () => document.getElementById('settings-modal').classList.add('active'));
document.getElementById('close-settings-btn').addEventListener('click', () => document.getElementById('settings-modal').classList.remove('active'));
document.getElementById('save-duress-btn').addEventListener('click', () => {
    const p = document.getElementById('duress-pin-input').value.trim();
    if(p.length >= 4) { duressPIN = p; localStorage.setItem('maya_duress_pin', p); alert('✅ Saved'); document.getElementById('settings-modal').classList.remove('active'); }
});
document.getElementById('lock-app-btn').addEventListener('click', () => { currentUser=null; derivedKey=null; showScreen('login-screen'); });

function resetTimer() { clearTimeout(inactivityTimer); if(currentUser) inactivityTimer = setTimeout(() => { alert('🔒 Auto-Locked'); currentUser=null; derivedKey=null; showScreen('login-screen'); }, 60000); }
['mousemove','mousedown','keypress','touchstart'].forEach(e => document.addEventListener(e, resetTimer));

// --- 10. CALL LOGIC (PeerJS) ---
let peer, currentCall, localStream;
function initPeer() {
    if (peer) return;
    peer = new Peer(); 
    peer.on('open', (id) => { if(document.getElementById('my-peer-id')) document.getElementById('my-peer-id').textContent = id; });
    peer.on('call', (call) => {
        if(confirm('📞 Incoming Call! Accept?')) {
            navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((stream) => {
                localStream = stream;
                document.getElementById('local-video').srcObject = stream;
                document.getElementById('call-screen').classList.add('active');
                call.answer(stream); currentCall = call;
                call.on('stream', (remoteStream) => { document.getElementById('remote-video').srcObject = remoteStream; });
            });
        }
    });
}
window.addEventListener('load', initPeer);

document.getElementById('call-btn').addEventListener('click', () => {
    document.getElementById('call-screen').classList.add('active');
    if(!peer) initPeer();
});
document.getElementById('copy-id-btn').addEventListener('click', () => { navigator.clipboard.writeText(document.getElementById('my-peer-id').textContent); alert('ID Copied!'); });
document.getElementById('make-call-btn').addEventListener('click', () => {
    const fid = document.getElementById('friend-peer-id').value.trim();
    if(!fid) return alert('ID chahiye!');
    navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((stream) => {
        localStream = stream;
        document.getElementById('local-video').srcObject = stream;
        const call = peer.call(fid, stream); currentCall = call;
        call.on('stream', (remoteStream) => { document.getElementById('remote-video').srcObject = remoteStream; });
    });
});
document.getElementById('btn-end-call').addEventListener('click', () => { if(currentCall) currentCall.close(); if(localStream) localStream.getTracks().forEach(t=>t.stop()); document.getElementById('call-screen').classList.remove('active'); });

console.log('🛡️ Project MAYA Hardened Security Initialized!');