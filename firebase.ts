// Import the functions you need from the SDKs you need
import firebase from "firebase/compat/app";
import "firebase/compat/auth";
import "firebase/compat/firestore";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";
import { getAuth } from "firebase/auth";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBqH3a6kf2K1x2P-yXJZyg1hVAVUk5rHnA",
  authDomain: "zap678678.firebaseapp.com",
  projectId: "zap678678",
  storageBucket: "zap678678.firebasestorage.app",
  messagingSenderId: "367455315265",
  appId: "1:367455315265:web:2db70e4df488b3ea79adc0"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);

// Get a Firestore instance
export const db = getFirestore(app);

// Enable offline persistence to make the app more resilient to network issues.
enableIndexedDbPersistence(db)
  .catch((err) => {
    if (err.code == 'failed-precondition') {
      // This can happen if multiple tabs are open.
      console.warn("Firestore persistence failed: Multiple tabs open, persistence can only be enabled in one tab at a time.");
    } else if (err.code == 'unimplemented') {
      // The current browser does not support all of the features required to enable persistence.
      console.warn("Firestore persistence failed: Browser does not support required features.");
    }
  });


// Get an Auth instance
export const auth = getAuth(app);
