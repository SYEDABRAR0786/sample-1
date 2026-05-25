import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Eye, EyeOff, Mail, Lock, ArrowLeft, Loader } from 'lucide-react';
import api from '../utils/api';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forgot Password state variables
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotRegNo, setForgotRegNo] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [forgotSuccess, setForgotSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in all fields');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await api.post('/auth/login', { email, password });
      
      if (res.success) {
        localStorage.setItem('ncc_token', res.token);
        localStorage.setItem('ncc_user', JSON.stringify(res.user));
        
        if (res.user.role === 'admin') {
          navigate('/admin');
        } else {
          navigate('/cadet');
        }
      }
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    if (!forgotRegNo || !forgotEmail) {
      setForgotError('Please fill in all fields');
      return;
    }
    setForgotLoading(true);
    setForgotError('');
    setForgotSuccess('');
    try {
      const res = await api.post('/auth/forgot-password-request', {
        regimentalNumber: forgotRegNo,
        email: forgotEmail
      });
      if (res.success) {
        setForgotSuccess(res.message);
        setForgotStep(2);
      }
    } catch (err) {
      setForgotError(err.message || 'Failed to request OTP. Please check your inputs.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!forgotOtp || !newPassword || !confirmPassword) {
      setForgotError('Please fill in all fields');
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotError('Passwords do not match');
      return;
    }
    setForgotLoading(true);
    setForgotError('');
    setForgotSuccess('');
    try {
      const res = await api.post('/auth/reset-password-otp', {
        regimentalNumber: forgotRegNo,
        otp: forgotOtp,
        newPassword
      });
      if (res.success) {
        setForgotSuccess(res.message);
        setTimeout(() => {
          setForgotMode(false);
          setForgotStep(1);
          setForgotRegNo('');
          setForgotEmail('');
          setForgotOtp('');
          setNewPassword('');
          setConfirmPassword('');
          setForgotSuccess('');
          setForgotError('');
        }, 3000);
      }
    } catch (err) {
      setForgotError(err.message || 'Failed to reset password. Check your OTP.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div class="min-h-screen bg-[#F5F6F8] font-poppins flex flex-col items-center justify-center p-6 relative overflow-hidden">
      {/* Decorative military-style background grid lines */}
      <div class="absolute inset-0 bg-[linear-gradient(to_right,#e5e7eb_1px,transparent_1px),linear-gradient(to_bottom,#e5e7eb_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-40"></div>
      
      <button 
        onClick={() => navigate('/')}
        class="absolute top-6 left-6 flex items-center space-x-2 text-navy hover:text-ncc-red transition-colors text-sm font-semibold font-inter cursor-pointer"
      >
        <ArrowLeft size={16} />
        <span>Back to Home</span>
      </button>

      <div class="w-full max-w-md relative z-10">
        
        {/* Portal Logo Badge */}
        <div class="flex flex-col items-center mb-8">
          <img src="/ncc-logo.png" alt="NCC Logo" class="h-16 w-auto object-contain mb-3" />
          <h2 class="text-2xl font-bold font-rajdhani text-navy uppercase tracking-wide leading-none">
            NCC Portal Login
          </h2>
          <p class="text-xs text-gray-500 font-inter mt-1.5 font-medium">
            Army Institute of Technology, Pune
          </p>
        </div>

        {/* Form Card */}
        <div class="bg-white p-8 rounded-2xl border border-gray-100 shadow-xl shadow-navy/5">
          {!forgotMode ? (
            <>
              {error && (
                <div class="mb-5 p-3 rounded-lg bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xs font-semibold font-inter">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} class="space-y-5 font-inter text-xs">
                {/* Email or Regimental Number Field */}
                <div>
                  <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">Email (Admin) / Regimental Number (Cadet)</label>
                  <div class="relative">
                    <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <Mail size={16} />
                    </span>
                    <input 
                      type="text" 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Admin Email or Cadet Regimental Number"
                      class="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm transition-all"
                      required
                    />
                  </div>
                </div>

                {/* Password Field */}
                <div>
                  <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">Password</label>
                  <div class="relative">
                    <span class="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                      <Lock size={16} />
                    </span>
                    <input 
                      type={showPassword ? 'text' : 'password'} 
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      class="w-full pl-10 pr-10 py-3 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm transition-all"
                      required
                    />
                    <button 
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      class="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-navy cursor-pointer"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {/* Remember & Forgot representation */}
                <div class="flex items-center justify-between text-xxs text-gray-500 font-semibold pt-1">
                  <label class="flex items-center space-x-1.5 cursor-pointer">
                    <input type="checkbox" class="rounded border-gray-300 text-gold focus:ring-gold" />
                    <span>Remember me</span>
                  </label>
                  <button 
                    type="button"
                    onClick={() => {
                      setForgotMode(true);
                      setForgotStep(1);
                      setForgotError('');
                      setForgotSuccess('');
                    }}
                    class="hover:text-ncc-red transition-all cursor-pointer font-semibold bg-transparent border-none"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* Submit Button */}
                <button 
                  type="submit"
                  disabled={loading}
                  class="w-full mt-2 py-3 bg-navy hover:bg-ncc-red text-white font-bold text-sm uppercase rounded-xl transition-all shadow-md shadow-navy/10 flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader size={16} class="animate-spin" />
                      <span>Verifying Credentials...</span>
                    </>
                  ) : (
                    <>
                      <Shield size={16} />
                      <span>Secure Login</span>
                    </>
                  )}
                </button>

                {/* Registration Link */}
                <div class="text-center mt-4 pt-2 border-t border-gray-100 font-semibold text-xxs text-gray-500">
                  <span>New Cadet? </span>
                  <button
                    type="button"
                    onClick={() => navigate('/register')}
                    class="text-ncc-red hover:text-navy hover:underline transition-all cursor-pointer font-bold bg-transparent border-none"
                  >
                    Enroll & Register Biometrics Here
                  </button>
                </div>
              </form>
            </>
          ) : (
            // Forgot Password Workflow
            <div class="font-inter text-xs">
              <h3 class="text-sm font-bold font-rajdhani text-navy uppercase mb-4 tracking-wider pb-1.5 border-b border-gray-100 flex items-center justify-between">
                <span>Reset Password (Cadets Only)</span>
                <span class="text-xxs font-inter text-gray-400 capitalize font-medium">Step {forgotStep} of 2</span>
              </h3>

              {forgotError && (
                <div class="mb-4 p-3 rounded-lg bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xs font-semibold">
                  {forgotError}
                </div>
              )}

              {forgotSuccess && (
                <div class="mb-4 p-3 rounded-lg bg-green-50 border-l-4 border-green-600 text-green-700 text-xs font-semibold">
                  {forgotSuccess}
                </div>
              )}

              {forgotStep === 1 ? (
                <form onSubmit={handleRequestOtp} class="space-y-4">
                  <div>
                    <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">Regimental Number</label>
                    <input 
                      type="text" 
                      value={forgotRegNo}
                      onChange={(e) => setForgotRegNo(e.target.value)}
                      placeholder="e.g. MH21SDA102452"
                      class="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">Registered Email ID</label>
                    <input 
                      type="email" 
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="e.g. cadet@aitncc.in"
                      class="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm"
                      required
                    />
                  </div>

                  <div class="pt-2 flex space-x-3">
                    <button 
                      type="button" 
                      onClick={() => setForgotMode(false)}
                      class="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-navy font-bold rounded-xl transition-all cursor-pointer text-center"
                    >
                      Back to Login
                    </button>
                    <button 
                      type="submit"
                      disabled={forgotLoading}
                      class="flex-1 py-2.5 bg-navy hover:bg-ncc-red text-white font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center space-x-1.5"
                    >
                      {forgotLoading && <Loader size={14} class="animate-spin" />}
                      <span>Send Reset OTP</span>
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} class="space-y-4">
                  <div class="p-2.5 bg-blue-50/50 border border-blue-100 text-xxs text-gray-500 rounded-xl font-medium leading-normal mb-1">
                    An OTP code has been dispatched to your registered email and mobile number. Please enter it below along with your new password.
                  </div>

                  <div>
                    <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">Enter 6-Digit OTP</label>
                    <input 
                      type="text" 
                      maxLength="6"
                      value={forgotOtp}
                      onChange={(e) => setForgotOtp(e.target.value)}
                      placeholder="e.g. 123456"
                      class="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm text-center font-bold tracking-widest"
                      required
                    />
                  </div>

                  <div>
                    <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">New Password</label>
                    <input 
                      type="password" 
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      class="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label class="block font-bold text-navy uppercase mb-1.5 tracking-wider">Confirm New Password</label>
                    <input 
                      type="password" 
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      class="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-[#F8F9FA] focus:outline-none focus:border-gold focus:bg-white text-sm"
                      required
                    />
                  </div>

                  <div class="pt-2 flex space-x-3">
                    <button 
                      type="button" 
                      onClick={() => setForgotStep(1)}
                      class="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-navy font-bold rounded-xl transition-all cursor-pointer text-center"
                    >
                      Back
                    </button>
                    <button 
                      type="submit"
                      disabled={forgotLoading}
                      class="flex-1 py-2.5 bg-navy hover:bg-ncc-red text-white font-bold rounded-xl transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center space-x-1.5"
                    >
                      {forgotLoading && <Loader size={14} class="animate-spin" />}
                      <span>Reset Password</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Demo Credentials Alert */}
        <div class="mt-6 p-4 rounded-xl bg-blue-50/50 border border-blue-100 text-xs font-inter text-gray-600 space-y-1">
          <p class="font-bold text-navy uppercase text-xxs tracking-wider mb-1">Demo Credentials:</p>
          <p><span class="font-semibold text-navy">Admin:</span> admin@aitncc.in / Admin@123</p>
          <p><span class="font-semibold text-navy font-inter">Cadets:</span> Login using Regimental Number (e.g. MH21SDA102452) and password.</p>
        </div>

      </div>
    </div>
  );
}
