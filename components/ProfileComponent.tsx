
import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { signInWithEmailAndPassword, updatePassword } from 'firebase/auth';
import { auth } from '../firebase';
import { Spinner } from './icons';

const ProfileComponent = () => {
    const { user, userProfile } = useAuth();
    const [oldPassword, setOldPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) {
            setError('Вы не авторизованы.');
            return;
        }
        if (newPassword !== confirmNewPassword) {
            setError('Новые пароли не совпадают.');
            return;
        }
        if (newPassword.length < 6) {
            setError('Новый пароль должен быть не менее 6 символов.');
            return;
        }

        setIsLoading(true);
        setError(null);
        setSuccess(null);

        try {
            await signInWithEmailAndPassword(auth, user.email!, oldPassword);
            await updatePassword(user, newPassword);
            setSuccess('Пароль успешно изменен.');
            setOldPassword('');
            setNewPassword('');
            setConfirmNewPassword('');
        } catch (err: any) {
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
                setError('Неверный старый пароль.');
            } else {
                setError('Произошла ошибка при смене пароля.');
                console.error(err);
            }
        } finally {
            setIsLoading(false);
        }
    };

    if (!userProfile) {
        return <div className="p-8 flex justify-center"><Spinner className="w-10 h-10" /></div>;
    }

    return (
        <div>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-gray-200 mb-6">Мой профиль</h2>
            <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border dark:border-gray-700 max-w-lg mx-auto">
                <div className="space-y-4">
                    <div>
                        <h4 className="text-sm font-medium text-gray-500 dark:text-gray-400">Email</h4>
                        <p className="text-gray-800 dark:text-gray-200">{userProfile.email}</p>
                    </div>
                     <div>
                        <h4 className="text-sm font-medium text-gray-500 dark:text-gray-400">Роль</h4>
                        <p className="text-gray-800 dark:text-gray-200 capitalize">{userProfile.role}</p>
                    </div>
                     <div>
                        <h4 className="text-sm font-medium text-gray-500 dark:text-gray-400">Дата регистрации</h4>
                        <p className="text-gray-800 dark:text-gray-200">{userProfile.createdAt?.toDate().toLocaleDateString('ru-RU')}</p>
                    </div>
                </div>

                <div className="border-t dark:border-gray-700 my-6"></div>

                <h3 className="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-4">Смена пароля</h3>
                <form onSubmit={handleChangePassword} className="space-y-4">
                     <div>
                        <label htmlFor="old-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Старый пароль</label>
                        <input
                            id="old-password"
                            type="password"
                            value={oldPassword}
                            onChange={(e) => setOldPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 mt-1 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-white dark:bg-gray-700"
                        />
                    </div>
                    <div>
                        <label htmlFor="new-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Новый пароль</label>
                        <input
                            id="new-password"
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 mt-1 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-white dark:bg-gray-700"
                        />
                    </div>
                    <div>
                        <label htmlFor="confirm-new-password" className="block text-sm font-medium text-gray-700 dark:text-gray-300">Подтвердите новый пароль</label>
                        <input
                            id="confirm-new-password"
                            type="password"
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            required
                            className="w-full px-3 py-2 mt-1 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-white dark:bg-gray-700"
                        />
                    </div>
                    {error && <p className="text-sm text-red-600 dark:text-red-400 text-center">{error}</p>}
                    {success && <p className="text-sm text-green-600 dark:text-green-400 text-center">{success}</p>}
                    <div>
                        <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full flex justify-center py-2 px-4 border rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400"
                        >
                            {isLoading ? <Spinner className="w-5 h-5" /> : 'Сменить пароль'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ProfileComponent;
