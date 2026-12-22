export type Episode = {
  title: string;
  summary: string;
  body: string;
  readTime?: string;
};

export type Category = "experience" | "projects" | "education";

export type ShowEntry = {
  slug: string;
  category: Category;
  title: string;
  subtitle?: string;
  years: string;
  tags: string[];
  synopsis: string;
  color: string;
  episodes: Episode[];
  repoUrl?: string;
  /** Live app or download link, shown as a button next to GitHub. */
  liveUrl?: string;
  liveLabel?: string;
  /** 16:9 media under /public, shown on cards and the detail page. Video wins over image. */
  image?: string;
  video?: string;
  poster?: string;
  /** A tall phone recording, shown with play controls under the cover on the project page. */
  demo?: { src: string; poster: string; caption: string };
};

export type BlogPost = {
  slug: string;
  title: string;
  summary: string;
  readTime: string;
  date: string;
  status?: "published" | "draft";
  color: string;
  body: string;
};

