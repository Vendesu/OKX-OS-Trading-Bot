const crypto = require("crypto");
const fetch = require("node-fetch");

// Constants
const API_BASE_URL = "https://www.okx.com";
const CHAIN_ID = "196";

// Environment check
const REQUIRED_ENV = [
    "OKX_API_KEY",
    "OKX_API_SECRET_KEY",
    "OKX_API_PASSPHRASE",
    "OKX_PROJECT_ID",
];

for (const env of REQUIRED_ENV) {
    if (!process.env[env]) {
        console.error(`Error: Missing ${env} environment variable`);
        process.exit(1);
    }
}

function getRequestUrl(path, params = {}) {
    const url = new URL(path, API_BASE_URL);
    Object.entries(params).forEach(([key, value]) =>
        url.searchParams.append(key, value),
    );
    return url.toString();
}

function getHeaders(method, path, params = {}) {
    const timestamp = new Date().toISOString();
    const queryString = new URLSearchParams(params).toString();
    const pathWithQuery = queryString ? `${path}?${queryString}` : path;
    const signString = timestamp + method.toUpperCase() + pathWithQuery;

    const signature = crypto
        .createHmac("sha256", process.env.OKX_API_SECRET_KEY)
        .update(signString)
        .digest("base64");

    return {
        "Content-Type": "application/json",
        "OK-ACCESS-KEY": process.env.OKX_API_KEY,
        "OK-ACCESS-SIGN": signature,
        "OK-ACCESS-TIMESTAMP": timestamp,
        "OK-ACCESS-PASSPHRASE": process.env.OKX_API_PASSPHRASE,
        "OK-ACCESS-PROJECT": process.env.OKX_PROJECT_ID,
    };
}

// Consistent status mapping with index.js
function formatTxStatus(status) {
    const statusMap = {
        0: "Processing",
        1: "Pending",
        2: "Success",
        3: "Failed",
    };
    return statusMap[status] || "Unknown";
}

function formatTransaction(tx) {
    if (!tx) return null;

    return {
        status: formatTxStatus(tx.txStatus),
        orderId: tx.orderId,
        hash: tx.txhash || "Pending",
        blockHeight: tx.blockHeight || "Pending",
        blockTime: tx.blockTime
            ? new Date(parseInt(tx.blockTime)).toLocaleString()
            : "Pending",
        gasUsed: tx.gasUsed || "0",
        gasLimit: tx.gasLimit || "0",
        gasPrice: tx.gasPrice ? `${tx.gasPrice} Gwei` : "Pending",
        fee: tx.feeUsdValue ? `$${tx.feeUsdValue}` : "Pending",
        fromAddr: tx.txDetail?.[0]?.fromAddr || "N/A",
        toAddr: tx.txDetail?.[0]?.toAddr || "N/A",
    };
}

async function checkTransaction(accountId, orderId) {
    const params = {
        accountId,
        orderId,
        chainIndex: CHAIN_ID,
    };

    try {
        const path = "/api/v5/wallet/post-transaction/orders";
        const url = getRequestUrl(path, params);
        const headers = getHeaders("GET", path, params);

        console.log("\nFetching transaction details...");
        const response = await fetch(url, { method: "GET", headers });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }
        
        const data = await response.json();

        if (data.code !== "0") {
            throw new Error(`API Error: ${data.msg || "Unknown error"}`);
        }

        if (!data.data || data.data.length === 0) {
            return {
                status: "Pending",
                orderId: orderId,
                message: "Transaction is being processed",
            };
        }

        const tx = data.data[0];
        return formatTransaction(tx);
    } catch (error) {
        console.error("Error checking transaction:", error);
        throw error;
    }
}

async function main() {
    const args = process.argv.slice(2);
    
    if (args.length !== 2) {
        console.log("Usage: node check.js <accountId> <orderId>");
        console.log("Example: node check.js 12345 67890");
        process.exit(1);
    }

    const [accountId, orderId] = args;

    try {
        console.log(`Checking transaction status for Account ID: ${accountId}, Order ID: ${orderId}`);
        
        const result = await checkTransaction(accountId, orderId);
        
        if (result) {
            console.log("\nTransaction Details:");
            console.log("==================");
            Object.entries(result).forEach(([key, value]) => {
                console.log(`${key}: ${value}`);
            });
        } else {
            console.log("No transaction data found");
        }
    } catch (error) {
        console.error("Failed to check transaction:", error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { checkTransaction, formatTransaction, formatTxStatus };
