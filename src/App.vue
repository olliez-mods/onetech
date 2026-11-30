<template>
  <div id="app">
    <h1>
      <router-link to="/">Crafting Reference for <span class="gameName">{{gameName}}</span></router-link>
    </h1>

    <h2 v-if="loading">Loading...</h2>

    <div v-else>

      <div v-if="onEdge">
        <div class="edgeTitle">Browsing Unreleased</div>
        <div class="subtitle">
          <span v-if="showWhatsNew">
            <router-link to="/versions">What's new in Unreleased</router-link>
            |
          </span>
          <a :href="releasedContentUrl()">
            See Released Content
          </a>
        </div>
      </div>
      <div class="subtitle" v-else-if="gameUrl">
        <a :href="gameUrl">Visit {{gameName}}</a>
      </div>
      <div class="subtitle" v-else>
        <span v-if="showWhatsNew">
          <router-link to="/versions">What's new in v{{latestVersion}}</router-link>
          |
        </span>
        <a :href="unreleasedContentUrl()">
          See Unreleased Content
        </a>
      </div>

      <ObjectSearch />
      <QuickAccess />

      <router-view />
    </div>
  </div>
</template>

<script>
import GameObject from './models/GameObject';
import Biome from './models/Biome';

import ObjectSearch from './components/ObjectSearch';
import QuickAccess from './components/QuickAccess';
import ObjectBrowser from './components/ObjectBrowser';
import ObjectInspector from './components/ObjectInspector';
import TechTree from './components/TechTree';
import Recipe from './components/Recipe';
import RecipeForLetters from './components/RecipeForLetters';
import BiomeInspector from './components/BiomeInspector';
import ChangeLog from './components/ChangeLog';
import NotFound from './components/NotFound';
import UpdatePage from './components/UpdatePage';

export default {
  name: 'app',
  components: {
    ObjectSearch,
    QuickAccess,
  },
  data () {
    return {
      loading: true,
      navigations: 0,
    }
  },
  mounted () {
    window.addEventListener("keydown", this.handleShortcut);
  },
  watch: {
    "$route"() {
      this.navigations++;
    },
  },
  beforeDestroy () {
    window.removeEventListener("keydown", this.handleShortcut);
  },
  beforeMount () {
    this.redirectOldHash();
    GameObject.load((data) => {
      Biome.setup(data.biomeIds, data.biomeNames);
      this.loading = false;
    });
  },
  computed: {
    lastDate() {
      const months = [
        "January", "February", "March",
        "April", "May", "June", "July",
        "August", "September", "October",
        "November", "December"
      ];
      var month = GameObject.date.getMonth();
      var day = GameObject.date.getDate();
      var year = GameObject.date.getFullYear();
      return `${months[month]} ${day}, ${year}`;
    },
    latestVersion() {
      return GameObject.versions[0];
    },
    showWhatsNew() {
      if (process.env.ONETECH_MOD_NAME)
        return false;
      if (this.$route.path == "/versions")
        return false;
      return true;
    },
    gameName() {
      return process.env.ONETECH_MOD_NAME || "One Hour One Life";
    },
    gameUrl() {
      return process.env.ONETECH_MOD_URL;
    },
    onEdge() {
      return global.edge;
    }
  },
  methods: {
    // "/" or Ctrl/Cmd+K: search, Backspace: go back (Esc is handled by the search box)
    handleShortcut(event) {
      if (event.defaultPrevented || event.altKey) return;
      const search = document.querySelector(".objectSearch input[type=search]");
      const active = document.activeElement;
      const typing = active && (active.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName));
      const commandK = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() == "k";

      if (commandK || (event.key == "/" && !typing && !event.ctrlKey && !event.metaKey)) {
        if (!search) return;
        event.preventDefault();
        search.focus();
        search.select();
      } else if (event.key == "Backspace" && !typing && !event.ctrlKey && !event.metaKey && this.$route.path != "/") {
        event.preventDefault();
        // Landed directly on this page: go home rather than leaving the site
        if (this.navigations > 0) {
          // The route watcher adds one back, so this nets to one step back
          this.navigations -= 2;
          this.$router.back();
        } else {
          this.$router.push("/");
        }
      }
    },
    redirectOldHash() {
      if (!window.location.hash) return;
      const path = window.location.hash.substr(1).split("/");
      if (parseInt(path[0]) > 0) // Object ID route
        path.unshift([path.shift(), path.shift()].join("-"));
      this.$router.replace("/" + path.join("/"));
    },
    // The unreleased site lives at edge.<host>, next to the released one
    unreleasedContentUrl() {
      const { protocol, host, pathname } = window.location;
      return protocol + "//edge." + host + pathname;
    },
    releasedContentUrl() {
      const { protocol, host, pathname } = window.location;
      return protocol + "//" + host.replace(/^edge\./, "") + pathname;
    }
  },
  metaInfo: {
    title: "Crafting reference for One Hour One Life",
    titleTemplate: '%s | onetech'
  },
  routes: [
    {path: "/", component: ObjectBrowser},
    {path: "/not-found", component: NotFound},
    {path: "/filter/:filter", component: ObjectBrowser},
    {path: "/letters", component: RecipeForLetters},
    {path: "/update", component: UpdatePage},
    {path: "/versions", component: ChangeLog},
    {path: "/versions/:id", component: ChangeLog},
    {path: "/biomes/:id", component: BiomeInspector},
    {path: "/:id/tech-tree", component: TechTree},
    {path: "/:id/recipe", component: Recipe},
    {path: "/:id", component: ObjectInspector},
    {path: "*", redirect: "/not-found"},
  ]
}
</script>

