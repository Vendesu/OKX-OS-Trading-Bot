# Bot Trading Telegram XLayer

Bot trading Telegram ini menyediakan template untuk bot trading pada jaringan XLayer Mainnet yang menggunakan [Wallet APIs](https://docs.cdp.coinbase.com/mpc-wallet/docs/welcome) dan [Dex APIs](https://www.okx.com/web3/build/docs/waas/dex-introduction) dari [OKX OS](https://www.okx.com/web3/build/docs/waas/okx-waas-what-is-waas).

Bot ini menyimpan data wallet di database lokal Replit.

> **CATATAN: Aplikasi sampel ini hanya untuk tujuan demonstrasi.** Pastikan untuk menyimpan private key Anda dengan aman, dan hanya deposit jumlah kecil ETH untuk mengurangi risiko kehilangan dana Anda.

## 🚀 Fitur Utama

- **Manajemen Wallet**: Membuat dan mengelola wallet Ethereum pada jaringan XLayer
- **Pengecekan Saldo**: Melihat saldo OKB dan nilai dalam USD
- **Deposit**: Menerima OKB dari alamat eksternal
- **Withdrawal**: Mengirim OKB ke alamat tujuan
- **Status Transaksi**: Memantau status dan detail transaksi
- **Export Key**: Mengekspor private key dan mnemonic phrase untuk backup
- **Pin Message**: Menyematkan pesan penting dalam chat

## 🔧 Cara Kerja Bot

### 1. **Arsitektur Sistem**
Bot ini dibangun menggunakan:
- **Grammy.js**: Framework Telegram Bot API untuk Node.js
- **OKX Web3 SDK**: Untuk interaksi dengan blockchain XLayer
- **BIP39**: Untuk generasi mnemonic phrase yang aman
- **Crypto**: Untuk enkripsi dan signature API

### 2. **Flow Pembuatan Wallet**
```
User → /start → Generate Mnemonic → Create Private Key → Generate Address → Create OKX Account
```

1. User mengirim command `/start`
2. Bot menghasilkan mnemonic phrase 12 kata
3. Dari mnemonic, bot membuat private key menggunakan BIP39
4. Private key digunakan untuk generate alamat Ethereum
5. Alamat dikirim ke OKX API untuk membuat wallet account
6. Account ID dan alamat disimpan dalam state bot

### 3. **Proses Transaksi**
```
Withdrawal Request → Get Gas Info → Sign Transaction → Broadcast → Monitor Status
```

1. User memilih withdrawal dan input jumlah
2. Bot mengambil informasi gas dan nonce dari OKX API
3. Transaksi ditandatangani menggunakan private key
4. Transaksi yang sudah ditandatangani dikirim ke jaringan
5. Bot memantau status transaksi melalui API

### 4. **Manajemen State**
- **User States**: Menyimpan data wallet, transaksi, dan status user
- **Auto Cleanup**: State otomatis dibersihkan setelah 30 menit tidak aktif
- **Memory Management**: Mencegah memory leak dengan cleanup berkala

### 5. **Keamanan**
- Private key dienkripsi dalam memory
- State user dibersihkan secara otomatis
- Validasi input untuk mencegah serangan
- Error handling yang aman

## 📋 Persyaratan Sistem

- Node.js 18+ 
- NPM atau Yarn
- Akun OKX OS dengan API key
- Bot Telegram yang sudah didaftarkan

## 🛠️ Cara Setup

### 1. **Fork Template**
Klik "Use Template" untuk fork repl ini.

### 2. **Dapatkan API Key**
- Daftar di [OKX OS Developer Portal](https://www.okx.com/web3/build/dev-portal)
- Buat project baru dan dapatkan API credentials
- Daftar bot Telegram di [@BotFather](https://core.telegram.org/bots/tutorial)

### 3. **Generate Encryption Key**
```bash
openssl rand -hex 32
```
Simpan output sebagai encryption key.

### 4. **Setup Environment Variables**
Buat file `.env` atau gunakan Replit Secret Manager:

```bash
TELEGRAM_BOT_TOKEN="Token Bot Telegram Anda"
OKX_PROJECT_ID="ID Project OKX Anda"
OKX_API_KEY="API Key OKX Anda"
OKX_API_SECRET_KEY="Secret Key OKX Anda"
OKX_API_PASSPHRASE="Passphrase API Key OKX"
ENCRYPTION_KEY="Encryption key yang sudah di-generate"
```

### 5. **Install Dependencies**
```bash
npm install
```

### 6. **Jalankan Bot**
```bash
npm start
```

### 7. **Test Bot**
- Kirim `/start` ke bot di Telegram
- Ikuti instruksi untuk setup wallet
- Test fitur deposit, withdrawal, dan cek saldo

## 📱 Penggunaan Bot

### **Command Dasar**
- `/start` - Memulai bot dan membuat wallet

### **Menu Utama**
- **Check Balance** - Cek saldo OKB
- **Deposit** - Dapatkan alamat untuk deposit
- **Withdraw** - Kirim OKB ke alamat lain
- **Export Key** - Export private key dan mnemonic
- **Check Status** - Monitor status transaksi
- **Create New Wallet** - Buat wallet baru
- **Pin Message** - Sematkan pesan penting

### **Flow Withdrawal**
1. Klik "Withdraw"
2. Input jumlah OKB yang ingin ditarik
3. Input alamat tujuan (format 0x...)
4. Bot akan memproses transaksi
5. Gunakan "Check Status" untuk monitor progress

## 🔍 Troubleshooting

### **Error Umum**
- **"Missing environment variable"**: Pastikan semua env var sudah diset
- **"Failed to create account"**: Cek API key OKX dan network
- **"Transaction failed"**: Cek saldo dan gas fee

### **Debug Mode**
Gunakan `check.js` untuk debug transaksi:
```bash
node check.js <accountId> <orderId>
```

## 📊 Monitoring dan Logs

Bot menyediakan logging detail untuk:
- API requests dan responses
- Error handling
- User interactions
- Transaction status updates

## 🔒 Keamanan dan Best Practices

1. **Jangan share private key** dengan siapapun
2. **Backup mnemonic phrase** di tempat yang aman
3. **Gunakan environment variables** untuk credentials
4. **Monitor logs** secara berkala
5. **Test dengan jumlah kecil** sebelum transaksi besar

## 🚨 Disclaimer

- Bot ini untuk tujuan edukasi dan demonstrasi
- OKX tidak bertanggung jawab atas kerugian
- Gunakan dengan risiko sendiri
- Pastikan memahami konsep blockchain dan crypto

## 📞 Support

Jika ada masalah atau fitur yang diinginkan:
- Buat issue di [GitHub Repository](https://github.com/okx/js-wallet-sdk/issues)
- Join [OKX OS Discord Channel](https://discord.com/channels/1260193012223578164/1267467417848643585)

## 🔄 Update dan Maintenance

Bot ini secara berkala diupdate untuk:
- Perbaikan bug dan security patches
- Fitur baru dari OKX API
- Peningkatan performa dan stabilitas
- Kompatibilitas dengan versi Node.js terbaru

---

**Happy Trading! 🚀**