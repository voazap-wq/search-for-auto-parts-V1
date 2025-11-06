
import React, { useState, useEffect, createContext, useContext } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { UserProfile } from '../types';

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUser(user); // Set user immediately
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const userDocSnap = await getDoc(userDocRef);
          if (userDocSnap.exists()) {
              setUserProfile(userDocSnap.data() as UserProfile);
          } else {
              // Logic to create a new profile
              const usersCollection = collection(db, 'users');
              const adminQuery = query(usersCollection, where("role", "==", "admin"));
              const adminSnapshot = await getDocs(adminQuery);
              const role = adminSnapshot.empty ? 'admin' : 'employee';

              const newUserProfile: UserProfile = {
                  uid: user.uid,
                  email: user.email!,
                  role: role,
                  createdAt: serverTimestamp(),
              };
              await setDoc(userDocRef, newUserProfile);
              setUserProfile(newUserProfile);
          }
        } catch (error) {
          console.error("Error loading user profile:", error);
          setUserProfile(null);
        } finally {
           setLoading(false);
        }
      } else {
        // User is signed out
        setUser(null);
        setUserProfile(null);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const value = { user, userProfile, loading };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
