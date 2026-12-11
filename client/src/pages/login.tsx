
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Mail, Lock, User, AtSign, ArrowRight } from "lucide-react";
import { SiApple, SiGoogle } from "react-icons/si";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { authNavigationIntent, NAVIGATION_ATTEMPT_PARAM } from "@/lib/auth-navigation-intent";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { getLastLoginMethod, lastLoginMethodLabels } from "@/lib/last-login-method";
import { TermsConsentCheckbox } from "@/components/terms-consent";
import { subscribeToNativeOAuthBrowserOutcomes } from "@/lib/legal-terms-consent";
import consumedPurpleLogo from "@/assets/consumed_logo_purple_trimmed.png";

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
      <div className="min-h-screen bg-[#fcfaf2] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-[#6f58c9] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-[#4a4259] text-sm font-medium mt-4">Loading...</div>
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <div className="min-h-screen bg-[#fcfaf2] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-[#6f58c9] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-[#19112b] text-lg font-bold mt-4">Redirecting to Feed...</div>
        </div>
      </div>
    );
  }

  const inputClasses = "w-full h-11 bg-[#fcfaf2] border-[1.5px] border-[#e5e0d5] rounded-full px-11 text-[#19112b] text-sm placeholder:text-[#8b8299] focus:outline-none focus:border-[#1d1135] focus:bg-white transition-all";
  const compactNameInputClasses = "w-full h-11 bg-[#fcfaf2] border-[1.5px] border-[#e5e0d5] rounded-full pl-9 pr-3 text-[#19112b] text-sm placeholder:text-[#8b8299] focus:outline-none focus:border-[#1d1135] focus:bg-white transition-all";
  const primaryButtonClasses = "w-full h-11 rounded-full border-2 border-[#1d1135] bg-[#f3effa] text-[#1d1135] text-[15px] font-bold shadow-[2px_4px_0_#1d1135] hover:bg-[#eae3fc] active:translate-x-[2px] active:translate-y-[3px] active:shadow-none disabled:opacity-40 disabled:shadow-none transition-all flex items-center justify-center gap-2";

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
    <div className="space-y-2.5 mt-4">
      <div className="relative py-0.5">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-[#e8e2d5]" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-white px-3 text-[#6d647c] font-medium">or continue with</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          void handleOAuth('apple', context);
        }}
        disabled={submitting}
        className="w-full h-11 flex items-center justify-center gap-2 bg-[#19112b] text-white rounded-full text-sm font-semibold hover:bg-[#2a1d47] transition-all"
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
        className="w-full h-11 flex items-center justify-center gap-2 bg-white text-[#19112b] border-[1.5px] border-[#1d1135]/25 rounded-full text-sm font-semibold hover:border-[#1d1135] hover:bg-[#fcfaf2] transition-all"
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
          className="mt-3"
        />
      )}
    </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#fcfaf2] overflow-y-auto flex flex-col">
      <div className="max-w-md w-full mx-auto px-5 flex-1 pb-6">
        <div className="text-center mb-4 mt-5">
          <div className="flex items-center justify-center gap-2.5 mb-1.5">
            <img
              src={consumedPurpleLogo}
              alt="Consumed"
              className="h-9 w-auto max-w-[calc(100%-3rem)] object-contain"
            />
            <svg
              aria-hidden="true"
              focusable="false"
              viewBox="0 0 36 30"
              className="h-6 w-8 shrink-0"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              data-testid="login-brand-face"
            >
              <path d="M3 8Q8.5 1 14 8" stroke="#6f58c9" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M22 8Q27.5 1 33 8" stroke="#6f58c9" strokeWidth="3.2" strokeLinecap="round" />
              <path d="M8 19Q18 30 28 19" stroke="#6f58c9" strokeWidth="3.5" strokeLinecap="round" />
            </svg>
          </div>
          <p className="text-[13px] font-medium text-[#4a4259]">
            Entertainment’s official after party.
          </p>
        </div>

        <div className="bg-white rounded-3xl border-2 border-[#1d1135] shadow-[4px_5px_0_#1d1135] px-5 py-5">
          <Tabs defaultValue={new URLSearchParams(window.location.search).get('tab') === 'signup' ? 'signup' : 'signin'} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-4 bg-[#fcfaf2] border-[1.5px] border-[#e5e0d5] rounded-full p-1 h-11">
              <TabsTrigger 
                value="signin" 
                data-testid="tab-signin"
                className="data-[state=active]:bg-[#eae3fc] data-[state=active]:text-[#19112b] data-[state=active]:border data-[state=active]:border-[#1d1135] data-[state=active]:shadow-none data-[state=inactive]:text-[#6d647c] rounded-full transition-all text-sm font-bold h-9"
              >
                Sign In
              </TabsTrigger>
              <TabsTrigger 
                value="signup" 
                data-testid="tab-signup"
                className="data-[state=active]:bg-[#eae3fc] data-[state=active]:text-[#19112b] data-[state=active]:border data-[state=active]:border-[#1d1135] data-[state=active]:shadow-none data-[state=inactive]:text-[#6d647c] rounded-full transition-all text-sm font-bold h-9"
              >
                Sign Up
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="signin">
              {lastLoginMethod && (
                <div
                  className="mb-4 rounded-full border border-[#1d1135]/20 bg-[#f3effa] px-4 py-2 text-center text-xs font-semibold text-[#19112b]"
                  data-testid="last-login-method"
                >
                  Last time, you signed in with {lastLoginMethodLabels[lastLoginMethod]}
                </div>
              )}
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-1.5">
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6d647c] hover:text-[#19112b] transition-colors"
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
                      className="text-xs text-[#6f58c9] hover:text-[#19112b] font-semibold transition-colors"
                      data-testid="link-forgot-password"
                    >
                      Forgot password
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  className={primaryButtonClasses}
                  disabled={submitting}
                  data-testid="button-signin"
                >
                  {submitting
                    ? "Signing in..."
                    : lastLoginMethod === "email"
                      ? <>Sign In with Email (last used) <ArrowRight size={16} strokeWidth={2.4} /></>
                      : <>Sign In <ArrowRight size={16} strokeWidth={2.4} /></>}
                </Button>
              </form>
              {renderSocialButtons('signin')}
            </TabsContent>
            
            <TabsContent value="signup">
              <form onSubmit={handleSignUp} noValidate className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
                    <input
                      id="signup-firstname"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      required
                      autoComplete="given-name"
                      placeholder="First name"
                      data-testid="input-signup-firstname"
                      className={compactNameInputClasses}
                    />
                  </div>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
                    <input
                      id="signup-lastname"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      required
                      autoComplete="family-name"
                      placeholder="Last name"
                      data-testid="input-signup-lastname"
                      className={compactNameInputClasses}
                    />
                  </div>
                </div>
                <div className="relative">
                  <AtSign className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
                  <input
                    id="signup-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    autoComplete="username"
                    placeholder="Create a username"
                    data-testid="input-signup-username"
                    className={inputClasses}
                  />
                </div>
                <p className="text-[11px] text-[#6d647c] ml-4 -mt-1">3-20 characters, letters, numbers, underscores</p>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#6d647c] hover:text-[#19112b] transition-colors"
                    data-testid="button-toggle-signup-password"
                    aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                  >
                    {showSignUpPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <Button
                  type="submit"
                  className={primaryButtonClasses}
                  disabled={submitting}
                  data-testid="button-signup"
                >
                  {submitting ? "Creating account..." : <>Sign Up <ArrowRight size={16} strokeWidth={2.4} /></>}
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
        <DialogContent className="sm:max-w-md bg-white rounded-3xl border-2 border-[#1d1135] shadow-[4px_5px_0_#1d1135]">
          {!resetSent ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-[#19112b] text-xl font-extrabold text-center">Reset Password</DialogTitle>
                <DialogDescription className="text-[#4a4259] text-center text-sm">
                  Enter your email and we'll send you a reset link.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleForgotPassword} className="space-y-4 py-2">
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
                  className={primaryButtonClasses}
                  disabled={resetting}
                  data-testid="button-send-reset-link"
                >
                  {resetting ? "Sending..." : <>Send Reset Link <ArrowRight size={16} strokeWidth={2.4} /></>}
                </Button>
              </form>
            </>
          ) : (
            <div className="text-center py-4">
              <div className="w-16 h-16 bg-[#eae3fc] border-2 border-[#1d1135] rounded-full flex items-center justify-center mx-auto mb-4">
                <Mail className="h-7 w-7 text-[#6f58c9]" />
              </div>
              <h3 className="text-xl font-extrabold text-[#19112b] mb-2">Check Your Email</h3>
              <p className="text-[#4a4259] text-sm mb-5">
                We sent a reset link to<br />
                <span className="font-semibold text-[#19112b]">{resetEmail}</span>
              </p>
              <div className="bg-[#fcfaf2] border-[1.5px] border-[#1d1135] rounded-2xl p-4 mb-5">
                <p className="text-[#19112b] font-bold text-base mb-1">
                  Don't see it? Check your spam!
                </p>
                <p className="text-[#4a4259] text-xs">
                  The email often lands in your spam or junk folder. Look for an email from Supabase or noreply.
                </p>
              </div>
              <Button
                onClick={() => {
                  setIsForgotPasswordOpen(false);
                  setResetSent(false);
                  setResetEmail("");
                }}
                className={primaryButtonClasses}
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
