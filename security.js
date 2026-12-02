// ==========================================
// PROJECT MAYA: SECURITY SHIELD
// ==========================================

// 1. XSS (Cross-Site Scripting) Protection
// Jab bhi user ka input dikhana ho, is function ka use karo
function sanitize(input) {
    if (typeof input !== 'string') return '';
    const div = document.createElement('div');
    div.textContent = input;
    return div.innerHTML;
}

// 2. Encrypted LocalStorage (Data ko browser mein chhupana)
// Normal localStorage ko hack kiya ja sakta hai, isliye hum ise encrypt karenge
const SecureStorage = {
    async set(key, value, pin) {
        try {
            const enc = new TextEncoder();
            const salt = crypto.getRandomValues(new Uint8Array(16));
            const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
            const cryptoKey = await crypto.subtle.deriveKey(
                { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
                keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
            );
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, enc.encode(JSON.stringify(value)));
            
            const data = { salt: Array.from(salt), iv: Array.from(iv), ct: Array.from(new Uint8Array(encrypted)) };
            localStorage.setItem(key, JSON.stringify(data));
        } catch (e) { console.error('SecureStorage set error:', e); }
    },

    async get(key, pin) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const data = JSON.parse(raw);
            const dec = new TextDecoder();
            const keyMaterial = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
            const cryptoKey = await crypto.subtle.deriveKey(
                { name: 'PBKDF2', salt: new Uint8Array(data.salt), iterations: 100000, hash: 'SHA-256' },
                keyMaterial, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
            );
            const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(data.iv) }, cryptoKey, new Uint8Array(data.ct));
            return JSON.parse(dec.decode(decrypted));
        } catch (e) { return null; } // Galat PIN ya corrupt data
    }
};