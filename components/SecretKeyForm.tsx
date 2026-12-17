import React, { useState } from 'react';

interface Props {
  onSuccess: () => void;
}

const SecretKeyForm: React.FC<Props> = ({ onSuccess }) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (key === 'chat2024') {
      onSuccess();
    } else {
      setError(true);
      setKey('');
    }
  };

  return (
    <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-8 shadow-sm">
      <div className="space-y-2 mb-7">
        <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/70 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-5">
          <i className="fas fa-shield-halved text-lg" aria-hidden="true"></i>
        </div>
        <h2 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Workspace Access
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 leading-relaxed">
          Enter your access key to open the Lumina AI workspace.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="access-key-input"
            className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
          >
            Access Key
          </label>
          <div className="relative">
            <input
              id="access-key-input"
              type="password"
              value={key}
              onChange={(e) => {
                setKey(e.target.value);
                setError(false);
              }}
              className="w-full bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:border-indigo-500 transition-colors"
              placeholder="Enter access key"
              required
              autoFocus
            />
            <i
              className="fas fa-key absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 text-xs"
              aria-hidden="true"
            ></i>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-2"
          >
            <i className="fas fa-circle-exclamation" aria-hidden="true"></i>
            Invalid access key. Please check and try again.
          </p>
        )}

        <button
          type="submit"
          className="w-full min-h-[44px] bg-indigo-600 hover:bg-indigo-500 active:scale-[0.99] text-white text-sm font-medium px-4 py-3 rounded-xl transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>Continue</span>
          <i className="fas fa-arrow-right text-xs" aria-hidden="true"></i>
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span>Default workspace key</span>
        <code className="font-mono text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-md">
          chat2024
        </code>
      </div>
    </div>
  );
};

export default SecretKeyForm;
