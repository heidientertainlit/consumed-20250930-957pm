import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Brain, Camera, Check, ChevronRight, CircleUser, Dna, Download, Eye, Feather, Gamepad2, Heart, HeartHandshake, HelpCircle, Home, Leaf, Loader2, Mic, Music, Palette, Plane, Rocket, Search, Share2, Sparkles, Trophy, Tv, Users, Video, Wand2, X, Youtube, Zap, Clapperboard, Smile, Skull, Crown, Drama, BookOpen } from "lucide-react";
import {
  dismissOnboardingPrompt,
  loadOnboardingProgress,
  markOnboardingComplete,
  resolveOnboardingResumeStep,
  saveOnboardingProgress,
  type OnboardingResumeStep,
} from "@/components/route-guards";
import { useFirstSessionHooks } from "@/components/first-session-hooks";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import {
  normalizeUsername,
  USERNAME_PATTERN,
} from "@/lib/profile-identity";
import {
  cacheCompletedProfileIdentity,
  loadProfileIdentity,
} from "@/lib/profile-identity-resolver";
import { loadProfilePhoto, renderProfilePhoto, validateProfilePhoto } from "@/lib/profile-photo";
import { renderDnaShareCard } from "@/lib/render-dna-share-card";
import { shareImageBlob } from "@/lib/share-image-blob";
import consumedPurpleLogo from "@/assets/consumed_logo_purple_trimmed.png";
import arthurSticker from "@/assets/dna-share/arthur-conan-doyle-sticker.png";
import sarahSticker from "@/assets/dna-share/sarah-bernhardt-sticker.png";

const DEBATE_POOL_ID = "9d861d7f-2afc-40a8-b132-a78626739347";

const debate = {
  left: {
    name: "Barbie",
    poster: "https://image.tmdb.org/t/p/w300/iuFNMS8U5cb6xfzi51Dbkovj7vM.jpg",
  },
  right: {
    name: "Oppenheimer",
    poster: "https://image.tmdb.org/t/p/w300/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",
  },
};

