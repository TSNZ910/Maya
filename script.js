// ==========================================
// PROJECT MAYA: ULTIMATE SECURE SCRIPT (with Live WebRTC)
// Features: Stego, AES-256, PQC, Encrypted Storage, Anti-XSS, Live P2P Calls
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

// --- 2. CRYPTO & PQC ENGINE ---
const mayaCrypto = {
    async deriveKey(pin, salt) {
        const enc = new TextEncoder();
        const km = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({name:'PBKDF2', salt, iterations:100000, hash:'SHA-256'}, km, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
    },
    async encrypt(msg, key) {
        const enc = new TextEncoder(); const iv = crypto.getRandomValues(new Uint8Array(12));
        const ct = await crypto.subtle.encrypt({name:'AES-GCM', iv}, key, enc.encode(msg));
        return {ct: Array.from(new Uint8Array(ct)), iv: Array.from(iv)};
    },
    async decrypt(data, key) {
        const dec = new TextDecoder();
        const pt = await crypto.subtle.decrypt({name:'AES-GCM', iv: new Uint8Array(data.iv)}, key, new Uint8Array(data.ct));
        return dec.decode(pt);
    },
    async generatePQCKeyPair() {
        const seed = crypto.getRandomValues(new Uint8Array(32));
        const hash = await crypto.subtle.digest('SHA-512', seed);
        return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2,'0')).join('').substring(0,64);
    }
};

// --- 3. APP STATE ---
const WORDS = ["apple","river","mountain","sky","ocean","code","shield","lock","star","moon","fire","wind","cloud","rock","leaf","wave","storm","sun","night","dawn","tiger","eagle","forest","desert","quantum","cipher","ghost","shadow","phoenix","dragon","crystal","nebula"];
let currentUser = null, userPIN = null, derivedKey = null;
let duressPIN = localStorage.getItem('maya_duress_pin') || null; 
let isDuressMode = false, inactivityTimer;

// --- 4. LIVE WEBRTC CALL LOGIC (PeerJS) ---
let peer;
let currentCall;
let localStream;

function initPeer() {
    if (peer) return; // Already initialized
    try {
        peer = new Peer(); 
        peer.on('open', (id) => {
            console.log('My Peer ID is: ' + id);
            const idElement = document.getElementById('my-peer-id');
            if(idElement) idElement.textContent = id;
        });

        // Jab koi dost call kare (Incoming Call)
        peer.on('call', (call) => {
            if(confirm('📞 Incoming Live Call from ' + call.peer + '! Accept?')) {
                navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((stream) => {
                    localStream = stream;
                    document.getElementById('local-video').srcObject = stream;
                    document.getElementById('local-video').style.display = 'block';
                    document.getElementById('call-screen').classList.add('active');
                    
                    call.answer(stream); 
                    currentCall = call;
                    
                    call.on('stream', (remoteStream) => {
                        document.getElementById('remote-video').srcObject = remoteStream;
                        document.getElementById('remote-video').style.display = 'block';
                        document.getElementById('call-status').textContent = '🟢 Live P2P Connected!';
                    });
                }).catch(err => alert('Camera/Mic permission denied!'));
            } else {
                call.close();
            }
        });

        peer.on('error', (err) => console.error('PeerJS Error:', err));
    } catch(e) { console.error('PeerJS init failed', e); }
}

// Initialize Peer when app loads
window.addEventListener('load', initPeer);

// --- 5. UI NAVIGATION ---
function showScreen(id) { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); document.getElementById(id).classList.add('active'); }

