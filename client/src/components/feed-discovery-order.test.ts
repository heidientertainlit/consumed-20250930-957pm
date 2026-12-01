import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { normalizeTrendingItems } from "./use-trending-content";

const feed = readFileSync(new URL("../pages/feed.tsx", import.meta.url), "utf8");
test("Trending plus opens the existing list picker with the selected media", () => {
  assert.match(feed, /<TopTrendingCarousel\s+onAdd=\{\(media\) => \{\s*setQuickAddMedia\(media\);\s*setIsQuickAddOpen\(true\);/);
  assert.match(feed, /<QuickAddListSheet\s+isOpen=\{isQuickAddOpen\}[^]*?media=\{quickAddMedia\}/);
  assert.doesNotMatch(feed, /trendingActionMedia|isTrendingActionOpen/);
});

const trending = readFileSync(new URL("./top-trending-carousel.tsx", import.meta.url), "utf8");
const trendingHook = readFileSync(new URL("./use-trending-content.ts", import.meta.url), "utf8");
const server = readFileSync(new URL("../../../server/index.ts", import.meta.url), "utf8");
const identityZone = readFileSync(new URL("./feed-identity-zone.tsx", import.meta.url), "utf8");
const identityHero = readFileSync(new URL("./feed-identity-hero.tsx", import.meta.url), "utf8");
const composer = readFileSync(new URL("./feed-composer-bar.tsx", import.meta.url), "utf8");
const styles = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const ratingHeader = readFileSync(new URL("./rating-card-header-controls.tsx", import.meta.url), "utf8");

test("Chatter keeps DNA setup in the hero without a duplicate lower setup card", () => {
  assert.doesNotMatch(feed, /OnboardingResumePrompt|onboarding-resume-prompt/);
  assert.match(feed, /<FeedIdentityZone isGuestMode=\{isGuestMode\} \/>/);
  assert.match(identityHero, /!dna\?\.label && \(\s*<DnaCompletionPrompt/);
  assert.match(identityHero, /setLocation\("\/onboarding\?resume=dna"\)/);
});

test("DNA stays above the feed; trending and reviews lead only feed content", () => {
  const trendingHeading = feed.indexOf("<TopTrendingCarousel");
  const reviewHeading = feed.indexOf('data-testid="what-people-are-saying"');
  const identityZoneRender = feed.indexOf("<FeedIdentityZone");
  const talkingCard = feed.indexOf("key={everyonesTalking[0].key}");

  assert.ok(trendingHeading >= 0);
  assert.ok(reviewHeading > trendingHeading);
  const chatter = feed.indexOf("<TrendingChatter");
  assert.ok(chatter > trendingHeading && chatter < reviewHeading);
  assert.ok(identityZoneRender < feed.indexOf("data-feed-content"));
  assert.ok(feed.indexOf("data-feed-content") < trendingHeading);
  assert.ok(talkingCard > reviewHeading);
  assert.ok(feed.indexOf("data-testid=\"guest-banner\"") < trendingHeading);
  assert.ok(feed.indexOf("From notification") < trendingHeading);
  assert.equal((feed.match(/<FeedIdentityZone/g) || []).length, 1);
  assert.match(identityZone, /<FeedIdentityHero\s*\/>/);
  assert.match(identityZone, /<HeroCTAButtons\s*\/>/);
  assert.match(identityZone, /max-w-4xl mx-auto px-4 pt-6 pb-5/);
  assert.match(identityZone, /data-testid="guest-dna-teaser"/);
  assert.match(feed, /renderFeedItem\(topRatingDeck, "top-rating-deck"\)/);
  assert.match(feed, /feedSlotsAfterTopRating/);
  assert.match(feed, /media=\{quickAddMedia\}/);
});

test("Featured reviews remain in place without a What People Are Saying heading", () => {
  assert.match(feed, /isFeaturedReview=\{keyPrefix === "top-rating-deck"\}/);
  assert.match(feed, /data-testid=\{isFeaturedReview \? "featured-review-carousel-card" : "review-carousel-card"\}/);
  assert.doesNotMatch(feed, /What People Are Saying|what-people-are-saying-title|showDiscoveryHeading/);
  assert.match(feed, /aria-label="Featured reviews"/);
  assert.match(feed, /<RatingCardHeaderControls[^]*?<div className="h-11" \/>/);
  assert.match(feed, /data-testid="what-people-are-saying">\s*\{renderFeedItem\(topRatingDeck, "top-rating-deck"\)\}/);
});

test("Review-card media titles use the app's body sans-serif instead of Fraunces or Georgia", () => {
  assert.match(feed, /feed-review-media-title text-\[15px\] font-medium leading-tight text-\[#30203f\]/);
  assert.match(styles, /\.feed-review-media-title\s*\{\s*font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;/);
  assert.doesNotMatch(feed, /font-fraunces text-\[15px\] font-medium/);
  assert.match(styles, /@font-face\s*\{[^}]*font-family: "Consumed Fraunces";[^}]*src: url\("\.\.\/\.\.\/server\/assets\/Fraunces\.ttf"\)[^}]*font-weight: 100 900;/);
  assert.match(styles, /\.font-fraunces\s*\{\s*font-family: 'Consumed Fraunces', Georgia, serif !important;/);
});

test("Featured reviews keep next and share separate from the moderation menu", () => {
  assert.match(ratingHeader, /aria-label="Show another review"\s+data-guest-allowed/);
  assert.match(ratingHeader, /aria-label="Share review"/);
  assert.match(ratingHeader, /aria-label="Review options"/);
  assert.match(feed, /onNext=\{hasMoreReviews \? \(\) => swipeProps!\.navigate!\(-1\) : undefined\}/);
  assert.match(feed, /\(stackIndex \?\? 0\) < \(swipeProps\?\.totalPosts \?\? 0\) - 1/);
});

test("Main review actions precede comments and the reply field", () => {
  const card = feed.slice(feed.indexOf('data-testid={isFeaturedReview'), feed.indexOf('{/* ── end outer white container'));
  const review = card.indexOf("hasContent &&");
  const actions = card.indexOf('data-testid="rating-card-actions"');
  const comments = card.indexOf('data-testid="feed-conversation"');
  const field = card.indexOf("<RatingCommentField");
  assert.ok(review >= 0 && actions > review && comments > actions && field > comments);
  const row = card.slice(actions, card.indexOf("{/* Counter follow-up", actions));
  assert.match(row, /justify-start gap-0/);
  assert.doesNotMatch(row, />Reply<|>Rate<|w-px h-4/);
  assert.match(row, /aria-label="Reply"/);
  assert.match(row, /aria-label="Rate"/);
  assert.match(row, /<RatingCardFooterControls/);
  assert.match(row, /onShare=\{\(\) => setShareCardOpen\(true\)\}/);
  assert.match(row, /handleReaction\('up'\)/);
  assert.match(row, /handleReaction\('down'\)/);
  assert.match(row, /setReplyOpen\(nextOpen\)/);
  assert.match(row, /setShowInlineRater/);
  assert.match(card, /onVote=\{voteDiscussionEntry\}/);
  assert.match(card, /onSubmit=\{submitComment\}/);
});

test("Review header uses bare dots and the original share arrow with preserved permissions", () => {
  assert.match(ratingHeader, /<Forward size=\{17\}/);
  assert.doesNotMatch(ratingHeader, /Share2|rounded-full|shadow-sm|hover:bg/);
  assert.match(ratingHeader, /<MoreHorizontal size=\{16\}/);
  assert.match(ratingHeader, /align="end"/);
  assert.doesNotMatch(ratingHeader, /absolute inset-x-1/);
  const menu = ratingHeader.slice(ratingHeader.indexOf("<DropdownMenuContent"), ratingHeader.indexOf("</DropdownMenuContent>"));
  assert.doesNotMatch(menu, /onShare|Share review|<Forward/);
  assert.match(feed, /onReport=\{currentUserId && post\.user\?\.id !== currentUserId \? \(\) => setReportPostOpen\(true\) : undefined\}/);
  assert.match(feed, /onDelete=\{currentUserId && \(post\.user\?\.id === currentUserId \|\| post\.user\?\.is_persona\) && onDeletePost/);
  assert.match(feed, /window\.confirm\('Delete this post\?'\)/);
  assert.match(feed, /onShare=\{\(\) => setShareCardOpen\(true\)\}/);
});

test("Review action colors and spacing preserve icon sizes and selected states", () => {
  const start = feed.indexOf('data-testid="rating-card-actions"');
  const row = feed.slice(start, feed.indexOf("{/* Counter follow-up", start));
  for (const icon of ["ThumbsUp", "ThumbsDown", "MessageCircle", "Star"]) {
    assert.match(row, new RegExp(`<${icon} size=\\{18\\}[^\\n]+strokeWidth=\\{1\\.75\\}`));
  }
  assert.equal((row.match(/text-\[#89909D\]/g) || []).length, 7);
  assert.equal((row.match(/className="flex min-w-11 items-center min-\[360px\]:min-w-\[52px\]"/g) || []).length, 2);
  assert.equal((row.match(/min-w-11 items-center justify-start/g) || []).length, 2);
  assert.doesNotMatch(row, /-ml-1/);
  assert.match(row, /text-gray-900 fill-gray-900/);
  assert.match(row, /text-yellow-400 fill-yellow-400/);
  assert.match(row, /text-purple-600 underline underline-offset-2/);
  assert.match(row, /active:scale-95/);
  assert.match(row, /<MessageCircle[^>]*\/>\s*<span[^>]*data-testid="post-comment-count"[^>]*>\{conversationCount\}<\/span>/);
  assert.match(ratingHeader, /<Forward size=\{17\} strokeWidth=\{1\.75\}/);
  assert.match(ratingHeader, /<ChevronRight size=\{19\} strokeWidth=\{1\.75\}/);
  assert.equal((ratingHeader.match(/text-\[#89909D\][^"]+hover:text-violet-700/g) || []).length, 2);
});

test("All rating cards share the identity-first layout without a discovery heading", () => {
  const ratedCard = feed.slice(feed.indexOf("if (isRatingPost) {"), feed.indexOf("function TinderCardStack"));
  const identity = ratedCard.indexOf("{reviewerDisplayName}");
  const review = ratedCard.indexOf('>"{post.content}"</p>', identity);
  const title = ratedCard.indexOf('{post.mediaTitle}</p>', review);
  assert.ok(identity > 0 && review > identity && title > review);
  assert.match(ratedCard, /feed-review-media-title text-\[15px\] font-medium/);
  assert.match(ratedCard, /\$\{FEED_REVIEW_TEXT_CLASS\} line-clamp-5/);
  assert.match(feed, /const FEED_REVIEW_TEXT_CLASS = "text-\[14px\]/);
  assert.doesNotMatch(ratedCard, /Go to post|showDiscoveryHeading && post\.mediaTitle|showDiscoveryHeading && !!swipeProps/);
  assert.equal((ratedCard.match(/\{reviewerDisplayName\}/g) || []).length, 1);
  assert.doesNotMatch(ratedCard, /what-people-are-saying-title|What People Are Saying/);
  assert.match(ratedCard, /boxShadow: "5px 7px/);
  assert.doesNotMatch(ratedCard, /nextFeaturedPost|Next review|Previous review/);
  assert.match(ratedCard, /handleReaction\('up'\)/);
  assert.match(ratedCard, /handleReaction\('down'\)/);
  assert.match(ratedCard, /<ThumbsUp/);
  assert.match(ratedCard, /<ThumbsDown/);
  assert.match(ratedCard, /<MessageCircle[^]*?Reply/);
  assert.match(ratedCard, /Share/);
});

test("Trending discovery uses the production endpoint and preserves provider identity", () => {
  assert.match(trendingHook, /functions\/v1\/get-trending-content/);
  assert.doesNotMatch(trendingHook, /import\.meta\.env\.DEV|\/api\/us-trending-charts/);
  assert.doesNotMatch(server, /us-trending-charts|loadUSCharts/);
  assert.match(trendingHook, /external_id\?: string/);
  assert.match(trendingHook, /external_source\?: string/);
  assert.match(trending, /externalSource: item\.external_source/);
  assert.doesNotMatch(trending, /source_label|Sparkles/);
  assert.match(trending, />Trending Media<\/h2>/);
  assert.doesNotMatch(trending, />Trending now<\/h2>/);
  assert.doesNotMatch(trending, /What everyone’s consuming right now/);
  assert.doesNotMatch(trending, /<select|<option|visibleItems\.length\} titles/);
  assert.match(trending, /aria-pressed=\{category === value\}/);
  assert.match(trending, /data-guest-allowed\s+aria-pressed/);
  assert.match(trending, /selectTrendingItems\(items, category\)/);
  assert.match(trending, /<span>LIVE<\/span>/);
  assert.doesNotMatch(trending, /Live this week/);
  assert.doesNotMatch(trending, /See all|trending-all-dialog/);
  assert.match(trending, /gap-1.5 text-\[10px\]/);
  assert.match(trending, /tracking-\[0.12em\]/);
  assert.match(trending, /data-testid="trending-live-label"/);
  assert.match(trending, /bg-\[#3b82f6\]/);
  assert.match(trending, /motion-safe:animate-\[trending-live-blink_3s_ease-in-out_infinite\]/);
  assert.match(trending, /text-\[24px\] font-semibold/);
  assert.match(trending, /sm:text-\[30px\]/);
  assert.match(trending, /bg-\[#68458c\] text-white/);
  assert.match(trending, /data-testid="trending-position"/);
  assert.match(trending, /\{index \+ 1\}/);
  assert.doesNotMatch(trending, /-mx-4|-mx-5/);
  assert.match(trending, /bg-\[#171322\]\/90 text-white/);
  assert.match(trending, /<Plus size=\{19\}/);
  assert.match(trending, /setLocation\(`\/media\/\$\{item\.media_type/);
  assert.match(trending, /data-guest-allowed aria-label="Scroll trending titles left"/);
  assert.match(trending, /data-guest-allowed aria-label="Scroll trending titles right"/);
  assert.match(trending, /data-guest-allowed onClick=\{\(\) => void refetch\(\)\}/);
  assert.doesNotMatch(trending, /data-guest-allowed[^>]*aria-label=\{`Add/);
});

test("Chart provider aliases preserve real IDs and never use synthetic display IDs", () => {
  const items = normalizeTrendingItems([
    { title: "Movie", image_url: "cover.jpg", media_type: "movie", id: "chart-0", external_id: 42, external_source: "tmdb_movie" },
    { title: "Album", image_url: "album.jpg", media_type: "music", external_id: "123", external_source: "apple-music" },
    { title: "Show", image_url: "show.jpg", media_type: "tv", id: "flix-0", external_id: "", external_source: "tmdb" },
  ]);
  assert.equal(items[0].external_source, "tmdb");
  assert.equal(items[0].external_id, "42");
  assert.equal(items[1].external_source, "itunes");
  assert.equal(items[2].external_id, undefined);
  assert.throws(() => normalizeTrendingItems({}), /Invalid trending/);
  assert.doesNotMatch(trending, /externalId: item\.external_id \|\| item\.id/);
  assert.match(feed, /feedSlotsAfterTopRating: isUnfilteredNowFeed && index >= 0/);
});

test("Trending uses one white card without an outer frame or border line", () => {
  const sectionClasses = trending.match(/<section className="([^"]*)"[^>]*data-testid="top-trending-carousel"/)?.[1];
  assert.ok(sectionClasses);
  assert.match(sectionClasses, /bg-white/);
  assert.doesNotMatch(sectionClasses, /\bborder|bg-\[#f3f1ed\]/);
  assert.doesNotMatch(trending, /rounded-\[24px\] border border-\[#e8e3ec\] bg-white/);
});

test("Trending trims vertical spacing without shrinking its posters or text", () => {
  assert.match(trending, /bg-white px-5 py-4/);
  assert.doesNotMatch(trending, /sm:py-8/);
  assert.match(trending, /<div className="mb-\[14px\]">/);
  assert.match(trending, /relative top-1 flex items-center justify-between gap-3/);
  assert.match(trending, /mt-\[14px\] overflow-x-auto px-1/);
  assert.match(trending, /scrollbar-hide -mx-1 mt-\[14px\] flex snap-x/);
  assert.match(trending, /mt-2 flex items-center gap-1.5 text-left/);
  assert.match(trending, /w-\[88px\] sm:ml-10 sm:w-\[128px\]/);
  assert.match(trending, /text-\[14px\] font-semibold leading-snug/);
  assert.match(trending, /<MediaTypeIcon className="h-4 w-4 text-\[#c8bfd7\]"/);
  assert.match(trending, /pointer-events-none absolute left-2 top-2/);
  assert.match(trending, /data-testid="trending-media-icon"/);
  assert.match(trending, /rounded-full px-2.5 py-1.5 text-\[12px\]/);
  assert.match(trending, /sm:px-3 sm:text-\[13px\]/);
  assert.match(trending, /min-w-0 flex-1 truncate text-\[14px\]/);
  assert.match(trending, /aria-label=\{`\$\{mediaTypeLabel\(item.media_type\)\}: \$\{item.title\}`\}/);
  assert.doesNotMatch(trending, /<span[^>]*>\{mediaTypeLabel\(item.media_type\)\}<\/span>/);
  for (const mapping of ["movie: Film", "tv: Tv", "book: BookOpen", "book_series: BookOpen", "music: Music", "podcast: Podcast"]) {
    assert.ok(trending.includes(mapping));
  }
});

test("DNA cards reclaim face space without preventing name wrapping", () => {
  const profile = readFileSync(new URL("../pages/user-profile.tsx", import.meta.url), "utf8");
  for (const source of [identityHero, identityZone, profile]) {
    assert.doesNotMatch(source, /<IdentityFace\b/);
  }
  assert.doesNotMatch(identityHero, /float-right|button-hero-face-dna/);
  assert.doesNotMatch(profile, /relative flex flex-row-reverse items-center gap-2/);
  assert.match(identityHero, /className="relative flow-root"/);
  assert.match(identityHero, /maxWidth: "100%", overflowWrap: "break-word"/);
  assert.match(identityHero, /\{headlineWords\.map\(/);
  assert.doesNotMatch(identityHero, /with shades of|secondaries\.join|className="block text-\[22px\]"/);
  assert.match(identityHero, /setLocation\("\/profile\?tab=dna"\)/);
  assert.match(identityHero, /Explore your DNA\s*<\/button>/);
  assert.doesNotMatch(identityHero, /<ArrowRight/);
  assert.match(identityHero, /dna\?\.label \? "my-3" : "my-5"/);
});

test("Now DNA cards drop the header labels and apply one gradient across the full greeting", () => {
  for (const source of [identityHero, identityZone]) {
    assert.doesNotMatch(source, /Your Entertainment DNA™|>\s*Profile\s*</);
  }
  assert.match(identityHero, /min-w-0 text-\[13px\] font-bold uppercase leading-snug/);
  assert.match(identityHero, /data-testid="dna-greeting-gradient"/);
  assert.match(identityHero, /backgroundImage: "linear-gradient\(90deg, #60a5fa 0%, #a78bfa 55%, #c084fc 100%\)"/);
  assert.match(identityHero, /WebkitTextFillColor: "transparent"/);
  assert.match(identityHero, /\{greeting\}\s*<\/span>/);
  assert.doesNotMatch(identityHero, /greetingName|greeting\.slice/);
  assert.match(identityHero, /aria-label=\{dna\?\.label \? "Share your DNA" : "Finish setting up your DNA"\}/);
});

test("Add browsing retains a capped, balanced chart selection and provider IDs", () => {
  assert.match(composer, /selectTrendingItems\(trendingContent, "all"\)/);
  assert.match(composer, /type: item\.media_type/);
  assert.match(composer, /external_id: item\.external_id/);
});
