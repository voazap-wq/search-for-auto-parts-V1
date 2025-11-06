
import React, { useState } from 'react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { UserProfile } from '../types';
import { Spinner } from './icons';

const EmployeesComponent = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        if (password !== confirmPassword) {
            setError('Пароли не совпадают.');
            return;
        }
        setIsLoading(true);
        setError(null);
        setSuccess(null);
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;
            
            const userDocRef = doc(db, 'users', user.uid);
            const newUserProfile: UserProfile = {
                uid: user.uid,
                email: user.email!,
                role: 'employee',
                createdAt: serverTimestamp(),
            };
            await setDoc(userDocRef, newUserProfile);

            setSuccess(`Сотрудник ${email} успешно зарегистрирован.`);
            setEmail('');
            setPassword('');
            setConfirmPassword('');
        } catch (err: any) {
            if (err.code === 'auth/email-already-in-use') {
                setError('Этот email уже используется.');
            } else if (err.code === 'auth/weak-password') {
                setError('Пароль слишком слабый. Используйте не менее 6 символов.');
            } else {
                setError('Ошибка регистрации. Попробуйте снова.');
            }
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
      <div>
        <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-200 mb-6">Управление сотрудниками</h2>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border dark:border-gray-700 max-w-lg mx-auto">
          <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-4">Добавить нового сотрудника</h3>
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Email</label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3 py-2 mt-1 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700"
              />
            </div>
            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Пароль</label>
              <input
                id="reg-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3 py-2 mt-1 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700"
              />
            </div>
            <div>
              <label htmlFor="reg-confirm-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Подтвердите пароль</label>
              <input
                id="reg-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full px-3 py-2 mt-1 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 bg-white dark:bg-gray-700"
              />
            </div>
            {error && <p className="text-sm text-red-600 dark:text-red-400 text-center">{error}</p>}
            {success && <p className="text-sm text-green-600 dark:text-green-400 text-center">{success}</p>}
            <div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-blue-400"
              >
                {isLoading ? <Spinner className="w-5 h-5" /> : 'Зарегистрировать'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
};

export default EmployeesComponent;