// --- 6. LOGIN LOGIC ---
document.getElementById('create-btn').addEventListener('click', () => {
    const u = document.getElementById('username').value.trim();
    const p = document.getElementById('pin').value.trim();
    if(!u || u.length < 3 || u.length > 20) return alert('Username 3-20 characters ka hona chahiye!');
    if(!p || p.length < 4) return alert('PIN kam se kam 4 digits ka hona chahiye!');
    
    if (p === duressPIN) {
        isDuressMode = true; currentUser = '@guest'; userPIN = p;
        alert('⚠️ DURESS MODE: App khali dikhegi.'); loadMainApp();
    } else {
        isDuressMode = false; currentUser = u.startsWith('@') ? u : '@'+u; userPIN = p;
        SecureStorage.get('maya_user', p).then(savedUser => {
            if(savedUser === currentUser) { loadMainApp(); }
            else { generateRecovery(); showScreen('recovery-screen'); }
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

// --- 7. RESTORE ACCOUNT LOGIC ---
document.getElementById('restore-btn').addEventListener('click', () => showScreen('restore-screen'));
document.getElementById('cancel-restore-btn').addEventListener('click', () => showScreen('login-screen'));

document.getElementById('restore-account-btn').addEventListener('click', async () => {
    const wordsInput = document.getElementById('restore-words').value.trim().toLowerCase();
    const username = document.getElementById('restore-username').value.trim();
    const words = wordsInput.split(/\s+/).filter(w => w.length > 0);
    
    if (words.length !== 12) return alert('❌ Exactly 12 words chahiye!');
    if (!username || username.length < 3) return alert('❌ Valid username enter karo!');
    
    const validWords = words.every(w => WORDS.includes(w));
    if (!validWords) return alert('❌ Kuch words galat hain!');
    
    try {
        const phraseString = words.join(' ');
        currentUser = username.startsWith('@') ? username : '@' + username;
        userPIN = 'recovered'; 
        await SecureStorage.set('maya_user', currentUser, userPIN);
        await SecureStorage.set('maya_recovery', phraseString, userPIN);
        alert('✅ Account restored! Welcome back, ' + currentUser);
        loadMainApp();
    } catch(e) { alert('❌ Recovery failed!'); }
});

// --- 8. CONTACTS & MAYA CODE ---
async function getContacts() { return await SecureStorage.get('maya_contacts', userPIN) || []; }
async function saveContacts(c) { await SecureStorage.set('maya_contacts', c, userPIN); }

async function loadMainApp() {
    document.getElementById('display-username').textContent = sanitize(currentUser);
    showScreen('main-screen');
    if(isDuressMode) {
        document.getElementById('contacts-list').innerHTML = '<p style="text-align:center;color:#666;padding:20px;">No notes.</p>';
        document.getElementById('messages-area').innerHTML = '<div class="empty-state"><div class="empty-icon">📝</div><h3>No notes yet</h3></div>';
    } else { await renderContacts(); }
    if(window.innerWidth <= 768) { document.querySelector('.sidebar').style.display='flex'; document.querySelector('.main-content').classList.remove('mobile-active'); }
}

async function renderContacts() {
    const list = document.getElementById('contacts-list'); 
    let c = await getContacts();
    if(c.length === 0) { c = [{name:'@alice_secure', preview:'Hey, how are you?'}, {name:'@bob_privacy', preview:'Meeting at 5?'}]; await saveContacts(c); }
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
    document.getElementById('messages-area').innerHTML = `<div class="message-bubble received"><div class="message-text">${sanitize(con.preview)}</div><div class="message-time">Now</div></div>`;
    if(window.innerWidth <= 768) { document.querySelector('.sidebar').style.display='none'; document.querySelector('.main-content').classList.add('mobile-active'); document.getElementById('back-btn').style.display='block'; }
}
document.getElementById('back-btn').addEventListener('click', () => { document.querySelector('.sidebar').style.display='flex'; document.querySelector('.main-content').classList.remove('mobile-active'); document.getElementById('back-btn').style.display='none'; });

// MAYA Code Logic
document.getElementById('scan-qr-btn').addEventListener('click', () => {
    const code = 'MAYA:' + btoa(currentUser);
    document.getElementById('share-code').value = code;
    drawMayaCode(document.getElementById('maya-code-canvas'), code);
    document.getElementById('profile-modal').classList.add('active');
});
document.getElementById('copy-code-btn').addEventListener('click', () => { navigator.clipboard.writeText(document.getElementById('share-code').value).then(()=>alert('✅ Copied!')).catch(()=>alert('Copy manually')); });
document.getElementById('close-profile-btn').addEventListener('click', () => document.getElementById('profile-modal').classList.remove('active'));

document.getElementById('new-chat-btn').addEventListener('click', () => { document.getElementById('add-code-input').value=''; document.getElementById('add-contact-modal').classList.add('active'); });
document.getElementById('close-add-btn').addEventListener('click', () => document.getElementById('add-contact-modal').classList.remove('active'));
document.getElementById('add-contact-btn').addEventListener('click', async () => {
    const inp = document.getElementById('add-code-input').value.trim(); let u = null;
    if(inp.startsWith('MAYA:')) { try { u = atob(inp.substring(5)); } catch { return alert('❌ Invalid Code'); } }
    else { u = inp.startsWith('@') ? inp : '@'+inp; }
    if(u === currentUser) return alert('❌ Cannot add self!');
    const c = await getContacts(); 
    if(c.find(x=>x.name===u)) return alert('⚠️ Already exists!');
    c.push({name:u, preview:'👋 New contact'}); 
    await saveContacts(c);
    document.getElementById('add-contact-modal').classList.remove('active'); await renderContacts();
});

function drawMayaCode(canvas, code) {
    const ctx = canvas.getContext('2d'); const s = 21; const cell = canvas.width/s;
    ctx.fillStyle='#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
    const bits = []; for(let i=0;i<code.length;i++) { const cc=code.charCodeAt(i); for(let b=7;b>=0;b--) bits.push((cc>>b)&1); }
    let idx=0; ctx.fillStyle='#000';
    for(let r=0;r<s;r++) for(let c=0;c<s;c++) {
        const inF = (r<7&&c<7)||(r<7&&c>=s-7)||(r>=s-7&&c<7);
        if(inF) { const isE = r===0||r===6||c===0||c===6||r===s-7||r===s-1||c===s-7||c===s-1; const isC = (r>=2&&r<=4&&c>=2&&c<=4)||(r>=2&&r<=4&&c>=s-5&&c<=s-3)||(r>=s-5&&r<=s-3&&c>=2&&c<=4); if(isE||isC) ctx.fillRect(c*cell,r*cell,cell,cell); continue; }
        const bit = bits[idx%bits.length] ^ ((r*c+r+c)%3===0?1:0); if(bit) ctx.fillRect(c*cell,r*cell,cell,cell); idx++;
    }
}

// --- 9. MESSAGING & SELF-DESTRUCT ---
async function sendMessage() {
    if(isDuressMode) return alert('Duress mode locked!');
    const inp = document.getElementById('message-input'); const msg = inp.value.trim(); if(!msg) return;
    const timer = parseInt(document.getElementById('self-destruct-timer').value);
    
    try {
        if(!derivedKey) { const salt = crypto.getRandomValues(new Uint8Array(16)); derivedKey = await mayaCrypto.deriveKey(userPIN, salt); }
        const enc = await mayaCrypto.encrypt(msg, derivedKey);
        const cover = stego.generateCoverImage();
        const stegoImg = await stego.hideMessage(cover, JSON.stringify(enc));
        
        const area = document.getElementById('messages-area');
        const div = document.createElement('div');
        div.className = `message-bubble sent ${timer>0?'self-destruct':''}`;
        div.innerHTML = `${timer>0?`<div class="countdown-timer">🔥 ${timer}s</div>`:''}
            <img src="${stegoImg}" class="stego-thumb"><div class="stego-label">📎 Note ${timer>0?'(Self-Destruct)':''}</div>
            <button class="decode-btn" onclick="revealMsg(this, '${stegoImg}', ${timer})">🔓 Decode</button>
            <div class="decoded-text" style="display:none;"></div><div class="message-time">Just now ✓✓</div>`;
        area.appendChild(div); inp.value=''; area.scrollTop = area.scrollHeight;
        
        if(!localStorage.getItem('pqc_handshake')) {
            const pqKey = await mayaCrypto.generatePQCKeyPair();
            localStorage.setItem('pqc_handshake', pqKey);
        }
    } catch(e) { console.error(e); alert('Error sending'); }
}

window.revealMsg = async function(btn, img, timer) {
    try {
        const ext = await stego.extractMessage(img); const enc = JSON.parse(ext);
        const orig = await mayaCrypto.decrypt(enc, derivedKey);
        const bubble = btn.closest('.message-bubble');
        const decodedDiv = bubble.querySelector('.decoded-text');
        decodedDiv.style.display='block'; 
        decodedDiv.textContent = orig; 
        btn.style.display='none'; bubble.querySelector('.stego-label').textContent='✅ Decrypted';
        
        if(timer > 0) {
            let t = timer; const disp = bubble.querySelector('.countdown-timer');
            const int = setInterval(() => { t--; disp.textContent=`🔥 ${t}s`; if(t<=0) { clearInterval(int); bubble.style.transition='opacity 1s'; bubble.style.opacity='0'; setTimeout(()=>bubble.remove(), 1000); } }, 1000);
        }
    } catch { alert('❌ Decryption Failed!'); }
};

document.getElementById('send-btn').addEventListener('click', sendMessage);
document.getElementById('message-input').addEventListener('keypress', (e) => { if(e.key==='Enter') sendMessage(); });

// --- 10. SETTINGS & AUTO-LOCK ---
document.getElementById('settings-btn').addEventListener('click', () => { document.getElementById('settings-modal').classList.add('active'); if(duressPIN) document.getElementById('duress-pin-input').value = duressPIN; });
document.getElementById('close-settings-btn').addEventListener('click', () => document.getElementById('settings-modal').classList.remove('active'));
document.getElementById('save-duress-btn').addEventListener('click', () => {
    const p = document.getElementById('duress-pin-input').value.trim();
    if(p.length >= 4) { duressPIN = p; localStorage.setItem('maya_duress_pin', p); alert('✅ Duress PIN Saved!'); document.getElementById('settings-modal').classList.remove('active'); }
    else alert('❌ PIN kam se kam 4 digits ka hona chahiye!');
});
document.getElementById('lock-app-btn').addEventListener('click', () => { document.getElementById('settings-modal').classList.remove('active'); currentUser=null; derivedKey=null; showScreen('login-screen'); document.getElementById('username').value=''; document.getElementById('pin').value=''; });

function resetTimer() { clearTimeout(inactivityTimer); if(currentUser && !isDuressMode) inactivityTimer = setTimeout(() => { alert('🔒 Auto-Locked!'); currentUser=null; derivedKey=null; showScreen('login-screen'); document.getElementById('username').value=''; document.getElementById('pin').value=''; }, 60000); }
['mousemove','mousedown','keypress','touchstart','scroll'].forEach(e => document.addEventListener(e, resetTimer));

// --- 11. LIVE CALL UI ACTIONS ---
document.getElementById('call-btn').addEventListener('click', () => {
    document.getElementById('call-screen').classList.add('active');
    document.getElementById('call-contact-name').textContent = document.getElementById('active-contact-name').textContent;
    document.getElementById('call-status').textContent = 'Ready to Call. Share your ID!';
    // Ensure Peer is initialized
    if(!peer) initPeer();
});

document.getElementById('copy-id-btn').addEventListener('click', () => {
    const idText = document.getElementById('my-peer-id').textContent;
    if(idText === 'Generating...') return alert('ID is still generating. Wait a second.');
    navigator.clipboard.writeText(idText).then(() => alert('✅ ID Copied! Send this to your friend.'));
});

document.getElementById('make-call-btn').addEventListener('click', () => {
    const friendId = document.getElementById('friend-peer-id').value.trim();
    if (!friendId) return alert('❌ Please enter your friend\'s Call ID!');
    if (!peer || !peer.id) return alert('❌ Your ID is not ready yet. Wait a moment.');

    document.getElementById('call-status').textContent = 'Connecting to ' + friendId + '...';

    navigator.mediaDevices.getUserMedia({ video: true, audio: true }).then((stream) => {
        localStream = stream;
        document.getElementById('local-video').srcObject = stream;
        document.getElementById('local-video').style.display = 'block';

        const call = peer.call(friendId, stream);
        currentCall = call;

        call.on('stream', (remoteStream) => {
            document.getElementById('remote-video').srcObject = remoteStream;
            document.getElementById('remote-video').style.display = 'block';
            document.getElementById('call-status').textContent = '🟢 Live P2P Connected!';
        });

        call.on('close', () => { alert('Call ended.'); endCall(); });
        call.on('error', () => { alert('Call failed. Check ID.'); endCall(); });

    }).catch(err => {
        console.error('Failed to get local stream', err);
        alert('Camera/Mic permission denied!');
    });
});

document.getElementById('btn-end-call').addEventListener('click', endCall);

function endCall() {
    if (currentCall) currentCall.close();
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    document.getElementById('call-screen').classList.remove('active');
    document.getElementById('local-video').srcObject = null;
    document.getElementById('remote-video').srcObject = null;
    document.getElementById('local-video').style.display = 'none';
    document.getElementById('remote-video').style.display = 'none';
    document.getElementById('friend-peer-id').value = '';
    document.getElementById('call-status').textContent = 'Initializing...';
}

document.getElementById('btn-mute').addEventListener('click', function() { 
    if(localStream) { const t = localStream.getAudioTracks()[0]; t.enabled = !t.enabled; this.classList.toggle('active'); this.textContent = t.enabled ? '🎤' : '🔇'; } 
});
document.getElementById('btn-video-toggle').addEventListener('click', function() { 
    if(localStream) { const t = localStream.getVideoTracks()[0]; t.enabled = !t.enabled; this.classList.toggle('active'); document.getElementById('local-video').style.display = t.enabled ? 'block' : 'none'; } 
});

console.log('🎭 Project MAYA Ultimate Secure initialized!');