// All titles below were verified via the media-search edge function (real ids + posters).
const lovedRows: {
  label: string;
  items: {
    title: string;
    externalId: string;
    source: string;
    poster: string;
    mediaSubtype?: string;
    creator?: string;
  }[];
}[] = [
  {
    label: "Movies",
    items: [
      { title: "Harry Potter", externalId: "671", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/wuMc08IPKEatf9rnMNXvIDxqP4W.jpg" },
      { title: "Wicked", externalId: "402431", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/xDGbZ0JJ3mYaGKy4Nzd9Kph6M9L.jpg" },
      { title: "The Eras Tour", externalId: "1160164", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/jf3YO8hOqGHCupsREf5qymYq1n.jpg" },
      { title: "Dune: Part Two", externalId: "693134", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg" },
      { title: "Inside Out 2", externalId: "1022789", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/vpnVM9B6NMmQpWeZvzLvDESb2QY.jpg" },
      { title: "Top Gun: Maverick", externalId: "361743", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/n0YuM4f5lvGAP6MAW2kBIzugXnc.jpg" },
      { title: "Everything Everywhere All at Once", externalId: "545611", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/u68AjlvlutfEIcpmbYpKcdi09ut.jpg" },
      { title: "Deadpool & Wolverine", externalId: "533535", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/8cdWjvZQUExUUTzyp4t6EDMubfO.jpg" },
      { title: "Moana 2", externalId: "1241982", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/aLVkiINlIeCkcZIzb7XHzPYgO6L.jpg" },
      { title: "A Minecraft Movie", externalId: "950387", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/yFHHfHcUgGAxziP1C3lLt0q2T4s.jpg" },
      { title: "The Super Mario Bros. Movie", externalId: "502356", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/qNBAXBIQlnOThrVvA6mA2B5ggV6.jpg" },
      { title: "Spider-Man: Across the Spider-Verse", externalId: "569094", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg" },
      { title: "Twisters", externalId: "718821", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/pjnD08FlMAIXsfOLKQbvmO0f0MD.jpg" },
      { title: "The Notebook", externalId: "11036", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/rNzQyW4f8B8cQeg7Dgj3n6eT5k9.jpg" },
      { title: "Interstellar", externalId: "157336", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg" },
    ],
  },
  {
    label: "TV Shows",
    items: [
      { title: "Stranger Things", externalId: "66732", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/uOOtwVbSr4QDjAGIifLDwpb2Pdl.jpg" },
      { title: "The Bear", externalId: "136315", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/eKfVzzEazSIjJMrw9ADa2x8ksLz.jpg" },
      { title: "The Last of Us", externalId: "100088", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/dmo6TYuuJgaYinXBPjrgG9mB5od.jpg" },
      { title: "The Office", externalId: "2316", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/7DJKHzAi83BmQrWLrYYOqcoKfhR.jpg" },
      { title: "Ted Lasso", externalId: "97546", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/5fhZdwP1DVJ0FyVH6vrFdHwpXIn.jpg" },
      { title: "The White Lotus", externalId: "111803", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/gbSaK9v1CbcYH1ISgbM7XObD2dW.jpg" },
      { title: "Severance", externalId: "95396", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/pPHpeI2X1qEd1CS1SeyrdhZ4qnT.jpg" },
      { title: "Friends", externalId: "1668", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/2koX1xLkpTQM4IZebYvKysFW1Nh.jpg" },
      { title: "Yellowstone", externalId: "73586", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/vOYfRZ0NpUK5hG2CB2dJFnYJlGe.jpg" },
      { title: "Bridgerton", externalId: "91239", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/uXTg565ahu9RwonCX1V2Hex1NU6.jpg" },
      { title: "Wednesday", externalId: "119051", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/36xXlhEpQqVVPuiZhfoQuaY4OlA.jpg" },
      { title: "Game of Thrones", externalId: "1399", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/1XS1oqL89opfnbLl8WnZY1O1uJx.jpg" },
      { title: "Love Island USA", externalId: "90521", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/kU2y21cls8WargMaX7KI47URMjD.jpg" },
      { title: "Abbott Elementary", externalId: "125935", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/nBe1e3JJEZ6veGrVXNF0fRoLu56.jpg" },
      { title: "Grey's Anatomy", externalId: "1416", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/hjJkrLXhWvGHpLeLBDFznpBTY1S.jpg" },
      { title: "Squid Game", externalId: "93405", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/1QdXdRYfktUSONkl1oD5gc6Be0s.jpg" },
      { title: "Only Murders in the Building", externalId: "107113", source: "tmdb", poster: "https://image.tmdb.org/t/p/w300/1yjFVQZuW8aofZ5Cgol8iImsVFp.jpg" },
    ],
  },
  {
    label: "Books",
    items: [
      { title: "Atomic Habits", externalId: "fFCjDQAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=fFCjDQAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "The Hobbit", externalId: "F2xu1nZOzKoC", source: "googlebooks", poster: "https://books.google.com/books/content?id=F2xu1nZOzKoC&printsec=frontcover&img=1&zoom=2" },
      { title: "Fourth Wing", externalId: "E-OLEAAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=E-OLEAAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "It Ends with Us", externalId: "KmbkCgAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=KmbkCgAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "The Silent Patient", externalId: "tLdiDwAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=tLdiDwAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "A Court of Thorns and Roses", externalId: "E-kdBQAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=E-kdBQAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "The Midnight Library", externalId: "63fYDwAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=63fYDwAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "Onyx Storm", externalId: "Vuv4EAAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=Vuv4EAAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "Lessons in Chemistry", externalId: "PDJBEQAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=PDJBEQAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "Where the Crawdads Sing", externalId: "neUlEAAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=neUlEAAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "Verity", externalId: "TJZWEAAAQBAJ", source: "googlebooks", poster: "https://books.google.com/books/content?id=TJZWEAAAQBAJ&printsec=frontcover&img=1&zoom=2" },
      { title: "The Great Gatsby", externalId: "iXn5U2IzVH0C", source: "googlebooks", poster: "https://books.google.com/books/content?id=iXn5U2IzVH0C&printsec=frontcover&img=1&zoom=2" },
    ],
  },
  {
    label: "Podcasts",
    items: [
      { title: "Serial", externalId: "917918570", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/9a/fb/87/9afb8760-0e05-2b3e-24a2-7e14cce74570/mza_14816055607064169808.jpg/600x600bb.jpg" },
      { title: "Crime Junkie", externalId: "1322200189", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts126/v4/8c/35/04/8c350430-2fbf-98d0-0a25-00b76550ffeb/mza_13445204151221888086.jpg/600x600bb.jpg" },
      { title: "SmartLess", externalId: "1521578868", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/b1/93/5f/b1935f9f-35be-9144-e813-626bd8dabfb4/mza_4132654708551836825.jpg/600x600bb.jpg" },
      { title: "The Daily", externalId: "1200361736", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/ab/64/66/ab6466a9-9a7d-e20e-7a3d-bc5be37d29ce/mza_15084852813176276273.jpg/600x600bb.jpg" },
      { title: "Call Her Daddy", externalId: "1418960261", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/05/10/91/05109145-8c22-5464-1f20-aaedeab769f8/mza_10276081716633787086.jpg/600x600bb.jpg" },
      { title: "New Heights with Jason & Travis Kelce", externalId: "1643745036", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts221/v4/3a/7b/24/3a7b2444-814b-2ad4-1398-6406514a78a3/mza_6923137187248425375.jpeg/600x600bb.jpg" },
      { title: "The Joe Rogan Experience", externalId: "360084272", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/e6/61/f7/e661f71b-bc22-59df-2292-27cbfd3e8e73/mza_550587729782303948.jpg/600x600bb.jpg" },
      { title: "Dateline NBC", externalId: "1464919521", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/8c/00/7a/8c007a42-e550-0214-d4cb-b59cd7edf194/mza_5305664083935674472.jpeg/600x600bb.jpg" },
      { title: "Armchair Expert", externalId: "1471469906", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts115/v4/23/b8/2d/23b82dda-a6ce-559a-e23f-749f5ba9a098/mza_11571802223823955980.jpg/600x600bb.jpg" },
      { title: "Stuff You Should Know", externalId: "1861380952", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/2d/24/30/2d2430e7-349b-b22c-d954-1da4dfe10363/mza_18317406832201939159.png/600x600bb.jpg" },
      { title: "Morbid", externalId: "1379959217", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Podcasts211/v4/78/e9/0e/78e90ee0-567d-1ad8-17a0-17d7c988c4bd/mza_8425901783365617933.jpg/600x600bb.jpg" },
    ],
  },
  {
    label: "Music",
    items: [
      { title: "HIT ME HARD AND SOFT", externalId: "1739659134", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/600x600bb.jpg" },
      { title: "Short n' Sweet", externalId: "1752214909", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a1/1c/ca/a11ccab6-7d4c-e041-d028-998bcebeb709/24UMGIM61704.rgb.jpg/600x600bb.jpg" },
      { title: "The Tortured Poets Department", externalId: "1736268219", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/6b/7d/61/6b7d61e4-e6f1-83bc-d645-463aa06b33c4/24UMGIM29563.rgb.jpg/600x600bb.jpg" },
      { title: "GUTS", externalId: "1694767605", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/9e/0d/17/9e0d17e0-c068-fbd9-fd85-610cc87c86aa/23UMGIM71511.rgb.jpg/600x600bb.jpg" },
      { title: "SOS", externalId: "1658650487", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/62/93/13/6293132e-20ff-67ab-3d1f-96bb6797a6ba/196589564955.jpg/600x600bb.jpg" },
      { title: "Midnights", externalId: "1649434996", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/67/b5/01/67b501d5-362e-797e-7dbd-942b9e273084/22UM1IM24801.rgb.jpg/600x600bb.jpg" },
      { title: "1989 (Taylor's Version)", externalId: "1708308989", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/11/a6/80/11a680e6-2e48-08fa-5e87-3f18e838d31f/23UM1IM11868.rgb.jpg/600x600bb.jpg" },
      { title: "COWBOY CARTER", externalId: "1738370746", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/c6/9c/17/c69c17df-1835-77e7-58c1-ca04d44a0611/196871853736.jpg/600x600bb.jpg" },
      { title: "One Thing At A Time", externalId: "1818424391", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/82/eb/b3/82ebb3c6-2bd4-31fd-0eb9-57667f3590e1/00602455239419_Cover.jpg/600x600bb.jpg" },
      { title: "Harry's House", externalId: "1615584999", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/600x600bb.jpg" },
      { title: "Un Verano Sin Ti", externalId: "1622046238", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/3e/04/eb/3e04ebf6-370f-f59d-ec84-2c2643db92f1/196626945068.jpg/600x600bb.jpg" },
      { title: "eternal sunshine", externalId: "1800579959", source: "itunes", poster: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/14/2a/2d/142a2d3e-fb3a-e818-8c7b-6eeb92990084/25UMGIM42095.rgb.jpg/600x600bb.jpg" },
    ],
  },
  {
    label: "Gaming",
    items: [
      { title: "Stardew Valley", externalId: "654", source: "rawg", poster: "https://media.rawg.io/media/games/713/713269608dc8f2f40f5a670a14b2de94.jpg" },
      { title: "Baldur's Gate III", externalId: "324997", source: "rawg", poster: "https://media.rawg.io/media/games/699/69907ecf13f172e9e144069769c3be73.jpg" },
      { title: "Animal Crossing: New Horizons", externalId: "421698", source: "rawg", poster: "https://media.rawg.io/media/games/42f/42fe1abd4d7c11ca92d93a0fb0f8662b.jpg" },
      { title: "The Legend of Zelda: Breath of the Wild", externalId: "22511", source: "rawg", poster: "https://media.rawg.io/media/games/cc1/cc196a5ad763955d6532cdba236f730c.jpg" },
      { title: "Fortnite Battle Royale", externalId: "47137", source: "rawg", poster: "https://media.rawg.io/media/games/dcb/dcbb67f371a9a28ea38ffd73ee0f53f3.jpg" },
      { title: "The Sims 4", externalId: "42187", source: "rawg", poster: "https://media.rawg.io/media/games/e44/e445335e611b4ccf03af71fffcbd30a4.jpg" },
    ],
  },
  {
    label: "YouTube",
    items: [
      { title: "MrBeast", externalId: "UCX6OQ3DkcsbYNE6H8uQQuVA", source: "youtube", poster: "https://yt3.ggpht.com/nxYrc_1_2f77DoBadyxMTmv7ZpRZapHR5jbuYe7PlPd5cIRJxtNNEYyOC0ZsxaDyJJzXrnJiuDE=s800-c-k-c0x00ffffff-no-rj", mediaSubtype: "channel", creator: "MrBeast" },
      { title: "Hot Ones", externalId: "UCPD_bxCRGpmmeQcbe2kpPaA", source: "youtube", poster: "https://yt3.ggpht.com/HFfZisaVh7x0A_ZxfEObPrpAyDPqsuIJD0P4zE23jNL65Pdn58ixh7GsDaJcGw5797VChzybXQ=s800-c-k-c0x00ffffff-no-rj", mediaSubtype: "channel", creator: "First We Feast" },
      { title: "Dude Perfect", externalId: "UCRijo3ddMTht_IHyNSNXpNQ", source: "youtube", poster: "https://yt3.ggpht.com/nZRsCgyfOVFhBzY-YFV8AhdMcYAybNZ8uttjcsrUGOnGRSVF5yKqRh6XHIs_o03TcbixvlOZ=s800-c-k-c0x00ffffff-no-rj", mediaSubtype: "channel", creator: "Dude Perfect" },
      { title: "Mark Rober", externalId: "UCY1kMZp36IQSyNx_9h4mpCg", source: "youtube", poster: "https://yt3.ggpht.com/ytc/AIdro_ksXY2REjZ6gYKSgnWT5jC_zT9mX900vyFtVinR8KbHww=s800-c-k-c0x00ffffff-no-rj", mediaSubtype: "channel", creator: "Mark Rober" },
      { title: "Marques Brownlee", externalId: "UCBJycsmduvYEL83R_U4JriQ", source: "youtube", poster: "https://yt3.ggpht.com/qu4TmIaYUlS41-dJ9gZ7DUR3nilvmB5_11i6OKSdvNnBNiyOusZP1bMN6ICnuxtjFBb6ioKgRQ=s800-c-k-c0x00ffffff-no-rj", mediaSubtype: "channel", creator: "Marques Brownlee" },
    ],
  },
];

const allLovedItems = lovedRows.flatMap((r) => r.items);

const topicOptions = [
  { id: "true-crime", name: "True Crime", genre: "True Crime", Icon: Search },
  { id: "reality", name: "Reality", genre: "Reality", Icon: Tv },
  { id: "heartwarming", name: "Heartwarming", genre: "Romance", Icon: Heart },
  { id: "action-thriller", name: "Action & Thriller", genre: "Action", Icon: Zap },
  { id: "rom-com", name: "Rom-Com", genre: "Rom-com/chick-lit", Icon: Clapperboard },
  { id: "fantasy", name: "Fantasy", genre: "Fantasy", Icon: Wand2 },
  { id: "comedy", name: "Comedy", genre: "Comedy", Icon: Smile },
  { id: "sports-talk-docs", name: "Sports Talk & Docs", Icon: Trophy },
  { id: "horror", name: "Horror", genre: "Horror", Icon: Skull },
  { id: "mystery", name: "Mystery", genre: "Mystery/Thriller", Icon: HelpCircle },
  { id: "period-drama", name: "Period Drama", genre: "Historical", Icon: Crown },
  { id: "sci-fi", name: "Sci-Fi", genre: "Science Fiction", Icon: Rocket },
  { id: "documentaries", name: "Documentaries", genre: "Documentaries", Icon: Video },
  { id: "animation", name: "Animation", genre: "Animation", Icon: Palette },
  { id: "drama", name: "Drama", genre: "Drama", Icon: Drama },
  { id: "romance", name: "Romance", genre: "Romance", Icon: HeartHandshake },
  { id: "lifestyle", name: "Lifestyle", genre: "Lifestyle (Home Reno, Food, Travel)", Icon: Home },
  { id: "nonfiction", name: "Nonfiction", genre: "Nonfiction", Icon: BookOpen },
  { id: "self-help", name: "Self Help", genre: "Self Help", Icon: Leaf },
];

const mediaTypeOptions = [
  { id: "Movies", name: "Movies", Icon: Clapperboard },
  { id: "TV Shows", name: "TV Shows", Icon: Tv },
  { id: "Books", name: "Books", Icon: BookOpen },
  { id: "Podcasts", name: "Podcasts", Icon: Mic },
  { id: "Music", name: "Music", Icon: Music },
  { id: "Gaming", name: "Gaming", Icon: Gamepad2 },
  { id: "YouTube", name: "YouTube", Icon: Youtube },
];

const FORMAT_FROM_MEDIA_TYPE: Record<string, string> = {
  movie: "Movies",
  tv: "TV Shows",
  book: "Books",
  podcast: "Podcasts",
  music: "Music",
  game: "Gaming",
  youtube: "YouTube",
};

const TITLE_CONTEXT_LABEL = "Titles already shaping my DNA:";
const stripTitleContext = (answer: string) =>
  answer.replace(new RegExp(`(?:\\n\\n)?${TITLE_CONTEXT_LABEL}[\\s\\S]*$`), "").trim();
const addTitleContext = (answer: string, titles: string[]) => {
  const note = stripTitleContext(answer);
  if (titles.length === 0) return note;
  return [note, `${TITLE_CONTEXT_LABEL} ${titles.join(", ")}`].filter(Boolean).join("\n\n");
};


const DRIVER_ICONS: { match: string; Icon: typeof Tv }[] = [
  { match: "feel something", Icon: Heart },
  { match: "escape", Icon: Plane },
  { match: "connect", Icon: Users },
  { match: "figure things out", Icon: Search },
  { match: "learn", Icon: Brain },
  { match: "have fun", Icon: Smile },
  { match: "visuals", Icon: Eye },
  { match: "unwind", Icon: Leaf },
  { match: "curious about people", Icon: CircleUser },
  { match: "fun or action", Icon: Zap },
  { match: "depends on the day", Icon: Sparkles },
];

const driverIcon = (option: string) =>
  DRIVER_ICONS.find((driver) => option.toLowerCase().includes(driver.match))?.Icon;

interface SurveyQuestion {
  id: string;
  display_order: number;
  options?: string[];
}


// Genre tags for each curated title — used to show "forming" genres on the reveal screen.
const TITLE_GENRES: Record<string, string[]> = {
  "Harry Potter": ["Fantasy"],
  "Wicked": ["Fantasy", "Musicals"],
  "The Eras Tour": ["Pop", "Pop Culture"],
  "Dune: Part Two": ["Sci-Fi"],
  "Inside Out 2": ["Animation", "Feel-Good"],
  "Top Gun: Maverick": ["Action"],
  "Everything Everywhere All at Once": ["Sci-Fi", "Comedy"],
  "Deadpool & Wolverine": ["Action", "Comedy"],
  "Moana 2": ["Animation", "Feel-Good"],
  "A Minecraft Movie": ["Adventure", "Comedy"],
  "The Super Mario Bros. Movie": ["Animation", "Adventure"],
  "Spider-Man: Across the Spider-Verse": ["Animation", "Action"],
  "Twisters": ["Action", "Thrillers"],
  "The Notebook": ["Romance"],
  "Interstellar": ["Sci-Fi", "Drama"],
  "Stranger Things": ["Sci-Fi", "Horror"],
  "The Bear": ["Drama", "Comedy"],
  "The Last of Us": ["Drama", "Thrillers"],
  "The Office": ["Comedy"],
  "Ted Lasso": ["Comedy", "Feel-Good"],
  "The White Lotus": ["Drama", "Comedy"],
  "Severance": ["Sci-Fi", "Thrillers"],
  "Friends": ["Comedy"],
  "Yellowstone": ["Drama"],
  "Bridgerton": ["Romance", "Drama"],
  "Wednesday": ["Fantasy", "Comedy"],
  "Game of Thrones": ["Fantasy", "Drama"],
  "Love Island USA": ["Reality"],
  "Abbott Elementary": ["Comedy"],
  "Grey's Anatomy": ["Drama", "Romance"],
  "Squid Game": ["Thrillers", "Drama"],
  "Only Murders in the Building": ["Mystery", "Comedy"],
  "Atomic Habits": ["Self-Improvement"],
  "The Hobbit": ["Fantasy"],
  "Fourth Wing": ["Fantasy", "Romance"],
  "It Ends with Us": ["Romance", "Drama"],
  "The Silent Patient": ["Thrillers", "Mystery"],
  "A Court of Thorns and Roses": ["Fantasy", "Romance"],
  "The Midnight Library": ["Feel-Good", "Drama"],
  "Onyx Storm": ["Fantasy", "Romance"],
  "Lessons in Chemistry": ["Drama", "Feel-Good"],
  "Where the Crawdads Sing": ["Mystery", "Drama"],
  "Verity": ["Thrillers", "Romance"],
  "The Great Gatsby": ["Classics", "Drama"],
  "Serial": ["True Crime"],
  "Crime Junkie": ["True Crime"],
  "SmartLess": ["Comedy"],
  "The Daily": ["News"],
  "Call Her Daddy": ["Pop Culture", "Comedy"],
  "New Heights with Jason & Travis Kelce": ["Sports", "Comedy"],
  "The Joe Rogan Experience": ["Pop Culture"],
  "Dateline NBC": ["True Crime"],
  "Armchair Expert": ["Comedy", "Pop Culture"],
  "Stuff You Should Know": ["Pop Culture"],
  "Morbid": ["True Crime"],
  "HIT ME HARD AND SOFT": ["Pop"],
  "Short n' Sweet": ["Pop"],
  "The Tortured Poets Department": ["Pop"],
  "GUTS": ["Pop"],
  "SOS": ["R&B"],
  "Midnights": ["Pop"],
  "1989 (Taylor's Version)": ["Pop"],
  "COWBOY CARTER": ["Country", "Pop"],
  "One Thing At A Time": ["Country"],
  "Harry's House": ["Pop"],
  "Un Verano Sin Ti": ["Latin"],
  "eternal sunshine": ["Pop", "R&B"],
};

type TitleSuggestion = {
  title: string;
  format: string;
  genres: string[];
};

// Real titles used as prompts when a user's selected format + topic does not
// have enough matches in the smaller curated title rows above.
const DNA_TITLE_SUGGESTIONS: TitleSuggestion[] = [
  { title: "Making a Murderer", format: "TV Shows", genres: ["True Crime", "Documentaries"] },
  { title: "The Jinx", format: "TV Shows", genres: ["True Crime", "Documentaries"] },
  { title: "The Tinder Swindler", format: "Movies", genres: ["True Crime", "Documentaries"] },
  { title: "American Murder: The Family Next Door", format: "Movies", genres: ["True Crime", "Documentaries"] },
  { title: "Abducted in Plain Sight", format: "Movies", genres: ["True Crime", "Documentaries"] },
  { title: "Free Solo", format: "Movies", genres: ["Documentaries", "Sports"] },
  { title: "Icarus", format: "Movies", genres: ["Documentaries", "Sports"] },
  { title: "The Last Dance", format: "TV Shows", genres: ["Documentaries", "Sports"] },
  { title: "Mad Max: Fury Road", format: "Movies", genres: ["Action", "Thriller"] },
  { title: "John Wick", format: "Movies", genres: ["Action", "Thriller"] },
  { title: "The Dark Knight", format: "Movies", genres: ["Action", "Drama"] },
  { title: "The Bourne Identity", format: "Movies", genres: ["Action", "Thriller"] },
  { title: "Reacher", format: "TV Shows", genres: ["Action", "Thriller"] },
  { title: "The Boys", format: "TV Shows", genres: ["Action", "Drama"] },
  { title: "The Hunger Games", format: "Books", genres: ["Action", "Drama"] },
  { title: "Elden Ring", format: "Gaming", genres: ["Action", "Fantasy"] },
  { title: "Red Dead Redemption 2", format: "Gaming", genres: ["Action", "Drama"] },
  { title: "Pride and Prejudice", format: "Books", genres: ["Romance", "Drama"] },
  { title: "Normal People", format: "TV Shows", genres: ["Romance", "Drama"] },
  { title: "Little Women", format: "Movies", genres: ["Drama", "Romance"] },
  { title: "Blade Runner 2049", format: "Movies", genres: ["Sci-Fi", "Drama"] },
  { title: "The Expanse", format: "TV Shows", genres: ["Sci-Fi", "Drama"] },
  { title: "The Lord of the Rings: The Fellowship of the Ring", format: "Movies", genres: ["Fantasy", "Action"] },
  { title: "The Girl with the Dragon Tattoo", format: "Books", genres: ["Mystery", "Thriller"] },
  { title: "Bridesmaids", format: "Movies", genres: ["Comedy"] },
  { title: "Schitt's Creek", format: "TV Shows", genres: ["Comedy"] },
  { title: "Hereditary", format: "Movies", genres: ["Horror"] },
  { title: "The Conjuring", format: "Movies", genres: ["Horror"] },
  { title: "In Cold Blood", format: "Books", genres: ["True Crime", "Nonfiction"] },
  { title: "Sapiens", format: "Books", genres: ["Nonfiction"] },
];

const TITLE_SUGGESTION_ALIASES: Record<string, string[]> = {
  "Romance": ["romance", "rom com", "chick lit"],
  "Sci-Fi": ["sci fi", "science fiction"],
  "Documentaries": ["documentaries", "documentary", "docs", "nonfiction"],
  "Sports": ["sports", "sports talk"],
  "True Crime": ["true crime"],
  "Thriller": ["thriller", "thrillers", "mystery"],
  "Mystery": ["mystery"],
};

const normalizeSuggestionText = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const suggestionGenreTerms = (genre: string) => [
  normalizeSuggestionText(genre),
  ...(TITLE_SUGGESTION_ALIASES[genre] || []).map(normalizeSuggestionText),
];

const suggestionGenresOverlap = (first: string, second: string) =>
  suggestionGenreTerms(first).some((firstTerm) =>
    suggestionGenreTerms(second).some((secondTerm) =>
      firstTerm === secondTerm || firstTerm.includes(secondTerm) || secondTerm.includes(firstTerm),
    ),
  );

const titleSuggestionCatalog: TitleSuggestion[] = [
  ...DNA_TITLE_SUGGESTIONS,
  ...lovedRows.flatMap((row) =>
    row.items.map((item) => ({
      title: item.title,
      format: row.label,
      genres: TITLE_GENRES[item.title] || [],
    })),
  ),
];

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co";

type Step = "debate" | "interests" | "loved" | "love" | "drivers" | "generating" | "reveal" | "customize";

const DNA_HEADER_PARTS: Record<number, { lead: string; accent: string }> = {
  2: { lead: "Your DNA is ", accent: "taking shape." },
  3: { lead: "Starting to see ", accent: "your patterns." },
  4: { lead: "Getting closer to ", accent: "your DNA." },
  5: { lead: "Your DNA is coming ", accent: "into focus." },
  6: { lead: "Your DNA is ", accent: "almost ready." },
};

export default function OnboardingPage() {
  const [, setLocation] = useLocation();
  const { user, session, loading: authLoading } = useAuth();
  const { markDNA } = useFirstSessionHooks();
  const resumeDNA = useRef(new URLSearchParams(window.location.search).get("resume") === "dna").current;
  const [step, setStep] = useState<Step>("debate");
  const [interestsSlide, setInterestsSlide] = useState<"formats" | "topics">("formats");
  const [vote, setVote] = useState<string | null | undefined>(undefined);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [mediaTypes, setMediaTypes] = useState<string[]>([]);
  const [loved, setLoved] = useState<string[]>([]);
  const [existingTitles, setExistingTitles] = useState<string[]>([]);
  const [loveNote, setLoveNote] = useState("");
  const [drivers, setDrivers] = useState<string[]>([]);
  const [surveyQuestions, setSurveyQuestions] = useState<SurveyQuestion[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(true);
  const [questionLoadError, setQuestionLoadError] = useState<string | null>(null);
  const [questionReloadKey, setQuestionReloadKey] = useState(0);
  const [resumePrefillLoading, setResumePrefillLoading] = useState(true);
  const [progressLoadError, setProgressLoadError] = useState<string | null>(null);
  const [progressReloadKey, setProgressReloadKey] = useState(0);
  const [hasExistingProfile, setHasExistingProfile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(74);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [generatedProfile, setGeneratedProfile] = useState<{
    label?: string;
    tagline?: string;
    flavor_notes?: string[];
    profile_text?: string;
  } | null>(null);
  const [showTenPrompt, setShowTenPrompt] = useState(false);
  const [tenPromptShown, setTenPromptShown] = useState(false);
  const [lovedSearchQuery, setLovedSearchQuery] = useState("");
  const [lovedSearchResults, setLovedSearchResults] = useState<Array<{
    title: string;
    poster: string;
    externalId: string;
    source: string;
    mediaType: string;
    creator?: string;
    year?: string;
    mediaSubtype?: string;
  }>>([]);
  const [lovedSearching, setLovedSearching] = useState(false);
  const [customLovedItems, setCustomLovedItems] = useState<Record<string, {
    title: string;
    poster: string;
    externalId: string;
    source: string;
    mediaType: string;
    creator?: string;
    mediaSubtype?: string;
  }>>({});

  useEffect(() => {
    const q = lovedSearchQuery.trim();
    if (step !== "loved" || q.length < 2 || !session?.access_token) {
      setLovedSearchResults([]);
      setLovedSearching(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLovedSearching(true);
      try {
        const res = await fetch(`${SUPABASE_URL}/functions/v1/media-search`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ query: q }),
        });
        if (!res.ok) throw new Error(`search ${res.status}`);
        const data = await res.json();
        const items = Array.isArray(data?.results) ? data.results : [];
        if (!cancelled) {
          setLovedSearchResults(
            items
              .filter((r: any) => r?.title && r?.external_id && r?.external_source)
              .slice(0, 6)
              .map((r: any) => ({
                title: String(r.title),
                poster: String(r.poster_url || r.image || ""),
                externalId: String(r.external_id),
                source: String(r.external_source),
                mediaType: String(r.type || r.media_type || "movie"),
                creator: r.creator ? String(r.creator) : undefined,
                year: r.year ? String(r.year) : undefined,
                mediaSubtype: r.media_subtype ? String(r.media_subtype) : undefined,
              })),
          );
        }
      } catch (err) {
        console.error("[onboarding loved search]", err);
        if (!cancelled) setLovedSearchResults([]);
      } finally {
        if (!cancelled) setLovedSearching(false);
      }
    }, 260);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [lovedSearchQuery, step, session?.access_token]);
  const [isDownloadingDna, setIsDownloadingDna] = useState(false);
  const [isSharingDna, setIsSharingDna] = useState(false);
  const [showAdjustForm, setShowAdjustForm] = useState(false);
  const [adjustNote, setAdjustNote] = useState("");
  const [isAdjustingDna, setIsAdjustingDna] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const handleAdjustRevealDna = async () => {
    if (isAdjustingDna || !user?.id || !session?.access_token) return;
    setIsAdjustingDna(true);
    setAdjustError(null);
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/generate-dna-profile-v2`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          user_id: user.id,
          explicit_adjustment: true,
          rejected_label: generatedProfile?.label || undefined,
          feedback: adjustNote.trim() || "Try a different angle that fits my taste better",
        }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(detail || "We couldn't update your DNA right now. Please try again.");
      }
      const updated = await response.json();
      setGeneratedProfile(updated);
      setShowAdjustForm(false);
      setAdjustNote("");
    } catch (error) {
      console.error("[onboarding DNA adjust]", error);
      setAdjustError("Couldn't adjust your DNA right now. Please try again.");
    } finally {
      setIsAdjustingDna(false);
    }
  };

  const buildRevealShareProfile = () => ({
    title: generatedProfile?.label || "Your Entertainment DNA",
    superpowers: generatedProfile?.flavor_notes || [],
    meaning: generatedProfile?.profile_text || "",
  });

  const handleDownloadRevealDna = async () => {
    if (isDownloadingDna || !generatedProfile) return;
    setIsDownloadingDna(true);
    try {
      const blob = await renderDnaShareCard(buildRevealShareProfile());
      if (!blob) throw new Error("Could not generate DNA share image");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = "my-entertainment-dna.png";
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (error) {
      console.error("Error downloading DNA image:", error);
    } finally {
      setIsDownloadingDna(false);
    }
  };

  const handleShareRevealDna = async () => {
    if (isSharingDna || !generatedProfile) return;
    setIsSharingDna(true);
    try {
      const shareProfile = buildRevealShareProfile();
      const blob = await renderDnaShareCard(shareProfile);
      if (!blob) throw new Error("Could not generate DNA share image");
      await shareImageBlob(blob, {
        fileName: "my-entertainment-dna.png",
        title: `I'm ${shareProfile.title} — what's your Entertainment DNA? (via Consumed)`,
      });
    } catch (error) {
      console.error("Error sharing DNA image:", error);
    } finally {
      setIsSharingDna(false);
    }
  };
  const [identityLoading, setIdentityLoading] = useState(true);
  const [identityRequired, setIdentityRequired] = useState(false);
  const [identityFirstName, setIdentityFirstName] = useState("");
  const [identityLastName, setIdentityLastName] = useState("");
  const [identityBirthDate, setIdentityBirthDate] = useState("");
  const [identityGender, setIdentityGender] = useState<"male" | "female" | "">("");
  const [identityUsername, setIdentityUsername] = useState("");
  const [identityUsernameStatus, setIdentityUsernameStatus] = useState<"idle" | "checking" | "available" | "taken">("idle");
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [identitySaving, setIdentitySaving] = useState(false);
  const [identityHasExistingDna, setIdentityHasExistingDna] = useState(false);
  const [identityNeedsFirstName, setIdentityNeedsFirstName] = useState(false);
  const [identityNeedsLastName, setIdentityNeedsLastName] = useState(false);
  const [identityNeedsUsername, setIdentityNeedsUsername] = useState(false);
  const [identityProvider, setIdentityProvider] = useState<"email" | "google" | "apple" | "unknown">("unknown");
  const [identityLookupError, setIdentityLookupError] = useState<string | null>(null);
  const [identityLookupRetryKey, setIdentityLookupRetryKey] = useState(0);
  const [identityResolvedUserId, setIdentityResolvedUserId] = useState<string | null>(null);
  const [identityAvatarUrl, setIdentityAvatarUrl] = useState<string | null>(null);
  const [identityPhotoBlob, setIdentityPhotoBlob] = useState<Blob | null>(null);
  const [identityPhotoPreparing, setIdentityPhotoPreparing] = useState(false);
  const identityPhotoInputRef = useRef<HTMLInputElement>(null);
  const identityPreviewUrlRef = useRef<string | null>(null);
  const identityPhotoRequestRef = useRef(0);
  const pendingSaves = useRef<Promise<void> | null>(null);
  const pendingSignalExtract = useRef<Promise<unknown> | null>(null);
  const usernameCheckRequest = useRef(0);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  useEffect(() => {
    if (authLoading || !user?.id || !session?.access_token) return;
    let cancelled = false;
    setIdentityLoading(true);
    setIdentityRequired(false);
    setIdentityLookupError(null);

    const loadIdentity = async () => {
      const [resolvedIdentity, dnaResult, avatarResult, privateDetailsResult] = await Promise.all([
        loadProfileIdentity(user, session.access_token, {
          force: identityLookupRetryKey > 0,
        }),
        supabase
          .from("dna_profiles")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase.rpc("get_my_account_profile").select("avatar").maybeSingle(),
        supabase.from("user_private_details").select("birth_date, gender").eq("user_id", user.id).maybeSingle(),
      ]);
      if (cancelled) return;
      if (dnaResult.error) {
        setIdentityRequired(false);
        setIdentityLookupError("We couldn't verify your existing profile yet. Please try again so we don't restart any completed setup.");
        setIdentityResolvedUserId(user.id);
        setIdentityLoading(false);
        return;
      }
      setIdentityLookupError(null);
      setIdentityHasExistingDna(Boolean(dnaResult.data));
      setIdentityFirstName(resolvedIdentity.defaults.firstName);
      setIdentityLastName(resolvedIdentity.defaults.lastName);
      setIdentityUsername(resolvedIdentity.defaults.username);
      setIdentityAvatarUrl(avatarResult.data?.avatar || null);
      setIdentityBirthDate(privateDetailsResult.data?.birth_date || "");
      setIdentityGender(privateDetailsResult.data?.gender || "");

      if (resolvedIdentity.complete) {
        setIdentityRequired(false);
        setIdentityResolvedUserId(user.id);
        setIdentityLoading(false);
        return;
      }

      setIdentityNeedsFirstName(resolvedIdentity.defaults.missingFirstName);
      setIdentityNeedsLastName(resolvedIdentity.defaults.missingLastName);
      setIdentityNeedsUsername(resolvedIdentity.defaults.missingUsername);
      setIdentityProvider(resolvedIdentity.provider);
      setIdentityRequired(true);
      setIdentityResolvedUserId(user.id);
      setIdentityLoading(false);
    };

    void loadIdentity().catch((error) => {
      console.error("[onboarding identity]", error);
      if (!cancelled) {
        setIdentityRequired(false);
        setIdentityResolvedUserId(user.id);
        setIdentityLoading(false);
        setIdentityLookupError("We couldn't verify your existing profile yet. Please try again so we don't restart any completed setup.");
      }
    });
    return () => { cancelled = true; };
  }, [authLoading, identityLookupRetryKey, session?.access_token, user]);

  useEffect(() => {
    if ((!identityRequired && step !== "customize") || !session?.access_token) return;
    const username = normalizeUsername(identityUsername);
    if (!USERNAME_PATTERN.test(username)) {
      setIdentityUsernameStatus("idle");
      return;
    }

    const requestId = ++usernameCheckRequest.current;
    setIdentityUsernameStatus("checking");
    const timeout = window.setTimeout(async () => {
      try {
        const response = await fetch(`${SUPABASE_URL}/functions/v1/complete-profile`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action: "check", username }),
        });
        if (requestId !== usernameCheckRequest.current) return;
        setIdentityUsernameStatus(response.ok ? "available" : "taken");
      } catch {
        if (requestId === usernameCheckRequest.current) setIdentityUsernameStatus("idle");
      }
    }, 350);
    return () => window.clearTimeout(timeout);
  }, [identityRequired, identityUsername, session?.access_token, step]);

  useEffect(() => () => {
    identityPhotoRequestRef.current += 1;
    if (identityPreviewUrlRef.current) URL.revokeObjectURL(identityPreviewUrlRef.current);
  }, []);

  const chooseIdentityPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const validation = validateProfilePhoto(file);
    if (validation) {
      setIdentityError(validation);
      return;
    }
    setIdentityPhotoPreparing(true);
    setIdentityError(null);
    const requestId = ++identityPhotoRequestRef.current;
    let sourceObjectUrl: string | null = null;
    try {
      const source = await loadProfilePhoto(file);
      sourceObjectUrl = source.objectUrl;
      const cropSize = 512;
      const scale = cropSize / Math.min(source.width, source.height);
      const blob = await renderProfilePhoto(source.image, { scale, x: 0, y: 0, cropSize });
      if (requestId !== identityPhotoRequestRef.current) return;
      if (identityPreviewUrlRef.current) URL.revokeObjectURL(identityPreviewUrlRef.current);
      const previewUrl = URL.createObjectURL(blob);
      identityPreviewUrlRef.current = previewUrl;
      setIdentityPhotoBlob(blob);
      setIdentityAvatarUrl(previewUrl);
    } catch (error) {
      if (requestId === identityPhotoRequestRef.current) {
        setIdentityError(error instanceof Error ? error.message : "This photo could not be prepared.");
      }
    } finally {
      if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
      if (requestId === identityPhotoRequestRef.current) setIdentityPhotoPreparing(false);
    }
  };

  const submitIdentity = async (destination = "/people", uploadPhoto = true) => {
    if (identitySaving || !session?.access_token || !user) return;
    const firstName = identityFirstName.trim();
    const lastName = identityLastName.trim();
    const username = normalizeUsername(identityUsername);
    if (!firstName || !lastName) {
      setIdentityError("Please enter your first and last name.");
      return;
    }
    if (identityBirthDate) {
      const birthDate = new Date(`${identityBirthDate}T00:00:00`);
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      if (Number.isNaN(birthDate.getTime()) || birthDate > today) {
        setIdentityError("Please enter a valid birthday.");
        return;
      }
    }
    if (identityGender && identityGender !== "male" && identityGender !== "female") {
      setIdentityError("Please select male or female.");
      return;
    }
    if (!USERNAME_PATTERN.test(username)) {
      setIdentityError("Username must be 3-20 characters using only letters, numbers, and underscores.");
      return;
    }

    setIdentitySaving(true);
    setIdentityError(null);
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/complete-profile`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          username,
          birth_date: identityBirthDate || null,
          gender: identityGender || null,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 409) setIdentityUsernameStatus("taken");
        throw new Error(result.error || "We couldn't save your profile.");
      }
      if (identityPhotoBlob && uploadPhoto) {
        const form = new FormData();
        form.set("action", "upload-avatar");
        form.set("photo", identityPhotoBlob, "profile.webp");
        const photoResponse = await fetch(`${SUPABASE_URL}/functions/v1/complete-profile`, {
          method: "POST",
          headers: { Authorization: `Bearer ${session.access_token}` },
          body: form,
        });
        const photoResult = await photoResponse.json().catch(() => ({}));
        if (!photoResponse.ok) throw new Error(photoResult.error || "We couldn't save your profile photo.");
        setIdentityAvatarUrl(photoResult.avatar_url || null);
      }
      cacheCompletedProfileIdentity(user, {
        first_name: firstName,
        last_name: lastName,
        user_name: username,
        identity_confirmed_at: result.profile?.identity_confirmed_at || new Date().toISOString(),
      });

      const { error: metadataSyncError } = await supabase.auth.updateUser({
        data: {
          first_name: firstName,
          last_name: lastName,
          user_name: username,
          display_name: `${firstName} ${lastName}`,
        },
      });
      if (metadataSyncError) {
        console.warn("[onboarding identity metadata sync]", metadataSyncError);
      }
      setIdentityUsername(username);
      setIdentityUsernameStatus("available");
      setIdentityRequired(false);
      if (step === "customize") {
        markOnboardingComplete(user.id);
        await waitForPendingSaves();
        setLocation("/profile");
        return;
      }
      if (identityHasExistingDna) {
        markOnboardingComplete(user?.id);
        setLocation("/profile");
        return;
      }
      saveOnboardingProgress(user?.id, "debate");
      setStep("debate");
    } catch (error) {
      setIdentityError(error instanceof Error ? error.message : "We couldn't save your profile. Please try again.");
    } finally {
      setIdentitySaving(false);
    }
  };

  const waitForPendingSaves = async () => {
    // Ensure background onboarding writes (ratings, list adds) land before the
    // next page fetches them — e.g. the DNA completion prefill is one-shot.
    if (pendingSaves.current) {
      await Promise.race([
        pendingSaves.current,
        new Promise((r) => setTimeout(r, 6000)),
      ]).catch(() => {});
    }
  };

  const completeAndNavigate = async (route: string) => {
    markOnboardingComplete(user?.id);
    await waitForPendingSaves();
    setLocation("/profile");
  };

  const leaveForNow = async (route = "/activity") => {
    if (!progressLoadError && !questionLoadError) {
      const resumableStep: OnboardingResumeStep =
        step === "generating" || step === "reveal" || step === "customize" ? "drivers" : step;
      saveOnboardingProgress(user?.id, resumableStep, { preserveCompletion: hasExistingProfile });
    }
    dismissOnboardingPrompt(user?.id);
    await waitForPendingSaves();
    setLocation(route);
  };

  const goToStep = (nextStep: OnboardingResumeStep) => {
    saveOnboardingProgress(user?.id, nextStep, { preserveCompletion: hasExistingProfile });
    setStep(nextStep);
  };

  useEffect(() => {
    if (!session?.access_token) return;
    let cancelled = false;

    const loadQuestions = async () => {
      setQuestionsLoading(true);
      setQuestionLoadError(null);
      const { data, error } = await supabase
        .from("edna_questions")
        .select("id, display_order, options")
        .in("display_order", [2, 3, 4, 5])
        .order("display_order", { ascending: true });
      if (!cancelled) {
        const loadedQuestions = (data || []) as SurveyQuestion[];
        const hasRequiredQuestions = [2, 3, 4, 5].every((order) =>
          loadedQuestions.some((question) => question.display_order === order),
        );
        if (error || !hasRequiredQuestions) {
          console.error("[onboarding DNA questions]", error);
          setQuestionLoadError(
            error
              ? "We couldn't load your DNA questions. Please try again."
              : "Your DNA questions aren't available right now. Please try again.",
          );
          setSurveyQuestions([]);
          setResumePrefillLoading(false);
        } else {
          setSurveyQuestions(loadedQuestions);
        }
        setQuestionsLoading(false);
      }
    };

    loadQuestions();
    return () => { cancelled = true; };
  }, [questionReloadKey, session?.access_token]);

  useEffect(() => {
    if (!user?.id || surveyQuestions.length === 0) return;
    let cancelled = false;

    const prefillCompletion = async () => {
      setProgressLoadError(null);
      const [responsesResult, ratingsResult, trackedResult, profileResult] = await Promise.all([
        supabase.from("edna_responses").select("question_id, answer_text").eq("user_id", user.id),
        supabase.from("media_ratings").select("media_title, media_type").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
        supabase.from("list_items").select("title, media_type").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30),
        supabase.from("dna_profiles").select("user_id").eq("user_id", user.id).maybeSingle(),
      ]);
      if (cancelled) return;

      if (profileResult.error) throw profileResult.error;
      if (profileResult.data && !resumeDNA) {
        setLocation("/profile");
        return;
      }
      setHasExistingProfile(Boolean(profileResult.data));

      if (responsesResult.error) throw responsesResult.error;
      if (ratingsResult.error) console.error("[onboarding DNA titles]", ratingsResult.error);
      if (trackedResult.error) console.error("[onboarding tracked titles]", trackedResult.error);
      const ratings = (ratingsResult.data || []) as { media_title: string; media_type: string }[];
      const tracked = (trackedResult.data || []) as { title: string; media_type: string }[];
      const activityTitles = Array.from(new Set([
        ...ratings.map((row) => row.media_title),
        ...tracked.map((row) => row.title),
      ].filter(Boolean))).slice(0, 12);
      const ratedFormats = Array.from(new Set(
        [...ratings, ...tracked.map((row) => ({ media_title: row.title, media_type: row.media_type }))]
          .map((row) => FORMAT_FROM_MEDIA_TYPE[(row.media_type || "").toLowerCase()])
          .filter((format): format is string => Boolean(format)),
      ));
      setExistingTitles(activityTitles);
      setLoved(activityTitles.filter((title) => allLovedItems.some((item) => item.title === title)));

      const answersByQuestion = new Map(
        (responsesResult.data || []).map((row: { question_id: string; answer_text: string }) => [row.question_id, row.answer_text || ""]),
      );
      const questionFor = (order: number) => surveyQuestions.find((question) => question.display_order === order);
      const typesQuestion = questionFor(2);
      const genresQuestion = questionFor(3);
      const loveQuestion = questionFor(4);
      const driversQuestion = questionFor(5);

      let selectedFormats = ratedFormats;
      if (typesQuestion) {
        const answer = answersByQuestion.get(typesQuestion.id) || "";
        const storedFormats = mediaTypeOptions
          .map((option) => option.id)
          .filter((option) => answer.includes(option));
        if (storedFormats.length > 0) selectedFormats = storedFormats;
      }
      setMediaTypes(selectedFormats);
      if (loveQuestion) setLoveNote(stripTitleContext(answersByQuestion.get(loveQuestion.id) || ""));
      if (driversQuestion) {
        const answer = answersByQuestion.get(driversQuestion.id) || "";
        setDrivers((driversQuestion.options || []).filter((option) => answer.includes(option)));
      }
      const hasFormats = selectedFormats.length > 0;
      const storedGenres = genresQuestion ? answersByQuestion.get(genresQuestion.id)?.trim() || "" : "";
      const prefilledTopics = topicOptions
        .filter((topic) => topic.genre && storedGenres.split(",").map((genre) => genre.trim()).includes(topic.genre))
        .map((topic) => topic.id);
      setSelectedTopics(prefilledTopics);
      const hasGenres = Boolean(storedGenres);
      const hasLoveResponse = Boolean(loveQuestion && answersByQuestion.has(loveQuestion.id));
      const hasDriverResponse = Boolean(driversQuestion && answersByQuestion.has(driversQuestion.id));
      const draft = loadOnboardingProgress(user.id);

      const nextStep = resolveOnboardingResumeStep({
        hasExistingProfile: Boolean(profileResult.data),
        resumeDNA,
        draftStep: draft?.step,
        hasFormats,
        hasGenres,
        hasLoveResponse,
        hasDriverResponse,
      });
      // Loading an existing generated profile must not reset its saved progress.
      if (!profileResult.data && !draft) saveOnboardingProgress(user.id, nextStep);
      setStep(nextStep);
    };

    prefillCompletion()
      .catch((error) => {
        console.error("[onboarding DNA prefill]", error);
        if (!cancelled) {
          setProgressLoadError("We couldn't load your saved setup progress. Nothing has been changed.");
        }
      })
      .finally(() => {
        if (!cancelled) setResumePrefillLoading(false);
      });
    return () => { cancelled = true; };
  }, [progressReloadKey, resumeDNA, setLocation, surveyQuestions, user?.id]);

  useEffect(() => {
    if (!isGenerating) return;
    setGenerationProgress(74);
    const interval = window.setInterval(() => {
      setGenerationProgress((progress) => Math.min(progress + 3, 96));
    }, 900);
    return () => window.clearInterval(interval);
  }, [isGenerating]);

  const toggleTopic = (id: string) =>
    setSelectedTopics((topics) => (topics.includes(id) ? topics.filter((topic) => topic !== id) : [...topics, id]));
  const toggleMediaType = (id: string) =>
    setMediaTypes((types) => (types.includes(id) ? types.filter((type) => type !== id) : [...types, id]));
  const toggleDriver = (driver: string) =>
    setDrivers((current) =>
      current.includes(driver) ? current.filter((item) => item !== driver) : [...current, driver],
    );
  const titleRows = mediaTypes.length > 0
    ? [...lovedRows].sort((left, right) => {
        const leftRank = mediaTypes.indexOf(left.label);
        const rightRank = mediaTypes.indexOf(right.label);
        if (leftRank === -1 && rightRank === -1) return 0;
        if (leftRank === -1) return 1;
        if (rightRank === -1) return -1;
        return leftRank - rightRank;
      })
    : lovedRows;
  const hasSelectedGenre = selectedTopics.some((topicId) => Boolean(topicOptions.find((topic) => topic.id === topicId)?.genre));
  const questionByOrder = (order: number) =>
    surveyQuestions.find((question) => question.display_order === order);

  const persistResponses = async (rows: Array<{ question_id: string; answer_text: string }>) => {
    if (!user?.id) throw new Error("You need to be signed in to save onboarding.");
    const { error } = await supabase
      .from("edna_responses")
      .upsert(rows.map((row) => ({ ...row, user_id: user.id })), { onConflict: "user_id,question_id" });
    if (error) throw error;
  };

  const submitDebateStep = () => {
    goToStep("interests");
    if (!user?.id) return;
    if (vote && vote !== "both") {
      // Same write path as every other poll — dedup handled by unique constraint,
      // feed automatically hides answered polls.
      supabase
        .from("user_predictions")
        .insert({ user_id: user.id, pool_id: DEBATE_POOL_ID, prediction: vote, points_earned: 10 })
        .then(({ error }) => {
          if (error && error.code !== "23505") console.error("[onboarding vote]", error);
        });
    }
  };

  const submitInterestsStep = async () => {
    if (saving || !user?.id) return;
    const formatsQuestion = questionByOrder(2);
    const genresQuestion = questionByOrder(3);
    if (!formatsQuestion || !genresQuestion) {
      setSaveError("We couldn't load your setup questions. Please try again.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const selectedGenres = Array.from(new Set(
        selectedTopics.map((topicId) => topicOptions.find((topic) => topic.id === topicId)?.genre).filter((genre): genre is string => Boolean(genre)),
      ));
      await persistResponses([
        { question_id: formatsQuestion.id, answer_text: mediaTypes.join(", ") },
        { question_id: genresQuestion.id, answer_text: selectedGenres.join(", ") },
      ]);
      goToStep(resumeDNA && hasExistingProfile ? "love" : "loved");
    } catch (error) {
      console.error("[onboarding interests]", error);
      setSaveError("We couldn't save those choices. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const addLoved = (title: string) => {
    if (loved.includes(title)) {
      setLoved((titles) => titles.filter((selectedTitle) => selectedTitle !== title));
      return;
    }
    const newCount = loved.length + 1;
    setLoved((l) => [...l, title]);
    // Cards stay in place with an "Added" badge — no layout shift.
    if (newCount === 10 && !tenPromptShown) {
      setTenPromptShown(true);
      setTimeout(() => setShowTenPrompt(true), 900);
    }
  };

  const submitLoved = async () => {
    if (saving) return;
    setSaving(true);
    setExistingTitles(loved);
    // Continue immediately — persistence runs in the background,
    // tracked in pendingSaves so navigation can wait for it.
    goToStep("love");
    pendingSaves.current = (async () => {
    try {
      if (user?.id && loved.length > 0) {
        const curatedPicks = allLovedItems.filter((i) => loved.includes(i.title));
        const curatedTitles = new Set(curatedPicks.map((p) => p.title));
        const searchedPicks = loved
          .filter((title) => !curatedTitles.has(title) && customLovedItems[title])
          .map((title) => customLovedItems[title]);
        const picks = [...curatedPicks, ...searchedPicks];
        const typeByLabel: Record<string, string> = {
          Movies: "movie", "TV Shows": "tv", Books: "book", Podcasts: "podcast", Music: "music",
          Gaming: "game", YouTube: "youtube",
        };
        const typeByTitle: Record<string, string> = {};
        for (const row of lovedRows)
          for (const it of row.items) {
            typeByTitle[it.title] = typeByLabel[row.label] || "movie";
          }
        for (const sp of searchedPicks) {
          typeByTitle[sp.title] = sp.mediaType || "movie";
        }
        await Promise.all(
          picks.map(async (p) => {
            const { error } = await supabase.from("media_ratings").upsert(
              {
                user_id: user.id,
                media_title: p.title,
                media_type: typeByTitle[p.title] || "movie",
                media_external_id: p.externalId,
                media_external_source: p.source,
                rating: 5,
              },
              { onConflict: "user_id,media_external_id,media_external_source" },
            );
            if (error) console.error("[onboarding rating]", error);
          }),
        );
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        // Also track the picks (list_items) so they count toward "tracked" and DNA levels.
        if (token) {
          try {
            const listsRes = await fetch(`${SUPABASE_URL}/functions/v1/get-user-lists-with-media`, {
              method: "POST",
              headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
              body: JSON.stringify({}),
            });
            const listsData = await listsRes.json();
            const finished = (listsData?.lists || []).find((l: any) => l.title?.toLowerCase().includes("finished"));
            if (finished?.id) {
              await Promise.all(
                picks.map((p) =>
                  fetch(`${SUPABASE_URL}/functions/v1/add-media-to-list`, {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                    body: JSON.stringify({
                      list_id: finished.id,
                      media_title: p.title,
                      media_type: typeByTitle[p.title] || "movie",
                      media_external_id: p.externalId,
                      media_external_source: p.source,
                      media_image_url: p.poster,
                      media_subtype: p.mediaSubtype,
                      media_creator: p.creator,
                      rating: 5,
                      skip_social_post: true,
                    }),
                  })
                    .then((r) => { if (!r.ok) console.error("[onboarding track]", p.title, r.status); })
                    .catch((e) => console.error("[onboarding track]", p.title, e)),
                ),
              );
            } else {
              console.error("[onboarding track] no Finished list found");
            }

            // As elsewhere in the app, adding a YouTube channel also follows
            // that creator so their future activity can shape DNA and recommendations.
            const youtubeChannels = picks.filter(
              (p) => p.source === "youtube" && p.mediaSubtype === "channel" && /^UC[\w-]{22}$/.test(p.externalId),
            );
            await Promise.all(
              youtubeChannels.map((channel) =>
                fetch(`${SUPABASE_URL}/functions/v1/follow-creator`, {
                  method: "POST",
                  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "follow",
                    creatorName: channel.creator || channel.title,
                    creatorRole: "YouTuber",
                    creatorImage: channel.poster,
                    externalId: channel.externalId,
                    externalSource: "youtube",
                  }),
                }).catch(() => null),
              ),
            );
          } catch (e) {
            console.error("[onboarding track]", e);
          }
        }
        // Track DNA signal rebuild so generateDNA can wait briefly for it before reveal
        if (token) {
          pendingSignalExtract.current = fetch(`${SUPABASE_URL}/functions/v1/extract-dna-signals`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ user_id: user.id }),
          }).catch(() => {});
        }
      }
    } finally {
      setSaving(false);
    }
    })();
  };

  const submitLoveStep = async () => {
    if (saving) return;
    const loveQuestion = questionByOrder(4);
    if (!loveQuestion) {
      setSaveError("We couldn't load this DNA question. Please try again.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const titlesForDNA = existingTitles.length > 0 ? existingTitles : loved;
      await persistResponses([{
        question_id: loveQuestion.id,
        answer_text: addTitleContext(loveNote, titlesForDNA),
      }]);
      goToStep("drivers");
    } catch (error) {
      console.error("[onboarding love]", error);
      setSaveError("We couldn't save that answer. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const generateDNA = async (options?: { skipDrivers?: boolean }) => {
    const skipDrivers = options?.skipDrivers === true;
    if (isGenerating || !user?.id || !session?.access_token || (!skipDrivers && drivers.length === 0)) return;
    if (mediaTypes.length === 0 || !hasSelectedGenre) {
      setStep("interests");
      return;
    }
    setGenerationError(null);
    setIsGenerating(true);
    saveOnboardingProgress(user.id, "drivers", { preserveCompletion: hasExistingProfile });
    setStep("generating");

    try {
      if (pendingSaves.current) await pendingSaves.current;
      if (pendingSignalExtract.current) {
        await Promise.race([
          pendingSignalExtract.current,
          new Promise((resolve) => setTimeout(resolve, 2500)),
        ]);
      }

      const formatsQuestion = questionByOrder(2);
      const genresQuestion = questionByOrder(3);
      const loveQuestion = questionByOrder(4);
      const driversQuestion = questionByOrder(5);
      if (!formatsQuestion || !genresQuestion || !loveQuestion || !driversQuestion) {
        throw new Error("DNA questions could not be loaded. Please try again.");
      }

      const selectedGenres = Array.from(new Set(
        selectedTopics.map((topicId) => topicOptions.find((topic) => topic.id === topicId)?.genre).filter((genre): genre is string => Boolean(genre)),
      ));
      const titlesForDNA = existingTitles.length > 0 ? existingTitles : loved;
      const driversAnswer = drivers.length > 0 ? drivers.join(", ") : "Not sure / skipped";
      const responseRows = [
        { user_id: user.id, question_id: formatsQuestion.id, answer_text: mediaTypes.join(", ") },
        { user_id: user.id, question_id: genresQuestion.id, answer_text: selectedGenres.join(", ") },
        { user_id: user.id, question_id: loveQuestion.id, answer_text: addTitleContext(loveNote, titlesForDNA) },
        { user_id: user.id, question_id: driversQuestion.id, answer_text: driversAnswer },
      ];

      const { error: responseError } = await supabase
        .from("edna_responses")
        .upsert(responseRows, { onConflict: "user_id,question_id" });
      if (responseError) throw responseError;

      const loadingStartedAt = Date.now();
      const response = await fetch(`${SUPABASE_URL}/functions/v1/generate-dna-profile-v2`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ user_id: user.id }),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(detail || "We couldn't generate your DNA profile. Please try again.");
      }

      const profile = await response.json();
      setGeneratedProfile(profile);
      setGenerationProgress(100);
      markDNA();
      if (!identityRequired) markOnboardingComplete(user.id);
      fetch(`${SUPABASE_URL}/functions/v1/generate-media-recommendations`, {
        method: "GET",
        headers: { Authorization: `Bearer ${session.access_token}` },
      }).catch(() => {});
      const remainingReadMs = Math.max(0, 4500 - (Date.now() - loadingStartedAt));
      if (remainingReadMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingReadMs));
      }
      setStep("reveal");
    } catch (error) {
      console.error("[onboarding DNA generation]", error);
      setGenerationError(error instanceof Error ? error.message : "We couldn't generate your DNA profile. Please try again.");
      setStep("drivers");
    } finally {
      setIsGenerating(false);
    }
  };

  const ONBOARDING_PROGRESS: Array<{ lead: string; detail?: string }> = [
    { lead: "Step 1 of 6" },
    { lead: "Step 2 of 6" },
    { lead: "Step 3 of 6" },
    { lead: "Step 4 of 6", detail: "— Pick at least 3 favorites" },
    { lead: "Step 5 of 6" },
    { lead: "Step 6 of 6", detail: "— Almost ready" },
  ];

  const ProgressBar = ({ current, tone = "light" }: { current: number; tone?: "dark" | "light" }) => {
    const progress = ONBOARDING_PROGRESS[current] || ONBOARDING_PROGRESS[0];
    const light = tone === "light";
    const progressLabel = [progress.lead, progress.detail].filter(Boolean).join(" ");
    return (
      <div className="flex flex-col items-center w-full">
        <div className="flex w-full items-center gap-1.5" aria-label={`Onboarding ${progressLabel}`}>
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <span
              key={index}
              className="h-2 flex-1 rounded-full transition-all duration-300"
              style={{
                background:
                  index <= current
                    ? "#6f58c9"
                    : light
                    ? "#e8e2d5"
                    : "rgba(255,255,255,0.16)",
              }}
            />
          ))}
        </div>
      </div>
    );
  };

  const OnboardingHero = ({
    currentStep,
    onBack,
  }: {
    currentStep: 1 | 2 | 3 | 4 | 5 | 6;
    onBack?: () => void;
  }) => {
    const progress = ONBOARDING_PROGRESS[currentStep - 1] || ONBOARDING_PROGRESS[0];
    const stepHeading = DNA_HEADER_PARTS[currentStep];
    const hasExtraRoom = currentStep === 2 || currentStep === 3 || currentStep === 5;
    return (
      <div
        className={hasExtraRoom ? "px-5 pt-11 pb-4 text-[#19112b] bg-[#fcfaf2]" : "px-5 pt-8 pb-3 text-[#19112b] bg-[#fcfaf2]"}
      >
        <div className="flex items-center justify-between">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#4a4259] hover:text-[#19112b] transition-colors"
            >
              <ArrowLeft size={16} />
              Back
            </button>
          ) : (
            <span className="text-[12px] font-semibold tracking-[0.02em] text-[#6f58c9]">
              {progress.lead}
            </span>
          )}
          <button
            type="button"
            onClick={() => leaveForNow()}
            className="text-xs font-semibold text-[#4a4259] hover:text-[#19112b] transition-colors"
          >
            Skip for now
          </button>
        </div>

        <div className="mt-3.5">
          <ProgressBar current={currentStep - 1} tone="light" />
          {onBack && (
            <p className="mt-1.5 text-[11px] font-semibold text-[#6f58c9]">
              {progress.lead}
              {progress.detail && <span className="font-normal text-[#4a4259]"> {progress.detail}</span>}
            </p>
          )}
        </div>

        {currentStep === 1 ? (
          <div className="mt-5 flex flex-col items-center text-center">
            <h1
              className="text-[28px] leading-[1.12] font-extrabold tracking-[-0.03em] text-[#19112b]"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              Discover your
              <br />
              <span className="text-[#6f58c9]">Entertainment DNA™</span>
            </h1>
            <p className="max-w-[300px] mt-2 text-[13px] leading-relaxed text-[#4a4259]">
              What you consume tells a story about you. Ready to see yours?
            </p>
          </div>
        ) : (
          <div className={hasExtraRoom ? "mt-6 flex flex-col items-center text-center" : "mt-4 flex flex-col items-center text-center"}>
            <h1
              className="max-w-[320px] text-[25px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b]"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              {stepHeading?.lead}
              <span className="text-[#6f58c9]">{stepHeading?.accent}</span>
            </h1>
          </div>
        )}
      </div>
    );
  };

  if (authLoading || identityLoading || identityResolvedUserId !== user?.id)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-black via-slate-900 to-purple-900">
        <div className="w-8 h-8 border-4 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );

  if (identityLookupError)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-black via-slate-900 to-purple-900 px-6">
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
          <CircleUser className="mx-auto text-purple-600" size={36} />
          <h1 className="mt-4 text-xl font-bold text-gray-900">We couldn't load your profile</h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">{identityLookupError}</p>
          <button
            type="button"
            onClick={() => {
              setIdentityLookupError(null);
              setIdentityLoading(true);
              setIdentityLookupRetryKey((key) => key + 1);
            }}
            className="mt-6 w-full rounded-full bg-purple-600 py-3 text-sm font-bold text-white"
            data-testid="retry-identity-lookup"
          >
            Try again
          </button>
        </div>
      </div>
    );

  if ((identityRequired && identityHasExistingDna) || step === "customize") {
    const fullName = `${identityFirstName} ${identityLastName}`.trim();
    const cardName = identityFirstName.trim() || "Your name";
    const cardInitials = fullName
      ? fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()
      : "?";
    return (
      <div className="min-h-[100dvh] w-full flex items-center justify-center px-5 py-8 bg-[#fcfaf2]">
        <div className="w-full max-w-[430px]">
          <div className="text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6f58c9]">Make it yours</p>
            <h1
              className="mt-1 text-[26px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b]"
              style={{ fontFamily: "Poppins, sans-serif" }}
            >
              Put your name to <span className="text-[#6f58c9]">your DNA.</span>
            </h1>
          </div>

          <div className="mt-4 rounded-3xl border-2 border-[#1d1135] bg-white p-5 text-[#19112b] shadow-[3px_4px_0_#1d1135]">
            <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-[#1d1135] bg-[#fcfaf2] p-3">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#eae3fc] border-2 border-[#1d1135] text-[#19112b]">
                {identityAvatarUrl ? (
                  <img src={identityAvatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-lg font-extrabold">{cardInitials}</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold text-[#19112b]">{cardName}</p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#6f58c9]">
                  {generatedProfile?.label || "Your Entertainment DNA™ Profile"}
                </p>
                <p className="mt-0.5 truncate text-xs text-[#6d647c]">
                  @{normalizeUsername(identityUsername) || "yourusername"}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold text-[#19112b]">
              First name
              <input
                value={identityFirstName}
                onChange={(event) => {
                  setIdentityFirstName(event.target.value);
                  setIdentityError(null);
                }}
                autoComplete="given-name"
                maxLength={50}
                placeholder="First name"
                className="mt-1.5 w-full rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2]/60 px-3 py-2.5 text-base text-[#19112b] outline-none focus:border-[#1d1135] focus:bg-white transition-colors"
                data-testid="onboarding-first-name"
              />
              </label>
              <label className="block text-sm font-semibold text-[#19112b]">
              Last name
                <input
                  value={identityLastName}
                  onChange={(event) => {
                    setIdentityLastName(event.target.value);
                    setIdentityError(null);
                  }}
                  autoComplete="family-name"
                  maxLength={50}
                  placeholder="Last name"
                  className="mt-1.5 w-full rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2]/60 px-3 py-2.5 text-base text-[#19112b] outline-none focus:border-[#1d1135] focus:bg-white transition-colors"
                  data-testid="onboarding-last-name"
                />
              </label>
            </div>

            <label className="mt-3.5 block text-sm font-semibold text-[#19112b]">
              Choose a username
              <div className="relative mt-1.5">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6d647c]">@</span>
                <input
                  value={identityUsername}
                  onChange={(event) => {
                    setIdentityUsername(normalizeUsername(event.target.value));
                    setIdentityError(null);
                  }}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={20}
                  className="w-full rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2]/60 py-2.5 pl-8 pr-3 text-base text-[#19112b] outline-none focus:border-[#1d1135] focus:bg-white transition-colors"
                  data-testid="onboarding-username"
                />
              </div>
            </label>
            <div className="mt-1 min-h-4 text-xs">
              {identityUsernameStatus === "checking" && <span className="text-[#6d647c]">Checking availability…</span>}
              {identityUsernameStatus === "available" && <span className="font-semibold text-green-600">@{normalizeUsername(identityUsername)} is available</span>}
              {identityUsernameStatus === "taken" && <span className="font-semibold text-red-600">That username is already taken</span>}
              {identityUsernameStatus === "idle" && (
                <span className="text-[#6d647c]">3–20 letters, numbers, or underscores</span>
              )}
            </div>

            <label className="mt-3.5 block min-w-0 overflow-hidden text-sm font-semibold text-[#19112b]">
              Birthday <span className="font-normal text-[#6d647c]">(optional)</span>
              <input
                type="date"
                value={identityBirthDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(event) => {
                  setIdentityBirthDate(event.target.value);
                  setIdentityError(null);
                }}
                autoComplete="bday"
                className="mt-1.5 block w-full min-w-0 max-w-full box-border overflow-hidden rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2]/60 px-3 py-2.5 text-base text-[#19112b] outline-none focus:border-[#1d1135] focus:bg-white transition-colors"
                data-testid="onboarding-birthday"
              />
            </label>

            <fieldset className="mt-3.5">
              <legend className="text-sm font-semibold text-[#19112b]">Gender <span className="font-normal text-[#6d647c]">(optional)</span></legend>
              <div className="mt-1.5 grid grid-cols-2 gap-3">
                {(["female", "male"] as const).map((gender) => (
                  <button
                    key={gender}
                    type="button"
                    onClick={() => {
                      setIdentityGender(gender);
                      setIdentityError(null);
                    }}
                    className={`rounded-xl border-[1.5px] px-3 py-2.5 text-sm font-semibold capitalize transition-colors ${
                      identityGender === gender
                        ? "border-[#1d1135] bg-[#eae3fc] text-[#19112b]"
                        : "border-[#e5e0d5] bg-[#fcfaf2]/60 text-[#4a4259] hover:border-[#1d1135]/40"
                    }`}
                    aria-pressed={identityGender === gender}
                    data-testid={`onboarding-gender-${gender}`}
                  >
                    {gender}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="mt-3.5 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#19112b]">Profile photo <span className="font-normal text-[#6d647c]">(optional)</span></p>
              <button
                type="button"
                onClick={() => identityPhotoInputRef.current?.click()}
                disabled={identityPhotoPreparing || identitySaving}
                className="inline-flex shrink-0 items-center gap-2 rounded-full border-[1.5px] border-[#1d1135] bg-[#f3effa] px-4 py-2 text-sm font-bold text-[#19112b] hover:bg-[#eae3fc] disabled:opacity-50 transition-colors"
              >
                {identityPhotoPreparing ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />}
                {identityAvatarUrl ? "Change photo" : "Add photo"}
              </button>
              <input
                ref={identityPhotoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="sr-only"
                onChange={chooseIdentityPhoto}
              />
            </div>

            {identityError && (
              <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700">
                {identityError}
              </p>
            )}

            <button
              onClick={() => submitIdentity("/activity", true)}
              disabled={
                identitySaving
                || !identityFirstName.trim()
                || !identityLastName.trim()
                || !USERNAME_PATTERN.test(normalizeUsername(identityUsername))
                || (identityNeedsUsername && identityUsernameStatus === "checking")
                || (identityNeedsUsername && identityUsernameStatus === "taken")
              }
              className="mt-5 w-full rounded-full border-2 border-[#1d1135] bg-[#f3effa] py-3.5 text-[15px] font-bold text-[#1d1135] shadow-[2px_4px_0_#1d1135] transition-all hover:bg-[#ebe4f7] active:translate-x-[2px] active:translate-y-[3px] active:shadow-none disabled:opacity-40 disabled:shadow-none disabled:pointer-events-none flex items-center justify-center gap-2"
              data-testid="save-onboarding-identity"
            >
              {identitySaving ? "Making it yours…" : <>See what everyone’s consuming <ArrowRight size={17} strokeWidth={2.4} /></>}
            </button>
            <button
              type="button"
              onClick={() => identityRequired ? submitIdentity("/activity", false) : completeAndNavigate("/activity")}
              className="mx-auto mt-3 block text-xs font-semibold text-[#6d647c] hover:text-[#19112b] transition-colors"
            >
              Skip for now
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (resumePrefillLoading)
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(135deg, #0f0a2e 0%, #2e1065 55%, #4c1d95 100%)" }}>
        <Loader2 className="w-8 h-8 text-purple-300 animate-spin" />
      </div>
    );

  if (progressLoadError)
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-950 to-black flex items-center justify-center p-4">
        <div className="max-w-[430px] w-full rounded-3xl bg-white p-7 text-center shadow-2xl">
          <Dna className="mx-auto text-purple-600" size={38} />
          <h1 className="mt-4 text-xl font-bold text-gray-900">We couldn't restore your setup yet</h1>
          <p className="mt-2 text-sm text-gray-600">{progressLoadError}</p>
          <button
            onClick={() => {
              setResumePrefillLoading(true);
              setProgressReloadKey((key) => key + 1);
            }}
            className="mt-6 w-full rounded-full py-3.5 font-bold text-white"
            style={{ background: "linear-gradient(90deg, #7c3aed, #a855f7)" }}
          >
            Try again
          </button>
          <button onClick={() => leaveForNow()} className="mt-4 text-sm font-medium text-purple-700">
            Back to activity
          </button>
        </div>
      </div>
    );

  if (questionLoadError)
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-indigo-950 to-black flex items-center justify-center p-4">
        <div className="max-w-[430px] w-full rounded-3xl bg-white p-7 text-center shadow-2xl">
          <Dna className="mx-auto text-purple-600" size={38} />
          <h1 className="mt-4 text-xl font-bold text-gray-900">Your DNA flow needs a quick retry</h1>
          <p className="mt-2 text-sm text-gray-600">{questionLoadError}</p>
          <button
            onClick={() => {
              setResumePrefillLoading(true);
              setQuestionReloadKey((key) => key + 1);
            }}
            className="mt-6 w-full rounded-full py-3.5 font-bold text-white"
            style={{ background: "linear-gradient(90deg, #7c3aed, #a855f7)" }}
          >
            Try again
          </button>
          <button onClick={() => leaveForNow()} className="mt-4 text-sm font-medium text-purple-700">
            Skip for now
          </button>
        </div>
      </div>
    );

  const PRIMARY_CTA_CLASS =
    "w-full py-3.5 rounded-full border-2 border-[#1d1135] bg-[#f3effa] text-[#1d1135] font-bold text-[15px] shadow-[2px_4px_0_#1d1135] transition-all hover:bg-[#ebe4f7] active:translate-x-[2px] active:translate-y-[3px] active:shadow-none disabled:opacity-40 disabled:shadow-none disabled:pointer-events-none flex items-center justify-center gap-2";

  const CARD_CLASS =
    "rounded-3xl bg-white border-2 border-[#1d1135] shadow-[3px_4px_0_#1d1135]";

  if (step === "debate")
    return (
      <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
        <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
          <OnboardingHero currentStep={1} />

          <div className="flex-1 flex flex-col px-4 pt-3 pb-7">
            <div className={`${CARD_CLASS} px-5 py-5`}>
              <p className="text-[11px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Question 1</p>
              <h2 className="text-[24px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
                Settle the debate.
              </h2>

              <div className="flex items-center justify-center gap-4 mt-4 relative">
                {[debate.left, debate.right].map((side) => {
                  const chosen = vote === side.name;
                  return (
                    <button
                      key={side.name}
                      onClick={() => setVote(side.name)}
                      className="w-[45%] rounded-2xl overflow-hidden relative active:scale-95 transition-all"
                      style={{
                        aspectRatio: "2/3",
                        boxShadow: chosen
                          ? "0 8px 22px rgba(29,17,53,0.28)"
                          : "0 6px 18px rgba(23,17,41,0.12)",
                        outline: chosen ? "3px solid #1d1135" : "none",
                      }}
                    >
                      <img src={side.poster} alt={side.name} className="w-full h-full object-cover" />
                      <div
                        className="absolute top-2 right-2 w-7 h-7 rounded-full border-2 flex items-center justify-center"
                        style={{
                          borderColor: chosen ? "#1d1135" : "rgba(255,255,255,0.85)",
                          background: chosen ? "#1d1135" : "rgba(0,0,0,0.25)",
                        }}
                      >
                        {chosen && <Check size={15} className="text-white" />}
                      </div>
                    </button>
                  );
                })}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-[#eae3fc] text-[#19112b] border-2 border-[#1d1135] flex items-center justify-center text-xs font-extrabold shadow-[2px_2px_0_#1d1135]">
                  VS
                </div>
              </div>

              <div className="mt-4 space-y-2">
                <button
                  onClick={() => setVote("both")}
                  className={`w-full rounded-xl border-[1.5px] px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                    vote === "both"
                      ? "border-[#1d1135] bg-[#eae3fc] text-[#19112b]"
                      : "border-[#e5e0d5] bg-[#fcfaf2]/60 text-[#4a4259] hover:border-[#1d1135]/40"
                  }`}
                >
                  But how could I choose? I love them both!
                </button>
                <button
                  onClick={() => setVote(null)}
                  className={`w-full rounded-xl border-[1.5px] px-4 py-2.5 text-[13px] font-medium transition-colors ${
                    vote === null
                      ? "border-[#1d1135] bg-[#eae3fc] text-[#19112b]"
                      : "border-[#e5e0d5] bg-[#fcfaf2]/60 text-[#4a4259] hover:border-[#1d1135]/40"
                  }`}
                >
                  Neither / Haven't seen
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-4" />
            <button
              onClick={() => {
                setInterestsSlide("formats");
                submitDebateStep();
              }}
              disabled={vote === undefined}
              className={`${PRIMARY_CTA_CLASS} mt-4`}
            >
              Continue
              <ArrowRight size={17} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>
    );

  if (step === "interests" && interestsSlide === "formats")
    return (
      <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
        <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
          <OnboardingHero currentStep={2} onBack={() => goToStep("debate")} />

          <div className="flex-1 flex flex-col px-4 pt-3 pb-7">
            <div className={`${CARD_CLASS} px-5 py-6`}>
              <p className="text-[11px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Question 2</p>
              <h2 className="text-[24px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
                What’s in your rotation?
              </h2>
              <p className="text-[13px] text-[#4a4259] mt-1.5">
                Pick all the ways you like to unwind, obsess, and keep up.
              </p>
              <div className="flex flex-wrap gap-2.5 mt-5">
                {mediaTypeOptions.map((type) => {
                  const on = mediaTypes.includes(type.id);
                  const Icon = type.Icon;
                  return (
                    <button
                      key={type.id}
                      onClick={() => toggleMediaType(type.id)}
                      className="flex items-center gap-2 px-4 py-2.5 rounded-full text-[13px] font-semibold border-[1.5px] transition-all active:scale-95"
                      style={{
                        borderColor: on ? "#1d1135" : "#e5e0d5",
                        background: on ? "#eae3fc" : "#fcfaf2",
                        color: on ? "#19112b" : "#374151",
                      }}
                    >
                      <Icon size={15} className={on ? "text-[#19112b]" : "text-[#6f58c9]"} />
                      {type.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-4" />
            <button
              type="button"
              onClick={() => {
                setInterestsSlide("topics");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              disabled={mediaTypes.length === 0}
              className={`${PRIMARY_CTA_CLASS} mt-4`}
            >
              Continue
              <ArrowRight size={17} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>
    );

  if (step === "interests")
    return (
      <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
        <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
          <OnboardingHero
            currentStep={3}
            onBack={() => {
              setInterestsSlide("formats");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />

          <div className="flex-1 flex flex-col px-4 pt-3 pb-7">
            <div className={`${CARD_CLASS} px-5 py-6`}>
              <p className="text-[11px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Question 3</p>
              <h2 className="text-[24px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
                And what pulls you in?
              </h2>
              <p className="text-[13px] text-[#4a4259] mt-1.5">
                Pick the topics that pull you in — choose as many as you like.
              </p>
              <div className="flex flex-wrap gap-2 mt-5">
                {topicOptions.map((topic) => {
                  const on = selectedTopics.includes(topic.id);
                  return (
                    <button
                      key={topic.id}
                      onClick={() => toggleTopic(topic.id)}
                      className="px-3.5 py-2 rounded-full text-[13px] font-semibold border-[1.5px] transition-colors active:scale-95"
                      style={{
                        borderColor: on ? "#1d1135" : "#e5e0d5",
                        background: on ? "#eae3fc" : "#fcfaf2",
                        color: on ? "#19112b" : "#4a4259",
                      }}
                    >
                      {topic.name}
                    </button>
                  );
                })}
              </div>
              {selectedTopics.length > 0 && !hasSelectedGenre && (
                <p className="mt-3 text-[12px] font-medium text-[#6f58c9]">
                  Add one more topic to help shape your Entertainment DNA™ Profile. Sports can stay selected.
                </p>
              )}
              {saveError && (
                <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
                  {saveError}
                </p>
              )}
            </div>

            <div className="flex-1 min-h-4" />
            <button
              onClick={submitInterestsStep}
              disabled={mediaTypes.length === 0 || !hasSelectedGenre || saving}
              className={`${PRIMARY_CTA_CLASS} mt-4`}
            >
              {saving ? "Saving..." : "Continue"}
              {!saving && <ArrowRight size={17} strokeWidth={2.4} />}
            </button>
          </div>
        </div>
      </div>
    );

  if (step === "loved") {
    const tenProgressPct = Math.min(100, Math.round((loved.length / 10) * 100));
    const remainingToTen = Math.max(0, 10 - loved.length);
    const searchedSelectedTitles = loved.filter((t) => Boolean(customLovedItems[t]));
    return (
      <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
        <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
          <OnboardingHero
            currentStep={4}
            onBack={() => {
              setInterestsSlide("topics");
              goToStep("interests");
            }}
          />

          <div className="flex-1 flex flex-col px-4 pt-3 pb-7">
            <div className={`${CARD_CLASS} px-5 py-5`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Question 4</p>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                    loved.length >= 10
                      ? "bg-[#eae3fc] border-[#1d1135] text-[#19112b]"
                      : "bg-[#fcfaf2] border-[#e5e0d5] text-[#5c536b]"
                  }`}
                  data-testid="loved-ten-counter"
                >
                  {loved.length >= 10 && <Check size={11} strokeWidth={3} />}
                  {loved.length} / 10
                </span>
              </div>
              <h2 className="text-[22px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
                Pick 10 you like or love.
              </h2>
              <p className="text-[12.5px] text-[#5c536b] mt-1 leading-snug">
                Search for your favorites or tap from suggestions below. 10 unlocks your sharpest DNA &amp; Friend Match.
              </p>

              {/* Live 10-pick progress bar */}
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-[#efeae0] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6f58c9] transition-all duration-300"
                  style={{ width: `${tenProgressPct}%` }}
                />
              </div>

              {/* Search bar for any favorite title */}
              <div className="relative mt-3">
                <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7c728d]" />
                <input
                  type="text"
                  value={lovedSearchQuery}
                  onChange={(e) => setLovedSearchQuery(e.target.value)}
                  placeholder="Search movies, shows, books, music..."
                  className="w-full h-10 rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2] pl-9 pr-9 text-[13.5px] text-[#19112b] placeholder:text-[#8f86a0] outline-none focus:border-[#1d1135] focus:bg-white transition-colors"
                  data-testid="onboarding-loved-search-input"
                />
                {lovedSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setLovedSearchQuery("");
                      setLovedSearchResults([]);
                    }}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7c728d] hover:text-[#19112b] p-0.5"
                  >
                    <X size={15} />
                  </button>
                )}
              </div>

              {/* Live search results dropdown */}
              {lovedSearchQuery.trim().length >= 2 && (
                <div className="mt-2 rounded-xl border-[1.5px] border-[#1d1135] bg-white shadow-[2px_3px_0_#1d1135] overflow-hidden">
                  {lovedSearching ? (
                    <div className="flex items-center justify-center gap-2 py-3 text-[12.5px] text-[#6d647c]">
                      <Loader2 size={14} className="animate-spin text-[#6f58c9]" />
                      Searching...
                    </div>
                  ) : lovedSearchResults.length === 0 ? (
                    <p className="py-3 px-3.5 text-[12.5px] text-[#6d647c]">
                      No matches found. Try another title.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#f1ece4]">
                      {lovedSearchResults.map((item) => {
                        const added = loved.includes(item.title);
                        return (
                          <button
                            key={`${item.source}:${item.externalId}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setCustomLovedItems((prev) => ({ ...prev, [item.title]: item }));
                              addLoved(item.title);
                              if (!added) {
                                setLovedSearchQuery("");
                                setLovedSearchResults([]);
                              }
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-[#faf7f2] transition-colors"
                          >
                            {item.poster ? (
                              <img
                                src={item.poster}
                                alt={item.title}
                                className="w-8 h-11 rounded-md object-cover bg-[#efeae0] shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-11 rounded-md bg-[#eae3fc] shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-semibold text-[#19112b] truncate">{item.title}</p>
                              <p className="text-[11px] text-[#6d647c] truncate capitalize">
                                {[item.mediaType, item.creator, item.year].filter(Boolean).join(" · ")}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                                added
                                  ? "bg-[#1d1135] border-[#1d1135] text-white"
                                  : "bg-[#eae3fc] border-[#1d1135] text-[#19112b]"
                              }`}
                            >
                              {added ? "Added" : "+ Add"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Pills for titles added via search */}
              {searchedSelectedTitles.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {searchedSelectedTitles.map((title) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => addLoved(title)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#1d1135] bg-[#eae3fc] px-2.5 py-1 text-[11.5px] font-semibold text-[#19112b]"
                    >
                      <span className="max-w-[160px] truncate">{title}</span>
                      <X size={11} strokeWidth={2.5} />
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={submitLoved}
                disabled={loved.length < 3 || saving}
                className={`mt-3 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] transition-all disabled:cursor-not-allowed ${
                  loved.length >= 10
                    ? "border-2 border-[#1d1135] bg-[#eae3fc] text-[#1d1135] font-bold shadow-[2px_3px_0_#1d1135] hover:bg-[#dfd5f8] active:translate-x-[1px] active:translate-y-[2px] active:shadow-none"
                    : loved.length >= 3
                    ? "border-2 border-[#1d1135] bg-[#f3effa] text-[#1d1135] font-bold shadow-[2px_3px_0_#1d1135] hover:bg-[#ebe4f7] active:translate-x-[1px] active:translate-y-[2px] active:shadow-none"
                    : "border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2] text-[#4a4259] font-medium"
                }`}
              >
                {loved.length >= 10 ? (
                  <>
                    <span>{saving ? "Saving..." : `Continue with ${loved.length} picks`}</span>
                    {!saving && <ArrowRight size={15} strokeWidth={2.5} />}
                  </>
                ) : loved.length >= 3 ? (
                  <>
                    <span>{saving ? "Saving..." : `Continue (${remainingToTen} more for full DNA)`}</span>
                    {!saving && <ArrowRight size={15} strokeWidth={2.5} />}
                  </>
                ) : (
                  <span>{loved.length} of 10 picks — keep choosing</span>
                )}
              </button>

              <div className="mt-4 pt-3 border-t border-[#f0ebe2]">
                <p className="text-[10.5px] font-bold tracking-[0.16em] text-[#6f58c9] uppercase mb-3">
                  Suggested for you
                </p>
                <div className="space-y-4">
              {titleRows.map((row) => {
                const visible = row.items;
                return (
                  <div key={row.label}>
                    <p className="text-[11px] font-bold tracking-[0.14em] text-[#685873] uppercase mb-2">
                      {row.label}
                    </p>
                    <div className="relative -mx-5">
                      <div
                        className="flex gap-2.5 overflow-x-auto pb-1 px-5"
                        style={{ scrollbarWidth: "none" }}
                      >
                      {visible.map((item) => {
                        const added = loved.includes(item.title);
                        return (
                          <button
                            key={item.title}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => addLoved(item.title)}
                            className="relative rounded-xl overflow-hidden border transition-all active:scale-95 flex-shrink-0"
                            style={{
                              width: 104,
                              aspectRatio: "2/3",
                              borderColor: added ? "#1d1135" : "#e5e7eb",
                              boxShadow: added ? "0 0 12px rgba(29,17,53,0.28)" : "none",
                              opacity: added ? 0.92 : 1,
                            }}
                          >
                            <img src={item.poster} alt={item.title} className="w-full h-full object-cover" loading="lazy" />
                            {(row.label === "Gaming" || row.label === "YouTube") && (
                              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 pt-7 pb-2 text-left">
                                <span className="block text-[10px] leading-tight font-semibold text-white line-clamp-2">
                                  {item.title}
                                </span>
                              </div>
                            )}
                            {added && (
                              <div className="absolute inset-0 pointer-events-none transition-opacity" style={{ background: "rgba(20,10,40,0.42)" }}>
                                <span
                                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center text-white shadow-lg"
                                  style={{ background: "#1d1135" }}
                                >
                                  <Check size={14} strokeWidth={3} />
                                </span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                      </div>
                      {/* Swipe hint: right-edge fade + chevron */}
                      <div
                        className="pointer-events-none absolute inset-y-0 right-0 w-10 flex items-center justify-end pr-1"
                        style={{ background: "linear-gradient(to left, rgba(255,255,255,0.98), rgba(255,255,255,0))" }}
                      >
                        <ChevronRight size={18} className="text-[#5b3879]" />
                      </div>
                    </div>
                  </div>
                );
              })}
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                setLoved([]);
                goToStep("love");
              }}
              className="mx-auto text-sm text-gray-500 font-medium mt-4 hover:text-gray-700"
            >
              None of these — I'll do it later
            </button>
            <p className="text-center text-[12px] text-gray-400 mt-1.5">
              Pick 10 for your sharpest DNA (or continue anytime after 3).
            </p>
          </div>

        {showTenPrompt && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center px-6"
            style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
            onClick={() => setShowTenPrompt(false)}
          >
            <div
              className="w-full max-w-sm rounded-3xl p-6 text-center bg-white"
              style={{ boxShadow: "0 0 40px rgba(168,85,247,0.35)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center"
                style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.35)" }}
              >
                <Dna size={32} className="text-purple-500" />
              </div>
              <h3 className="text-xl font-black mt-4 text-gray-900" style={{ fontFamily: "Poppins, sans-serif" }}>
                That's 10!
              </h3>
              <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                You've unlocked your full Entertainment DNA™ read and Friend Match.
              </p>
              <button
                onClick={() => {
                  setShowTenPrompt(false);
                  submitLoved();
                }}
                className="w-full py-3 rounded-full font-bold text-[15px] text-white mt-5 active:scale-95 transition-transform"
                style={{ background: "linear-gradient(90deg, #7c3aed, #a855f7)" }}
              >
                Continue
              </button>
            </div>
          </div>
        )}

        </div>
      </div>
    );
  }

  const titlesShapingDNA = existingTitles.length > 0 ? existingTitles : loved;
  const selectedTopicText = selectedTopics
    .flatMap((topicId) => {
      const topic = topicOptions.find((option) => option.id === topicId);
      return [topic?.name, topic?.genre];
    })
    .filter((topic): topic is string => Boolean(topic))
    .join(" ");
  const normalizedSelectedTopics = normalizeSuggestionText(selectedTopicText);
  const alreadyShapingTitles = new Set(titlesShapingDNA.map((title) => normalizeSuggestionText(title)));
  const shapingGenres = Array.from(new Set(
    titlesShapingDNA.flatMap((title) => {
      const catalogMatch = titleSuggestionCatalog.find((suggestion) => suggestion.title === title);
      return TITLE_GENRES[title] || catalogMatch?.genres || [];
    }),
  ));
  const mediaTitleSuggestions = (() => {
    if (mediaTypes.length === 0) return [];

    const candidates = titleSuggestionCatalog
      .filter((suggestion) => mediaTypes.includes(suggestion.format))
      .filter((suggestion) => !alreadyShapingTitles.has(normalizeSuggestionText(suggestion.title)));
    const scoredCandidates = candidates.map((suggestion, index) => {
      const topicScore = suggestion.genres.some((genre) =>
        suggestionGenreTerms(genre).some((term) => normalizedSelectedTopics.includes(term)),
      ) ? 3 : 0;
      const dnaSimilarityScore = suggestion.genres.reduce(
        (score, genre) => score + (shapingGenres.some((shapingGenre) => suggestionGenresOverlap(genre, shapingGenre)) ? 4 : 0),
        0,
      );
      return { suggestion, score: topicScore + dnaSimilarityScore, index };
    });
    const relevantCandidates = scoredCandidates.filter(({ score }) => score > 0);

    // Prefer titles matching the selected topics, but keep useful format-based
    // suggestions visible when the curated genre set has no exact match.
    return (relevantCandidates.length > 0 ? relevantCandidates : scoredCandidates)
      .sort((left, right) => right.score - left.score || left.index - right.index)
      .slice(0, 6)
      .map(({ suggestion }) => suggestion);
  })();
  const driversQuestion = questionByOrder(5);

  const dnaHeader = (currentStep: number, stepLabel: string, onBack?: () => void) => (
    <div
      className="px-5 pt-5 pb-6 text-white"
      style={{ background: "linear-gradient(135deg, #0f0a2e 0%, #2e1065 55%, #4c1d95 100%)" }}
    >
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="text-sm text-white/60 hover:text-white transition-colors">
          Back
        </button>
        <button onClick={() => leaveForNow()} className="text-xs text-white/70 hover:text-white">
          Skip for now
        </button>
      </div>
      <div className="flex flex-col items-center text-center">
        <Dna className="text-purple-200 mb-3" size={28} />
        <h1 className="max-w-[340px] text-[26px] leading-[1.15] font-bold" style={{ fontFamily: "Poppins, sans-serif" }}>
          {DNA_HEADER_PARTS[currentStep] ? `${DNA_HEADER_PARTS[currentStep].lead}${DNA_HEADER_PARTS[currentStep].accent}` : ""}
        </h1>
      </div>
      <p className="text-white/50 text-xs mt-3 text-center">{stepLabel}</p>
      <div className="flex items-center justify-center gap-2 mt-3" aria-label={stepLabel}>
        {[1, 2, 3, 4, 5].map((stepNumber) => (
          <span
            key={stepNumber}
            className="h-2 w-2 rounded-full transition-all"
            style={{
              background: stepNumber <= currentStep ? "#e879f9" : "rgba(255,255,255,0.2)",
              boxShadow: stepNumber <= currentStep ? "0 0 8px rgba(232,121,249,0.65)" : "none",
            }}
          />
        ))}
      </div>
    </div>
  );

  if ((step === "love" || step === "drivers") && (questionsLoading || resumePrefillLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "linear-gradient(135deg, #0f0a2e 0%, #2e1065 55%, #4c1d95 100%)" }}>
        <Loader2 className="w-8 h-8 text-purple-300 animate-spin" />
      </div>
    );
  }

  if (step === "love")
    return (
      <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
        <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
          <OnboardingHero
            currentStep={5}
            onBack={() => {
              if (resumeDNA && hasExistingProfile) leaveForNow();
              else goToStep("loved");
            }}
          />
          <div className="flex-1 flex flex-col px-4 pt-3 pb-7">
            <div className={`${CARD_CLASS} px-5 py-5`}>
              <p className="text-[11px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Question 5</p>
              <h2 className="text-[24px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
                What do you love?
              </h2>
              <p className="mt-1.5 text-[13px] text-[#4a4259]">
                Optional — a comfort show, a favorite movie, or a current obsession.
              </p>
              <div className="relative mt-4">
                <textarea
                  value={loveNote}
                  onChange={(event) => setLoveNote(event.target.value)}
                  placeholder="Share anything you love..."
                  rows={3}
                  className="w-full p-3.5 bg-[#fcfaf2]/70 border-[1.5px] border-[#e5e0d5] rounded-2xl focus:border-[#1d1135] focus:bg-white focus:outline-none min-h-[96px] resize-none text-[#19112b] placeholder:text-gray-400 text-[15px] transition-colors"
                  data-testid="dna-love-input"
                />
                <Feather size={15} className="absolute bottom-3.5 right-3.5 text-gray-400 pointer-events-none" />
              </div>
              {saveError && (
                <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">
                  {saveError}
                </p>
              )}
            </div>

            <div className="flex-1 min-h-4" />
            <button
              onClick={submitLoveStep}
              disabled={saving}
              className={`${PRIMARY_CTA_CLASS} mt-4`}
            >
              {saving ? "Saving..." : "Continue"}
              <ArrowRight size={17} strokeWidth={2.4} />
            </button>
          </div>
        </div>
      </div>
    );

  if (step === "drivers")
    return (
      <div className="min-h-screen w-full flex items-stretch justify-center bg-[#fcfaf2]">
        <div className="w-full max-w-[430px] flex flex-col relative bg-[#fcfaf2]">
          <OnboardingHero currentStep={6} onBack={() => goToStep("love")} />
          <div className="flex-1 flex flex-col px-4 pt-3 pb-6">
            <div className={`${CARD_CLASS} px-4 py-4`}>
              <p className="text-[10px] tracking-[0.16em] font-bold uppercase text-[#6f58c9]">Final Question</p>
              <h2 className="text-[20px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mt-1">
                What do you love most about entertainment?
              </h2>
              <p className="text-[12px] text-[#4a4259] mt-1 mb-3">Select as many as you want.</p>
              {generationError && (
                <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {generationError}
                </div>
              )}
              <div className="space-y-2">
                {(driversQuestion?.options || []).map((option) => {
                  const on = drivers.includes(option);
                  const Icon = driverIcon(option);
                  return (
                    <button
                      key={option}
                      onClick={() => toggleDriver(option)}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border-[1.5px] text-left transition-all active:scale-[0.99]"
                      style={{
                        borderColor: on ? "#1d1135" : "#e5e0d5",
                        background: on ? "#eae3fc" : "#fcfaf2",
                      }}
                    >
                      {Icon && <Icon size={17} className={on ? "text-[#19112b] shrink-0" : "text-[#6f58c9] shrink-0"} />}
                      <span className="flex-1 text-[13px] font-semibold text-[#19112b] leading-snug">{option}</span>
                      <span
                        className="w-4 h-4 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-colors"
                        style={{
                          borderColor: on ? "#1d1135" : "#c9c3b8",
                          background: on ? "#1d1135" : "white",
                        }}
                      >
                        {on && <Check size={10} className="text-white" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex-1 min-h-3" />
            <button
              onClick={() => generateDNA()}
              disabled={drivers.length === 0 || isGenerating}
              className={`${PRIMARY_CTA_CLASS} mt-3.5`}
            >
              Discover Your DNA
              <ArrowRight size={17} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => generateDNA({ skipDrivers: true })}
              disabled={isGenerating}
              className="mt-2.5 self-center text-[13px] font-medium text-[#6d647c] underline underline-offset-4 decoration-[#bfb6ce] hover:text-[#19112b] disabled:opacity-50 transition-colors py-1"
              data-testid="dna-drivers-skip-button"
            >
              I'm not sure — skip this
            </button>
          </div>
        </div>
      </div>
    );

  if (step === "generating")
    return (
      <div className="min-h-screen w-full bg-[#fcfaf2] flex items-center justify-center p-5">
        <div className={`max-w-[430px] w-full ${CARD_CLASS} p-7 text-center`}>
          <div className="w-[72px] h-[72px] rounded-full bg-[#eae3fc] border-2 border-[#1d1135] shadow-[2px_3px_0_#1d1135] flex items-center justify-center mx-auto mb-5">
            <Dna className="text-[#6f58c9] animate-spin" size={34} style={{ animationDuration: "3s" }} />
          </div>
          <h1
            className="text-[26px] leading-[1.15] font-extrabold tracking-[-0.025em] text-[#19112b] mb-2"
            style={{ fontFamily: "Poppins, sans-serif" }}
          >
            Discovering your
            <br />
            <span className="text-[#6f58c9]">Entertainment DNA™</span>
          </h1>
          <p className="text-[#4a4259] mb-5 text-[15px] font-medium animate-pulse">
            Crafting your DNA profile...
          </p>
          <div className="w-full bg-[#e8e2d5] rounded-full h-2.5 mb-5 overflow-hidden">
            <div
              className="bg-[#6f58c9] h-2.5 rounded-full transition-all duration-700"
              style={{ width: `${generationProgress}%` }}
            />
          </div>
          <div className="rounded-2xl bg-[#fcfaf2] border-[1.5px] border-[#1d1135] px-4 py-3.5 text-center">
            <p className="text-[13px] font-bold text-[#19112b]">
              This is just your starting read.
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[#4a4259]">
              Your Entertainment DNA™ updates and sharpens every time you track and rate what you consume.
            </p>
          </div>
        </div>
      </div>
    );

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#f7f4f0] overflow-x-clip flex flex-col">
      <div className="relative z-10 max-w-md w-full mx-auto my-auto px-5 pt-6 pb-32 sm:pb-36 text-center">
        {/* Top brand lockup matching the login screen */}
        <div className="flex items-center justify-center gap-2 mb-3.5">
          <img
            src={consumedPurpleLogo}
            alt="Consumed"
            className="h-7 w-auto max-w-[calc(100%-3rem)] object-contain"
          />
          <svg
            aria-hidden="true"
            focusable="false"
            viewBox="0 0 36 30"
            className="h-5 w-7 shrink-0"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path d="M3 8Q8.5 1 14 8" stroke="#6f58c9" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M22 8Q27.5 1 33 8" stroke="#6f58c9" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M8 19Q18 30 28 19" stroke="#6f58c9" strokeWidth="3.5" strokeLinecap="round" />
          </svg>
        </div>

        {/* DNA icon + archetype headline */}
        <div className="w-11 h-11 rounded-full bg-[#eae3fc] border-2 border-[#1d1135] shadow-[2px_2px_0_#1d1135] flex items-center justify-center mx-auto mb-2.5">
          <Dna className="text-[#6f58c9]" size={20} />
        </div>
        <p className="text-[10.5px] tracking-[0.16em] font-bold text-[#6f58c9] uppercase">
          Your Entertainment DNA™
        </p>
        <h1
          className="text-[28px] sm:text-[31px] leading-[1.12] font-semibold tracking-[-0.02em] text-[#19112b] mt-1"
          style={{ fontFamily: "'Fraunces', 'Consumed Fraunces', Georgia, serif" }}
        >
          {generatedProfile?.label || "Your DNA is ready"}
        </h1>
        {generatedProfile?.tagline && (
          <p className="text-[#5c536b] mt-1.5 text-[13.5px] max-w-[320px] mx-auto leading-snug">
            {generatedProfile.tagline}
          </p>
        )}

        {/* Flavor notes as clean lavender pills */}
        {generatedProfile?.flavor_notes && generatedProfile.flavor_notes.length > 0 && (
          <div className="mt-3.5 flex flex-wrap justify-center gap-1.5">
            {generatedProfile.flavor_notes.slice(0, 3).map((note) => (
              <span
                key={note}
                className="rounded-full border-[1.5px] border-[#1d1135] bg-[#eae3fc] px-3 py-1 text-[11.5px] font-semibold leading-tight text-[#19112b]"
              >
                {note}
              </span>
            ))}
          </div>
        )}

        {/* Clean white profile description card */}
        {generatedProfile?.profile_text && (
          <div className="mt-4 rounded-2xl bg-white border-[1.5px] border-[#1d1135] shadow-[3px_4px_0_#1d1135] p-4 text-left">
            <h2 className="text-[13px] font-bold text-[#19112b] mb-1.5">
              Your Entertainment DNA Profile
            </h2>
            <p className="text-[13.5px] leading-relaxed text-[#374151]">
              {generatedProfile.profile_text}
            </p>
          </div>
        )}

        {/* Direct Save & Share buttons right on the page */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownloadRevealDna}
            disabled={isDownloadingDna || !generatedProfile}
            className="h-11 rounded-full border-[1.5px] border-[#1d1135] bg-[#fcfbf9] px-3.5 text-[13.5px] font-bold text-[#1d1135] shadow-[2px_3px_0_#1d1135] hover:bg-white active:translate-x-[1px] active:translate-y-[2px] active:shadow-none disabled:opacity-50 transition-all flex items-center justify-center gap-1.5"
            data-testid="reveal-download-dna-button"
          >
            <Download size={16} strokeWidth={2.3} />
            {isDownloadingDna ? "Saving..." : "Save to Photos"}
          </button>
          <button
            type="button"
            onClick={handleShareRevealDna}
            disabled={isSharingDna || !generatedProfile}
            className="h-11 rounded-full border-[1.5px] border-[#1d1135] bg-[#fcfbf9] px-3.5 text-[13.5px] font-bold text-[#1d1135] shadow-[2px_3px_0_#1d1135] hover:bg-white active:translate-x-[1px] active:translate-y-[2px] active:shadow-none disabled:opacity-50 transition-all flex items-center justify-center gap-1.5"
            data-testid="reveal-share-dna-button"
          >
            <Share2 size={16} strokeWidth={2.3} />
            {isSharingDna ? "Preparing..." : "Share"}
          </button>
        </div>

        {/* Primary continue CTA */}
        <div className="mt-3">
          <button
            onClick={() => setStep("customize")}
            className={PRIMARY_CTA_CLASS}
          >
            Make your DNA yours
            <ArrowRight size={17} strokeWidth={2.4} />
          </button>
        </div>

        {/* Subtle "Not quite you?" adjustment right on the reveal */}
        <div className="mt-3">
          {!showAdjustForm ? (
            <button
              type="button"
              onClick={() => {
                setAdjustError(null);
                setShowAdjustForm(true);
              }}
              className="text-[13px] font-medium text-[#6d647c] underline underline-offset-4 decoration-[#bfb6ce] hover:text-[#19112b] transition-colors py-1"
              data-testid="reveal-not-quite-you-button"
            >
              Not quite you?
            </button>
          ) : (
            <div className="rounded-2xl bg-white border-[1.5px] border-[#1d1135] shadow-[2px_3px_0_#1d1135] p-3.5 text-left">
              <p className="text-[13px] font-bold text-[#19112b]">
                Tell us what feels off
              </p>
              <p className="text-[12px] text-[#6d647c] mt-0.5">
                Leave a quick note or just ask for a fresh angle.
              </p>
              <input
                type="text"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                maxLength={200}
                disabled={isAdjustingDna}
                placeholder="e.g. More horror, less romance..."
                className="mt-2.5 w-full rounded-xl border-[1.5px] border-[#e5e0d5] bg-[#fcfaf2] px-3 py-2 text-[14px] text-[#19112b] placeholder:text-[#988fa8] outline-none focus:border-[#1d1135] focus:bg-white transition-colors"
                data-testid="reveal-adjust-input"
              />
              {adjustError && (
                <p className="mt-1.5 text-[12px] font-medium text-red-600">{adjustError}</p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAdjustRevealDna}
                  disabled={isAdjustingDna}
                  className="flex-1 h-9 rounded-full border-[1.5px] border-[#1d1135] bg-[#eae3fc] px-3 text-[13px] font-bold text-[#19112b] hover:bg-[#dfd4fa] disabled:opacity-50 transition-colors flex items-center justify-center gap-1.5"
                  data-testid="reveal-adjust-submit"
                >
                  {isAdjustingDna ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      Updating...
                    </>
                  ) : (
                    adjustNote.trim() ? "Adjust my DNA" : "Try a different angle"
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdjustForm(false);
                    setAdjustError(null);
                  }}
                  disabled={isAdjustingDna}
                  className="h-9 rounded-full px-3 text-[13px] font-semibold text-[#6d647c] hover:text-[#19112b] disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subtle vintage characters peeking up from the bottom corners */}
      <div className="pointer-events-none select-none absolute inset-x-0 bottom-0 mx-auto max-w-md z-0 overflow-hidden h-[126px]">
        <img
          src={arthurSticker}
          alt=""
          aria-hidden="true"
          className="absolute left-4 -bottom-2 w-[98px] sm:w-[108px] h-auto"
        />
        <img
          src={sarahSticker}
          alt=""
          aria-hidden="true"
          className="absolute right-4 -bottom-2 w-[98px] sm:w-[108px] h-auto"
        />
      </div>
    </div>
  );
}
