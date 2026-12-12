
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Eye, EyeOff, Mail, Lock, AtSign, ArrowRight, ArrowLeft } from "lucide-react";
import { SiApple, SiGoogle } from "react-icons/si";
import { authNavigationIntent, NAVIGATION_ATTEMPT_PARAM } from "@/lib/auth-navigation-intent";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { getLastLoginMethod, lastLoginMethodLabels } from "@/lib/last-login-method";
import { TermsConsentCheckbox } from "@/components/terms-consent";
import { subscribeToNativeOAuthBrowserOutcomes } from "@/lib/legal-terms-consent";
import consumedPurpleLogo from "@/assets/consumed_logo_purple_trimmed.png";
import arthurSticker from "@/assets/dna-share/arthur-conan-doyle-sticker.png";
import sarahSticker from "@/assets/dna-share/sarah-bernhardt-sticker.png";
import bubbleDevastating from "@/assets/dna-share/bubble-need-something-equally-devastating.png";
import bubbleInsufferable from "@/assets/dna-share/bubble-insufferable-until-next.png";

export default function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'signup' ? 'signup' : 'signin'
  );
  const [signUpStep, setSignUpStep] = useState<1 | 2>(1);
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

  const handleSignUpStepOne = (e: React.FormEvent) => {
    e.preventDefault();

    if (!signUpTermsAccepted) {
      toast({
        title: "Terms agreement required",
        description: "Please review and agree to the Terms of Service before signing up.",
        variant: "destructive",
      });
      return;
    }

    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      toast({
        title: "Invalid Email",
        description: "Please enter a valid email address.",
        variant: "destructive",
      });
      return;
    }

    if (!password || password.length < 6) {
      toast({
        title: "Password too short",
        description: "Please create a password with at least 6 characters.",
        variant: "destructive",
      });
      return;
    }

    setSignUpStep(2);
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
      <div className="min-h-screen bg-[#f7f4f0] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-[#6f58c9] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-[#4a4259] text-sm font-medium mt-4">Loading...</div>
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <div className="min-h-screen bg-[#f7f4f0] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-[#6f58c9] border-t-transparent rounded-full animate-spin mx-auto"></div>
          <div className="text-[#19112b] text-lg font-bold mt-4">Redirecting to Feed...</div>
        </div>
      </div>
    );
  }

  const inputClasses = "w-full h-11 bg-[#fcfbf9] border border-[#c5bdd1] rounded-xl pl-10 pr-4 text-[#19112b] text-sm placeholder:text-[#7c738c] focus:outline-none focus:border-[#1d1135] focus:bg-white transition-all";
  const compactNameInputClasses = "w-full h-11 bg-[#fcfbf9] border border-[#c5bdd1] rounded-xl px-3.5 text-[#19112b] text-sm placeholder:text-[#7c738c] focus:outline-none focus:border-[#1d1135] focus:bg-white transition-all";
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

  const renderSocialButtons = (context: 'signin' | 'signup') => (
    <div className="space-y-2.5">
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
        className="w-full h-11 flex items-center justify-center gap-2 bg-white text-[#19112b] border border-[#c5bdd1] rounded-full text-sm font-semibold hover:border-[#1d1135] hover:bg-white transition-all"
        data-testid={`button-${context}-google`}
      >
        <SiGoogle className="h-4 w-4 text-[#4285F4]" />
        Continue with Google{context === 'signin' && lastLoginMethod === 'google' ? ' (last used)' : ''}
      </button>
      <div className="relative py-2">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-[#ddd6e8]" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-[#f7f4f0] px-3 text-[#6d647c] font-medium">
            {context === 'signup' ? 'or sign up with email' : 'or sign in with email'}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-[100dvh] bg-[#f7f4f0] overflow-x-clip flex flex-col">
      <div className="relative z-10 max-w-md w-full mx-auto my-auto px-6 pt-6 pb-40 sm:pb-44">
        {/* Top brand lockup */}
        <div className="text-center mb-3">
          <div className="flex items-center justify-center gap-2">
            <img
              src={consumedPurpleLogo}
              alt="Consumed"
              className="h-8 w-auto max-w-[calc(100%-3rem)] object-contain"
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
        </div>

        {/* Headline */}
        <div className="text-center mb-5">
          {mode === 'signup' ? (
            signUpStep === 1 ? (
              <>
                <h1
                  className="text-[19px] sm:text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-[#19112b] whitespace-nowrap"
                  style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
                >
                  Entertainment’s official{" "}
                  <span
                    className="italic text-[#6f58c9]"
                    style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
                  >
                    after party.
                  </span>
                </h1>
                <p className="mt-1.5 max-w-[300px] mx-auto text-[13px] leading-snug text-[#5c536b]">
                  The social app for everything you watch, read, listen to &amp; play.
                </p>
              </>
            ) : (
              <>
                <h1
                  className="text-[24px] sm:text-[26px] font-semibold leading-[1.15] tracking-[-0.015em] text-[#19112b]"
                  style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
                >
                  Make it{" "}
                  <span
                    className="italic text-[#6f58c9]"
                    style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
                  >
                    yours.
                  </span>
                </h1>
                <p className="mt-1.5 max-w-[300px] mx-auto text-[13px] leading-snug text-[#5c536b]">
                  Add your name and pick a username to finish signing up.
                </p>
              </>
            )
          ) : (
            <>
              <h1
                className="text-[24px] sm:text-[26px] font-semibold leading-[1.15] tracking-[-0.015em] text-[#19112b]"
                style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
              >
                Welcome{" "}
                <span
                  className="italic text-[#6f58c9]"
                  style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
                >
                  back.
                </span>
              </h1>
              <p className="mt-1.5 text-[13.5px] text-[#5c536b]">
                Your people are already talking.
              </p>
            </>
          )}
        </div>

        {mode === 'signin' ? (
          <div>
            {lastLoginMethod && (
              <div
                className="mb-3 rounded-full border border-[#1d1135]/20 bg-[#f3effa] px-4 py-2 text-center text-xs font-semibold text-[#19112b]"
                data-testid="last-login-method"
              >
                Last time, you signed in with {lastLoginMethodLabels[lastLoginMethod]}
              </div>
            )}

            {renderSocialButtons('signin')}

            <form onSubmit={handleSignIn} className="space-y-2.5">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
              <div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
                  <input
                    id="signin-password"
                    type={showSignInPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="Password"
                    data-testid="input-signin-password"
                    className={inputClasses + " pr-11"}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignInPassword(!showSignInPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6d647c] hover:text-[#19112b] transition-colors"
                    data-testid="button-toggle-signin-password"
                    aria-label={showSignInPassword ? "Hide password" : "Show password"}
                  >
                    {showSignInPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <div className="flex justify-end mt-1.5">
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
              <div className="pt-1">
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
              </div>
            </form>

            <p className="mt-4 text-center text-[13px] text-[#5c536b]">
              New to Consumed?{" "}
              <button
                type="button"
                onClick={() => {
                  setSignUpStep(1);
                  setMode('signup');
                }}
                data-testid="tab-signup"
                className="font-bold text-[#6f58c9] hover:text-[#19112b] transition-colors"
              >
                Create an account.
              </button>
            </p>
          </div>
        ) : signUpStep === 1 ? (
          <div>
            {renderSocialButtons('signup')}

            <form onSubmit={handleSignUpStepOne} noValidate className="space-y-2.5">
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
                <input
                  id="signup-password"
                  type={showSignUpPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  placeholder="Create a password"
                  data-testid="input-signup-password"
                  className={inputClasses + " pr-11"}
                />
                <button
                  type="button"
                  onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#6d647c] hover:text-[#19112b] transition-colors"
                  data-testid="button-toggle-signup-password"
                  aria-label={showSignUpPassword ? "Hide password" : "Show password"}
                >
                  {showSignUpPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <TermsConsentCheckbox
                id="checkbox-signup-terms"
                checked={signUpTermsAccepted}
                onCheckedChange={setSignUpTermsAccepted}
                className="pt-1"
              />
              <div className="pt-1">
                <Button
                  type="submit"
                  className={primaryButtonClasses}
                  disabled={submitting}
                  data-testid="button-signup-continue"
                >
                  Continue <ArrowRight size={16} strokeWidth={2.4} />
                </Button>
              </div>
            </form>

            <p className="mt-4 text-center text-[13px] text-[#5c536b]">
              Already a member?{" "}
              <button
                type="button"
                onClick={() => {
                  setSignUpStep(1);
                  setMode('signin');
                }}
                data-testid="tab-signin"
                className="font-bold text-[#6f58c9] hover:text-[#19112b] transition-colors"
              >
                Sign in.
              </button>
            </p>
          </div>
        ) : (
          <div>
            <form onSubmit={handleSignUp} noValidate className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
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
              <div className="relative">
                <AtSign className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6d647c]" />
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
              <p className="text-[11px] text-[#6d647c] ml-1 -mt-1.5">3-20 characters, letters, numbers, underscores</p>
              <div className="pt-1">
                <Button
                  type="submit"
                  className={primaryButtonClasses}
                  disabled={submitting}
                  data-testid="button-signup"
                >
                  {submitting ? "Creating account..." : <>Create account <ArrowRight size={16} strokeWidth={2.4} /></>}
                </Button>
              </div>
            </form>

            <div className="mt-4 flex items-center justify-center">
              <button
                type="button"
                onClick={() => setSignUpStep(1)}
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#5c536b] hover:text-[#19112b] transition-colors"
                data-testid="button-signup-back"
              >
                <ArrowLeft size={14} />
                Back to email &amp; password
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Vintage characters moved slightly inward at the bottom with matching quote bubbles */}
      <div className="pointer-events-none select-none absolute inset-x-0 bottom-0 mx-auto max-w-md z-0 overflow-hidden h-[162px]">
        <img
          src={bubbleDevastating}
          alt=""
          aria-hidden="true"
          className="absolute left-4 bottom-[96px] w-[132px] sm:w-[144px] h-auto z-10"
        />
        <img
          src={arthurSticker}
          alt=""
          aria-hidden="true"
          className="absolute left-5 -bottom-2 w-[104px] sm:w-[114px] h-auto"
        />

        <img
          src={bubbleInsufferable}
          alt=""
          aria-hidden="true"
          className="absolute right-3 bottom-[96px] w-[146px] sm:w-[158px] h-auto z-10"
        />
        <img
          src={sarahSticker}
          alt=""
          aria-hidden="true"
          className="absolute right-5 -bottom-2 w-[104px] sm:w-[114px] h-auto"
        />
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
