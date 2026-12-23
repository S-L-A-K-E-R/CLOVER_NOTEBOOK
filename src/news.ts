// The updates shown on the start page, newest first. The page shows the first
// three and "All updates" lists every one of them.
//
// To announce something, add an entry at the top. Write for the people who use
// Clover: name the feature, then say in one or two sentences what they can do
// with it. Announce only what is in the published version.

export type News = {
  // Year-month-day.
  date: string;
  title: string;
  text: string;
  link?: { label: string; url: string };
};

export const news: News[] = [
  {
    date: "2026-12-23",
    title: "A new look",
    text: "Clover has its own logo and colors. Light and Dark are redrawn around them, and your own color changes stay as they were.",
  },
  {
    date: "2026-12-23",
    title: "A touch of glass",
    text: "Menus and code suggestions let the page behind them show through softly.",
  },
  {
    date: "2026-12-23",
    title: "Arrange your tabs",
    text: "Drag a file's tab to put it where you want. Ctrl+click or Shift+click selects several tabs to move them together.",
  },
  {
    date: "2026-12-23",
    title: "Smooth animations",
    text: "Panels, tabs, folders, menus and theme colors now glide into place. To keep everything still, turn on reduced motion in your system settings.",
  },
  {
    date: "2026-12-23",
    title: "Open your GitHub repositories",
    text: "Open a repository as a workspace, edit and run it, then commit your changes. Choose File, then Open GitHub repository.",
  },
  {
    date: "2026-12-22",
    title: "New C libraries",
    text: "Show pictures, play sound, draw bar charts and heatmaps, use SQLite databases, train neural networks and test your code. Open Libraries for an example of each.",
  },
  {
    date: "2026-12-22",
    title: "Sync with GitHub",
    text: "Keep your workspaces in a private repository on your own GitHub account and open them on any device. Choose File, then Sync with GitHub.",
  },
  {
    date: "2026-12-22",
    title: "Folders in the Explorer",
    text: "Sort files into folders, drag them to move them, and right-click anything for more actions.",
  },
  {
    date: "2026-12-22",
    title: "Themes and custom colors",
    text: "Monokai Soft joins Light and Dark. Change the background, accent and syntax colors in Settings.",
  },
  {
    date: "2026-12-22",
    title: "Zoom and large screens",
    text: "The interface grows with your window. Choose View, then Zoom to make it larger or smaller.",
  },
  {
    date: "2026-12-22",
    title: "Rename #define names",
    text: "Rename symbol also works on macros, and it follows a name through every cell of a notebook.",
  },
  {
    date: "2026-12-22",
    title: "A new address",
    text: "Clover moved to clover-notebook.github.io/IDE_website. Files saved at the old address stay in the browser for that address.",
    link: {
      label: "About the move",
      url: "https://github.com/clover-notebook/IDE_website#hosting",
    },
  },
];

export const formatNewsDate = (date: string) =>
  new Date(date + "T00:00:00Z").toLocaleDateString("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
