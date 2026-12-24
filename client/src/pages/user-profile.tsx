import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";
import { useState, useEffect, useRef, useMemo } from "react";
import { formatRating } from "@/lib/rating";
import { useAuth } from "@/lib/auth";
import { useLocation, useRoute, Link } from "wouter";
import Navigation from "@/components/navigation";
import { DnaCompletionPrompt } from "@/components/dna-completion-prompt";
import { ProfileTopFive } from "@/components/profile-top-five";
import { ProfileTastePreview } from "@/components/profile-taste-preview";
import ConsumptionTracker from "@/components/consumption-tracker";
import ListShareModal from "@/components/list-share-modal";
import FriendsManager from "@/components/friends-manager";
import CreateRankDialog from "@/components/create-rank-dialog";
import CreateListDialog from "@/components/create-list-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { showMediaAdded, type FinishedReviewRequest } from "@/lib/media-added-confirmation";
import { QuickTrackSheet } from "@/components/quick-track-sheet";
import FeedComposerBar from "@/components/feed-composer-bar";
import {
  buildMyMediaCommentaryIndex,
  getMyMediaCommentary,
  shouldShowReadMore,
  type MyMediaCommentaryPost,
} from "@/lib/my-media-commentary";
import { Star, User, Users, MessageCircle, Share, Play, BookOpen, Music, Film, Tv, Trophy, Heart, Plus, Settings, Calendar, TrendingUp, Clock, Headphones, Sparkles, Brain, Share2, ChevronDown, ChevronUp, CornerUpRight, RefreshCw, Loader2, ChevronLeft, ChevronRight, List, Search, X, LogOut, Mic, Gamepad2, Lock, Upload, HelpCircle, Medal, Flame, Target, BarChart3, Edit2, MoreHorizontal, Activity, MessageSquarePlus, Trash2, Dna, Send, Check, Flag, Ban, Youtube, SlidersHorizontal, LayoutGrid, Forward } from "lucide-react";
import { groupMediaHistory, NO_FINISH_DATE_GROUP } from "@/lib/media-history-groups";
import { MonthlyMediaShareModal } from "@/components/monthly-media-share-modal";
import type { MonthlyRecapFormat, MonthlyRecapMeta } from "@/lib/monthly-media-recap";
import { FeedbackDialog } from "@/components/feedback-dialog";
import { authNavigationIntent } from "@/lib/auth-navigation-intent";
import { getGameAlignment } from "@/lib/identity-feedback";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {
  Avatar,
  AvatarImage,
  AvatarFallback
} from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMutation, useQuery } from "@tanstack/react-query";
import { copyLink, APP_BASE } from "@/lib/share";
import { AuthModal } from "@/components/auth";
import { queryClient } from "@/lib/queryClient";
import { DNALevelBadge, DNAFeatureLock } from "@/components/dna-level-badge";
import { FriendDNAComparison } from "@/components/friend-dna-comparison";
import { FriendDNACompareButton } from "@/components/friend-dna-comparison";
import { QuickAddModal } from "@/components/quick-add-modal";
import { ShareImageSheet } from "@/components/share-image-sheet";
import { RecommendationsGlimpse } from "@/components/recommendations-glimpse";
import { EntertainmentDNAStrip } from "@/components/entertainment-dna-strip";
import { getSupabaseFunctionUrl, supabase, SUPABASE_URL } from "@/lib/supabase";
import { prepareBookArtwork } from "@/lib/book-artwork";
import { loadDnaComparisonFriends } from "@/lib/dna-friend-eligibility";
import { deleteLibraryMedia } from "@/lib/delete-library-media";
import DeleteLibraryMediaDialog from "@/components/delete-library-media-dialog";
import html2canvas from "html2canvas";
import { DnaShareExperience } from "@/components/dna-share-experience";
import { ReportSheet } from "@/components/report-sheet";
import { BlockUserSheet } from "@/components/block-user-sheet";
import { ProfilePhotoEditor } from "@/components/profile-photo-editor";
import { DnaComparisonDeveloping, isDnaComparisonReady } from "@/components/dna-comparison-developing";

const DNA_ARCHETYPE_MAP: Record<string, { displayName: string; oneLiner: string }> = {
  theory_crafter:     { displayName: 'The Theory Crafter',      oneLiner: "You don't just watch. You build cases." },
  comfort_rewatcher:  { displayName: 'The Comfort Rewatcher',   oneLiner: "You know exactly where to go when you need something that feels like home." },
  prestige_detective: { displayName: 'The Prestige Detective',  oneLiner: "You like your stories smart, layered, and a little morally complicated." },
  emotional_binger:   { displayName: 'The Emotional Binger',    oneLiner: "You are here to feel something." },
  first_episode_judge:{ displayName: 'The First Episode Judge', oneLiner: "You know fast. Usually very fast." },
  hidden_gem_hunter:  { displayName: 'The Hidden Gem Hunter',   oneLiner: "You found it before everyone else did." },
  dark_season_devotee:{ displayName: 'The Dark Season Devotee', oneLiner: "Your watchlist is not exactly beach reading." },
  story_sharer:       { displayName: 'The Story Sharer',        oneLiner: "You watch so you can talk about it." },
  slow_burn_devotee:  { displayName: 'The Slow Burn Devotee',   oneLiner: "You trust the process." },
  genre_loyalist:     { displayName: 'The Genre Loyalist',      oneLiner: "You know your lane, and your lane knows you." },
  era_hopper:         { displayName: 'The Era Hopper',          oneLiner: "Your taste has seasons." },
  taste_signaler:     { displayName: 'The Taste Signaler',      oneLiner: "Your ratings mean something." },
  chaos_watcher:      { displayName: 'The Chaos Watcher',       oneLiner: "You love when everything goes off the rails." },
  lore_diver:         { displayName: 'The Lore Diver',          oneLiner: "You do not skim the universe. You enter it." },
  completionist:      { displayName: 'The Completionist',       oneLiner: "If you start the journey, you want to finish it." },
  mood_matcher:       { displayName: 'The Mood Matcher',        oneLiner: "You pick entertainment based on the feeling you need." },
  culture_tracker:    { displayName: 'The Culture Tracker',     oneLiner: "You like knowing what everyone is talking about." },
  nostalgia_keeper:   { displayName: 'The Nostalgia Keeper',    oneLiner: "Your past has a watchlist." },
};

