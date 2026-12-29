// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Data: 2026-04-28T09:00:12.024Z
// Orice copiere, modificare sau distribuție neautorizată este interzisă.
// =====================================================================

'use strict';

// Quantum-Resistant Blockchain as a Service (QR-BaaS) Module
// Local private ledger simulator with deterministic SHA3-256 block chaining,
// optional real hybrid Ed25519 + ML-DSA-65 transaction signing (via
// hybrid-pq-attest.js), and full chain integrity verification (verifyChain).

const crypto = require('crypto');
const hybridPqAttest = require('../lib/hybrid-pq-attest');
const cryptoAgility = require('./innovations-50y/crypto-agility');

const CONSENSUS_TYPES = ['PoA', 'PoS', 'PBFT', 'Raft', 'Tendermint'];
const TX_DOMAIN = 'zeusai.pro/qr-baas-tx';

function canonicalHash(data) {
  const str = typeof data === 'string' ? data : hybridPqAttest.stableStringify(data);
  return crypto.createHash('sha3-256').update(str, 'utf8').digest('hex');
}

function estimateGas(payload) {
  const bytes = Buffer.byteLength(typeof payload === 'string' ? payload : JSON.stringify(payload || ''), 'utf8');
  return 21000 + bytes * 68;
}

class Block {
  constructor({ index, previousHash, transactions, validator, nonce }) {
    this.index = index;
    this.timestamp = new Date().toISOString();
    this.transactions = transactions;
    this.previousHash = previousHash;
    this.validator = validator;
    this.nonce = Number.isInteger(nonce) ? nonce : crypto.randomBytes(4).readUInt32BE(0);
    this.hash = this._calculateHash();
  }

  _calculateHash() {
    return canonicalHash({
      index: this.index,
      timestamp: this.timestamp,
      transactions: this.transactions,
      previousHash: this.previousHash,
      validator: this.validator,
      nonce: this.nonce,
    });
  }
}

class PrivateBlockchain {
  constructor({ name, nodes, consensus, signerKeys = null }) {
    this.id = 'QR-' + crypto.randomBytes(8).toString('hex').toUpperCase();
    this.name = name;
    this.nodes = nodes;
    this.consensus = consensus;
    this.status = 'demo';
    this.signerKeys = signerKeys || null;
    this.pqc = Boolean(
      this.signerKeys &&
      this.signerKeys.mlDsa65 &&
      cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65)
    );
    this.chain = [];
    this.pendingTransactions = [];
    this.contracts = new Map();
    this.endpoint = null;
    this.rpcEndpoint = null;
    this.createdAt = new Date().toISOString();
    this.note = this.pqc
      ? 'Local demo ledger — real Ed25519+ML-DSA-65 tx signatures enabled; no public RPC endpoint'
      : 'Local demo ledger — SHA3-256 chaining only (not post-quantum without hybrid signerKeys); no public RPC endpoint';

