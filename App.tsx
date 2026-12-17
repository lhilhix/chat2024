import React, { useState, useEffect, useCallback } from 'react';
import { AppStep, UserProfile, Message } from './types';
import SecretKeyForm from './components/SecretKeyForm';
import UsernameForm from './components/UsernameForm';
import ChatInterface from './components/ChatInterface';
import { generateGeometricAvatar } from './utils/avatar';

const App: React.FC = () => {
  const [step, setStep] = useState<AppStep>(AppStep.SECRET_KEY);
  const [profile, setProfile] = useState<UserProfile>(() => {
    const saved = localStorage.getItem('lumina_profile');
    if (saved) {
      const parsed = JSON.parse(saved);
      const avatar =
        !parsed.avatar || String(parsed.avatar).includes('picsum.photos')
          ? generateGeometricAvatar(parsed.username || Date.now())
          : parsed.avatar;
      return {
        username: parsed.username || '',
        avatar,
        isAuth: Boolean(parsed.isAuth),
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        preferredModel: parsed.preferredModel || 'gemini-4-hydrogen',
      };
    }
    return {
      username: '',
      avatar: generateGeometricAvatar(),
      isAuth: false,
      theme: 'dark',
      preferredModel: 'gemini-4-hydrogen',
    };
  });

  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('lumina_messages');
    return saved
      ? JSON.parse(saved).map((m: any) => ({
          ...m,
          timestamp: new Date(m.timestamp),
        }))
      : [];
  });

  useEffect(() => {
    localStorage.setItem('lumina_profile', JSON.stringify(profile));
    if (profile.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [profile]);

  useEffect(() => {
    localStorage.setItem('lumina_messages', JSON.stringify(messages));
  }, [messages]);

  const handleAuthSuccess = useCallback(() => {
    setProfile((prev) => ({ ...prev, isAuth: true }));
    setStep(AppStep.USERNAME);
  }, []);

  const handleUsernameSet = useCallback((name: string) => {
    setProfile((prev) => ({ ...prev, username: name }));
    setStep(AppStep.CHAT);
  }, []);

  const toggleTheme = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      theme: prev.theme === 'light' ? 'dark' : 'light',
    }));
  }, []);

  const handleUpdateProfile = useCallback((updated: Partial<UserProfile>) => {
    setProfile((prev) => ({ ...prev, ...updated }));
  }, []);

  const handleResetSession = useCallback(() => {
    setProfile((prev) => ({ ...prev, isAuth: false, username: '' }));
    setStep(AppStep.SECRET_KEY);
  }, []);

  const clearChat = useCallback(() => {
    setMessages([]);
    localStorage.removeItem('lumina_messages');
  }, []);

  return (
    <div className="relative h-screen w-screen flex flex-col items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 transition-colors duration-200 overflow-hidden">
      {/* Subtle architectural top radial light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.08),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.12),transparent_70%)]"
      />

      <main className="relative z-10 w-full h-full flex items-center justify-center px-0 md:px-4">
        {step === AppStep.SECRET_KEY && (
          <div className="px-4 w-full flex justify-center">
            <SecretKeyForm onSuccess={handleAuthSuccess} />
          </div>
        )}

        {step === AppStep.USERNAME && (
          <div className="px-4 w-full flex justify-center">
            <UsernameForm profile={profile} onSet={handleUsernameSet} />
          </div>
        )}

        {step === AppStep.CHAT && (
          <ChatInterface
            profile={profile}
            messages={messages}
            setMessages={setMessages}
            toggleTheme={toggleTheme}
            clearChat={clearChat}
            onUpdateProfile={handleUpdateProfile}
            onResetSession={handleResetSession}
          />
        )}
      </main>
    </div>
  );
};

export default App;
