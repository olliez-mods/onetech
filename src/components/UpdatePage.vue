<template>
  <div class="update">
    <h2>Game data updates</h2>
    <p class="intro">
      The site reads the game data from its repository. If the data has something new, press the
      button to bring it in. It can be pressed once an hour, and does nothing if there is nothing new.
    </p>

    <div class="panel" v-if="status">
      <div v-if="last">
        Last update: <b>{{ date(last.finishedAt) }}</b> ({{ duration(last.durationSec) }})
      </div>
      <div v-else>No update has been run from this page yet.</div>
      <div v-if="status.lastResult" class="result" :class="{failed: last && !last.ok && status.lastResult.at == last.finishedAt}">
        {{ status.lastResult.text }}
        <span class="when">{{ date(status.lastResult.at) }}</span>
      </div>

      <button :disabled="!canRun" @click="run">{{ buttonText }}</button>
      <div class="error" v-if="error">{{ error }}</div>
    </div>
    <div class="panel" v-else-if="failed">The update status could not be loaded.</div>

    <div class="panel" v-if="status && status.history.length">
      <h3>History</h3>
      <table>
        <thead><tr><th>Finished</th><th>Took</th><th>Result</th><th>New objects</th></tr></thead>
        <tbody>
          <tr v-for="entry in status.history" :key="entry.startedAt" :class="{failed: !entry.ok}">
            <td>{{ date(entry.finishedAt) }}</td>
            <td>{{ duration(entry.durationSec) }}</td>
            <td>{{ entry.ok ? summary(entry.summary) : entry.error }}</td>
            <td class="names">{{ names(entry) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script>
export default {
  data() {
    return { status: null, failed: false, error: null, offset: 0, tick: Date.now(), polling: false, timers: [] };
  },
  computed: {
    last() {
      return this.status && this.status.history[0];
    },
    serverNow() {
      return this.tick + this.offset;
    },
    wait() {
      return this.status ? Math.max(0, this.status.nextAllowedAt - this.serverNow) : 0;
    },
    canRun() {
      return this.status && !this.status.running && !this.polling && this.wait == 0;
    },
    buttonText() {
      if (!this.status) return "Update";
      if (this.status.running || this.polling) return "Updating...";
      if (this.wait > 0) return `Available in ${this.countdown(this.wait)}`;
      return "Check for new data and update";
    },
  },
  methods: {
    load() {
      return fetch("/api/update").then(r => r.json()).then(status => {
        this.offset = status.now - Date.now();
        this.status = status;
        this.failed = false;
        return status;
      }).catch(() => { this.failed = !this.status; });
    },
    run() {
      this.error = null;
      this.polling = true;
      fetch("/api/update", { method: "POST" }).then(r => {
        if (r.status == 429) this.error = "An update was run recently. Try again when the button is available.";
        return this.load();
      }).then(() => this.poll(0)).catch(() => {
        this.polling = false;
        this.error = "Could not reach the server.";
      });
    },
    // The job takes a moment to start, then runs for a while: keep looking until it is done
    poll(count) {
      const timer = setTimeout(() => {
        this.load().then(status => {
          if ((status && status.running) || count < 3) this.poll(count + 1);
          else this.polling = false;
        });
      }, 3000);
      this.timers.push(timer);
    },
    date(ms) {
      return new Date(ms).toLocaleString();
    },
    duration(sec) {
      if (sec < 60) return `${sec}s`;
      const minutes = Math.floor(sec / 60);
      return minutes < 60 ? `${minutes}m ${sec % 60}s` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    },
    countdown(ms) {
      const sec = Math.ceil(ms / 1000);
      return sec >= 60 ? `${Math.ceil(sec / 60)} min` : `${sec}s`;
    },
    summary(s) {
      const parts = [];
      if (s.objectsAdded) parts.push(`+${s.objectsAdded} object${s.objectsAdded == 1 ? "" : "s"}`);
      if (s.objectsChanged) parts.push(`${s.objectsChanged} changed`);
      if (s.newVersions.length) parts.push(`new version ${s.newVersions.join(", ")}`);
      if (s.sprites) parts.push(`${s.sprites} sprites`);
      if (s.sounds) parts.push(`${s.sounds} sounds`);
      return parts.length ? parts.join(", ") : "No object changes";
    },
    names(entry) {
      const list = (entry.summary && entry.summary.newObjects) || [];
      const more = entry.summary ? entry.summary.objectsAdded - list.length : 0;
      return list.join(", ") + (more > 0 ? ` and ${more} more` : "");
    },
  },
  mounted() {
    this.load();
    this.timers.push(setInterval(() => { this.tick = Date.now(); }, 1000));
  },
  beforeDestroy() {
    this.timers.forEach(t => { clearTimeout(t); clearInterval(t); });
  },
  metaInfo() {
    return { title: "Update" };
  },
};
</script>

<style scoped>
  .update {
    margin: 10px 0;
  }
  .intro, .when {
    color: var(--muted);
  }
  .panel {
    background-color: var(--panel-raised);
    border-radius: var(--radius);
    padding: 15px 20px;
    margin-bottom: 10px;
  }
  .panel h3 {
    margin-top: 0;
  }
  .result {
    margin: 8px 0 15px;
  }
  .when {
    margin-left: 8px;
    font-size: 0.9em;
  }
  .failed {
    color: #e08a7a;
  }
  .error {
    margin-top: 10px;
    color: #e08a7a;
  }
  button {
    font-size: 18px;
    color: var(--text);
    padding: 10px 20px;
    background-color: var(--tile-hover);
    border-radius: 10px;
    border: solid 1px transparent;
    cursor: pointer;
  }
  button:hover:enabled {
    background-color: var(--control);
    border-color: var(--line-strong);
  }
  button:disabled {
    cursor: default;
    opacity: 0.6;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th, td {
    text-align: left;
    padding: 6px 10px 6px 0;
    border-bottom: solid 1px var(--line);
    vertical-align: top;
  }
  .names {
    color: var(--text-dim);
  }
</style>