    // Genesis block
    this.chain.push(new Block({
      index: 0,
      previousHash: '0'.repeat(64),
      transactions: [{ type: 'genesis', data: `Genesis block for ${name}` }],
      validator: 'system',
      nonce: 0,
    }));
  }

  addTransaction(tx, opts = {}) {
    const txId = 'TX-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    const timestamp = new Date().toISOString();
    const keys = opts.signerKeys || this.signerKeys;
    const baseTx = {
      id: txId,
      ...tx,
      status: 'pending',
      timestamp,
    };

    let attestation = null;
    let signatureScheme = 'sha3-256-unsigned-demo';
    let quantumSignature = canonicalHash(baseTx);
    let txPqc = false;

    if (keys && keys.ed25519 && keys.ed25519.privateKey) {
      const hasPq = Boolean(keys.mlDsa65 && keys.mlDsa65.privateKey && cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65));
      attestation = hybridPqAttest.signHybrid(baseTx, {
        ed25519PrivateKey: keys.ed25519.privateKey,
        ed25519PublicKey: keys.ed25519.publicKey,
        mlDsaPrivateKey: hasPq ? keys.mlDsa65.privateKey : null,
        mlDsaPublicKey: hasPq ? keys.mlDsa65.publicKey : null,
        domain: TX_DOMAIN,
        purpose: 'ledger-tx',
        issuedAt: timestamp,
        requireBoth: hasPq,
        includePublicKeys: true,
      });
      signatureScheme = attestation.mode;
      quantumSignature = attestation.transcriptHash;
      txPqc = Boolean(attestation.signatures && attestation.signatures.mlDsa65);
    }

    const transaction = {
      ...baseTx,
      signatureScheme,
      pqc: txPqc,
      quantumSignature,
      ...(attestation ? { attestation } : {}),
    };
    this.pendingTransactions.push(transaction);
    return transaction;
  }

  mine(validator = 'validator-1') {
    if (this.pendingTransactions.length === 0) return null;
    const lastBlock = this.chain[this.chain.length - 1];
    const block = new Block({
      index: this.chain.length,
      previousHash: lastBlock.hash,
      transactions: [...this.pendingTransactions],
      validator,
    });
    this.chain.push(block);
    this.pendingTransactions = [];
    return block;
  }

  deployContract({ name, bytecode, abi, deployer }) {
    const contractAddress = '0xQR' + crypto.randomBytes(19).toString('hex');
    const code = bytecode || '0x' + crypto.randomBytes(32).toString('hex');
    const contract = {
      address: contractAddress,
      name,
      bytecode: code,
      abi: abi || [],
      deployer,
      deployedAt: new Date().toISOString(),
      status: 'deployed',
      gasUsed: estimateGas(code),
      txHash: canonicalHash({ contractAddress, name, deployer, code }),
    };
    this.contracts.set(contractAddress, contract);

    // Record deployment tx
    this.addTransaction({ type: 'contract_deploy', contractAddress, deployer, name });
    this.mine(deployer);

    return contract;
  }

  verifyChain(opts = {}) {
    if (!Array.isArray(this.chain) || this.chain.length === 0) {
      return { ok: false, reason: 'empty_chain', blockHeight: 0, verifiedBlocks: 0, verifiedTxs: 0 };
    }
    let verifiedTxs = 0;
    for (let i = 0; i < this.chain.length; i += 1) {
      const block = this.chain[i];
      if (block.index !== i) {
        return { ok: false, reason: 'index_mismatch', blockIndex: i, verifiedBlocks: i, verifiedTxs };
      }
      if (i === 0) {
        if (block.previousHash !== '0'.repeat(64)) {
          return { ok: false, reason: 'genesis_prev_hash_invalid', blockIndex: 0, verifiedBlocks: 0, verifiedTxs };
        }
      } else if (block.previousHash !== this.chain[i - 1].hash) {
        return { ok: false, reason: 'previous_hash_mismatch', blockIndex: i, verifiedBlocks: i, verifiedTxs };
      }
      const recomputed = canonicalHash({
        index: block.index,
        timestamp: block.timestamp,
        transactions: block.transactions,
        previousHash: block.previousHash,
        validator: block.validator,
        nonce: block.nonce,
      });
      if (recomputed !== block.hash) {
        return { ok: false, reason: 'block_hash_mismatch', blockIndex: i, verifiedBlocks: i, verifiedTxs };
      }

      if (opts.verifySignatures !== false && Array.isArray(block.transactions)) {
        for (const tx of block.transactions) {
          if (tx && tx.attestation) {
            const trustedPub = (opts.trustedPublicKeys)
              || (this.signerKeys && {
                ed25519: this.signerKeys.ed25519.publicKey,
                mlDsa65: this.signerKeys.mlDsa65 ? this.signerKeys.mlDsa65.publicKey : null,
              })
              || (tx.attestation.publicKeys || {});
            const requireBoth = Boolean(tx.pqc);
            const sigRes = hybridPqAttest.verifyHybrid(tx.attestation, {
              ed25519PublicKey: trustedPub.ed25519,
              mlDsaPublicKey: trustedPub.mlDsa65,
              expectedDomain: TX_DOMAIN,
              requireBoth,
              trustEmbeddedKeys: opts.trustEmbeddedKeys === true,
            });
            if (!sigRes.ok) {
              return { ok: false, reason: 'tx_signature_invalid', blockIndex: i, txId: tx.id, detail: sigRes, verifiedBlocks: i, verifiedTxs };
            }
          }
          verifiedTxs += 1;
        }
      }
    }
    return {
      ok: true,
      chainId: this.id,
      blockHeight: this.chain.length,
      verifiedBlocks: this.chain.length,
      verifiedTxs,
      pqc: this.pqc,
    };
  }

  getStats() {
    return {
      id: this.id,
      name: this.name,
      status: this.status,
      pqc: this.pqc,
      consensus: this.consensus,
      nodes: this.nodes,
      blockHeight: this.chain.length,
      pendingTxCount: this.pendingTransactions.length,
      contractCount: this.contracts.size,
      endpoint: this.endpoint,
      rpcEndpoint: this.rpcEndpoint,
      lastBlock: this.chain[this.chain.length - 1],
    };
  }
}

