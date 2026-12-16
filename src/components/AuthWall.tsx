import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Brain, LogIn, Mail, Lock, UserPlus } from 'lucide-react';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { toast } from 'react-hot-toast';

export default function AuthWall({ login }: { login: () => void }) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (isRegistering) {
        await createUserWithEmailAndPassword(auth, email, password);
        toast.success('Hesap oluşturuldu. Çalışma alanına geçiliyor...');
      } else {
        await signInWithEmailAndPassword(auth, email, password);
        toast.success('Çalışma alanına hoş geldin.');
      }
    } catch (err: any) {
      console.error(err);
      let errorMessage = 'Giriş sırasında bir hata oluştu.';
      if (err.code === 'auth/email-already-in-use') {
        errorMessage = 'Bu e-posta adresi zaten kullanımda. Giriş yapmayı deneyebilirsin.';
      } else if (
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/user-not-found'
      ) {
        errorMessage = 'E-posta veya şifre hatalı. Lütfen kontrol edip tekrar dene.';
      } else if (err.code === 'auth/weak-password') {
        errorMessage = 'Şifre en az 6 karakterden oluşmalı.';
      } else if (err.message) {
        errorMessage = err.message;
      }
      toast.error(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center apple-canvas p-4 transition-colors">
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="max-w-md w-full p-8 apple-glass rounded-3xl text-center"
      >
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#0071e3]/12 dark:bg-[#0a84ff]/18 border border-[#0071e3]/20 mb-5">
          <Brain className="w-6 h-6 text-[#0071e3] dark:text-[#60a5fa]" strokeWidth={1.65} />
        </div>
        <h1 className="font-display font-bold text-2xl text-neutral-900 dark:text-white tracking-tight mb-2">
          İkinci Beyin AI
        </h1>
        <p className="text-neutral-600 dark:text-neutral-400 mb-7 text-sm leading-relaxed">
          Düşüncelerini yakalayan, anlamsal olarak bağlayan ve seninle birlikte geliştiren kişisel bilgi alanın.
        </p>

        <form onSubmit={handleEmailAuth} className="flex flex-col gap-3 mb-5 text-left">
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" strokeWidth={1.65} />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-posta adresi"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl apple-glass-subtle text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:border-[#0071e3] dark:focus:border-[#0a84ff] transition-colors text-sm"
            />
          </div>
          <div className="relative">
            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-neutral-400" strokeWidth={1.65} />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Şifre"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl apple-glass-subtle text-neutral-900 dark:text-white placeholder:text-neutral-400 outline-none focus:border-[#0071e3] dark:focus:border-[#0a84ff] transition-colors text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 apple-btn-primary py-2.5 rounded-xl font-semibold text-sm disabled:opacity-50 mt-1 cursor-pointer"
          >
            {isRegistering ? <UserPlus className="w-4 h-4" strokeWidth={1.65} /> : <LogIn className="w-4 h-4" strokeWidth={1.65} />}
            <span>{isRegistering ? 'Hesap Oluştur' : 'Giriş Yap'}</span>
          </button>
        </form>

        <div className="flex items-center gap-3 mb-5">
          <div className="flex-1 h-px bg-black/8 dark:bg-white/10" />
          <span className="text-xs text-neutral-400">veya</span>
          <div className="flex-1 h-px bg-black/8 dark:bg-white/10" />
        </div>

        <button
          onClick={login}
          className="w-full flex items-center justify-center gap-2.5 apple-glass-subtle text-neutral-800 dark:text-neutral-100 py-2.5 rounded-xl font-medium hover:bg-white/80 dark:hover:bg-white/10 transition-colors text-sm cursor-pointer"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
          </svg>
          <span>Google ile Devam Et</span>
        </button>

        <p className="mt-6 text-xs text-neutral-500 dark:text-neutral-400">
          {isRegistering ? 'Zaten hesabın var mı? ' : 'Henüz hesabın yok mu? '}
          <button
            type="button"
            onClick={() => setIsRegistering(!isRegistering)}
            className="text-[#0071e3] dark:text-[#60a5fa] font-semibold hover:underline cursor-pointer"
          >
            {isRegistering ? 'Giriş Yap' : 'Kayıt Ol'}
          </button>
        </p>
      </motion.div>
    </div>
  );
}
