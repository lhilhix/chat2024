import React, { useState } from 'react';
import { UserProfile } from '../types';
import { generateGeometricAvatar } from '../utils/avatar';

interface Props {
  profile: UserProfile;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
  onClose: () => void;
  onResetSession: () => void;
}

const MODEL_OPTIONS = [
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    subtitle: 'Balanced speed & reasoning',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    subtitle: 'Low-latency everyday tasks',
  },
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    subtitle: 'Complex coding & math',
  },
  {
    id: 'gemini-4-carbon',
    name: 'Gemini 4 Carbon',
    subtitle: 'Deep architectural analysis',
  },
];

const SettingsModal: React.FC<Props> = ({
  profile,
  onUpdateProfile,
  onClose,
  onResetSession,
}) => {
  const [username, setUsername] = useState(profile.username);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [preferredModel, setPreferredModel] = useState(
    profile.preferredModel || 'gemini-4-hydrogen'
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      username: username.trim() || profile.username,
      avatar: avatar.trim() || profile.avatar,
      preferredModel,
    });
    onClose();
  };

  const randomizeAvatar = () => {
    setAvatar(generateGeometricAvatar(Date.now() + Math.random()));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-xl relative max-h-[90vh] overflow-y-auto custom-scrollbar">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h2
              id="settings-modal-title"
              className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50"
            >
              Settings
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
              Manage your profile, default Gemini model, and workspace preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <i className="fas fa-times text-sm" aria-hidden="true"></i>
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-6 mt-6">
          {/* Profile row */}
          <div className="flex items-center gap-4">
            <img
              src={avatar}
              referrerPolicy="no-referrer"
              alt="Avatar preview"
              className="w-14 h-14 rounded-xl object-cover border border-zinc-200 dark:border-zinc-800 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <label
                htmlFor="settings-username"
                className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
              >
                Display Name
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="settings-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="flex-1 min-w-0 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-colors"
                  required
                />
                <button
                  type="button"
                  onClick={randomizeAvatar}
                  className="min-h-[40px] px-3.5 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5"
                >
                  <i className="fas fa-shuffle" aria-hidden="true"></i>
                  <span>New Avatar</span>
                </button>
              </div>
            </div>
          </div>

          {/* Model selection */}
          <div>
            <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
              Default Gemini Model
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {MODEL_OPTIONS.map((model) => {
                const isSelected = preferredModel === model.id;
                return (
                  <button
                    key={model.id}
                    type="button"
                    onClick={() => setPreferredModel(model.id)}
                    className={`text-left p-3.5 rounded-xl border transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isSelected
                        ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-500 text-zinc-900 dark:text-zinc-50'
                        : 'bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">{model.name}</span>
                      {isSelected && (
                        <i
                          className="fas fa-check text-xs text-indigo-600 dark:text-indigo-400 shrink-0"
                          aria-hidden="true"
                        ></i>
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      {model.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* API Key & Secrets notice */}
          <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
            <div className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1">
              API Key &amp; Secrets
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
              Gemini API requests are routed securely through the server. Manage your attached{' '}
              <code className="font-mono text-zinc-700 dark:text-zinc-300">GEMINI_API_KEY</code>{' '}
              in the platform&apos;s <span className="font-medium text-zinc-800 dark:text-zinc-200">Settings &gt; Secrets</span> panel.
            </p>
          </div>

          {/* Footer actions */}
          <div className="flex items-center justify-between pt-4 border-t border-zinc-100 dark:border-zinc-800 gap-3">
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    'Are you sure you want to lock the workspace and reset your session?'
                  )
                ) {
                  onResetSession();
                }
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lock Workspace
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SettingsModal;
