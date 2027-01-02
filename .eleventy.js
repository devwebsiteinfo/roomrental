/**
 * Eleventy Configuration for RoomRental
 * Multi-tenant Hotel Booking SaaS
 * Based on working reference project (roomrental-11ty) pattern
 */

module.exports = function (eleventyConfig) {
  // Eleventy 3 allows extensionless files
  if (typeof eleventyConfig.configureErrorReporting === "function") {
    eleventyConfig.configureErrorReporting({ allowMissingExtensions: true });
  }

  // ---------- Passthrough copies (static files copied as-is into public) ----------
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy("src/public-static"); // if exists

  // ---------- Watch targets for development ----------
  eleventyConfig.addWatchTarget("src/assets/css/");
  eleventyConfig.addWatchTarget("src/assets/js/");
  eleventyConfig.addWatchTarget("src/_includes/");

  // ---------- Shortcodes ----------
  eleventyConfig.addShortcode("year", () => new Date().getFullYear());

  // ---------- Filters ----------
  eleventyConfig.addFilter("json", (value) => JSON.stringify(value));
  eleventyConfig.addFilter("safe", (value) => value); // Mark content as safe HTML (no escaping)
  eleventyConfig.addFilter("date", (value, format = "YYYY-MM-DD") => {
    if (!value) return "";
    // Handle 'now' keyword
    if (value === 'now') {
      const now = new Date();
      if (format === 'YYYY-MM-DD') return now.toISOString().split("T")[0];
      if (format === 'DD/MM/YYYY') return now.toLocaleDateString("en-GB");
      if (format === 'MMM DD, YYYY') return now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      if (format === '%Y') return now.getFullYear().toString();
      return now.toISOString().split("T")[0];
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) return "";
    if (format === "YYYY-MM-DD") {
      return date.toISOString().split("T")[0];
    }
    if (format === "DD/MM/YYYY") {
      return date.toLocaleDateString("en-GB");
    }
    if (format === "MMM DD, YYYY") {
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
    if (format === '%Y') return date.getFullYear().toString();
    return date.toISOString().split("T")[0];
  });
  eleventyConfig.addFilter("currency", (value, currency = "INR") => {
    if (value === null || value === undefined) return "";
    const formatter = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return formatter.format(value);
  });
  eleventyConfig.addFilter("slugify", (value) => {
    if (!value) return "";
    return value
      .toString()
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  });

  // ---------- Collections ----------
  // Admin and Superadmin pages - statically built
  eleventyConfig.addCollection("adminPages", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/admin/**/*.liquid");
  });

  eleventyConfig.addCollection("superadminPages", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/superadmin/**/*.liquid");
  });

  // SPA entry point - client-side rendered public website
  eleventyConfig.addCollection("spaEntry", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/spa-entry.liquid");
  });

  // Old public pages - ignored (replaced by SPA)
  eleventyConfig.addCollection("oldPublicPages", (collectionApi) => {
    return collectionApi.getFilteredByGlob("src/public/**/*.liquid");
  });

  // Exclude old public pages from static build - replaced by SPA
  eleventyConfig.addCollection("allPagesExceptOldPublic", (collectionApi) => {
    return collectionApi.getAll()
      .filter(page => !page.inputPath?.includes('/src/public/'));
  });

  // Ignore old public pages in static build - replaced by SPA
  eleventyConfig.ignores.add("src/public/**/*.liquid");

  // ---------- Global Data ----------
  const isProduction = process.env.ELEVENTY_ENV === "production";
  eleventyConfig.addGlobalData("site", {
    name: "RoomRental",
    description: "Multi-tenant Hotel Booking SaaS",
    url: isProduction ? "https://roomrental.com" : "http://localhost:8080",
    environment: isProduction ? "production" : "development",
    version: "1.0.0"
  });

  // ---------- Return Configuration ----------
  // Use custom collections: admin, superadmin, and SPA entry point
  // Old public pages are replaced by client-side SPA
  return {
    dir: {
      input: "src",
      output: "public",
      includes: "_includes",
      data: "data",
    },
    templateFormats: ["liquid", "html", "css", "js", "json"],
    htmlTemplateEngine: "liquid",
    markdownTemplateEngine: "liquid",
    collections: ["allPagesExceptOldPublic", "adminPages", "superadminPages", "spaEntry"],
  };
};