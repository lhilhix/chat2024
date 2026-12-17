import React, { useState } from 'react';
import { UserProfile } from '../types';

interface Props {
  profile: UserProfile;
  onUpdateProfile: (updated: Partial<UserProfile>) => void;
  onClose: () => void;
  onResetSession: () => void;
}

const SettingsModal: React.FC<Props> = ({ profile, onUpdateProfile, onClose, onResetSession }) => {
  const [username, setUsername] = useState(profile.username);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [preferredModel, setPreferredModel] = useState(profile.preferredModel || 'gemini-4-hydrogen');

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
    setAvatar(`https://picsum.photos/seed/${Math.random()}/100/100`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md animate-in fade-in duration-300 p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-8 shadow-2xl relative animate-in zoom-in-95 duration-300 max-h-[90vh] overflow-y-auto custom-scrollbar">
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-rose-500 flex items-center justify-center transition-all"
        >
          <i className="fas fa-times"></i>
        </button>

        <div className="flex items-center gap-4 mb-6">
          <div className="w-12 h-12 bg-blue-500/10 dark:bg-blue-600/20 text-blue-500 rounded-2xl flex items-center justify-center text-xl">
            <i className="fas fa-sliders"></i>
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Model & Profile Settings</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Configure AI model selection and user preferences</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <div className="flex items-center gap-6 p-4 bg-slate-50 dark:bg-slate-950/50 rounded-2xl border border-slate-200 dark:border-slate-800">
            <img src={avatar} alt="Avatar preview" className="w-16 h-16 rounded-2xl object-cover ring-2 ring-blue-500/30" />
            <div className="flex-1">
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">Avatar</label>
              <button 
                type="button" 
                onClick={randomizeAvatar}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold transition-all flex items-center gap-2"
              >
                <i className="fas fa-shuffle"></i> Randomize Avatar
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">Username / Handle</label>
            <input 
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-2xl px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm font-medium"
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block mb-2">Default Gemini Model</label>
            <select
              value={preferredModel}
              onChange={(e) => setPreferredModel(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-2xl px-4 py-3 focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm font-medium"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Recommended)</option>
              <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash Lite (Fast & Efficient)</option>
              <option value="gemini-4-neon">Gemini 4 Neon (Advanced Reasoning & Coding)</option>
              <option value="gemini-4-carbon">Gemini 4 Carbon (Deep Reasoning & Analysis)</option>
            </select>
          </div>

          <div className="p-4 bg-blue-500/5 dark:bg-blue-950/20 rounded-2xl border border-blue-500/20 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">
              <i className="fas fa-key"></i> API Key & Secrets Configuration
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Your Gemini API key is securely managed via server-side environment variables. You can view or update your attached API key anytime in the <span className="font-bold text-blue-500">Settings &gt; Secrets</span> panel.
            </p>
          </div>

          <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
            <button 
              type="button"
              onClick={() => {
                if (window.confirm("Are you sure you want to lock the terminal and reset session?")) {
                  onResetSession();
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white text-xs font-bold transition-all"
            >
              Lock Terminal
            </button>
            <div className="flex gap-2">
              <button 
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold transition-all"
              >
                Cancel
              </button>
              <button 
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-lg shadow-blue-500/25 transition-all"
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
