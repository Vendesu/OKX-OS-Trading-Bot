# 📚 Dokumentasi Teknis Bot Trading XLayer

## 🏗️ Arsitektur Sistem

### **Komponen Utama**
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Telegram Bot  │    │   OKX Web3 SDK  │    │   XLayer Chain  │
│   (Grammy.js)   │◄──►│   (Ethereum)    │◄──►│   (Mainnet)     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   User States   │    │   Crypto Utils  │    │   API Endpoints │
│   (Memory)      │    │   (BIP39, etc)  │    │   (OKX REST)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### **Flow Data**
1. **User Input** → Telegram Bot
2. **Bot Processing** → State Management
3. **API Calls** → OKX Web3 Services
4. **Blockchain** → XLayer Network
5. **Response** → User via Telegram

## 🔐 Keamanan dan Enkripsi

### **Private Key Management**
```javascript
// Generate mnemonic phrase (12 words)
const mnemonic = bip39.generateMnemonic();

// Derive private key from mnemonic
const privateKey = await wallet.getDerivedPrivateKey({
  mnemonic,
  hdPath: await wallet.getDerivedPath({ index: 0 })
});

// Store encrypted in memory
updateUserState(user, {
  privateKey: privateKey,
  mnemonic: mnemonic
});
```

### **API Signature Generation**
```javascript
function getHeaders(method, path, body = "", params = {}) {
  const timestamp = new Date().toISOString();
  let signString = timestamp + method.toUpperCase() + path;
  
  // Add query parameters to signature
  if (Object.keys(params).length > 0) {
    const queryString = new URLSearchParams(params).toString();
    signString += "?" + queryString;
  }
  
  // Add body to signature for POST requests
  if (body && method.toUpperCase() === "POST") {
    signString += body;
  }

  // Generate HMAC-SHA256 signature
  const signature = crypto
    .createHmac("sha256", process.env.OKX_API_SECRET_KEY)
    .update(signString)
    .digest("base64");

  return {
    "OK-ACCESS-SIGN": signature,
    "OK-ACCESS-TIMESTAMP": timestamp,
    // ... other headers
  };
}
```

## 💰 Proses Transaksi

### **1. Withdrawal Flow**
```mermaid
graph TD
    A[User Click Withdraw] --> B[Input Amount]
    B --> C[Input Destination Address]
    C --> D[Get Gas Info from OKX API]
    D --> E[Sign Transaction with Private Key]
    E --> F[Broadcast to Network]
    F --> G[Monitor Status]
    G --> H[Update User]
```

### **2. Transaction Signing Process**
```javascript
// Get transaction parameters from OKX API
const signInfoResponse = await fetch(
  "/api/v5/wallet/pre-transaction/sign-info",
  {
    method: "POST",
    body: JSON.stringify({
      chainIndex: CHAIN_ID,
      fromAddr: userState.address,
      toAddr: destination,
      txAmount: weiAmount.toString()
    })
  }
);

// Extract transaction data
const txData = signInfoData.data[0];
const txParams = {
  to: destination,
  value: weiAmount,
  nonce: parseInt(txData.nonce),
  gasPrice: new BigNumber(txData.gasPrice.normal),
  gasLimit: new BigNumber(txData.gasLimit),
  chainId: parseInt(CHAIN_ID)
};

// Sign transaction
const signedTx = await wallet.signTransaction({
  privateKey: userState.privateKey,
  data: txParams
});
```

### **3. Gas Estimation**
- **Gas Price**: Diambil dari OKX API (dalam Gwei)
- **Gas Limit**: Estimasi dari OKX berdasarkan kompleksitas transaksi
- **Total Fee**: `gasPrice × gasLimit`

## 🗄️ State Management

### **User State Structure**
```javascript
const userStates = {
  [userId]: {
    // Wallet Information
    address: "0x...",
    privateKey: "0x...",
    publicKey: "0x...",
    walletAccount: "account_id",
    mnemonic: "word1 word2 ...",
    
    // Transaction State
    withdrawalRequested: false,
    withdrawalAmount: null,
    lastTxId: "order_id",
    
    // UI State
    messageId: 123,
    lastUpdated: 1640995200000
  }
};
```