const chains = new Map();

class QuantumResistantBaaS {
  createChain({ name, nodes = 4, consensus = 'PoA', signerKeys = null }) {
    if (!CONSENSUS_TYPES.includes(consensus)) {
      throw new Error(`Consensus ${consensus} not supported. Available: ${CONSENSUS_TYPES.join(', ')}`);
    }
    if (!name || typeof name !== 'string') throw new Error('Chain name is required');
    if (nodes < 1 || nodes > 100) throw new Error('Nodes must be between 1 and 100');

    const chain = new PrivateBlockchain({ name, nodes, consensus, signerKeys });
    chains.set(chain.id, chain);
    return {
      id: chain.id,
      name: chain.name,
      status: chain.status,
      pqc: chain.pqc,
      nodes: chain.nodes,
      consensus: chain.consensus,
      endpoint: chain.endpoint,
      rpcEndpoint: chain.rpcEndpoint,
      createdAt: chain.createdAt,
      genesisBlock: chain.chain[0],
    };
  }

  /** Module health for IAK/mesh — never throws when id is omitted. */
  getStatus(id) {
    if (id == null || id === '') {
      const list = this.listChains();
      const pqAvailable = cryptoAgility.isAvailable(cryptoAgility.ALG.ML_DSA_65);
      return {
        ok: true,
        module: 'quantumResistantBaaS',
        name: 'Quantum Resistant BaaS',
        running: true,
        chainCount: list.length,
        chains: list.slice(0, 20),
        supportedConsensus: CONSENSUS_TYPES,
        pqSigningAvailable: pqAvailable,
        honesty: { privateChainSimulator: true, quantumHardware: false },
        timestamp: new Date().toISOString(),
      };
    }
    const chain = chains.get(id);
    if (!chain) throw new Error(`Blockchain ${id} not found`);
    return chain.getStats();
  }

  getChainStatus(id) {
    return this.getStatus(id);
  }

  deployContract(chainId, contractParams) {
    const chain = chains.get(chainId);
    if (!chain) throw new Error(`Blockchain ${chainId} not found`);
    return chain.deployContract(contractParams);
  }

  addTransaction(chainId, tx, opts) {
    const chain = chains.get(chainId);
    if (!chain) throw new Error(`Blockchain ${chainId} not found`);
    const transaction = chain.addTransaction(tx, opts);
    chain.mine();
    return transaction;
  }

  verifyChain(chainId, opts) {
    const chain = chains.get(chainId);
    if (!chain) throw new Error(`Blockchain ${chainId} not found`);
    return chain.verifyChain(opts);
  }

  listChains() {
    return Array.from(chains.values()).map((c) => c.getStats());
  }

  getSupportedConsensus() {
    return CONSENSUS_TYPES;
  }
}

module.exports = new QuantumResistantBaaS();
