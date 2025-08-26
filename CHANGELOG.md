# 📝 Changelog

Semua perubahan penting pada Bot Trading XLayer akan didokumentasikan dalam file ini.

Format berdasarkan [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
dan proyek ini mengikuti [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2024-12-19

### 🔧 Fixed
- **Status Mapping Inconsistency**: Memperbaiki inkonsistensi mapping status transaksi antara `index.js` dan `check.js`
- **API Signature Generation**: Memperbaiki generasi signature API yang tidak konsisten untuk query parameters
- **Memory Leak**: Menambahkan auto-cleanup untuk user states yang tidak aktif
- **Error Handling**: Meningkatkan error handling dan logging untuk semua fungsi
- **HTTP Response Validation**: Menambahkan validasi `response.ok` untuk semua API calls
- **Private Key Storage**: Memperbaiki penyimpanan private key dan mnemonic phrase

### ✨ Added
- **Auto State Cleanup**: Sistem otomatis membersihkan user states setelah 30 menit tidak aktif
- **Enhanced Logging**: Logging yang lebih detail untuk debugging dan monitoring
- **Mnemonic Backup**: Menampilkan mnemonic phrase saat export key untuk backup
- **Better Error Messages**: Pesan error yang lebih informatif untuk user
- **State Timestamp**: Timestamp untuk setiap update user state

### 🚀 Improved
- **Code Structure**: Restrukturisasi kode untuk maintainability yang lebih baik
- **Function Consistency**: Konsistensi dalam penamaan dan struktur fungsi
- **API Integration**: Integrasi API yang lebih robust dengan proper error handling
- **User Experience**: UX yang lebih baik dengan validasi input dan feedback
- **Security**: Peningkatan keamanan dengan validasi dan sanitasi input

### 📚 Documentation
- **Indonesian README**: README lengkap dalam bahasa Indonesia
- **Technical Documentation**: Dokumentasi teknis detail cara kerja bot
- **Setup Guide**: Panduan setup yang lebih lengkap dan mudah diikuti
- **Troubleshooting**: Panduan troubleshooting untuk masalah umum

## [1.0.0] - 2024-12-18

### 🎉 Initial Release
- **Core Bot Functionality**: Bot trading Telegram dasar dengan integrasi OKX
- **Wallet Management**: Pembuatan dan pengelolaan wallet Ethereum
- **Transaction Support**: Deposit, withdrawal, dan monitoring transaksi
- **Basic Security**: Enkripsi private key dan state management
- **OKX API Integration**: Integrasi dengan OKX Web3 services

---

## 🔄 Migration Guide

### Dari v1.0.0 ke v1.1.0

#### Breaking Changes
- Tidak ada breaking changes

#### New Features
- Auto state cleanup (tidak perlu konfigurasi tambahan)
- Enhanced error handling (otomatis aktif)

#### Configuration Updates
- Tidak ada perubahan konfigurasi yang diperlukan
- Semua environment variables tetap sama

#### Code Updates
- Jika ada custom modifications, pastikan kompatibel dengan struktur baru
- Fungsi utama tetap sama, hanya internal improvements

---

## 🐛 Bug Fixes Detail

### Status Mapping Fix
**Problem**: Status transaksi memiliki mapping yang berbeda antara file utama dan utility
```javascript
// Sebelum (inconsistent)
// index.js: 1=Pending, 2=Success, 3=Failed
// check.js: 0=Processing, 1=Pending, 2=Success, 3=Failed

// Sesudah (consistent)
// Kedua file: 0=Processing, 1=Pending, 2=Success, 3=Failed
```

### API Signature Fix
**Problem**: Signature tidak include query parameters untuk GET requests
```javascript
// Sebelum
const signString = timestamp + method + path + body;

// Sesudah
let signString = timestamp + method + path;
if (Object.keys(params).length > 0) {
  const queryString = new URLSearchParams(params).toString();
  signString += "?" + queryString;
}
if (body && method === "POST") {
  signString += body;
}
```

### Memory Leak Fix
**Problem**: User states tidak dibersihkan, menyebabkan memory leak
```javascript
// Sebelum
const userStates = {};

// Sesudah
setInterval(() => {
  const now = Date.now();
  Object.keys(userStates).forEach(userId => {
    if (userStates[userId].lastUpdated && 
        (now - userStates[userId].lastUpdated) > USER_STATE_TIMEOUT) {
      delete userStates[userId];
    }
  });
}, 10 * 60 * 1000);
```

---

## 🔮 Roadmap

### v1.2.0 (Q1 2025)
- [ ] Persistent storage untuk user states
- [ ] Multi-currency support
- [ ] Advanced trading features
- [ ] Web dashboard

### v1.3.0 (Q2 2025)
- [ ] DeFi integration
- [ ] Smart contract interactions
- [ ] Advanced analytics
- [ ] Mobile app

---

## 📞 Support

Untuk masalah atau pertanyaan:
- Buat issue di GitHub repository
- Join Discord channel OKX OS
- Email support (jika tersedia)

---

**Catatan**: Semua versi sebelum v1.0.0 dianggap sebagai pre-release dan tidak didukung untuk production use.