### **Auto Cleanup Mechanism**
```javascript
// Cleanup old user states every 10 minutes
setInterval(() => {
  const now = Date.now();
  Object.keys(userStates).forEach(userId => {
    if (userStates[userId].lastUpdated && 
        (now - userStates[userId].lastUpdated) > USER_STATE_TIMEOUT) {
      delete userStates[userId];
    }
  });
}, 10 * 60 * 1000); // 10 minutes
```

## 🔄 API Integration

### **OKX API Endpoints Used**
1. **Wallet Account Creation**
   - `POST /api/v5/wallet/account/create-wallet-account`
   - Membuat wallet account baru di OKX

2. **Balance Check**
   - `POST /api/v5/wallet/asset/token-balances-by-address`
   - Mengecek saldo token OKB

3. **Transaction Signing**
   - `POST /api/v5/wallet/pre-transaction/sign-info`
   - Mendapatkan informasi gas dan nonce

4. **Transaction Broadcasting**
   - `POST /api/v5/wallet/pre-transaction/broadcast-transaction`
   - Mengirim transaksi ke jaringan

5. **Transaction Status**
   - `GET /api/v5/wallet/post-transaction/orders`
   - Memantau status transaksi

### **Error Handling**
```javascript
try {
  const response = await fetch(url, options);
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }
  
  const data = await response.json();
  
  if (data.code !== "0") {
    throw new Error(data.msg || "API Error");
  }
  
  return data;
} catch (error) {
  console.error("API Error:", error);
  throw error;
}
```

## 📊 Logging dan Monitoring

### **Log Levels**
- **INFO**: User actions, successful operations
- **WARN**: Non-critical issues, retries
- **ERROR**: Failed operations, exceptions
- **DEBUG**: Detailed API calls, state changes

### **Log Format**
```javascript
console.log(`User interaction - ID: ${ctx.from.id}, Username: ${ctx.from.username}`);
console.log("API Response:", JSON.stringify(data, null, 2));
console.error("Error in function:", error.message);
```

## 🚀 Performance Optimization

### **Memory Management**
- **State Cleanup**: Otomatis bersihkan state lama
- **Request Caching**: Cache API responses jika memungkinkan
- **Connection Pooling**: Reuse HTTP connections

### **Error Recovery**
- **Retry Logic**: Retry failed API calls
- **Fallback Mechanisms**: Alternative endpoints jika tersedia
- **Graceful Degradation**: Tetap berfungsi meski ada error

## 🔧 Configuration

### **Environment Variables**
```bash
# Telegram Bot
TELEGRAM_BOT_TOKEN="bot_token_here"

# OKX API Credentials
OKX_PROJECT_ID="project_id"
OKX_API_KEY="api_key"
OKX_API_SECRET_KEY="secret_key"
OKX_API_PASSPHRASE="passphrase"

# Security
ENCRYPTION_KEY="32_byte_hex_key"

# Optional
NODE_ENV="production"
LOG_LEVEL="info"
```

### **Network Configuration**
- **Chain ID**: 196 (XLayer Mainnet)
- **RPC Endpoint**: OKX managed
- **Block Time**: ~2 seconds
- **Gas Token**: OKB

## 🧪 Testing

### **Unit Tests**
```bash
# Test individual functions
npm test

# Test with coverage
npm run test:coverage
```

### **Integration Tests**
```bash
# Test API integration
npm run test:integration

# Test bot commands
npm run test:bot
```

### **Manual Testing**
1. Setup test environment
2. Create test wallet
3. Test all bot commands
4. Verify API responses
5. Check error handling

## 📈 Monitoring dan Alerts

### **Health Checks**
- Bot responsiveness
- API endpoint availability
- Memory usage
- Error rates

### **Alerting**
- High error rates
- API timeouts
- Memory leaks
- Bot unresponsiveness

## 🔄 Update dan Maintenance

### **Version Management**
- Semantic versioning
- Changelog documentation
- Breaking changes notification
- Migration guides

### **Backup Strategy**
- Configuration backup
- User state backup (if persistent)
- Log rotation
- Disaster recovery plan

---

**Dokumentasi ini akan terus diupdate sesuai dengan perkembangan bot dan feedback dari pengguna.**