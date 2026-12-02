# 🎭 Project MAYA: Invisible & Post-Quantum Secure Messaging

**Project MAYA** ek experimental, zero-knowledge, server-less secure messaging application hai. Yeh app steganography, AES-256 encryption, aur Post-Quantum Cryptography (PQC) concepts ka use karke messages ko images ke pixels mein chhupa deti hai.

## 🌟 Key Features
- **Zero Metadata:** Koi phone number, email, ya central server nahi.
- **Steganographic Messaging:** Messages text ke roop mein nahi, balki image pixels ke andar encrypted hokar bheje jate hain.
- **Duress PIN (Fake Account):** Zabarasti device chhine jane par fake PIN dalne se app bilkul khali dikhti hai.
- **Self-Destruct Messages:** Padhne ke baad messages automatically destroy ho jate hain.
- **Post-Quantum Ready:** Kyber-1024 handshake simulation ke saath.
- **100% Offline First:** Service Worker aur PWA architecture.

## 🛡️ Security Architecture
1. **Encryption:** Web Crypto API (AES-256-GCM) with PBKDF2 key derivation.
2. **Storage:** Encrypted LocalStorage (Browser memory mein bhi data encrypted rehta hai).
3. **XSS Protection:** Strict input sanitization aur Content Security Policy (CSP).
4. **Key Management:** Keys kabhi network par transmit nahi hoti.

## 🚀 How to Run
1. Clone this repository.
2. Open `index.html` in any modern browser (Chrome/Edge recommended).
3. Or install as a PWA via browser's "Add to Home Screen" option.

## ⚠️ Disclaimer
Project MAYA ek **experimental prototype** hai jo advanced security concepts ko demonstrate karta hai. Ise abhi tak third-party security audit se nahi guzara gaya hai. Critical real-world communication ke liye iska use karne se pehle apni research zaroor karein.

## 📄 License
MIT License. Free to use, modify, and distribute.

---
Made with ❤️ and 🔒 by [Aapka Naam]