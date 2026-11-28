"use strict";

const sm = require('sitemap');
const fs = require('fs');

const ObjectFilters = require('./ObjectFilters');

class SitemapGenerator {
  constructor(rootDir) {
    this.rootDir = rootDir;
  }

  generate(objects, biomes) {
    const siteUrl = (process.env.ONETECH_SITE_URL || "").replace(/\/+$/, "");
    if (!siteUrl) {
      console.warn("ONETECH_SITE_URL is not set, skipping sitemap and robots.txt");
      return;
    }

    const sitemap = sm.createSitemap({hostname: siteUrl});

    sitemap.add({url: "/"});

    for (let filter of ObjectFilters.filters) {
      sitemap.add({url: `/filter/${filter.key}`});
    }

    for (let object of objects) {
      const path = encodeURIComponent(`${object.id}-${object.name.replace(/\W+/g, '-')}`);
      if (object.isVisible()) {
        sitemap.add({url: `/${path}`});
        if (!object.isNatural() && object.transitionsToward[0]) {
          sitemap.add({url: `/${path}/tech-tree`});
          sitemap.add({url: `/${path}/recipe`});
        }
      }
    }

    for (let biome of biomes) {
      const path = encodeURIComponent(`${biome.id}-${biome.name().toString().replace(/\W+/g, '-')}`);
      sitemap.add({url: `/biomes/${path}`});
    }

    fs.writeFileSync(this.rootDir + "public/sitemap.xml", sitemap.toString());
    fs.writeFileSync(this.rootDir + "public/robots.txt", `Sitemap: ${siteUrl}/sitemap.xml\n`);
  }
}

module.exports = SitemapGenerator;