function ExpandableProfileText({ text, dark = false }: { text: string; dark?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const fullText = text.trim();
  const preview = 'You thrive on...';
  const hasMore = fullText.length > 0;
  return (
      <p
        className={dark ? 'text-xs leading-relaxed' : 'text-gray-400 text-xs leading-relaxed'}
        style={dark ? { color: 'rgba(255,255,255,0.6)' } : undefined}
      >
        {expanded ? fullText : preview}
      {hasMore && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className={
            dark
              ? 'ml-1 inline-flex min-h-6 items-center gap-0.5 whitespace-nowrap align-baseline text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200'
              : 'ml-1 inline-flex min-h-6 items-center gap-0.5 whitespace-nowrap align-baseline text-[11px] font-semibold text-purple-500 hover:text-purple-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500'
          }
          style={dark ? { color: 'rgba(196,181,253,0.9)' } : undefined}
        >
          {expanded ? 'Show less' : 'Read More'}
          {expanded ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
        </button>
      )}
      </p>
  );
}

export default function UserProfile() {
  const { user, session, loading, signOut } = useAuth();
  const { toast } = useToast();
  const [location, setLocation] = useLocation();

  // Get user ID from URL using wouter's useRoute
  // Support both /user/:id and /me routes
  const [userMatch, userParams] = useRoute('/user/:id');
  const [meMatch] = useRoute('/me');

  // If we're on /me or params.id is "profile" or not set, use current user's ID (own profile)
  // Otherwise use the ID from the URL
  const viewingUserId = (userMatch && userParams?.id && userParams.id !== 'profile')
    ? userParams.id
    : user?.id;
  const isOwnProfile = meMatch || !userParams?.id || userParams.id === 'profile' || viewingUserId === user?.id;

  // Track if route is still resolving to prevent showing wrong profile
  // Must wait for BOTH userMatch AND userParams.id to be available
  const isRouteResolving = location.startsWith('/user/') && (!userMatch || !userParams?.id);

  // Store return URL for redirect after login
  useEffect(() => {
    if (!user && !loading && userParams?.id) {
      // Store the profile URL they're trying to visit
      authNavigationIntent.capture(window.location.pathname + window.location.search + window.location.hash);
    }
  }, [user, loading, userParams?.id]);
  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);
  const [isDNAExpanded, setIsDNAExpanded] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [selectedListForShare, setSelectedListForShare] = useState<{name: string, items: number, isPublic: boolean} | null>(null);
  const [isDNASurveyOpen, setIsDNASurveyOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isHighlightModalOpen, setIsHighlightModalOpen] = useState(false); // Added state for highlight modal
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [editUsername, setEditUsername] = useState("");
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isSavingProfilePhoto, setIsSavingProfilePhoto] = useState(false);

  // Add Friend states
  const [isAddFriendModalOpen, setIsAddFriendModalOpen] = useState(false);
  const [friendSearchQuery, setFriendSearchQuery] = useState("");
  const [friendSearchResults, setFriendSearchResults] = useState<any[]>([]);
  const [isSearchingFriends, setIsSearchingFriends] = useState(false);
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [friendshipStatus, setFriendshipStatus] = useState<'none' | 'friends' | 'pending_sent' | 'pending_received' | 'loading'>('loading');
  const [friendshipCheckedUserId, setFriendshipCheckedUserId] = useState<string | null>(null);
  const canViewProfile = isOwnProfile || friendshipStatus === 'friends';
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isProfileOptionsOpen, setIsProfileOptionsOpen] = useState(false);
  const [isReportUserOpen, setIsReportUserOpen] = useState(false);
  const [isBlockConfirmOpen, setIsBlockConfirmOpen] = useState(false);

  // Entertainment DNA states
  const [dnaProfileStatus, setDnaProfileStatus] = useState<'loading' | 'no_profile' | 'has_profile' | 'generating'>('loading');
  const [dnaProfileConfirmedMissing, setDnaProfileConfirmedMissing] = useState(false);
  const [isGeneratingProfile, setIsGeneratingProfile] = useState(false);
  const [isSubmittingSurvey, setIsSubmittingSurvey] = useState(false);
  const [dnaProfile, setDnaProfile] = useState<any>(null);
  const [dnaSnapshots, setDnaSnapshots] = useState<any[]>([]);

  // DNA Level states (0=No Survey, 1=DNA Summary (10+ items), 2=Friend Compare (30+ items))
  const [dnaLevel, setDnaLevel] = useState<0 | 1 | 2>(0);
  const [dnaItemCount, setDnaItemCount] = useState(0);
  const [isLoadingDnaLevel, setIsLoadingDnaLevel] = useState(false);

  // DNA tab (own profile) sub-tab and comparison state
  const [dnaActiveTab, setDnaActiveTab] = useState<'dna' | 'compare'>('dna');
  const [friendCompareSearch, setFriendCompareSearch] = useState('');
  const [recommendFriend, setRecommendFriend] = useState<any>(null);
  const [isSendingRec, setIsSendingRec] = useState(false);
  const [recSearchQuery, setRecSearchQuery] = useState('');
  const [recSearchResults, setRecSearchResults] = useState<any[]>([]);
  const [recIsSearching, setRecIsSearching] = useState(false);
  const [recTypeFilter, setRecTypeFilter] = useState<string | null>(null);
  const [dnaSelectedFriendId, setDnaSelectedFriendId] = useState<string | null>(null);
  const [dnaIsComparing, setDnaIsComparing] = useState(false);
  const [dnaComparisonResult, setDnaComparisonResult] = useState<any>(null);
  const [dnaCompareError, setDnaCompareError] = useState<string | null>(null);
  const [dnaIsDownloading, setDnaIsDownloading] = useState(false);
  const [dnaShareSheetOpen, setDnaShareSheetOpen] = useState(false);
  const [profileShareMenuOpen, setProfileShareMenuOpen] = useState(false);
  const [profileHeroSaving, setProfileHeroSaving] = useState(false);
  const profileHeroRef = useRef<HTMLDivElement>(null);
  const [dnaShareImageUrl, setDnaShareImageUrl] = useState<string | null>(null);
  const [dnaShareSheetTitle, setDnaShareSheetTitle] = useState("Your Entertainment DNA");

  // Tracked genre analysis states
  const [trackedGenres, setTrackedGenres] = useState<Record<string, number>>({});
  const [isLoadingTrackedGenres, setIsLoadingTrackedGenres] = useState(false);
  const [trackedGenresLoaded, setTrackedGenresLoaded] = useState(false);

  // Survey states
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [surveyAnswers, setSurveyAnswers] = useState<{ questionId: string; answer: string | string[] }[]>([]);
  const [surveyQuestions, setSurveyQuestions] = useState<any[]>([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);

  // User lists states
  const [userLists, setUserLists] = useState<any[]>([]);
  const [isLoadingLists, setIsLoadingLists] = useState(false);
  const [openMoveDropdown, setOpenMoveDropdown] = useState<string | null>(null);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const [mediaToDelete, setMediaToDelete] = useState<{ id: string; title: string } | null>(null);
  const [userRanks, setUserRanks] = useState<any[]>([]);
  const [isLoadingRanks, setIsLoadingRanks] = useState(false);
  const [showCreateRankDialog, setShowCreateRankDialog] = useState(false);
  const [showCreateListDialog, setShowCreateListDialog] = useState(false);

  // Ref to track current fetch request to prevent stale data
  const currentFetchUserIdRef = useRef<string | null>(null);

  // User stats states
  const [userStats, setUserStats] = useState<any>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(false);

  // User points states
  const [userPoints, setUserPoints] = useState<any>(null);
  const [userRank, setUserRank] = useState<{ global: number; total_users: number } | null>(null);
  const [isLoadingPoints, setIsLoadingPoints] = useState(false);

  // User profile data from custom users table
  const [userProfileData, setUserProfileData] = useState<any>(null);

  // Game predictions states
  const [userPredictionsList, setUserPredictionsList] = useState<any[]>([]);
  const [isLoadingPredictions, setIsLoadingPredictions] = useState(false);
  const [showAllGameHistory, setShowAllGameHistory] = useState(false);

  // Media History filters
  const [mediaHistorySearch, setMediaHistorySearch] = useState("");
  const [mediaHistoryDate, setMediaHistoryDate] = useState<"anytime" | "this-month" | "last-month" | "select-month" | "this-year" | "select-year">("anytime");
  const [mediaHistorySelectedMonth, setMediaHistorySelectedMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [mediaHistorySelectedYear, setMediaHistorySelectedYear] = useState(String(new Date().getFullYear()));
  const [mediaHistoryType, setMediaHistoryType] = useState("all");
  const [mediaHistoryRating, setMediaHistoryRating] = useState("all");
  const [mediaHistoryList, setMediaHistoryList] = useState("Finished");
  const [isMediaFiltersOpen, setIsMediaFiltersOpen] = useState(false);
  const [openFilterDropdown, setOpenFilterDropdown] = useState<'year' | 'month' | 'type' | null>(null);
  const [showAllMediaHistory, setShowAllMediaHistory] = useState(false);
  const [mediaHistoryViewMode, setMediaHistoryViewMode] = useState<MonthlyRecapFormat>("list");
  const [monthlyShareMeta, setMonthlyShareMeta] = useState<MonthlyRecapMeta | null>(null);

  // Import media modal states
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // Highlights state
  const [highlights, setHighlights] = useState<any[]>([]);
  const [isLoadingHighlights, setIsLoadingHighlights] = useState(false);

  // Badges state
  const [userBadges, setUserBadges] = useState<any[]>([]);
  const [isLoadingBadges, setIsLoadingBadges] = useState(false);

  // DNA Recommendations state
  const [dnaRecommendations, setDnaRecommendations] = useState<any[]>([]);
  const [isDnaRecsLoading, setIsDnaRecsLoading] = useState(false);
  const [isDnaRecsGenerating, setIsDnaRecsGenerating] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});
  const [ratingStars, setRatingStars] = useState<Record<string, boolean>>({});
  const [hoveredStar, setHoveredStar] = useState<Record<string, number | null>>({});

  // Creator search states
  const [creatorSearchQuery, setCreatorSearchQuery] = useState("");
  const [creatorSearchResults, setCreatorSearchResults] = useState<any[]>([]);
  const [isSearchingCreators, setIsSearchingCreators] = useState(false);

  // Followed creators state
  const [followedCreators, setFollowedCreators] = useState<any[]>([]);
  const [isLoadingFollowedCreators, setIsLoadingFollowedCreators] = useState(false);
  const [isFollowingCreator, setIsFollowingCreator] = useState<string | null>(null);

  // Section navigation refs and state
  const statsRef = useRef<HTMLDivElement>(null);
  const dnaRef = useRef<HTMLDivElement>(null);
  const dnaSummaryCardRef = useRef<HTMLDivElement>(null);
  const dnaComparisonCardRef = useRef<HTMLDivElement>(null);
  const friendsRef = useRef<HTMLDivElement>(null);
  const listsRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState<string>('dna');
  const [viewerHasSurvey, setViewerHasSurvey] = useState(false);
  const [viewerItemCount, setViewerItemCount] = useState(0);
  const initialSectionSet = useRef(false);
  const [isRegeneratingDna, setIsRegeneratingDna] = useState(false);
  const [dnaEngagement, setDnaEngagement] = useState<{[key: string]: number}>({});
  const [dnaGenreSignals, setDnaGenreSignals] = useState<{signal_value: string, source_count: number}[]>([]);

  const [activitySubFilter, setActivitySubFilter] = useState<'posts' | 'history' | 'bets'>('posts');
  const [listSearch, setListSearch] = useState("");
  // User activity state
  const [userActivity, setUserActivity] = useState<any[]>([]);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);
  const [mediaCommentaryPosts, setMediaCommentaryPosts] = useState<MyMediaCommentaryPost[]>([]);
  const [expandedThoughtIds, setExpandedThoughtIds] = useState<Set<string>>(new Set());
  const [ratingTargetItem, setRatingTargetItem] = useState<any | null>(null);
  const [thoughtTargetItem, setThoughtTargetItem] = useState<any | null>(null);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);

  const fetchMediaCommentary = async (targetUserId?: string) => {
    const uid = targetUserId || viewingUserId;
    if (!uid) return;
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .select('id, content, post_type, media_title, media_type, media_external_id, media_external_source, canonical_media_id, created_at')
        .eq('user_id', uid)
        .not('content', 'is', null)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      setMediaCommentaryPosts((data || []) as MyMediaCommentaryPost[]);
    } catch (error) {
      console.error('Error fetching media commentary:', error);
    }
  };

  const mediaCommentaryIndex = useMemo(
    () => buildMyMediaCommentaryIndex(mediaCommentaryPosts),
    [mediaCommentaryPosts]
  );

  useEffect(() => {
    if (viewingUserId && activeSection === 'all-media') {
      fetchMediaCommentary(viewingUserId);
    }
  }, [activeSection, viewingUserId]);

  const fetchUserActivity = async () => {
    if (!viewingUserId) return;
    setIsLoadingActivity(true);
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .select(`
          *,
          user:public_user_profiles!social_posts_user_id_fkey(*),
          mediaItems:social_post_media(*)
        `)
        .eq('user_id', viewingUserId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUserActivity(data || []);
    } catch (error) {
      console.error('Error fetching user activity:', error);
    } finally {
      setIsLoadingActivity(false);
    }
  };

  useEffect(() => {
    if (!isOwnProfile && !initialSectionSet.current) {
      initialSectionSet.current = true;
      setActiveSection('dna');
    }
    if (isOwnProfile) {
      initialSectionSet.current = false;
    }
  }, [isOwnProfile]);

  useEffect(() => {
    if (activeSection === 'activity' && activitySubFilter === 'posts') {
      fetchUserActivity();
    }
  }, [activeSection, activitySubFilter, viewingUserId]);

  const handleLike = async (postId: string) => {
    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }
    setLikedPosts(prev => {
      const next = new Set(prev);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      return next;
    });
  };

  const toggleComments = (postId: string) => setOpenCommentsPostId(openCommentsPostId === postId ? null : postId);

  // GroupedActivityCard handler for delete
  const deletePostMutation = useMutation({
    mutationFn: async (postId: string) => {
      if (!session?.access_token) throw new Error("Not authenticated");
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/delete-post`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ postId }),
      });
      if (!response.ok) throw new Error("Failed to delete post");
      return response.json();
    },
    onSuccess: () => {
      fetchUserActivity();
      toast({ title: "Post deleted" });
    },
  });

  const [isLoadingBets, setIsLoadingBets] = useState(false);
  const [betsTab, setBetsTab] = useState<'placed' | 'received'>('placed');
  const [userBets, setUserBets] = useState<any[]>([]);
  const [openFilter, setOpenFilter] = useState<'type' | 'year' | 'rating' | 'list' | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isImportHelpOpen, setIsImportHelpOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);

  // Fetch highlights from Supabase
  const fetchHighlights = async () => {
    if (!session?.access_token || !viewingUserId) return;

    setIsLoadingHighlights(true);
    try {
      const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/user-highlights?user_id=${viewingUserId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setHighlights(data.highlights || []);
        console.log('Highlights loaded:', data.highlights);
      } else {
        console.error('Failed to fetch highlights');
        setHighlights([]);
      }
    } catch (error) {
      console.error('Error fetching highlights:', error);
      setHighlights([]);
    } finally {
      setIsLoadingHighlights(false);
    }
  };

  // Fetch user badges
  const fetchBadges = async () => {
    if (!viewingUserId) return;

    setIsLoadingBadges(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
      };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-badges?user_id=${viewingUserId}`, {
        method: 'GET',
        headers,
      });

      if (response.ok) {
        const data = await response.json();
        setUserBadges(data.badges || []);
      } else {
        console.error('Failed to fetch badges');
        setUserBadges([]);
      }
    } catch (error) {
      console.error('Error fetching badges:', error);
      setUserBadges([]);
    } finally {
      setIsLoadingBadges(false);
    }
  };

  // Fetch user bets
  const fetchBets = async (type: 'placed' | 'received' = 'placed') => {
    if (!session?.access_token || !isOwnProfile) return;

    setIsLoadingBets(true);
    try {
      const response = await fetch(
        `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-bets?type=${type}`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.ok) {
        const data = await response.json();
        setUserBets(data.bets || []);
      } else {
        console.error('Failed to fetch bets');
        setUserBets([]);
      }
    } catch (error) {
      console.error('Error fetching bets:', error);
      setUserBets([]);
    } finally {
      setIsLoadingBets(false);
    }
  };

  // Calculate DNA Level from local stats (fallback when edge function isn't deployed)
  // Level 0 = No survey, Level 1 = Survey + 10 items (DNA Summary), Level 2 = Survey + 30 items (Friend Compare)
  const calculateDnaLevelFromStats = (stats: typeof userStats, hasSurvey: boolean) => {
    if (!stats) return { level: 0 as const, itemCount: 0 };

    const totalItems = (stats.moviesWatched || 0) + (stats.tvShowsWatched || 0) +
                       (stats.booksRead || 0) + (stats.gamesPlayed || 0);

    if (!hasSurvey) return { level: 0 as const, itemCount: totalItems };

    let level: 0 | 1 | 2 = 1;
    if (totalItems >= 10) level = 2;

    return { level, itemCount: totalItems };
  };

  // Fetch DNA Level (calculates level based on logged items)
  const fetchDnaLevel = async () => {
    if (!viewingUserId) return;

    setIsLoadingDnaLevel(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
      };
      if (session?.access_token) {
        headers['Authorization'] = `Bearer ${session.access_token}`;
      }

      const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/calculate-dna-level?user_id=${viewingUserId}`, {
        method: 'GET',
        headers,
      });

      if (response.ok) {
        const data = await response.json();
        // Use new 2-level system: 0=No Survey, 1=DNA Summary (10+), 2=Friend Compare (30+)
        const hasSurvey = dnaProfileStatus === 'has_profile';
        const itemsLogged = data.items_logged || 0;
        let newLevel: 0 | 1 | 2 = 0;
        if (hasSurvey && itemsLogged >= 10) newLevel = 2;
        else if (hasSurvey) newLevel = 1;
        setDnaLevel(newLevel);
        setDnaItemCount(itemsLogged);
      } else {
        // Fallback: calculate from local stats
        const hasSurvey = dnaProfileStatus === 'has_profile';
        const { level, itemCount } = calculateDnaLevelFromStats(userStats, hasSurvey);
        setDnaLevel(level);
        setDnaItemCount(itemCount);
      }
    } catch (error) {
      console.error('Error fetching DNA level:', error);
      // Fallback: calculate from local stats
      const hasSurvey = dnaProfileStatus === 'has_profile';
      const { level, itemCount } = calculateDnaLevelFromStats(userStats, hasSurvey);
      setDnaLevel(level);
      setDnaItemCount(itemCount);
    } finally {
      setIsLoadingDnaLevel(false);
    }
  };

  // Add highlight to Supabase
  const addHighlight = async (media: any) => {
    if (!session?.access_token) return;

    try {
      media = await prepareBookArtwork(media, { supabaseUrl: SUPABASE_URL, accessToken: session.access_token });
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/user-highlights', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: media.title,
          creator: media.creator || '',
          media_type: media.type || media.media_type || null,
          image_url: media.image || media.image_url || null,
          description: media.description || null,
          external_id: media.external_id || null,
          external_source: media.external_source || null,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        toast({
          title: "Highlight Added!",
          description: `Added "${media.title}" to your highlights`
        });
        // Refresh highlights from server
        fetchHighlights();
      } else {
        const error = await response.json();
        toast({
          title: "Failed to Add Highlight",
          description: error.error || "Unable to add highlight",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Error adding highlight:', error);
      toast({
        title: "Error",
        description: "An error occurred while adding highlight",
        variant: "destructive"
      });
    }
  };

  // Delete highlight from Supabase
  const deleteHighlight = async (highlightId: string) => {
    if (!session?.access_token) return;

    try {
      const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/user-highlights?id=${highlightId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        toast({
          title: "Highlight Removed",
          description: "Highlight removed successfully"
        });
        // Refresh highlights from server
        fetchHighlights();
      } else {
        const error = await response.json();
        toast({
          title: "Failed to Remove Highlight",
          description: error.error || "Unable to remove highlight",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Error deleting highlight:', error);
      toast({
        title: "Error",
        description: "An error occurred while removing highlight",
        variant: "destructive"
      });
    }
  };

  // Fetch DNA-based recommendations
  const fetchDNARecommendations = async () => {
    if (!session?.access_token || dnaProfileStatus !== 'has_profile') return;

    setIsDnaRecsLoading(true);
    try {
      const response = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-recommendations", {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${session.access_token}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setDnaRecommendations(data.recommendations || []);
        setIsDnaRecsGenerating(data.isGenerating || false);
      }
    } catch (error) {
      console.error('Error fetching DNA recommendations:', error);
    } finally {
      setIsDnaRecsLoading(false);
    }
  };

  // DNA comparison friends query (for own profile DNA tab)
  const { data: dnaCompareFriends = [], isLoading: isLoadingDnaFriends } = useQuery({
    queryKey: ['dna-compare-friends', user?.id],
    queryFn: async () => {
      if (!session?.access_token || !user?.id) return [];
      return loadDnaComparisonFriends(user.id, session.access_token);
    },
    enabled: !!session?.access_token && !!user?.id && isOwnProfile && dnaLevel >= 2,
    staleTime: 60000,
  });

  const dnaEligibleFriends = dnaCompareFriends.filter((f: any) => f.isEligible);
  const dnaAlmostEligibleFriends = dnaCompareFriends.filter((f: any) => !f.isEligible && f.itemCount > 0);
  const dnaSelectedFriend = dnaCompareFriends.find((f: any) => f.id === dnaSelectedFriendId);
  const dnaCanCompare = dnaProfileStatus === 'has_profile' && dnaLevel >= 2;

  const [isComparingWithProfileFriend, setIsComparingWithProfileFriend] = useState(false);

  // Pairwise comparisons stay private. Open the dedicated comparison surface.
  const handleCompareFromFriendProfile = async () => {
    if (!session?.access_token || !user?.id || !viewingUserId) return;
    setIsComparingWithProfileFriend(true);
    setLocation(`/dna?tab=compare&friend=${encodeURIComponent(viewingUserId)}`);
  };

  const handleDnaSelectFriend = async (friendId: string) => {
    if (!session?.access_token || !dnaCanCompare) return;
    if (dnaSelectedFriendId === friendId) {
      setDnaSelectedFriendId(null);
      setDnaComparisonResult(null);
      setDnaCompareError(null);
      return;
    }
    setDnaSelectedFriendId(friendId);
    setDnaIsComparing(true);
    setDnaCompareError(null);
    setDnaComparisonResult(null);
    try {
      const response = await fetch(getSupabaseFunctionUrl("compare-dna-friend"), {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ friend_id: friendId }),
      });
      if (response.ok) {
        setDnaComparisonResult(await response.json());
      } else {
        const err = await response.json();
        setDnaCompareError(err.error || 'Failed to compare DNA');
      }
    } catch {
      setDnaCompareError('Failed to compare DNA');
    } finally {
      setDnaIsComparing(false);
    }
  };

  const handleDnaDownloadSummary = async () => {
    if (!dnaSummaryCardRef.current) {
      toast({ title: "Share card unavailable", description: "Please try again in a moment.", variant: "destructive" });
      return;
    }
    setDnaIsDownloading(true);
    try {
      const canvas = await html2canvas(dnaSummaryCardRef.current, { scale: 3, useCORS: true, backgroundColor: null });
      setDnaShareImageUrl(canvas.toDataURL('image/png'));
      setDnaShareSheetTitle("Your Entertainment DNA");
      setDnaShareSheetOpen(true);
    } catch {
      toast({ title: "Error", description: "Could not generate image", variant: "destructive" });
    } finally {
      setDnaIsDownloading(false);
    }
  };

  // Lightweight refresh: just re-fetches the saved profile (no AI regeneration).
  const [isRefreshingDna, setIsRefreshingDna] = useState(false);
  const handleRefreshDna = async () => {
    if (isRefreshingDna) return;
    setIsRefreshingDna(true);
    try {
      await fetchDnaProfile();
    } finally {
      setIsRefreshingDna(false);
    }
  };

  const handleRegenerateDna = async () => {
    if (!session?.access_token) return;
    setIsRegeneratingDna(true);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const res = await fetch(`${supabaseUrl}/functions/v1/generate-dna-profile-v2`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to regenerate');
      await fetchDnaProfile();
    } catch (err: any) {
      toast({ title: 'Regeneration failed', description: err.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setIsRegeneratingDna(false);
    }
  };

  const handleDnaShareSummary = async () => {
    if (navigator.share && dnaProfile) {
      try {
        await navigator.share({ title: 'My Entertainment DNA', text: `I'm a "${dnaProfile.label}" - ${dnaProfile.tagline}. Check out my entertainment DNA on Consumed!`, url: APP_BASE });
      } catch {
        navigator.clipboard.writeText(`I'm a "${dnaProfile?.label}" - ${dnaProfile?.tagline}. Check out my entertainment DNA on Consumed!`);
        toast({ title: "Copied!", description: "Share text copied to clipboard" });
      }
    } else {
      navigator.clipboard.writeText(`I'm a "${dnaProfile?.label}" - ${dnaProfile?.tagline}. Check out my entertainment DNA on Consumed!`);
      toast({ title: "Copied!", description: "Share text copied to clipboard" });
    }
  };

  const handleDnaDownloadComparison = async () => {
    if (!dnaComparisonCardRef.current || !isDnaComparisonReady(dnaComparisonResult)) return;
    try {
      const canvas = await html2canvas(dnaComparisonCardRef.current, { scale: 3, backgroundColor: '#ffffff' });
      setDnaShareImageUrl(canvas.toDataURL('image/png'));
      setDnaShareSheetTitle("DNA Match");
      setDnaShareSheetOpen(true);
    } catch {
      toast({ title: "Error", description: "Could not generate image", variant: "destructive" });
    }
  };

  const handleDnaNudgeFriend = async (friend: any) => {
    const itemsNeeded = Math.max(0, 10 - friend.itemCount);
    const message = friend.hasSurvey
      ? `Hey ${friend.user_name}! I want to compare our Entertainment DNA on Consumed, but you need to log ${itemsNeeded} more items first. ${APP_BASE}`
      : `Hey ${friend.user_name}! I want to compare our Entertainment DNA on Consumed! Complete your Entertainment DNA and log 10 items so we can see how compatible our taste is! ${APP_BASE}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Compare our Entertainment DNA!', text: message }); }
      catch { await navigator.clipboard.writeText(message); toast({ title: "Copied!", description: "Share message copied to clipboard" }); }
    } else {
      await navigator.clipboard.writeText(message);
      toast({ title: "Copied!", description: "Share message copied to clipboard" });
    }
  };

  useEffect(() => {
    if (!recommendFriend) return;
    if (recSearchQuery.trim().length < 2) {
      setRecSearchResults([]);
      return;
    }
    const debounce = setTimeout(async () => {
      setRecIsSearching(true);
      try {
        const response = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/media-search", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({
            query: recSearchQuery.trim(),
            ...(recTypeFilter ? { type: recTypeFilter } : {}),
          }),
        });
        if (!response.ok) throw new Error("Search failed");
        const data = await response.json();
        setRecSearchResults(data.results || []);
      } catch (err) {
        console.error("Recommend media search error:", err);
        setRecSearchResults([]);
      } finally {
        setRecIsSearching(false);
      }
    }, 300);
    return () => clearTimeout(debounce);
  }, [recSearchQuery, recTypeFilter, recommendFriend]);

  const closeRecommendDialog = () => {
    setRecommendFriend(null);
    setRecSearchQuery('');
    setRecSearchResults([]);
    setRecTypeFilter(null);
  };

  const handleSendRecommendation = async (media: any) => {
    if (!user?.id || !recommendFriend) return;
    setIsSendingRec(true);
    try {
      if (session?.access_token) {
        media = await prepareBookArtwork(media, { supabaseUrl: SUPABASE_URL, accessToken: session.access_token });
      }
      const senderName = user.user_metadata?.display_name || user.email?.split('@')[0] || 'A friend';
      const { error } = await supabase.from('notifications').insert({
        user_id: recommendFriend.id,
        type: 'recommendation',
        triggered_by_user_id: user.id,
        message: `${senderName} recommends "${media.title}"${media.type ? ` (${media.type})` : ''}${media.creator ? ` by ${media.creator}` : ''}`,
        read: false,
        metadata: {
          title: media.title,
          type: media.type || null,
          creator: media.creator || null,
          image_url: media.poster_url || media.image || null,
          external_id: media.external_id || null,
          external_source: media.external_source || null,
        },
      });
      if (error) throw error;
      toast({ title: "Recommendation sent!", description: `${recommendFriend.user_name} will see "${media.title}" in their notifications.` });
      closeRecommendDialog();
    } catch (err) {
      console.error('Send recommendation failed:', err);
      toast({ title: "Error", description: "Could not send recommendation", variant: "destructive" });
    } finally {
      setIsSendingRec(false);
    }
  };

  const getDnaMatchColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-amber-600';
    return 'text-purple-600';
  };

  // Add to list mutation
  const addDNARecommendationMutation = useMutation({
    mutationFn: async ({ recommendation, listType }: { recommendation: any; listType: string }) => {
      if (!session?.access_token) {
        throw new Error("Authentication required");
      }

      const isCustomList = userLists.some((list: any) => list.id === listType && list.isCustom);
      const endpoint = isCustomList
        ? "https://mahpgcogwpawvviapqza.supabase.co/functions/v1/add-to-custom-list"
        : "https://mahpgcogwpawvviapqza.supabase.co/functions/v1/track-media";

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          media: {
            title: recommendation.title,
            mediaType: recommendation.media_type,
            creator: recommendation.creator,
            imageUrl: recommendation.image_url,
            externalId: recommendation.external_id,
            externalSource: recommendation.external_source,
            description: recommendation.description,
          },
          rating: null,
          review: null,
          ...(isCustomList ? { customListId: listType } : { listType: listType }),
          ...(!isOwnProfile && viewingUserId ? { attribution: { ownerUserId: viewingUserId, sourceType: "profile" } } : {}),
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Add recommendation error response:', response.status, errorText);
        throw new Error(`Failed to add recommendation: ${response.status} - ${errorText}`);
      }
      return response.json();
    },
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'], exact: true });
      fetchUserLists();
      showMediaAdded({ title: variables.recommendation.title, listName: variables.listType });
    },
    onError: (error) => {
      toast({
        title: "Failed to add recommendation",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  // Rate recommendation mutation
  const rateDNARecommendationMutation = useMutation({
    mutationFn: async ({ recommendation, rating }: { recommendation: any; rating: number }) => {
      if (!session?.access_token) {
        throw new Error('Not authenticated');
      }

      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/rate-media', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          media_external_id: recommendation.external_id,
          media_external_source: recommendation.external_source,
          media_title: recommendation.title,
          media_type: recommendation.media_type || recommendation.type,
          rating: rating,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to rate item');
      }
      return response.json();
    },
    onSuccess: (data, variables) => {
      const uniqueId = `${variables.recommendation.external_source}-${variables.recommendation.external_id}`;
      setRatingStars(prev => ({ ...prev, [uniqueId]: false }));
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to submit rating. Please try again.",
        variant: "destructive",
      });
    },
  });

  // Move item to different list mutation
  const moveToListMutation = useMutation({
    mutationFn: async ({ itemId, targetList, listName }: { itemId: string; targetList: string; listName: string }) => {
      if (!session?.access_token) throw new Error('Not authenticated');

      const response = await fetch(
        'https://mahpgcogwpawvviapqza.supabase.co/functions/v1/move-item-to-list',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            item_id: itemId,
            target_list: targetList,
            client_event_id: crypto.randomUUID(),
          }),
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to move item');
      }
      return { ...await response.json(), listName };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
      fetchUserLists(viewingUserId);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to move item", variant: "destructive" });
    },
  });

  const deleteLibraryMutation = useMutation({
    mutationFn: async ({ itemId, ownerId }: { itemId: string; ownerId: string }) => {
      if (!isOwnProfile || !session?.access_token || !ownerId
        || session.user.id !== ownerId || viewingUserId !== ownerId) {
        throw new Error('You can only delete media from your own library.');
      }
      return deleteLibraryMedia(supabase, itemId);
    },
    onSuccess: (data, variables) => {
      setMediaToDelete(null);
      if (viewingUserId === variables.ownerId) {
        const removed = new Set(data.deleted_list_item_ids);
        setUserLists(lists => lists.map(list => ({
          ...list, items: (list.items || []).filter((item: any) => !removed.has(item.id)),
        })));
        setTrackedGenres({});
        setTrackedGenresLoaded(false);
        fetchUserLists(variables.ownerId);
        fetchUserStats();
      }
      // Ratings and posts appear in several cached surfaces, not just My Media.
      queryClient.invalidateQueries();
      toast({ title: 'Deleted from My Media', description: 'Removed from all lists, including your rating and posts.' });
    },
  });

  // Media search states for highlights
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedMedia, setSelectedMedia] = useState<any>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(["All Media"]);

  // Categories for media search
  const categories = ["All Media", "Movies", "TV Shows", "Books", "Music", "Podcasts", "Games", "Sports", "YouTube"];

  // Search mutation using React Query pattern
  const searchMutation = {
    isPending: false,
    mutate: async () => {
      // Search functionality will be implemented
    }
  };

  // Perform search function
  const performSearch = async () => {
    if (!searchQuery.trim() || !session?.access_token) return;

    try {
      setSearchResults([]);
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/media-search', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: searchQuery,
          type: selectedCategories.includes("All Media") ? null :
                selectedCategories.includes("Movies") ? "movie" :
                selectedCategories.includes("TV Shows") ? "tv" :
                selectedCategories.includes("Books") ? "book" :
                selectedCategories.includes("Music") ? "music" :
                selectedCategories.includes("Podcasts") ? "podcast" :
                selectedCategories.includes("Games") ? "game" :
                selectedCategories.includes("Sports") ? "sports" :
                selectedCategories.includes("YouTube") ? "youtube" : null
        })
      });

      if (response.ok) {
        const data = await response.json();
        setSearchResults(data.results || []);
      } else {
        console.error('Search failed:', response.status);
        toast({
          title: "Search Failed",
          description: "Unable to search for media. Please try again.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Search error:', error);
      toast({
        title: "Search Error",
        description: "An error occurred while searching. Please try again.",
        variant: "destructive"
      });
    }
  };

  // Auto-search as user types (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.trim()) {
        performSearch();
      } else {
        setSearchResults([]);
      }
    }, 500); // 500ms delay after user stops typing

    return () => clearTimeout(timer);
  }, [searchQuery, selectedCategories]);

  // Auto-search creators as user types (debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (creatorSearchQuery.trim()) {
        searchCreators(creatorSearchQuery);
      } else {
        setCreatorSearchResults([]);
      }
    }, 500); // 500ms delay after user stops typing

    return () => clearTimeout(timer);
  }, [creatorSearchQuery]);

  // Search for friends
  const searchFriends = async (query: string) => {
    if (!query || query.length < 2 || !session?.access_token) {
      setFriendSearchResults([]);
      return;
    }

    setIsSearchingFriends(true);
    try {
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/manage-friendships', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'searchUsers',
          query: query
        })
      });

      if (response.ok) {
        const data = await response.json();
        setFriendSearchResults(data.users || []);
      } else {
        toast({
          title: "Search Failed",
          description: "Unable to search for users.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Friend search error:', error);
      toast({
        title: "Search Error",
        description: "An error occurred while searching.",
        variant: "destructive"
      });
    } finally {
      setIsSearchingFriends(false);
    }
  };

  // Search for creators
  const searchCreators = async (query: string) => {
    if (!query || query.trim().length < 2 || !session?.access_token) {
      setCreatorSearchResults([]);
      return;
    }

    setIsSearchingCreators(true);
    try {
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/search-creators', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: query.trim() })
      });

      if (response.ok) {
        const data = await response.json();
        setCreatorSearchResults(data.results || []);
      } else {
        console.error('Creator search failed:', response.status);
      }
    } catch (error) {
      console.error('Creator search error:', error);
    } finally {
      setIsSearchingCreators(false);
    }
  };

  // Fetch followed creators
  const fetchFollowedCreators = async () => {
    if (!session?.access_token) return;

    setIsLoadingFollowedCreators(true);
    try {
      const { data, error } = await supabase
        .from('followed_creators')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching followed creators:', error);
      } else {
        setFollowedCreators(data || []);
      }
    } catch (error) {
      console.error('Error fetching followed creators:', error);
    } finally {
      setIsLoadingFollowedCreators(false);
    }
  };

  // Follow or unfollow a creator
  const handleFollowCreator = async (creator: any, action: 'follow' | 'unfollow') => {
    if (!session?.access_token) return;

    const creatorKey = `${creator.external_source}-${creator.external_id}`;
    setIsFollowingCreator(creatorKey);

    try {
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/follow-creator', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action,
          creatorName: creator.name,
          creatorRole: creator.role,
          creatorImage: creator.image || null,
          externalId: creator.external_id,
          externalSource: creator.external_source
        })
      });

      if (response.ok) {
        toast({
          title: action === 'follow' ? "Following!" : "Unfollowed",
          description: action === 'follow'
            ? `You're now following ${creator.name}`
            : `You unfollowed ${creator.name}`,
        });
        // Refresh the followed creators list
        fetchFollowedCreators();
      } else {
        const data = await response.json();
        toast({
          title: "Error",
          description: data.error || "Unable to update following status.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error('Error following/unfollowing creator:', error);
      toast({
        title: "Error",
        description: "An error occurred. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsFollowingCreator(null);
    }
  };

  // Helper to check if a creator is already followed
  const isCreatorFollowed = (creator: any) => {
    return followedCreators.some(fc =>
      fc.external_id === creator.external_id &&
      fc.external_source === creator.external_source
    );
  };

  const sendFriendRequest = async (friendId: string) => {
    if (!session?.access_token) return;

    setIsSendingRequest(true);
    try {
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/manage-friendships', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          action: 'sendRequest',
          friendId: friendId
        })
      });

      if (response.ok) {
        toast({
          title: "Request Sent!",
          description: "Friend request sent successfully.",
        });
        // Clear search results and close modal
        setFriendSearchResults([]);
        setFriendSearchQuery("");
        setIsAddFriendModalOpen(false);
        // Refresh friendship status
        checkFriendshipStatus();
      } else {
        const data = await response.json();
        const msg = data.error || "";
        if (msg.includes('Already friends') || msg.includes('duplicate key') || msg.includes('unique constraint')) {
          toast({
            title: "Already friends!",
            description: "You're already connected with this person.",
          });
        } else if (msg.includes('already sent') || msg.includes('Friend request already')) {
          toast({
            title: "Request already sent",
            description: "Your friend request is pending.",
          });
        } else {
          toast({
            title: "Request Failed",
            description: msg || "Unable to send friend request.",
            variant: "destructive"
          });
        }
      }
    } catch (error) {
      console.error('Send friend request error:', error);
      toast({
        title: "Request Error",
        description: "An error occurred while sending request.",
        variant: "destructive"
      });
    } finally {
      setIsSendingRequest(false);
    }
  };

  // Check friendship status
  const checkFriendshipStatus = async () => {
    if (!session?.access_token || !viewingUserId || isOwnProfile) {
      setFriendshipStatus('none');
      setFriendshipCheckedUserId(viewingUserId || null);
      return;
    }

    const checkedUserId = viewingUserId;
    setFriendshipStatus('loading');
    setFriendshipCheckedUserId(null);
    try {
      // Check if they're already friends (accepted status)
      const { data: friendships, error: friendsError } = await supabase
        .from('friendships')
        .select('*')
        .or(`and(user_id.eq.${user?.id},friend_id.eq.${viewingUserId}),and(user_id.eq.${viewingUserId},friend_id.eq.${user?.id})`)
        .eq('status', 'accepted');

      if (friendsError) {
        console.error('Error checking friendships:', friendsError);
        setFriendshipStatus('none');
        return;
      }

      if (friendships && friendships.length > 0) {
        setFriendshipStatus('friends');
        return;
      }

      // Check if there's a pending request I sent
      const { data: sentRequests, error: sentError } = await supabase
        .from('friendships')
        .select('*')
        .eq('user_id', user?.id)
        .eq('friend_id', viewingUserId)
        .eq('status', 'pending');

      if (sentError) {
        console.error('Error checking sent requests:', sentError);
      }

      if (sentRequests && sentRequests.length > 0) {
        setFriendshipStatus('pending_sent');
        return;
      }

      // Check if there's a pending request they sent me
      const { data: receivedRequests, error: receivedError } = await supabase
        .from('friendships')
        .select('*')
        .eq('user_id', viewingUserId)
        .eq('friend_id', user?.id)
        .eq('status', 'pending');

      if (receivedError) {
        console.error('Error checking received requests:', receivedError);
      }

      if (receivedRequests && receivedRequests.length > 0) {
        setFriendshipStatus('pending_received');
        return;
      }

      // No relationship exists
      setFriendshipStatus('none');
    } catch (error) {
      console.error('Error checking friendship status:', error);
      setFriendshipStatus('none');
    } finally {
      setFriendshipCheckedUserId(checkedUserId);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.filter-dropdown-container')) {
        setOpenFilterDropdown(null);
      }
    };

    if (openFilterDropdown) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [openFilterDropdown]);

  // Fetch user profile data from custom users table
  useEffect(() => {
    let cancelled = false;
    const fetchUserProfile = async () => {
      if (!session?.access_token || !viewingUserId) return;

      try {
        // Retry logic for newly created users
        let retries = 3;
        let data = null;
        let error = null;

        while (retries > 0 && !data) {
          const result = await supabase
            .from('public_user_profiles')
            .select('id, user_name, first_name, last_name, display_name, avatar')
            .eq('id', viewingUserId)
            .single();

          data = result.data;
          error = result.error;

          if (error || !data) {
            retries--;
            if (retries > 0) {
              await new Promise(resolve => setTimeout(resolve, 500));
            }
          }
        }

        if (!cancelled && !error && data) {
          console.log('✅ User profile data loaded successfully:', data);
          setUserProfileData(data);
        } else {
          console.error('❌ Failed to load user profile after retries:', error);
          console.log('User ID being queried:', viewingUserId);
          console.log('Auth user metadata:', user?.user_metadata);
        }
      } catch (error) {
        console.error('Error fetching user profile:', error);
      }
    };

    fetchUserProfile();
    return () => {
      cancelled = true;
    };
  }, [session?.access_token, viewingUserId]);

  // Clear state when switching profiles to avoid showing stale data
  useEffect(() => {
    // Reset all profile-specific state when viewingUserId changes
    setUserLists([]);
    setUserRanks([]);
    setUserStats(null);
    setUserPoints(null);
    setDnaProfile(null);
    setDnaProfileStatus('loading');
    setDnaProfileConfirmedMissing(false);
    setDnaLevel(0);
    setDnaItemCount(0);
    setHighlights([]);
    setUserBadges([]);
    setUserProfileData(null);
    setFriendshipStatus('loading');
    setFriendshipCheckedUserId(null);
    setIsProfileOptionsOpen(false);
    setIsReportUserOpen(false);
    setIsBlockConfirmOpen(false);
  }, [viewingUserId]);

  // Viewer's own compare eligibility (survey + items) when viewing a friend
  useEffect(() => {
    if (isOwnProfile || !user?.id) return;
    supabase
      .from('dna_profiles')
      .select('id')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => setViewerHasSurvey(!!data));
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
    };
    if (session?.access_token) headers['Authorization'] = `Bearer ${session.access_token}`;
    fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/calculate-dna-level?user_id=${user.id}`, { headers })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setViewerItemCount(data.items_logged || 0); })
      .catch(() => {});
  }, [isOwnProfile, user?.id, session?.access_token]);

  // Fetch DNA engagement and genre signals when DNA tab is active
  useEffect(() => {
    if (viewingUserId && activeSection === 'dna') {
      supabase
        .from('user_dna_signals')
        .select('signal_value, source_count')
        .eq('user_id', viewingUserId)
        .eq('signal_type', 'engagement')
        .then(({ data }) => {
          if (data) {
            const map: {[key: string]: number} = {};
            data.forEach((r: any) => { map[r.signal_value] = r.source_count; });
            setDnaEngagement(map);
          }
        });
      supabase
        .from('user_dna_signals')
        .select('signal_value, source_count')
        .eq('user_id', viewingUserId)
        .eq('signal_type', 'genre')
        .order('source_count', { ascending: false })
        .limit(10)
        .then(({ data }) => {
          if (data) setDnaGenreSignals(data);
        });
    }
  }, [isOwnProfile, viewingUserId, activeSection]);

  // Resolve friendship before loading another member's private profile content.
  useEffect(() => {
    if (session?.access_token && viewingUserId && !isRouteResolving) {
      if (isOwnProfile) {
        fetchDnaProfile();
        fetchUserLists(viewingUserId);
        fetchUserRanks(viewingUserId);
        fetchUserStats();
        fetchUserPoints();
        fetchUserPredictions();
        fetchHighlights();
        fetchBadges();
        fetchDnaLevel();
        fetchFollowedCreators();
      } else {
        checkFriendshipStatus();
      }
    }
  }, [session?.access_token, viewingUserId, isRouteResolving, isOwnProfile]);

  useEffect(() => {
    if (!session?.access_token || !viewingUserId || isOwnProfile || friendshipStatus !== 'friends') return;
    fetchDnaProfile();
    fetchUserLists(viewingUserId);
    fetchUserRanks(viewingUserId);
    fetchUserStats();
    fetchUserPoints();
    fetchUserPredictions();
    fetchHighlights();
    fetchBadges();
    fetchDnaLevel();
  }, [session?.access_token, viewingUserId, isOwnProfile, friendshipStatus]);

  // Refresh lists when media is tracked from anywhere (e.g. nav "+" button)
  useEffect(() => {
    const handleMediaTracked = () => {
      fetchUserLists(viewingUserId);
      fetchMediaCommentary(viewingUserId);
    };
    window.addEventListener('consumed:media-tracked', handleMediaTracked);
    return () => window.removeEventListener('consumed:media-tracked', handleMediaTracked);
  }, [viewingUserId, session?.access_token]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isInvite = params.get('ref') === 'invite';
    if (!isInvite) return;

    const inviteKey = `invite_handled_${viewingUserId}`;
    if (sessionStorage.getItem(inviteKey)) {
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (!session?.access_token || !viewingUserId || isOwnProfile || friendshipStatus === 'loading') return;

    if (friendshipStatus === 'none') {
      sessionStorage.setItem(inviteKey, 'true');
      window.history.replaceState({}, '', window.location.pathname);
      sendFriendRequest(viewingUserId);
    } else {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [friendshipStatus, isOwnProfile, viewingUserId, session?.access_token]);

  // Fetch DNA recommendations when DNA profile exists
  useEffect(() => {
    if (session?.access_token && dnaProfileStatus === 'has_profile' && isOwnProfile) {
      fetchDNARecommendations();
    }
  }, [session?.access_token, dnaProfileStatus, isOwnProfile]);

  // Update DNA level from local stats when userStats loads (always prefer higher count)
  useEffect(() => {
    if (userStats) {
      const hasSurvey = dnaProfileStatus === 'has_profile';
      const { level, itemCount } = calculateDnaLevelFromStats(userStats, hasSurvey);
      // Always use local calculation if it's higher (more accurate than edge function)
      if (itemCount > dnaItemCount) {
        setDnaLevel(level);
        setDnaItemCount(itemCount);
      }
    }
  }, [userStats, dnaItemCount, dnaProfileStatus]);

  // Reset tracked genres when viewing a different user or when lists change
  useEffect(() => {
    setTrackedGenres({});
    setTrackedGenresLoaded(false);
  }, [viewingUserId]);

  // Fetch bets when switching to the bets filter or changing bets tab
  useEffect(() => {
    if (activitySubFilter === 'bets' && isOwnProfile && session?.access_token) {
      fetchBets(betsTab);
    }
  }, [activitySubFilter, betsTab, isOwnProfile]);

  // Create a stable fingerprint of list items to detect any changes (not just length)
  const listItemsFingerprint = useMemo(() => {
    const items = userLists.flatMap(list =>
      (list.items || []).map((item: any) => `${item.id}-${item.media_id}-${item.updated_at || ''}`)
    );
    return items.sort().join('|');
  }, [userLists]);

  // Recompute tracked genres when list items change (including swaps/edits, not just length)
  useEffect(() => {
    if (trackedGenresLoaded && listItemsFingerprint.length > 0) {
      // Reset to trigger re-fetch when list contents change
      setTrackedGenresLoaded(false);
    }
  }, [listItemsFingerprint]);

  // Fetch tracked genres when userLists loads (for genre comparison in DNA card)
  useEffect(() => {
    if (userLists.length > 0 && !trackedGenresLoaded && !isLoadingTrackedGenres && dnaProfileStatus === 'has_profile') {
      fetchTrackedGenres();
    }
  }, [userLists, trackedGenresLoaded, isLoadingTrackedGenres, dnaProfileStatus]);

  // Handle URL tab parameter to switch to specific tab
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const tab = urlParams.get('tab');

    if (tab) {
      // Map 'lists' to 'collections' for backward compatibility
      const validTabs = ['stats', 'friends', 'collections', 'activity', 'dna'];
      const normalizedTab = tab === 'lists' ? 'collections' : tab;
      if (validTabs.includes(normalizedTab)) {
        setActiveSection(normalizedTab);
      }
    }
  }, []);

  // Handle save profile
  const handleSaveProfile = async () => {
    if (!session?.access_token || !user) {
      toast({
        title: "Error",
        description: "You must be logged in to edit your profile",
        variant: "destructive"
      });
      return;
    }
    const firstName = editFirstName.trim();
    const lastName = editLastName.trim();
    const normalizedUsername = editUsername.trim().replace(/^@+/, "").toLowerCase();
    if (!firstName || !lastName) {
      toast({
        title: "Name required",
        description: "Please enter your first and last name.",
        variant: "destructive",
      });
      return;
    }
    if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
      toast({
        title: "Invalid username",
        description: "Username must be 3–20 characters using only letters, numbers, and underscores.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingProfile(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-profile`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            first_name: firstName,
            last_name: lastName,
            username: normalizedUsername,
          }),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Failed to update profile.");

      const savedUsername = result.profile?.user_name || normalizedUsername;
      setUserProfileData((current: any) => ({
        ...current,
        user_name: savedUsername,
        first_name: firstName,
        last_name: lastName,
        display_name: `${firstName} ${lastName}`,
      }));

      // Success!
      toast({
        title: "Profile Updated",
        description: "Your profile has been updated successfully"
      });

      // Close modal - no reload needed!
      setIsEditProfileOpen(false);

    } catch (error) {
      console.error('Save profile error:', error);
      toast({
        title: "Update Failed",
        description: error instanceof Error ? error.message : "Failed to update profile. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const refreshAvatarConsumers = async () => {
    if (!user?.id) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['nav-avatar', user.id] }),
      queryClient.invalidateQueries({ queryKey: ['people-affinity'] }),
      queryClient.invalidateQueries({ queryKey: ['people-friends'] }),
      queryClient.invalidateQueries({ queryKey: ['friends'] }),
      queryClient.invalidateQueries({ queryKey: ['pending-requests'] }),
      queryClient.invalidateQueries({ queryKey: ['user-search'] }),
      queryClient.invalidateQueries({ queryKey: ['who-reacted'] }),
      queryClient.invalidateQueries({ queryKey: ['leaderboard-feed'] }),
      queryClient.invalidateQueries({ queryKey: ['social-feed'] }),
    ]);
  };

  const saveAvatarRequest = async (body: FormData | { action: "remove-avatar" }) => {
    if (!session?.access_token) throw new Error("You must be logged in to change your photo.");
    const isFormData = body instanceof FormData;
    const response = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/complete-profile`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          ...(!isFormData ? { "Content-Type": "application/json" } : {}),
        },
        body: isFormData ? body : JSON.stringify(body),
      },
    );
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "We couldn't update your profile photo.");
    return result as { avatar_url: string | null };
  };

  const handleProfilePhotoUpload = async (photo: Blob) => {
    if (!user?.id) throw new Error("You must be logged in to change your photo.");
    setIsSavingProfilePhoto(true);
    try {
      const formData = new FormData();
      formData.set("action", "upload-avatar");
      formData.set("photo", photo, photo.type === "image/jpeg" ? "profile.jpg" : "profile.webp");
      const { avatar_url: avatarUrl } = await saveAvatarRequest(formData);
      setUserProfileData((current: any) => ({ ...current, avatar: avatarUrl }));
      await supabase.auth.refreshSession();
      await refreshAvatarConsumers();
      toast({ title: "Profile photo updated", description: "Your new photo is now visible across Consumed." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "We couldn't upload your photo.";
      toast({ title: "Photo upload failed", description: message, variant: "destructive" });
      throw new Error(message);
    } finally {
      setIsSavingProfilePhoto(false);
    }
  };

  const handleProfilePhotoRemove = async () => {
    if (!user?.id) return;
    setIsSavingProfilePhoto(true);
    try {
      await saveAvatarRequest({ action: "remove-avatar" });
      setUserProfileData((current: any) => ({ ...current, avatar: null }));
      await supabase.auth.refreshSession();
      await refreshAvatarConsumers();
      toast({ title: "Profile photo removed" });
    } catch (error) {
      toast({
        title: "Couldn't remove photo",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSavingProfilePhoto(false);
    }
  };

  // Fetch user lists from Supabase edge function
  const fetchUserLists = async (targetUserId?: string) => {
    const userId = targetUserId || viewingUserId;
    if (!session?.access_token || !userId) return;

    // Track which user we're fetching for to prevent stale data
    currentFetchUserIdRef.current = userId;
    console.log('🔄 FETCHING LISTS for userId:', userId);
    setIsLoadingLists(true);
    try {
      const url = `https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-lists-with-media?user_id=${userId}`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      // Check if this is still the current request before updating state
      if (currentFetchUserIdRef.current !== userId) {
        console.log('⏭️ Skipping stale lists response for', userId, '- current is', currentFetchUserIdRef.current);
        return;
      }

      if (response.ok) {
        const data = await response.json();
        console.log('📋 Lists loaded for', userId, '- count:', data.lists?.length);
        console.log('📋 Lists data sample:', data.lists?.slice(0, 3).map((l: any) => ({ title: l.title, itemCount: l.items?.length })));
        setUserLists(data.lists || []);
      } else {
        console.error('Failed to fetch user lists');
        setUserLists([]);
      }
    } catch (error) {
      console.error('Error fetching user lists:', error);
      if (currentFetchUserIdRef.current === userId) {
        setUserLists([]);
      }
    } finally {
      if (currentFetchUserIdRef.current === userId) {
        setIsLoadingLists(false);
      }
    }
  };

  // Fetch user ranks from Supabase edge function
  const fetchUserRanks = async (targetUserId?: string) => {
    const userId = targetUserId || viewingUserId;
    if (!session?.access_token || !userId) return;

    setIsLoadingRanks(true);
    try {
      const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-user-ranks?user_id=${userId}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUserRanks(data.ranks || []);
        console.log('User ranks loaded for', userId, ':', data.ranks?.length);
      } else {
        console.error('Failed to fetch user ranks');
        setUserRanks([]);
      }
    } catch (error) {
      console.error('Error fetching user ranks:', error);
      setUserRanks([]);
    } finally {
      setIsLoadingRanks(false);
    }
  };

  // Fetch user stats from Supabase edge function
  const fetchUserStats = async () => {
    if (!session?.access_token || !viewingUserId) return;

    setIsLoadingStats(true);
    try {
      const response = await fetch(`${getSupabaseFunctionUrl("get-user-stats")}?user_id=${viewingUserId}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUserStats(data.stats);
        console.log('User stats loaded:', data.stats);
      } else {
        console.error('Failed to fetch user stats');
        setUserStats(null);
      }
    } catch (error) {
      console.error('Error fetching user stats:', error);
      setUserStats(null);
    } finally {
      setIsLoadingStats(false);
    }
  };

  // Tracked genres now read from the shared media_genres cache (populated by
  // backfill-genres + extract-dna-signals). Covers every tracked item with an
  // external id across all media types — no live per-item API calls.
  const fetchTrackedGenres = async () => {
    if (trackedGenresLoaded || isLoadingTrackedGenres) return;
    if (userLists.length === 0) return;

    setIsLoadingTrackedGenres(true);
    try {
      // Collect every tracked item that has an external id (deduped by source+id)
      const itemsByKey = new Map<string, { source: string; id: string }>();
      userLists.forEach(list => {
        (list.items || []).forEach((item: any) => {
          if (!item.external_id) return;
          const source = item.external_source || 'tmdb';
          itemsByKey.set(`${source}::${item.external_id}`, { source, id: item.external_id });
        });
      });

      if (itemsByKey.size === 0) {
        setTrackedGenresLoaded(true);
        setIsLoadingTrackedGenres(false);
        return;
      }

      const ids = [...itemsByKey.values()].map(v => v.id);
      const validKeys = new Set(itemsByKey.keys());
      const genreCounts: Record<string, number> = {};

      // Read canonical genres from the cache, chunked to keep the IN list small
      const chunkSize = 200;
      for (let i = 0; i < ids.length; i += chunkSize) {
        const chunk = ids.slice(i, i + chunkSize);
        const { data } = await supabase
          .from('media_genres')
          .select('external_source, external_id, canonical_genres')
          .in('external_id', chunk);
        (data || []).forEach((row: any) => {
          // external_id is not globally unique across sources — match the full key
          if (!validKeys.has(`${row.external_source}::${row.external_id}`)) return;
          (row.canonical_genres || []).forEach((g: string) => {
            if (g) genreCounts[g] = (genreCounts[g] || 0) + 1;
          });
        });
      }

      setTrackedGenres(genreCounts);
      setTrackedGenresLoaded(true);
    } catch (error) {
      console.error('Error fetching tracked genres:', error);
    } finally {
      setIsLoadingTrackedGenres(false);
    }
  };

  // Fetch user points from Supabase edge function
  const fetchUserPoints = async () => {
    if (!session?.access_token || !viewingUserId) return;

    setIsLoadingPoints(true);
    try {
      const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/calculate-user-points?user_id=${viewingUserId}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUserPoints(data.points);
        setUserRank(data.rank || null);
        console.log('User points loaded:', data.points, 'Rank:', data.rank);
      } else {
        console.error('Failed to fetch user points');
        setUserPoints(null);
        setUserRank(null);
      }
    } catch (error) {
      console.error('Error fetching user points:', error);
      setUserPoints(null);
      setUserRank(null);
    } finally {
      setIsLoadingPoints(false);
    }
  };

  // Fetch user predictions from Supabase database
  const fetchUserPredictions = async () => {
    if (!session?.access_token || !viewingUserId) return;

    setIsLoadingPredictions(true);
    try {
      const { data, error } = await supabase
        .from('user_predictions')
        .select(`
          pool_id,
          prediction,
          points_earned,
          created_at,
          prediction_pools (
            id,
            title,
            type,
            category
          )
        `)
        .eq('user_id', viewingUserId)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching user predictions:', error);
        setUserPredictionsList([]);
      } else {
        setUserPredictionsList(data || []);
        console.log('User predictions loaded:', data);
      }
    } catch (error) {
      console.error('Error fetching user predictions:', error);
      setUserPredictionsList([]);
    } finally {
      setIsLoadingPredictions(false);
    }
  };

  // Fetch survey questions from database
  const fetchSurveyQuestions = async () => {
    try {
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/rest/v1/edna_questions?select=*&order=display_order.asc', {
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        const questions = await response.json();
        setSurveyQuestions(questions);
        return true;
      } else {
        console.error('Failed to fetch survey questions');
        return false;
      }
    } catch (error) {
      console.error('Error fetching survey questions:', error);
      return false;
    }
  };

  const fetchDnaProfile = async () => {
    if (!viewingUserId) return;

    setDnaProfileStatus('loading');
    setDnaProfileConfirmedMissing(false);
    try {
      const { data, error } = await supabase
        .from('dna_profiles')
        .select('*')
        .eq('user_id', viewingUserId)
        .maybeSingle();

      if (error || !data) {
        setDnaProfileConfirmedMissing(!error && !data);
        setDnaProfileStatus('no_profile');
        setDnaProfile(null);
        return;
      }

      setDnaProfile(data);
      setDnaProfileStatus('has_profile');

      // Also load snapshot history
      const { data: snapData } = await supabase
        .from('dna_snapshots')
        .select('core_archetype, current_era, created_at, evolution_note, confidence_score')
        .eq('user_id', viewingUserId)
        .order('created_at', { ascending: false })
        .limit(10);
      if (snapData) setDnaSnapshots(snapData);
    } catch (error) {
      setDnaProfileStatus('no_profile');
      setDnaProfile(null);
    }
  };

  const handleTrackConsumption = () => {
    setIsTrackModalOpen(true);
  };

  const getDisplayTitle = (title: string): string => title;


  const handleShareList = (listName: string, itemCount: number, isPublic: boolean) => {
    setSelectedListForShare({ name: listName, items: itemCount, isPublic });
    setShareModalOpen(true);
  };

  // Share list using unified helper
  const handleShareListDirect = async (listId: string, listTitle: string) => {
    try {
      const listSlug = listTitle.toLowerCase().replace(/\s+/g, '-');
      const userId = session?.user?.id || viewingUserId;

      console.log('Sharing list:', { listId, listTitle, listSlug, userId });

      await copyLink({
        kind: 'list',
        obj: { id: listSlug, user_id: userId }
      });

      toast({
        title: "List Link Copied!",
        description: "Share this with your friends to show your entertainment list",
      });
    } catch (error) {
      console.error('Error sharing list:', error);
      toast({
        title: "Share Failed",
        description: "Unable to create share link",
        variant: "destructive"
      });
    }
  };

  const handleCreateList = () => {
    // For now, show a toast - this can be expanded to open a create list modal
    toast({
      title: "Create List",
      description: "List creation feature coming soon!",
    });
  };

  const handleListClick = (listName: string) => {
    const listId = listName.toLowerCase().replace(/\s+/g, '-');
    // Include user parameter when viewing someone else's profile
    const userParam = !isOwnProfile && viewingUserId ? `?user=${viewingUserId}` : '';
    setLocation(`/list/${listId}${userParam}`);
  };

  // Handle file upload for media import
  const handleFileUpload = async () => {
    if (!uploadFile || !session?.access_token) {
      toast({
        title: "Error",
        description: "Please select a file and ensure you're logged in",
        variant: "destructive",
      });
      return;
    }

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', uploadFile);

      const response = await fetch("https://mahpgcogwpawvviapqza.supabase.co/functions/v1/import-media", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${session.access_token}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Import failed: ${errorText}`);
      }

      const result = await response.json();

      toast({
        title: "Import successful!",
        description: `Imported ${result.imported} items${result.failed > 0 ? ` (${result.failed} failed)` : ''}`,
      });

      // Refresh lists
      queryClient.invalidateQueries({ queryKey: ['user-lists-with-media'] });
      fetchUserLists();

      // Close modal and reset
      setIsUploadModalOpen(false);
      setUploadFile(null);
    } catch (error: any) {
      console.error('Import error:', error);
      toast({
        title: "Import failed",
        description: error.message || "Failed to import media",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.name.endsWith('.csv') && !file.name.endsWith('.zip')) {
        toast({
          title: "Invalid file",
          description: "Please select a CSV or ZIP file",
          variant: "destructive",
        });
        return;
      }
      setUploadFile(file);
    }
  };

  // Entertainment DNA API Functions
  const submitSurveyResponses = async (responses: { questionId: string; answer: string }[]) => {

    console.log('Auth session check:', { hasSession: !!session, hasToken: !!session?.access_token });
    console.log('Session details:', session ? { user: session.user?.id, token_length: session.access_token?.length } : 'No session');

    if (!session?.access_token) {
      console.log('No authentication token - using mock submission for now');
      // For now, mock the submission and proceed with profile generation
      return responses.map(r => ({ success: true, questionId: r.questionId, answer: r.answer }));
    }

    // Submit each response individually to match edge function structure
    const results = [];
    for (const { questionId, answer } of responses) {
      try {
        console.log(`Submitting to edge function for question ${questionId}:`, { questionId, answer: answer.substring(0, 50) + '...' });

        const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/dna-survey-responses', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user_id: session.user?.id,
            question_id: questionId,
            answer_text: answer
          }),
        });

        console.log(`Edge function response status: ${response.status} ${response.statusText}`);

        if (!response.ok) {
          const errorText = await response.text();
          console.error(`Edge function error ${response.status}:`, errorText);
          throw new Error(`Failed to submit survey response: ${response.status} ${response.statusText} - ${errorText}`);
        }
        const responseData = await response.json();
        console.log('Edge function success:', responseData);
        results.push(responseData);
      } catch (error) {
        console.error(`Error submitting response for question ${questionId}:`, error);
        throw error;
      }
    }

    return results;
  };

  const generateDNAProfile = async () => {

    console.log('Generating DNA profile...');

    if (!session?.access_token) {
      console.log('No authentication token - using mock profile generation');
      // Mock DNA profile generation for now
      return {
        success: true,
        profile: {
          id: 'mock-profile-123',
          profile_text: 'Based on your responses, you are an Entertainment Explorer! You love discovering new content through recommendations and enjoy diverse genres. Your entertainment choices are driven by emotional connection and you actively engage in discussions about what you consume.',
          favorite_genres: ['Action', 'Comedy', 'Drama'],
          personality_type: 'Explorer',
          created_at: new Date().toISOString()
        }
      };
    }

    try {
      const response = await fetch('https://mahpgcogwpawvviapqza.supabase.co/functions/v1/generate-dna-profile', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ user_id: session.user?.id }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error(`DNA generation failed ${response.status}:`, errorText);
        throw new Error(`Failed to generate profile: ${response.status} ${response.statusText} - ${errorText}`);
      }

      return response.json();
    } catch (error) {
      console.error('Error generating DNA profile:', error);
      throw error;
    }
  };

  const handleTakeDNASurvey = async () => {
    if (!user || !session) {
      setIsAuthModalOpen(true);
      return;
    }
    setLocation('/onboarding?resume=dna');
  };

  // Survey navigation functions
  const handleSurveyAnswer = (value: string | string[]) => {
    const currentQ = surveyQuestions[currentQuestion];
    if (!currentQ) return;

    const newAnswers = surveyAnswers.filter(a => a.questionId !== currentQ.id);
    newAnswers.push({
      questionId: currentQ.id,
      answer: value
    });
    setSurveyAnswers(newAnswers);
  };

  const handleSurveyNext = async () => {
    if (currentQuestion < surveyQuestions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      // Survey complete - submit to edge functions
      setIsSubmittingSurvey(true);
      try {
        console.log('Survey completed with answers:', surveyAnswers);

        // Convert answers to the format expected by edge functions
        const formattedAnswers = surveyAnswers.map(answer => ({
          questionId: answer.questionId,
          answer: Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer
        }));

        console.log('Formatted answers for submission:', formattedAnswers);

        await submitSurveyResponses(formattedAnswers);
        setIsDNASurveyOpen(false);
        await handleGenerateDNAProfile();
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        const errorStack = error instanceof Error ? error.stack : undefined;
        console.error('Failed to complete survey:', error);
        console.error('Error details:', errorMessage, errorStack);
        alert(`Survey submission failed: ${errorMessage || 'Unknown error'}. Please try again.`);
      } finally {
        setIsSubmittingSurvey(false);
      }
    }
  };

  const handleSurveyPrevious = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1);
    }
  };

  const getCurrentSurveyAnswer = () => {
    const currentQ = surveyQuestions[currentQuestion];
    if (!currentQ) return undefined;
    return surveyAnswers.find(a => a.questionId === currentQ.id)?.answer;
  };

  const getCurrentSurveyAnswers = (): string[] => {
    const answer = getCurrentSurveyAnswer();
    return Array.isArray(answer) ? answer : [];
  };

  const getCurrentSurveyTextAnswer = (): string => {
    const answer = getCurrentSurveyAnswer();
    return typeof answer === 'string' ? answer : '';
  };

  const hasCurrentSurveyAnswer = (): boolean => {
    const answer = getCurrentSurveyAnswer();
    return Array.isArray(answer) ? answer.length > 0 : Boolean(answer);
  };

  const handleGenerateDNAProfile = async () => {
    if (!user || !session) {
      setIsAuthModalOpen(true);
      return;
    }

    setIsGeneratingProfile(true);
    setDnaProfileStatus('generating');

    try {
      await generateDNAProfile();
      console.log("DNA Profile generation triggered, polling for result...");

      let attempts = 0;
      const maxAttempts = 20;
      const pollInterval = 5000;

      const poll = async (): Promise<boolean> => {
        attempts++;
        console.log(`Polling for DNA profile (attempt ${attempts}/${maxAttempts})...`);
        try {
          const response = await fetch(`https://mahpgcogwpawvviapqza.supabase.co/functions/v1/get-public-dna?user_id=${viewingUserId}`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json',
            },
          });

          if (response.ok) {
            const data = await response.json();
            const profile = data?.dna_profile;
            if (profile && (profile.profile_text || profile.dna_type)) {
              console.log('DNA profile ready:', profile);
              setDnaProfile(profile);
              setDnaProfileStatus('has_profile');
              setIsGeneratingProfile(false);
              return true;
            }
          }
        } catch (e) {
          console.log('Poll attempt failed, retrying...', e);
        }

        if (attempts < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, pollInterval));
          return poll();
        }
        return false;
      };

      const found = await poll();
      if (!found) {
        console.log('DNA profile not ready after polling, user may need to refresh');
        setDnaProfileStatus('no_profile');
        setIsGeneratingProfile(false);
      }
    } catch (error) {
      console.error("Failed to generate DNA profile:", error);
      setDnaProfileStatus('no_profile');
      setIsGeneratingProfile(false);
    }
  };

  const handleDownloadDNA = async () => {
    if (!dnaProfile) {
      toast({
        title: "Cannot Download",
        description: "Generate your Entertainment DNA first",
        variant: "destructive"
      });
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Instagram Story size (1080 x 1920)
      canvas.width = 1080;
      canvas.height = 1920;

      // Background: Blue to Purple gradient (matching Canva design)
      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, '#1e40af'); // blue-700
      gradient.addColorStop(1, '#a855f7'); // purple-500
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Function to complete the drawing
      const completeDrawing = () => {
        // Top text: "My Entertainment DNA"
        ctx.fillStyle = 'white';
        ctx.font = 'bold 52px Poppins, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('My Entertainment DNA', canvas.width / 2, 90);

        // "by consumed" text
        ctx.font = 'italic 48px Poppins, sans-serif';
        ctx.fillText('by consumed', canvas.width / 2, 145);

        // White rounded rectangle content area (fits in Instagram story)
        ctx.fillStyle = 'white';
        ctx.roundRect(58, 188, canvas.width - 116, 1400, 30);
        ctx.fill();

        // DNA Label (use actual label from profile, centered in white box)
        ctx.fillStyle = '#a855f7';
        ctx.font = 'bold 50px Poppins, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(dnaProfile.label || 'Your DNA Profile', canvas.width / 2, 290);

        // Tagline (with more spacing below label)
        ctx.fillStyle = '#6b7280';
        ctx.font = 'italic 28px Poppins, sans-serif';
        const tagline = dnaProfile.tagline || '';
        const wrappedTagline = tagline.length > 50 ? tagline.substring(0, 47) + '...' : tagline;
        ctx.fillText(wrappedTagline, canvas.width / 2, 345);

        // Divider line
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(120, 390);
        ctx.lineTo(canvas.width - 120, 390);
        ctx.stroke();

        // Profile text (wrapped, left-aligned, more spacing from divider)
        ctx.fillStyle = '#374151';
        ctx.font = '30px Poppins, sans-serif';
        ctx.textAlign = 'left';
        const maxWidth = canvas.width - 200;
        const lineHeight = 46;
        const words = (dnaProfile.profile_text || '').split(' ');
        let line = '';
        let y = 450;
        const maxTextY = 1100; // Leave room for all sections below

        for (let i = 0; i < words.length; i++) {
          const testLine = line + words[i] + ' ';
          const metrics = ctx.measureText(testLine);
          if (metrics.width > maxWidth && i > 0) {
            ctx.fillText(line, 100, y);
            line = words[i] + ' ';
            y += lineHeight;
            if (y > maxTextY) break;
          } else {
            line = testLine;
          }
        }
        // Always try to render the last line if we haven't exceeded the limit
        if (line.trim() && y <= maxTextY) {
          ctx.fillText(line, 100, y);
        }

        // Additional sections below profile text (generous spacing)
        let sectionY = y + 60;

        // Favorite Genres section
        if (dnaProfile.favorite_genres && dnaProfile.favorite_genres.length > 0) {
          ctx.fillStyle = '#374151';
          ctx.font = 'bold 28px Poppins, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('Favorite Genres', 100, sectionY);
          sectionY += 35;

          // Genre badges (larger)
          const genres = dnaProfile.favorite_genres.slice(0, 9);
          let badgeX = 100;
          let badgeY = sectionY;
          genres.forEach((genre: string) => {
            ctx.font = 'bold 16px Poppins, sans-serif';
            const badgeWidth = ctx.measureText(genre).width + 36;
            if (badgeX + badgeWidth > canvas.width - 100) {
              badgeX = 100;
              badgeY += 50;
            }
            ctx.beginPath();
            ctx.fillStyle = '#ede9fe';
            ctx.roundRect(badgeX, badgeY, badgeWidth, 38, 18);
            ctx.fill();
            ctx.fillStyle = '#7c3aed';
            ctx.textAlign = 'center';
            ctx.fillText(genre, badgeX + badgeWidth / 2, badgeY + 24);
            badgeX += badgeWidth + 12;
          });
          sectionY = badgeY + 75;
        }

        // Favorite Media Types section
        if (dnaProfile.favorite_media_types && dnaProfile.favorite_media_types.length > 0) {
          ctx.fillStyle = '#374151';
          ctx.font = 'bold 28px Poppins, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('Favorite Media Types', 100, sectionY);
          sectionY += 35;

          // Media type badges (larger)
          const mediaTypes = dnaProfile.favorite_media_types.slice(0, 6);
          let badgeX = 100;
          mediaTypes.forEach((type: string) => {
            ctx.font = 'bold 16px Poppins, sans-serif';
            const badgeWidth = ctx.measureText(type).width + 36;
            ctx.beginPath();
            ctx.fillStyle = '#dbeafe';
            ctx.roundRect(badgeX, sectionY, badgeWidth, 38, 18);
            ctx.fill();
            ctx.fillStyle = '#2563eb';
            ctx.textAlign = 'center';
            ctx.fillText(type, badgeX + badgeWidth / 2, sectionY + 24);
            badgeX += badgeWidth + 12;
          });
          sectionY += 75;
        }

        // Favorite Sports section
        if (dnaProfile.favorite_sports && dnaProfile.favorite_sports.length > 0) {
          ctx.fillStyle = '#374151';
          ctx.font = 'bold 28px Poppins, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('Favorite Sports', 100, sectionY);
          sectionY += 35;

          // Sports badges (larger)
          const sports = dnaProfile.favorite_sports.slice(0, 4);
          let badgeX = 100;
          sports.forEach((sport: string) => {
            ctx.font = 'bold 16px Poppins, sans-serif';
            const badgeWidth = ctx.measureText(sport).width + 36;
            ctx.beginPath();
            ctx.fillStyle = '#dcfce7';
            ctx.roundRect(badgeX, sectionY, badgeWidth, 38, 18);
            ctx.fill();
            ctx.fillStyle = '#16a34a';
            ctx.textAlign = 'center';
            ctx.fillText(sport, badgeX + badgeWidth / 2, sectionY + 24);
            badgeX += badgeWidth + 12;
          });
          sectionY += 75;
        }

        // Entertainment Style (Flavor notes)
        if (dnaProfile.flavor_notes && dnaProfile.flavor_notes.length > 0) {
          ctx.fillStyle = '#374151';
          ctx.font = 'bold 28px Poppins, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('Your Entertainment Style', 100, sectionY);
          sectionY += 35;

          // Style badges (larger)
          const notes = dnaProfile.flavor_notes.slice(0, 3);
          let badgeX = 100;
          notes.forEach((note: string) => {
            ctx.font = 'bold 16px Poppins, sans-serif';
            const badgeWidth = ctx.measureText(note).width + 36;
            ctx.beginPath();
            ctx.fillStyle = '#f3e8ff';
            ctx.roundRect(badgeX, sectionY, badgeWidth, 38, 18);
            ctx.fill();
            ctx.fillStyle = '#a855f7';
            ctx.textAlign = 'center';
            ctx.fillText(note, badgeX + badgeWidth / 2, sectionY + 24);
            badgeX += badgeWidth + 12;
          });
        }

        // Bottom text: "Discover yours" (BELOW the white box)
        ctx.fillStyle = 'white';
        ctx.font = 'italic 40px Poppins, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Discover yours', canvas.width / 2, 1680);

        // Bottom text: "consumedapp.com" (BELOW the white box)
        ctx.font = 'bold 38px Poppins, sans-serif';
        ctx.fillText('app.consumedapp.com', canvas.width / 2, 1750);

        // Bottom text: "@consumedapp"
        ctx.font = 'bold 38px Poppins, sans-serif';
        ctx.fillText('@consumedapp', canvas.width / 2, 1810);

        // Convert to blob and download
        canvas.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${userProfileData?.user_name || 'my'}-entertainment-dna.png`;
          a.click();
          URL.revokeObjectURL(url);

          toast({
            title: "DNA Downloaded!",
            description: "Share your Entertainment DNA on social media",
          });
        }, 'image/png');
      };

      // Execute drawing
      completeDrawing();

    } catch (error) {
      console.error('Error downloading DNA:', error);
      toast({
        title: "Download Failed",
        description: "Unable to create DNA image",
        variant: "destructive"
      });
    }
  };

  const handleShareDNAProfile = async () => {
    if (!dnaProfile?.id) {
      toast({
        title: "Cannot Share",
        description: "Generate your Entertainment DNA first",
        variant: "destructive"
      });
      return;
    }

    try {
      // Use the session user ID or viewing user ID
      const userId = session?.user?.id || viewingUserId;

      await copyLink({
        kind: 'edna',
        obj: {
          id: userId,
          user_id: userId
        }
      });

      toast({
        title: "DNA Profile Link Copied!",
        description: "Share your Entertainment DNA with friends",
      });
    } catch (error) {
      console.error('Error sharing DNA:', error);
      toast({
        title: "Share Failed",
        description: "Unable to create share link",
        variant: "destructive"
      });
    }
  };


  // One canonical record per tracked item. Keep every list membership while deduping.
  const getAllMediaItems = () => {
    const byKey = new Map<string, any>();
    userLists.filter((list: any) => list.title !== 'All').forEach((list: any) => {
      (list.items || []).forEach((item: any) => {
        const uniqueKey = item.media_id || `${item.external_source || ""}:${item.external_id || ""}:${item.media_type}:${item.title}:${item.creator || ""}`;
        const existing = byKey.get(uniqueKey);
        if (existing) {
          if (!existing.listNames.includes(list.title)) existing.listNames.push(list.title);
          if (new Date(item.created_at || 0).getTime() > new Date(existing.created_at || 0).getTime()) {
            // A later copy on another list must not erase the finish date.
            Object.assign(existing, item, {
              listNames: existing.listNames,
              completed_at: item.completed_at || existing.completed_at,
            });
          } else if (!existing.completed_at && item.completed_at) {
            existing.completed_at = item.completed_at;
          }
        } else {
          byKey.set(uniqueKey, { ...item, listNames: [list.title] });
        }
      });
    });
    return Array.from(byKey.values()).sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  };

  const SYSTEM_LIST_TITLES = ['Currently', 'Finished', 'Did Not Finish', 'Favorites', 'Want To'];
  const systemLists = userLists.filter((l: any) => SYSTEM_LIST_TITLES.includes(l.title));
  const PRIMARY_MEDIA_LIST_ORDER = ['Finished', 'All', 'Currently', 'Want To', 'Did Not Finish', 'Favorites'];
  const primaryMediaLists = PRIMARY_MEDIA_LIST_ORDER
    .map(title => userLists.find((list: any) => list.title === title))
    .filter(Boolean);

  const moveItemToList = async (itemId: string, newListId: string) => {
    if (!session?.access_token) return;
    setMovingItemId(itemId);
    setOpenMoveDropdown(null);
    const targetListRecord = userLists.find((list: any) => list.id === newListId);
    const systemTargetKeys: Record<string, string> = {
      Currently: "currently",
      Finished: "finished",
      "Did Not Finish": "dnf",
      Favorites: "favorites",
      "Want To": "queue",
    };
    const targetKey = targetListRecord ? systemTargetKeys[targetListRecord.title] : undefined;
    try {
      if (targetKey) {
        moveToListMutation.mutate({ itemId, targetList: targetKey, listName: targetListRecord.title });
        return;
      }
      const res = await fetch(
        `https://mahpgcogwpawvviapqza.supabase.co/rest/v1/list_items?id=eq.${itemId}`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal',
          },
          body: JSON.stringify({ list_id: newListId }),
        }
      );
      if (res.ok) {
        toast({ description: 'Moved successfully' });
        fetchUserLists(viewingUserId);
      } else {
        toast({ description: 'Failed to move item', variant: 'destructive' });
      }
    } catch {
      toast({ description: 'Failed to move item', variant: 'destructive' });
      } finally {
      setMovingItemId(null);
    }
  };

  // Get currently consuming items from the "Currently" list
  const currentlyList = userLists.find(list => list.title === 'Currently');
  const currentlyConsuming = currentlyList?.items || [];

  const isInSelectedMonth = (date: Date, value: string) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}` === value;
  const getMediaHistoryDate = (item: any) => {
    if (!item.completed_at) return null;
    const completedDate = new Date(item.completed_at);
    return Number.isNaN(completedDate.getTime()) ? null : completedDate;
  };

  // Filter media history based on the same canonical records used for the summary.
  const getFilteredMediaHistory = () => {
    const allItems = getAllMediaItems();
    return allItems.filter(item => {
      // Search filter
      if (mediaHistorySearch.trim()) {
        const searchLower = mediaHistorySearch.toLowerCase();
        const matchesSearch =
          item.title?.toLowerCase().includes(searchLower) ||
          item.creator?.toLowerCase().includes(searchLower);
        if (!matchesSearch) return false;
      }

      // Media type filter
      if (mediaHistoryType !== 'all') {
        if (item.media_type?.toLowerCase() !== mediaHistoryType) return false;
      }

      if (mediaHistoryDate !== "anytime") {
        const itemDate = getMediaHistoryDate(item);
        if (!itemDate) return false;
        const now = new Date();
        if (mediaHistoryDate === "this-month" && !isInSelectedMonth(itemDate, `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`)) return false;
        if (mediaHistoryDate === "last-month") {
          const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          if (!isInSelectedMonth(itemDate, `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, "0")}`)) return false;
        }
        if (mediaHistoryDate === "select-month" && !isInSelectedMonth(itemDate, mediaHistorySelectedMonth)) return false;
        if (mediaHistoryDate === "this-year" && itemDate.getFullYear() !== now.getFullYear()) return false;
        if (mediaHistoryDate === "select-year" && itemDate.getFullYear().toString() !== mediaHistorySelectedYear) return false;
      }

      // Rating filter
      if (mediaHistoryRating !== 'all') {
        const ratingValue = parseFloat(mediaHistoryRating);
        const itemRating = Number(item.user_rating ?? 0);
        // Match items with rating >= selected value and < next value
        if (itemRating < ratingValue || itemRating >= ratingValue + 1) return false;
      }

      // List filter
      if (mediaHistoryList !== 'all') {
        if (!item.listNames?.includes(mediaHistoryList)) return false;
      }

      return true;
    });
  };

  // Get media type counts for summary display, from the exact filtered result set.
  const getMediaTypeCounts = (items: any[]) => {
    const counts: any = {
      movie: 0,
      tv: 0,
      book: 0,
      book_series: 0,
      music: 0,
      podcast: 0,
      game: 0,
      sports: 0,
      youtube: 0
    };

    items.forEach((item: any) => {
      if (counts.hasOwnProperty(item.media_type)) {
        counts[item.media_type]++;
      }
    });

    return counts;
  };

  const filteredMediaHistory = getFilteredMediaHistory();
  const mediaTypeCounts = getMediaTypeCounts(filteredMediaHistory);
  const allMediaItems = getAllMediaItems();
  const canonicalMediaTypeCounts = getMediaTypeCounts(allMediaItems);
  const hasActiveMediaFilters =
    mediaHistoryType !== 'all' ||
    mediaHistoryDate !== 'anytime' ||
    mediaHistoryRating !== 'all' ||
    mediaHistoryList !== 'Finished' ||
    Boolean(mediaHistorySearch.trim());
  const filteredRatedItems = filteredMediaHistory.filter((item: any) =>
    item.user_rating !== null &&
    item.user_rating !== undefined &&
    String(item.user_rating).trim() !== "" &&
    Number.isFinite(Number(item.user_rating))
  );
  const filteredAverageRating = filteredRatedItems.length
    ? filteredRatedItems.reduce((sum: number, item: any) => sum + Number(item.user_rating), 0) / filteredRatedItems.length
    : null;
  const filteredFormatCount = Object.entries(mediaTypeCounts).filter(([, count]) => Number(count) > 0).length;
  const ratedItems = filteredMediaHistory.filter(item => item.user_rating !== null && item.user_rating !== undefined && String(item.user_rating).trim() !== "" && Number.isFinite(Number(item.user_rating)));
  const averageRating = ratedItems.length ? ratedItems.reduce((sum, item) => sum + Number(item.user_rating), 0) / ratedItems.length : null;
  const pageProgressItems = filteredMediaHistory.filter(item => item.media_type === "book" && item.progress_mode === "page" && Number.isFinite(Number(item.progress)));
  const pagesLogged = pageProgressItems.reduce((sum, item) => sum + Math.max(0, Number(item.progress)), 0);
  const knownPages = pageProgressItems.reduce((sum, item) => sum + (Number.isFinite(Number(item.progress_total ?? item.total)) ? Math.max(0, Number(item.progress_total ?? item.total)) : 0), 0);
  const historyGroups = groupMediaHistory<any>(filteredMediaHistory, mediaHistoryList);

  // Filter label helpers
  const getTypeLabel = () => {
    const labels: any = { all: 'Media Type', movies: 'Movies', tv: 'TV', books: 'Books', music: 'Music', podcasts: 'Podcasts', games: 'Games' };
    return labels[mediaHistoryType] || 'Media Type';
  };

  const getDateLabel = () => {
    if (mediaHistoryDate === "anytime") return "Date";
    if (mediaHistoryDate === "this-month") return "This month";
    if (mediaHistoryDate === "last-month") return "Last month";
    if (mediaHistoryDate === "this-year") return "This year";
    if (mediaHistoryDate === "select-year") return mediaHistorySelectedYear;
    return new Date(`${mediaHistorySelectedMonth}-01T12:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" });
  };

  const getPeriodHeading = () => {
    const now = new Date();
    if (mediaHistoryDate === "this-month") {
      return now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    }
    if (mediaHistoryDate === "last-month") {
      return new Date(now.getFullYear(), now.getMonth() - 1, 1)
        .toLocaleDateString(undefined, { month: "long", year: "numeric" });
    }
    if (mediaHistoryDate === "select-month") {
      return new Date(`${mediaHistorySelectedMonth}-01T12:00:00`)
        .toLocaleDateString(undefined, { month: "long", year: "numeric" });
    }
    if (mediaHistoryDate === "this-year") return String(now.getFullYear());
    if (mediaHistoryDate === "select-year") return mediaHistorySelectedYear;
    return "All time";
  };

  const stepSelectedMonth = (delta: number) => {
    const base = (() => {
      const now = new Date();
      if (mediaHistoryDate === "select-month") {
        return new Date(`${mediaHistorySelectedMonth}-01T12:00:00`);
      }
      if (mediaHistoryDate === "last-month") {
        return new Date(now.getFullYear(), now.getMonth() - 1, 1, 12);
      }
      return new Date(now.getFullYear(), now.getMonth(), 1, 12);
    })();
    base.setMonth(base.getMonth() + delta);
    setMediaHistorySelectedMonth(`${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}`);
    setMediaHistoryDate("select-month");
  };

  const openMonthlyRecapShare = (heading: string, items: any[]) => {
    if (!items.length) return;
    const displayName =
      userProfileData?.display_name ||
      [userProfileData?.first_name, userProfileData?.last_name].filter(Boolean).join(" ") ||
      userProfileData?.user_name ||
      "";
    setMonthlyShareMeta({
      periodHeading: heading,
      displayName,
      mediaTypeFilter: mediaHistoryType,
      listFilter: mediaHistoryList,
      ratingFilter: mediaHistoryRating,
      items: items.map((item: any) => ({
        id: String(item.id),
        title: String(item.title || "Untitled"),
        creator: item.creator || null,
        mediaType: String(item.media_type || "media"),
        imageUrl: item.image_url || null,
        rating:
          item.user_rating !== null &&
          item.user_rating !== undefined &&
          String(item.user_rating).trim() !== "" &&
          Number.isFinite(Number(item.user_rating))
            ? Number(item.user_rating)
            : null,
      })),
    });
  };
  const getRatingLabel = () => mediaHistoryRating === 'all' ? 'Rating' : `${mediaHistoryRating}+`;

  // Years array for filter dropdown
  const years = Array.from({ length: 10 }, (_, i) => (new Date().getFullYear() - i).toString());

  // Handle import file
  const handleFileImport = async () => {
    if (!importFile || !session?.access_token) return;

    setIsUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', importFile);

      const response = await fetch(
        'https://mahpgcogwpawvviapqza.supabase.co/functions/v1/import-media',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
          },
          body: formData,
        }
      );

      if (response.ok) {
        const result = await response.json();
        toast({
          title: "Import successful!",
          description: `Imported ${result.imported || 0} items.`,
        });
        setImportFile(null);
        setIsImportModalOpen(false);
        fetchUserLists();
      } else {
        throw new Error('Import failed');
      }
    } catch (error) {
      toast({
        title: "Import failed",
        description: "There was an error importing your data.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  // Get media icon for history
  const getMediaIcon = (type: string) => {
    switch (type) {
      case 'movie': return <Film size={16} className="text-purple-600" />;
      case 'tv': return <Tv size={16} className="text-pink-600" />;
      case 'book': return <BookOpen size={16} className="text-cyan-600" />;
      case 'book_series': return <BookOpen size={16} className="text-cyan-600" />;
      case 'music': return <Music size={16} className="text-green-600" />;
      case 'podcast': return <Headphones size={16} className="text-blue-600" />;
      case 'game': return <Gamepad2 size={16} className="text-orange-600" />;
      case 'sports': return <Trophy size={16} className="text-amber-600" />;
      case 'youtube': return <Youtube size={16} className="text-red-600" />;
      default: return <Play size={16} className="text-gray-600" />;
    }
  };

  const getMediaTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      movie: 'Movie',
      tv: 'TV',
      book: 'Book',
      book_series: 'Book Series',
      music: 'Music',
      podcast: 'Podcast',
      game: 'Gaming',
      sports: 'Sports',
      youtube: 'YouTube',
    };

    return labels[type?.toLowerCase()] || type;
  };

  // Calculate "Mostly Into" - top 2 media types by count
  const getMostlyIntoTypes = () => {
    const typeLabels: Record<string, string> = {
      movie: 'Movies',
      tv: 'TV',
      book: 'Books',
      book_series: 'Book Series',
      music: 'Music',
      podcast: 'Podcasts',
      youtube: 'YouTube',
      game: 'Gaming',
      sports: 'Sports'
    };

    const sortedTypes = Object.entries(canonicalMediaTypeCounts)
      .filter(([_, count]) => (count as number) > 0)
      .sort((a, b) => (b[1] as number) - (a[1] as number))
      .slice(0, 2)
      .map(([type]) => typeLabels[type] || type);

    return sortedTypes;
  };

  const mostlyIntoTypes = getMostlyIntoTypes();

  // Generate years and months for filter dropdowns
  const getAvailableYears = () => {
    const allItems = getAllMediaItems();
    const years = new Set(allItems.map(item => new Date(item.created_at).getFullYear()));
    return Array.from(years).sort((a, b) => b - a);
  };

  const availableYears = getAvailableYears();

  // Use the same canonical deduplication as My Media so profile totals agree.
  const allDnaItems = getAllMediaItems();
  const totalItemsLogged = allDnaItems.length;
  const recentDnaItems = allDnaItems.slice(0, 10);
  const recentDnaTypeCounts = getMediaTypeCounts(recentDnaItems);
  const [dominantRecentType, dominantRecentCount] = (
    Object.entries(recentDnaTypeCounts)
      .sort((a, b) => Number(b[1]) - Number(a[1]))[0] || ['movie', 0]
  ) as [string, number];
  const dnaTypeLabels: Record<string, string> = {
    movie: 'movies', tv: 'TV', book: 'books', book_series: 'book series',
    music: 'music', podcast: 'podcasts', game: 'games', sports: 'sports', youtube: 'YouTube',
  };
  const dominantRecentLabel = dnaTypeLabels[dominantRecentType] || dominantRecentType;
  const recentHighlyRatedCount = recentDnaItems.filter((item: any) => Number(item.user_rating) >= 4).length;
  const fiveStarDnaItems = allDnaItems.filter((item: any) => Number(item.user_rating) === 5);
  const fiveStarDominantPercent = fiveStarDnaItems.length
    ? Math.round((fiveStarDnaItems.filter((item: any) => item.media_type === dominantRecentType).length / fiveStarDnaItems.length) * 100)
    : null;
  const recentDnaTypeVariety = Object.values(recentDnaTypeCounts).filter((count) => Number(count) > 0).length;
  const favoriteDnaItems = (userLists.find((list: any) => list.title === 'Favorites')?.items || [])
    .slice()
    .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  const lovedLatelyKeys = new Set<string>();
  const lovedLatelyItems = [...favoriteDnaItems, ...allDnaItems.filter((item: any) => Number(item.user_rating) >= 4.5)]
    .filter((item: any) => {
      const key = item.media_id || `${item.external_source || ''}:${item.external_id || ''}:${item.media_type}:${item.title}`;
      if (lovedLatelyKeys.has(key)) return false;
      lovedLatelyKeys.add(key);
      return true;
    })
    .slice(0, 3);

  // Show loading screen while route is resolving to prevent flash of wrong profile
  if (isRouteResolving) {
    return (
      <div className="min-h-screen bg-[#fbf8f5] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin text-purple-600 mx-auto mb-4" size={32} />
          <p className="text-gray-600">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!isOwnProfile && (friendshipStatus === 'loading' || friendshipCheckedUserId !== viewingUserId)) {
    return (
      <div className="min-h-screen bg-[#fbf8f5] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="animate-spin text-purple-600 mx-auto mb-4" size={32} />
          <p className="text-gray-600">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!canViewProfile) {
    const displayName = userProfileData?.first_name && userProfileData?.last_name
      ? `${userProfileData.first_name} ${userProfileData.last_name}`.trim()
      : userProfileData?.first_name || userProfileData?.user_name || 'Consumed member';
    const handle = userProfileData?.user_name;

    return (
      <div className="min-h-screen bg-[#fbf8f5] pb-24">
        <Navigation roomyTopBar />
        <main className="mx-auto max-w-lg px-4 pt-8">
          <button
            type="button"
            onClick={() => setLocation('/people')}
            className="mb-4 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-violet-700 transition-colors hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2"
            aria-label="Back to People"
          >
            <ChevronLeft size={18} />
            Back to People
          </button>
          <section className="rounded-3xl border border-violet-100 bg-white px-6 py-9 text-center shadow-sm">
            {userProfileData?.avatar ? (
              <img
                src={userProfileData.avatar}
                alt=""
                className="mx-auto h-20 w-20 rounded-full border-4 border-white object-cover shadow-lg"
              />
            ) : (
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-violet-50 text-violet-600">
                <Lock size={26} />
              </div>
            )}
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-[#211b31]">{displayName}</h1>
            {handle && <p className="mt-1 text-sm text-gray-500">@{handle}</p>}
            <h2 className="mt-7 text-lg font-bold text-[#211b31]">Their profile is for friends</h2>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-gray-500">
              Connect to see their Entertainment DNA, ratings, lists, and what they’re consuming.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {friendshipStatus === 'loading' ? (
                <Button disabled className="rounded-full bg-gray-200 px-6 text-gray-500">
                  <Loader2 size={17} className="mr-2 animate-spin" /> Checking connection
                </Button>
              ) : friendshipStatus === 'pending_sent' ? (
                <Button disabled className="rounded-full bg-gray-200 px-6 text-gray-600">
                  <Clock size={17} className="mr-2" /> Request Pending
                </Button>
              ) : friendshipStatus === 'pending_received' ? (
                <Button onClick={() => setLocation('/people?tab=friends')} className="rounded-full bg-violet-700 px-6 text-white hover:bg-violet-800">
                  <Users size={17} className="mr-2" /> Review Friend Request
                </Button>
              ) : (
                <Button
                  onClick={() => viewingUserId && sendFriendRequest(viewingUserId)}
                  disabled={isSendingRequest || !viewingUserId}
                  className="rounded-full bg-violet-700 px-6 text-white hover:bg-violet-800"
                >
                  <Users size={17} className="mr-2" /> {isSendingRequest ? 'Sending…' : 'Add Friend'}
                </Button>
              )}
              {viewingUserId && userProfileData?.id === viewingUserId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsBlockConfirmOpen(true)}
                  className="rounded-full border-red-200 px-6 text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  <Ban size={17} className="mr-2" /> Block
                </Button>
              )}
            </div>
          </section>
          {viewingUserId && <ProfileTastePreview targetUserId={viewingUserId} />}
        </main>
        {viewingUserId && userProfileData?.id === viewingUserId && (
          <BlockUserSheet
            presentation="dialog"
            isOpen={isBlockConfirmOpen}
            onClose={() => setIsBlockConfirmOpen(false)}
            targetUserId={viewingUserId}
            targetUserName={userProfileData?.id === viewingUserId ? userProfileData.user_name : undefined}
            onBlocked={() => {
              setIsBlockConfirmOpen(false);
              setLocation('/people');
            }}
          />
        )}
      </div>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-[#fbf8f5] pb-20">
        <Navigation onTrackConsumption={handleTrackConsumption} roomyTopBar />

        {/* ── Dark hero — DNA identity card ── */}
        <div className="-mt-px" style={{ background: 'linear-gradient(to right, #0a0a0f, #12121f, #2d1f4e)' }}>
          <div className="max-w-4xl mx-auto px-4 pt-2 pb-5">
            <div
              ref={profileHeroRef}
              className="relative overflow-hidden rounded-3xl px-6 pt-6 pb-2"
              style={{
                background: 'linear-gradient(155deg, #2c2150 0%, #181030 100%)',
                border: '1px solid rgba(255,255,255,0.08)',
                boxShadow: '0 10px 40px rgba(124,58,237,0.18)',
              }}
            >
              {/* soft glow accents */}
              <div className="absolute -top-16 -right-12 w-48 h-48 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(168,85,247,0.16), transparent 70%)' }} />
              <div className="absolute -bottom-20 -left-10 w-44 h-44 rounded-full pointer-events-none" style={{ background: 'radial-gradient(circle, rgba(217,70,239,0.09), transparent 70%)' }} />

            {/* Name + handle + share */}
            <div className="relative flex items-start justify-between mb-5">
              <div className="flex min-w-0 items-center gap-3">
                {userProfileData?.avatar && (
                  <img
                    src={userProfileData.avatar}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-full border-2 border-white/20 object-cover shadow-lg"
                  />
                )}
                <div className="min-w-0">
                <h1 className="text-lg font-bold text-white leading-tight truncate">
                  {userProfileData?.first_name && userProfileData?.last_name
                    ? `${userProfileData.first_name} ${userProfileData.last_name}`.trim()
                    : userProfileData?.first_name || userProfileData?.user_name || user?.user_metadata?.user_name || user?.user_metadata?.first_name || 'User'}
                </h1>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xs" style={{ color: 'rgba(255,255,255,0.45)' }}>
                    @{userProfileData?.user_name || user?.user_metadata?.user_name || (user?.email?.split('@')[0]) || 'user'}
                  </span>
                  {userBadges.some((b: any) => b.slug === 'insider') && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold tracking-wide bg-gradient-to-r from-violet-600 to-indigo-600 text-white">
                      Insider
                    </span>
                  )}
                  {isOwnProfile && (
                    <button
                      className="flex items-center gap-0.5 transition-all hover:opacity-80"
                      style={{ color: 'rgba(255,255,255,0.3)' }}
                      onClick={() => {
                        setEditUsername(userProfileData?.user_name || '');
                        setEditFirstName(userProfileData?.first_name || '');
                        setEditLastName(userProfileData?.last_name || '');
                        setIsEditProfileOpen(true);
                      }}
                      data-testid="button-edit-profile"
                    >
                      <Settings size={9} />
                      <span className="text-[9px]">Edit profile</span>
                    </button>
                  )}
                </div>
                </div>
              </div>
              {!isOwnProfile && user && (
                <button
                  type="button"
                  onClick={() => setIsProfileOptionsOpen(true)}
                  className="ml-auto mr-3 mt-1 shrink-0 rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Profile options"
                  data-testid="button-profile-options"
                >
                  <MoreHorizontal size={18} />
                </button>
              )}
              <button
                onClick={() => setProfileShareMenuOpen(true)}
                className="text-white/50 hover:text-white/90 transition-colors flex-shrink-0 mt-1"
                data-testid="button-share-profile-inline"
              >
                <CornerUpRight size={16} />
              </button>
            </div>

            {isOwnProfile && (
              <p
                className="relative mb-1 text-[11px] sm:text-[12px] font-bold uppercase leading-snug tracking-[0.08em]"
                style={{ color: 'rgba(192,160,255,0.9)', overflowWrap: 'anywhere' }}
                data-testid="dna-profile-label"
              >
                <span style={{
                  backgroundImage: 'linear-gradient(90deg, #60a5fa 0%, #a78bfa 55%, #c084fc 100%)',
                  backgroundClip: 'text',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}>
                  Your Entertainment DNA<sup className="text-[0.65em] leading-none">™</sup> Profile
                </span>
              </p>
            )}

            {/* Full-width archetype */}
            <div className="grid w-fit max-w-full" data-testid="dna-archetype-group">
            <div className="relative min-w-0">
              <div className="flex-1 min-w-0">
                {dnaProfile ? (() => {
                  const archetypeInfo = dnaProfile.core_archetype ? DNA_ARCHETYPE_MAP[dnaProfile.core_archetype] : null;
                  const archetypeName = dnaProfile.core_archetype
                    ? (dnaProfile.label?.trim() || archetypeInfo?.displayName || null)
                    : null;
                  if (!archetypeName) return (
                    <div>
                      <p className="text-[11px]" style={{ color: 'rgba(255,255,255,0.4)' }}>DNA profile needs refresh</p>
                      {isOwnProfile && (
                        <button
                          onClick={handleRegenerateDna}
                          disabled={isRegeneratingDna}
                          className="mt-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold text-white disabled:opacity-60"
                          style={{ background: 'linear-gradient(90deg, #7c3aed, #a855f7)' }}
                          data-testid="button-refresh-dna"
                        >
                          {isRegeneratingDna ? 'Refreshing…' : 'Refresh my DNA'}
                        </button>
                      )}
                    </div>
                  );
                  const archetypeWords = archetypeName.trim().split(/\s+/);
                  return (
                    <h2
                      className="text-2xl font-bold tracking-tight leading-[1.12] text-white sm:text-[28px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection('dna');
                          setDnaActiveTab('dna');
                          window.setTimeout(() => {
                            dnaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 50);
                        }}
                        aria-label={`${archetypeName} — Jump to your DNA profile`}
                        data-testid="profile-dna-title"
                        className="block max-w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
                      >
                        {archetypeWords.map((word, index) => (
                          <span key={`${word}-${index}`}>
                            {index > 0 && ' '}
                            <span className="inline-block" style={{ maxWidth: '100%', overflowWrap: 'break-word' }}>
                              {word}
                              {index === archetypeWords.length - 1 && (
                                <ChevronRight
                                  size={16}
                                  strokeWidth={2}
                                  className="ml-1 inline-block align-baseline text-violet-200/70"
                                  aria-hidden="true"
                                />
                              )}
                            </span>
                          </span>
                        ))}
                      </button>
                    </h2>
                  );
                })() : null}
              </div>
            </div>

            {isOwnProfile && dnaProfileStatus === 'no_profile' && dnaProfileConfirmedMissing && (
              <DnaCompletionPrompt onClick={handleTakeDNASurvey} />
            )}

            {/* Secondary archetypes — clean plain text */}
            {dnaProfile && Array.isArray(dnaProfile.secondary_archetypes) && dnaProfile.secondary_archetypes.length > 0 && (() => {
              const fmtArch = (k: string) => k.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
              const names = (dnaProfile.secondary_archetypes as string[]).slice(0, 2).map(fmtArch);
              return (
                <p
                  className="relative mt-2 text-sm font-medium leading-snug text-violet-200/85"
                  data-testid="dna-secondary-archetypes"
                  aria-label="Secondary archetypes"
                >
                  {names.map((name, idx) => (
                    <span key={name}>
                      {idx > 0 && <span className="mx-1.5 text-violet-400/70" aria-hidden="true">•</span>}
                      {name}
                    </span>
                  ))}
                </p>
              );
            })()}
            </div>

            {/* DNA profile description — tease + dropdown */}
            {dnaProfile?.profile_text && (
              <div className="relative mt-4">
                <ExpandableProfileText text={dnaProfile.profile_text} dark />
              </div>
            )}

            {/* Divider */}
            <div className="relative my-5 h-px" style={{ background: 'rgba(255,255,255,0.08)' }} />

            {/* Stats — 3-column row */}
            <div className="relative mb-5 grid grid-cols-3">
              {/* Points */}
              <button
                onClick={() => setLocation('/points')}
                className="flex justify-center text-left transition-all active:scale-95"
                data-testid="points-breakdown-link"
              >
                <span className="flex w-[84px] -translate-x-2 flex-col items-start">
                  <span className="flex items-center gap-2">
                    <Trophy size={22} className="text-amber-400" />
                    <span className="font-serif text-[25px] font-medium leading-none tracking-[-.04em] text-white">
                      {isLoadingPoints ? '…' : (userPoints?.all_time || 0).toLocaleString()}
                    </span>
                  </span>
                  <span className="mt-1.5 text-[8px] font-bold uppercase tracking-[.12em]" style={{ color: 'rgba(255,255,255,0.68)' }}>Points</span>
                </span>
              </button>

              {/* Leaderboard */}
              <Link href="/leaderboard">
                <div className="flex justify-center border-l border-white/10 text-left cursor-pointer transition-all active:scale-95">
                  <span className="flex w-[84px] translate-x-2 flex-col items-start">
                    <span className="flex items-center gap-2">
                      <Medal size={22} className="text-purple-300" />
                      <span className="font-serif text-[25px] font-medium leading-none tracking-[-.04em] text-white">
                        {userRank ? `#${userRank.global}` : '—'}
                      </span>
                    </span>
                    <span className="mt-1.5 text-[8px] font-bold uppercase tracking-[.12em]" style={{ color: 'rgba(255,255,255,0.68)' }}>Leaderboard</span>
                  </span>
                </div>
              </Link>

              {/* Tracked */}
              <div className="flex justify-center border-l border-white/10 text-left">
                <span className="flex w-[84px] flex-col items-start">
                  <span className="flex items-center gap-2">
                    <BarChart3 size={22} className="text-violet-300" />
                    <span className="font-serif text-[25px] font-medium leading-none tracking-[-.04em] text-white">
                      {!isOwnProfile && friendshipStatus !== 'friends' ? '—' : totalItemsLogged}
                    </span>
                  </span>
                  <span className="mt-1.5 text-[8px] font-bold uppercase tracking-[.12em]" style={{ color: 'rgba(255,255,255,0.68)' }}>Tracked</span>
                </span>
              </div>
            </div>

            </div>{/* closes dark DNA card */}

          </div>{/* closes max-w-4xl inner */}
        </div>{/* closes dark hero wrapper */}

        <div className="max-w-4xl mx-auto px-4">
          {/* Top 5 — first in the light section */}
          {viewingUserId && (
            <div className="pt-5">
              <ProfileTopFive key={viewingUserId} userId={viewingUserId} isOwnProfile={isOwnProfile}
                hasDnaProfile={Boolean(dnaProfile?.id)} onDnaUpdated={setDnaProfile} />
            </div>
          )}

          {/* Bio */}
          {userProfileData?.bio && (
            <div className="mt-4">
              <p className="text-gray-700 leading-relaxed">{userProfileData.bio}</p>
            </div>
          )}

          {/* Add Friend Button - Only shown when viewing other users */}
          {!isOwnProfile && (
            <div className="mt-6">
              {!user ? (
                <Button
                  onClick={() => setIsAuthModalOpen(true)}
                  className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-full px-8 py-3 text-base font-semibold shadow-lg hover:shadow-xl transition-all"
                  data-testid="button-signin-to-connect"
                >
                  <Users size={20} className="mr-2" />
                  Sign In to Connect
                </Button>
              ) : friendshipStatus !== 'loading' && (
                <div className="flex items-center gap-3 flex-wrap">
                  {friendshipStatus === 'friends' ? (
                    <>
                      <Button
                        disabled
                        className="bg-gray-300 text-gray-600 rounded-full px-5 py-3 text-sm font-semibold cursor-not-allowed"
                        data-testid="button-already-friends"
                      >
                        <Users size={18} className="mr-2" />
                        Already Friends
                      </Button>
                      {viewingUserId && dnaProfileStatus === 'has_profile' && (
                        <FriendDNACompareButton
                          friendId={viewingUserId}
                          friendName={userProfileData?.first_name || userProfileData?.user_name || 'Friend'}
                          userDnaLevel={viewerHasSurvey && viewerItemCount >= 10 ? 2 : viewerHasSurvey ? 1 : 0}
                          userItemCount={viewerItemCount}
                          hasSurvey={viewerHasSurvey}
                          onCompare={handleCompareFromFriendProfile}
                          isComparing={isComparingWithProfileFriend}
                        />
                      )}
                    </>
                  ) : friendshipStatus === 'pending_sent' ? (
                    <Button
                      disabled
                      className="bg-gray-300 text-gray-600 rounded-full px-8 py-3 text-base font-semibold cursor-not-allowed"
                      data-testid="button-request-pending"
                    >
                      <Clock size={20} className="mr-2" />
                      Request Pending
                    </Button>
                  ) : friendshipStatus === 'pending_received' ? (
                    <Button
                      onClick={() => setLocation('/people?tab=friends')}
                      className="bg-gradient-to-r from-green-600 to-teal-600 hover:from-green-700 hover:to-teal-700 text-white rounded-full px-8 py-3 text-base font-semibold shadow-lg hover:shadow-xl transition-all"
                      data-testid="button-accept-request"
                    >
                      <Users size={20} className="mr-2" />
                      Accept Friend Request
                    </Button>
                  ) : (
                    <Button
                      onClick={() => viewingUserId && sendFriendRequest(viewingUserId)}
                      disabled={isSendingRequest || !viewingUserId}
                      className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-full px-8 py-3 text-base font-semibold shadow-lg hover:shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      data-testid="button-add-friend"
                    >
                      {isSendingRequest ? (
                        <>
                          <Loader2 size={20} className="mr-2 animate-spin" />
                          Sending...
                        </>
                      ) : (
                        <>
                          <Users size={20} className="mr-2" />
                          Add Friend
                        </>
                      )}
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section navigation (only for own profile) */}
        {isOwnProfile && (
        <div className="bg-[#fbf8f5] px-4 pt-1">
          <div className="mx-auto flex w-full max-w-sm rounded-full bg-[#f0eff2] p-[3px]" role="tablist" aria-label="Profile sections">
            <button
              onClick={() => setActiveSection('dna')}
              role="tab"
              aria-selected={activeSection === 'dna'}
              className={`flex min-h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f0eff2] ${
                activeSection === 'dna'
                  ? 'bg-[#7040dc] text-white shadow-[0_1px_3px_rgba(48,25,93,0.18)]'
                  : 'text-[#64636d] hover:bg-[#e9e7ed] hover:text-[#35333d]'
              }`}
              data-testid="nav-dna-profile"
            >
              <Dna size={17} strokeWidth={activeSection === 'dna' ? 2.25 : 1.8} aria-hidden="true" />
              <span>DNA</span>
            </button>
            <button
              onClick={() => setActiveSection('all-media')}
              role="tab"
              aria-selected={activeSection === 'all-media'}
              className={`flex min-h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7040dc] focus-visible:ring-offset-2 focus-visible:ring-offset-[#f0eff2] ${
                activeSection === 'all-media'
                  ? 'bg-[#7040dc] text-white shadow-[0_1px_3px_rgba(48,25,93,0.18)]'
                  : 'text-[#64636d] hover:bg-[#e9e7ed] hover:text-[#35333d]'
              }`}
              data-testid="nav-all-media"
            >
              <List size={17} strokeWidth={activeSection === 'all-media' ? 2.25 : 1.8} aria-hidden="true" />
              <span>My Media</span>
            </button>
          </div>
        </div>
        )}

        {/* Section Navigation for Friend Profiles */}
        {!isOwnProfile && friendshipStatus === 'friends' && (
          <div className="bg-[#fbf8f5] px-4 pt-4">
            <div className="mx-auto flex w-full max-w-sm rounded-[14px] bg-[#eee8f0] p-1" role="tablist" aria-label="Friend profile sections">
              <button
                onClick={() => setActiveSection('dna')}
                role="tab"
                aria-selected={activeSection === 'dna'}
                className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition-all ${
                  activeSection === 'dna'
                    ? 'bg-[#fffdfb] text-[#5b3879] shadow-[0_2px_8px_rgba(48,27,62,0.12)]'
                    : 'text-[#817487] hover:bg-white/35 hover:text-[#4d4051]'
                }`}
                data-testid="tab-friend-dna"
              >
                <Dna size={17} strokeWidth={activeSection === 'dna' ? 2.25 : 1.8} aria-hidden="true" />
                <span>DNA</span>
              </button>
              <button
                onClick={() => setActiveSection('their-media')}
                role="tab"
                aria-selected={activeSection === 'their-media'}
                className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold transition-all ${
                  activeSection === 'their-media'
                    ? 'bg-[#fffdfb] text-[#5b3879] shadow-[0_2px_8px_rgba(48,27,62,0.12)]'
                    : 'text-[#817487] hover:bg-white/35 hover:text-[#4d4051]'
                }`}
                data-testid="tab-friend-media"
              >
                <List size={17} strokeWidth={activeSection === 'their-media' ? 2.25 : 1.8} aria-hidden="true" />
                <span>Their Media</span>
              </button>
            </div>
          </div>
        )}

        {/* Their Media — friend lists */}
        {!isOwnProfile && friendshipStatus === 'friends' && activeSection === 'their-media' && (
          <div className="px-4 py-4 space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
              <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                <List size={14} className="text-purple-600" />
                Lists
              </h4>
              {userLists && userLists.length > 0 ? (
                <div className="space-y-2">
                  {userLists.map((list: any) => {
                    const itemCount = list.items?.length ?? list.item_count ?? 0;
                    return (
                      <div
                        key={list.id}
                        className="flex items-center justify-between py-1.5 px-2 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors"
                        onClick={() => {
                          const listSlug = list.title.toLowerCase().replace(/\s+/g, '-');
                          const userParam = viewingUserId ? `?user=${viewingUserId}` : '';
                          setLocation(`/list/${listSlug}${userParam}`);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 bg-gradient-to-br from-purple-100 to-blue-100 rounded flex items-center justify-center">
                            {list.title === 'Want to Watch' || list.title === 'Want To' ? <Play className="text-purple-600" size={12} /> :
                             list.title === 'Currently' ? <Clock className="text-blue-600" size={12} /> :
                             list.title === 'Completed' || list.title === 'Finished' ? <Trophy className="text-green-600" size={12} /> :
                             <List className="text-purple-600" size={12} />}
                          </div>
                          <span className="text-sm font-medium text-gray-800">{list.title}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-xs text-gray-500">{itemCount}</span>
                          <ChevronRight size={14} className="text-gray-400" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-gray-500 text-center py-2">No lists yet</p>
              )}
            </div>
          </div>
        )}

        {/* Full DNA Section for Own Profile */}
        {isOwnProfile && activeSection === 'dna' && (
          <div ref={dnaRef} className="px-4 py-4 space-y-4">
            {dnaProfileStatus === 'has_profile' && dnaProfile ? (
              <>
                <div className="rounded-2xl bg-white px-5 py-5" data-testid="dna-full-description-card">
                  {dnaProfile.profile_text && (
                    <>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#55217f]">
                        Your Entertainment DNA<sup className="text-[0.65em] leading-none">™</sup> Profile
                      </p>
                      {(dnaProfile.label?.trim() || (dnaProfile.core_archetype && DNA_ARCHETYPE_MAP[dnaProfile.core_archetype]?.displayName)) && (
                        <h4 className="mt-1.5 text-[20px] font-bold leading-snug tracking-[-0.02em] text-[#171129]">
                          {dnaProfile.label?.trim() || (dnaProfile.core_archetype ? DNA_ARCHETYPE_MAP[dnaProfile.core_archetype]?.displayName : '')}
                        </h4>
                      )}
                      <p className="mt-2.5 text-[14px] leading-[1.6] text-[#3a3347]">
                        {dnaProfile.profile_text}
                      </p>
                    </>
                  )}
                  <div className={dnaProfile.profile_text ? "mt-5 grid grid-cols-3 gap-3 border-t border-[#ded2e7] pt-4" : "grid grid-cols-3 gap-3"}>
                    <div>
                      <p className="font-serif text-lg font-bold leading-none text-[#6f35a0]">{dominantRecentCount}/{recentDnaItems.length}</p>
                      <p className="mt-1 text-[9px] leading-tight text-[#776982]">Recent picks that are {dominantRecentLabel}.</p>
                    </div>
                    <div>
                      <p className="font-serif text-lg font-bold leading-none text-[#6f35a0]">{recentHighlyRatedCount}/{recentDnaItems.length}</p>
                      <p className="mt-1 text-[9px] leading-tight text-[#776982]">Recent picks rated 4★+.</p>
                    </div>
                    <div>
                      <p className="font-serif text-lg font-bold leading-none text-[#6f35a0]">
                        {fiveStarDominantPercent !== null ? `${fiveStarDominantPercent}%` : recentDnaTypeVariety}
                      </p>
                      <p className="mt-1 text-[9px] leading-tight text-[#776982]">
                        {fiveStarDominantPercent !== null ? `Share of 5★ picks that are ${dominantRecentLabel}.` : `Formats in the last ${recentDnaItems.length}.`}
                      </p>
                    </div>
                  </div>
                </div>
                {/* Mostly Into + Loved Lately */}
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                  <div className="grid grid-cols-2 gap-4">
                    {/* Mostly Into */}
                    <div>
                      <h3 className="mb-3 text-[10px] font-medium uppercase tracking-[0.16em] text-[#685873]">Mostly Into</h3>
                      {dnaGenreSignals.length > 0 ? (() => {
                        const total = dnaGenreSignals.reduce((s: number, g: any) => s + g.source_count, 0) || 1;
                        const top = dnaGenreSignals.slice(0, 3);
                        const colors = ['#ec4899', '#7c3aed', '#2563eb'];
                        return (
                          <div className="space-y-3">
                            {top.map((g: any, i: number) => {
                              const pct = Math.round((g.source_count / total) * 100);
                              const label = g.signal_value.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
                              return (
                                <div key={i}>
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-xs font-medium text-gray-700 truncate">{label}</span>
                                    <span className="text-xs font-semibold text-gray-500 ml-2 flex-shrink-0">{pct}%</span>
                                  </div>
                                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: colors[i % colors.length] }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })() : (
                        <p className="text-xs text-gray-400">Not enough data yet</p>
                      )}
                    </div>
                    {/* Loved Lately */}
                    <div>
                      <h3 className="mb-3 text-[10px] font-medium uppercase tracking-[0.16em] text-[#685873]">Loved Lately</h3>
                      {(() => {
                        const items = lovedLatelyItems;
                        if (items.length === 0) return <p className="text-xs text-gray-400">No recent favorites yet</p>;
                        return (
                          <div className="space-y-2.5">
                            {items.map((item: any) => (
                              <div
                                key={item.id}
                                className="flex items-center gap-2.5 cursor-pointer"
                                onClick={() => {
                                  const id = (item.external_id || '').toString().replace(/^\//, '');
                                  if (id) setLocation(`/media/${item.media_type || 'movie'}/${item.external_source || 'tmdb'}/${id}`);
                                }}
                              >
                                <div className="w-9 h-12 rounded-md overflow-hidden bg-gray-100 flex-shrink-0">
                                  {item.image_url || isBookArtworkType(item.media_type)
                                    ? <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing={isBookArtworkType(item.media_type)} className="w-full h-full object-cover" />
                                    : <div className="w-full h-full flex items-center justify-center"><Film size={14} className="text-gray-400" /></div>}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-gray-900 truncate">{item.title}</p>
                                  <p className="text-[10px] text-gray-400">{item.media_type === 'tv' ? 'TV Show' : (item.media_type ? item.media_type.charAt(0).toUpperCase() + item.media_type.slice(1) : '')}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* Your DNA Journey */}
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                  <div>
                    {/* Journey */}
                    <div>
                      <h3 className="text-xs font-bold text-gray-900 mb-3">Your DNA Journey</h3>
                      {dnaSnapshots.length > 0 ? (() => {
                        const ARCHETYPE_NAMES: Record<string, string> = {
                          theory_crafter: 'The Theory Crafter', comfort_rewatcher: 'The Comfort Rewatcher',
                          prestige_detective: 'The Prestige Detective', emotional_binger: 'The Emotional Binger',
                          first_episode_judge: 'The First Episode Judge', hidden_gem_hunter: 'The Hidden Gem Hunter',
                          dark_season_devotee: 'The Dark Season Devotee', story_sharer: 'The Story Sharer',
                          slow_burn_devotee: 'The Slow Burn Devotee', genre_loyalist: 'The Genre Loyalist',
                          era_hopper: 'The Era Hopper', taste_signaler: 'The Taste Signaler',
                          chaos_watcher: 'The Chaos Watcher', lore_diver: 'The Lore Diver',
                          completionist: 'The Completionist', mood_matcher: 'The Mood Matcher',
                          culture_tracker: 'The Culture Tracker', nostalgia_keeper: 'The Nostalgia Keeper',
                          action_seeker: 'The Action Seeker', social_watcher: 'The Social Watcher',
                        };
                        const fmtDate = (iso: string) => {
                          const d = new Date(iso);
                          const now = new Date();
                          const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
                          if (diffDays === 0) return 'Today';
                          if (diffDays === 1) return 'Yesterday';
                          if (diffDays < 7) return `${diffDays}d ago`;
                          return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                        };
                        const shown = dnaSnapshots.slice(0, 4);
                        return (
                          <div className="relative">
                            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-gray-100" />
                            <div className="space-y-3">
                              {shown.map((snap: any, i: number) => (
                                <div key={snap.created_at} className="flex items-start gap-3 relative">
                                  <div className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 mt-0.5 ${i === 0 ? 'bg-purple-500 border-purple-500' : 'bg-white border-gray-300'}`} />
                                  <div className="flex-1 min-w-0">
                                    <span className={`block text-[10px] font-medium ${i === 0 ? 'text-purple-500' : 'text-gray-400'}`}>
                                      {i === 0 ? 'Now' : fmtDate(snap.created_at)}
                                    </span>
                                    <span className={`block text-xs font-semibold truncate ${i === 0 ? 'text-purple-700' : 'text-gray-700'}`}>
                                      {(ARCHETYPE_NAMES[snap.core_archetype] ?? snap.core_archetype ?? '').replace(/^The\s+/, '')}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })() : (
                        <p className="text-xs text-gray-400">No journey yet</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div>
                  <div>
                    <button
                      onClick={() => setProfileShareMenuOpen(true)}
                      className="w-full flex flex-col items-center gap-1.5 py-3 rounded-2xl bg-white border border-gray-100 shadow-sm hover:bg-gray-50 transition-colors"
                    >
                      <Share2 size={18} className="text-purple-500" />
                      <span className="text-[10px] font-semibold text-gray-700">Share DNA</span>
                    </button>
                  </div>
                </div>

                {/* Recommendations */}
                <div>
                  <RecommendationsGlimpse />
                </div>

              </>
            ) : dnaProfileStatus === 'loading' || dnaProfileStatus === 'generating' ? (
              <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm" aria-label="Loading Entertainment DNA">
                <div className="animate-pulse space-y-4">
                  <div className="h-4 w-32 bg-gray-100 rounded" />
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <div className="h-3 bg-gray-100 rounded" />
                      <div className="h-3 w-4/5 bg-gray-100 rounded" />
                      <div className="h-3 w-3/5 bg-gray-100 rounded" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 bg-gray-100 rounded" />
                      <div className="h-3 w-4/5 bg-gray-100 rounded" />
                      <div className="h-3 w-2/3 bg-gray-100 rounded" />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-6 px-4 text-center">
                <h3 className="font-fraunces text-2xl sm:text-3xl font-semibold leading-tight tracking-tight text-gray-900 mb-2">
                  Complete Your Entertainment DNA<sup className="text-[0.65em] leading-none">™</sup> Profile
                </h3>
                <p className="text-gray-600 text-xs mb-4">Answer a few questions to unlock your Entertainment DNA™ profile</p>
                <button
                  onClick={() => setLocation('/onboarding?resume=dna')}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#9f75bd] bg-white px-4 py-2 text-sm font-bold text-[#55217f] transition hover:bg-[#faf6fc] active:scale-[0.98]"
                >
                  Finish Here
                </button>
              </div>
            )}

            {/* ── Compare DNA ── */}
            {dnaActiveTab === 'compare' && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Compare DNA</h3>
                {!dnaCanCompare ? (
                  <div className="text-center py-6">
                    <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                      <Lock size={20} className="text-gray-400" />
                    </div>
                    <h3 className="font-semibold text-gray-900 text-sm mb-1">Comparison Locked</h3>
                    <p className="text-gray-500 text-xs mb-3">
                      {dnaProfileStatus !== 'has_profile'
                        ? "Complete your Entertainment DNA to unlock comparisons"
                        : `Log ${Math.max(0, 10 - dnaItemCount)} more items to unlock`}
                    </p>
                    {dnaProfileStatus !== 'has_profile' && (
                      <Button onClick={() => setLocation('/onboarding?resume=dna')} size="sm" className="bg-purple-600 hover:bg-purple-700 text-white text-xs">
                        Finish My DNA
                      </Button>
                    )}
                  </div>
                ) : isLoadingDnaFriends ? (
                  <div className="flex justify-center py-6"><Loader2 className="animate-spin text-purple-600" size={24} /></div>
                ) : dnaCompareFriends.length === 0 ? (
                  <div className="text-center py-6">
                    <Users size={28} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-sm text-gray-600 mb-1">No friends yet</p>
                    <p className="text-xs text-gray-500 mb-3">Add friends to compare your entertainment DNA</p>
                    <Button variant="outline" size="sm" onClick={() => setLocation('/people?tab=friends')} className="border-purple-200 hover:border-purple-300 text-xs">
                      <Users size={14} className="mr-1.5" />
                      Find Friends
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {dnaEligibleFriends.length > 0 && (
                      <div>
                        <p className="text-xs text-gray-600 mb-2">Select a friend to compare:</p>
                        <div className="flex flex-wrap gap-2">
                          {dnaEligibleFriends.map((friend: any) => (
                            <button
                              key={friend.id}
                              onClick={() => handleDnaSelectFriend(friend.id)}
                              className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs transition-all ${
                                dnaSelectedFriendId === friend.id
                                  ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-md'
                                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                              }`}
                            >
                              <div className="w-5 h-5 rounded-full bg-purple-200 flex items-center justify-center text-purple-700 text-xs font-medium overflow-hidden">
                                {friend.avatar_url ? <img src={friend.avatar_url} alt={friend.user_name} className="w-5 h-5 rounded-full object-cover" /> : friend.user_name.charAt(0).toUpperCase()}
                              </div>
                              <span>{friend.user_name}</span>
                              {dnaSelectedFriendId === friend.id && <X size={12} />}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {dnaSelectedFriendId && (
                      <div className="pt-3 border-t border-gray-100">
                        {dnaIsComparing && (
                          <div className="flex flex-col items-center py-6">
                            <Loader2 className="animate-spin text-purple-600 mb-2" size={28} />
                            <p className="text-xs text-gray-600">Comparing with {dnaSelectedFriend?.user_name}...</p>
                          </div>
                        )}
                        {dnaCompareError && (
                          <div className="text-center py-4">
                            <p className="text-xs text-red-600 mb-2">{dnaCompareError}</p>
                            <Button variant="outline" size="sm" onClick={() => handleDnaSelectFriend(dnaSelectedFriendId)} className="text-xs">Try Again</Button>
                          </div>
                        )}
                        {!dnaIsComparing && !dnaCompareError && dnaComparisonResult && (
                          <div className="space-y-3">
                            {!isDnaComparisonReady(dnaComparisonResult) ? (
                              <DnaComparisonDeveloping friendName={dnaSelectedFriend?.user_name} />
                            ) : (
                              <>
                            <div ref={dnaComparisonCardRef} className="bg-gradient-to-br from-purple-50 to-indigo-50 rounded-xl p-4">
                              <div className="text-center mb-4">
                                <div className={`text-4xl font-bold ${getDnaMatchColor(dnaComparisonResult.match_score)}`}>{dnaComparisonResult.match_score}%</div>
                                <p className="text-gray-600 text-xs mt-1">Entertainment DNA Match</p>
                              </div>
                              <div className="flex items-center justify-center gap-4 mb-4">
                                <div className="text-center">
                                  <div className="w-10 h-10 rounded-full bg-purple-200 mx-auto mb-1 flex items-center justify-center text-purple-700 font-semibold text-sm overflow-hidden ring-2 ring-purple-300">
                                    {user?.user_metadata?.avatar_url ? <img src={user.user_metadata.avatar_url} alt="You" className="w-10 h-10 rounded-full object-cover" /> : user?.email?.charAt(0).toUpperCase() || 'Y'}
                                  </div>
                                  <p className="text-xs text-gray-600">You</p>
                                </div>
                                <div className="text-purple-400 text-sm">×</div>
                                <div className="text-center">
                                  <div className="w-10 h-10 rounded-full bg-indigo-200 mx-auto mb-1 flex items-center justify-center text-indigo-700 font-semibold text-sm overflow-hidden ring-2 ring-indigo-300">
                                    {dnaSelectedFriend?.avatar_url ? <img src={dnaSelectedFriend.avatar_url} alt={dnaSelectedFriend.user_name} className="w-10 h-10 rounded-full object-cover" /> : dnaSelectedFriend?.user_name.charAt(0).toUpperCase()}
                                  </div>
                                  <p className="text-xs text-gray-600">{dnaSelectedFriend?.user_name}</p>
                                </div>
                              </div>
                              {dnaComparisonResult.insights?.compatibilityLine && (
                                <p className="text-xs text-purple-700 text-center italic mb-3">"{dnaComparisonResult.insights.compatibilityLine}"</p>
                              )}
                              {dnaComparisonResult.shared_titles?.length > 0 && (
                                <div className="mb-3">
                                  <p className="text-xs text-gray-500 mb-1.5 flex items-center gap-1"><Heart size={10} className="text-red-400" /> You both love</p>
                                  <div className="flex flex-wrap gap-1">
                                    {dnaComparisonResult.shared_titles.slice(0, 4).map((item: any, idx: number) => (
                                      <span key={idx} className="text-xs text-gray-700 bg-white/70 px-2 py-0.5 rounded-full">{item.title}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {dnaComparisonResult.shared_genres?.length > 0 && (
                                <div className="mb-3">
                                  <p className="text-xs text-gray-500 mb-1.5">Shared genres</p>
                                  <div className="flex flex-wrap gap-1">
                                    {dnaComparisonResult.shared_genres.slice(0, 5).map((genre: string, idx: number) => (
                                      <span key={idx} className="text-xs text-purple-600 bg-purple-100/60 px-2 py-0.5 rounded-full">{genre}</span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {dnaComparisonResult.insights?.consumeTogether && (
                                <div className="pt-2 border-t border-purple-100">
                                  <p className="text-xs text-gray-500 mb-1.5 flex items-center gap-1"><Sparkles size={10} className="text-amber-500" /> Watch together</p>
                                  <div className="space-y-1">
                                    {dnaComparisonResult.insights.consumeTogether.movies?.slice(0, 2).map((item: string, idx: number) => (
                                      <p key={idx} className="text-xs text-gray-700 flex items-center gap-1"><Film size={10} className="text-gray-400" /> {item}</p>
                                    ))}
                                    {dnaComparisonResult.insights.consumeTogether.tv?.slice(0, 2).map((item: string, idx: number) => (
                                      <p key={idx} className="text-xs text-gray-700 flex items-center gap-1"><Tv size={10} className="text-gray-400" /> {item}</p>
                                    ))}
                                  </div>
                                </div>
                              )}
                              <div className="pt-2 mt-2 border-t border-purple-100 text-center">
                                <p className="text-xs text-gray-400">consumed.app</p>
                              </div>
                            </div>
                            <div className="flex gap-2 justify-center">
                              <Button variant="outline" size="sm" onClick={handleDnaDownloadComparison} className="border-purple-200 text-purple-600 text-xs">
                                <Share2 size={12} className="mr-1" />
                                Share Match
                              </Button>
                            </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {dnaEligibleFriends.length === 0 && dnaAlmostEligibleFriends.length > 0 && (
                      <div className="text-center py-3 bg-gray-50 rounded-lg">
                        <p className="text-xs text-gray-600">None of your friends are ready for comparison yet.</p>
                      </div>
                    )}
                    {dnaAlmostEligibleFriends.length > 0 && (
                      <div className="bg-gradient-to-r from-amber-50 to-orange-50 rounded-lg p-3 border border-amber-200">
                        <p className="text-xs font-medium text-amber-800 mb-2">Almost ready to compare:</p>
                        <div className="space-y-2">
                          {dnaAlmostEligibleFriends.slice(0, 3).map((friend: any) => {
                            const itemsNeeded = Math.max(0, 10 - friend.itemCount);
                            return (
                              <div key={friend.id} className="flex items-center justify-between bg-white/80 rounded-lg p-2">
                                <div className="flex items-center gap-2">
                                  <div className="w-7 h-7 rounded-full bg-amber-200 flex items-center justify-center text-amber-700 text-xs font-medium overflow-hidden">
                                    {friend.avatar_url ? <img src={friend.avatar_url} alt={friend.user_name} className="w-7 h-7 rounded-full object-cover" /> : friend.user_name.charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <p className="text-xs font-medium text-gray-800 cursor-pointer hover:text-purple-700" onClick={() => setLocation(`/user/${friend.id}`)}>{friend.user_name}</p>
                                    <p className="text-xs text-amber-600">{!friend.hasSurvey ? 'Needs survey' : `${itemsNeeded} more items`}</p>
                                  </div>
                                </div>
                                <Button variant="outline" size="sm" onClick={() => handleDnaNudgeFriend(friend)} className="border-amber-300 hover:bg-amber-100 text-amber-700 text-xs h-7 px-2">
                                  <Send size={10} className="mr-1" />
                                  Nudge
                                </Button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Full DNA Section for Friend Profiles */}
        {!isOwnProfile && activeSection === 'dna' && (
          <div ref={dnaRef} className="px-4 py-4 space-y-4">

            {dnaProfileStatus === 'has_profile' && dnaProfile && (
              <>
                <div className="rounded-2xl bg-white px-5 py-5" data-testid="dna-full-description-card">
                  {dnaProfile.profile_text && (
                    <>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#55217f]">
                        Entertainment DNA<sup className="text-[0.65em] leading-none">™</sup> Profile
                      </p>
                      {(dnaProfile.label?.trim() || (dnaProfile.core_archetype && DNA_ARCHETYPE_MAP[dnaProfile.core_archetype]?.displayName)) && (
                        <h4 className="mt-1.5 text-[20px] font-bold leading-snug tracking-[-0.02em] text-[#171129]">
                          {dnaProfile.label?.trim() || (dnaProfile.core_archetype ? DNA_ARCHETYPE_MAP[dnaProfile.core_archetype]?.displayName : '')}
                        </h4>
                      )}
                      <p className="mt-2.5 text-[14px] leading-[1.6] text-[#3a3347]">
                        {dnaProfile.profile_text}
                      </p>
                    </>
                  )}
                  <div className={dnaProfile.profile_text ? "mt-5 grid grid-cols-3 gap-3 border-t border-[#ded2e7] pt-4" : "grid grid-cols-3 gap-3"}>
                    <div>
                      <p className="font-serif text-lg font-bold leading-none text-[#6f35a0]">{dominantRecentCount}/{recentDnaItems.length}</p>
                      <p className="mt-1 text-[9px] leading-tight text-[#776982]">Recent picks that are {dominantRecentLabel}.</p>
                    </div>
                    <div>
                      <p className="font-serif text-lg font-bold leading-none text-[#6f35a0]">{recentHighlyRatedCount}/{recentDnaItems.length}</p>
                      <p className="mt-1 text-[9px] leading-tight text-[#776982]">Recent picks rated 4★+.</p>
                    </div>
                    <div>
                      <p className="font-serif text-lg font-bold leading-none text-[#6f35a0]">
                        {fiveStarDominantPercent !== null ? `${fiveStarDominantPercent}%` : recentDnaTypeVariety}
                      </p>
                      <p className="mt-1 text-[9px] leading-tight text-[#776982]">
                        {fiveStarDominantPercent !== null ? `Share of their 5★ picks that are ${dominantRecentLabel}.` : `Formats in their last ${recentDnaItems.length}.`}
                      </p>
                    </div>
                  </div>
                </div>
                {/* Mostly Into + Loved Lately */}
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <h3 className="mb-3 text-[10px] font-medium uppercase tracking-[0.16em] text-[#685873]">Mostly Into</h3>
                      {dnaGenreSignals.length > 0 ? (() => {
                        const total = dnaGenreSignals.reduce((sum: number, g: any) => sum + g.source_count, 0) || 1;
                        const top = dnaGenreSignals.slice(0, 3);
                        const colors = ['#ec4899', '#7c3aed', '#2563eb'];
                        return (
                          <div className="space-y-3">
                            {top.map((g: any, i: number) => {
                              const pct = Math.round((g.source_count / total) * 100);
                              const label = g.signal_value.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
                              return (
                                <div key={i}>
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="text-xs font-medium text-gray-700 truncate">{label}</span>
                                    <span className="text-xs font-semibold text-gray-500 ml-2 flex-shrink-0">{pct}%</span>
                                  </div>
                                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: colors[i % colors.length] }} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })() : (
                        <p className="text-xs text-gray-400">Not enough data yet</p>
                      )}
                    </div>
                    <div>
                      <h3 className="mb-3 text-[10px] font-medium uppercase tracking-[0.16em] text-[#685873]">Loved Lately</h3>
                      {(() => {
                        const items = lovedLatelyItems;
                        if (items.length === 0) return <p className="text-xs text-gray-400">No recent favorites yet</p>;
                        return (
                          <div className="space-y-2.5">
                            {items.map((item: any) => (
                              <div
                                key={item.id}
                                className="flex items-center gap-2.5 cursor-pointer"
                                onClick={() => {
                                  const id = (item.external_id || '').toString().replace(/^\//, '');
                                  if (id) setLocation(`/media/${item.media_type || 'movie'}/${item.external_source || 'tmdb'}/${id}`);
                                }}
                              >
                                <div className="w-9 h-12 rounded-md overflow-hidden bg-gray-100 flex-shrink-0">
                                  {item.image_url || isBookArtworkType(item.media_type)
                                    ? <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing={isBookArtworkType(item.media_type)} className="w-full h-full object-cover" />
                                    : <div className="w-full h-full flex items-center justify-center"><Film size={14} className="text-gray-400" /></div>}
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-gray-900 truncate">{item.title}</p>
                                  <p className="text-[10px] text-gray-400">{item.media_type === 'tv' ? 'TV Show' : (item.media_type ? item.media_type.charAt(0).toUpperCase() + item.media_type.slice(1) : '')}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* DNA Journey */}
                <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm">
                  <div>
                    <div>
                      <h3 className="text-xs font-bold text-gray-900 mb-3">DNA Journey</h3>
                      {dnaSnapshots.length > 0 ? (() => {
                        const ARCHETYPE_NAMES: Record<string, string> = {
                          theory_crafter: 'The Theory Crafter', comfort_rewatcher: 'The Comfort Rewatcher',
                          prestige_detective: 'The Prestige Detective', emotional_binger: 'The Emotional Binger',
                          first_episode_judge: 'The First Episode Judge', hidden_gem_hunter: 'The Hidden Gem Hunter',
                          dark_season_devotee: 'The Dark Season Devotee', story_sharer: 'The Story Sharer',
                          slow_burn_devotee: 'The Slow Burn Devotee', genre_loyalist: 'The Genre Loyalist',
                          era_hopper: 'The Era Hopper', taste_signaler: 'The Taste Signaler',
                          chaos_watcher: 'The Chaos Watcher', lore_diver: 'The Lore Diver',
                          completionist: 'The Completionist', mood_matcher: 'The Mood Matcher',
                          culture_tracker: 'The Culture Tracker', nostalgia_keeper: 'The Nostalgia Keeper',
                          action_seeker: 'The Action Seeker', social_watcher: 'The Social Watcher',
                        };
                        const fmtDate = (iso: string) => {
                          const d = new Date(iso);
                          const now = new Date();
                          const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000);
                          if (diffDays === 0) return 'Today';
                          if (diffDays === 1) return 'Yesterday';
                          if (diffDays < 7) return `${diffDays}d ago`;
                          return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                        };
                        const shown = dnaSnapshots.slice(0, 4);
                        return (
                          <div className="relative">
                            <div className="absolute left-[7px] top-2 bottom-2 w-px bg-gray-100" />
                            <div className="space-y-3">
                              {shown.map((snap: any, i: number) => (
                                <div key={snap.created_at} className="flex items-start gap-3 relative">
                                  <div className={`w-3.5 h-3.5 rounded-full border-2 flex-shrink-0 mt-0.5 ${i === 0 ? 'bg-purple-500 border-purple-500' : 'bg-white border-gray-300'}`} />
                                  <div className="flex-1 min-w-0">
                                    <span className={`block text-[10px] font-medium ${i === 0 ? 'text-purple-500' : 'text-gray-400'}`}>
                                      {i === 0 ? 'Now' : fmtDate(snap.created_at)}
                                    </span>
                                    <span className={`block text-xs font-semibold truncate ${i === 0 ? 'text-purple-700' : 'text-gray-700'}`}>
                                      {(ARCHETYPE_NAMES[snap.core_archetype] ?? snap.core_archetype ?? '').replace(/^The\s+/, '')}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })() : (
                        <p className="text-xs text-gray-400">No journey yet</p>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Badges Section */}
        {activeSection === 'badges' && (
          <div className="px-4 mb-8">
            <h3 className="text-xl font-bold text-gray-900 mb-4" style={{ letterSpacing: '-0.02em', fontFamily: 'Poppins, sans-serif' }}>
              {isOwnProfile ? 'Your' : `${userProfileData?.display_name || userProfileData?.first_name || 'Their'}'s`} Badges
            </h3>
            <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
              {userBadges.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {userBadges.map((badge: any) => (
                    <div
                      key={badge.id}
                      className="flex flex-col items-center p-4 rounded-xl border border-gray-100 hover:border-purple-200 transition-colors"
                      style={{ backgroundColor: `${badge.theme_color}08` }}
                    >
                      <span className="text-3xl mb-2">{badge.emoji}</span>
                      <span
                        className="font-semibold text-sm text-center"
                        style={{ color: badge.theme_color }}
                      >
                        {badge.name}
                      </span>
                      <p className="text-xs text-gray-500 text-center mt-1">{badge.description}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Medal size={28} className="text-gray-400" />
                  </div>
                  <h4 className="font-semibold text-gray-700 mb-2">No Badges Yet</h4>
                  <p className="text-sm text-gray-500 max-w-xs mx-auto">
                    Complete activities and reach milestones to earn badges!
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Friends Manager - Only show on own profile */}
        {activeSection === 'friends' && isOwnProfile && user?.id && (
          <div ref={friendsRef} className="px-4 mb-8 space-y-4">
            <FriendsManager userId={user.id} />

            {/* Compare DNA — full friends list with search */}
            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <div className="mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-gray-900">Your Friends</h3>
                  {dnaCompareFriends.length > 0 && (
                    <span className="bg-gray-600 text-white text-xs font-bold px-2 py-0.5 rounded-full">{dnaCompareFriends.length}</span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">Recommend something they might love</p>
              </div>
              {!dnaCanCompare ? (
                <p className="text-xs text-gray-500">
                  {dnaProfileStatus !== 'has_profile'
                    ? 'Complete your Entertainment DNA to unlock friend comparisons.'
                    : `Log ${Math.max(0, 10 - dnaItemCount)} more items to unlock friend comparisons.`}
                </p>
              ) : isLoadingDnaFriends ? (
                <div className="flex justify-center py-4"><Loader2 className="animate-spin text-purple-600" size={20} /></div>
              ) : dnaCompareFriends.length === 0 ? (
                <p className="text-xs text-gray-500">Add friends below to compare your entertainment DNA.</p>
              ) : (
                <>
                  <div className="relative mb-3">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                    <input
                      type="text"
                      placeholder="Search friends..."
                      value={friendCompareSearch}
                      onChange={(e) => setFriendCompareSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-purple-400"
                    />
                  </div>
                  <div className="space-y-2">
                    {dnaCompareFriends
                      .filter((f: any) => !friendCompareSearch.trim() || (f.user_name || '').toLowerCase().includes(friendCompareSearch.trim().toLowerCase()))
                      .map((friend: any) => (
                        <div key={friend.id} className="flex items-center gap-3 p-2.5 rounded-lg border border-gray-100 bg-gray-50/60">
                          <div
                            className="w-9 h-9 rounded-full bg-purple-100 flex items-center justify-center text-purple-700 text-sm font-semibold overflow-hidden flex-shrink-0 cursor-pointer"
                            onClick={() => setLocation(`/user/${friend.id}`)}
                          >
                            {friend.avatar_url
                              ? <img src={friend.avatar_url} alt={friend.user_name} className="w-9 h-9 rounded-full object-cover" />
                              : (friend.user_name || '?').charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p
                              className="text-sm font-medium text-gray-800 truncate cursor-pointer hover:text-purple-700"
                              onClick={() => setLocation(`/user/${friend.id}`)}
                              data-testid={`link-friend-profile-${friend.id}`}
                            >@{friend.user_name}</p>
                            <p className="text-xs text-gray-500">
                              {friend.isEligible
                                ? 'Ready to compare'
                                : !friend.hasSurvey
                                  ? 'Needs Entertainment DNA'
                                  : `${Math.max(0, 10 - friend.itemCount)} more items needed`}
                            </p>
                          </div>
                          <div className="flex flex-col items-stretch gap-1 flex-shrink-0">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setRecommendFriend(friend)}
                              className="border-purple-300 hover:bg-purple-50 text-purple-700 text-[11px] h-6 px-2.5 rounded-full"
                              data-testid={`button-recommend-${friend.id}`}
                            >
                              Recommend
                            </Button>
                          </div>
                        </div>
                      ))}
                    {friendCompareSearch.trim() && dnaCompareFriends.filter((f: any) => (f.user_name || '').toLowerCase().includes(friendCompareSearch.trim().toLowerCase())).length === 0 && (
                      <p className="text-xs text-gray-500 text-center py-3">No friends match "{friendCompareSearch.trim()}"</p>
                    )}
                  </div>
                </>
              )}
            </div>
            {/* Recommend media to a friend */}
            <Dialog open={!!recommendFriend} onOpenChange={(open) => { if (!open) closeRecommendDialog(); }}>
              <DialogContent className="rounded-2xl !bg-white w-[calc(100vw-2rem)] max-w-md flex flex-col gap-3" style={{ backgroundColor: 'white', maxHeight: '80vh' }}>
                <DialogHeader className="pb-0">
                  <DialogTitle className="text-base font-semibold text-gray-900">Recommend something to @{recommendFriend?.user_name}</DialogTitle>
                  <DialogDescription className="text-sm text-gray-500">
                    They'll get it as a notification.
                  </DialogDescription>
                </DialogHeader>

                {/* Type filter pills */}
                <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1 flex-shrink-0">
                  {([
                    { value: null,      label: 'All' },
                    { value: 'tv',      label: 'TV' },
                    { value: 'movie',   label: 'Movie' },
                    { value: 'book',    label: 'Book' },
                    { value: 'music',   label: 'Music' },
                    { value: 'podcast', label: 'Podcast' },
                  ] as const).map(({ value, label }) => (
                    <button
                      key={label}
                      onClick={() => setRecTypeFilter(value)}
                      className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
                        recTypeFilter === value
                          ? 'bg-purple-600 text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                      data-testid={`rec-filter-${label.toLowerCase()}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Search input */}
                <div className="relative flex-shrink-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                  <input
                    type="text"
                    value={recSearchQuery}
                    onChange={(e) => setRecSearchQuery(e.target.value)}
                    placeholder={recTypeFilter ? `Search ${recTypeFilter}s…` : 'Search movies, shows, books…'}
                    className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl bg-white text-sm text-gray-900 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    autoFocus
                    data-testid="input-recommend-search"
                  />
                </div>

                {/* Results */}
                {recIsSearching && (
                  <div className="flex justify-center py-4">
                    <Loader2 className="animate-spin text-purple-500" size={20} />
                  </div>
                )}
                {!recIsSearching && recSearchResults.length > 0 && (
                  <div className="overflow-y-auto border border-gray-100 rounded-xl flex-1 min-h-0">
                    {(recTypeFilter
                      ? recSearchResults.filter((r: any) => r.type === recTypeFilter || (recTypeFilter === 'book' && r.type === 'book_series'))
                      : recSearchResults
                    ).slice(0, 8).map((result: any, idx: number) => (
                      <button
                        key={`${result.external_id || result.title}-${idx}`}
                        onClick={() => handleSendRecommendation(result)}
                        disabled={isSendingRec}
                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 text-left border-b border-gray-50 last:border-0 disabled:opacity-60"
                        data-testid={`rec-result-${idx}`}
                      >
                        {(result.poster_url || result.image || isBookArtworkType(result.type || result.media_type)) && (
                          <BookArtworkImage src={result.poster_url || result.image} alt={result.title} coverAuthor={result.creator} fallbackWhenMissing={isBookArtworkType(result.type || result.media_type)} className="w-8 h-11 object-cover rounded flex-shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-gray-900 text-sm line-clamp-1">{result.title}</p>
                          <p className="text-xs text-gray-500 capitalize">{result.type}{result.year && ` • ${result.year}`}</p>
                          {result.creator && result.creator !== 'Unknown Author' && <p className="text-xs text-gray-400 truncate">{result.creator}</p>}
                        </div>
                        {isSendingRec ? (
                          <Loader2 size={16} className="animate-spin text-purple-500 shrink-0" />
                        ) : (
                          <Send size={16} className="text-purple-500 shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {!recIsSearching && recSearchQuery.trim().length >= 2 && recSearchResults.length === 0 && (
                  <p className="text-sm text-gray-500 text-center py-3">No results found for "{recSearchQuery.trim()}"</p>
                )}
              </DialogContent>
            </Dialog>
          </div>
        )}

        {/* Lists Section (own profile only) */}
        {activeSection === 'lists' && isOwnProfile && (
          <div ref={listsRef} className="px-4 mb-8">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                <input
                  type="text"
                  placeholder="Search within lists..."
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:border-purple-400"
                  data-testid="input-search-lists"
                />
              </div>
              {isLoadingLists ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="bg-gray-50 rounded-lg p-3 animate-pulse">
                      <div className="h-4 bg-gray-200 rounded w-1/3 mb-2" />
                      <div className="h-3 bg-gray-100 rounded w-1/4" />
                    </div>
                  ))}
                </div>
              ) : userLists.length === 0 ? (
                <div className="text-center py-6">
                  <List className="mx-auto mb-2 text-gray-300" size={28} />
                  <p className="text-sm text-gray-600">No lists yet</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {primaryMediaLists
                    .filter((list: any) => list.title.toLowerCase().includes(listSearch.toLowerCase()))
                    .map((list: any) => (
                    <div
                      key={list.id}
                      className="bg-gray-50 border border-gray-200 rounded-lg hover:border-purple-300 transition-colors cursor-pointer"
                      onClick={() => {
                        const listSlug = list.title.toLowerCase().replace(/\s+/g, '-');
                        setLocation(`/list/${listSlug}`);
                      }}
                      data-testid={`list-card-${list.id}`}
                    >
                      <div className="px-3 py-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2.5 flex-1">
                          <div className="w-8 h-8 bg-gradient-to-br from-purple-100 to-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                            {list.title === 'Currently' ? <Clock className="text-blue-600" size={16} /> :
                             list.title === 'Finished' || list.title === 'Completed' ? <Trophy className="text-green-600" size={16} /> :
                             list.title === 'Want To' || list.title === 'Want to Watch' ? <Play className="text-purple-600" size={16} /> :
                             <List className="text-gray-600" size={16} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-sm text-gray-900">{getDisplayTitle(list.title)}</span>
                              {!list.is_default && list.visibility === 'private' && (
                                <Lock size={10} className="text-gray-400 flex-shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-gray-500">{list.items?.length || 0} {list.items?.length === 1 ? 'item' : 'items'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Share2
                            className="text-gray-400 hover:text-purple-600 transition-colors"
                            size={16}
                            onClick={(e) => { e.stopPropagation(); handleShareListDirect(list.id, list.title); }}
                          />
                          <ChevronRight className="text-gray-400" size={18} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* All My Media Section (own profile only) */}
        {activeSection === 'all-media' && isOwnProfile && (
          <div className="px-4 pt-4 mb-8">
            <section className="overflow-hidden bg-[#fbf8f5]">
              <div className="px-4 pb-2 pt-5 sm:px-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#55217f]">My Media</p>
                  <button
                    onClick={() => setLocation('/add')}
                    className="flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#9f75bd] bg-white px-4 py-2 text-sm font-bold text-[#55217f] transition hover:bg-[#faf6fc] active:scale-[0.98]"
                  >
                    <Plus size={18} />
                    Add Media
                  </button>
                </div>
                <h4 className="max-w-[340px] text-[29px] font-bold leading-[1.16] tracking-[-0.035em] text-[#171129]">
                  Your entertainment,<br />all in one place.
                </h4>

                <div className="mt-6 flex items-end gap-2">
                  <span className="font-serif text-[46px] font-bold leading-none text-[#55217f]">{allMediaItems.length}</span>
                  <span className="pb-1 text-base font-medium text-[#51475b]">titles</span>
                </div>

                <div className="mt-6 grid grid-cols-4 gap-x-3 gap-y-5">
                  {[
                    { val: canonicalMediaTypeCounts.movie, label: 'Movies', icon: Film, color: 'text-[#7a24ad]' },
                    { val: canonicalMediaTypeCounts.tv, label: 'TV Shows', icon: Tv, color: 'text-[#dc2482]' },
                    { val: canonicalMediaTypeCounts.book + canonicalMediaTypeCounts.book_series, label: 'Books', icon: BookOpen, color: 'text-[#2399bb]' },
                    { val: canonicalMediaTypeCounts.music, label: 'Music', icon: Music, color: 'text-[#30a047]' },
                    { val: canonicalMediaTypeCounts.podcast, label: 'Podcasts', icon: Mic, color: 'text-[#7429ad]' },
                    { val: canonicalMediaTypeCounts.game, label: 'Games', icon: Gamepad2, color: 'text-[#e47724]' },
                    { val: canonicalMediaTypeCounts.youtube, label: 'YouTube', icon: Youtube, color: 'text-[#d93636]' },
                    { val: canonicalMediaTypeCounts.sports, label: 'Sports', icon: Trophy, color: 'text-[#238f69]' },
                  ].filter(({ val }) => val > 0).map(({ val, label, icon: Icon, color }) => (
                    <div key={label} className="min-w-0 text-left">
                      <div className="flex items-center justify-start gap-1.5">
                        <Icon size={22} strokeWidth={2.3} className={color} />
                        <span className="text-base font-bold text-[#21182d]">{val}</span>
                      </div>
                      <p className="mt-1.5 truncate text-[11px] text-[#756b7d]">{label}</p>
                    </div>
                  ))}
                </div>

              {/* Filters */}
              <div className="mt-6 border-t border-[#e8e1eb] pt-6">
              <p className="mb-3 text-[11px] font-normal uppercase tracking-[0.2em] text-[#75677e]">Find &amp; explore your media</p>
              <div className="mb-4 flex items-center gap-2.5">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7e6c8c]" size={17} />
                  <input
                    type="text"
                    placeholder="Search your media..."
                    value={mediaHistorySearch}
                    onChange={(e) => setMediaHistorySearch(e.target.value)}
                    className="w-full rounded-full border border-[#e4ddea] bg-[#faf8fc] py-3 pl-10 pr-3 text-sm text-[#3d3048] placeholder:text-[#aa9eaf] focus:outline-none focus:ring-2 focus:ring-[#c9ade5]"
                    data-testid="input-history-search"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsMediaFiltersOpen((open) => !open)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-3 text-sm font-semibold transition ${
                    isMediaFiltersOpen || mediaHistoryType !== 'all' || mediaHistoryDate !== 'anytime' || mediaHistoryRating !== 'all'
                      ? 'border-[#68418f] bg-[#68418f] text-white'
                      : 'border-[#9f7dbc] bg-white text-[#68418f]'
                  }`}
                >
                  <SlidersHorizontal size={16} />
                  Filter
                </button>
              </div>
              <div className="-mx-1 mb-4 flex gap-2.5 overflow-x-auto px-1 pb-1 scrollbar-hide">
                {primaryMediaLists.map((list: any) => {
                  const filterValue = list.title === 'All' ? 'all' : list.title;
                  const isActive = mediaHistoryList === filterValue;
                  const itemCount = list.items?.length ?? list.item_count ?? 0;
                  return (
                    <button
                      key={list.id}
                      type="button"
                      onClick={() => setMediaHistoryList(filterValue)}
                      className={`flex shrink-0 items-center justify-center rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'bg-[#68418f] text-white'
                          : 'bg-[#f8f5f9] text-[#34283d] hover:bg-[#f0e9f4]'
                      }`}
                    >
                      <span>
                        {getDisplayTitle(list.title)} <span className={isActive ? 'text-white/75' : 'text-[#8f8098]'}>({itemCount})</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {isMediaFiltersOpen && (
              <div className="mb-4 flex flex-wrap gap-2 rounded-2xl border border-[#eadff0] bg-[#fcf9fd] p-3">
                <div className="relative">
                  <button
                    onClick={() => setOpenFilter(openFilter === 'type' ? null : 'type')}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      mediaHistoryType !== 'all' ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                    }`}
                  >
                    <Film size={12} />
                    {mediaHistoryType === 'all' ? 'Type' : mediaHistoryType}
                    <ChevronRight size={12} className={`transition-transform ${openFilter === 'type' ? 'rotate-90' : ''}`} />
                  </button>
                  {openFilter === 'type' && (
                    <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20 min-w-[120px]">
                      {[
                        { value: 'all', label: 'All Media' },
                        { value: 'movie', label: 'Movies', icon: Film },
                        { value: 'tv', label: 'TV Shows', icon: Tv },
                        { value: 'book', label: 'Books', icon: BookOpen },
                        { value: 'book_series', label: 'Book Series', icon: BookOpen },
                        { value: 'music', label: 'Music', icon: Music },
                        { value: 'podcast', label: 'Podcasts', icon: Mic },
                        { value: 'game', label: 'Gaming', icon: Gamepad2 },
                        { value: 'sports', label: 'Sports', icon: Trophy },
                        { value: 'youtube', label: 'YouTube', icon: Youtube },
                      ].map(({ value, label, icon: Icon }) => (
                        <button key={value} onClick={() => { setMediaHistoryType(value); setOpenFilter(null); }}
                          className={`w-full px-3 py-1.5 text-left text-xs flex items-center gap-2 hover:bg-gray-100 ${mediaHistoryType === value ? 'text-purple-600 font-medium bg-purple-50' : 'text-gray-900'}`}>
                          {Icon && <Icon size={12} className="text-gray-600" />}{label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative">
                  <button onClick={() => setOpenFilter(openFilter === 'year' ? null : 'year')}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${mediaHistoryDate !== 'anytime' ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'}`}>
                    <Calendar size={12} />{getDateLabel()}<ChevronRight size={12} className={`transition-transform ${openFilter === 'year' ? 'rotate-90' : ''}`} />
                  </button>
                  {openFilter === 'year' && (
                    <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20 min-w-[150px]">
                      {[
                        ["anytime", "Anytime"], ["this-month", "This month"], ["last-month", "Last month"],
                        ["select-month", "Select month"], ["this-year", "This year"], ["select-year", "Select year"]
                      ].map(([value, label]) => (
                        <button key={value} onClick={() => { setMediaHistoryDate(value as typeof mediaHistoryDate); setOpenFilter(null); }}
                          className={`w-full px-3 py-1.5 text-left text-xs hover:bg-gray-100 ${mediaHistoryDate === value ? 'text-purple-600 font-medium bg-purple-50' : 'text-gray-900'}`}>{label}</button>
                      ))}
                    </div>
                  )}
                </div>
                {mediaHistoryDate === "select-month" && (
                  <div className="flex items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-1">
                    <button aria-label="Previous month" className="p-0.5 text-purple-600" onClick={() => { const d = new Date(`${mediaHistorySelectedMonth}-01T12:00:00`); d.setMonth(d.getMonth() - 1); setMediaHistorySelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }}><ChevronLeft size={13} /></button>
                    <span className="text-xs font-medium text-purple-700 min-w-[72px] text-center">{getDateLabel()}</span>
                    <button aria-label="Next month" className="p-0.5 text-purple-600" onClick={() => { const d = new Date(`${mediaHistorySelectedMonth}-01T12:00:00`); d.setMonth(d.getMonth() + 1); setMediaHistorySelectedMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); }}><ChevronRight size={13} /></button>
                  </div>
                )}
                {mediaHistoryDate === "select-year" && (
                  <select value={mediaHistorySelectedYear} onChange={e => setMediaHistorySelectedYear(e.target.value)} className="rounded-full border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs text-purple-700">
                    {Array.from({ length: 10 }, (_, i) => String(new Date().getFullYear() - i)).map(year => <option key={year}>{year}</option>)}
                  </select>
                )}
                <div className="relative">
                  <button
                    onClick={() => setOpenFilter(openFilter === 'rating' ? null : 'rating')}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      mediaHistoryRating !== 'all' ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                    }`}
                  >
                    <Star size={12} fill="currentColor" /> {mediaHistoryRating === 'all' ? 'Rating' : `${mediaHistoryRating}+`}
                    <ChevronRight size={12} className={`transition-transform ${openFilter === 'rating' ? 'rotate-90' : ''}`} />
                  </button>
                  {openFilter === 'rating' && (
                    <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20 min-w-[100px]">
                      <button onClick={() => { setMediaHistoryRating('all'); setOpenFilter(null); }}
                        className={`w-full px-3 py-1.5 text-left text-xs hover:bg-gray-100 ${mediaHistoryRating === 'all' ? 'text-purple-600 font-medium bg-purple-50' : 'text-gray-900'}`}>
                        All Ratings
                      </button>
                      {[5, 4, 3, 2, 1].map((rating) => (
                        <button key={rating} onClick={() => { setMediaHistoryRating(rating.toString()); setOpenFilter(null); }}
                          className={`w-full px-3 py-1.5 text-left text-xs hover:bg-gray-100 ${mediaHistoryRating === rating.toString() ? 'text-purple-600 font-medium bg-purple-50' : 'text-gray-900'}`}>
                          <span className="flex items-center gap-1">{rating} <Star size={11} fill="currentColor" /></span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {/* List filter */}
                <div className="relative">
                  <button
                    onClick={() => setOpenFilter(openFilter === 'list' ? null : 'list')}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      mediaHistoryList !== 'all' ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                    }`}
                  >
                    <List size={12} />
                    {mediaHistoryList === 'all' ? 'List' : mediaHistoryList}
                    <ChevronRight size={12} className={`transition-transform ${openFilter === 'list' ? 'rotate-90' : ''}`} />
                  </button>
                  {openFilter === 'list' && (
                    <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-20 min-w-[130px]">
                      <button onClick={() => { setMediaHistoryList('all'); setOpenFilter(null); }}
                        className={`w-full px-3 py-1.5 text-left text-xs hover:bg-gray-100 ${mediaHistoryList === 'all' ? 'text-purple-600 font-medium bg-purple-50' : 'text-gray-900'}`}>
                        All Lists
                      </button>
                      {primaryMediaLists.filter((l: any) => l.title !== 'All').map((list: any) => (
                        <button key={list.id} onClick={() => { setMediaHistoryList(list.title); setOpenFilter(null); }}
                          className={`w-full px-3 py-1.5 text-left text-xs hover:bg-gray-100 ${mediaHistoryList === list.title ? 'text-purple-600 font-medium bg-purple-50' : 'text-gray-900'}`}>
                          {list.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {/* Reset filters — only visible when any filter is active */}
                {(mediaHistoryType !== 'all' || mediaHistoryDate !== 'anytime' || mediaHistoryRating !== 'all' || mediaHistoryList !== 'Finished' || mediaHistorySearch) && (
                  <button
                    onClick={() => {
                      setMediaHistoryType('all');
                       setMediaHistoryDate('anytime');
                      setMediaHistoryRating('all');
                      setMediaHistoryList('Finished');
                       setMediaHistorySearch('');
                      setOpenFilter(null);
                    }}
                    className="px-3 py-1.5 rounded-full text-xs font-medium text-gray-500 border border-gray-300 hover:bg-gray-100 transition-colors flex items-center gap-1"
                  >
                    <X size={11} />
                    Reset
                  </button>
                )}
              </div>
              )}
              {hasActiveMediaFilters && (
                <div className="mb-4 rounded-2xl bg-[#f4eef9] px-4 py-3">
                  <p className="text-[10px] font-normal uppercase tracking-[0.18em] text-[#806b8e]">
                    {getPeriodHeading()} results
                  </p>
                  <div className="mt-2 grid grid-cols-3 gap-3">
                    <div>
                      <p className="font-serif text-2xl font-bold leading-none text-[#55217f]">{filteredMediaHistory.length}</p>
                      <p className="mt-1 text-[10px] text-[#75677e]">Matching titles</p>
                    </div>
                    <div>
                      <p className="font-serif text-2xl font-bold leading-none text-[#55217f]">{filteredFormatCount}</p>
                      <p className="mt-1 text-[10px] text-[#75677e]">Formats</p>
                    </div>
                    <div>
                      <p className="font-serif text-2xl font-bold leading-none text-[#55217f]">
                        {filteredAverageRating !== null ? filteredAverageRating.toFixed(1) : '—'}
                      </p>
                      <p className="mt-1 text-[10px] text-[#75677e]">Average rating</p>
                    </div>
                  </div>
                </div>
              )}
              {/* Month at a glance + List/Posters toggle + Share */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {mediaHistoryDate === "this-month" || mediaHistoryDate === "last-month" || mediaHistoryDate === "select-month" ? (
                    <div className="inline-flex items-center gap-1 rounded-full border border-[#d6c4e8] bg-[#f4eef9] px-2 py-1">
                      <button
                        type="button"
                        aria-label="Previous month"
                        onClick={() => stepSelectedMonth(-1)}
                        className="rounded-full p-0.5 text-[#55217f] hover:bg-white/70"
                        data-testid="button-month-prev"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <span className="min-w-[84px] text-center text-xs font-semibold text-[#55217f]">
                        {getPeriodHeading()}
                      </span>
                      <button
                        type="button"
                        aria-label="Next month"
                        onClick={() => stepSelectedMonth(1)}
                        className="rounded-full p-0.5 text-[#55217f] hover:bg-white/70"
                        data-testid="button-month-next"
                      >
                        <ChevronRight size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Show all dates"
                        onClick={() => setMediaHistoryDate("anytime")}
                        className="ml-0.5 rounded-full p-0.5 text-[#8a789c] hover:bg-white/70 hover:text-[#55217f]"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setMediaHistorySelectedMonth(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
                        setMediaHistoryDate("this-month");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#e3d9ee] bg-[#faf8fc] px-3 py-1.5 text-xs font-semibold text-[#55217f] transition hover:bg-[#f4eef9]"
                      data-testid="button-month-at-a-glance"
                    >
                      <Calendar size={13} />
                      <span>This month</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-full border border-[#e3d9ee] bg-[#f8f5fc] p-0.5" role="group" aria-label="Media view format">
                    <button
                      type="button"
                      onClick={() => setMediaHistoryViewMode("list")}
                      aria-label="List view"
                      aria-pressed={mediaHistoryViewMode === "list"}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        mediaHistoryViewMode === "list" ? "bg-[#68418f] text-white" : "text-[#6b5c7a] hover:text-[#3d3048]"
                      }`}
                      data-testid="button-my-media-view-list"
                    >
                      <List size={13} />
                      <span>List</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaHistoryViewMode("posters")}
                      aria-label="Poster view"
                      aria-pressed={mediaHistoryViewMode === "posters"}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        mediaHistoryViewMode === "posters" ? "bg-[#68418f] text-white" : "text-[#6b5c7a] hover:text-[#3d3048]"
                      }`}
                      data-testid="button-my-media-view-posters"
                    >
                      <LayoutGrid size={13} />
                      <span>Posters</span>
                    </button>
                  </div>
                  {filteredMediaHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => openMonthlyRecapShare(getPeriodHeading(), filteredMediaHistory)}
                      aria-label={`Share ${getPeriodHeading()}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#d9cce8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#55217f] transition hover:bg-[#f4eef9]"
                      data-testid="button-share-filtered-media"
                    >
                      <Forward size={13} />
                      <span>Share</span>
                    </button>
                  )}
                </div>
              </div>
              </div>
              </div>
              <div className="px-4 pb-5 sm:px-5">
              {isLoadingLists ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="bg-gray-50 rounded-lg p-3 animate-pulse">
                      <div className="h-4 bg-gray-200 rounded w-2/3 mb-2" />
                      <div className="h-3 bg-gray-100 rounded w-1/3" />
                    </div>
                  ))}
                </div>
              ) : filteredMediaHistory.length === 0 ? (
                <div className="text-center py-6">
                  <Clock className="mx-auto mb-2 text-gray-300" size={28} />
                  <p className="text-sm text-gray-600">No media history yet</p>
                  <p className="text-xs text-gray-400 mt-1">Start tracking media to see your history here</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(historyGroups).map(([group, items]) => (
                    <section key={group}>
                      <div className="mb-2 flex items-center justify-between px-1">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9a8d80]">
                          {group} <span className="font-normal text-[#b3a69a]">({items.length})</span>
                        </p>
                        {group !== NO_FINISH_DATE_GROUP && (
                          <button
                            type="button"
                            onClick={() => openMonthlyRecapShare(group, items)}
                            aria-label={`Share ${group}`}
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#68418f] hover:bg-[#f4eef9] transition-colors"
                            data-testid={`button-share-month-${group}`}
                          >
                            <Forward size={12} />
                            <span>Share</span>
                          </button>
                        )}
                      </div>
                      {mediaHistoryViewMode === "posters" ? (
                        <div className="grid grid-cols-3 gap-2.5" data-testid={`poster-grid-${group}`}>
                          {items.map((item: any, index: number) => {
                            const hasRating =
                              item.user_rating !== null &&
                              item.user_rating !== undefined &&
                              String(item.user_rating).trim() !== "" &&
                              Number.isFinite(Number(item.user_rating));
                            return (
                              <button
                                key={`${item.id}-${index}`}
                                type="button"
                                onClick={() => {
                                  if (item.external_id && item.external_source) {
                                    setLocation(`/media/${item.media_type}/${item.external_source}/${item.external_id}`);
                                  }
                                }}
                                className="group flex flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-xl"
                                data-testid={`poster-item-${index}`}
                              >
                                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-gray-200/80 bg-[#f4eef9] shadow-sm transition-transform group-hover:scale-[1.02]">
                                  {item.image_url || isBookArtworkType(item.media_type) ? (
                                    <BookArtworkImage
                                      src={item.image_url}
                                      alt={item.title}
                                      coverAuthor={item.creator}
                                      fallbackWhenMissing={isBookArtworkType(item.media_type)}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-[#4c1d95] to-[#261248] p-2 text-center text-white">
                                      {getMediaIcon(item.media_type)}
                                      <span className="line-clamp-3 font-serif text-[11px] font-semibold leading-tight text-[#fcfaf2]">
                                        {item.title}
                                      </span>
                                    </div>
                                  )}
                                  {hasRating && (
                                    <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-[#19112b]/85 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 backdrop-blur-sm">
                                      <Star size={9} fill="currentColor" />
                                      {formatRating(Number(item.user_rating))}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1.5 line-clamp-1 px-0.5 text-[11px] font-semibold text-[#2d2238]">
                                  {item.title}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                      <div className="space-y-3">
                  {items.map((item: any, index: number) => {
                    const hasRating =
                      item.user_rating !== null &&
                      item.user_rating !== undefined &&
                      String(item.user_rating).trim() !== "" &&
                      Number.isFinite(Number(item.user_rating));
                    const commentary = getMyMediaCommentary(item, mediaCommentaryIndex);
                    const cardKey = `${item.id}-${index}`;
                    const isExpanded = expandedThoughtIds.has(cardKey);
                    const toggleExpanded = (e: React.MouseEvent) => {
                      e.stopPropagation();
                      setExpandedThoughtIds((prev) => {
                        const next = new Set(prev);
                        if (next.has(cardKey)) next.delete(cardKey);
                        else next.add(cardKey);
                        return next;
                      });
                    };

                    return (
                    <div
                      key={cardKey}
                      className="bg-white border border-gray-200/90 rounded-2xl p-3.5 hover:border-purple-300 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                      data-testid={`history-item-${index}`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="w-11 h-16 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0 cursor-pointer"
                          onClick={() => {
                            if (item.external_id && item.external_source) {
                              setLocation(`/media/${item.media_type}/${item.external_source}/${item.external_id}`);
                            }
                          }}
                        >
                          {item.image_url || isBookArtworkType(item.media_type) ? (
                            <BookArtworkImage src={item.image_url} alt={item.title} coverAuthor={item.creator} fallbackWhenMissing={isBookArtworkType(item.media_type)} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">{getMediaIcon(item.media_type)}</div>
                          )}
                        </div>
                        <div
                          className="flex-1 min-w-0 cursor-pointer"
                          onClick={() => {
                            if (item.external_id && item.external_source) {
                              setLocation(`/media/${item.media_type}/${item.external_source}/${item.external_id}`);
                            }
                          }}
                        >
                          <h4 className="font-semibold text-[15px] text-gray-900 leading-snug truncate">{item.title}</h4>
                          <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-0.5">
                            {getMediaIcon(item.media_type)}
                            <span>{getMediaTypeLabel(item.media_type)}</span>
                            <span>·</span>
                            <span>{item.listNames?.join(" · ")}</span>
                          </div>
                          {hasRating && (
                            <div className="mt-1 flex items-center gap-1 text-xs">
                              <span className="text-gray-500">{isOwnProfile ? "You rated" : "Rated"}</span>
                              <span className="inline-flex items-center gap-1 font-medium text-amber-600">
                                <Star size={12} fill="currentColor" className="text-amber-500" />
                                <span>{formatRating(Number(item.user_rating))}</span>
                              </span>
                            </div>
                          )}
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-400">
                            <span>Tracked {new Date(item.created_at).toLocaleDateString()}</span>
                            {item.progress_mode === "page" && Number.isFinite(Number(item.progress)) && (
                              <span className="text-gray-500">· {item.progress_total ?? item.total ? `${item.progress} of ${item.progress_total ?? item.total} pages` : `${item.progress} pages logged`}</span>
                            )}
                          </div>
                        </div>
                        {isOwnProfile && (
                          <div className="relative flex-shrink-0 self-start">
                            {movingItemId === item.id ? (
                              <Loader2 size={16} className="animate-spin text-purple-400" />
                            ) : (
                              <button
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenMoveDropdown(openMoveDropdown === item.id ? null : item.id);
                                }}
                                title="Media options"
                                aria-label={`Options for ${item.title}`}
                              >
                                <MoreHorizontal size={16} />
                              </button>
                            )}
                            {openMoveDropdown === item.id && (
                              <div className="absolute right-0 top-8 z-50 bg-white border border-gray-200 rounded-xl shadow-lg py-1 min-w-[160px]">
                                <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide px-3 pt-1.5 pb-1">Move to</p>
                                {systemLists
                                  .filter((l: any) => !item.listNames?.includes(l.title))
                                  .map((l: any) => (
                                    <button
                                      key={l.id}
                                      className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-purple-50 hover:text-purple-700 transition-colors"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        moveItemToList(item.id, l.id);
                                      }}
                                    >
                                      {l.title}
                                    </button>
                                  ))}
                                <div className="border-t border-gray-100 mt-1 pt-1">
                                  <button
                                    className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                                    data-testid={`delete-library-media-${item.id}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOpenMoveDropdown(null);
                                      deleteLibraryMutation.reset();
                                      setMediaToDelete({ id: item.id, title: item.title });
                                    }}
                                  >
                                    Delete from My Media
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {(commentary || isOwnProfile) && (
                        <div className="mt-3 pt-2.5 border-t border-gray-100">
                          {commentary ? (
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-400 mb-1">
                                {isOwnProfile ? "MY THOUGHTS" : "THOUGHTS"}
                              </p>
                              <p
                                className={`text-[13px] text-gray-700 leading-relaxed whitespace-pre-line ${isExpanded ? "" : "line-clamp-2"}`}
                              >
                                {commentary}
                              </p>
                              <div className="mt-1.5 flex items-center gap-4">
                                {shouldShowReadMore(commentary) && (
                                  <button
                                    type="button"
                                    onClick={toggleExpanded}
                                    className="text-xs font-medium text-purple-600 hover:text-purple-700 transition-colors"
                                  >
                                    {isExpanded ? "Show less" : "Read more"}
                                  </button>
                                )}
                                {isOwnProfile && !hasRating && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRatingTargetItem(item);
                                    }}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-600 hover:text-purple-700 transition-colors"
                                    data-testid={`rate-history-item-${index}`}
                                  >
                                    <Star size={13} />
                                    <span>Rate it</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-4">
                              {!hasRating && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRatingTargetItem(item);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-600 hover:text-purple-700 transition-colors"
                                  data-testid={`rate-history-item-${index}`}
                                >
                                  <Star size={13} />
                                  <span>Rate it</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setThoughtTargetItem(item);
                                }}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-purple-600 hover:text-purple-700 transition-colors"
                                data-testid={`thought-history-item-${index}`}
                              >
                                <MessageCircle size={13} />
                                <span>Add your thoughts</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    );
                  })}
                      </div>
                      )}
                    </section>
                  ))}
                </div>
              )}
              </div>
              <MonthlyMediaShareModal
                open={Boolean(monthlyShareMeta)}
                onClose={() => setMonthlyShareMeta(null)}
                meta={monthlyShareMeta}
                initialFormat={mediaHistoryViewMode}
              />
              {isOwnProfile && (
                <DeleteLibraryMediaDialog
                  item={mediaToDelete}
                  pending={deleteLibraryMutation.isPending}
                  error={deleteLibraryMutation.error?.message || null}
                  onCancel={() => {
                    setMediaToDelete(null);
                    deleteLibraryMutation.reset();
                  }}
                  onConfirm={() => {
                    if (mediaToDelete && session?.user.id) {
                      deleteLibraryMutation.mutate({ itemId: mediaToDelete.id, ownerId: session.user.id });
                    }
                  }}
                />
              )}
              {isOwnProfile && ratingTargetItem && session?.user.id && (() => {
                const reviewMedia = {
                  title: ratingTargetItem.title || "Untitled",
                  type: ratingTargetItem.media_type || "book",
                  image: ratingTargetItem.image_url || undefined,
                  external_id: ratingTargetItem.external_id || "",
                  external_source: ratingTargetItem.external_source || "",
                  creator: ratingTargetItem.creator || undefined,
                  canonical_media_id: ratingTargetItem.canonical_media_id || undefined,
                };
                const reviewRequest: FinishedReviewRequest = {
                  userId: session.user.id,
                  listItemId: String(ratingTargetItem.id),
                  listName: ratingTargetItem.listNames?.[0] || "Finished",
                  media: reviewMedia,
                };
                return (
                  <QuickTrackSheet
                    key={`rate-${ratingTargetItem.id}`}
                    isOpen
                    initialMedia={reviewMedia}
                    finishedReview={reviewRequest}
                    onClose={() => setRatingTargetItem(null)}
                    onReviewSaved={() => {
                      setRatingTargetItem(null);
                      fetchUserLists(viewingUserId);
                      fetchMediaCommentary(viewingUserId);
                    }}
                  />
                );
              })()}
              {isOwnProfile && thoughtTargetItem && (
                <FeedComposerBar
                  key={`thought-${thoughtTargetItem.id}`}
                  startExpanded
                  requireMedia
                  postAddFollowUp
                  initialAttachedMedia={{
                    title: thoughtTargetItem.title || "Untitled",
                    type: thoughtTargetItem.media_type || "book",
                    image: thoughtTargetItem.image_url || undefined,
                    image_url: thoughtTargetItem.image_url || undefined,
                    external_id: thoughtTargetItem.external_id || "",
                    external_source: thoughtTargetItem.external_source || "",
                    creator: thoughtTargetItem.creator || undefined,
                    canonical_media_id: thoughtTargetItem.canonical_media_id || undefined,
                  }}
                  onExternalClose={() => {
                    setThoughtTargetItem(null);
                    fetchMediaCommentary(viewingUserId);
                    fetchUserLists(viewingUserId);
                  }}
                />
              )}
            </section>

          </div>
        )}

        {/* Report link at bottom of someone else's profile */}
        {!isOwnProfile && user && (
          <div className="px-4 pb-32 pt-8 flex justify-center">
            <button
              onClick={() => setIsProfileOptionsOpen(true)}
              className="text-sm text-gray-400 hover:text-gray-600 underline underline-offset-2 transition-colors"
              data-testid="button-report-this-person"
            >
              Report this person
            </button>
          </div>
        )}

        {/* Feedback and Logout Buttons - Only shown on own profile, at bottom */}
        {isOwnProfile && (
          <div className="px-4 pb-32 pt-12">
            <div className="flex justify-center gap-3">
              <Button
                variant="outline"
                className="border-gray-300 text-purple-600 hover:bg-purple-50 hover:border-purple-300 min-h-[44px]"
                onClick={() => setIsFeedbackOpen(true)}
                data-testid="button-feedback"
              >
                <MessageSquarePlus size={16} className="mr-2" />
                Share Feedback
              </Button>
              <Button
                variant="outline"
                className="border-gray-300 text-red-600 hover:bg-red-50 hover:border-red-300 min-h-[44px]"
                onClick={async (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  try {
                    queryClient.cancelQueries();
                    queryClient.clear();
                  } catch (err) {
                  }
                  try {
                    const { error } = await signOut();
                    if (error) {
                      toast({
                        title: "Error",
                        description: "Failed to log out. Please try again.",
                        variant: "destructive"
                      });
                    } else {
                      window.location.href = '/login';
                    }
                  } catch (err) {
                    window.location.href = '/login';
                  }
                }}
                data-testid="button-logout"
              >
                <LogOut size={16} className="mr-2" />
                Logout
              </Button>
            </div>

            <div className="flex justify-center mt-16">
              <button
                className="text-xs text-gray-400 hover:text-red-500 transition-colors underline flex items-center"
                onClick={async () => {
                  const firstConfirm = confirm('Are you sure? This permanently deletes your account.');
                  if (!firstConfirm) return;
                  const secondConfirm = confirm('This cannot be undone. All your data, lists, reviews, and friends will be permanently removed. Continue?');
                  if (!secondConfirm) return;

                  try {
                    const session = (await supabase.auth.getSession()).data.session;
                    if (!session) {
                      toast({ title: "Error", description: "Please log in again to delete your account.", variant: "destructive" });
                      return;
                    }
                    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
                    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
                    const response = await fetch(`${supabaseUrl}/functions/v1/delete-account`, {
                      method: 'POST',
                      headers: {
                        'Authorization': `Bearer ${session.access_token}`,
                        'apikey': anonKey,
                        'Content-Type': 'application/json',
                      },
                    });
                    if (!response.ok) {
                      const err = await response.json().catch(() => ({}));
                      console.error('Delete account response:', JSON.stringify(err));
                      throw new Error(err.authError || err.error || 'Failed to delete account');
                    }
                    toast({ title: "Account Deleted", description: "Your account has been successfully deleted. Redirecting..." });
                    await supabase.auth.signOut();
                    setTimeout(() => { window.location.href = '/login'; }, 2000);
                  } catch (err: any) {
                    toast({ title: "Error", description: err.message || "Failed to delete account. Please try again.", variant: "destructive" });
                  }
                }}
                data-testid="button-delete-account"
              >
                <Trash2 size={12} className="inline mr-1" />
                Delete Account
              </button>
            </div>

            <div className="flex justify-center mt-16">
              <Link href="/privacy" className="text-xs text-gray-400 hover:text-purple-600 underline transition-colors">
                Privacy Policy
              </Link>
            </div>
          </div>
        )}
        </div>

      <ConsumptionTracker
        isOpen={isTrackModalOpen}
        onClose={() => setIsTrackModalOpen(false)}
      />

      {/* Highlight Modal with Media Search */}
      {isHighlightModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-[95vw] max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold text-gray-900">Add a Highlight</h1>
                  <p className="text-gray-600 text-sm mt-1">Share something you're loving or have loved recently!</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsHighlightModalOpen(false)}
                  className="h-6 w-6 p-0 hover:bg-gray-100"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Media Type Selection */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Select Media Types to Search</h3>
                <div className="grid grid-cols-2 gap-y-3 gap-x-6 mb-6">
                  {categories.map((category) => {
                    const isChecked = selectedCategories.includes(category);
                    const isAllMedia = category === "All Media";

                    const handleToggle = (checked: boolean) => {
                      if (isAllMedia) {
                        if (checked) {
                          setSelectedCategories(categories);
                        } else {
                          setSelectedCategories([]);
                        }
                      } else {
                        if (checked) {
                          const newCategories = [...selectedCategories, category];
                          if (newCategories.length === categories.length - 1) {
                            setSelectedCategories(categories);
                          } else {
                            setSelectedCategories(newCategories);
                          }
                        } else {
                          setSelectedCategories(prev =>
                            prev.filter(cat => cat !== category && cat !== "All Media")
                          );
                        }
                      }
                    };

                    return (
                      <div key={category} className="flex items-center space-x-3">
                        <Checkbox
                          id={category}
                          checked={isChecked}
                          onCheckedChange={handleToggle}
                          className="data-[state=checked]:bg-blue-600 data-[state=checked]:border-blue-600 w-5 h-5"
                        />
                        <label
                          htmlFor={category}
                          className="text-sm font-medium text-gray-700 cursor-pointer select-none"
                        >
                          {category === "All Media" ? "All Types" : category}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Search for Media Section */}
              <div>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Search for Media</h3>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search for movies, TV shows, books, podcasts, music..."
                    className="pl-10 py-3 text-base bg-white border-gray-300 text-gray-900 placeholder:text-gray-500 focus:border-purple-500 focus:ring-purple-500"
                    data-testid="input-highlight-search"
                  />
                </div>

                {/* Search Results */}
                {searchResults.length > 0 && (
                  <div className="mt-6">
                    <h4 className="text-base font-semibold text-gray-900 mb-4">Search Results</h4>
                    <div className="space-y-3 max-h-96 overflow-y-auto">
                      {searchResults.map((result, index) => (
                        <div
                          key={index}
                          onClick={() => setSelectedMedia(result)}
                          className={`p-4 border rounded-lg cursor-pointer transition-all hover:shadow-md ${
                            selectedMedia?.title === result.title && selectedMedia?.creator === result.creator
                              ? 'border-blue-500 bg-blue-50 shadow-md'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <div className="flex items-start space-x-4">
                            {(result.image || isBookArtworkType(result.type || result.media_type)) && (
                              <BookArtworkImage
                                src={result.image}
                                coverTitle={result.title}
                                coverAuthor={result.creator}
                                fallbackWhenMissing={isBookArtworkType(result.type || result.media_type)}
                                alt={result.title}
                                className="w-16 h-20 object-cover rounded flex-shrink-0"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <h5 className="font-semibold text-gray-900 truncate">{result.title}</h5>
                              <p className="text-sm text-gray-600 truncate">
                                {result.type === 'tv' ? 'TV Show' :
                                 result.type === 'movie' ? 'Movie' :
                                 result.type === 'book' ? 'Book' :
                                 result.type === 'music' ? 'Music' :
                                 result.type === 'podcast' ? 'Podcast' :
                                 result.type === 'game' ? 'Game' :
                                 result.type === 'sports' ? 'Sports' :
                                 result.type === 'youtube' ? 'YouTube' : result.type}
                              </p>
                              {result.creator && (
                                <p className="text-sm text-gray-500 truncate">by {result.creator}</p>
                              )}
                              {result.description && (
                                <p className="text-xs text-gray-500 mt-1 line-clamp-2">{result.description}</p>
                              )}
                            </div>
                            {selectedMedia?.title === result.title && selectedMedia?.creator === result.creator && (
                              <div className="flex-shrink-0">
                                <div className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center">
                                  <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                  </svg>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Selected Media Preview */}
                {selectedMedia && (
                  <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                    <h4 className="text-base font-semibold text-gray-900 mb-2">Selected for Highlight</h4>
                    <div className="flex items-center space-x-4">
                      {(selectedMedia.image || isBookArtworkType(selectedMedia.type || selectedMedia.media_type)) && (
                        <BookArtworkImage
                          src={selectedMedia.image}
                          coverTitle={selectedMedia.title}
                          coverAuthor={selectedMedia.creator}
                          fallbackWhenMissing={isBookArtworkType(selectedMedia.type || selectedMedia.media_type)}
                          alt={selectedMedia.title}
                          className="w-12 h-16 object-cover rounded"
                        />
                      )}
                      <div>
                        <h5 className="font-medium text-gray-900">{selectedMedia.title}</h5>
                        <p className="text-sm text-gray-600">
                          {selectedMedia.type === 'tv' ? 'TV Show' :
                           selectedMedia.type === 'movie' ? 'Movie' :
                           selectedMedia.type === 'book' ? 'Book' :
                           selectedMedia.type === 'music' ? 'Music' :
                           selectedMedia.type === 'podcast' ? 'Podcast' :
                           selectedMedia.type === 'game' ? 'Game' :
                           selectedMedia.type === 'sports' ? 'Sports' :
                           selectedMedia.type === 'youtube' ? 'YouTube' : selectedMedia.type}
                        </p>
                        {selectedMedia.creator && (
                          <p className="text-sm text-gray-500">by {selectedMedia.creator}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer with Add Highlight Button */}
            <div className="p-6 border-t border-gray-200 bg-gray-50">
              <div className="flex justify-end space-x-3">
                <Button
                  onClick={() => setIsHighlightModalOpen(false)}
                  variant="outline"
                  className="text-gray-600 hover:text-gray-800"
                >
                  Cancel
                </Button>
                <Button
                  onClick={async () => {
                    if (selectedMedia) {
                      await addHighlight(selectedMedia);
                      setIsHighlightModalOpen(false);
                      setSelectedMedia(null);
                      setSearchResults([]);
                      setSearchQuery("");
                    }
                  }}
                  disabled={!selectedMedia}
                  className="bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-50"
                >
                  <Plus size={16} className="mr-2" />
                  Add Highlight
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}


      {selectedListForShare && (
        <ListShareModal
          isOpen={shareModalOpen}
          onClose={() => {
            setShareModalOpen(false);
            setSelectedListForShare(null);
          }}
          listName={selectedListForShare.name}
          listItems={selectedListForShare.items}
          listType="custom"
        />
      )}

      {/* Entertainment DNA Survey Modal */}
      {isDNASurveyOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-4 md:p-5">
              {/* Header */}
              <div className="text-center mb-4">
                <div className="w-10 h-10 bg-gradient-to-br from-purple-600 to-pink-600 rounded-full flex items-center justify-center mx-auto mb-2">
                  <Brain className="text-white" size={20} />
                </div>
                <h1 className="text-lg md:text-xl font-bold text-gray-900 mb-1">Entertainment DNA Survey</h1>
                <p className="text-gray-600 text-xs md:text-sm">
                  Let's understand how you consume entertainment
                </p>
              </div>

              {/* Progress */}
              {surveyQuestions.length > 0 && (
                <div className="mb-4">
                  <div className="flex justify-between text-xs text-gray-600 mb-1.5">
                    <span>Question {currentQuestion + 1} of {surveyQuestions.length}</span>
                    <span>{Math.round(((currentQuestion + 1) / surveyQuestions.length) * 100)}%</span>
                  </div>
                  <Progress value={((currentQuestion + 1) / surveyQuestions.length) * 100} className="h-1.5" />
                </div>
              )}

              {/* Question */}
              <div className="mb-4">
                {!isLoadingQuestions && surveyQuestions.length > 0 && currentQuestion < surveyQuestions.length && (
                  <>
                    <h2 className="text-base md:text-lg font-semibold text-gray-900 mb-3 leading-snug">
                      {surveyQuestions[currentQuestion].question_text}
                    </h2>

                    {/* Text Input */}
                    {surveyQuestions[currentQuestion].question_type === 'text' && (
                      <textarea
                        value={getCurrentSurveyTextAnswer()}
                        onChange={(e) => handleSurveyAnswer(e.target.value)}
                        placeholder="Please share your thoughts..."
                        className="w-full p-2.5 border border-gray-200 rounded-lg focus:border-purple-300 focus:ring-purple-300 min-h-[90px] resize-vertical text-sm text-black bg-white placeholder:text-gray-500"
                        data-testid="text-input"
                      />
                    )}

                    {/* Single Select */}
                    {surveyQuestions[currentQuestion].question_type === 'select' && (
                      <RadioGroup
                        value={getCurrentSurveyTextAnswer()}
                        onValueChange={handleSurveyAnswer}
                        className="space-y-2"
                      >
                        {surveyQuestions[currentQuestion].options?.map((option: string, index: number) => {
                          const isSelected = getCurrentSurveyAnswer() === option;
                          return (
                            <div
                              key={index}
                              className={`flex items-center space-x-2 px-3 py-2.5 rounded-full border-2 transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-purple-500 bg-purple-100 shadow-sm'
                                  : 'border-gray-200 bg-white hover:border-purple-300 hover:bg-purple-50'
                              }`}
                            >
                              <RadioGroupItem value={option} id={`option-${index}`} className="flex-shrink-0" />
                              <Label
                                htmlFor={`option-${index}`}
                                className="text-gray-900 text-sm leading-tight cursor-pointer flex-1 font-medium"
                                data-testid={`option-${option}`}
                              >
                                {option}
                              </Label>
                            </div>
                          );
                        })}
                      </RadioGroup>
                    )}

                    {/* Multi-Select */}
                    {surveyQuestions[currentQuestion].question_type === 'multi-select' && (
                      <div className="space-y-2">
                        {surveyQuestions[currentQuestion].options?.map((option: string, index: number) => {
                          const currentAnswers = getCurrentSurveyAnswers();
                          const isChecked = currentAnswers.includes(option);

                          return (
                            <div
                              key={index}
                              className={`flex items-center space-x-2 px-3 py-2.5 rounded-full border-2 transition-all cursor-pointer ${
                                isChecked
                                  ? 'border-purple-500 bg-purple-100 shadow-sm'
                                  : 'border-gray-200 bg-white hover:border-purple-300 hover:bg-purple-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                id={`multi-option-${index}`}
                                checked={isChecked}
                                onChange={(e) => {
                                  const currentAnswers = [...getCurrentSurveyAnswers()];
                                  if (e.target.checked) {
                                    currentAnswers.push(option);
                                  } else {
                                    const optionIndex = currentAnswers.indexOf(option);
                                    if (optionIndex > -1) {
                                      currentAnswers.splice(optionIndex, 1);
                                    }
                                  }
                                  handleSurveyAnswer(currentAnswers);
                                }}
                                className="w-4 h-4 text-purple-600 border-gray-300 rounded focus:ring-purple-500 flex-shrink-0"
                                data-testid={`multi-option-${option}`}
                              />
                              <Label
                                htmlFor={`multi-option-${index}`}
                                className="text-gray-900 text-sm leading-tight cursor-pointer flex-1 font-medium"
                              >
                                {option}
                              </Label>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {isLoadingQuestions && (
                  <div className="text-center py-5">
                    <div className="animate-spin w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full mx-auto mb-2"></div>
                    <p className="text-gray-600 text-xs">Loading questions...</p>
                  </div>
                )}
              </div>

              {/* Navigation */}
              <div className="flex justify-between items-center gap-1.5">
                <Button
                  onClick={handleSurveyPrevious}
                  disabled={currentQuestion === 0}
                  variant="outline"
                  size="sm"
                  className="flex items-center space-x-1 disabled:opacity-50 px-2.5 py-1.5 h-8"
                  data-testid="previous-question-button"
                >
                  <ChevronLeft size={14} />
                  <span className="text-xs">Prev</span>
                </Button>

                <Button
                  onClick={() => setIsDNASurveyOpen(false)}
                  variant="ghost"
                  size="sm"
                  className="text-gray-500 hover:text-gray-700 text-xs px-2 py-1.5 h-8"
                  data-testid="close-survey-button"
                >
                  Close
                </Button>

                <Button
                  onClick={handleSurveyNext}
                  disabled={isSubmittingSurvey || surveyQuestions.length === 0 || !hasCurrentSurveyAnswer()}
                  size="sm"
                  className={`text-white flex items-center space-x-1 disabled:opacity-50 px-2.5 py-1.5 h-8 transition-all ${
                    isSubmittingSurvey
                      ? 'bg-purple-800 scale-95'
                      : 'bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 active:scale-95 active:brightness-75'
                  }`}
                  data-testid="next-question-button"
                >
                  {isSubmittingSurvey ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span className="text-xs">Submitting...</span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs">{surveyQuestions.length > 0 && currentQuestion === surveyQuestions.length - 1 ? "Generate" : "Next"}</span>
                      {surveyQuestions.length > 0 && currentQuestion === surveyQuestions.length - 1 ? (
                        <Sparkles size={14} />
                      ) : (
                        <ChevronRight size={14} />
                      )}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Friend Modal */}
      {isAddFriendModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-900">Add Friend</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setIsAddFriendModalOpen(false);
                  setFriendSearchQuery("");
                  setFriendSearchResults([]);
                }}
                className="h-8 w-8 p-0"
                data-testid="button-close-add-friend"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4">
              {/* Search Input */}
              <div>
                <Label htmlFor="friend-search" className="text-sm font-medium text-gray-700 mb-2 block">
                  Search for users
                </Label>
                <div className="relative">
                  <Input
                    id="friend-search"
                    value={friendSearchQuery}
                    onChange={(e) => {
                      setFriendSearchQuery(e.target.value);
                      searchFriends(e.target.value);
                    }}
                    placeholder="Enter a username or name..."
                    className="w-full pr-10"
                    data-testid="input-friend-search"
                  />
                  <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={18} />
                </div>
                <p className="text-xs text-gray-500 mt-1">Search by username or name</p>
              </div>

              {/* Search Results */}
              <div className="max-h-80 overflow-y-auto">
                {isSearchingFriends ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="animate-spin text-purple-600 mr-2" size={20} />
                    <span className="text-gray-600">Searching...</span>
                  </div>
                ) : friendSearchResults.length > 0 ? (
                  <div className="space-y-2">
                    {friendSearchResults.map((result) => (
                      <div
                        key={result.id}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                      >
                        <div className="flex items-center space-x-3">
                          <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
                            <User size={20} className="text-purple-600" />
                          </div>
                          <div>
                            <p className="font-medium text-gray-900">@{result.user_name}</p>
                            {(result.display_name || `${result.first_name || ''} ${result.last_name || ''}`.trim()) && (
                              <p className="text-xs text-gray-500">{result.display_name || `${result.first_name || ''} ${result.last_name || ''}`.trim()}</p>
                            )}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => sendFriendRequest(result.id)}
                          disabled={isSendingRequest}
                          className="bg-purple-600 hover:bg-purple-700 text-white"
                          data-testid={`button-add-${result.id}`}
                        >
                          {isSendingRequest ? (
                            <Loader2 className="animate-spin" size={16} />
                          ) : (
                            <>
                              <Plus size={16} className="mr-1" />
                              Add
                            </>
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : friendSearchQuery.length >= 2 ? (
                  <div className="text-center py-8">
                    <Users size={48} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-600">No users found</p>
                    <p className="text-xs text-gray-500 mt-1">Try a different search term</p>
                  </div>
                ) : (
                  <div className="text-center py-8">
                    <Search size={48} className="mx-auto text-gray-300 mb-2" />
                    <p className="text-gray-600">Search for friends</p>
                    <p className="text-xs text-gray-500 mt-1">Enter at least 2 characters to search</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {isEditProfileOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-black">Edit Profile</h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditProfileOpen(false)}
                disabled={isSavingProfile || isSavingProfilePhoto}
                className="h-8 w-8 p-0"
                data-testid="button-close-edit-profile"
              >
                <X className="h-4 w-4 text-black" />
              </Button>
            </div>

            <div className="space-y-4">
              <ProfilePhotoEditor
                currentUrl={userProfileData?.avatar || user?.user_metadata?.avatar_url}
                displayName={`${editFirstName} ${editLastName}`.trim() || editUsername || "You"}
                saving={isSavingProfilePhoto}
                onUpload={handleProfilePhotoUpload}
                onRemove={handleProfilePhotoRemove}
                className="border-b border-gray-200 pb-5"
              />

              {/* Account Email */}
              <div>
                <Label htmlFor="account-email" className="text-sm font-medium text-black mb-2 block">
                  Email
                </Label>
                <Input
                  id="account-email"
                  type="email"
                  value={user?.email || ""}
                  disabled
                  readOnly
                  className="w-full bg-gray-100 text-gray-600 border-gray-300 cursor-not-allowed"
                  data-testid="input-account-email"
                />
                <p className="text-xs text-gray-600 mt-1">
                  This is the email associated with your sign-in and cannot be changed here.
                </p>
              </div>

              {/* First Name */}
              <div>
                <Label htmlFor="first-name" className="text-sm font-medium text-black mb-2 block">
                  First Name
                </Label>
                <Input
                  id="first-name"
                  value={editFirstName}
                  onChange={(e) => setEditFirstName(e.target.value)}
                  placeholder="Your first name"
                  className="w-full bg-white text-black border-gray-300 placeholder:text-gray-500"
                  data-testid="input-first-name"
                />
              </div>

              {/* Last Name */}
              <div>
                <Label htmlFor="last-name" className="text-sm font-medium text-black mb-2 block">
                  Last Name
                </Label>
                <Input
                  id="last-name"
                  value={editLastName}
                  onChange={(e) => setEditLastName(e.target.value)}
                  placeholder="Your last name"
                  className="w-full bg-white text-black border-gray-300 placeholder:text-gray-500"
                  data-testid="input-last-name"
                />
                <p className="text-xs text-black mt-1">
                  Your display name will be "{(editFirstName + ' ' + editLastName).trim() || editFirstName || editUsername}"
                </p>
              </div>

              {/* Username */}
              <div>
                <Label htmlFor="username" className="text-sm font-medium text-black mb-2 block">
                  Username <span className="font-normal text-gray-500">(optional)</span>
                </Label>
                <Input
                  id="username"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value.replace(/^@+/, "").toLowerCase())}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={20}
                  placeholder="your_handle"
                  className="w-full bg-white text-black border-gray-300 placeholder:text-gray-500"
                  data-testid="input-username"
                />
                <p className="text-xs text-gray-600 mt-1">
                  Customize your @handle anytime (3–20 letters, numbers, or underscores)
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-3 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setIsEditProfileOpen(false)}
                  className="flex-1"
                  disabled={isSavingProfile || isSavingProfilePhoto}
                  data-testid="button-cancel-edit"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveProfile}
                  className="flex-1 bg-purple-600 text-white hover:bg-purple-700"
                  disabled={isSavingProfile || isSavingProfilePhoto || !editFirstName.trim() || !editLastName.trim()}
                  data-testid="button-save-profile"
                >
                  {isSavingProfile ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Authentication Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={() => {
          setIsAuthModalOpen(false);
        }}
      />

      {/* Import Media Modal */}
      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Upload className="text-purple-600" size={20} />
              Import Your Entertainment History
            </DialogTitle>
            <DialogDescription className="text-gray-600 space-y-3">
              <div>
                Import your entertainment history from Netflix, Goodreads, or Letterboxd. Upload a CSV or ZIP file to get started.
                <button
                  onClick={() => setIsHelpModalOpen(true)}
                  className="inline-flex items-center ml-1 text-blue-600 hover:text-blue-700 underline"
                >
                  <HelpCircle className="h-3 w-3 mr-1" />
                  How do I get my data?
                </button>
              </div>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-4">
            <div>
              <label
                htmlFor="file-upload-profile"
                className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer bg-gray-50 hover:bg-gray-100 transition-colors"
              >
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <Upload className="h-8 w-8 text-gray-400 mb-2" />
                  <p className="text-sm text-gray-600">
                    <span className="font-semibold">Click to upload</span> or drag and drop
                  </p>
                  <p className="text-xs text-gray-500 mt-1">CSV or ZIP files</p>
                </div>
                <input
                  id="file-upload-profile"
                  type="file"
                  className="hidden"
                  accept=".csv,.zip"
                  onChange={handleFileChange}
                  data-testid="input-file-upload"
                />
              </label>
              <p className="text-xs text-gray-500 mt-2">
                Supported: Netflix, Goodreads, Letterboxd (CSV or ZIP)
              </p>
            </div>

            {uploadFile && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-blue-600" />
                    <span className="text-sm font-medium text-blue-800">{uploadFile.name}</span>
                  </div>
                  <button
                    onClick={() => setUploadFile(null)}
                    className="text-blue-600 hover:text-blue-800"
                    data-testid="button-remove-file"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}

            <Button
              onClick={handleFileUpload}
              disabled={!uploadFile || isUploading}
              className="w-full bg-purple-600 text-white hover:bg-purple-700"
              data-testid="button-upload-file"
            >
              {isUploading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4 mr-2" />
                  Import File
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Help Modal - How to get your data */}
      <Dialog open={isHelpModalOpen} onOpenChange={setIsHelpModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="text-purple-600" size={20} />
              How to Get Your Data
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 mt-4">
            <ul className="space-y-4">
              <li className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 bg-green-100 rounded-full flex items-center justify-center">
                  <BookOpen className="h-4 w-4 text-green-600" />
                </div>
                <div>
                  <span className="font-medium text-gray-800">Goodreads:</span>
                  <p className="text-sm text-gray-600 mt-1">
                    Visit your Import/Export page and click "Export Library".{' '}
                    <a
                      href="https://www.goodreads.com/review/import"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline"
                    >
                      Export your Goodreads data →
                    </a>
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 bg-red-100 rounded-full flex items-center justify-center">
                  <Film className="h-4 w-4 text-red-600" />
                </div>
                <div>
                  <span className="font-medium text-gray-800">Netflix:</span>
                  <p className="text-sm text-gray-600 mt-1">Go to Account → Security &amp; Privacy → Access personal information, then download your viewing history.</p>
                </div>
              </li>
            </ul>

            <Button
              onClick={() => setIsHelpModalOpen(false)}
              className="w-full bg-gray-100 text-gray-800 hover:bg-gray-200"
              data-testid="button-close-help"
            >
              Got it!
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <CreateRankDialog
        open={showCreateRankDialog}
        onOpenChange={setShowCreateRankDialog}
      />

      <CreateListDialog
        open={showCreateListDialog}
        onOpenChange={setShowCreateListDialog}
      />

      {/* Import Modal for History Tab */}
      <Dialog open={isImportModalOpen} onOpenChange={setIsImportModalOpen}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between text-gray-900">
              Import Goodreads
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsImportHelpOpen(true)}
                className="text-gray-600 hover:text-gray-900"
              >
                <HelpCircle size={16} />
              </Button>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Upload your Goodreads export file to import your reading history.
            </p>
            <p className="text-sm text-gray-500 bg-purple-50 rounded-lg px-3 py-2">
              Want to import from other services? Email <a href="mailto:heidi@consumedapp.com" className="text-purple-600 font-medium hover:underline">heidi@consumedapp.com</a> and we'll do it for you!
            </p>
            <div className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center">
              <input
                type="file"
                accept=".csv,.zip"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="hidden"
                id="import-file-upload"
              />
              <label htmlFor="import-file-upload" className="cursor-pointer">
                <Upload className="mx-auto mb-2 text-gray-400" size={32} />
                <p className="text-sm text-gray-600">
                  {importFile ? importFile.name : 'Click to select a file'}
                </p>
                <p className="text-xs text-gray-400 mt-1">CSV files supported</p>
              </label>
            </div>
            <Button
              className="w-full bg-purple-600 hover:bg-purple-700"
              onClick={handleFileImport}
              disabled={!importFile || isUploading}
              data-testid="button-submit-import"
            >
              {isUploading ? (
                <>
                  <Loader2 className="animate-spin mr-2" size={16} />
                  Importing...
                </>
              ) : (
                'Import'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Import Help Modal */}
      <Dialog open={isImportHelpOpen} onOpenChange={setIsImportHelpOpen}>
        <DialogContent className="bg-white">
          <DialogHeader>
            <DialogTitle className="text-gray-900">How to Export Your Data</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4 text-sm">
            <div>
              <h4 className="font-semibold mb-1 text-gray-900">Netflix</h4>
              <p className="text-gray-600">Go to Account → Profile → Viewing Activity → Download all</p>
            </div>
            <div>
              <h4 className="font-semibold mb-1 text-gray-900">Goodreads</h4>
              <p className="text-gray-600">Go to My Books → Import and export → Export Library</p>
            </div>
            <div>
              <h4 className="font-semibold mb-1 text-gray-900">Spotify</h4>
              <p className="text-gray-600">Go to Privacy settings → Download your data</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>


      {/* Quick Add Modal */}
      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
      />

      {/* Feedback Dialog */}
      <FeedbackDialog
        isOpen={isFeedbackOpen}
        onClose={() => setIsFeedbackOpen(false)}
      />

      {/* DNA Share Sheet */}
      <ShareImageSheet
        open={dnaShareSheetOpen}
        onOpenChange={setDnaShareSheetOpen}
        imageDataUrl={dnaShareImageUrl}
        fileName="my-entertainment-dna.png"
        title={dnaShareSheetTitle}
        shareText={dnaProfile ? `I'm a "${dnaProfile.label}" - ${dnaProfile.tagline}. Check out my entertainment DNA on Consumed!` : undefined}
        variant="dark-preview"
      />
      {profileShareMenuOpen && (user?.id || viewingUserId) && (
        <DnaShareExperience
          userId={(isOwnProfile ? user?.id : viewingUserId) as string}
          onClose={() => setProfileShareMenuOpen(false)}
        />
      )}

      {/* Profile Options Dialog */}
      <Dialog layered open={isProfileOptionsOpen} onOpenChange={setIsProfileOptionsOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl gap-0 bg-white text-gray-900">
          <DialogTitle className="text-base font-semibold text-gray-900 mb-4 pr-6">
            {userProfileData?.display_name || userProfileData?.user_name ? `@${userProfileData?.user_name}` : 'User options'}
          </DialogTitle>
          <DialogDescription className="sr-only">Report or block this user.</DialogDescription>
          <div className="flex flex-col gap-1">
            <button
              onClick={() => { setIsProfileOptionsOpen(false); setTimeout(() => setIsReportUserOpen(true), 150); }}
              className="flex items-center gap-3 w-full px-3 py-3 text-left text-gray-700 hover:bg-gray-50 rounded-xl transition-colors"
            >
              <Flag size={18} className="text-gray-500" />
              <span className="text-sm font-medium">Report this user</span>
            </button>
            <button
              onClick={() => { setIsProfileOptionsOpen(false); setTimeout(() => setIsBlockConfirmOpen(true), 150); }}
              className="flex items-center gap-3 w-full px-3 py-3 text-left text-red-600 hover:bg-red-50 rounded-xl transition-colors"
            >
              <Ban size={18} className="text-red-500" />
              <span className="text-sm font-medium">Block this user</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {viewingUserId && userProfileData?.id === viewingUserId && (
        <BlockUserSheet
          presentation="dialog"
          isOpen={isBlockConfirmOpen}
          onClose={() => setIsBlockConfirmOpen(false)}
          targetUserId={viewingUserId}
          targetUserName={userProfileData?.id === viewingUserId ? userProfileData.user_name : undefined}
          onBlocked={() => {
            setIsProfileOptionsOpen(false);
            setLocation('/');
          }}
        />
      )}

      {/* Report User Sheet */}
      {viewingUserId && (
        <ReportSheet
          isOpen={isReportUserOpen}
          onClose={() => setIsReportUserOpen(false)}
          contentType="user"
          contentId={viewingUserId}
          reportedUserId={viewingUserId}
          reportedUserName={userProfileData?.user_name}
        />
      )}
    </>
  );
}