import React, { useState } from 'react';
import { UserProfile } from '../types';

interface Props {
  profile: UserProfile;
  onSet: (name: string) => void;
}

const UsernameForm: React.FC<Props> = ({ profile, onSet }) => {
  const [name, setName] = useState(profile.username || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length >= 2) {
      onSet(name.trim());
    }
  };

  return (
    <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 shadow-sm">
      <div className="flex items-center gap-4 mb-6">
        <img
          src={profile.avatar}
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-xl border border-zinc-200 dark:border-zinc-800 object-cover shrink-0"
          alt="Your profile avatar"
        />
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Your Profile
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Choose how Lumina addresses you.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="username-input"
            className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
          >
            Display Name
          </label>
          <div className="relative">
            <input
              id="username-input"
              type="text"
              autoFocus
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-colors"
              placeholder="Enter at least 2 characters"
              required
            />
            <i
              className="fas fa-user absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 text-xs"
              aria-hidden="true"
            ></i>
          </div>
        </div>

        <button
          type="submit"
          disabled={name.trim().length < 2}
          className="w-full min-h-[44px] bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:pointer-events-none active:scale-[0.99] text-white text-sm font-medium px-4 py-3 rounded-xl transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 cursor-pointer"
        >
          Start Conversation
        </button>
      </form>
    </div>
  );
};

export default UsernameForm;
