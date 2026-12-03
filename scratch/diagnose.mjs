import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, getDocs, doc, setDoc } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyAZRXG2kmsfONqnhm4HgqTnR_1ITqqdLtM",
  authDomain: "vault-e065b.firebaseapp.com",
  projectId: "vault-e065b",
  storageBucket: "vault-e065b.firebasestorage.app",
  messagingSenderId: "1022159953337",
  appId: "1:1022159953337:web:8af32eb3ef2105bc7f2a68",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

console.log('Testing Firestore connectivity...');
try {
  const colRef = collection(db, 'test_connectivity');
  const snap = await getDocs(colRef);
  console.log('Public collection read result:', snap.docs.length, 'docs');
} catch (err) {
  console.log('Public read failed (expected with strict rules):', err.code, err.message);
}