<style lang="scss">
  :root {
    --bg: #14110d;
    --panel: #1f1b16;
    --panel-raised: #28231c;
    --tile: #2f2a22;
    --tile-hover: #3a342a;
    --control: #4a4236;
    --selected: #4a3c24;
    --selected-strong: #6b5230;
    --line: #4a4236;
    --line-strong: #6b5c45;
    --text: #e6dccb;
    --text-dim: #c4b8a4;
    --muted: #9a8e7c;
    --accent: #e0a040;
    --accent-hover: #f0b85a;
    --accent-soft: rgba(224, 160, 64, 0.15);
    --danger: #d64545;
    --parchment: #e8dcc0;
    --radius: 10px;
    --font-display: 'Bitter', Georgia, serif;
  }

  body {
    background-color: var(--bg);
    margin: 0 auto;
    padding: 0 10px;
    max-width: 1024px;
    min-height: 100vh;
  }

  #app {
    font-family: 'Avenir', Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    color: var(--text);
    margin-top: 40px;
  }

  h1, h2 {
    font-family: var(--font-display);
    font-weight: normal;
    text-align: center;
  }

  li {
    text-align: left;
  }

  a {
    color: inherit;
    transition: color 0.15s;
  }

  a:hover {
    color: var(--accent-hover);
  }

  :focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  ::selection {
    background: var(--accent);
    color: var(--bg);
  }

  html {
    scrollbar-color: var(--line-strong) var(--bg);
  }
  ::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }
  ::-webkit-scrollbar-track {
    background: var(--bg);
  }
  ::-webkit-scrollbar-thumb {
    background: var(--line);
    border-radius: 5px;
    &:hover {
      background: var(--accent);
    }
  }

  #app > h1 {
    margin-bottom: 0;
    font-weight: 700;
    letter-spacing: 0.5px;
    a {
      text-decoration: none;
      &.router-link-exact-active {
        cursor: default;
      }
    }
    .gameName {
      color: var(--accent);
    }
  }

  .edgeTitle {
    text-align: center;
    font-size: 20px;
    color: var(--danger);
    margin-bottom: 6px;
  }

  .subtitle {
    color: var(--muted);
    text-align: center;
    a {
      color: var(--accent);
      text-decoration: none;
      border-bottom: 1px dotted var(--accent);
      &:hover {
        color: var(--accent-hover);
        border-bottom-style: solid;
      }
    }
  }

  @media only screen and (max-width: 768px) {
    #app {
      margin-top: 20px;
    }
    #app > h1 {
      font-size: 24px;
    }
  }
</style>
