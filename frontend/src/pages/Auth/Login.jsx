import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Mail, Lock, ShieldAlert, User, Briefcase } from 'lucide-react';

const ROLE_OPTIONS = [
  { value: 'Restaurant', label: 'Restaurant' },
  { value: 'NGO', label: 'NGO' },
  { value: 'Volunteer', label: 'Volunteer' },
];

const normalizeRole = (roleParam) => {
  const match = ROLE_OPTIONS.find(
    (opt) => opt.value.toLowerCase() === (roleParam || '').toLowerCase()
  );
  return match ? match.value : 'Restaurant';
};

const Login = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, register } = useAuth();

  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState(() => normalizeRole(searchParams.get('role')));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [suggestRegister, setSuggestRegister] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleShortcut = (shortcutRole) => {
    setIsRegister(false);
    setSuggestRegister(false);
    if (shortcutRole === 'admin') {
      setEmail('admin@gmail.com');
      setPassword('Admin@123');
    } else {
      setPassword('Password@123');
      if (shortcutRole === 'restaurant') setEmail('demo.restaurant@example.com');
      else if (shortcutRole === 'ngo') setEmail('demo.ngo@example.com');
      else if (shortcutRole === 'volunteer') setEmail('demo.volunteer@example.com');
      setRole(normalizeRole(shortcutRole));
    }
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password || (isRegister && !name.trim())) {
      setError(
        isRegister
          ? 'Name, Email, and Password are required.'
          : 'Email and Password are required.'
      );
      return;
    }
    setLoading(true);
    setError(null);
    setSuggestRegister(false);
    try {
      if (isRegister) {
        await register(name.trim(), email.trim(), password, role);
      } else {
        await login(email.trim(), password);
      }
      navigate('/dashboard');
    } catch (err) {
      console.error(err);
      const detail = err.response?.data?.detail;
      setError(
        detail ||
          (isRegister
            ? 'Unable to create account. Please try again.'
            : 'Invalid email or password. Please try again.')
      );
      if (!isRegister && err.response?.status === 401) {
        setSuggestRegister(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-white p-10 rounded-[32px] border border-slate-100 shadow-xl text-center">
      <Link to="/" className="inline-flex justify-center items-center gap-3 mb-6 hover:opacity-80 transition-opacity">
        <div className="w-8 h-8 bg-slate-950 rounded-lg flex items-center justify-center">
          <div className="w-4 h-4 border-2 border-white rounded-full animate-pulse" />
        </div>
        <span className="text-lg font-bold text-slate-900">EcoLink AI</span>
      </Link>
      <h2 className="text-2xl font-bold text-slate-900 mb-1">
        {isRegister ? 'Create Account' : 'Welcome Back'}
      </h2>
      <p className="text-xs text-slate-400 mb-6">
        {isRegister
          ? 'Register a new account for your role and sign in immediately.'
          : 'Sign in with credentials or select a demo role shortcut below.'}
      </p>

      <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl mb-6">
        <button
          type="button"
          onClick={() => {
            setIsRegister(false);
            setError(null);
            setSuggestRegister(false);
          }}
          className={`py-2 text-xs font-bold rounded-lg transition-all ${
            !isRegister ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setIsRegister(true);
            setError(null);
            setSuggestRegister(false);
          }}
          className={`py-2 text-xs font-bold rounded-lg transition-all ${
            isRegister ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Register
        </button>
      </div>
      
      {error && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-semibold flex flex-col gap-2 text-left font-sans">
          <div className="flex items-center gap-2">
            <ShieldAlert size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
          {suggestRegister && (
            <button
              type="button"
              onClick={() => {
                setIsRegister(true);
                setError(null);
                setSuggestRegister(false);
              }}
              className="text-left text-slate-900 underline underline-offset-2 font-bold hover:text-rose-700"
            >
              Account not present? Register with this email →
            </button>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 text-left">
        {isRegister && (
          <>
            <div>
              <label htmlFor="name" className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Full Name / Organization</label>
              <div className="relative">
                <input
                  id="name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Spice Garden Hubballi"
                  required
                  className="w-full bg-slate-50 border-none rounded-xl py-3 pl-10 pr-4 text-sm font-medium focus:ring-2 focus:ring-slate-950/10"
                />
                <User size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
              </div>
            </div>

            <div>
              <label htmlFor="role" className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Select Role</label>
              <div className="relative">
                <select
                  id="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full bg-slate-50 border-none rounded-xl py-3 pl-10 pr-4 text-sm font-medium focus:ring-2 focus:ring-slate-950/10"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Briefcase size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
              </div>
            </div>
          </>
        )}

        <div>
          <label htmlFor="email" className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Email Address</label>
          <div className="relative">
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo.restaurant@example.com"
              required
              className="w-full bg-slate-50 border-none rounded-xl py-3 pl-10 pr-4 text-sm font-medium focus:ring-2 focus:ring-slate-950/10"
            />
            <Mail size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 block">Password</label>
          <div className="relative">
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={isRegister ? 6 : undefined}
              className="w-full bg-slate-50 border-none rounded-xl py-3 pl-10 pr-4 text-sm font-medium focus:ring-2 focus:ring-slate-950/10"
            />
            <Lock size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
          </div>
        </div>

        {!isRegister && (
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 my-4 select-none">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" className="rounded text-slate-950 focus:ring-slate-950 border-slate-200" />
              <span>Remember Me</span>
            </label>
            <button type="button" className="hover:text-slate-950 transition-colors hover:underline">Forgot Password?</button>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-4 bg-slate-950 hover:bg-slate-800 text-white rounded-xl font-bold transition-all text-sm shadow-lg shadow-slate-950/10 disabled:opacity-50"
        >
          {loading
            ? (isRegister ? 'Creating Account...' : 'Signing In...')
            : (isRegister ? 'Register & Sign In' : 'Sign In')}
        </button>
      </form>

      <div className="relative flex py-5 items-center">
        <div className="flex-grow border-t border-slate-100"></div>
        <span className="flex-shrink mx-4 text-[9px] font-bold text-slate-400 uppercase tracking-widest">Demo Shortcuts</span>
        <div className="flex-grow border-t border-slate-100"></div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button onClick={() => handleShortcut('restaurant')} className="py-2.5 bg-orange-50 hover:bg-orange-100 text-orange-600 text-xs rounded-xl font-semibold transition-colors">
          Restaurant
        </button>
        <button onClick={() => handleShortcut('ngo')} className="py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs rounded-xl font-semibold transition-colors">
          NGO
        </button>
        <button onClick={() => handleShortcut('volunteer')} className="py-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 text-xs rounded-xl font-semibold transition-colors">
          Volunteer
        </button>
        <button onClick={() => handleShortcut('admin')} className="py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 text-xs rounded-xl font-semibold transition-colors">
          Admin
        </button>
      </div>
    </div>
  );
};

export default Login;
