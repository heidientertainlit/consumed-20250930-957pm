
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Mail, Lock, User, AtSign } from "lucide-react";
import { SiApple, SiGoogle } from "react-icons/si";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authNavigationIntent, NAVIGATION_ATTEMPT_PARAM } from "@/lib/auth-navigation-intent";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { getLastLoginMethod, lastLoginMethodLabels } from "@/lib/last-login-method";
import { TermsConsentCheckbox } from "@/components/terms-consent";
import { subscribeToNativeOAuthBrowserOutcomes } from "@/lib/legal-terms-consent";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpTermsAccepted, setSignUpTermsAccepted] = useState(false);
  const [lastLoginMethod] = useState(getLastLoginMethod);
  const { user, session, loading, signIn, signUp, signInWithOAuth, resetPassword } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  useEffect(() => {
    if (loading || user) return;
    const id = new URLSearchParams(window.location.search).get(NAVIGATION_ATTEMPT_PARAM);
    if (!id || id !== authNavigationIntent.peek()?.id) authNavigationIntent.clear();
  }, [loading, user]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted && authNavigationIntent.peek()?.webOAuthStartedAt !== undefined) {
        authNavigationIntent.clear();
      }
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => subscribeToNativeOAuthBrowserOutcomes((message) => {
    authNavigationIntent.clear();
    setSubmitting(false);
    toast({
      title: "Sign-in failed",
      description: message,
      variant: "destructive",
    });
  }), [toast]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    
    const { error } = await signIn(email, password);
    
    if (error) {
      toast({
        title: "Sign in failed",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setEmail("");
      setPassword("");
    }
    
    setSubmitting(false);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!signUpTermsAccepted) {
      toast({
        title: "Terms agreement required",
        description: "Please review and agree to the Terms of Service before signing up.",
        variant: "destructive",
      });
      return;
    }

    if (!firstName.trim() || !lastName.trim()) {
      toast({
        title: "Name Required",
        description: "Please enter your first and last name.",
        variant: "destructive",
      });
      setSubmitting(false);
      return;
    }
    
    if (!username || username.trim() === '') {
      toast({
        title: "Username Required",
        description: "Please enter a username.",
        variant: "destructive",
      });
      setSubmitting(false);
      return;
    }

    const normalizedUsername = username.trim().replace(/^@+/, "").toLowerCase();
    const usernameRegex = /^[a-z0-9_]{3,20}$/;
    if (!usernameRegex.test(normalizedUsername)) {
      toast({
        title: "Invalid Username",
        description: "Username must be 3-20 characters and contain only letters, numbers, and underscores (no spaces).",
        variant: "destructive",
      });
      setSubmitting(false);
      return;
    }

    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast({
        title: "Invalid Email",
        description: "Please enter a valid email address.",
        variant: "destructive",
      });
      setSubmitting(false);
      return;
    }
    
    setSubmitting(true);
    
    const { error, data } = await signUp(normalizedEmail, password, {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      username: normalizedUsername
    }, { termsAccepted: signUpTermsAccepted });
    
    if (error) {
      toast({
        title: "Sign up failed",
        description: error.message,
        variant: "destructive",
      });
      setSubmitting(false);
    } else {
      // Email/password signup already asks the user to explicitly choose these
      // fields. Canonically confirm them now when Supabase returns a session;
      // email-verification flows will confirm on first login instead.
      if (data?.session?.access_token) {
        try {
          const profileResponse = await fetch(
            `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-profile`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${data.session.access_token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                action: "initialize-profile",
                first_name: firstName.trim(),
                last_name: lastName.trim(),
                username: normalizedUsername,
              }),
            },
          );
          if (!profileResponse.ok) {
            console.warn("[signup profile confirmation]", await profileResponse.text());
          }
        } catch (profileError) {
          console.warn("[signup profile confirmation]", profileError);
        }
        window.dispatchEvent(new Event("consumed:profile-ready"));
      }

      // The server-side public.users webhook is the authoritative signup
      // producer.  For an already-authenticated signup, this optional
      // best-effort identify fills the same journey without sending
      // client-supplied IDs or contact fields; customerio-identify derives all
      // values from the verified session and current users row.  Email
      // verification signups have no session here and are handled by the
      // authoritative webhook after profile creation.
      if (data?.session?.access_token && data?.user?.id) {
        try {
          const { error: fnError } = await supabase.functions.invoke('customerio-identify', {
            body: {},
          });
          if (fnError) {
            console.error('Customer.io identify error:', fnError);
          } else {
            console.log('Customer.io identify success');
          }
        } catch (err) {
          console.error('Customer.io identify exception:', err);
        }
      }

      const referrerId = localStorage.getItem('consumed_referrer');
      if (referrerId && data?.user?.id) {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (sessionData?.session?.access_token) {
            await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/manage-friendships`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${sessionData.session.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ action: 'sendRequest', friendId: referrerId }),
            });
            console.log('Auto-sent friend request to referrer:', referrerId);
          }
        } catch (err) {
          console.error('Failed to auto-send friend request:', err);
        }
        localStorage.removeItem('consumed_referrer');
      }
      
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetting(true);
    
    const { error } = await resetPassword(resetEmail);
    
    if (error) {
      toast({
        title: "Password reset failed",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setResetSent(true);
    }
    
    setResetting(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#171028] to-[#241740] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-gray-300 text-sm mt-4">Loading...</div>
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#171028] to-[#241740] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-gray-200 text-xl mt-4">Redirecting to Feed...</div>
        </div>
      </div>
    );
  }

  const inputClasses = "w-full h-12 bg-gray-100/80 border-0 rounded-full px-12 text-gray-900 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-400/50 focus:bg-white transition-all";
  const labelClasses = "text-sm font-medium text-gray-600 ml-1";

  const handleOAuth = async (provider: 'apple' | 'google', context: 'signin' | 'signup') => {
    if (context === "signup" && !signUpTermsAccepted) {
      toast({
        title: "Terms agreement required",
        description: "Please review and agree to the Terms of Service before continuing.",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    const { error } = await signInWithOAuth(
      provider,
      context === "signup" ? { termsAccepted: true } : undefined,
    );
    if (error) {
      toast({
        title: `${provider === 'apple' ? 'Apple' : 'Google'} sign-in failed`,
        description: error.message,
        variant: "destructive",
      });
      setSubmitting(false);
    }
  };

  const renderSocialButtons = (context: 'signin' | 'signup') => {
    return (
    <div className="space-y-3 mt-5">
      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-gray-200" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-white px-3 text-gray-400">or continue with</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          void handleOAuth('apple', context);
        }}
        disabled={submitting}
        className="w-full h-12 flex items-center justify-center gap-2 bg-black text-white rounded-full text-sm font-semibold hover:bg-black/90 transition-all"
        data-testid={`button-${context}-apple`}
      >
        <SiApple className="h-4 w-4" />
        Continue with Apple{context === 'signin' && lastLoginMethod === 'apple' ? ' (last used)' : ''}
      </button>
      <button
        type="button"
        onClick={() => {
          void handleOAuth('google', context);
        }}
        disabled={submitting}
        className="w-full h-12 flex items-center justify-center gap-2 bg-white text-gray-700 border border-gray-300 rounded-full text-sm font-semibold hover:bg-gray-50 transition-all"
        data-testid={`button-${context}-google`}
      >
        <SiGoogle className="h-4 w-4 text-[#4285F4]" />
        Continue with Google{context === 'signin' && lastLoginMethod === 'google' ? ' (last used)' : ''}
      </button>
      {context === "signup" && (
        <TermsConsentCheckbox
          id="checkbox-signup-terms"
          checked={signUpTermsAccepted}
          onCheckedChange={setSignUpTermsAccepted}
          className="mt-4"
        />
      )}
    </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#09060f] via-[#180d2d] to-[#32194f] overflow-y-auto flex flex-col">
      <div className="max-w-md w-full mx-auto px-4 flex-1 pb-10">
        <div className="text-center mb-6 mt-10">
          <div className="flex items-center justify-center gap-2 mb-2">
            <img
              src="/consumed-logo-new.png"
              alt="Consumed"
              className="h-14 w-auto max-w-[calc(100%-3rem)] object-contain"
            />
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 36 30"
              className="h-9 w-11 shrink-0"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              data-testid="login-brand-face"
            >
              <path d="M3 8Q8.5 1 14 8" stroke="#c084fc" strokeWidth="3.2" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 1px rgba(192,132,252,0.9))" }} />
              <path d="M22 8Q27.5 1 33 8" stroke="#c084fc" strokeWidth="3.2" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 1px rgba(192,132,252,0.9))" }} />
              <path d="M8 19Q18 30 28 19" stroke="#c084fc" strokeWidth="3.5" strokeLinecap="round" style={{ filter: "drop-shadow(0 0 1px rgba(192,132,252,0.9))" }} />
            </svg>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-8 shadow-2xl">
          <Tabs defaultValue={new URLSearchParams(window.location.search).get('tab') === 'signup' ? 'signup' : 'signin'} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-8 bg-gray-100 rounded-full p-1 h-12">
              <TabsTrigger 
                value="signin" 
                data-testid="tab-signin"
                className="data-[state=active]:bg-white data-[state=active]:text-gray-900 data-[state=active]:shadow-md data-[state=inactive]:text-gray-400 rounded-full transition-all text-sm font-medium h-10"
              >
                Sign In
              </TabsTrigger>
              <TabsTrigger 
                value="signup" 
                data-testid="tab-signup"
                className="data-[state=active]:bg-white data-[state=active]:text-gray-900 data-[state=active]:shadow-md data-[state=inactive]:text-gray-400 rounded-full transition-all text-sm font-medium h-10"
              >
                Sign Up
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="signin">
              {lastLoginMethod && (
                <div
                  className="mb-4 rounded-full bg-purple-50 px-4 py-2 text-center text-xs font-medium text-purple-700"
                  data-testid="last-login-method"
                >
                  Last time, you signed in with {lastLoginMethodLabels[lastLoginMethod]}
                </div>
              )}
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      id="signin-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      placeholder="Email address"
                      data-testid="input-signin-email"
                      className={inputClasses}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      id="signin-password"
                      type={showSignInPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      placeholder="Password"
                      data-testid="input-signin-password"
                      className={inputClasses + " pr-12"}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignInPassword(!showSignInPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                      data-testid="button-toggle-signin-password"
                      aria-label={showSignInPassword ? "Hide password" : "Show password"}
                    >
                      {showSignInPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setIsForgotPasswordOpen(true)}
                      className="text-xs text-purple-500 hover:text-purple-700 font-medium transition-colors"
                      data-testid="link-forgot-password"
                    >
                      Forgot password
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  className="w-full h-12 bg-[linear-gradient(135deg,#7c3aed_0%,#4f46e5_55%,#2563eb_100%)] text-white rounded-full text-sm font-bold shadow-[0_7px_20px_rgba(50,42,180,.38)] transition active:scale-[.98] active:brightness-95"
                  disabled={submitting}
                  data-testid="button-signin"
                >
                  {submitting
                    ? "Signing in..."
                    : lastLoginMethod === "email"
                      ? "Sign In with Email (last used)"
                      : "Sign In"}
                </Button>
              </form>
              {renderSocialButtons('signin')}
            </TabsContent>
            
            <TabsContent value="signup">
              <form onSubmit={handleSignUp} noValidate className="space-y-3">
                <div className="grid grid-cols-1 gap-3">
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      id="signup-firstname"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                      autoComplete="given-name"
                      placeholder="First name"
                      data-testid="input-signup-firstname"
                      className={inputClasses}
                    />
                  </div>
                  <div className="relative">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      id="signup-lastname"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                      autoComplete="family-name"
                      placeholder="Last name"
                      data-testid="input-signup-lastname"
                      className={inputClasses}
                    />
                  </div>
                </div>
                <div className="relative">
                  <AtSign className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    id="signup-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    autoComplete="username"
                    placeholder="Choose a username"
                    data-testid="input-signup-username"
                    className={inputClasses}
                  />
                </div>
                <p className="text-[11px] text-gray-400 ml-4 -mt-1">3-20 characters, letters, numbers, underscores</p>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    id="signup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="Email address"
                    data-testid="input-signup-email"
                    className={inputClasses}
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    id="signup-password"
                    type={showSignUpPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                    placeholder="Password"
                    data-testid="input-signup-password"
                    className={inputClasses + " pr-12"}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                    data-testid="button-toggle-signup-password"
                    aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                  >
                    {showSignUpPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  type="submit"
                  className="w-full h-12 bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-700 hover:to-purple-600 text-white rounded-full text-sm font-semibold shadow-lg shadow-purple-500/25 transition-all"
                  disabled={submitting}
                  data-testid="button-signup"
                >
                  {submitting ? "Creating account..." : "Sign Up"}
                </Button>
              </form>
              {renderSocialButtons('signup')}
            </TabsContent>
          </Tabs>
        </div>
      </div>


      <Dialog open={isForgotPasswordOpen} onOpenChange={(open) => {
        setIsForgotPasswordOpen(open);
        if (!open) {
          setResetSent(false);
          setResetEmail("");
        }
      }}>
        <DialogContent className="sm:max-w-md bg-white rounded-3xl border-0 shadow-2xl">
          {!resetSent ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-gray-900 text-xl font-bold text-center">Reset Password</DialogTitle>
                <DialogDescription className="text-gray-500 text-center text-sm">
                  Enter your email and we'll send you a reset link.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleForgotPassword} className="space-y-4 py-2">
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    id="reset-email"
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    required
                    placeholder="you@example.com"
                    data-testid="input-reset-email"
                    className={inputClasses}
                  />
                </div>
                <Button
                  type="submit"
                  className="w-full h-12 bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-700 hover:to-purple-600 text-white rounded-full text-sm font-semibold shadow-lg shadow-purple-500/25 transition-all"
                  disabled={resetting}
                  data-testid="button-send-reset-link"
                >
                  {resetting ? "Sending..." : "Send Reset Link"}
                </Button>
              </form>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Mail className="h-8 w-8 text-green-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">Check Your Email</h3>
              <p className="text-gray-500 text-sm mb-5">
                We sent a reset link to<br />
                <span className="font-semibold text-gray-800">{resetEmail}</span>
              </p>
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-5">
                <p className="text-amber-800 font-bold text-base mb-1">
                  Don't see it? Check your spam!
                </p>
                <p className="text-amber-700 text-xs">
                  The email often lands in your spam or junk folder. Look for an email from Supabase or noreply.
                </p>
              </div>
              <Button
                onClick={() => {
                  setIsForgotPasswordOpen(false);
                  setResetSent(false);
                  setResetEmail("");
                }}
                className="w-full h-12 bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-700 hover:to-purple-600 text-white rounded-full text-sm font-semibold shadow-lg shadow-purple-500/25 transition-all"
              >
                Got it, back to Sign In
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
