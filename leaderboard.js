'use strict';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCzBDNbMKt1YJ2mGPtQ12KyQOUSBzOQ4YM',
  authDomain: 'my-game-test-b0106.firebaseapp.com',
  projectId: 'my-game-test-b0106',
  storageBucket: 'my-game-test-b0106.firebasestorage.app',
  messagingSenderId: '544993148962',
  appId: '1:544993148962:web:01de76524e27321ac40a7b',
  measurementId: 'G-M1LBWE5NTX',
};

const LEADERBOARD_CONFIG = {
  collection: 'scores',
  topLimit: 10,
  minNameLength: 1,
  maxNameLength: 16,
  maxScore: 600,
  playerNameKey: 'breakout_player_name_v1',
};

function validateScoreEntry(rawName, rawScore, rawWon) {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (name.length < LEADERBOARD_CONFIG.minNameLength || name.length > LEADERBOARD_CONFIG.maxNameLength) {
    return {
      ok: false,
      error: `暱稱需為 ${LEADERBOARD_CONFIG.minNameLength}～${LEADERBOARD_CONFIG.maxNameLength} 個字`,
    };
  }

  const score = Math.trunc(Number(rawScore));
  if (!Number.isFinite(score) || score < 0 || score > LEADERBOARD_CONFIG.maxScore) {
    return { ok: false, error: '分數超出有效範圍' };
  }

  return {
    ok: true,
    entry: {
      name,
      score,
      won: Boolean(rawWon),
    },
  };
}

function formatLeaderboardRows(docs) {
  return docs.slice(0, LEADERBOARD_CONFIG.topLimit).map((doc, idx) => ({
    rank: idx + 1,
    name: typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : '匿名玩家',
    score: Number.isFinite(Number(doc.score)) ? Math.trunc(Number(doc.score)) : 0,
    won: Boolean(doc.won),
  }));
}

function createFirebaseLeaderboard() {
  let db = null;

  function getDb() {
    if (db) return db;
    if (typeof firebase === 'undefined' || !firebase.firestore) {
      throw new Error('Firebase SDK 尚未載入，請確認網路連線');
    }
    if (!firebase.apps || firebase.apps.length === 0) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    db = firebase.firestore();
    return db;
  }

  function loadSavedName() {
    try {
      return localStorage.getItem(LEADERBOARD_CONFIG.playerNameKey) || '';
    } catch {
      return '';
    }
  }

  function saveName(name) {
    try {
      localStorage.setItem(LEADERBOARD_CONFIG.playerNameKey, name);
    } catch {
      // 忽略無痕模式儲存限制
    }
  }

  async function submitScore(rawName, rawScore, rawWon) {
    const check = validateScoreEntry(rawName, rawScore, rawWon);
    if (!check.ok) {
      throw new Error(check.error);
    }

    const firestore = getDb();
    saveName(check.entry.name);

    await firestore.collection(LEADERBOARD_CONFIG.collection).add({
      name: check.entry.name,
      score: check.entry.score,
      won: check.entry.won,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

    return check.entry;
  }

  async function fetchTopScores() {
    const firestore = getDb();
    const snapshot = await firestore
      .collection(LEADERBOARD_CONFIG.collection)
      .orderBy('score', 'desc')
      .limit(LEADERBOARD_CONFIG.topLimit)
      .get();

    const rawDocs = [];
    snapshot.forEach((doc) => rawDocs.push(doc.data()));
    return formatLeaderboardRows(rawDocs);
  }

  return {
    loadSavedName,
    submitScore,
    fetchTopScores,
  };
}

if (typeof window !== 'undefined') {
  window.Leaderboard = createFirebaseLeaderboard();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    LEADERBOARD_CONFIG,
    validateScoreEntry,
    formatLeaderboardRows,
  };
}
