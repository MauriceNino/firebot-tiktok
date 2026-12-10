import { defineConfig } from "vitepress";

const repo = "https://github.com/MauriceNino/firebot-tiktok";
const discordUrl = "https://discord.gg/3teHFBNQ9W";

export default defineConfig({
  title: "TikTok LIVE for Firebot",
  description: "Bring TikTok LIVE chat and events into Firebot.",
  // Served from https://mauricenino.github.io/firebot-tiktok/
  base: "/firebot-tiktok/",
  cleanUrls: true,
  lastUpdated: true,
  // The manual test plan is a contributor checklist, not user documentation.
  srcExclude: ["MANUAL_TEST_PLAN.md"],

  themeConfig: {
    nav: [
      { text: "Releases", link: `${repo}/releases/latest` },
      { text: "Changelog", link: `${repo}/blob/main/CHANGELOG.md` },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Introduction", link: "/" },
          { text: "Getting started", link: "/getting-started" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "Events", link: "/events" },
          { text: "Variables", link: "/variables" },
          { text: "Event filters", link: "/filters" },
        ],
      },
      {
        text: "More",
        items: [
          { text: "Security and privacy", link: "/security-privacy" },
          { text: "Troubleshooting", link: "/troubleshooting" },
          { text: "Licensing", link: "/licensing" },
        ],
      },
    ],
    socialLinks: [
      { icon: "github", link: repo },
      { icon: "discord", link: discordUrl },
    ],
    search: { provider: "local" },
    editLink: {
      pattern: `${repo}/edit/main/docs/:path`,
      text: "Edit this page on GitHub",
    },
    outline: { level: [2, 3] },
  },
});
