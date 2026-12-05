import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { DEMO_PASSWORD, DEMO_USERNAME, isDemoCredentials } from '../demo/demoConfig';
import { UserRole, isSellerRole } from '../types';
import { LiquidGlassOverlay } from './glass';
import meadowBackdropImg from '../assets/images/meadow_hills_backdrop_1794742070903.jpg';
import basketProduceImg from '../assets/images/signup_vegetable_basket_1794742072176.jpg';
import {
  X,
  Lock,
  Mail,
  User,
  Sprout,
  ShoppingBag,
  Phone,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  ArrowLeft,
  Eye,
  EyeOff,
  Wheat,
  Loader2,
  Check,
  Sparkles
} from 'lucide-react';

export type AuthModalMode = 'login' | 'register' | 'forgot_password';

interface AuthModalProps {
  initialMode?: AuthModalMode;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ initialMode = 'login', onClose }) => {
  const prefersReducedMotion = useReducedMotion();
  const {
    login,
    loginDemo,
    loginDemoOneClick,
    signup,
    resetPassword,
    loginAdmin
  } = useAuth();

  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [role, setRole] = useState<UserRole>('buyer');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('Harare');
  const [city, setCity] = useState('Harare');
  const [farmName, setFarmName] = useState('');
  const [bio, setBio] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
    setSuccessMsg('');
  }, [initialMode]);

  const validateForm = (): boolean => {
    setErrorMsg('');
    setSuccessMsg('');

    if (mode === 'forgot_password') {
      if (!email.trim()) {
        setErrorMsg('Please enter your account email address.');
        return false;
      }
      if (!/\S+@\S+\.\S+/.test(email.trim())) {
        setErrorMsg('Please enter a valid email address.');
        return false;
      }
      return true;
    }

    if (mode === 'login') {
      if (!email.trim()) {
        setErrorMsg('Please enter your email or username.');
        return false;
      }
      const upperUser = email.trim().toUpperCase();
      const isSpecialUsername = upperUser === 'ULLY' || upperUser === DEMO_USERNAME;
      if (!isSpecialUsername && !/\S+@\S+\.\S+/.test(email.trim())) {
        setErrorMsg('Please enter a valid email address.');
        return false;
      }
      if (!password) {
        setErrorMsg('Please enter your password.');
        return false;
      }
      return true;
    }

    if (mode === 'register') {
      if (!fullName.trim()) {
        setErrorMsg('Full name cannot be empty.');
        return false;
      }
      if (!email.trim()) {
        setErrorMsg('Email address cannot be empty.');
        return false;
      }
      if (!/\S+@\S+\.\S+/.test(email.trim())) {
        setErrorMsg('Please enter a valid email address.');
        return false;
      }
      if (!password) {
        setErrorMsg('Password cannot be empty.');
        return false;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters long to meet security standards.');
        return false;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match. Please ensure both passwords are identical.');
        return false;
      }
      if (isSellerRole(role) && !farmName.trim()) {
        setErrorMsg(
          role === 'fodder_supplier'
            ? 'Please enter your fodder supply business or company name.'
            : 'Please enter your farm or estate name.'
        );
        return false;
      }
      return true;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      if (mode === 'forgot_password') {
        await resetPassword(email.trim());
        setSuccessMsg('Password reset email sent. Please check your inbox.');
      } else if (mode === 'login') {
        const cleanIdentifier = email.trim();
        if (cleanIdentifier.toUpperCase() === 'ULLY') {
          await loginAdmin(cleanIdentifier, password);
          onClose();
        } else if (cleanIdentifier.toUpperCase() === DEMO_USERNAME || isDemoCredentials(cleanIdentifier, password)) {
          await loginDemo(cleanIdentifier, password);
          onClose();
        } else {
          await login(cleanIdentifier, password);
          onClose();
        }
      } else if (mode === 'register') {
        const isSeller = isSellerRole(role);
        await signup(
          fullName.trim(),
          email.trim(),
          password,
          {
            role,
            phone: phone.trim() || undefined,
            location: {
              country: 'Zimbabwe',
              province,
              city: city.trim() || province
            },
            farmerProfile: isSeller ? {
              farmName: farmName.trim() || (role === 'fodder_supplier' ? `${fullName}'s Fodder Supply` : `${fullName}'s Farm`),
              bio: bio.trim() || (
                role === 'fodder_supplier'
                  ? 'Verified livestock fodder, lucerne hay, silage, and animal feed supplier.'
                  : 'Local agricultural producer dedicated to fresh produce.'
              ),
              farmingMethods: role === 'fodder_supplier' ? ['Sun-Cured Baling', 'Silage Formulation'] : ['Organic Compost', 'Drip Irrigation'],
              establishedYear: new Date().getFullYear(),
              isVerified: true,
              verified: true
            } : undefined
          }
        );

        onClose();
      }
    } catch (err: any) {
      console.error('Authentication Error:', err);
      setErrorMsg(err?.message || 'Authentication failed. Please verify your details and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const frostedInputClass =
    'w-full h-12 sm:h-11 pl-10 pr-10 rounded-xl sm:rounded-2xl bg-white/12 border border-white/25 text-white placeholder:text-white/60 text-base sm:text-sm backdrop-blur-md focus:outline-none focus:bg-white/18 focus:border-[#B7E36D] focus:ring-2 focus:ring-[#B7E36D]/30 transition-all';

  return (
    <LiquidGlassOverlay
      isOpen={true}
      onClose={onClose}
      variant="center"
      backdropClassName="p-3 sm:p-6"
      ariaLabel={mode === 'register' ? 'Create Account' : mode === 'forgot_password' ? 'Reset Password' : 'Login'}
    >
      {mode === 'register' ? (
        /* REGISTER SPLIT OBSIDIAN LIQUID GLASS LAYOUT */
        <motion.div
          id="auth-dialog"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl rounded-[28px] sm:rounded-[32px] overflow-hidden shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] border border-white/20 bg-[#101114] flex flex-col md:grid md:grid-cols-12 max-h-[92dvh]"
        >
          {/* Desktop Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="hidden md:flex items-center justify-center absolute top-4 right-4 z-30 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 border border-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Left Visual Basket Showcase Pane */}
          <div className="md:col-span-5 relative overflow-hidden flex flex-col justify-between px-4 py-3.5 sm:p-8 text-white shrink-0">
            <img
              src={basketProduceImg}
              alt="Fresh harvest produce basket"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-linear-to-b from-[#101114]/88 via-[#101114]/55 to-[#101114]/90" />

            <div className="relative z-10 space-y-2 sm:space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2">
                  <div className="w-7 h-7 sm:w-9 sm:h-9 flex items-center justify-center shrink-0">
                    <img
                      src="/assets/farmbridge-logo-white.png"
                      alt="FarmBridge logo"
                      className="w-full h-full object-contain drop-shadow-sm"
                    />
                  </div>
                  <span className="font-extrabold text-base sm:text-lg tracking-tight text-white">
                    FarmBridge<span className="text-[#B7E36D]">.</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="md:hidden w-9 h-9 rounded-full bg-black/50 hover:bg-black/70 border border-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1 sm:space-y-2.5 pt-0.5 md:pt-4">
                <h2 className="text-lg sm:text-3xl lg:text-4xl font-extrabold leading-[1.1] tracking-tight text-balance">
                  From the Farm to <span className="text-[#B7E36D]">Your Table.</span>
                </h2>
                <p className="hidden sm:block text-xs sm:text-sm text-white/80 leading-relaxed max-w-xs">
                  Join FarmBridge and trade directly with verified farmers, buyers, and regional fodder suppliers.
                </p>
              </div>
            </div>
          </div>

          {/* Right Obsidian Frosted Signup Form Pane */}
          <div className="md:col-span-7 relative flex-1 min-h-0 overflow-y-auto fb-scroll-contain p-4 sm:p-7 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:pb-7 bg-[#181A1E] text-[#F5F5F7]">
            <div className="w-full max-w-md mx-auto space-y-4">
              <div className="text-left space-y-0.5">
                <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                  Create Your Account
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  Join FarmBridge today — create your account in seconds
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400/35 text-rose-100 text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-2xl bg-[#B7E36D]/18 border border-[#B7E36D]/40 text-white text-xs font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#B7E36D] shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                {/* Role Selector */}
                <div className="grid grid-cols-3 gap-2">
                  <label
                    className={`min-h-[68px] px-2 pt-3 pb-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col items-center justify-start gap-1.5 text-center ${
                      role === 'buyer'
                        ? 'bg-[#B7E36D] border-[#B7E36D] text-[#101114] font-extrabold shadow-md'
                        : 'bg-white/6 border-white/15 text-white/80 hover:bg-white/12'
                    }`}
                  >
                    <input
                      type="radio"
                      name="authRegRole"
                      checked={role === 'buyer'}
                      onChange={() => setRole('buyer')}
                      className="sr-only"
                    />
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] leading-[1.15]">Buyer</span>
                  </label>

                  <label
                    className={`min-h-[68px] px-2 pt-3 pb-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col items-center justify-start gap-1.5 text-center ${
                      role === 'farmer'
                        ? 'bg-[#B7E36D] border-[#B7E36D] text-[#101114] font-extrabold shadow-md'
                        : 'bg-white/6 border-white/15 text-white/80 hover:bg-white/12'
                    }`}
                  >
                    <input
                      type="radio"
                      name="authRegRole"
                      checked={role === 'farmer'}
                      onChange={() => setRole('farmer')}
                      className="sr-only"
                    />
                    <Sprout className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] leading-[1.15]">Farmer</span>
                  </label>

                  <label
                    className={`min-h-[68px] px-2 pt-3 pb-2.5 rounded-2xl border cursor-pointer transition-all flex flex-col items-center justify-start gap-1.5 text-center ${
                      role === 'fodder_supplier'
                        ? 'bg-[#B7E36D] border-[#B7E36D] text-[#101114] font-extrabold shadow-md'
                        : 'bg-white/6 border-white/15 text-white/80 hover:bg-white/12'
                    }`}
                  >
                    <input
                      type="radio"
                      name="authRegRole"
                      checked={role === 'fodder_supplier'}
                      onChange={() => setRole('fodder_supplier')}
                      className="sr-only"
                    />
                    <Wheat className="w-4 h-4 shrink-0" />
                    <span className="text-[11px] leading-[1.15]">Fodder Supplier</span>
                  </label>
                </div>

                {/* Full Name */}
                <div className="relative">
                  <User className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name *"
                    className={frostedInputClass}
                    required
                  />
                </div>

                {/* Email & Optional Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <Mail className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email Address *"
                      className={frostedInputClass}
                      required
                    />
                  </div>

                  <div className="relative">
                    <Phone className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone (Optional)"
                      className={frostedInputClass}
                    />
                  </div>
                </div>

                {/* Passwords */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <Lock className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create Password *"
                      className={frostedInputClass}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="relative">
                    <Lock className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm Password *"
                      className={frostedInputClass}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-white/70 hover:text-white cursor-pointer"
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Seller Specific Fields */}
                {isSellerRole(role) && (
                  <div className="space-y-3 pt-2 border-t border-white/12">
                    <div className="text-[11px] font-bold text-[#B7E36D] uppercase tracking-wider">
                      {role === 'fodder_supplier' ? 'Fodder Business Details' : 'Farm Details'}
                    </div>
                    <input
                      type="text"
                      value={farmName}
                      onChange={(e) => setFarmName(e.target.value)}
                      placeholder={
                        role === 'fodder_supplier'
                          ? 'Supply Company / Business Name *'
                          : 'Farm / Estate Name *'
                      }
                      className="w-full h-12 sm:h-11 px-4 rounded-xl sm:rounded-2xl bg-white/10 border border-white/25 text-white placeholder:text-white/55 text-base sm:text-xs focus:outline-none focus:border-[#B7E36D]"
                      required
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        className="w-full h-12 sm:h-11 px-3.5 rounded-xl sm:rounded-2xl bg-[#24272C] border border-white/20 text-white text-base sm:text-xs focus:outline-none focus:border-[#B7E36D]"
                      >
                        {['Harare', 'Mashonaland East', 'Mashonaland West', 'Midlands', 'Manicaland', 'Bulawayo', 'Masvingo'].map((p) => (
                          <option key={p} value={p} className="bg-[#181A1E] text-white">
                            {p}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Town / City"
                        className="w-full h-12 sm:h-11 px-3.5 rounded-xl sm:rounded-2xl bg-white/10 border border-white/25 text-white placeholder:text-white/55 text-base sm:text-xs focus:outline-none focus:border-[#B7E36D]"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-12 rounded-2xl fb-btn-accent font-extrabold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-1"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isSubmitting ? 'Creating Account...' : 'Create Account'}
                  </span>
                </button>

                <p className="text-center text-xs text-[#A1A1AA] pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="font-bold text-[#B7E36D] hover:underline cursor-pointer"
                  >
                    Log In
                  </button>
                </p>
              </form>
            </div>
          </div>
        </motion.div>
      ) : (
        /* LOGIN / FORGOT PASSWORD VERTICAL FROSTED MEADOW LIQUID GLASS CARD */
        <motion.div
          id="auth-dialog"
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 12 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-md rounded-[28px] sm:rounded-[34px] overflow-hidden max-h-[92dvh] shadow-[0_36px_96px_-18px_rgba(0,0,0,0.85)] border border-white/25 flex flex-col"
        >
          {/* Full Meadow Landscape Backdrop inside Auth Stage */}
          <img
            src={meadowBackdropImg}
            alt="Sunlit green agricultural meadow"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-b from-black/45 via-black/35 to-black/75" />

          {/* Scrollable safe wrapper (my-auto centers when space fits without clipping top on short screens) */}
          <div className="relative z-10 w-full flex-1 min-h-0 overflow-y-auto fb-scroll-contain p-3.5 sm:p-6 flex flex-col">
            {/* Centered Obsidian Frosted Liquid Glass Login Card */}
            <div className="w-full my-auto rounded-[22px] sm:rounded-[28px] bg-[#181A1E]/80 backdrop-blur-2xl border border-white/22 p-4 sm:p-6 text-white space-y-4 shadow-2xl">
              <div className="space-y-1.5">
                {mode === 'forgot_password' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg('');
                      setSuccessMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B7E36D] hover:underline mb-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to Login
                  </button>
                )}

                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center shrink-0">
                      <img
                        src="/assets/farmbridge-logo-white.png"
                        alt="FarmBridge logo"
                        className="w-full h-full object-contain drop-shadow-sm"
                      />
                    </div>
                    <span className="font-extrabold text-base tracking-tight text-white truncate">
                      FarmBridge<span className="text-[#B7E36D]">.</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close dialog"
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white pt-0.5">
                  {mode === 'forgot_password' ? 'Reset Password' : 'Login'}
                </h2>
                <p className="text-xs text-white/75">
                  {mode === 'forgot_password'
                    ? 'Enter your email to receive a password reset link'
                    : 'Welcome back, please login to your account'}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-2xl bg-rose-500/25 border border-rose-300/35 text-white text-xs font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-200 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-2xl bg-[#B7E36D]/20 border border-[#B7E36D]/45 text-white text-xs font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#B7E36D] shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3 text-xs">
                <div className="relative">
                  <User className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={mode === 'login' ? 'text' : 'email'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={mode === 'login' ? 'User Email or ID' : 'Email Address'}
                    className="w-full h-12 sm:h-11 pl-10 pr-4 rounded-xl sm:rounded-2xl bg-white/10 border border-white/25 text-white placeholder:text-white/60 text-base sm:text-sm backdrop-blur-md focus:outline-none focus:bg-white/16 focus:border-[#B7E36D] transition-all"
                    required
                  />
                </div>

                {mode === 'login' && (
                  <>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-white/65 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="w-full h-12 sm:h-11 pl-10 pr-11 rounded-xl sm:rounded-2xl bg-white/10 border border-white/25 text-white placeholder:text-white/60 text-base sm:text-sm backdrop-blur-md focus:outline-none focus:bg-white/16 focus:border-[#B7E36D] transition-all"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center text-white/75 hover:text-white cursor-pointer"
                      >
                        {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs pt-0.5">
                      <button
                        type="button"
                        onClick={() => setRememberMe(!rememberMe)}
                        className="inline-flex items-center gap-2 cursor-pointer select-none py-1"
                      >
                        <span
                          className={`w-4 h-4 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                            rememberMe
                              ? 'bg-[#B7E36D] border-[#B7E36D] text-[#101114]'
                              : 'bg-white/10 border-white/30'
                          }`}
                        >
                          {rememberMe && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span className="text-white/85 font-medium">Remember me</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot_password');
                          setErrorMsg('');
                          setSuccessMsg('');
                        }}
                        className="text-white/80 hover:text-[#B7E36D] font-semibold py-1 cursor-pointer"
                      >
                        Forgot Password?
                      </button>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-12 rounded-2xl fb-btn-accent font-extrabold text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 mt-1"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : mode === 'forgot_password' ? (
                    <KeyRound className="w-4 h-4" />
                  ) : null}
                  <span>
                    {isSubmitting
                      ? mode === 'forgot_password'
                        ? 'Sending link...'
                        : 'Logging in...'
                      : mode === 'forgot_password'
                      ? 'Send Reset Link'
                      : 'Login'}
                  </span>
                </button>
              </form>

              {mode === 'login' && (
                <div className="space-y-3 pt-1">
                  <div className="rounded-2xl bg-white/8 border border-white/18 p-3 space-y-2">
                    <button
                      type="button"
                      id="auth-demo-login-btn"
                      disabled={isSubmitting}
                      onClick={async () => {
                        setIsSubmitting(true);
                        setErrorMsg('');
                        try {
                          await loginDemoOneClick();
                          onClose();
                        } catch (err: any) {
                          setErrorMsg(err?.message || 'Unable to launch demo environment.');
                        } finally {
                          setIsSubmitting(false);
                        }
                      }}
                      className="w-full min-h-[42px] py-2 px-3 rounded-xl bg-white/12 hover:bg-white/20 border border-[#B7E36D]/45 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#B7E36D] shrink-0" />
                      <span>Try Interactive Buyer Demo (Alson · Bulawayo)</span>
                    </button>
                    <p className="text-[11px] text-center text-white/75">
                      Demo login: Username <span className="font-extrabold text-[#B7E36D]">{DEMO_USERNAME}</span> · Password <span className="font-extrabold text-[#B7E36D]">{DEMO_PASSWORD}</span>
                    </p>
                  </div>

                  <p className="text-center text-xs text-white/85">
                    Don’t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="font-extrabold text-[#B7E36D] hover:underline cursor-pointer"
                    >
                      Signup
                    </button>
                  </p>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </LiquidGlassOverlay>
  );
};
